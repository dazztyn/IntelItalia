import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes } from 'mongoose';

export type ReglaAlertaDocument = HydratedDocument<ReglaAlerta>;

// Umbrales configurables de las alertas (docs/ARQUITECTURA.md, sección 3.9).
@Schema({
  collection: 'reglasAlerta',
  timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' },
})
export class ReglaAlerta {
  @Prop({ required: true, unique: true })
  codigo: string;

  @Prop({ required: true })
  descripcion: string;

  @Prop({ default: true })
  activa: boolean;

  /** La forma depende del evaluador que la usa. */
  @Prop({ type: SchemaTypes.Mixed, required: true })
  parametros: unknown;
}

export const ReglaAlertaSchema = SchemaFactory.createForClass(ReglaAlerta);
