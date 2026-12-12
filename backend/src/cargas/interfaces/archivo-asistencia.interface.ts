import type { Nivel } from '../../cursos/niveles';

/** Un texto del PDF con su posición (puntos, origen abajo a la izquierda). */
export interface TextoPdf {
  pagina: number;
  x: number;
  y: number;
  texto: string;
}

export interface FilaAsistencia {
  /** N° de la fila en el informe; también identifica la fila en la vista previa. */
  fila: number;
  nombre: string;
  diasPresente: number | null;
  diasTrabajados: number | null;
  /** 0 y 0: el alumno no estuvo matriculado ese mes. */
  sinResultado?: boolean;
  error?: string;
}

export interface ArchivoAsistencia {
  nivel: Nivel;
  letra: string | null;
  anio: number;
  /** "2026-09" */
  periodo: string;
  filas: FilaAsistencia[];
}
