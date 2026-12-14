import { Nivel } from '../../cursos/niveles';

export interface FilaDia {
  fila: number;
  numeroLista: number | null;
  nombre: string;
  porcentajesPorEje: Record<string, number> | null;
  porcentajeLogro: number | null;
  /** Nivel de logro de la Agencia (`nivelI` | `nivelII` | `nivelIII`); solo en monitoreo. */
  nivelLogro: string | null;
  error?: string;
}

export interface ArchivoDia {
  nivel: Nivel;
  letra: string | null;
  anio: number;
  area: 'lenguaje' | 'matematica';
  ejes: string[];
  /** El archivo trae la columna "NIVEL DE LOGRO" (monitoreo; el diagnóstico no). */
  conNivelLogro: boolean;
  filas: FilaDia[];
}
