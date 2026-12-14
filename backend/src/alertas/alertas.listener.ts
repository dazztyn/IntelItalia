import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  type CargaConfirmada,
  EVENTO_CARGA_CONFIRMADA,
} from '../cargas/eventos-carga';
import { MotorAlertasService } from './motor-alertas.service';

@Injectable()
export class AlertasListener {
  private readonly logger = new Logger('Alertas');

  constructor(private readonly motor: MotorAlertasService) {}

  @OnEvent(EVENTO_CARGA_CONFIRMADA)
  async recalcular({ cursoId, anio }: CargaConfirmada): Promise<void> {
    try {
      await this.motor.recalcularCurso(cursoId, anio);
    } catch {
      // La carga ya quedó guardada. Sin el error: podría traer datos personales.
      this.logger.error(
        `No se pudieron recalcular las alertas del curso ${String(cursoId)}`,
      );
    }
  }
}
