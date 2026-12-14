import { esRutValido, normalizarRut } from '../../comun/rut';
import { normalizarTexto } from '../../comun/texto';
import type {
  ArchivoNomina,
  FilaNomina,
} from '../interfaces/archivo-nomina.interface';
import type { TextoPdf } from '../interfaces/texto-pdf.interface';
import { FormatoInvalidoError, leerCurso } from './comun';
import { extraerTextos } from './pdf';
import {
  agruparPorPagina,
  extraerFranjasY,
  mismaLinea,
  ordenarPorPosicion,
  type PaginaPdf,
  TOLERANCIA_LINEA,
} from './pdf-layout';

// Lector de la "Lista de Curso" del SIGE (PDF, un archivo por curso).
// Formato en docs/ARQUITECTURA.md, sección 4.4.
// Los errores de fila se guardan en la base: nunca copian datos del archivo.

/** Cuánto más abajo del N/L puede ir la segunda línea de un nombre. */
const SEGUNDA_LINEA = 10;
/** Desde este número, lo que trae la columna RUN es un IPE. */
const PRIMER_IPE = 100_000_000;
const RUN = /^\d{1,3}(\.?\d{3}){2}-[\dkK]$/;
const FECHA = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export async function parsearNominaSige(
  contenido: Buffer,
): Promise<ArchivoNomina> {
  return interpretarNominaSige(await extraerTextos(contenido));
}

export function interpretarNominaSige(textos: TextoPdf[]): ArchivoNomina {
  if (!textos.some((t) => normalizarTexto(t.texto) === 'LISTA DE CURSO')) {
    throw new FormatoInvalidoError('No se encontró el título "Lista de Curso"');
  }
  const paginas = agruparPorPagina(textos);
  const { nivel, letra } = leerCursoNomina(textos, paginas);

  const filas = leerFilas(paginas, leerColumnas(textos, paginas));
  if (filas.length === 0) {
    throw new FormatoInvalidoError('El archivo no trae alumnos');
  }

  const anios = new Set(
    filas.flatMap((f) => f.fechaIngreso?.slice(0, 4) ?? []),
  );
  const anioDetectado = anios.size === 1 ? Number([...anios][0]) : null;

  return { nivel, letra, anioDetectado, filas };
}

/** "Curso : 110 Enseñanza Básica 1° básico A" → nivel 1, letra A. */
function leerCursoNomina(
  textos: readonly TextoPdf[],
  paginas: readonly PaginaPdf[],
) {
  const etiqueta = textos.find((t) => normalizarTexto(t.texto) === 'CURSO');
  const dePagina = etiqueta
    ? (paginas.find((p) => p.pagina === etiqueta.pagina)?.textos ?? [])
    : [];
  const valor = etiqueta
    ? mismaLinea(dePagina, etiqueta.y)
        .filter((t) => t.x > etiqueta.x)
        .map((t) => t.texto)
        .join(' ')
        .replace(/^:\s*/, '')
    : '';
  // shortcut: PK y K esperan una muestra real.
  // `normalizarTexto` conserva la Ñ.
  const curso = /ENSE[ÑN]ANZA BASICA (.+)$/.exec(normalizarTexto(valor));
  if (!curso) {
    throw new FormatoInvalidoError(`Curso no reconocido: "${valor}"`);
  }
  return leerCurso(curso[1]);
}

interface Columnas {
  run: number;
  edad: number;
  observaciones: number;
}

/** Posición de las columnas, según su encabezado. */
function leerColumnas(
  textos: readonly TextoPdf[],
  paginas: readonly PaginaPdf[],
): Columnas {
  const run = textos.find((t) => normalizarTexto(t.texto) === 'RUN');
  const dePagina = run
    ? (paginas.find((p) => p.pagina === run.pagina)?.textos ?? [])
    : [];
  const linea = run ? mismaLinea(dePagina, run.y) : [];
  const [nombre, edad, fecha, observaciones] = [
    'NOMBRE',
    'EDAD 31 MARZO',
    'FECHA INCORPORACION',
    'OBSERVACIONES',
  ].map((etiqueta) => linea.find((t) => normalizarTexto(t.texto) === etiqueta));
  if (!run || !nombre || !edad || !fecha || !observaciones) {
    throw new FormatoInvalidoError(
      'No se encontraron las columnas "RUN", "Nombre", "Edad 31 Marzo", "Fecha Incorporación" y "Observaciones"',
    );
  }
  return { run: run.x, edad: edad.x, observaciones: observaciones.x };
}

