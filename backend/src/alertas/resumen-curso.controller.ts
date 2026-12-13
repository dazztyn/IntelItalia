import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { AlumnosService } from '../alumnos/alumnos.service';
import { resumenAlumno } from '../alumnos/resumen-alumno';
import {
  RequierePermisos,
  UsuarioActual,
  type UsuarioAutorizado,
} from '../comun/autorizacion';
import { CursosService } from '../cursos/cursos.service';
import { tieneAccesoACurso } from '../usuarios/alcance';
import { AlertasService } from './alertas.service';
import { contarSemaforos } from './resumen-estados';

// Va en este módulo y no en CursosController: AlertasModule ya importa
// CursosModule, y al revés habría una dependencia circular.
@Controller('cursos')
export class ResumenCursoController {
  constructor(
    private readonly cursosService: CursosService,
    private readonly alumnosService: AlumnosService,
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

    const verAlertas = usuario.permisos.includes('alertas.ver');
    const [alumnos, estados] = await Promise.all([
      this.alumnosService.listarPorCurso(curso._id, curso.anio),
      this.alertasService.estadosDeCurso(curso._id, curso.anio),
    ]);
    const estadoDe = new Map(estados.map((e) => [String(e.alumnoId), e]));
    const conteo = contarSemaforos(
      alumnos.map((a) => estadoDe.get(String(a._id))?.semaforo ?? null),
    );

    const filas = alumnos.map((alumno) => {
      const estado = estadoDe.get(String(alumno._id));
      const semaforo = estado?.semaforo ?? null;
      return {
        ...resumenAlumno(alumno),
        porcentajeAsistencia: estado?.porcentajeAsistencia ?? null,
        categoriaAsistencia: estado?.categoriaAsistencia ?? null,
        periodoAsistencia: estado?.periodoAsistencia ?? null,
        ...(verAlertas && {
          semaforo,
          alertasActivas: estado?.alertasActivas.length ?? 0,
        }),
      };
    });

    return {
      curso: { id: curso._id, nombre: curso.nombre, anio: curso.anio },
      alumnos: filas,
      ...(verAlertas && { conteo }),
    };
  }
}
