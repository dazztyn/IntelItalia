import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  ReglaAlerta,
  ReglaAlertaDocument,
} from '../schemas/regla-alerta.schema';
import { ReglasAlertaRepository } from './reglas-alerta.repository';

@Injectable()
export class MongooseReglasAlertaRepository extends ReglasAlertaRepository {
  constructor(
    @InjectModel(ReglaAlerta.name)
    private readonly reglaModel: Model<ReglaAlertaDocument>,
  ) {
    super();
  }

  async asegurarIniciales(reglas: ReglaAlerta[]): Promise<void> {
    await this.reglaModel.bulkWrite(
      reglas.map((regla) => ({
        updateOne: {
          filter: { codigo: regla.codigo },
          update: { $setOnInsert: regla },
          upsert: true,
        },
      })),
    );
  }

  listarActivas(): Promise<ReglaAlertaDocument[]> {
    return this.reglaModel.find({ activa: true }).exec();
  }

  buscarPorCodigo(codigo: string): Promise<ReglaAlertaDocument | null> {
    return this.reglaModel.findOne({ codigo }).exec();
  }
}
