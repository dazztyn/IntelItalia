import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Error as ErrorMongoose, Types } from 'mongoose';
import type { FilaNomina } from '../cargas/interfaces/archivo-nomina.interface';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import { esRutValido, normalizarRut } from '../comun/rut';
import { claveNombre } from '../comun/texto';
import { tieneAccesoACurso } from '../usuarios/alcance';
import { AlumnoDocument, DatosPie, Matricula } from './alumno.schema';
import {
  DatosAlumno,
  DatosPersonalesAlumno,
} from './interfaces/datos-alumno.interface';
import { AccionNomina, ResultadoNomina } from './interfaces/nomina.interface';
import { AlumnosRepository } from './repositorios/alumnos.repository';

const OTRO_CURSO =
  'Tiene matrícula activa en otro curso este año: cargar primero la nómina de ese curso';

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

    const matricula = {
      anio: curso.anio,
      cursoId: curso._id,
      estado: 'activa' as const,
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

  /**
   * Qué hará la nómina del SIGE con cada fila, sin guardar nada: sirve para la
   * vista previa y para confirmar. Identifica por RUT o IPE, nunca por nombre.
   */
  async planificarNomina(
    curso: { _id: Types.ObjectId; anio: number },
    filas: FilaNomina[],
  ): Promise<AccionNomina[]> {
    const vistos = new Set<string>();
    const acciones: AccionNomina[] = [];

    for (const fila of filas) {
      const sinAlumno = { fila, alumno: null, nombreDistinto: false };
      const identificador = fila.rut ?? fila.ipe;
      if (fila.error || !identificador) {
        acciones.push({ ...sinAlumno, accion: 'error', mensaje: fila.error });
        continue;
      }
      if (vistos.has(identificador)) {
        acciones.push({
          ...sinAlumno,
          accion: 'error',
          mensaje: 'El alumno ya aparece en otra fila del archivo',
        });
        continue;
      }
      vistos.add(identificador);

      // shortcut: una consulta por fila (≈25 por curso); buscar por lote si crecen
      const alumno = fila.rut
        ? await this.buscarPorRut(fila.rut)
        : await this.buscarPorIpe(identificador);
      acciones.push(
        alumno
          ? planificarExistente(curso, fila, alumno)
          : { ...sinAlumno, accion: 'crear' },
      );
    }
    return acciones;
  }

  /** Guarda lo planificado. El fallo de una fila no corta la carga. */
  async aplicarNomina(
    curso: { _id: Types.ObjectId; anio: number },
    acciones: AccionNomina[],
  ): Promise<ResultadoNomina> {
    const resultado: ResultadoNomina = { filasGuardadas: 0, errores: [] };

    for (const accion of acciones) {
      const { fila } = accion;
      if (accion.accion === 'sinCambios') continue;
      if (accion.accion === 'error') {
        resultado.errores.push({
          fila: fila.fila,
          mensaje: accion.mensaje ?? 'Fila inválida',
        });
        continue;
      }
      try {
        await this.guardando(() => this.aplicarAccion(curso, accion));
        resultado.filasGuardadas++;
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        resultado.errores.push({
          fila: fila.fila,
          // El detalle de validación podría copiar datos del archivo.
          mensaje:
            error instanceof ConflictException
              ? error.message
              : 'Los datos del alumno no pasan la validación',
        });
      }
    }
    return resultado;
  }

  private aplicarAccion(
    curso: { _id: Types.ObjectId; anio: number },
    { fila, alumno, matricula }: AccionNomina,
  ): Promise<AlumnoDocument> {
    const datos = matriculaSegunNomina(curso, fila);
    if (!alumno) {
      return this.alumnosRepo.crear({
        rut: fila.rut,
        ipe: fila.ipe,
        nombres: fila.nombres,
        apellidoPaterno: fila.apellidoPaterno,
        apellidoMaterno: fila.apellidoMaterno,
        matriculas: [datos],
      });
    }
    if (matricula) Object.assign(matricula, datos);
    else alumno.matriculas.push(datos);
    return this.alumnosRepo.guardar(alumno);
  }

  /** Corrige identificación o nombre; `save()` recalcula `nombreNormalizado`. */
  async corregir(
    id: Types.ObjectId,
    cambios: Partial<DatosPersonalesAlumno>,
    usuario: UsuarioAutorizado,
    ip: string,
  ): Promise<AlumnoDocument> {
    // El DTO trae como `undefined` los campos que no vinieron.
    const definidos = Object.fromEntries(
      Object.entries(cambios).filter(([, valor]) => valor !== undefined),
    );
    if (Object.keys(definidos).length === 0) {
      throw new BadRequestException('No hay datos para corregir');
    }

    const alumno = await this.alumnosRepo.buscarPorId(id);
    if (!alumno) throw new NotFoundException('El alumno no existe');
    // Mismo alcance que la ficha (sección 7.4).
    if (!alumno.matriculas.some((m) => tieneAccesoACurso(usuario, m.cursoId))) {
      throw new ForbiddenException('El alumno no está en sus cursos');
    }

    alumno.set(definidos);
    const guardado = await this.guardando(() =>
      this.alumnosRepo.guardar(alumno),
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

  /** Traduce los errores de Mongoose a respuestas HTTP (sin datos personales). */
  private async guardando(
    operacion: () => Promise<AlumnoDocument>,
  ): Promise<AlumnoDocument> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof ErrorMongoose.ValidationError) {
        throw new BadRequestException(
          Object.values(error.errors).map((detalle) => detalle.message),
        );
      }
      if ((error as { code?: number }).code === 11000) {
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

function matriculaSegunNomina(
  curso: { _id: Types.ObjectId; anio: number },
  { fechaIngreso, fechaRetiro }: FilaNomina,
): Matricula {
  return {
    anio: curso.anio,
    cursoId: curso._id,
    estado: fechaRetiro ? 'retirada' : 'activa',
    fechaIngreso: fechaIngreso ? new Date(fechaIngreso) : null,
    fechaRetiro: fechaRetiro ? new Date(fechaRetiro) : null,
  };
}

/** El alumno que ya existe conserva sus datos: la nómina solo toca su matrícula. */
function planificarExistente(
  curso: { _id: Types.ObjectId; anio: number },
  fila: FilaNomina,
  alumno: AlumnoDocument,
): AccionNomina {
  const base = {
    fila,
    alumno,
    nombreDistinto:
      claveNombre(fila.nombres, fila.apellidoPaterno, fila.apellidoMaterno) !==
      alumno.nombreNormalizado,
  };
  const delAnio = alumno.matriculas.filter((m) => m.anio === curso.anio);
  const deEsteCurso = delAnio.filter((m) => m.cursoId.equals(curso._id));
  // Puede haber una retirada anterior y una activa en el mismo curso.
  const matricula =
    deEsteCurso.find((m) => m.estado === 'activa') ?? deEsteCurso.at(-1);
  const nueva = matriculaSegunNomina(curso, fila);

  if (
    matricula &&
    matricula.estado === nueva.estado &&
    matricula.fechaIngreso?.getTime() === nueva.fechaIngreso?.getTime() &&
    matricula.fechaRetiro?.getTime() === nueva.fechaRetiro?.getTime()
  ) {
    return { ...base, accion: 'sinCambios' };
  }
  // La carga nunca toca otro curso, y solo puede haber una activa por año.
  const activaEnOtro = delAnio.some(
    (m) => m.estado === 'activa' && !m.cursoId.equals(curso._id),
  );
  if (activaEnOtro && nueva.estado === 'activa') {
    return { ...base, accion: 'error', mensaje: OTRO_CURSO };
  }
  return matricula
    ? { ...base, accion: 'actualizar', matricula }
    : { ...base, accion: 'matricular' };
}
