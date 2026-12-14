import type { Types } from 'mongoose';
import type { DatosCrearObservacion } from '../interfaces/datos-observacion.interface';
import type {
  ObservacionDocument,
  TipoObservacion,
} from '../observacion.schema';

export abstract class ObservacionesRepository {
  abstract crear(datos: DatosCrearObservacion): Promise<ObservacionDocument>;
  abstract listarPorAlumno(
    alumnoId: Types.ObjectId,
    anio: number,
    tiposPermitidos: readonly TipoObservacion[],
  ): Promise<ObservacionDocument[]>;
}
