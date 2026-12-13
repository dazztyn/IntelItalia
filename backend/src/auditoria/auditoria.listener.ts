import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  EVENTO_AUDITORIA_ACCESO,
  type NuevoRegistroAuditoria,
} from '../comun/auditoria';
import { AuditoriaRepository } from './auditoria.repository';

@Injectable()
export class AuditoriaListener {
  private readonly logger = new Logger('Auditoria');

  constructor(private readonly auditoriaRepo: AuditoriaRepository) {}

  @OnEvent(EVENTO_AUDITORIA_ACCESO, { async: true })
  async manejarEventoAcceso(datos: NuevoRegistroAuditoria): Promise<void> {
    try {
      await this.auditoriaRepo.registrar(datos);
    } catch (error) {
      this.logger.error(`Error al registrar auditoría: ${error}`);
    }
  }
}
