// shortcut: pdfjs-dist 3 (CommonJS) porque Jest no carga la 4 ni la 5, que solo traen
// módulos ES; subir de versión cuando el backend use módulos ES.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.js';
import { normalizarTexto } from '../../comun/texto';
import {
  ArchivoAsistencia,
  FilaAsistencia,
  TextoPdf,
} from '../interfaces/archivo-asistencia.interface';
import { FormatoInvalidoError, leerCurso } from './comun';

// Lector del "Registro de asistencia" mensual de Mi Aula (PDF, un archivo por
// curso y mes). Formato en docs/ARQUITECTURA.md, sección 4.4. Solo lee el curso,
// el mes, el N°, el nombre y los totales de cada fila: el detalle por día no se
// lee (minimización).

const MESES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];

/** Distancia (en puntos) para considerar dos textos en la misma línea. */
const TOLERANCIA = 3;

export async function parsearAsistencia(
  contenido: Buffer,
): Promise<ArchivoAsistencia> {
  return interpretarAsistencia(await extraerTextos(contenido));
}

/** Textos del PDF con su posición. Es lo único que depende de la librería. */
export async function extraerTextos(contenido: Buffer): Promise<TextoPdf[]> {
  let documento: Awaited<ReturnType<typeof getDocument>['promise']>;
  try {
    documento = await getDocument({
      data: new Uint8Array(contenido),
      // Mitigación del CVE-2024-4367: nunca evaluar código de las fuentes del PDF.
      isEvalSupported: false,
      verbosity: 0,
    }).promise;
  } catch {
    throw new FormatoInvalidoError('El archivo no es un PDF válido');
  }

  try {
    const textos: TextoPdf[] = [];
    for (let pagina = 1; pagina <= documento.numPages; pagina++) {
      const { items } = await (
        await documento.getPage(pagina)
      ).getTextContent();
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue;
        textos.push({
          pagina,
          x: item.transform[4] as number,
          y: item.transform[5] as number,
          texto: item.str.trim(),
        });
      }
    }
    return textos;
  } finally {
    await documento.destroy();
  }
}

export function interpretarAsistencia(textos: TextoPdf[]): ArchivoAsistencia {
  const titulo = textos.find((t) =>
    normalizarTexto(t.texto).startsWith('REGISTRO DE ASISTENCIA'),
  );
  if (!titulo) {
    throw new FormatoInvalidoError(
      'No se encontró el título "Registro de asistencia"',
    );
  }
  // "REGISTRO DE ASISTENCIA - 1° Básico A"
  const { nivel, letra } = leerCurso(
    titulo.texto.slice(titulo.texto.lastIndexOf('-') + 1),
  );

  const pagina1 = textos.filter((t) => t.pagina === 1);
  const mes = leerMes(valorDespuesDe(pagina1, 'MES'));
  const textoAnio = valorDespuesDe(pagina1, 'DE');
  if (!/^20\d{2}$/.test(textoAnio)) {
    throw new FormatoInvalidoError(`Año no reconocido: "${textoAnio}"`);
  }
  const anio = Number(textoAnio);

  const columnas = leerColumnas(pagina1);
  const filas = leerFilas(textos, columnas);
  if (filas.length === 0) {
    throw new FormatoInvalidoError('El archivo no trae alumnos');
  }

  return {
    nivel,
    letra,
    anio,
    periodo: `${anio}-${String(mes).padStart(2, '0')}`,
    filas,
  };
}

interface Columnas {
  /** Fin de la página 1 que ocupa el encabezado: las filas empiezan más abajo. */
  yEncabezado: number;
  nombre: number;
  dia1: number;
  asistencia: number;
  inasistencia: number;
}

/** Posición x de cada columna, según el encabezado de la página 1. */
function leerColumnas(pagina1: TextoPdf[]): Columnas {
  const nombre = pagina1.find(
    (t) => normalizarTexto(t.texto) === 'NOMBRE ALUMNO',
  );
  if (!nombre) {
    throw new FormatoInvalidoError('No se encontró la columna "Nombre Alumno"');
  }
  const encabezado = mismaLinea(pagina1, nombre.y);
  const buscar = (etiqueta: string) =>
    encabezado.find((t) => normalizarTexto(t.texto) === etiqueta)?.x;

  const dia1 = buscar('1');
  const asistencia = buscar('ASISTENCIA');
  const inasistencia = buscar('INASISTENCIA');
  if (dia1 === undefined || asistencia === undefined || !inasistencia) {
    throw new FormatoInvalidoError(
      'No se encontraron las columnas de días, "Asistencia" e "Inasistencia"',
    );
  }
  return {
    yEncabezado: nombre.y,
    nombre: nombre.x,
    dia1,
    asistencia,
    inasistencia,
  };
}

