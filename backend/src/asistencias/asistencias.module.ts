import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AsistenciasService } from './asistencias.service';
import { AsistenciasRepository } from './repositorios/asistencias.repository';
import { MongooseAsistenciasRepository } from './repositorios/mongoose-asistencias.repository';
import { Asistencia, AsistenciaSchema } from './schemas/asistencia.schema';

// Sin controlador: la asistencia se carga en `cargas` y se verá en la ficha.
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Asistencia.name, schema: AsistenciaSchema },
    ]),
  ],
  providers: [
    AsistenciasService,
    { provide: AsistenciasRepository, useClass: MongooseAsistenciasRepository },
  ],
  exports: [AsistenciasService],
})
export class AsistenciasModule {}
