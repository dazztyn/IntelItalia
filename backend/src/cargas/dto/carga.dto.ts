import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { FUENTES_CARGA, type FuenteCarga } from '../schemas/carga.schema';

// Campos de texto del formulario multipart; el archivo llega aparte (`archivo`).
export class CargaDto {
  @IsIn(FUENTES_CARGA, { message: 'fuente no soportada todavía' })
  fuente!: FuenteCarga;

  /**
   * DIA: diagnostico | monitoreo | cierre (el archivo no lo trae). Letrapps:
   * medicion1… (se compara con la del archivo). Lo valida cada estrategia. La
   * asistencia no lo usa: el mes viene en el archivo.
   */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  momento?: string;

  /**
   * Letrapps (obligatorio: el archivo no trae el año) y la nómina del SIGE
   * (opcional: se deduce de las fechas de incorporación). El DIA lo saca de la
   * fecha de descarga y la asistencia, del encabezado: ambas lo ignoran.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio?: number;
}

export class ConfirmarCargaDto extends CargaDto {
  /**
   * JSON `{ "<fila>": "<alumnoId>" | null }` con lo que el usuario eligió en la
   * vista previa para las filas dudosas; `null` descarta la fila.
   */
  @IsOptional()
  @IsString()
  resoluciones?: string;
}
