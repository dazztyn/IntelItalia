import { Types } from 'mongoose';
import type {
  DatosAliasNombre,
  MapaAliasNombres,
} from '../interfaces/alias-nombre.interface';

export abstract class AliasNombresRepository {
  /** Alias de la fuente y el curso, como mapa `clave → alumnoId`. */
  abstract listarPorFuenteYCurso(
    fuente: string,
    cursoId: Types.ObjectId,
  ): Promise<MapaAliasNombres>;
  /** Crea el alias o lo actualiza si esa clave ya apuntaba a otro alumno. */
  abstract guardar(datos: DatosAliasNombre): Promise<void>;
  /** Crea o actualiza varios aliases en una sola operación en lote. */
  abstract guardarVarios(datos: DatosAliasNombre[]): Promise<void>;
}
