import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AlumnosModule } from '../alumnos/alumnos.module';
import { AlumnosService } from '../alumnos/alumnos.service';
import { AsistenciasModule } from '../asistencias/asistencias.module';
import { EvaluacionesModule } from '../evaluaciones/evaluaciones.module';
import { CursosModule } from '../cursos/cursos.module';
import { AlertasListener } from './alertas.listener';
import { AlertasService } from './alertas.service';
import { CONSULTA_ALUMNOS_CURSO, EVALUADORES } from './alertas.tokens';
import { DashboardController } from './dashboard.controller';
import { EvaluadorAsistencia } from './evaluadores/evaluador-asistencia';
import { EvaluadorEvaluacionesExternas } from './evaluadores/evaluador-evaluaciones-externas';
import type { EvaluadorAlerta } from './interfaces/evaluador-alerta.interface';
import { MotorAlertasService } from './motor-alertas.service';
import { AlertasRepository } from './repositorios/alertas.repository';
import { EstadosAlumnoRepository } from './repositorios/estados-alumno.repository';
import { MongooseAlertasRepository } from './repositorios/mongoose-alertas.repository';
import { MongooseEstadosAlumnoRepository } from './repositorios/mongoose-estados-alumno.repository';
import { MongooseReglasAlertaRepository } from './repositorios/mongoose-reglas-alerta.repository';
import { ReglasAlertaRepository } from './repositorios/reglas-alerta.repository';
import { ResumenCursoController } from './resumen-curso.controller';
import { Alerta, AlertaSchema } from './schemas/alerta.schema';
import {
  EstadoAlumno,
  EstadoAlumnoSchema,
} from './schemas/estado-alumno.schema';
import { ReglaAlerta, ReglaAlertaSchema } from './schemas/regla-alerta.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ReglaAlerta.name, schema: ReglaAlertaSchema },
      { name: Alerta.name, schema: AlertaSchema },
      { name: EstadoAlumno.name, schema: EstadoAlumnoSchema },
    ]),
    AlumnosModule,
    CursosModule,
    AsistenciasModule,
    EvaluacionesModule,
  ],
  controllers: [ResumenCursoController, DashboardController],
  providers: [
    AlertasService,
    MotorAlertasService,
    AlertasListener,
    EvaluadorAsistencia,
    EvaluadorEvaluacionesExternas,
    // Un tipo de alerta nuevo se suma aquí.
    {
      provide: EVALUADORES,
      inject: [EvaluadorAsistencia, EvaluadorEvaluacionesExternas],
      useFactory: (...evaluadores: EvaluadorAlerta[]) => evaluadores,
    },
    {
      provide: CONSULTA_ALUMNOS_CURSO,
      useExisting: AlumnosService,
    },
    {
      provide: ReglasAlertaRepository,
      useClass: MongooseReglasAlertaRepository,
    },
    { provide: AlertasRepository, useClass: MongooseAlertasRepository },
    {
      provide: EstadosAlumnoRepository,
      useClass: MongooseEstadosAlumnoRepository,
    },
  ],
  exports: [AlertasService, MotorAlertasService],
})
export class AlertasModule {}
