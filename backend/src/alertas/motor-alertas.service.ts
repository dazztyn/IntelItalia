import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { Types } from 'mongoose';
import { AsistenciasService } from '../asistencias/asistencias.service';
import { CursosService } from '../cursos/cursos.service';
import { EvaluacionesService } from '../evaluaciones/evaluaciones.service';
import { CONSULTA_ALUMNOS_CURSO, EVALUADORES } from './alertas.tokens';
import { conciliar, semaforoPorSeveridad } from './conciliar';
import type { CambiosAlertasLote } from './interfaces/cambios-alertas-lote.interface';
import type { ConsultaAlumnosCurso } from './interfaces/consulta-alumnos-curso.interface';
import type {
  ContextoAlumno,
  EvaluadorAlerta,
} from './interfaces/evaluador-alerta.interface';
import { REGLAS_INICIALES } from './reglas-iniciales';
import { AlertasRepository } from './repositorios/alertas.repository';
import { EstadosAlumnoRepository } from './repositorios/estados-alumno.repository';
import { ReglasAlertaRepository } from './repositorios/reglas-alerta.repository';
import type { AlertaDocument } from './schemas/alerta.schema';
import type { EstadoAlumno } from './schemas/estado-alumno.schema';
import type { ReglaAlertaDocument } from './schemas/regla-alerta.schema';

interface PlanRecalculoAlumno extends CambiosAlertasLote {
  estado: EstadoAlumno;
}

// Motor de alertas (docs/ARQUITECTURA.md, sección 5): corre los evaluadores,
// concilia con las alertas abiertas y deja el semáforo en `estadosAlumno`.
@Injectable()
export class MotorAlertasService implements OnModuleInit {
  constructor(
    @Inject(EVALUADORES) private readonly evaluadores: EvaluadorAlerta[],
    private readonly reglasRepo: ReglasAlertaRepository,
    private readonly alertasRepo: AlertasRepository,
    private readonly estadosRepo: EstadosAlumnoRepository,
    @Inject(CONSULTA_ALUMNOS_CURSO)
    private readonly alumnos: ConsultaAlumnosCurso,
    private readonly asistenciasService: AsistenciasService,
    private readonly cursosService: CursosService,
    private readonly evaluacionesService: EvaluacionesService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.asegurarReglasIniciales();
  }

  asegurarReglasIniciales(): Promise<void> {
    return this.reglasRepo.asegurarIniciales(REGLAS_INICIALES);
  }

  /** Alumnos con matrícula activa en el curso. */
  async recalcularCurso(cursoId: Types.ObjectId, anio: number): Promise<void> {
    const [reglasActivas, alumnos] = await Promise.all([
      this.reglasRepo.listarActivas(),
      this.alumnos.listarPorCurso(cursoId, anio),
    ]);
    if (alumnos.length === 0) return;

    const reglas = new Map(reglasActivas.map((r) => [r.codigo, r]));
    const ids = alumnos.map((alumno) => alumno._id);
    const [meses, evaluaciones, abiertas] = await Promise.all([
      this.asistenciasService.listarPorAlumnos(ids, anio),
      this.evaluacionesService.listarParaAlertas(ids, anio),
      this.alertasRepo.listarAbiertas(ids, anio),
    ]);
    const mesesDe = agruparPorAlumno(meses);
    const evaluacionesDe = agruparPorAlumno(evaluaciones);
    const abiertasDe = agruparPorAlumno(abiertas);
    const ahora = new Date();

    const cambiosAlertas: CambiosAlertasLote = {
      crear: [],
      actualizar: [],
      cerrar: [],
    };
    const estados: EstadoAlumno[] = [];

    for (const alumnoId of ids) {
      const clave = String(alumnoId);
      const plan = this.planificarAlumno(
        {
          alumnoId,
          anio,
          asistenciaMensual: mesesDe.get(clave) ?? [],
          evaluaciones: evaluacionesDe.get(clave) ?? [],
        },
        cursoId,
        reglas,
        abiertasDe.get(clave) ?? [],
        ahora,
      );
      cambiosAlertas.crear.push(...plan.crear);
      cambiosAlertas.actualizar.push(...plan.actualizar);
      cambiosAlertas.cerrar.push(...plan.cerrar);
      estados.push(plan.estado);
    }

    // shortcut: sin transacción ni bloqueo; dos cargas simultáneas del mismo curso
    // pueden duplicar una alerta (el siguiente recálculo la cierra). La cola de
    // BullMQ (sección 5.4) las ordenará.
    await Promise.all([
      this.alertasRepo.aplicarCambiosLote(cambiosAlertas),
      this.estadosRepo.guardarVarios(estados),
    ]);
  }

  /** Recálculo manual de todos los cursos del año; devuelve cuántos fueron. */
  async recalcularAnio(anio: number): Promise<number> {
    const cursos = await this.cursosService.listarPorAnio(anio);
    for (const curso of cursos) await this.recalcularCurso(curso._id, anio);
    return cursos.length;
  }

  private planificarAlumno(
    contexto: ContextoAlumno,
    cursoId: Types.ObjectId,
    reglas: Map<string, ReglaAlertaDocument>,
    abiertas: AlertaDocument[],
    ahora: Date,
  ): PlanRecalculoAlumno {
    const { alumnoId, anio } = contexto;
    const resultados = this.evaluadores.flatMap((evaluador) => {
      const regla = reglas.get(evaluador.codigoRegla);
      const resultado = regla && evaluador.evaluar(contexto, regla);
      return resultado ? [resultado] : [];
    });
    const detectadas = resultados.flatMap((r) => r.alertas);
    const { crear, actualizar, cerrar } = conciliar(abiertas, detectadas);
    const alertasActivas: Types.ObjectId[] = [];

    const crearConId = crear.map((deteccion) => {
      const id = new Types.ObjectId();
      alertasActivas.push(id);
      return {
        _id: id,
        ...deteccion,
        alumnoId,
        anio,
        fechaDeteccion: ahora,
      };
    });

    // Mantienen su estado (p. ej. `enSeguimiento`) y su fecha de detección.
    const actualizaciones = actualizar.map(({ alerta, deteccion }) => {
      alertasActivas.push(alerta._id);
      return {
        id: alerta._id,
        severidad: deteccion.severidad,
        detalle: deteccion.detalle,
      };
    });

    const cierres = cerrar.map((alerta) => ({
      id: alerta._id,
      cerradaEn: ahora,
      cerradaPor: null,
      comentarioCierre: 'Cerrada automáticamente: dejó de cumplirse',
    }));

    const estado: EstadoAlumno = {
      alumnoId,
      anio,
      cursoId,
      semaforo: semaforoPorSeveridad(
        detectadas.map((d) => d.severidad),
        resultados.length > 0,
      ),
      categoriaAsistencia: null,
      porcentajeAsistencia: null,
      periodoAsistencia: null,
      ...resultados.reduce((todo, r) => ({ ...todo, ...r.estado }), {}),
      alertasActivas,
      calculadoEn: ahora,
    };

    return {
      crear: crearConId,
      actualizar: actualizaciones,
      cerrar: cierres,
      estado,
    };
  }
}

function agruparPorAlumno<T extends { alumnoId: Types.ObjectId }>(
  registros: T[],
): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const registro of registros) {
    const clave = String(registro.alumnoId);
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(registro);
    else grupos.set(clave, [registro]);
  }
  return grupos;
}
