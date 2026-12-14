import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isObjectIdOrHexString, Model, Types } from 'mongoose';
import type { NuevoRegistroAuditoria } from '../../comun/auditoria';
import { traducirErrorMongoose } from '../../comun/mongoose-errores';
import {
  RegistroAuditoria,
  RegistroAuditoriaDocument,
} from '../schemas/registro-auditoria.schema';
import { AuditoriaRepository } from './auditoria.repository';

@Injectable()
export class MongooseAuditoriaRepository extends AuditoriaRepository {
  constructor(
    @InjectModel(RegistroAuditoria.name)
    private readonly modelo: Model<RegistroAuditoriaDocument>,
  ) {
    super();
  }

  async registrar(datos: NuevoRegistroAuditoria): Promise<void> {
    const usuarioId =
      datos.usuarioId && isObjectIdOrHexString(datos.usuarioId)
        ? new Types.ObjectId(String(datos.usuarioId))
        : null;

    const alumnoId =
      datos.alumnoId && isObjectIdOrHexString(datos.alumnoId)
        ? new Types.ObjectId(String(datos.alumnoId))
        : null;

    await traducirErrorMongoose(() =>
      this.modelo.create({
        usuarioId,
        accion: datos.accion,
        recurso: datos.recurso,
        recursoId: datos.recursoId ?? null,
        alumnoId,
        ip: datos.ip,
        fecha: datos.fecha ?? new Date(),
      }),
    );
  }

  listarRecientes(limite = 100): Promise<RegistroAuditoriaDocument[]> {
    return this.modelo.find().sort({ fecha: -1 }).limit(limite).exec();
  }
}
