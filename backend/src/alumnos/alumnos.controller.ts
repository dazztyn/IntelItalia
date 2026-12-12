import { Body, Controller, Param, Patch, Req } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Types } from 'mongoose';
import {
  RequierePermisos,
  UsuarioActual,
  type UsuarioAutorizado,
} from '../comun/autorizacion';
import { AlumnosService } from './alumnos.service';
import { CorregirAlumnoDto } from './dto/corregir-alumno.dto';
import { resumenAlumno } from './resumen-alumno';

// El ingreso está en CursosController (POST /api/cursos/:id/alumnos) y la ficha
// (GET /api/alumnos/:id) en FichasController.
@Controller('alumnos')
export class AlumnosController {
  constructor(private readonly alumnosService: AlumnosService) {}

  /** Corrige RUT, IPE o nombre de un alumno; queda en `registroAuditoria`. */
  @Patch(':id')
  @RequierePermisos('alumnos.gestionar')
  async corregir(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CorregirAlumnoDto,
    @UsuarioActual() usuario: UsuarioAutorizado,
    @Req() peticion: Request,
  ) {
    const alumno = await this.alumnosService.corregir(
      id,
      dto,
      usuario,
      peticion.ip || 'desconocida',
    );
    return resumenAlumno(alumno);
  }
}
