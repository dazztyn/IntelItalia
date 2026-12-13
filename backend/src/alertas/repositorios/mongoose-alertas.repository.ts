import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Alerta, AlertaDocument } from '../schemas/alerta.schema';
import { AlertasRepository, NuevaAlerta } from './alertas.repository';

@Injectable()
export class MongooseAlertasRepository extends AlertasRepository {
  constructor(
    @InjectModel(Alerta.name)
    private readonly alertaModel: Model<AlertaDocument>,
  ) {
    super();
  }

  listarAbiertas(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<AlertaDocument[]> {
    return this.alertaModel
      .find({
        alumnoId: { $in: alumnoIds },
        anio,
        estado: { $in: ['activa', 'enSeguimiento'] },
      })
      .sort({ fechaDeteccion: 1 })
      .exec();
  }

  crear(datos: NuevaAlerta): Promise<AlertaDocument> {
    return this.alertaModel.create(datos);
  }

  async actualizar(
    id: Types.ObjectId,
    cambios: Partial<Alerta>,
  ): Promise<void> {
    await this.alertaModel
      .updateOne({ _id: id }, { $set: cambios }, { runValidators: true })
      .exec();
  }
}
