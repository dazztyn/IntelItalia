import { Types } from 'mongoose';
import { DatosResultado } from '../interfaces/datos-resultado.interface';
import { ResultadoEvaluacionPopulado } from '../interfaces/resultado-evaluacion-populado.interface';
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
}
