import { Types } from 'mongoose';
import {
  EstadoAlumno,
  EstadoAlumnoDocument,
} from '../schemas/estado-alumno.schema';

export abstract class EstadosAlumnoRepository {
  /** Crea o reemplaza el estado del alumno en ese año. */
  abstract guardar(estado: EstadoAlumno): Promise<void>;
  /** Crea o reemplaza varios estados en un solo `bulkWrite`. */
  abstract guardarVarios(estados: EstadoAlumno[]): Promise<void>;
  abstract buscar(
    alumnoId: Types.ObjectId,
    anio: number,
  ): Promise<EstadoAlumnoDocument | null>;
  abstract listarPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<EstadoAlumnoDocument[]>;
  abstract listarPorCursos(
    cursoIds: Types.ObjectId[],
    anio: number,
  ): Promise<EstadoAlumnoDocument[]>;
}
