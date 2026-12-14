import { Types } from 'mongoose';
import type { UsuarioAutorizado } from '../../comun/autorizacion';
import { Nivel } from '../../cursos/niveles';
import type { Permiso } from '../../usuarios/permisos';
import { CargaDto } from '../dto/carga.dto';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import { VistaPrevia } from '../interfaces/vista-previa.interface';
import { ErrorFila, FuenteCarga } from '../schemas/carga.schema';

export interface FilaExtraida<TDatos = unknown> {
  fila: number;
  numeroLista: number | null;
  nombre: string;
  error?: string;
  sinResultado?: boolean;
  datos: TDatos;
}

export interface DatosParseados<TDatos = unknown, TMeta = unknown> {
  anio: number;
  nivel: Nivel;
  letra: string | null;
  /** `null` en las fuentes sin área (asistencia). */
  area: 'lenguaje' | 'matematica' | null;
  /** El que eligió el usuario (DIA) o el que trae el archivo (asistencia: "2026-09"). */
  momento: string;
  ejes: string[];
  filas: FilaExtraida<TDatos>[];
  meta: TMeta;
}

export interface FilaAprobada<TDatos = unknown> {
  filaOriginal: FilaExtraida<TDatos>;
  alumnoId: string;
}

export interface ResultadoProcesamientoCarga {
  cursoId: Types.ObjectId;
  anio: number;
  momento: string;
  area: string | null;
  filasTotales: number;
  filasOk: number;
  errores: ErrorFila[];
}

export interface EstrategiaCarga {
  readonly fuente: FuenteCarga;
  /** Permiso que necesita quien carga esta fuente (lo revisa CargasService). */
  readonly permiso: Permiso;
  /** Extensión del archivo que acepta la fuente, p. ej. '.xlsx'. */
  readonly extension: string;
  /** Primeros bytes esperados del archivo (Magic Bytes). */
  readonly firmaBytes: readonly number[];

  previsualizar(
    archivo: ArchivoSubido,
    dto: CargaDto,
    usuario: UsuarioAutorizado,
  ): Promise<VistaPrevia>;

  procesarConfirmacion(
    archivo: ArchivoSubido,
    dto: CargaDto,
    resoluciones: Record<string, string | null>,
    usuario: UsuarioAutorizado,
    cargaId: Types.ObjectId,
  ): Promise<ResultadoProcesamientoCarga>;
}