/**
 * Cada fila empieza en su N° (columna izquierda) y llega hasta el N° siguiente:
 * los nombres largos ocupan dos líneas y sus totales quedan más abajo que el N°.
 * Un texto no numérico en esa columna ("- ASIST") es el pie y cierra la tabla.
 */
function leerFilas(textos: TextoPdf[], columnas: Columnas): FilaAsistencia[] {
  const filas: FilaAsistencia[] = [];
  const paginas = [...new Set(textos.map((t) => t.pagina))].sort(
    (a, b) => a - b,
  );

  for (const pagina of paginas) {
    const dePagina = textos.filter((t) => t.pagina === pagina);
    // La página 2 no repite el encabezado: usa las columnas de la 1.
    const anclas = dePagina
      .filter(
        (t) =>
          t.x < columnas.nombre - 2 &&
          (pagina !== 1 || t.y < columnas.yEncabezado - TOLERANCIA),
      )
      .sort((a, b) => b.y - a.y);

    for (const [i, ancla] of anclas.entries()) {
      if (!/^\d+$/.test(ancla.texto)) return filas; // pie
      const limiteInferior = anclas[i + 1]?.y ?? -Infinity;
      const enFila = dePagina.filter(
        (t) =>
          t.x >= columnas.nombre - 2 &&
          t.y <= ancla.y + TOLERANCIA &&
          t.y > limiteInferior + TOLERANCIA,
      );
      filas.push(armarFila(Number(ancla.texto), enFila, columnas));
    }
  }
  return filas;
}

function armarFila(
  numero: number,
  textos: TextoPdf[],
  columnas: Columnas,
): FilaAsistencia {
  const nombre = textos
    .filter((t) => t.x < columnas.dia1 - 5)
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map((t) => t.texto)
    .join(' ');
  // Los totales van alineados a la derecha: cada uno pertenece a la última
  // columna cuyo encabezado empieza a su izquierda.
  const total = (desde: number, hasta: number) =>
    textos
      .filter((t) => t.x >= desde - 2 && t.x < hasta - 2)
      .map((t) => t.texto)
      .join('');
  const presentes = total(columnas.asistencia, columnas.inasistencia);
  const ausentes = total(columnas.inasistencia, Infinity);

  const fila: FilaAsistencia = {
    fila: numero,
    nombre,
    diasPresente: null,
    diasTrabajados: null,
  };
  if (!/^\d+$/.test(presentes) || !/^\d+$/.test(ausentes)) {
    return { ...fila, error: 'Faltan los totales de asistencia' };
  }

  const diasPresente = Number(presentes);
  const diasTrabajados = diasPresente + Number(ausentes);
  // 0 y 0: no estuvo matriculado ese mes. Es "sin resultado", nunca 0%.
  if (diasTrabajados === 0) return { ...fila, sinResultado: true };
  if (!nombre) return { ...fila, error: 'Falta el nombre del alumno' };
  if (diasTrabajados > 31) {
    return { ...fila, error: `Días trabajados imposibles: ${diasTrabajados}` };
  }
  return { ...fila, diasPresente, diasTrabajados };
}

function mismaLinea(textos: TextoPdf[], y: number): TextoPdf[] {
  return textos
    .filter((t) => Math.abs(t.y - y) <= TOLERANCIA)
    .sort((a, b) => a.x - b.x);
}

/** Texto a la derecha de una etiqueta del encabezado: "MES:" → "SEPTIEMBRE". */
function valorDespuesDe(textos: TextoPdf[], etiqueta: string): string {
  const marca = textos.find((t) => normalizarTexto(t.texto) === etiqueta);
  const valor = marca
    ? mismaLinea(textos, marca.y).find((t) => t.x > marca.x)
    : undefined;
  if (!valor) {
    throw new FormatoInvalidoError(
      `No se encontró "${etiqueta}:" en el encabezado`,
    );
  }
  return valor.texto;
}

function leerMes(texto: string): number {
  const nombre = normalizarTexto(texto).replace('SETIEMBRE', 'SEPTIEMBRE');
  const mes = MESES.indexOf(nombre) + 1;
  if (mes === 0)
    throw new FormatoInvalidoError(`Mes no reconocido: "${texto}"`);
  return mes;
}
