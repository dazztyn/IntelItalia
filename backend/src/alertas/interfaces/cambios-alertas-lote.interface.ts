import type { Types } from 'mongoose';
import type { Alerta } from '../schemas/alerta.schema';

export type NuevaAlerta = Pick<
  Alerta,
  | 'alumnoId'
  | 'anio'
  | 'tipo'
  | 'area'
  | 'severidad'
  | 'detalle'
  | 'fechaDeteccion'
>;

export type NuevaAlertaConId = NuevaAlerta & {
  _id: Types.ObjectId;
};

export interface ActualizacionAlertaLote {
  id: Types.ObjectId;
  severidad: Alerta['severidad'];
  detalle: Alerta['detalle'];
}

export interface CierreAlertaLote {
  id: Types.ObjectId;
  cerradaEn: Date;
  cerradaPor: Types.ObjectId | null;
  comentarioCierre: string;
}

export interface CambiosAlertasLote {
  crear: NuevaAlertaConId[];
  actualizar: ActualizacionAlertaLote[];
  cerrar: CierreAlertaLote[];
}
