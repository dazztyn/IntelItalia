import { normalizarTexto } from './texto';

/** Similitud mínima entre dos palabras individuales para considerarlas emparejables. */
const UMBRAL_PALABRA = 0.6;
/** Similitud mínima global (Jaccard suave) para sugerir un candidato. */
const UMBRAL_NOMBRE_DEFECTO = 0.45;
const LIMITE_CANDIDATOS_DEFECTO = 5;

/** Distancia de edición de Levenshtein con memoria O(min(|a|, |b|)). */
export function distanciaLevenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a];
  let anterior = Array.from({ length: corta.length + 1 }, (_, i) => i);
  let actual = new Array<number>(corta.length + 1);

  for (let i = 1; i <= larga.length; i++) {
    actual[0] = i;
    for (let j = 1; j <= corta.length; j++) {
      const costo = larga[i - 1] === corta[j - 1] ? 0 : 1;
      actual[j] = Math.min(
        actual[j - 1] + 1,
        anterior[j] + 1,
        anterior[j - 1] + costo,
      );
    }
    [anterior, actual] = [actual, anterior];
  }

  return anterior[corta.length];
}

/** Similitud normalizada en [0, 1] entre dos palabras ya normalizadas. */
export function similitudPalabra(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLargo = Math.max(a.length, b.length);
  return 1 - distanciaLevenshtein(a, b) / maxLargo;
}

/**
 * Similitud entre dos nombres completos en [0, 1], independiente del orden de
 * palabras: combina Jaccard sobre tokens con emparejamiento greedy por
 * Levenshtein para tolerar errores de tipeo, sobrenombres y nombres omitidos.
 */
export function similitudNombre(a: string, b: string): number {
  const tokensA = normalizarTexto(a).split(' ').filter(Boolean);
  const tokensB = normalizarTexto(b).split(' ').filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const pares: Array<{ i: number; j: number; similitud: number }> = [];
  for (let i = 0; i < tokensA.length; i++) {
    for (let j = 0; j < tokensB.length; j++) {
      const similitud = similitudPalabra(tokensA[i], tokensB[j]);
      if (similitud >= UMBRAL_PALABRA) {
        pares.push({ i, j, similitud });
      }
    }
  }
  pares.sort((p1, p2) => p2.similitud - p1.similitud);

  const usadosA = new Set<number>();
  const usadosB = new Set<number>();
  let sumaSimilitud = 0;
  let emparejadas = 0;

  for (const { i, j, similitud } of pares) {
    if (usadosA.has(i) || usadosB.has(j)) continue;
    usadosA.add(i);
    usadosB.add(j);
    sumaSimilitud += similitud;
    emparejadas++;
  }

  if (emparejadas === 0) return 0;
  const union = tokensA.length + tokensB.length - emparejadas;
  return sumaSimilitud / union;
}

export interface OpcionesSugerencia {
  umbral?: number;
  limite?: number;
}

/**
 * Devuelve hasta `limite` candidatos ordenados de mayor a menor parecido con
 * `nombreBuscado`, filtrando los que no superen `umbral`.
 */
export function sugerirCandidatosSimilares<T>(
  nombreBuscado: string,
  candidatos: readonly T[],
  obtenerNombre: (candidato: T) => string,
  opciones: OpcionesSugerencia = {},
): T[] {
  const umbral = opciones.umbral ?? UMBRAL_NOMBRE_DEFECTO;
  const limite = opciones.limite ?? LIMITE_CANDIDATOS_DEFECTO;

  return candidatos
    .map((candidato) => ({
      candidato,
      puntaje: similitudNombre(nombreBuscado, obtenerNombre(candidato)),
    }))
    .filter(({ puntaje }) => puntaje >= umbral)
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, limite)
    .map(({ candidato }) => candidato);
}
