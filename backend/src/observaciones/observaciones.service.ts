import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { AlumnosService } from '../alumnos/alumnos.service';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import { ErrorValidacionPersistencia } from '../comun/errores-persistencia';
import { tieneAccesoACurso } from '../usuarios/alcance';
import type { Permiso } from '../usuarios/permisos';
import type { DatosCrearObservacion } from './interfaces/datos-observacion.interface';
import { TIPOS_OBSERVACION, type TipoObservacion } from './observacion.schema';
import { ObservacionesRepository } from './repositorios/observaciones.repository';

/** Permiso adicional requerido para crear o leer tipos de observación sensibles. */
const PERMISO_POR_TIPO: Partial<Record<TipoObservacion, Permiso>> = {
  psicosocial: 'observaciones.verPsicosocial',
  pie: 'pie.ver',
};

export function tiposObservacionVisibles(
  usuario: Pick<UsuarioAutorizado, 'permisos'>,
): TipoObservacion[] {
  return TIPOS_OBSERVACION.filter((tipo) => {
    const permiso = PERMISO_POR_TIPO[tipo];
    return !permiso || usuario.permisos.includes(permiso);
  });
}

@Injectable()
export class ObservacionesService {
  constructor(
    private readonly observacionesRepo: ObservacionesRepository,
    private readonly alumnosService: AlumnosService,
  ) {}

  async registrarParaAlumno(
    alumnoId: Types.ObjectId,
    entrada: { anio?: number; tipo?: TipoObservacion; detalle: string },
    usuario: UsuarioAutorizado,
  ) {
    const tipo: TipoObservacion = entrada.tipo ?? 'general';
    const permisoRequerido = PERMISO_POR_TIPO[tipo];
    if (permisoRequerido && !usuario.permisos.includes(permisoRequerido)) {
      throw new ForbiddenException(
        `No tiene permiso para registrar observaciones de tipo ${tipo}`,
      );
    }

    const alumno = await this.alumnosService.buscarPorId(alumnoId);
    if (!alumno) throw new NotFoundException('El alumno no existe');

    const matriculaActiva = alumno.matriculas.find(
      (m) =>
        m.estado === 'activa' &&
        (entrada.anio === undefined || m.anio === entrada.anio) &&
        tieneAccesoACurso(usuario, m.cursoId),
    );
    const matricula =
      matriculaActiva ??
      alumno.matriculas.find((m) => tieneAccesoACurso(usuario, m.cursoId));

    if (!matricula) {
      throw new ForbiddenException('El alumno no está en sus cursos');
    }

    const datos: DatosCrearObservacion = {
      alumnoId: alumno._id,
      cursoId: matricula.cursoId,
      anio: entrada.anio ?? matricula.anio,
      tipo,
      detalle: entrada.detalle.trim(),
      autorId: usuario.id,
    };

    try {
      return await this.observacionesRepo.crear(datos);
    } catch (error) {
      if (error instanceof ErrorValidacionPersistencia) {
        throw new BadRequestException(error.detalles);
      }
      throw error;
    }
  }

  listarPorAlumno(
    alumnoId: Types.ObjectId,
    anio: number,
    usuario: Pick<UsuarioAutorizado, 'permisos'>,
  ) {
    return this.observacionesRepo.listarPorAlumno(
      alumnoId,
      anio,
      tiposObservacionVisibles(usuario),
    );
  }
}
