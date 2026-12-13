import type { FilaNomina } from '../../cargas/interfaces/archivo-nomina.interface';
import type { AlumnoDocument, Matricula } from '../alumno.schema';

/** Qué hará la nómina con una fila (docs/ARQUITECTURA.md, sección 6.2.1). */
export interface AccionNomina {
  fila: FilaNomina;
  accion: 'crear' | 'matricular' | 'actualizar' | 'sinCambios' | 'error';
  /** `null` si todavía no existe (o si la fila no se pudo leer). */
  alumno: AlumnoDocument | null;
  /** La matrícula de este curso que cambia, en `actualizar`. */
  matricula?: Matricula;
  /** El nombre del SIGE difiere del guardado, que se conserva. */
  nombreDistinto: boolean;
  /** Sin nombres ni RUT: se guarda en la carga. */
  mensaje?: string;
}

export interface ResultadoNomina {
  filasGuardadas: number;
  errores: Array<{ fila: number; mensaje: string }>;
}
