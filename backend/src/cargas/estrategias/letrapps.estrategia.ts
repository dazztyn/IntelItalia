import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AlumnosService } from '../../alumnos/alumnos.service';
import { CursoDocument } from '../../cursos/curso.schema';
import { CursosService } from '../../cursos/cursos.service';
import { EvaluacionesService } from '../../evaluaciones/evaluaciones.service';
import { CargaDto } from '../dto/carga.dto';
import { FIRMAS_ARCHIVO } from '../firmas-archivo';
import { ArchivoLetrapps } from '../interfaces/archivo-letrapps.interface';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import { DatosFilaVistaPrevia } from '../interfaces/vista-previa.interface';
import { FormatoInvalidoError } from '../parsers/comun';
import { parsearLetrapps } from '../parsers/letrapps.parser';
import { AliasNombresRepository } from '../repositorios/alias-nombres.repository';
import { FuenteCarga } from '../schemas/carga.schema';
import {
  DatosParseados,
  FilaAprobada,
  FilaExtraida,
} from './estrategia-carga.interface';
import { ProcesadorCargaBase } from './procesador-carga.base';

interface DatosLetrapps {
  ppm: number | null;
  velocidad: string | null;
  calidad: string | null;
  textoLeido: string | null;
}

interface MetaLetrapps {
  tipoId: Types.ObjectId;
  momento: string;
}

/** Informe de velocidad lectora de Letrapps (PDF, un archivo por curso y medición). */
@Injectable()
export class LetrappsEstrategia extends ProcesadorCargaBase<
  DatosLetrapps,
  MetaLetrapps
> {
  readonly fuente: FuenteCarga = 'letrapps';
  readonly permiso = 'cargas.evaluaciones' as const;
  readonly extension = '.pdf';
  readonly firmaBytes = FIRMAS_ARCHIVO.PDF;

  constructor(
    cursosService: CursosService,
    alumnosService: AlumnosService,
    aliasRepo: AliasNombresRepository,
    private readonly evaluacionesService: EvaluacionesService,
  ) {
    super(cursosService, alumnosService, aliasRepo);
  }

  protected async parsear(
    archivo: ArchivoSubido,
    dto: CargaDto,
  ): Promise<DatosParseados<DatosLetrapps, MetaLetrapps>> {
    const tipo = await this.evaluacionesService.buscarTipoPorCodigo('LETRAPPS');
    if (!tipo) throw new Error('Falta el tipo de evaluación LETRAPPS');
    const { momento, anio } = dto;
    if (!momento || !tipo.momentos.includes(momento)) {
      throw new BadRequestException(
        `momento inválido; usar: ${tipo.momentos.join(', ')}`,
      );
    }
    if (!anio) {
      throw new BadRequestException('anio es obligatorio para Letrapps');
    }

    let letrapps: ArchivoLetrapps;
    try {
      letrapps = await parsearLetrapps(archivo.buffer);
    } catch (error) {
      if (error instanceof FormatoInvalidoError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
    if (`medicion${letrapps.medicion}` !== momento) {
      throw new BadRequestException(
        `El archivo es de la Medición N° ${letrapps.medicion} y se eligió ${momento}`,
      );
    }

    const filas: FilaExtraida<DatosLetrapps>[] = letrapps.filas.map((f) => ({
      fila: f.fila,
      numeroLista: f.fila,
      nombre: f.nombre,
      error: f.error,
      sinResultado: f.sinResultado,
      datos: {
        ppm: f.ppm,
        velocidad: f.velocidad,
        calidad: f.calidad,
        textoLeido: letrapps.textoLeido,
      },
    }));

    return {
      anio,
      nivel: letrapps.nivel,
      letra: letrapps.letra,
      area: 'lenguaje',
      momento,
      ejes: [],
      filas,
      meta: { tipoId: tipo._id, momento },
    };
  }

  protected armarDatosVistaPrevia(datos: DatosLetrapps): DatosFilaVistaPrevia {
    return {
      resultados: datos.ppm === null ? null : { ...datos },
      porcentajesPorEje: null,
      porcentajeLogro: null,
    };
  }

  protected async guardarFilas(
    filasAprobadas: FilaAprobada<DatosLetrapps>[],
    curso: CursoDocument,
    anio: number,
    cargaId: Types.ObjectId,
    meta: MetaLetrapps,
  ): Promise<void> {
    await Promise.all(
      filasAprobadas.map(({ filaOriginal, alumnoId }) =>
        this.evaluacionesService.guardarResultado({
          alumnoId: new Types.ObjectId(alumnoId),
          tipoEvaluacionId: meta.tipoId,
          cursoId: curso._id,
          anio,
          momento: meta.momento,
          area: 'lenguaje',
          resultados: { ...filaOriginal.datos },
          // ⏳ Falta el estándar de cada nivel (sección 4.3).
          nivelNormalizado: null,
          cargaId,
        }),
      ),
    );
  }
}
