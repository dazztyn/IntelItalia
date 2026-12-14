import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditoriaListener } from './auditoria.listener';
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
  providers: [
    AuditoriaListener,
    {
      provide: AuditoriaRepository,
      useClass: MongooseAuditoriaRepository,
    },
  ],
  exports: [AuditoriaRepository],
})
export class AuditoriaModule {}
