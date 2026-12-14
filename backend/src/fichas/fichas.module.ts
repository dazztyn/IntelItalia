import { Module } from '@nestjs/common';
import { AlertasModule } from '../alertas/alertas.module';
import { AlumnosModule } from '../alumnos/alumnos.module';
import { CursosModule } from '../cursos/cursos.module';
import { EvaluacionesModule } from '../evaluaciones/evaluaciones.module';
import { ObservacionesModule } from '../observaciones/observaciones.module';
import { FichasController } from './fichas.controller';
import { FichasService } from './fichas.service';

// Módulo aparte porque junta alumnos, cursos, evaluaciones, alertas y observaciones.
@Module({
  imports: [
    AlumnosModule,
    CursosModule,
    EvaluacionesModule,
    AlertasModule,
    ObservacionesModule,
  ],
  controllers: [FichasController],
  providers: [FichasService],
})
export class FichasModule {}
