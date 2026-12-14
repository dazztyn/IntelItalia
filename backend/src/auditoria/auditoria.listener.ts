import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  EVENTO_AUDITORIA_ACCESO,
  type NuevoRegistroAuditoria,
} from '../comun/auditoria';
import { AuditoriaRepository } from './repositorios/auditoria.repository';

@Injectable()
export class AuditoriaListener implements OnModuleDestroy {
  private readonly logger = new Logger('Auditoria');
  private readonly pendientes = new Set<Promise<void>>();

  constructor(private readonly auditoriaRepo: AuditoriaRepository) {}

  @OnEvent(EVENTO_AUDITORIA_ACCESO, { async: true })
  manejarEventoAcceso(datos: NuevoRegistroAuditoria): Promise<void> {
    const tarea = this.registrar(datos);
    this.pendientes.add(tarea);
    void tarea.finally(() => {
      this.pendientes.delete(tarea);
    });
    return tarea;
  }

  /** Espera las auditorías en curso antes de que Mongoose cierre la conexión. */
  async onModuleDestroy(): Promise<void> {
    await new Promise<void>((resolver) => setImmediate(resolver));
    while (this.pendientes.size > 0) {
      await Promise.allSettled([...this.pendientes]);
    }
  }

  private async registrar(datos: NuevoRegistroAuditoria): Promise<void> {
    try {
      await this.auditoriaRepo.registrar(datos);
    } catch (error) {
      this.logger.error(`Error al registrar auditoría: ${error}`);
    }
  }
}
