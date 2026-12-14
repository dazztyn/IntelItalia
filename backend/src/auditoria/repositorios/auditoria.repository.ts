import type { NuevoRegistroAuditoria } from '../../comun/auditoria';

export abstract class AuditoriaRepository {
  abstract registrar(datos: NuevoRegistroAuditoria): Promise<void>;
}
