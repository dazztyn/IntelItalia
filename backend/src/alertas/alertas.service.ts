import { Inject, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { resumenAlumno } from '../alumnos/resumen-alumno';
import { AsistenciasService } from '../asistencias/asistencias.service';
import type { CursoDocument } from '../cursos/curso.schema';
import { EvaluacionesService } from '../evaluaciones/evaluaciones.service';
import { CONSULTA_ALUMNOS_CURSO } from './alertas.tokens';
import { asistenciaPorSemestre } from './asistencia-semestral';
import type {
  AsistenciaSemestre,
  ParametrosAsistencia,
} from './interfaces/asistencia-semestral.interface';
import type { ConsultaAlumnosCurso } from './interfaces/consulta-alumnos-curso.interface';
import { AlertasRepository } from './repositorios/alertas.repository';
import { EstadosAlumnoRepository } from './repositorios/estados-alumno.repository';
import { ReglasAlertaRepository } from './repositorios/reglas-alerta.repository';
import {
  contarSemaforos,
  promedioAsistencia,
  ultimoDiaPorArea,
} from './resumen-estados';
import type { AlertaDocument } from './schemas/alerta.schema';
import type { EstadoAlumnoDocument } from './schemas/estado-alumno.schema';

/** Lectura de lo que calcula el motor. No revisa permisos: lo hace quien la usa. */
@Injectable()
export class AlertasService {
  constructor(
    private readonly reglasRepo: ReglasAlertaRepository,
    private readonly alertasRepo: AlertasRepository,
    private readonly estadosRepo: EstadosAlumnoRepository,
    private readonly asistenciasService: AsistenciasService,
    @Inject(CONSULTA_ALUMNOS_CURSO)
    private readonly alumnos: ConsultaAlumnosCurso,
    private readonly evaluacionesService: EvaluacionesService,
  ) {}

  /** Alumnos activos del curso con su asistencia, su DIA y, opcionalmente, semáforo y conteo. */
  async resumenCurso(curso: CursoDocument, incluirAlertas: boolean) {
    const [alumnos, estados] = await Promise.all([
      this.alumnos.listarPorCurso(curso._id, curso.anio),
      this.estadosRepo.listarPorCurso(curso._id, curso.anio),
    ]);
    const evaluaciones = await this.evaluacionesService.listarParaAlertas(
      alumnos.map((a) => a._id),
      curso.anio,
    );
    const estadoDe = new Map(estados.map((e) => [String(e.alumnoId), e]));
    const evaluacionesDe = new Map<string, typeof evaluaciones>();
    for (const r of evaluaciones) {
      const clave = String(r.alumnoId);
      evaluacionesDe.set(clave, [...(evaluacionesDe.get(clave) ?? []), r]);
    }
    const conteo = contarSemaforos(
      alumnos.map((a) => estadoDe.get(String(a._id))?.semaforo ?? null),
    );

    const filas = alumnos.map((alumno) => {
      const estado = estadoDe.get(String(alumno._id));
      const semaforo = estado?.semaforo ?? null;
      return {
        ...resumenAlumno(alumno),
        porcentajeAsistencia: estado?.porcentajeAsistencia ?? null,
        categoriaAsistencia: estado?.categoriaAsistencia ?? null,
        periodoAsistencia: estado?.periodoAsistencia ?? null,
        dia: ultimoDiaPorArea(evaluacionesDe.get(String(alumno._id)) ?? []),
        ...(incluirAlertas && {
          semaforo,
          alertasActivas: estado?.alertasActivas.length ?? 0,
        }),
      };
    });

    return {
      curso: { id: curso._id, nombre: curso.nombre, anio: curso.anio },
      alumnos: filas,
      ...(incluirAlertas && { conteo }),
    };
  }

  /** Totales y por curso, contando solo matrículas activas. */
  async dashboard(cursos: CursoDocument[], anio: number) {
    const cursoIds = cursos.map((curso) => curso._id);
    const [estados, matriculasActivas] = await Promise.all([
      this.estadosRepo.listarPorCursos(cursoIds, anio),
      this.alumnos.listarActivosPorCursos(cursoIds, anio),
    ]);
    const estadoDe = new Map(estados.map((e) => [String(e.alumnoId), e]));
    const alumnosDeCurso = new Map<string, Types.ObjectId[]>();
    for (const { cursoId, alumnoId } of matriculasActivas) {
      const clave = String(cursoId);
      const lista = alumnosDeCurso.get(clave);
      if (lista) lista.push(alumnoId);
      else alumnosDeCurso.set(clave, [alumnoId]);
    }

    // Se parte de los alumnos activos: el estado de un retirado no cuenta.
    const estadosPorCurso = cursos.map((curso) =>
      (alumnosDeCurso.get(String(curso._id)) ?? []).map((alumnoId) =>
        estadoDe.get(String(alumnoId)),
      ),
    );
    const resumir = (grupo: Array<EstadoAlumnoDocument | undefined>) => ({
      totalAlumnos: grupo.length,
      asistenciaPromedio: promedioAsistencia(
        grupo.map((e) => e?.porcentajeAsistencia ?? null),
      ),
      conteo: contarSemaforos(grupo.map((e) => e?.semaforo ?? null)),
    });

    return {
      ...resumir(estadosPorCurso.flat()),
      porCurso: cursos.map((curso, i) => ({
        id: curso._id,
        nombre: curso.nombre,
        ...resumir(estadosPorCurso[i]),
      })),
    };
  }

  estadoDe(
    alumnoId: Types.ObjectId,
    anio: number,
  ): Promise<EstadoAlumnoDocument | null> {
    return this.estadosRepo.buscar(alumnoId, anio);
  }

  estadosDeCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<EstadoAlumnoDocument[]> {
    return this.estadosRepo.listarPorCurso(cursoId, anio);
  }

  alertasAbiertas(
    alumnoId: Types.ObjectId,
    anio: number,
  ): Promise<AlertaDocument[]> {
    return this.alertasRepo.listarAbiertas([alumnoId], anio);
  }

  /** Aunque la regla esté inactiva: sus semestres siguen agrupando los meses. */
  async asistenciaPorSemestre(
    alumnoId: Types.ObjectId,
    anio: number,
  ): Promise<AsistenciaSemestre[]> {
    const [regla, meses] = await Promise.all([
      this.reglasRepo.buscarPorCodigo('asistencia'),
      this.asistenciasService.listarPorAlumnos([alumnoId], anio),
    ]);
    if (!regla) return [];
    return asistenciaPorSemestre(
      meses,
      regla.parametros as ParametrosAsistencia,
    );
  }
}
