import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  DatosAliasNombre,
  MapaAliasNombres,
} from '../interfaces/alias-nombre.interface';
import {
  AliasNombre,
  AliasNombreDocument,
} from '../schemas/alias-nombre.schema';
import { AliasNombresRepository } from './alias-nombres.repository';

@Injectable()
export class MongooseAliasNombresRepository extends AliasNombresRepository {
  constructor(
    @InjectModel(AliasNombre.name)
    private readonly aliasModel: Model<AliasNombreDocument>,
  ) {
    super();
  }

  async listarPorFuenteYCurso(
    fuente: string,
    cursoId: Types.ObjectId,
  ): Promise<MapaAliasNombres> {
    const alias = await this.aliasModel.find({ fuente, cursoId }).exec();
    return new Map(
      alias.map(({ clave, alumnoId }) => [clave, String(alumnoId)]),
    );
  }

  async guardar({
    fuente,
    cursoId,
    clave,
    alumnoId,
    creadoPor,
  }: DatosAliasNombre): Promise<void> {
    await this.aliasModel
      .updateOne(
        { fuente, cursoId, clave },
        { $set: { alumnoId, creadoPor } },
        { upsert: true },
      )
      .exec();
  }

  async guardarVarios(datos: DatosAliasNombre[]): Promise<void> {
    if (datos.length === 0) return;

    const operaciones = datos.map(
      ({ fuente, cursoId, clave, alumnoId, creadoPor }) => ({
        updateOne: {
          filter: { fuente, cursoId, clave },
          update: { $set: { alumnoId, creadoPor } },
          upsert: true,
        },
      }),
    );

    await this.aliasModel.bulkWrite(operaciones);
  }
}
