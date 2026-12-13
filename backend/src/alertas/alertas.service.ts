import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AsistenciasService } from '../asistencias/asistencias.service';
import { asistenciaPorSemestre } from './asistencia-semestral';
import type {
  AsistenciaSemestre,
  ParametrosAsistencia,
} from './interfaces/asistencia-semestral.interface';
import { AlertasRepository } from './repositorios/alertas.repository';
import { EstadosAlumnoRepository } from './repositorios/estados-alumno.repository';
import { ReglasAlertaRepository } from './repositorios/reglas-alerta.repository';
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
  ) {}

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
