import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AlumnosService } from '../../alumnos/alumnos.service';
import {
  AsistenciasService,
  calcularPorcentaje,
} from '../../asistencias/asistencias.service';
import { CursoDocument } from '../../cursos/curso.schema';
import { CursosService } from '../../cursos/cursos.service';
import { FIRMAS_ARCHIVO } from '../firmas-archivo';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import { DatosFilaVistaPrevia } from '../interfaces/vista-previa.interface';
import { parsearAsistencia } from '../parsers/asistencia.parser';
import { FormatoInvalidoError } from '../parsers/comun';
import { AliasNombresRepository } from '../repositorios/alias-nombres.repository';
import { FuenteCarga } from '../schemas/carga.schema';
import {
  DatosParseados,
  FilaAprobada,
  FilaExtraida,
} from './estrategia-carga.interface';
import { ProcesadorCargaBase } from './procesador-carga.base';

interface DatosAsistencia {
  periodo: string;
  diasPresente: number | null;
  diasTrabajados: number | null;
}

interface MetaAsistencia {
  periodo: string;
}

/** Informe mensual de asistencia de Mi Aula (PDF, un archivo por curso y mes). */
@Injectable()
export class MiAulaAsistenciaEstrategia extends ProcesadorCargaBase<
  DatosAsistencia,
  MetaAsistencia
> {
  readonly fuente: FuenteCarga = 'miAulaAsistencia';
  readonly permiso = 'cargas.asistencia' as const;
  readonly extension = '.pdf';
  readonly firmaBytes = FIRMAS_ARCHIVO.PDF;

  constructor(
    cursosService: CursosService,
    alumnosService: AlumnosService,
    aliasRepo: AliasNombresRepository,
    private readonly asistenciasService: AsistenciasService,
  ) {
    super(cursosService, alumnosService, aliasRepo);
  }

  protected async parsear(
    archivo: ArchivoSubido,
  ): Promise<DatosParseados<DatosAsistencia, MetaAsistencia>> {
    try {
      const asistencia = await parsearAsistencia(archivo.buffer);

      const filas: FilaExtraida<DatosAsistencia>[] = asistencia.filas.map(
        (f) => ({
          fila: f.fila,
          numeroLista: f.fila,
          nombre: f.nombre,
          error: f.error,
          sinResultado: f.sinResultado,
          datos: {
            periodo: asistencia.periodo,
            diasPresente: f.diasPresente,
            diasTrabajados: f.diasTrabajados,
          },
        }),
      );

      return {
        anio: asistencia.anio,
        nivel: asistencia.nivel,
        letra: asistencia.letra,
        area: null,
        // El mes del archivo hace de momento: cada mes es una carga distinta.
        momento: asistencia.periodo,
        ejes: [],
        filas,
        meta: { periodo: asistencia.periodo },
      };
    } catch (error) {
      if (error instanceof FormatoInvalidoError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  protected armarDatosVistaPrevia(
    datos: DatosAsistencia,
  ): DatosFilaVistaPrevia {
    const { periodo, diasPresente, diasTrabajados } = datos;
    return {
      resultados:
        diasPresente === null || diasTrabajados === null
          ? null
          : {
              periodo,
              diasPresente,
              diasTrabajados,
              porcentaje: calcularPorcentaje(diasPresente, diasTrabajados),
            },
      porcentajesPorEje: null,
      porcentajeLogro: null,
    };
  }

  protected async guardarFilas(
    filasAprobadas: FilaAprobada<DatosAsistencia>[],
    curso: CursoDocument,
    _anio: number,
    cargaId: Types.ObjectId,
    meta: MetaAsistencia,
  ): Promise<void> {
    await Promise.all(
      filasAprobadas.map(({ filaOriginal, alumnoId }) =>
        this.asistenciasService.guardarMensual({
          alumnoId: new Types.ObjectId(alumnoId),
          cursoId: curso._id,
          periodo: meta.periodo,
          // La base solo aprueba filas con datos (no sinResultado ni error).
          diasPresente: filaOriginal.datos.diasPresente!,
          diasTrabajados: filaOriginal.datos.diasTrabajados!,
          cargaId,
        }),
      ),
    );
  }
}
