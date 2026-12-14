import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  ErrorRegistroDuplicado,
  ErrorValidacionPersistencia,
} from '../comun/errores-persistencia';
import { normalizarRut } from '../comun/rut';
import { claveNombre } from '../comun/texto';
import { AlumnoDocument, Matricula } from './alumno.schema';
import {
  AccionNomina,
  FilaNominaEntrada,
  ResultadoNomina,
} from './interfaces/nomina.interface';
import { AlumnosRepository } from './repositorios/alumnos.repository';

const OTRO_CURSO =
  'Tiene matrícula activa en otro curso este año: cargar primero la nómina de ese curso';

/** Planificación y aplicación de cargas masivas de nómina (SIGE) sobre alumnos. */
@Injectable()
export class NominaAlumnosService {
  constructor(private readonly alumnosRepo: AlumnosRepository) {}

  /**
   * Qué hará la nómina del SIGE con cada fila, sin guardar nada: sirve para la
   * vista previa y para confirmar. Identifica por RUT o IPE, nunca por nombre.
   */
  async planificarNomina(
    curso: { _id: Types.ObjectId; anio: number },
    filas: FilaNominaEntrada[],
  ): Promise<AccionNomina[]> {
    const ruts = new Set<string>();
    const ipes = new Set<string>();

    for (const fila of filas) {
      if (fila.error) continue;
      if (fila.rut) ruts.add(normalizarRut(fila.rut));
      else if (fila.ipe) ipes.add(fila.ipe.trim().toUpperCase());
    }

    const existentes = await this.alumnosRepo.buscarPorRutsEIpes(
      [...ruts],
      [...ipes],
    );
    const porRut = new Map<string, AlumnoDocument>();
    const porIpe = new Map<string, AlumnoDocument>();
    for (const alumno of existentes) {
      if (alumno.rut) porRut.set(alumno.rut, alumno);
      if (alumno.ipe) porIpe.set(alumno.ipe, alumno);
    }

    const vistos = new Set<string>();
    const acciones: AccionNomina[] = [];

    for (const fila of filas) {
      const sinAlumno = { fila, alumno: null, nombreDistinto: false };
      const identificador = fila.rut
        ? normalizarRut(fila.rut)
        : fila.ipe?.trim().toUpperCase();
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

      const alumno = fila.rut
        ? porRut.get(identificador)
        : porIpe.get(identificador);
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
        await this.aplicarAccion(curso, accion);
        resultado.filasGuardadas++;
      } catch (error) {
        if (error instanceof ErrorRegistroDuplicado) {
          resultado.errores.push({
            fila: fila.fila,
            mensaje: 'Ya existe un alumno con ese RUT o IPE',
          });
          continue;
        }
        if (error instanceof ErrorValidacionPersistencia) {
          // El detalle de validación podría copiar datos del archivo.
          resultado.errores.push({
            fila: fila.fila,
            mensaje: 'Los datos del alumno no pasan la validación',
          });
          continue;
        }
        throw error;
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
}

function matriculaSegunNomina(
  curso: { _id: Types.ObjectId; anio: number },
  { fechaIngreso, fechaRetiro }: FilaNominaEntrada,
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
  fila: FilaNominaEntrada,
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
