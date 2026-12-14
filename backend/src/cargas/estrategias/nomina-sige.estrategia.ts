import { BadRequestException, Injectable } from '@nestjs/common';
import { AccionNomina } from '../../alumnos/interfaces/nomina.interface';
import { NominaAlumnosService } from '../../alumnos/nomina-alumnos.service';
import type { UsuarioAutorizado } from '../../comun/autorizacion';
import { CursosService } from '../../cursos/cursos.service';
import { CargaDto } from '../dto/carga.dto';
import { FIRMAS_ARCHIVO } from '../firmas-archivo';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import {
  EstrategiaCarga,
  ResultadoProcesamientoCarga,
} from '../interfaces/estrategia-carga.interface';
import {
  FilaVistaPrevia,
  VistaPrevia,
} from '../interfaces/vista-previa.interface';
import { parsearNominaSige } from '../parsers/nomina-sige.parser';
import { FuenteCarga } from '../schemas/carga.schema';
import { resolverCursoAutorizado } from './resolver-curso-autorizado';

/**
 * Nómina del SIGE (PDF "Lista de Curso"): crea y matricula a los alumnos. No
 * extiende `ProcesadorCargaBase` porque identifica por RUT o IPE, no por nombre.
 */
@Injectable()
export class NominaSigeEstrategia implements EstrategiaCarga {
  readonly fuente: FuenteCarga = 'nominaSige';
  readonly permiso = 'alumnos.gestionar' as const;
  readonly extension = '.pdf';
  readonly firmaBytes = FIRMAS_ARCHIVO.PDF;

  constructor(
    private readonly cursosService: CursosService,
    private readonly nominaAlumnosService: NominaAlumnosService,
  ) {}

  async previsualizar(
    archivo: ArchivoSubido,
    dto: CargaDto,
    usuario: UsuarioAutorizado,
  ): Promise<VistaPrevia> {
    const { curso, anio, acciones } = await this.analizar(
      archivo,
      dto,
      usuario,
    );
    return {
      curso: { id: String(curso._id), nombre: curso.nombre },
      anio,
      area: null,
      momento: 'nomina',
      ejes: [],
      filas: acciones.map(filaVistaPrevia),
    };
  }

  /** No hay filas dudosas, así que no usa `resoluciones`. */
  async procesarConfirmacion(
    archivo: ArchivoSubido,
    dto: CargaDto,
    _resoluciones: Record<string, string | null>,
    usuario: UsuarioAutorizado,
  ): Promise<ResultadoProcesamientoCarga> {
    const { curso, anio, acciones } = await this.analizar(
      archivo,
      dto,
      usuario,
    );
    const { filasGuardadas, errores } =
      await this.nominaAlumnosService.aplicarNomina(curso, acciones);

    return {
      cursoId: curso._id,
      anio,
      momento: 'nomina',
      area: null,
      filasTotales: acciones.length,
      filasOk: filasGuardadas,
      errores: errores.map((error) => ({ ...error, campo: 'alumno' })),
    };
  }

  private async analizar(
    archivo: ArchivoSubido,
    dto: CargaDto,
    usuario: UsuarioAutorizado,
  ) {
    const nomina = await parsearNominaSige(archivo.buffer);
    const { nivel, letra, anioDetectado } = nomina;
    const anio = dto.anio ?? anioDetectado;
    if (!anio) {
      throw new BadRequestException(
        'anio es obligatorio: el archivo no permite deducirlo',
      );
    }
    if (anioDetectado && anio !== anioDetectado) {
      throw new BadRequestException(
        `El archivo es de ${anioDetectado} y se eligió ${anio}`,
      );
    }

    const curso = await resolverCursoAutorizado(
      this.cursosService,
      anio,
      nivel,
      letra,
      usuario,
    );

    const acciones = await this.nominaAlumnosService.planificarNomina(
      curso,
      nomina.filas,
    );
    return { curso, anio, acciones };
  }
}

function filaVistaPrevia(accionNomina: AccionNomina): FilaVistaPrevia {
  const { fila, accion, alumno, nombreDistinto, mensaje } = accionNomina;
  const { fila: numero, ...datos } = fila;
  // El error ya va en `mensaje`.
  delete datos.error;
  return {
    fila: numero,
    numeroLista: numero,
    nombre: [datos.apellidoPaterno, datos.apellidoMaterno, datos.nombres]
      .filter(Boolean)
      .join(' '),
    estado:
      accion === 'crear'
        ? 'nuevo'
        : accion === 'error'
          ? 'error'
          : 'encontrado',
    alumnoId: alumno ? String(alumno._id) : null,
    candidatos: [],
    resultados: { accion, ...datos, nombreDistinto },
    porcentajesPorEje: null,
    porcentajeLogro: null,
    ...(mensaje && { mensaje }),
  };
}
