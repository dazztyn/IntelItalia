import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

// Todos opcionales; `null` solo vale donde el esquema lo admite (RUT, IPE y
// apellido materno). Que quede RUT o IPE lo valida el esquema al guardar.
export class CorregirAlumnoDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(12)
  rut?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  ipe?: string | null;

  @ValidateIf((_, valor) => valor !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nombres?: string;

  @ValidateIf((_, valor) => valor !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  apellidoPaterno?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  apellidoMaterno?: string | null;
}
