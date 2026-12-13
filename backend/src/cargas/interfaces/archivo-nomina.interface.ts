import type { Nivel } from '../../cursos/niveles';

// La edad y la comuna del archivo no se devuelven (minimización).
export interface FilaNomina {
  /** N/L de la nómina; también identifica la fila en la vista previa. */
  fila: number;
  /** "12345678-5" (normalizado). */
  rut: string | null;
  /** En vez del RUT, cuando el número empieza en 100 millones. */
  ipe: string | null;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  nombres: string;
  /** "AAAA-MM-DD" (texto, sin zona horaria). */
  fechaIngreso: string | null;
  /** "AAAA-MM-DD", de "RET. dd/mm/aaaa". */
  fechaRetiro: string | null;
  error?: string;
}

export interface ArchivoNomina {
  nivel: Nivel;
  letra: string | null;
  /** Año de las fechas de incorporación si todas coinciden; si no, `null`. */
  anioDetectado: number | null;
  filas: FilaNomina[];
}
