import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AlumnosModule } from '../alumnos/alumnos.module';
import { Observacion, ObservacionSchema } from './observacion.schema';
import { ObservacionesController } from './observaciones.controller';
import { ObservacionesService } from './observaciones.service';
import { MongooseObservacionesRepository } from './repositorios/mongoose-observaciones.repository';
import { ObservacionesRepository } from './repositorios/observaciones.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Observacion.name, schema: ObservacionSchema },
    ]),
    AlumnosModule,
  ],
  controllers: [ObservacionesController],
  providers: [
    ObservacionesService,
    {
      provide: ObservacionesRepository,
      useClass: MongooseObservacionesRepository,
    },
  ],
  exports: [ObservacionesService],
})
export class ObservacionesModule {}
