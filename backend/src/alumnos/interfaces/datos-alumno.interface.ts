import { Types } from 'mongoose';
import { DatosPie, EstadoMatricula } from '../alumno.schema';

export interface DatosAlumno {
  rut?: string | null;
  ipe?: string | null;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string | null;
  fechaNacimiento?: Date | null;
  matriculas?: Array<{
    anio: number;
    cursoId: Types.ObjectId;
    estado?: EstadoMatricula;
    fechaIngreso?: Date | null;
    fechaRetiro?: Date | null;
  }>;
  pie?: DatosPie;
}

/** Lo que se ingresa o corrige a mano: identificación y nombre. */
export type DatosPersonalesAlumno = Pick<
  DatosAlumno,
  'rut' | 'ipe' | 'nombres' | 'apellidoPaterno' | 'apellidoMaterno'
>;

/** Relación mínima para agregados (dashboard), sin datos personales. */
export interface MatriculaActivaCurso {
  alumnoId: Types.ObjectId;
  cursoId: Types.ObjectId;
}
