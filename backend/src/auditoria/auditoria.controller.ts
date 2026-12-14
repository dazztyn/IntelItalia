import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { RequierePermisos } from '../comun/autorizacion';
import { AuditoriaService } from './auditoria.service';

@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly auditoriaService: AuditoriaService) {}

  @Get()
  @RequierePermisos('auditoria.ver')
  listar(
    @Query('limite', new DefaultValuePipe(100), ParseIntPipe) limite: number,
  ) {
    return this.auditoriaService.listarRecientes(limite);
  }
}
