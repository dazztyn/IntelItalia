import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import { AlertasService } from '../alertas/alertas.service';
import type { AlertaDocument } from '../alertas/schemas/alerta.schema';
import { AlumnosService } from '../alumnos/alumnos.service';
import {
  EVENTO_AUDITORIA_ACCESO,
  type NuevoRegistroAuditoria,
} from '../comun/auditoria';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import { CursosService } from '../cursos/cursos.service';
import { EvaluacionesService } from '../evaluaciones/evaluaciones.service';
import { ObservacionesService } from '../observaciones/observaciones.service';
import { resumenObservacion } from '../observaciones/resumen-observacion';
import { tieneAccesoACurso } from '../usuarios/alcance';

// Ficha del alumno (docs/ARQUITECTURA.md, sección 9): junta en una respuesta lo
// que se sabe del alumno. Solo lee; las alertas las calcula el motor de alertas.
@Injectable()
export class FichasService {
  constructor(
    private readonly alumnosService: AlumnosService,
    private readonly cursosService: CursosService,
    private readonly evaluacionesService: EvaluacionesService,
    private readonly alertasService: AlertasService,
    private readonly observacionesService: ObservacionesService,
    private readonly eventos: EventEmitter2,
  ) {}

  async obtener(id: Types.ObjectId, usuario: UsuarioAutorizado, ip: string) {
    const alumno = await this.alumnosService.buscarPorId(id);
    if (!alumno) throw new NotFoundException('El alumno no existe');

    // Alcance por curso (sección 7.4): el docente solo ve alumnos de sus cursos.
    if (
      !alumno.matriculas.some((matricula) =>
        tieneAccesoACurso(usuario, matricula.cursoId),
      )
    ) {
      this.auditar(usuario, id, ip, 'accesoDenegado');
      throw new ForbiddenException('El alumno no está en sus cursos');
    }

    const matriculasOrdenadas = [...alumno.matriculas].sort(
      (a, b) => b.anio - a.anio,
    );
    const idsCursosUnicos = [
      ...new Set(matriculasOrdenadas.map((m) => String(m.cursoId))),
    ].map((idTexto) => new Types.ObjectId(idTexto));

    // Asistencia, alertas y observaciones del año de la matrícula activa o, si no hay, la última.
    const { anio } =
      matriculasOrdenadas.find((m) => m.estado === 'activa') ??
      matriculasOrdenadas[0];
    const verPie = usuario.permisos.includes('pie.ver');
    const verAlertas = usuario.permisos.includes('alertas.ver');

    // Todas las consultas independientes corren en paralelo (sin waterfall).
    const [
      cursosBD,
      evaluaciones,
      pie,
      semestres,
      estado,
      alertas,
      observaciones,
    ] = await Promise.all([
      this.cursosService.buscarPorIds(idsCursosUnicos),
      this.evaluacionesService.listarPorAlumno(id),
      // Dato sensible: solo con `pie.ver` (sección 8.2).
      verPie
        ? this.alumnosService.obtenerDatosPie(id)
        : Promise.resolve(undefined),
      this.alertasService.asistenciaPorSemestre(id, anio),
      verAlertas ? this.alertasService.estadoDe(id, anio) : null,
      verAlertas
        ? this.alertasService.alertasAbiertas(id, anio)
        : ([] as AlertaDocument[]),
      this.observacionesService.listarPorAlumno(id, anio, usuario),
    ]);

    const mapaCursos = new Map(cursosBD.map((c) => [String(c._id), c.nombre]));
    const matriculas = matriculasOrdenadas.map((matricula) => ({
      anio: matricula.anio,
      estado: matricula.estado,
      curso: {
        id: String(matricula.cursoId),
        nombre: mapaCursos.get(String(matricula.cursoId)) ?? null,
      },
    }));

    this.auditar(usuario, id, ip, 'ficha.ver');

    return {
      id: String(alumno._id),
      rut: alumno.rut,
      ipe: alumno.ipe,
      nombres: alumno.nombres,
      apellidoPaterno: alumno.apellidoPaterno,
      apellidoMaterno: alumno.apellidoMaterno,
      matriculas,
      ...(verPie && {
        pie: pie ? { participa: pie.participa, tipoNee: pie.tipoNee } : null,
      }),
      evaluaciones: evaluaciones.map((resultado) => ({
        tipo: resultado.tipoEvaluacionId.codigo,
        nombre: resultado.tipoEvaluacionId.nombre,
        anio: resultado.anio,
        momento: resultado.momento,
        area: resultado.area,
        resultados: resultado.resultados,
        nivelNormalizado: resultado.nivelNormalizado,
      })),
      asistencia: semestres.map(
        ({ periodo, diasPresente, diasTrabajados, porcentaje, categoria }) => ({
          periodo,
          diasPresente,
          diasTrabajados,
          porcentaje,
          categoria,
        }),
      ),
      observaciones: observaciones.map(resumenObservacion),
      // Sin `alertas.ver` estas claves no van.
      ...(verAlertas && {
        semaforo: estado?.semaforo ?? null,
        alertas: alertas.map((alerta) => ({
          id: String(alerta._id),
          tipo: alerta.tipo,
          area: alerta.area,
          severidad: alerta.severidad,
          detalle: alerta.detalle,
          estado: alerta.estado,
          fechaDeteccion: alerta.fechaDeteccion,
        })),
      }),
    };
  }

  private auditar(
    usuario: UsuarioAutorizado,
    alumnoId: Types.ObjectId,
    ip: string,
    accion: 'ficha.ver' | 'accesoDenegado',
  ) {
    const registro: NuevoRegistroAuditoria = {
      usuarioId: usuario.id,
      accion,
      recurso: 'alumnos',
      recursoId: String(alumnoId),
      alumnoId,
      ip,
      fecha: new Date(),
    };
    this.eventos.emit(EVENTO_AUDITORIA_ACCESO, registro);
  }
}
