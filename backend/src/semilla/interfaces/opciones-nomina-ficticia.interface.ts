export interface FilaNominaFicticia {
  /** `null` deja la fila sin RUN. */
  run: string | null;
  /** Un salto de línea (`\n`) parte el nombre en dos líneas. */
  nombre: string;
  edad: number;
  /** "dd/mm/aaaa" */
  fechaIngreso: string;
  comuna: string;
  observacion?: string;
}

export interface OpcionesNominaFicticia {
  /** Texto completo, p. ej. "110 Enseñanza Básica 3° básico A". */
  curso?: string;
  titulo?: string;
  filas: FilaNominaFicticia[];
  /** Por defecto, las que caben. */
  filasPorPagina?: number;
  /** Si las páginas siguientes repiten el encabezado de la primera. */
  repetirEncabezadoColumnas?: boolean;
}
