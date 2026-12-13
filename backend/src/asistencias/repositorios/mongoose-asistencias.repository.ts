import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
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

  listarPorAlumnos(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<RegistroAsistenciaMensual[]> {
    return this.asistenciaModel
      .find({
        alumnoId: { $in: alumnoIds },
        periodo: new RegExp(`^${anio}-`),
      })
      .lean()
      .exec();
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
