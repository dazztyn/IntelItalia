import { Types } from 'mongoose';
import { DatosResultado } from '../interfaces/datos-resultado.interface';
import { ResultadoEvaluacionPopulado } from '../interfaces/resultado-evaluacion-populado.interface';
import type {
  CambioNivelNormalizado,
  ResultadoParaAlerta,
  ResultadoPorClasificar,
} from '../interfaces/resultado-para-alerta.interface';
import {
  TipoEvaluacion,
  TipoEvaluacionDocument,
} from '../schemas/tipo-evaluacion.schema';

export abstract class EvaluacionesRepository {
  abstract asegurarTiposIniciales(tipos: TipoEvaluacion[]): Promise<number>;
  abstract buscarTipoPorCodigo(
    codigo: string,
  ): Promise<TipoEvaluacionDocument | null>;
  abstract guardarResultado(datos: DatosResultado): Promise<void>;
  abstract guardarResultadosLote(datos: DatosResultado[]): Promise<void>;
  abstract listarPorAlumno(
    alumnoId: Types.ObjectId,
  ): Promise<ResultadoEvaluacionPopulado[]>;
  /** Solo los resultados con nivel normalizado. */
  abstract listarParaAlertas(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<ResultadoParaAlerta[]>;
  abstract listarTipos(): Promise<TipoEvaluacionDocument[]>;
  /** Reemplaza `reglaNormalizacion` de los tipos que ya existen; devuelve cuántos. */
  abstract sincronizarReglasNormalizacion(
    tipos: TipoEvaluacion[],
  ): Promise<number>;
  abstract listarResultadosPorAnio(
    anio: number,
  ): Promise<ResultadoPorClasificar[]>;
  abstract actualizarNivelesLote(
    cambios: CambioNivelNormalizado[],
  ): Promise<void>;
}
