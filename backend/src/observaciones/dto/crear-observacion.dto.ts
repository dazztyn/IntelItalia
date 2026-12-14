import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TIPOS_OBSERVACION, type TipoObservacion } from '../observacion.schema';

export class CrearObservacionDto {
  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio?: number;

  @IsOptional()
  @IsIn(TIPOS_OBSERVACION)
  tipo?: TipoObservacion;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  detalle!: string;
}
