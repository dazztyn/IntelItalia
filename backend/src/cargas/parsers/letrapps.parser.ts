import { normalizarTexto } from '../../comun/texto';
import { TextoPdf } from '../interfaces/archivo-asistencia.interface';
import {
  ArchivoLetrapps,
  FilaLetrapps,
} from '../interfaces/archivo-letrapps.interface';
import { FormatoInvalidoError, leerCurso } from './comun';
import { extraerTextos } from './pdf';

// Lector del informe por curso de Letrapps (PDF, un archivo por curso y medición).
// Formato en docs/ARQUITECTURA.md, sección 4.4. No trae RUT ni año.

/** Distancia (en puntos) para considerar dos textos en la misma línea. */
const TOLERANCIA = 3;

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

  const filas = leerFilas(textos, leerColumnas(textos));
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
function leerColumnas(textos: TextoPdf[]): Columnas {
  const pagina1 = textos.filter((t) => t.pagina === 1);
  const nombre = pagina1.find(
    (t) => normalizarTexto(t.texto) === 'NOMBRE DEL ESTUDIANTE',
  );
  const linea = nombre
    ? pagina1.filter((t) => Math.abs(t.y - nombre.y) <= TOLERANCIA)
    : [];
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
function leerFilas(textos: TextoPdf[], columnas: Columnas): FilaLetrapps[] {
  const filas: FilaLetrapps[] = [];
  const paginas = [...new Set(textos.map((t) => t.pagina))].sort(
    (a, b) => a - b,
  );

  for (const pagina of paginas) {
    let dePagina = textos.filter((t) => t.pagina === pagina);
    // Desde los gráficos hacia abajo no hay filas.
    const graficos = dePagina.find(
      (t) => normalizarTexto(t.texto) === 'CATEGORIA DE VELOCIDAD LECTORA',
    );
    if (graficos) dePagina = dePagina.filter((t) => t.y > graficos.y);

    // La página 2 no repite el encabezado de columnas: usa las de la 1.
    const anclas = dePagina
      .filter(
        (t) =>
          /^\d+$/.test(t.texto) &&
          t.x < columnas.nombre - 2 &&
          (pagina !== 1 || t.y < columnas.yEncabezado - TOLERANCIA),
      )
      .sort((a, b) => b.y - a.y);

    for (const ancla of anclas) {
      const fila = armarFila(ancla, dePagina, columnas);
      if (fila) filas.push(fila);
    }
  }
  return filas;
}

function armarFila(
  ancla: TextoPdf,
  dePagina: TextoPdf[],
  columnas: Columnas,
): FilaLetrapps | null {
  // El margen hacia abajo cubre un nombre en dos líneas sin alcanzar el encabezado
  // del informe, que en la página 2 se repite 17 puntos más abajo.
  const nombre = dePagina
    .filter(
      (t) =>
        t.x >= columnas.nombre - 2 &&
        t.x <= columnas.ppm - 15 &&
        t.y > ancla.y - 12 &&
        t.y <= ancla.y + TOLERANCIA,
    )
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map((t) => t.texto)
    .join(' ');
  const linea = dePagina
    .filter((t) => Math.abs(t.y - ancla.y) <= TOLERANCIA)
    .sort((a, b) => a.x - b.x);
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
