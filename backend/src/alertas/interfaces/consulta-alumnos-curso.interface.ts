import type { Types } from 'mongoose';
import type { AlumnoDocument } from '../../alumnos/alumno.schema';
import type { MatriculaActivaCurso } from '../../alumnos/interfaces/datos-alumno.interface';

export interface ConsultaAlumnosCurso {
  listarPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]>;
  listarActivosPorCursos(
    cursoIds: Types.ObjectId[],
    anio: number,
  ): Promise<MatriculaActivaCurso[]>;
}
