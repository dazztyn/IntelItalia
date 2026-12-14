import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ObservacionDocument = HydratedDocument<Observacion>;

// ⚠️ Las observaciones de tipo "psicosocial" son datos sensibles (Ley 21.719):
// solo deben crearse y leerse con el permiso `observaciones.verPsicosocial`.
export const TIPOS_OBSERVACION = ['general', 'psicosocial'] as const;
export type TipoObservacion = (typeof TIPOS_OBSERVACION)[number];

@Schema({
  collection: 'observaciones',
  timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' },
})
export class Observacion {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Alumno', required: true })
  alumnoId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Curso', required: true })
  cursoId: Types.ObjectId;

  @Prop({ required: true, min: 2000, max: 2100 })
  anio: number;

  @Prop({ type: String, enum: TIPOS_OBSERVACION, default: 'general' })
  tipo: TipoObservacion;

  @Prop({ required: true, trim: true, maxlength: 1000 })
  detalle: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Usuario', required: true })
  autorId: Types.ObjectId;
}

export const ObservacionSchema = SchemaFactory.createForClass(Observacion);

ObservacionSchema.index({ alumnoId: 1, anio: 1, creadoEn: -1 });
ObservacionSchema.index({ cursoId: 1, anio: 1, creadoEn: -1 });
