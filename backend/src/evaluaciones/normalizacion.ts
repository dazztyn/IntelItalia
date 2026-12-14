import type { NivelNormalizado } from './schemas/resultado-evaluacion.schema';
import type { TipoEvaluacion } from './schemas/tipo-evaluacion.schema';

// Traduce un resultado a bajo | medio | adecuado según `reglaNormalizacion`
// (docs/ARQUITECTURA.md, sección 4.3). Se implementan `estandarNivel` (Letrapps)
// y `mapa` (DIA: nivel de logro de la Agencia).

/** `reglaNormalizacion` de tipo `estandarNivel`. */
export interface ReglaEstandarNivel {
  tipo: 'estandarNivel';
  /** Campos que cuentan; con varios, manda el peor. */
  campos: string[];
  /** Categorías bajo el estándar que todavía son `medio`; más abajo es `bajo`. */
  toleranciaMedio: number;
  /** Categoría esperada por nivel del curso ("1"…"8") y campo. */
  estandarPorNivel: Record<string, Record<string, string>>;
}

/** `reglaNormalizacion` de tipo `mapa`: el valor de un campo → nivel. */
export interface ReglaMapa {
  tipo: 'mapa';
  campo: string;
  mapa: Record<string, NivelNormalizado>;
}

const ORDEN_NIVELES: NivelNormalizado[] = ['bajo', 'medio', 'adecuado'];

function esReglaMapa(regla: unknown): regla is ReglaMapa {
  const r = regla as Partial<ReglaMapa> | null;
  return (
    r?.tipo === 'mapa' &&
    typeof r.campo === 'string' &&
    typeof r.mapa === 'object' &&
    r.mapa !== null
  );
}

function esReglaEstandarNivel(regla: unknown): regla is ReglaEstandarNivel {
  const r = regla as Partial<ReglaEstandarNivel> | null;
  return (
    r?.tipo === 'estandarNivel' &&
    Array.isArray(r.campos) &&
    typeof r.toleranciaMedio === 'number' &&
    typeof r.estandarPorNivel === 'object' &&
    r.estandarPorNivel !== null
  );
}

/** Categorías del campo, de menor a mayor (`tiposEvaluacion.campos[].orden`). */
function ordenDelCampo(campos: unknown, clave: string): string[] | null {
  if (!Array.isArray(campos)) return null;
  const campo = (campos as { clave?: unknown; orden?: unknown }[]).find(
    (c) => c.clave === clave,
  );
  return Array.isArray(campo?.orden) ? (campo.orden as string[]) : null;
}

/** `null` si la regla no aplica, el nivel no tiene estándar o falta un valor. */
export function normalizarResultado(
  tipo: Pick<TipoEvaluacion, 'campos' | 'reglaNormalizacion'>,
  nivelCurso: string,
  resultados: object,
): NivelNormalizado | null {
  const regla = tipo.reglaNormalizacion;
  if (esReglaMapa(regla)) {
    const valor = (resultados as Record<string, unknown>)[regla.campo];
    const nivel = typeof valor === 'string' ? regla.mapa[valor] : undefined;
    return nivel && ORDEN_NIVELES.includes(nivel) ? nivel : null;
  }
  if (!esReglaEstandarNivel(regla)) return null;
  const estandar = regla.estandarPorNivel[nivelCurso];
  if (!estandar || regla.campos.length === 0) return null;

  let peor = ORDEN_NIVELES.length - 1;
  for (const clave of regla.campos) {
    const orden = ordenDelCampo(tipo.campos, clave);
    const obtenido =
      orden?.indexOf(String((resultados as Record<string, unknown>)[clave])) ??
      -1;
    const esperado = orden?.indexOf(estandar[clave]) ?? -1;
    if (obtenido < 0 || esperado < 0) return null;

    const bajoElEstandar = esperado - obtenido;
    const nivel =
      bajoElEstandar <= 0 ? 2 : bajoElEstandar <= regla.toleranciaMedio ? 1 : 0;
    peor = Math.min(peor, nivel);
  }
  return ORDEN_NIVELES[peor];
}
