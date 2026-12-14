import type { Types } from 'mongoose';
import type { TipoObservacion } from '../observacion.schema';

export interface DatosCrearObservacion {
  alumnoId: Types.ObjectId;
  cursoId: Types.ObjectId;
  anio: number;
  tipo: TipoObservacion;
  detalle: string;
  autorId: Types.ObjectId;
}
