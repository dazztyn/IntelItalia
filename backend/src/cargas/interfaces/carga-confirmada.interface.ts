import type { Types } from 'mongoose';
import type { FuenteCarga } from '../schemas/carga.schema';

/** Evento `carga.confirmada`: se emite cuando una carga guardó al menos una fila. */
export interface CargaConfirmada {
  cursoId: Types.ObjectId;
  anio: number;
  fuente: FuenteCarga;
}
