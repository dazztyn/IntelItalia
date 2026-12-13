import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import {
  RequierePermisos,
  UsuarioActual,
  type UsuarioAutorizado,
} from '../comun/autorizacion';
import { CursosService } from '../cursos/cursos.service';
import { cursosPermitidos } from '../usuarios/alcance';
import { AlertasService } from './alertas.service';

// Sin auditoría: son agregados, sin datos personales.
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly cursosService: CursosService,
    private readonly alertasService: AlertasService,
  ) {}

  /** Asistencia y, con `alertas.ver`, semáforo: en total y por curso. */
  @Get()
  @RequierePermisos('alumnos.ver')
  async ver(
    @Query('anio', new ParseIntPipe({ optional: true }))
    anio: number | undefined,
    @UsuarioActual() usuario: UsuarioAutorizado,
  ) {
    const elegido = anio ?? new Date().getFullYear();
    const cursos = await this.cursosService.listarPorAnio(
      elegido,
      cursosPermitidos(usuario),
    );
    const { conteo, porCurso, ...totales } =
      await this.alertasService.dashboard(cursos, elegido);
    const verAlertas = usuario.permisos.includes('alertas.ver');

    return {
      anio: elegido,
      ...totales,
      ...(verAlertas && { conteo }),
      porCurso: porCurso.map(({ conteo, ...curso }) => ({
        ...curso,
        ...(verAlertas && { conteo }),
      })),
    };
  }
}
