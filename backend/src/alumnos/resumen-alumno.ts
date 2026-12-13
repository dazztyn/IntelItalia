import { AlumnoDocument } from './alumno.schema';

/** Datos del listado. Mapeo explícito: nunca `pie`, `nombreNormalizado` ni `matriculas`. */
export function resumenAlumno(alumno: AlumnoDocument) {
  return {
    id: alumno._id,
    rut: alumno.rut,
    ipe: alumno.ipe,
    nombres: alumno.nombres,
    apellidoPaterno: alumno.apellidoPaterno,
    apellidoMaterno: alumno.apellidoMaterno,
  };
}
