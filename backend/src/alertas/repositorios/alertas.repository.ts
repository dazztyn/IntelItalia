import { Types } from 'mongoose';
import { Alerta, AlertaDocument } from '../schemas/alerta.schema';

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

export abstract class AlertasRepository {
  /** Alertas `activa` o `enSeguimiento` del año. */
  abstract listarAbiertas(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<AlertaDocument[]>;
  abstract crear(datos: NuevaAlerta): Promise<AlertaDocument>;
  abstract actualizar(
    id: Types.ObjectId,
    cambios: Partial<Alerta>,
  ): Promise<void>;
}
