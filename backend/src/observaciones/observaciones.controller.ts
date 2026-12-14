import { Body, Controller, Param, Post } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  RequierePermisos,
  UsuarioActual,
  type UsuarioAutorizado,
} from '../comun/autorizacion';
import { CrearObservacionDto } from './dto/crear-observacion.dto';
import { ObservacionesService } from './observaciones.service';
import { resumenObservacion } from './resumen-observacion';

@Controller('alumnos/:id/observaciones')
export class ObservacionesController {
  constructor(private readonly observacionesService: ObservacionesService) {}

  @Post()
  @RequierePermisos('observaciones.crear')
  async crear(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CrearObservacionDto,
    @UsuarioActual() usuario: UsuarioAutorizado,
  ) {
    const creada = await this.observacionesService.registrarParaAlumno(
      id,
      dto,
      usuario,
    );
    return resumenObservacion(creada);
  }
}
