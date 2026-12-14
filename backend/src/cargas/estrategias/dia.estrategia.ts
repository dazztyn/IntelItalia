import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AlumnosService } from '../../alumnos/alumnos.service';
import { Area } from '../../asignaturas/asignatura.schema';
import { CursoDocument } from '../../cursos/curso.schema';
import { CursosService } from '../../cursos/cursos.service';
import { EvaluacionesService } from '../../evaluaciones/evaluaciones.service';
import { normalizarResultado } from '../../evaluaciones/normalizacion';
import type { TipoEvaluacionDocument } from '../../evaluaciones/schemas/tipo-evaluacion.schema';
import { CargaDto } from '../dto/carga.dto';
import { FIRMAS_ARCHIVO } from '../firmas-archivo';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import { DatosFilaVistaPrevia } from '../interfaces/vista-previa.interface';
import { parsearDia } from '../parsers/dia.parser';
import { AliasNombresRepository } from '../repositorios/alias-nombres.repository';
import { FuenteCarga } from '../schemas/carga.schema';
import {
  DatosParseados,
  FilaAprobada,
  FilaExtraida,
} from '../interfaces/estrategia-carga.interface';
import { ProcesadorCargaBase } from './procesador-carga.base';

interface DatosDia {
  porcentajesPorEje: Record<string, number> | null;
  porcentajeLogro: number | null;
  nivelLogro: string | null;
}

interface MetaDia {
  tipo: TipoEvaluacionDocument;
  momento: string;
  area: Area;
}

@Injectable()
export class DiaEstrategia extends ProcesadorCargaBase<DatosDia, MetaDia> {
  readonly fuente: FuenteCarga = 'dia';
  readonly permiso = 'cargas.evaluaciones' as const;
  readonly extension = '.xlsx';
  readonly firmaBytes = FIRMAS_ARCHIVO.XLSX;
  protected readonly campoErrorFila = 'porcentajes';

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
  ): Promise<DatosParseados<DatosDia, MetaDia>> {
    const tipo = await this.evaluacionesService.buscarTipoPorCodigo('DIA');
    if (!tipo) throw new Error('Falta el tipo de evaluación DIA');
    const momento = dto.momento;
    if (!momento || !tipo.momentos.includes(momento)) {
      throw new BadRequestException(
        `momento inválido; usar: ${tipo.momentos.join(', ')}`,
      );
    }

    const dia = await parsearDia(archivo.buffer);
    // El nivel de logro dice el formato: el diagnóstico no lo trae y el monitoreo sí.
    // ⏳ El cierre acepta los dos hasta tener una muestra.
    if (momento === 'diagnostico' && dia.conNivelLogro) {
      throw new BadRequestException(
        'El archivo trae nivel de logro: es de monitoreo o cierre',
      );
    }
    if (momento === 'monitoreo' && !dia.conNivelLogro) {
      throw new BadRequestException(
        'El archivo no trae nivel de logro: es de diagnóstico',
      );
    }
    const filas: FilaExtraida<DatosDia>[] = dia.filas.map((f) => ({
      fila: f.fila,
      numeroLista: f.numeroLista,
      nombre: f.nombre,
      error: f.error,
      sinResultado: !f.porcentajesPorEje,
      datos: {
        porcentajesPorEje: f.porcentajesPorEje,
        porcentajeLogro: f.porcentajeLogro,
        nivelLogro: f.nivelLogro,
      },
    }));

    return {
      anio: dia.anio,
      nivel: dia.nivel,
      letra: dia.letra,
      area: dia.area,
      momento,
      ejes: dia.ejes,
      filas,
      meta: {
        tipo,
        momento,
        area: dia.area,
      },
    };
  }

  protected armarDatosVistaPrevia(datos: DatosDia): DatosFilaVistaPrevia {
    return {
      resultados: datos.porcentajesPorEje && resultadosDe(datos),
      porcentajesPorEje: datos.porcentajesPorEje,
      porcentajeLogro: datos.porcentajeLogro,
    };
  }

  protected guardarFilas(
    filasAprobadas: FilaAprobada<DatosDia>[],
    curso: CursoDocument,
    anio: number,
    cargaId: Types.ObjectId,
    meta: MetaDia,
  ): Promise<void> {
    return this.evaluacionesService.guardarResultadosLote(
      filasAprobadas.map(({ filaOriginal, alumnoId }) => ({
        alumnoId: new Types.ObjectId(alumnoId),
        tipoEvaluacionId: meta.tipo._id,
        cursoId: curso._id,
        anio,
        momento: meta.momento,
        area: meta.area,
        resultados: resultadosDe(filaOriginal.datos),
        nivelNormalizado: normalizarResultado(
          meta.tipo,
          curso.nivel,
          resultadosDe(filaOriginal.datos),
        ),
        cargaId,
      })),
    );
  }
}

/** Lo que se guarda; `nivelLogro` solo si el archivo lo trae (monitoreo). */
function resultadosDe(datos: DatosDia): Record<string, unknown> {
  const { porcentajesPorEje, porcentajeLogro, nivelLogro } = datos;
  return nivelLogro
    ? { porcentajesPorEje, porcentajeLogro, nivelLogro }
    : { porcentajesPorEje, porcentajeLogro };
}
