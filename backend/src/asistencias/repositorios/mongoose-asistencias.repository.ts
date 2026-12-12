import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RegistroAsistenciaMensual } from '../interfaces/datos-asistencia.interface';
import { Asistencia, AsistenciaDocument } from '../schemas/asistencia.schema';
import { AsistenciasRepository } from './asistencias.repository';

@Injectable()
export class MongooseAsistenciasRepository extends AsistenciasRepository {
  constructor(
    @InjectModel(Asistencia.name)
    private readonly asistenciaModel: Model<AsistenciaDocument>,
  ) {
    super();
  }

  async guardarMensual(datos: RegistroAsistenciaMensual): Promise<void> {
    const { alumnoId, cursoId, periodo, ...resto } = datos;
    await this.asistenciaModel
      .updateOne(
        { alumnoId, cursoId, periodo },
        { $set: resto },
        { upsert: true, runValidators: true },
      )
      .exec();
  }
}
