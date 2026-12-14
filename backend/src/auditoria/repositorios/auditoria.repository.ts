import type { NuevoRegistroAuditoria } from '../../comun/auditoria';
import type { RegistroAuditoriaDocument } from '../schemas/registro-auditoria.schema';

export abstract class AuditoriaRepository {
  abstract registrar(datos: NuevoRegistroAuditoria): Promise<void>;
  abstract listarRecientes(
    limite?: number,
  ): Promise<RegistroAuditoriaDocument[]>;
}
