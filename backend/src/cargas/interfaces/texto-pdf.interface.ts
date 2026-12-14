/** Un texto del PDF con su posición (puntos, origen abajo a la izquierda). */
export interface TextoPdf {
  pagina: number;
  x: number;
  y: number;
  texto: string;
}
