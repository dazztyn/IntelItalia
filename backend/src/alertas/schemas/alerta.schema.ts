import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { AREAS } from '../../asignaturas/asignatura.schema';
import type { Area } from '../../asignaturas/asignatura.schema';

/** De menor a mayor: el orden se usa para el semáforo (sección 5.3). */
export const SEVERIDADES = ['informativa', 'media', 'alta', 'critica'] as const;
export type Severidad = (typeof SEVERIDADES)[number];

export const ESTADOS_ALERTA = ['activa', 'enSeguimiento', 'cerrada'] as const;
export type EstadoAlerta = (typeof ESTADOS_ALERTA)[number];

export type AlertaDocument = HydratedDocument<Alerta>;

@Schema({
  collection: 'alertas',
  timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' },
})
export class Alerta {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Alumno', required: true })
  alumnoId: Types.ObjectId;

  @Prop({ required: true })
  anio: number;

  /** Texto abierto: cada evaluador define el suyo (hoy, `asistencia`). */
  @Prop({ required: true })
  tipo: string;

  @Prop({ type: String, enum: [...AREAS, null], default: null })
  area: Area | null;

  @Prop({ type: String, required: true, enum: SEVERIDADES })
  severidad: Severidad;

  /** Datos que generaron la alerta, para explicarla (sección 5.1). */
  @Prop({ type: SchemaTypes.Mixed, required: true })
  detalle: Record<string, unknown>;

  @Prop({ required: true })
  fechaDeteccion: Date;

  @Prop({ type: String, enum: ESTADOS_ALERTA, default: 'activa' })
  estado: EstadoAlerta;

  @Prop({ type: Date, default: null })
  cerradaEn: Date | null;

  /** `null` = la cerró el motor. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Usuario', default: null })
  cerradaPor: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  comentarioCierre: string | null;
}

export const AlertaSchema = SchemaFactory.createForClass(Alerta);

AlertaSchema.index({ alumnoId: 1, anio: 1, estado: 1 });
