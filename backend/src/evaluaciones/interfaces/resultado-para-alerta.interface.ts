import type { Types } from 'mongoose';
import type { Area } from '../../asignaturas/asignatura.schema';
import type { NivelNormalizado } from '../schemas/resultado-evaluacion.schema';

/** Lo que necesita el motor de alertas de un resultado ya clasificado. */
export interface ResultadoParaAlerta {
  alumnoId: Types.ObjectId;
  /** Código del instrumento (p. ej. "LETRAPPS"). */
  codigo: string;
  /** Momentos del instrumento, en su orden. */
  momentos: string[];
  momento: string;
  area: Area;
  nivelNormalizado: NivelNormalizado;
  /** Nivel de logro del DIA tal como viene (`nivelI`…); `null` en otros instrumentos. */
  nivelLogro: string | null;
}

/** Un resultado del año, para volver a clasificarlo. */
export interface ResultadoPorClasificar {
  id: Types.ObjectId;
  tipoEvaluacionId: Types.ObjectId;
  cursoId: Types.ObjectId;
  resultados: Record<string, unknown>;
  nivelNormalizado: NivelNormalizado | null;
}

export interface CambioNivelNormalizado {
  id: Types.ObjectId;
  nivelNormalizado: NivelNormalizado | null;
}
