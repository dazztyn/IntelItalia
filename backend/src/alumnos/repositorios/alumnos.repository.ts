import { Types } from 'mongoose';
import { AlumnoDocument, DatosPie } from '../alumno.schema';
import {
  DatosAlumno,
  DatosPersonalesAlumno,
  MatriculaActivaCurso,
} from '../interfaces/datos-alumno.interface';

export abstract class AlumnosRepository {
  abstract crear(datos: DatosAlumno): Promise<AlumnoDocument>;
  /** Con `save()`, para que corra el `pre('validate')` del esquema. */
  abstract guardar(alumno: AlumnoDocument): Promise<AlumnoDocument>;
  /** Aplica cambios de identificación/nombre y persiste corriendo `pre('validate')`. */
  abstract actualizarDatosPersonales(
    alumno: AlumnoDocument,
    cambios: Partial<DatosPersonalesAlumno>,
  ): Promise<AlumnoDocument>;
  abstract buscarPorId(id: Types.ObjectId): Promise<AlumnoDocument | null>;
  abstract buscarPorRut(rutNormalizado: string): Promise<AlumnoDocument | null>;
  abstract buscarPorIpe(ipe: string): Promise<AlumnoDocument | null>;
  abstract buscarPorRutsEIpes(
    rutsNormalizados: string[],
    ipesNormalizados: string[],
  ): Promise<AlumnoDocument[]>;
  abstract listarPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]>;
  abstract listarActivosPorCursos(
    cursoIds: Types.ObjectId[],
    anio: number,
  ): Promise<MatriculaActivaCurso[]>;
  abstract listarTodosPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]>;
  abstract buscarPorNombreEnCurso(
    claveNombre: string,
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]>;
  abstract obtenerDatosPie(
    alumnoId: Types.ObjectId,
  ): Promise<DatosPie | undefined>;
}
