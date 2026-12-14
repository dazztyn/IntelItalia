import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Alumno, AlumnoSchema } from './alumno.schema';
import { AlumnosController } from './alumnos.controller';
import { AlumnosService } from './alumnos.service';
import { NominaAlumnosService } from './nomina-alumnos.service';
import { AlumnosRepository } from './repositorios/alumnos.repository';
import { MongooseAlumnosRepository } from './repositorios/mongoose-alumnos.repository';

// El listado y el ingreso por curso están en CursosController
// (/api/cursos/:id/alumnos), y la ficha en FichasController.
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Alumno.name, schema: AlumnoSchema }]),
  ],
  controllers: [AlumnosController],
  providers: [
    AlumnosService,
    NominaAlumnosService,
    { provide: AlumnosRepository, useClass: MongooseAlumnosRepository },
  ],
  exports: [AlumnosService, NominaAlumnosService],
})
export class AlumnosModule {}
