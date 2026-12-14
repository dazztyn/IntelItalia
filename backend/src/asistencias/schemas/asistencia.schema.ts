import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type AsistenciaDocument = HydratedDocument<Asistencia>;

/** "2026-09": año y mes. */
export const FORMATO_PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

// Asistencia de un alumno en un mes, desde el informe mensual de Mi Aula
// (sección 3.5). El % del semestre se calcula sumando los meses.
// `SchemaTypes.ObjectId` (no `Types.ObjectId`, que Mongoose 8 registra como Mixed y
// entonces no convierte los ids en texto de las consultas).
@Schema({
  collection: 'asistencias',
  timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' },
})
export class Asistencia {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Alumno', required: true })
  alumnoId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Curso', required: true })
  cursoId: Types.ObjectId;

  @Prop({ required: true, match: FORMATO_PERIODO })
  periodo: string;

  @Prop({ required: true, min: 1 })
  diasTrabajados: number;

  @Prop({ required: true, min: 0 })
  diasPresente: number;

  /** diasPresente / diasTrabajados * 100, con un decimal. Lo calcula el servicio. */
  @Prop({ required: true, min: 0, max: 100 })
  porcentaje: number;

  /** Carga que originó el dato (trazabilidad). */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Carga', default: null })
  cargaId: Types.ObjectId | null;
}

export const AsistenciaSchema = SchemaFactory.createForClass(Asistencia);

// Volver a cargar el mismo mes actualiza en vez de duplicar.
AsistenciaSchema.index(
  { alumnoId: 1, cursoId: 1, periodo: 1 },
  { unique: true },
);
AsistenciaSchema.index({ alumnoId: 1, periodo: 1 });
AsistenciaSchema.index({ cursoId: 1, periodo: 1 });
