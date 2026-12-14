import { Types } from 'mongoose';
import { RegistroAsistenciaMensual } from '../interfaces/datos-asistencia.interface';

export abstract class AsistenciasRepository {
  /** Meses del año de esos alumnos, en cualquier curso. */
  abstract listarPorAlumnos(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<RegistroAsistenciaMensual[]>;

  /** Crea o reemplaza la asistencia del alumno en ese curso y mes. */
  abstract guardarMensual(datos: RegistroAsistenciaMensual): Promise<void>;

  /** Crea o reemplaza varias asistencias mensuales en una sola operación en lote. */
  abstract guardarMensualesLote(
    datos: RegistroAsistenciaMensual[],
  ): Promise<void>;
}
