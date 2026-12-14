import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  EstadoAlumno,
  EstadoAlumnoDocument,
} from '../schemas/estado-alumno.schema';
import { EstadosAlumnoRepository } from './estados-alumno.repository';

@Injectable()
export class MongooseEstadosAlumnoRepository extends EstadosAlumnoRepository {
  constructor(
    @InjectModel(EstadoAlumno.name)
    private readonly estadoModel: Model<EstadoAlumnoDocument>,
  ) {
    super();
  }

  async guardar({ alumnoId, anio, ...resto }: EstadoAlumno): Promise<void> {
    await this.estadoModel
      .updateOne(
        { alumnoId, anio },
        { $set: resto },
        { upsert: true, runValidators: true },
      )
      .exec();
  }

  buscar(
    alumnoId: Types.ObjectId,
    anio: number,
  ): Promise<EstadoAlumnoDocument | null> {
    return this.estadoModel.findOne({ alumnoId, anio }).exec();
  }

  listarPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<EstadoAlumnoDocument[]> {
    return this.estadoModel.find({ cursoId, anio }).exec();
  }

  listarPorCursos(
    cursoIds: Types.ObjectId[],
    anio: number,
  ): Promise<EstadoAlumnoDocument[]> {
    return this.estadoModel.find({ cursoId: { $in: cursoIds }, anio }).exec();
  }
}
