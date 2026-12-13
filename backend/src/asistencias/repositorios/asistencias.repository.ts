import { RegistroAsistenciaMensual } from '../interfaces/datos-asistencia.interface';

export abstract class AsistenciasRepository {
  /** Crea o reemplaza la asistencia del alumno en ese curso y mes. */
  abstract guardarMensual(datos: RegistroAsistenciaMensual): Promise<void>;
}
