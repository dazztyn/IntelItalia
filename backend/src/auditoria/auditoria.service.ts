import { Injectable } from '@nestjs/common';
import { AuditoriaRepository } from './repositorios/auditoria.repository';
import type { RegistroAuditoriaDocument } from './schemas/registro-auditoria.schema';

const LIMITE_MAXIMO_REGISTROS = 200;

export function resumenAuditoria(registro: RegistroAuditoriaDocument) {
  return {
    id: String(registro._id),
    usuarioId: registro.usuarioId ? String(registro.usuarioId) : null,
    accion: registro.accion,
    recurso: registro.recurso,
    recursoId: registro.recursoId,
    alumnoId: registro.alumnoId ? String(registro.alumnoId) : null,
    ip: registro.ip,
    fecha: registro.fecha,
  };
}

@Injectable()
export class AuditoriaService {
  constructor(private readonly auditoriaRepo: AuditoriaRepository) {}

  async listarRecientes(limite = 100) {
    const acotado = Math.max(1, Math.min(limite, LIMITE_MAXIMO_REGISTROS));
    const registros = await this.auditoriaRepo.listarRecientes(acotado);
    return registros.map(resumenAuditoria);
  }
}
