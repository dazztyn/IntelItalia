export interface FilaLetrappsFicticia {
  /** Un salto de línea (`\n`) parte el nombre en dos líneas. */
  nombre: string;
  /** `null` deja la fila sin PPM ni categorías (el alumno no rindió). */
  ppm: number | null;
  velocidad?: string;
  calidad?: string;
}

export interface OpcionesLetrappsFicticio {
  /** P. ej. "3° Básico A". */
  curso?: string;
  medicion?: number;
  textoLeido?: string;
  /** Reemplaza la línea "curso • Medición N° X"; `null` la omite. */
  encabezado?: string | null;
  filas: FilaLetrappsFicticia[];
}
