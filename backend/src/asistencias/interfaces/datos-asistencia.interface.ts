import { Types } from 'mongoose';

export interface DatosAsistenciaMensual {
  alumnoId: Types.ObjectId;
  cursoId: Types.ObjectId;
  periodo: string;
  diasTrabajados: number;
  diasPresente: number;
  cargaId?: Types.ObjectId | null;
}

/** Lo que se guarda: lo anterior más el porcentaje calculado. */
export interface RegistroAsistenciaMensual extends DatosAsistenciaMensual {
  porcentaje: number;
}
