import {
  ReglaAlerta,
  ReglaAlertaDocument,
} from '../schemas/regla-alerta.schema';

export abstract class ReglasAlertaRepository {
  /** Crea las que falten, sin modificar las existentes. */
  abstract asegurarIniciales(reglas: ReglaAlerta[]): Promise<void>;
  abstract listarActivas(): Promise<ReglaAlertaDocument[]>;
  abstract buscarPorCodigo(codigo: string): Promise<ReglaAlertaDocument | null>;
}
