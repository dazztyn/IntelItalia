import type { Types } from 'mongoose';

export type MapaAliasNombres = Map<string, string>;

export interface DatosAliasNombre {
  fuente: string;
  cursoId: Types.ObjectId;
  clave: string;
  alumnoId: Types.ObjectId;
  creadoPor: Types.ObjectId;
}
