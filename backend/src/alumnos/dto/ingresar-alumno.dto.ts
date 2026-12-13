import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

// RUT o IPE obligatorio: lo revisa AlumnosService (y el esquema).
export class IngresarAlumnoDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(12)
  rut?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  ipe?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nombres!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  apellidoPaterno!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  apellidoMaterno?: string | null;
}
