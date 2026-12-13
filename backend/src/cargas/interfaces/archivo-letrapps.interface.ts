import type { Nivel } from '../../cursos/niveles';

export interface FilaLetrapps {
  /** `#` de la fila en el informe; también identifica la fila en la vista previa. */
  fila: number;
  nombre: string;
  ppm: number | null;
  velocidad: string | null;
  calidad: string | null;
  /** Fila con nombre pero sin PPM: el alumno no rindió. */
  sinResultado?: boolean;
  error?: string;
}

export interface ArchivoLetrapps {
  nivel: Nivel;
  letra: string | null;
  /** N° de la medición según el encabezado. */
  medicion: number;
  textoLeido: string | null;
  filas: FilaLetrapps[];
}
