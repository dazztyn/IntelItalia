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
    if (alumnoIds.length === 0) return Promise.resolve([]);

    return this.asistenciaModel
      .find({
        alumnoId: { $in: alumnoIds },
        periodo: { $gte: `${anio}-01`, $lte: `${anio}-12` },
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

  async guardarMensualesLote(
    datos: RegistroAsistenciaMensual[],
  ): Promise<void> {
    if (datos.length === 0) return;

    const operaciones = datos.map(
      ({ alumnoId, cursoId, periodo, ...resto }) => ({
        updateOne: {
          filter: { alumnoId, cursoId, periodo },
          update: { $set: resto },
          upsert: true,
        },
      }),
    );

    await this.asistenciaModel.bulkWrite(operaciones);
  }
}
