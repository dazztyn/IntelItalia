import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DatosResultado } from '../interfaces/datos-resultado.interface';
import { ResultadoEvaluacionPopulado } from '../interfaces/resultado-evaluacion-populado.interface';
import type {
  CambioNivelNormalizado,
  ResultadoParaAlerta,
  ResultadoPorClasificar,
} from '../interfaces/resultado-para-alerta.interface';
import {
  ResultadoEvaluacion,
  ResultadoEvaluacionDocument,
} from '../schemas/resultado-evaluacion.schema';
import {
  TipoEvaluacion,
  TipoEvaluacionDocument,
} from '../schemas/tipo-evaluacion.schema';
import { EvaluacionesRepository } from './evaluaciones.repository';

type ResumenTipoEvaluacion = Pick<
  TipoEvaluacion,
  'codigo' | 'nombre' | 'momentos'
>;
type PobladoTipoEvaluacion = {
  tipoEvaluacionId: ResumenTipoEvaluacion;
};

@Injectable()
export class MongooseEvaluacionesRepository extends EvaluacionesRepository {
  constructor(
    @InjectModel(TipoEvaluacion.name)
    private readonly tipoModel: Model<TipoEvaluacionDocument>,
    @InjectModel(ResultadoEvaluacion.name)
    private readonly resultadoModel: Model<ResultadoEvaluacionDocument>,
  ) {
    super();
  }

  async asegurarTiposIniciales(tipos: TipoEvaluacion[]): Promise<number> {
    const resultado = await this.tipoModel.bulkWrite(
      tipos.map((tipo) => ({
        updateOne: {
          filter: { codigo: tipo.codigo },
          update: { $setOnInsert: tipo },
          upsert: true,
        },
      })),
    );
    return resultado.upsertedCount;
  }

  buscarTipoPorCodigo(codigo: string): Promise<TipoEvaluacionDocument | null> {
    return this.tipoModel.findOne({ codigo: codigo.toUpperCase() }).exec();
  }

  async guardarResultado(datos: DatosResultado): Promise<void> {
    const { alumnoId, tipoEvaluacionId, anio, momento, area, ...resto } = datos;
    await this.resultadoModel
      .updateOne(
        { alumnoId, tipoEvaluacionId, anio, momento, area },
        { $set: resto },
        { upsert: true, runValidators: true },
      )
      .exec();
  }

  async guardarResultadosLote(datos: DatosResultado[]): Promise<void> {
    if (datos.length === 0) return;

    const operaciones = datos.map(
      ({ alumnoId, tipoEvaluacionId, anio, momento, area, ...resto }) => ({
        updateOne: {
          filter: { alumnoId, tipoEvaluacionId, anio, momento, area },
          update: { $set: resto },
          upsert: true,
        },
      }),
    );

    await this.resultadoModel.bulkWrite(operaciones);
  }

  async listarPorAlumno(
    alumnoId: Types.ObjectId,
  ): Promise<ResultadoEvaluacionPopulado[]> {
    const resultados = await this.resultadoModel
      .find({ alumnoId })
      .populate<PobladoTipoEvaluacion>(
        'tipoEvaluacionId',
        'codigo nombre momentos',
      )
      .exec();

    const orden = (r: (typeof resultados)[number]) =>
      r.tipoEvaluacionId.momentos.indexOf(r.momento);

    return resultados.sort(
      (a, b) =>
        b.anio - a.anio ||
        a.tipoEvaluacionId.codigo.localeCompare(b.tipoEvaluacionId.codigo) ||
        orden(a) - orden(b) ||
        a.area.localeCompare(b.area),
    );
  }

  async listarParaAlertas(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<ResultadoParaAlerta[]> {
    if (alumnoIds.length === 0) return [];
    const resultados = await this.resultadoModel
      .find(
        { alumnoId: { $in: alumnoIds }, anio, nivelNormalizado: { $ne: null } },
        'alumnoId tipoEvaluacionId momento area nivelNormalizado resultados.nivelLogro',
      )
      .populate<PobladoTipoEvaluacion>('tipoEvaluacionId', 'codigo momentos')
      .lean()
      .exec();

    return resultados.flatMap(
      ({
        alumnoId,
        tipoEvaluacionId: tipo,
        momento,
        area,
        nivelNormalizado,
        resultados,
      }) =>
        tipo && nivelNormalizado
          ? [
              {
                alumnoId,
                codigo: tipo.codigo,
                momentos: tipo.momentos,
                momento,
                area,
                nivelNormalizado,
                nivelLogro:
                  typeof resultados?.nivelLogro === 'string'
                    ? resultados.nivelLogro
                    : null,
              },
            ]
          : [],
    );
  }

  listarTipos(): Promise<TipoEvaluacionDocument[]> {
    return this.tipoModel.find().exec();
  }

  async sincronizarReglasNormalizacion(
    tipos: TipoEvaluacion[],
  ): Promise<number> {
    if (tipos.length === 0) return 0;
    const resultado = await this.tipoModel.bulkWrite(
      tipos.map((tipo) => ({
        updateOne: {
          filter: { codigo: tipo.codigo },
          update: { $set: { reglaNormalizacion: tipo.reglaNormalizacion } },
          // Sin `actualizadoEn`: así `modifiedCount` cuenta solo las reglas que cambiaron.
          timestamps: false,
        },
      })),
    );
    return resultado.modifiedCount;
  }

  async listarResultadosPorAnio(
    anio: number,
  ): Promise<ResultadoPorClasificar[]> {
    const resultados = await this.resultadoModel
      .find({ anio }, 'tipoEvaluacionId cursoId resultados nivelNormalizado')
      .lean()
      .exec();
    return resultados.map((r) => ({
      id: r._id,
      tipoEvaluacionId: r.tipoEvaluacionId,
      cursoId: r.cursoId,
      resultados: r.resultados,
      nivelNormalizado: r.nivelNormalizado,
    }));
  }

  async actualizarNivelesLote(
    cambios: CambioNivelNormalizado[],
  ): Promise<void> {
    if (cambios.length === 0) return;
    // `nivelNormalizado` no es un campo calculado: bulkWrite no se salta nada.
    await this.resultadoModel.bulkWrite(
      cambios.map(({ id, nivelNormalizado }) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { nivelNormalizado } },
        },
      })),
    );
  }
}
