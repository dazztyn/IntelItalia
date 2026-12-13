import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AlumnosService } from '../../alumnos/alumnos.service';
import { AccionNomina } from '../../alumnos/interfaces/nomina.interface';
import type { UsuarioAutorizado } from '../../comun/autorizacion';
import { CursosService } from '../../cursos/cursos.service';
import { nombreCurso } from '../../cursos/niveles';
import { tieneAccesoACurso } from '../../usuarios/alcance';
import { CargaDto } from '../dto/carga.dto';
import { ArchivoNomina } from '../interfaces/archivo-nomina.interface';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import {
  FilaVistaPrevia,
  VistaPrevia,
} from '../interfaces/vista-previa.interface';
import { FormatoInvalidoError } from '../parsers/comun';
import { parsearNominaSige } from '../parsers/nomina-sige.parser';
import { FuenteCarga } from '../schemas/carga.schema';
import {
  EstrategiaCarga,
  ResultadoProcesamientoCarga,
} from './estrategia-carga.interface';

/**
 * Nómina del SIGE (PDF "Lista de Curso"): crea y matricula a los alumnos. No
 * extiende `ProcesadorCargaBase` porque identifica por RUT o IPE, no por nombre.
 */
@Injectable()
export class NominaSigeEstrategia implements EstrategiaCarga {
  readonly fuente: FuenteCarga = 'nominaSige';
  readonly permiso = 'alumnos.gestionar' as const;
  readonly extension = '.pdf';

  constructor(
    private readonly cursosService: CursosService,
    private readonly alumnosService: AlumnosService,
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
    const { filasGuardadas, errores } = await this.alumnosService.aplicarNomina(
      curso,
      acciones,
    );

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
    let nomina: ArchivoNomina;
    try {
      nomina = await parsearNominaSige(archivo.buffer);
    } catch (error) {
      if (error instanceof FormatoInvalidoError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }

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

    const resultado = await this.cursosService.resolverCurso(
      anio,
      nivel,
      letra,
    );
    if (resultado.estado !== 'encontrado') {
      const nombre = nombreCurso(nivel, letra);
      throw new BadRequestException(
        resultado.estado === 'noExiste'
          ? `No existe el curso ${nombre} en ${anio}`
          : `Hay varios cursos de ${nombre} en ${anio} y la letra del archivo no coincide con ninguno`,
      );
    }
    const { curso } = resultado;
    if (!tieneAccesoACurso(usuario, curso._id)) {
      throw new ForbiddenException('El curso del archivo no está asignado');
    }

    const acciones = await this.alumnosService.planificarNomina(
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
