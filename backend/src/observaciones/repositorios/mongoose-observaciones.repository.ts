import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { traducirErrorMongoose } from '../../comun/mongoose-errores';
import type { DatosCrearObservacion } from '../interfaces/datos-observacion.interface';
import {
  Observacion,
  ObservacionDocument,
  type TipoObservacion,
} from '../observacion.schema';
import { ObservacionesRepository } from './observaciones.repository';

@Injectable()
export class MongooseObservacionesRepository extends ObservacionesRepository {
  constructor(
    @InjectModel(Observacion.name)
    private readonly observacionModel: Model<ObservacionDocument>,
  ) {
    super();
  }

  crear(datos: DatosCrearObservacion): Promise<ObservacionDocument> {
    return traducirErrorMongoose(() => this.observacionModel.create(datos));
  }

  listarPorAlumno(
    alumnoId: Types.ObjectId,
    anio: number,
    tiposPermitidos: readonly TipoObservacion[],
  ): Promise<ObservacionDocument[]> {
    if (tiposPermitidos.length === 0) return Promise.resolve([]);

    return this.observacionModel
      .find({
        alumnoId,
        anio,
        tipo: { $in: [...tiposPermitidos] },
      })
      .sort({ creadoEn: -1 })
      .exec();
  }
}
