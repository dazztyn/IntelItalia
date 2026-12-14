import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  RequierePermisos,
  UsuarioActual,
  type UsuarioAutorizado,
} from '../comun/autorizacion';
import { CursosService } from '../cursos/cursos.service';
import { tieneAccesoACurso } from '../usuarios/alcance';
import { AlertasService } from './alertas.service';

// Va en este módulo y no en CursosController: AlertasModule ya importa
// CursosModule, y al revés habría una dependencia circular.
@Controller('cursos')
export class ResumenCursoController {
  constructor(
    private readonly cursosService: CursosService,
    private readonly alertasService: AlertasService,
  ) {}

  /** Alumnos del curso con su asistencia y, con `alertas.ver`, su semáforo. */
  @Get(':id/resumen')
  @RequierePermisos('alumnos.ver')
  async resumen(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @UsuarioActual() usuario: UsuarioAutorizado,
  ) {
    // Antes de buscar el curso, para no revelar qué ids existen.
    if (!tieneAccesoACurso(usuario, id)) throw new ForbiddenException();

    const curso = await this.cursosService.buscarPorId(id);
    if (!curso) throw new NotFoundException('El curso no existe');

    return this.alertasService.resumenCurso(
      curso,
      usuario.permisos.includes('alertas.ver'),
    );
  }
}
