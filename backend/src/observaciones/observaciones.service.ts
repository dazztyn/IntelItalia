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
import type { DatosCrearObservacion } from './interfaces/datos-observacion.interface';
import type { TipoObservacion } from './observacion.schema';
import { ObservacionesRepository } from './repositorios/observaciones.repository';

export function tiposObservacionVisibles(
  usuario: Pick<UsuarioAutorizado, 'permisos'>,
): TipoObservacion[] {
  return usuario.permisos.includes('observaciones.verPsicosocial')
    ? ['general', 'psicosocial']
    : ['general'];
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
    if (
      tipo === 'psicosocial' &&
      !usuario.permisos.includes('observaciones.verPsicosocial')
    ) {
      throw new ForbiddenException(
        'No tiene permiso para registrar observaciones psicosociales',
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
