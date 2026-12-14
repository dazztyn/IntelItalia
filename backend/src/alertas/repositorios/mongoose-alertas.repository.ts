import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  CambiosAlertasLote,
  NuevaAlerta,
} from '../interfaces/cambios-alertas-lote.interface';
import {
  Alerta,
  AlertaDocument,
  type EstadoAlerta,
} from '../schemas/alerta.schema';
import { AlertasRepository } from './alertas.repository';

type OperacionesBulkAlerta = Parameters<Model<AlertaDocument>['bulkWrite']>[0];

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
    if (alumnoIds.length === 0) return Promise.resolve([]);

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

  async aplicarCambiosLote({
    crear,
    actualizar,
    cerrar,
  }: CambiosAlertasLote): Promise<void> {
    const estadoActiva: EstadoAlerta = 'activa';
    const estadoCerrada: EstadoAlerta = 'cerrada';

    const operaciones: OperacionesBulkAlerta = [
      ...crear.map((datos) => ({
        insertOne: {
          document: {
            ...datos,
            estado: estadoActiva,
            cerradaEn: null,
            cerradaPor: null,
            comentarioCierre: null,
          },
        },
      })),
      ...actualizar.map(({ id, severidad, detalle }) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { severidad, detalle } },
        },
      })),
      ...cerrar.map(({ id, cerradaEn, cerradaPor, comentarioCierre }) => ({
        updateOne: {
          filter: { _id: id },
          update: {
            $set: {
              estado: estadoCerrada,
              cerradaEn,
              cerradaPor,
              comentarioCierre,
            },
          },
        },
      })),
    ];

    if (operaciones.length === 0) return;

    await this.alertaModel.bulkWrite(operaciones);
  }
}
