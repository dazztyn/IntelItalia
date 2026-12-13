import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

/** Mismo orden que `SEVERIDADES`: informativa → verde … crítica → rojo. */
export const SEMAFOROS = ['verde', 'amarillo', 'naranjo', 'rojo'] as const;
export type Semaforo = (typeof SEMAFOROS)[number];

export type EstadoAlumnoDocument = HydratedDocument<EstadoAlumno>;

// Resumen materializado por alumno y año (sección 3.9).
@Schema({
  collection: 'estadosAlumno',
  timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' },
})
export class EstadoAlumno {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Alumno', required: true })
  alumnoId: Types.ObjectId;

  @Prop({ required: true })
  anio: number;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Curso', required: true })
  cursoId: Types.ObjectId;

  /** `null` = sin datos (nunca se muestra como verde). */
  @Prop({ type: String, enum: [...SEMAFOROS, null], default: null })
  semaforo: Semaforo | null;

  @Prop({ type: String, default: null })
  categoriaAsistencia: string | null;

  @Prop({ type: Number, default: null })
  porcentajeAsistencia: number | null;

  /** Semestre en curso, p. ej. "2026-S2". */
  @Prop({ type: String, default: null })
  periodoAsistencia: string | null;

  @Prop({ type: [{ type: SchemaTypes.ObjectId, ref: 'Alerta' }], default: [] })
  alertasActivas: Types.ObjectId[];

  @Prop({ required: true })
  calculadoEn: Date;
}

export const EstadoAlumnoSchema = SchemaFactory.createForClass(EstadoAlumno);

EstadoAlumnoSchema.index({ alumnoId: 1, anio: 1 }, { unique: true });
EstadoAlumnoSchema.index({ cursoId: 1, anio: 1 });