/** Cada fila empieza en su N/L, a la izquierda del RUN. */
function leerFilas(
  paginas: readonly PaginaPdf[],
  columnas: Columnas,
): FilaNomina[] {
  const filas: FilaNomina[] = [];

  for (const { textos: dePagina } of paginas) {
    const ordenados = ordenarPorPosicion(dePagina);
    // Una página puede repetir o no el encabezado de columnas (⏳ sección 4.4).
    const encabezado = ordenados.find(
      (t) => normalizarTexto(t.texto) === 'RUN',
    );
    const anclas = ordenados.filter(
      (t) =>
        /^\d+$/.test(t.texto) &&
        t.x < columnas.run - 2 &&
        (!encabezado || t.y < encabezado.y - TOLERANCIA_LINEA),
    );
    const franjas = anclas.map((ancla, i) => {
      const siguiente = anclas[i + 1];
      const limitePropio = ancla.y - SEGUNDA_LINEA;
      const limiteSiguiente = siguiente
        ? siguiente.y + TOLERANCIA_LINEA
        : -Infinity;
      const mandaSiguiente = limiteSiguiente >= limitePropio;
      return {
        yMax: ancla.y + TOLERANCIA_LINEA,
        yMin: mandaSiguiente ? limiteSiguiente : limitePropio,
        yMinExclusivo: mandaSiguiente,
      };
    });
    const textosPorFila = extraerFranjasY(ordenados, franjas);

    for (const [i, ancla] of anclas.entries()) {
      const celdas = textosPorFila[i].filter((t) => t !== ancla);
      // Un número solo no es una fila.
      if (celdas.length > 0) {
        filas.push(armarFila(Number(ancla.texto), celdas, columnas));
      }
    }
  }
  return filas;
}

function armarFila(
  numero: number,
  ordenadas: readonly TextoPdf[],
  columnas: Columnas,
): FilaNomina {
  // Las celdas van alineadas a la izquierda, algo antes que su título centrado.
  const esObservacion = (t: TextoPdf) =>
    t.x >= columnas.observaciones - 20 || /^RET/i.test(t.texto);
  const observacion = ordenadas
    .filter(esObservacion)
    .map((t) => t.texto)
    .join(' ');
  const resto = ordenadas.filter((t) => !esObservacion(t));
  const run = resto.find((t) => RUN.test(t.texto));
  const incorporacion = resto.find((t) => FECHA.test(t.texto));
  // La edad y la comuna quedan a la derecha del nombre y no se leen.
  const palabras = resto
    .filter((t) => t !== run && t !== incorporacion && t.x < columnas.edad - 3)
    .flatMap((t) => t.texto.split(/\s+/));

  // ⏳ apellidos de varias palabras ("DE LA FUENTE") quedan mal cortados; se
  // corrigen con PATCH /api/alumnos/:id.
  const [apellidoPaterno = '', ...demas] = palabras;
  const apellidoMaterno = demas.length > 1 ? demas.shift()! : null;
  const nombres = demas.join(' ');

  const errores: string[] = [];

  let rut: string | null = null;
  let ipe: string | null = null;
  if (!run) {
    errores.push('Falta el RUN');
  } else {
    const normalizado = normalizarRut(run.texto);
    // ⏳ confirmar que el DV del IPE es módulo 11; mientras, no se valida.
    if (Number(normalizado.split('-')[0]) >= PRIMER_IPE) ipe = normalizado;
    else if (esRutValido(normalizado)) rut = normalizado;
    else errores.push('RUN inválido');
  }

  if (!nombres) errores.push('Falta el nombre o el apellido');

  let fechaRetiro: string | null = null;
  const retiro = /^RET\.?\s*(.*)$/i.exec(observacion);
  if (retiro) {
    fechaRetiro = aFechaIso(retiro[1]);
    if (!fechaRetiro) errores.push('Fecha de retiro inválida');
  } else if (observacion) {
    errores.push('Observación no reconocida');
  }

  const fechaIngreso = aFechaIso(incorporacion?.texto ?? '');
  if (!fechaIngreso) errores.push('Fecha de incorporación inválida');

  return {
    fila: numero,
    rut,
    ipe,
    apellidoPaterno,
    apellidoMaterno,
    nombres,
    fechaIngreso,
    fechaRetiro,
    ...(errores.length > 0 && { error: errores[0] }),
  };
}

/** "10/07/2026" → "2026-07-10"; `null` si no es una fecha que exista. */
function aFechaIso(valor: string): string | null {
  const partes = FECHA.exec(valor);
  if (!partes) return null;
  const iso = `${partes[3]}-${partes[2]}-${partes[1]}`;
  const fecha = new Date(iso);
  // Date acepta "2026-02-31" y lo corre a marzo.
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(iso)
    ? iso
    : null;
}
