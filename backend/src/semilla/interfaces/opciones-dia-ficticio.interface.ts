export interface OpcionesDiaFicticio {
  curso?: string;
  fechaDescarga?: string;
  area?: 'lenguaje' | 'matematica';
  filas: Array<[number | null, string, ...(string | number | null)[]]>;
  ejes?: string[];
  /** Formato de monitoreo: ejes temáticos en Matemática y columna "NIVEL DE LOGRO" (el último valor de cada fila). */
  monitoreo?: boolean;
}
