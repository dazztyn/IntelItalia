import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AlumnosModule } from '../alumnos/alumnos.module';
import { AsistenciasModule } from '../asistencias/asistencias.module';
import { CursosModule } from '../cursos/cursos.module';
import { EvaluacionesModule } from '../evaluaciones/evaluaciones.module';
import { CargasController } from './cargas.controller';
import { CargasService } from './cargas.service';
import { Carga, CargaSchema } from './schemas/carga.schema';
import { AliasNombre, AliasNombreSchema } from './schemas/alias-nombre.schema';
import { AliasNombresRepository } from './repositorios/alias-nombres.repository';
import { MongooseAliasNombresRepository } from './repositorios/mongoose-alias-nombres.repository';
import { CargasRepository } from './repositorios/cargas.repository';
import { MongooseCargasRepository } from './repositorios/mongoose-cargas.repository';
import { DiaEstrategia } from './estrategias/dia.estrategia';
import { MiAulaAsistenciaEstrategia } from './estrategias/mi-aula-asistencia.estrategia';
import { LetrappsEstrategia } from './estrategias/letrapps.estrategia';
import { NominaSigeEstrategia } from './estrategias/nomina-sige.estrategia';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Carga.name, schema: CargaSchema },
      { name: AliasNombre.name, schema: AliasNombreSchema },
    ]),
    CursosModule,
    AlumnosModule,
    EvaluacionesModule,
    AsistenciasModule,
  ],
  controllers: [CargasController],
  providers: [
    CargasService,
    DiaEstrategia,
    MiAulaAsistenciaEstrategia,
    LetrappsEstrategia,
    NominaSigeEstrategia,
    { provide: CargasRepository, useClass: MongooseCargasRepository },
    {
      provide: AliasNombresRepository,
      useClass: MongooseAliasNombresRepository,
    },
  ],
  exports: [CargasService],
})
export class CargasModule {}
