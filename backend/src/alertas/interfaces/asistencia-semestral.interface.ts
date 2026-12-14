import type { DatosAsistenciaMensual } from '../../asistencias/interfaces/datos-asistencia.interface';
import type { Severidad } from '../schemas/alerta.schema';

/** "desde" inclusivo y "hasta" exclusivo; `null` = sin límite. */
export interface RangoAsistencia {
  desde: number | null;
  hasta: number | null;
  categoria: string;
  severidad: Severidad | 'ninguna';
}

export interface Semestre {
  codigo: string;
  /** Meses 1–12. */
  meses: number[];
}

/** `parametros` de la regla `asistencia`. */
export interface ParametrosAsistencia {
  rangos: RangoAsistencia[];
  semestres: Semestre[];
}

export type RegistroMensual = Pick<
  DatosAsistenciaMensual,
  'periodo' | 'diasPresente' | 'diasTrabajados'
>;

export interface AsistenciaSemestre {
  /** p. ej. "2026-S2". */
  periodo: string;
  diasPresente: number;
  diasTrabajados: number;
  porcentaje: number;
  categoria: string;
  severidad: Severidad | 'ninguna';
}

export interface SemestreEvaluado {
  semestre: AsistenciaSemestre;
  rango: RangoAsistencia;
}
