import type { NivelNormalizado } from './schemas/resultado-evaluacion.schema';
import type { TipoEvaluacion } from './schemas/tipo-evaluacion.schema';

// Traduce un resultado a bajo | medio | adecuado según `reglaNormalizacion`
// (docs/ARQUITECTURA.md, sección 4.3). Hoy solo se implementa `estandarNivel`
// (Letrapps); el DIA (`rangos`) sigue en `null` hasta que la escuela dé los cortes.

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

const ORDEN_NIVELES: NivelNormalizado[] = ['bajo', 'medio', 'adecuado'];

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
