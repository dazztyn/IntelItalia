import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import {
  EVENTO_AUDITORIA_ACCESO,
  type NuevoRegistroAuditoria,
} from '../comun/auditoria';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import {
  ErrorRegistroDuplicado,
  ErrorValidacionPersistencia,
} from '../comun/errores-persistencia';
import { esRutValido, normalizarRut } from '../comun/rut';
import { claveNombre } from '../comun/texto';
import { tieneAccesoACurso } from '../usuarios/alcance';
import { AlumnoDocument, DatosPie, Matricula } from './alumno.schema';
import {
  DatosAlumno,
  DatosPersonalesAlumno,
  MatriculaActivaCurso,
} from './interfaces/datos-alumno.interface';
import { AlumnosRepository } from './repositorios/alumnos.repository';

@Injectable()
export class AlumnosService {
  constructor(
    private readonly alumnosRepo: AlumnosRepository,
    private readonly eventos: EventEmitter2,
  ) {}

  crear(datos: DatosAlumno): Promise<AlumnoDocument> {
    return this.alumnosRepo.crear(datos);
  }

  /**
   * Ingreso manual (p. ej. un alumno que llega a mitad de semestre). Si el RUT
   * o IPE ya existe, solo se le agrega la matrícula y se conservan sus datos.
   * El alcance sobre el curso lo revisa el controlador antes de buscarlo.
   */
  async ingresarEnCurso(
    curso: { _id: Types.ObjectId; anio: number },
    datos: DatosPersonalesAlumno,
    usuario: UsuarioAutorizado,
    ip: string,
  ): Promise<{ alumno: AlumnoDocument; existente: boolean }> {
    if (!datos.rut && !datos.ipe) {
      throw new BadRequestException('El alumno necesita un RUT o un IPE');
    }
    if (datos.rut && !esRutValido(datos.rut)) {
      throw new BadRequestException('El RUT no es válido');
    }

    const matricula: Matricula = {
      anio: curso.anio,
      cursoId: curso._id,
      estado: 'activa',
      fechaIngreso: null,
      fechaRetiro: null,
    };
    const existente = datos.rut
      ? await this.buscarPorRut(datos.rut)
      : await this.buscarPorIpe(datos.ipe!);

    let alumno: AlumnoDocument;
    if (existente) {
      const activa = existente.matriculas.find(
        (m) => m.anio === curso.anio && m.estado === 'activa',
      );
      if (activa) {
        throw new ConflictException(
          activa.cursoId.equals(curso._id)
            ? 'El alumno ya está matriculado en el curso'
            : 'El alumno tiene una matrícula activa en otro curso este año',
        );
      }
      existente.matriculas.push(matricula);
      alumno = await this.guardando(() => this.alumnosRepo.guardar(existente));
    } else {
      alumno = await this.guardando(() =>
        this.alumnosRepo.crear({
          rut: datos.rut,
          ipe: datos.ipe,
          nombres: datos.nombres,
          apellidoPaterno: datos.apellidoPaterno,
          apellidoMaterno: datos.apellidoMaterno,
          matriculas: [matricula],
        }),
      );
    }

    this.auditar(usuario, alumno._id, ip, 'alumno.ingresar');
    return { alumno, existente: Boolean(existente) };
  }

  /** Corrige identificación o nombre; el repositorio persiste con `save()`. */
  async corregir(
    id: Types.ObjectId,
    cambios: Partial<DatosPersonalesAlumno>,
    usuario: UsuarioAutorizado,
    ip: string,
  ): Promise<AlumnoDocument> {
    const definidos = extraerCambiosDefinidos(cambios);
    if (Object.keys(definidos).length === 0) {
      throw new BadRequestException('No hay datos para corregir');
    }

    const alumno = await this.alumnosRepo.buscarPorId(id);
    if (!alumno) throw new NotFoundException('El alumno no existe');
    // Mismo alcance que la ficha (sección 7.4).
    if (!alumno.matriculas.some((m) => tieneAccesoACurso(usuario, m.cursoId))) {
      throw new ForbiddenException('El alumno no está en sus cursos');
    }

    const guardado = await this.guardando(() =>
      this.alumnosRepo.actualizarDatosPersonales(alumno, definidos),
    );
    this.auditar(usuario, alumno._id, ip, 'alumno.corregir');
    return guardado;
  }

  buscarPorId(id: Types.ObjectId): Promise<AlumnoDocument | null> {
    return this.alumnosRepo.buscarPorId(id);
  }

  buscarPorRut(rut: string): Promise<AlumnoDocument | null> {
    return this.alumnosRepo.buscarPorRut(normalizarRut(rut));
  }

  buscarPorIpe(ipe: string): Promise<AlumnoDocument | null> {
    return this.alumnosRepo.buscarPorIpe(ipe.trim().toUpperCase());
  }

  listarPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]> {
    return this.alumnosRepo.listarPorCurso(cursoId, anio);
  }

  listarActivosPorCursos(
    cursoIds: Types.ObjectId[],
    anio: number,
  ): Promise<MatriculaActivaCurso[]> {
    return this.alumnosRepo.listarActivosPorCursos(cursoIds, anio);
  }

  listarTodosPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]> {
    return this.alumnosRepo.listarTodosPorCurso(cursoId, anio);
  }

  buscarPorNombreEnCurso(
    nombreCompleto: string,
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]> {
    return this.alumnosRepo.buscarPorNombreEnCurso(
      claveNombre(nombreCompleto),
      cursoId,
      anio,
    );
  }

  obtenerDatosPie(alumnoId: Types.ObjectId): Promise<DatosPie | undefined> {
    return this.alumnosRepo.obtenerDatosPie(alumnoId);
  }

  /** Traduce errores de persistencia a respuestas HTTP (sin datos personales). */
  private async guardando(
    operacion: () => Promise<AlumnoDocument>,
  ): Promise<AlumnoDocument> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof ErrorValidacionPersistencia) {
        throw new BadRequestException(error.detalles);
      }
      if (error instanceof ErrorRegistroDuplicado) {
        throw new ConflictException('Ya existe un alumno con ese RUT o IPE');
      }
      throw error;
    }
  }

  private auditar(
    usuario: UsuarioAutorizado,
    alumnoId: Types.ObjectId,
    ip: string,
    accion: 'alumno.ingresar' | 'alumno.corregir',
  ) {
    const registro: NuevoRegistroAuditoria = {
      usuarioId: usuario.id,
      accion,
      recurso: 'alumnos',
      recursoId: String(alumnoId),
      alumnoId,
      ip,
      fecha: new Date(),
    };
    this.eventos.emit(EVENTO_AUDITORIA_ACCESO, registro);
  }
}

function extraerCambiosDefinidos(
  cambios: Partial<DatosPersonalesAlumno>,
): Partial<DatosPersonalesAlumno> {
  const definidos: Partial<DatosPersonalesAlumno> = {};
  if (cambios.rut !== undefined) definidos.rut = cambios.rut;
  if (cambios.ipe !== undefined) definidos.ipe = cambios.ipe;
  if (cambios.nombres !== undefined) definidos.nombres = cambios.nombres;
  if (cambios.apellidoPaterno !== undefined) {
    definidos.apellidoPaterno = cambios.apellidoPaterno;
  }
  if (cambios.apellidoMaterno !== undefined) {
    definidos.apellidoMaterno = cambios.apellidoMaterno;
  }
  return definidos;
}
