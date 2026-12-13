import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AlumnosService } from '../alumnos/alumnos.service';
import { AsistenciasService } from '../asistencias/asistencias.service';
import type { CursoDocument } from '../cursos/curso.schema';
import { asistenciaPorSemestre } from './asistencia-semestral';
import type {
  AsistenciaSemestre,
  ParametrosAsistencia,
} from './interfaces/asistencia-semestral.interface';
import { AlertasRepository } from './repositorios/alertas.repository';
import { EstadosAlumnoRepository } from './repositorios/estados-alumno.repository';
import { ReglasAlertaRepository } from './repositorios/reglas-alerta.repository';
import { contarSemaforos, promedioAsistencia } from './resumen-estados';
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
    private readonly alumnosService: AlumnosService,
  ) {}

  /** Totales y por curso, contando solo matrículas activas. */
  async dashboard(cursos: CursoDocument[], anio: number) {
    // shortcut: una consulta por curso (≈10); agregar en Mongo si crecen los cursos.
    const [estados, alumnosPorCurso] = await Promise.all([
      this.estadosRepo.listarPorCursos(
        cursos.map((curso) => curso._id),
        anio,
      ),
      Promise.all(
        cursos.map((curso) =>
          this.alumnosService.listarPorCurso(curso._id, anio),
        ),
      ),
    ]);
    const estadoDe = new Map(estados.map((e) => [String(e.alumnoId), e]));
    // Se parte de los alumnos: el estado de un retirado no cuenta.
    const estadosPorCurso = alumnosPorCurso.map((alumnos) =>
      alumnos.map((alumno) => estadoDe.get(String(alumno._id))),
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
