import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { Types } from 'mongoose';
import { AlumnosService } from '../alumnos/alumnos.service';
import { AsistenciasService } from '../asistencias/asistencias.service';
import { CursosService } from '../cursos/cursos.service';
import { conciliar, semaforoPorSeveridad } from './conciliar';
import type {
  ContextoAlumno,
  EvaluadorAlerta,
} from './interfaces/evaluador-alerta.interface';
import { REGLAS_INICIALES } from './reglas-iniciales';
import { AlertasRepository } from './repositorios/alertas.repository';
import { EstadosAlumnoRepository } from './repositorios/estados-alumno.repository';
import { ReglasAlertaRepository } from './repositorios/reglas-alerta.repository';
import type { AlertaDocument } from './schemas/alerta.schema';
import type { ReglaAlertaDocument } from './schemas/regla-alerta.schema';

/** Los evaluadores registrados: uno por tipo de alerta. */
export const EVALUADORES = 'EVALUADORES';

// Motor de alertas (docs/ARQUITECTURA.md, sección 5): corre los evaluadores,
// concilia con las alertas abiertas y deja el semáforo en `estadosAlumno`.
@Injectable()
export class MotorAlertasService implements OnModuleInit {
  constructor(
    @Inject(EVALUADORES) private readonly evaluadores: EvaluadorAlerta[],
    private readonly reglasRepo: ReglasAlertaRepository,
    private readonly alertasRepo: AlertasRepository,
    private readonly estadosRepo: EstadosAlumnoRepository,
    private readonly alumnosService: AlumnosService,
    private readonly asistenciasService: AsistenciasService,
    private readonly cursosService: CursosService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.asegurarReglasIniciales();
  }

  asegurarReglasIniciales(): Promise<void> {
    return this.reglasRepo.asegurarIniciales(REGLAS_INICIALES);
  }

  /** Alumnos con matrícula activa en el curso. */
  async recalcularCurso(cursoId: Types.ObjectId, anio: number): Promise<void> {
    const reglas = new Map(
      (await this.reglasRepo.listarActivas()).map((r) => [r.codigo, r]),
    );
    const alumnos = await this.alumnosService.listarPorCurso(cursoId, anio);
    const ids = alumnos.map((alumno) => alumno._id);
    const [meses, abiertas] = await Promise.all([
      this.asistenciasService.listarPorAlumnos(ids, anio),
      this.alertasRepo.listarAbiertas(ids, anio),
    ]);
    const mesesDe = agruparPorAlumno(meses);
    const abiertasDe = agruparPorAlumno(abiertas);

    for (const alumnoId of ids) {
      await this.recalcularAlumno(
        {
          alumnoId,
          anio,
          asistenciaMensual: mesesDe.get(String(alumnoId)) ?? [],
        },
        cursoId,
        reglas,
        abiertasDe.get(String(alumnoId)) ?? [],
      );
    }
  }

  /** Recálculo manual de todos los cursos del año; devuelve cuántos fueron. */
  async recalcularAnio(anio: number): Promise<number> {
    const cursos = await this.cursosService.listarPorAnio(anio);
    for (const curso of cursos) await this.recalcularCurso(curso._id, anio);
    return cursos.length;
  }

  // shortcut: sin transacción ni bloqueo; dos cargas simultáneas del mismo curso
  // pueden duplicar una alerta (el siguiente recálculo la cierra). La cola de
  // BullMQ (sección 5.4) las ordenará.
  private async recalcularAlumno(
    contexto: ContextoAlumno,
    cursoId: Types.ObjectId,
    reglas: Map<string, ReglaAlertaDocument>,
    abiertas: AlertaDocument[],
  ): Promise<void> {
    const { alumnoId, anio } = contexto;
    const resultados = this.evaluadores.flatMap((evaluador) => {
      const regla = reglas.get(evaluador.codigoRegla);
      const resultado = regla && evaluador.evaluar(contexto, regla);
      return resultado ? [resultado] : [];
    });
    const detectadas = resultados.flatMap((r) => r.alertas);
    const { crear, actualizar, cerrar } = conciliar(abiertas, detectadas);
    const ahora = new Date();
    const alertasActivas: Types.ObjectId[] = [];

    for (const deteccion of crear) {
      const alerta = await this.alertasRepo.crear({
        ...deteccion,
        alumnoId,
        anio,
        fechaDeteccion: ahora,
      });
      alertasActivas.push(alerta._id);
    }
    // Mantienen su estado (p. ej. `enSeguimiento`) y su fecha de detección.
    for (const { alerta, deteccion } of actualizar) {
      await this.alertasRepo.actualizar(alerta._id, {
        severidad: deteccion.severidad,
        detalle: deteccion.detalle,
      });
      alertasActivas.push(alerta._id);
    }
    for (const alerta of cerrar) {
      await this.alertasRepo.actualizar(alerta._id, {
        estado: 'cerrada',
        cerradaEn: ahora,
        cerradaPor: null,
        comentarioCierre: 'Cerrada automáticamente: dejó de cumplirse',
      });
    }

    await this.estadosRepo.guardar({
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
    });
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
