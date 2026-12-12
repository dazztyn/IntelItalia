export interface FilaAsistenciaFicticia {
  nombre: string;
  /** Total de la columna "Asistencia"; `null` la deja vacía. */
  presentes: number | null;
  /** Total de la columna "Inasistencia"; `null` la deja vacía. */
  ausentes: number | null;
}

export interface OpcionesAsistenciaFicticia {
  /** Texto del título después del guion, p. ej. "3° Básico A". */
  curso?: string;
  /** `null` omite el título (para probar un archivo sin él). */
  titulo?: string | null;
  mes?: string;
  anio?: string;
  filas: FilaAsistenciaFicticia[];
}
