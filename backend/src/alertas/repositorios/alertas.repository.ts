import { Types } from 'mongoose';
import type {
  CambiosAlertasLote,
  NuevaAlerta,
} from '../interfaces/cambios-alertas-lote.interface';
import { Alerta, AlertaDocument } from '../schemas/alerta.schema';

export type { NuevaAlerta } from '../interfaces/cambios-alertas-lote.interface';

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
  /** Aplica creaciones, actualizaciones y cierres de alertas en un solo `bulkWrite`. */
  abstract aplicarCambiosLote(cambios: CambiosAlertasLote): Promise<void>;
}
