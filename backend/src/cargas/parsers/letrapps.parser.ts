import { normalizarTexto } from '../../comun/texto';
import type {
  ArchivoLetrapps,
  FilaLetrapps,
} from '../interfaces/archivo-letrapps.interface';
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

// Lector del informe por curso de Letrapps (PDF, un archivo por curso y medición).
// Formato en docs/ARQUITECTURA.md, sección 4.4. No trae RUT ni año.

/** Margen hacia abajo del `#` para cubrir nombres en dos líneas sin tocar el pie. */
const MARGEN_NOMBRE_INFERIOR = 12;

/** Texto del informe (normalizado) → valor guardado. */
const VELOCIDADES: Record<string, string> = {
  'NO LECTOR': 'noLector',
  'MUY LENTA': 'muyLenta',
  LENTA: 'lenta',
  'MEDIO BAJA': 'medioBaja',
  'MEDIO ALTA': 'medioAlta',
  RAPIDA: 'rapida',
  'MUY RAPIDA': 'muyRapida',
};
const CALIDADES: Record<string, string> = {
  'NO LECTOR': 'noLector',
  SILABICA: 'silabica',
  'PALABRA A PALABRA': 'palabraAPalabra',
  'UNIDADES CORTAS': 'unidadesCortas',
  FLUIDA: 'fluida',
};

export async function parsearLetrapps(
  contenido: Buffer,
): Promise<ArchivoLetrapps> {
  return interpretarLetrapps(await extraerTextos(contenido));
}

export function interpretarLetrapps(textos: TextoPdf[]): ArchivoLetrapps {
  // "3° Básico A • Medición N° 1"
  const encabezado = textos
    .map((t) => /^(.*) MEDICION N (\d+)$/.exec(normalizarTexto(t.texto)))
    .find((coincidencia) => coincidencia !== null);
  if (!encabezado) {
    throw new FormatoInvalidoError('No se encontró el curso y la medición');
  }
  const { nivel, letra } = leerCurso(encabezado[1]);

  const lectura = textos.find((t) => t.texto.startsWith('Lectura:'));
  const textoLeido = lectura?.texto.slice('Lectura:'.length).trim() || null;

  const paginas = agruparPorPagina(textos);
  const pagina1 = paginas.find((p) => p.pagina === 1)?.textos ?? [];
  const filas = leerFilas(paginas, leerColumnas(pagina1));
  if (filas.length === 0) {
    throw new FormatoInvalidoError('El archivo no trae alumnos');
  }

  return { nivel, letra, medicion: Number(encabezado[2]), textoLeido, filas };
}

interface Columnas {
  /** En la página 1 las filas empiezan bajo esta altura. */
  yEncabezado: number;
  nombre: number;
  ppm: number;
}

/** Posición de las columnas, según el encabezado de la página 1. */
function leerColumnas(pagina1: readonly TextoPdf[]): Columnas {
  const nombre = pagina1.find(
    (t) => normalizarTexto(t.texto) === 'NOMBRE DEL ESTUDIANTE',
  );
  const linea = nombre ? mismaLinea(pagina1, nombre.y) : [];
  const [ppm, velocidad, calidad] = ['PPM', 'VELOCIDAD', 'CALIDAD'].map(
    (etiqueta) => linea.find((t) => normalizarTexto(t.texto) === etiqueta),
  );
  if (!nombre || !ppm || !velocidad || !calidad) {
    throw new FormatoInvalidoError(
      'No se encontraron las columnas "Nombre del Estudiante", "PPM", "Velocidad" y "Calidad"',
    );
  }
  return { yEncabezado: nombre.y, nombre: nombre.x, ppm: ppm.x };
}

/** Cada fila empieza en su `#`, a la izquierda del nombre. */
function leerFilas(
  paginas: readonly PaginaPdf[],
  columnas: Columnas,
): FilaLetrapps[] {
  const filas: FilaLetrapps[] = [];

  for (const { pagina, textos: dePagina } of paginas) {
    // Desde los gráficos hacia abajo no hay filas.
    const graficos = dePagina.find(
      (t) => normalizarTexto(t.texto) === 'CATEGORIA DE VELOCIDAD LECTORA',
    );
    const visibles = graficos
      ? dePagina.filter((t) => t.y > graficos.y)
      : dePagina;
    const ordenados = ordenarPorPosicion(visibles);

    // La página 2 no repite el encabezado de columnas: usa las de la 1.
    const anclas = ordenados.filter(
      (t) =>
        /^\d+$/.test(t.texto) &&
        t.x < columnas.nombre - 2 &&
        (pagina !== 1 || t.y < columnas.yEncabezado - TOLERANCIA_LINEA),
    );
    const franjas = anclas.map((ancla) => ({
      yMax: ancla.y + TOLERANCIA_LINEA,
      yMin: ancla.y - MARGEN_NOMBRE_INFERIOR,
      yMinExclusivo: true,
    }));
    const textosPorFila = extraerFranjasY(ordenados, franjas);

    for (const [i, ancla] of anclas.entries()) {
      const fila = armarFila(ancla, textosPorFila[i], columnas);
      if (fila) filas.push(fila);
    }
  }
  return filas;
}

function armarFila(
  ancla: TextoPdf,
  textosOrdenados: readonly TextoPdf[],
  columnas: Columnas,
): FilaLetrapps | null {
  // `textosOrdenados` ya viene acotado a `(ancla.y - 12, ancla.y + TOLERANCIA_LINEA]`,
  // cubriendo nombres en dos líneas sin alcanzar el encabezado repetido en página 2.
  const nombre = textosOrdenados
    .filter((t) => t.x >= columnas.nombre - 2 && t.x <= columnas.ppm - 15)
    .map((t) => t.texto)
    .join(' ');
  const linea = mismaLinea(textosOrdenados, ancla.y);
  const ppm = linea.find((t) => /ppm$/i.test(t.texto));

  const fila: FilaLetrapps = {
    fila: Number(ancla.texto),
    nombre,
    ppm: null,
    velocidad: null,
    calidad: null,
  };
  // shortcut: la muestra no trae ausentes; ajustar cuando se vea uno.
  // Un número solo (sin nombre ni PPM) no es una fila.
  if (!ppm) return nombre ? { ...fila, sinResultado: true } : null;
  if (!nombre) return { ...fila, error: 'Falta el nombre del alumno' };

  const valor = /^(\d+)\s*ppm$/i.exec(ppm.texto);
  if (!valor) return { ...fila, error: `PPM no válido: "${ppm.texto}"` };

  // Por orden y no por columna: la calidad va centrada, a la izquierda de su título.
  const [textoVelocidad = '', textoCalidad = ''] = linea
    .filter((t) => t.x > ppm.x)
    .map((t) => t.texto);
  const velocidad = VELOCIDADES[normalizarTexto(textoVelocidad)];
  if (!velocidad) {
    return { ...fila, error: `Velocidad no reconocida: "${textoVelocidad}"` };
  }
  const calidad = CALIDADES[normalizarTexto(textoCalidad)];
  if (!calidad) {
    return { ...fila, error: `Calidad no reconocida: "${textoCalidad}"` };
  }
  return { ...fila, ppm: Number(valor[1]), velocidad, calidad };
}
