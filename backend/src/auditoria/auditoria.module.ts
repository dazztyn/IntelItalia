import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditoriaController } from './auditoria.controller';
import { AuditoriaListener } from './auditoria.listener';
import { AuditoriaService } from './auditoria.service';
import { AuditoriaRepository } from './repositorios/auditoria.repository';
import { MongooseAuditoriaRepository } from './repositorios/mongoose-auditoria.repository';
import {
  RegistroAuditoria,
  RegistroAuditoriaSchema,
} from './schemas/registro-auditoria.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: RegistroAuditoria.name, schema: RegistroAuditoriaSchema },
    ]),
  ],
  controllers: [AuditoriaController],
  providers: [
    AuditoriaService,
    AuditoriaListener,
    {
      provide: AuditoriaRepository,
      useClass: MongooseAuditoriaRepository,
    },
  ],
  exports: [AuditoriaRepository, AuditoriaService],
})
export class AuditoriaModule {}
