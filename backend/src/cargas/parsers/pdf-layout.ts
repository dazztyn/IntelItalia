import type { TextoPdf } from '../interfaces/texto-pdf.interface';

/** Distancia (en puntos) para considerar dos textos en la misma línea. */
export const TOLERANCIA_LINEA = 3;

export interface PaginaPdf {
  pagina: number;
  textos: TextoPdf[];
}

export interface FranjaY {
  yMax: number;
  yMin: number;
  /** Si es `true`, exige `t.y > yMin`; si es `false`, `t.y >= yMin`. */
  yMinExclusivo?: boolean;
}

/** Agrupa los textos por número de página en orden ascendente (una sola pasada). */
export function agruparPorPagina(textos: readonly TextoPdf[]): PaginaPdf[] {
  const porPagina = new Map<number, TextoPdf[]>();
  for (const texto of textos) {
    const lista = porPagina.get(texto.pagina);
    if (lista) lista.push(texto);
    else porPagina.set(texto.pagina, [texto]);
  }
  return [...porPagina.entries()]
    .sort(([a], [b]) => a - b)
    .map(([pagina, textosPagina]) => ({ pagina, textos: textosPagina }));
}

/** Orden de lectura de una página PDF: arriba hacia abajo (`y` desc) e izquierda a derecha (`x` asc). */
export function ordenarPorPosicion(textos: readonly TextoPdf[]): TextoPdf[] {
  return [...textos].sort((a, b) => b.y - a.y || a.x - b.x);
}

/** Textos a la misma altura `y` dentro de la tolerancia, ordenados de izquierda a derecha. */
export function mismaLinea(
  textos: readonly TextoPdf[],
  y: number,
  tolerancia = TOLERANCIA_LINEA,
): TextoPdf[] {
  return textos
    .filter((t) => Math.abs(t.y - y) <= tolerancia)
    .sort((a, b) => a.x - b.x);
}

/**
 * Algoritmo Sweep-Line sobre textos ya ordenados por `y` descendente.
 * Recibe franjas con `yMax` no creciente y devuelve los textos dentro de cada
 * franja en O(T) amortizado (preservando el orden por posición).
 */
export function extraerFranjasY(
  textosOrdenados: readonly TextoPdf[],
  franjas: readonly FranjaY[],
): TextoPdf[][] {
  const resultado: TextoPdf[][] = [];
  let inicio = 0;

  for (const { yMax, yMin, yMinExclusivo = false } of franjas) {
    while (
      inicio < textosOrdenados.length &&
      textosOrdenados[inicio].y > yMax
    ) {
      inicio++;
    }

    const enFranja: TextoPdf[] = [];
    for (let j = inicio; j < textosOrdenados.length; j++) {
      const texto = textosOrdenados[j];
      if (yMinExclusivo ? texto.y <= yMin : texto.y < yMin) break;
      enFranja.push(texto);
    }
    resultado.push(enFranja);
  }

  return resultado;
}
