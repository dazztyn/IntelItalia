import { Types } from 'mongoose';
import { AlumnoDocument } from '../../alumnos/alumno.schema';
import { AlumnosService } from '../../alumnos/alumnos.service';
import type { UsuarioAutorizado } from '../../comun/autorizacion';
import { sugerirCandidatosSimilares } from '../../comun/similitud-nombre';
import { claveNombre } from '../../comun/texto';
import { CursoDocument } from '../../cursos/curso.schema';
import { CursosService } from '../../cursos/cursos.service';
import type { Permiso } from '../../usuarios/permisos';
import { CargaDto } from '../dto/carga.dto';
import type {
  DatosAliasNombre,
  MapaAliasNombres,
} from '../interfaces/alias-nombre.interface';
import { ArchivoSubido } from '../interfaces/archivo-subido.interface';
import {
  DatosParseados,
  EstrategiaCarga,
  FilaAprobada,
  FilaExtraida,
  ResultadoProcesamientoCarga,
} from '../interfaces/estrategia-carga.interface';
import {
  DatosFilaVistaPrevia,
  FilaVistaPrevia,
  VistaPrevia,
} from '../interfaces/vista-previa.interface';
import { AliasNombresRepository } from '../repositorios/alias-nombres.repository';
import { ErrorFila, FuenteCarga } from '../schemas/carga.schema';
import { resolverCursoAutorizado } from './resolver-curso-autorizado';

export abstract class ProcesadorCargaBase<
  TDatos,
  TMeta,
> implements EstrategiaCarga {
  abstract readonly fuente: FuenteCarga;
  abstract readonly permiso: Permiso;
  abstract readonly extension: string;
  abstract readonly firmaBytes: readonly number[];
  /** Nombre del campo que se informa en `ErrorFila` cuando falla la lectura de una fila. */
  protected abstract readonly campoErrorFila: string;

  constructor(
    protected readonly cursosService: CursosService,
    protected readonly alumnosService: AlumnosService,
    protected readonly aliasRepo: AliasNombresRepository,
  ) {}

  protected abstract parsear(
    archivo: ArchivoSubido,
    dto: CargaDto,
  ): Promise<DatosParseados<TDatos, TMeta>>;

  /** `resultados` es lo que se guarda; los otros dos campos solo los llena el DIA. */
  protected abstract armarDatosVistaPrevia(datos: TDatos): DatosFilaVistaPrevia;

  protected abstract guardarFilas(
    filasAprobadas: FilaAprobada<TDatos>[],
    curso: CursoDocument,
    anio: number,
    cargaId: Types.ObjectId,
    meta: TMeta,
  ): Promise<void>;

  async previsualizar(
    archivo: ArchivoSubido,
    dto: CargaDto,
    usuario: UsuarioAutorizado,
  ): Promise<VistaPrevia> {
    const { vistaPrevia } = await this.analizar(archivo, dto, usuario);
    return vistaPrevia;
  }

  async procesarConfirmacion(
    archivo: ArchivoSubido,
    dto: CargaDto,
    resoluciones: Record<string, string | null>,
    usuario: UsuarioAutorizado,
    cargaId: Types.ObjectId,
  ): Promise<ResultadoProcesamientoCarga> {
    const { vistaPrevia, curso, meta, filasExtraidas, matriculadosActivosIds } =
      await this.analizar(archivo, dto, usuario);

    const { filasAprobadas, errores, guardados } = this.filtrarFilasConfirmadas(
      vistaPrevia.filas,
      filasExtraidas,
      resoluciones,
      matriculadosActivosIds,
    );

    if (filasAprobadas.length > 0) {
      await this.guardarFilas(
        filasAprobadas,
        curso,
        vistaPrevia.anio,
        cargaId,
        meta,
      );
    }

    const aliasesNuevos = this.extraerAliasesNuevos(
      vistaPrevia.filas,
      resoluciones,
      guardados,
      curso._id,
      usuario.id,
    );
    await this.aliasRepo.guardarVarios(aliasesNuevos);

    return {
      cursoId: curso._id,
      anio: vistaPrevia.anio,
      momento: vistaPrevia.momento,
      area: vistaPrevia.area,
      filasTotales: vistaPrevia.filas.length,
      filasOk: guardados.size,
      errores,
    };
  }

  private async analizar(
    archivo: ArchivoSubido,
    dto: CargaDto,
    usuario: UsuarioAutorizado,
  ) {
    const parseado = await this.parsear(archivo, dto);
    const curso = await resolverCursoAutorizado(
      this.cursosService,
      parseado.anio,
      parseado.nivel,
      parseado.letra,
      usuario,
    );

    // Incluye todas las matrículas del curso y año (activas, retiradas y trasladadas),
    // cargadas en paralelo con los aliases ya recordados para el curso.
    const [alumnosCurso, alias] = await Promise.all([
      this.alumnosService.listarTodosPorCurso(curso._id, parseado.anio),
      this.aliasRepo.listarPorFuenteYCurso(this.fuente, curso._id),
    ]);

    const mapaPorNombre = new Map<string, AlumnoDocument[]>();
    const porId = new Map<string, AlumnoDocument>();
    const matriculadosActivosIds = new Set<string>();

    for (const alumno of alumnosCurso) {
      const idTexto = String(alumno._id);
      porId.set(idTexto, alumno);

      const lista = mapaPorNombre.get(alumno.nombreNormalizado);
      if (lista) lista.push(alumno);
      else mapaPorNombre.set(alumno.nombreNormalizado, [alumno]);

      const tieneActiva = alumno.matriculas.some(
        (m) =>
          m.cursoId.equals(curso._id) &&
          m.anio === parseado.anio &&
          m.estado === 'activa',
      );
      if (tieneActiva) matriculadosActivosIds.add(idTexto);
    }

    const filas = parseado.filas.map((fila) =>
      this.identificar(fila, alumnosCurso, mapaPorNombre, porId, alias),
    );

    const vistaPrevia: VistaPrevia = {
      curso: { id: String(curso._id), nombre: curso.nombre },
      anio: parseado.anio,
      area: parseado.area,
      momento: parseado.momento,
      ejes: parseado.ejes,
      filas,
    };

    return {
      vistaPrevia,
      curso,
      meta: parseado.meta,
      filasExtraidas: parseado.filas,
      matriculadosActivosIds,
    };
  }

  private filtrarFilasConfirmadas(
    filasVistaPrevia: FilaVistaPrevia[],
    filasExtraidas: FilaExtraida<TDatos>[],
    resoluciones: Record<string, string | null>,
    matriculadosActivosIds: Set<string>,
  ): {
    filasAprobadas: FilaAprobada<TDatos>[];
    errores: ErrorFila[];
    guardados: Set<string>;
  } {
    const mapaFilasOriginales = new Map(filasExtraidas.map((f) => [f.fila, f]));
    const errores: ErrorFila[] = [];
    const guardados = new Set<string>();
    const filasAprobadas: FilaAprobada<TDatos>[] = [];

    for (const fila of filasVistaPrevia) {
      const registrarError = (campo: string, mensaje: string) =>
        errores.push({ fila: fila.fila, campo, mensaje });

      if (fila.estado === 'error') {
        registrarError(this.campoErrorFila, fila.mensaje ?? 'Fila inválida');
        continue;
      }
      if (fila.estado === 'sinResultado') continue;

      const claveFila = String(fila.fila);
      const resuelta = claveFila in resoluciones;
      const alumnoId = resuelta ? resoluciones[claveFila] : fila.alumnoId;

      if (alumnoId === null) {
        if (!resuelta) {
          registrarError(
            'nombre',
            fila.estado === 'ambiguo'
              ? 'Más de un alumno coincide: elegir en la vista previa'
              : 'No se encontró al alumno en el curso: elegir en la vista previa',
          );
        }
        continue;
      }

      if (resuelta && !matriculadosActivosIds.has(alumnoId)) {
        registrarError(
          'nombre',
          'El alumno elegido no está matriculado en el curso',
        );
        continue;
      }
      if (guardados.has(alumnoId)) {
        registrarError(
          'nombre',
          'El alumno ya aparece en otra fila del archivo',
        );
        continue;
      }

      const filaOriginal = mapaFilasOriginales.get(fila.fila);
      if (filaOriginal) {
        filasAprobadas.push({ filaOriginal, alumnoId });
        guardados.add(alumnoId);
      }
    }

    return { filasAprobadas, errores, guardados };
  }

  /** Recuerda lo que el usuario eligió; las filas descartadas (`null`) no crean alias. */
  private extraerAliasesNuevos(
    filasVistaPrevia: FilaVistaPrevia[],
    resoluciones: Record<string, string | null>,
    guardados: Set<string>,
    cursoId: Types.ObjectId,
    usuarioId: Types.ObjectId,
  ): DatosAliasNombre[] {
    const aliases: DatosAliasNombre[] = [];
    for (const fila of filasVistaPrevia) {
      const elegido = resoluciones[String(fila.fila)];
      if (!elegido || elegido === fila.alumnoId || !guardados.has(elegido)) {
        continue;
      }
      aliases.push({
        fuente: this.fuente,
        cursoId,
        clave: claveNombre(fila.nombre),
        alumnoId: new Types.ObjectId(elegido),
        creadoPor: usuarioId,
      });
    }
    return aliases;
  }

  /**
   * Identifica al alumno de una fila (sección 6.2): primero por lo que alguien
   * resolvió en una carga anterior (alias), luego por nombre exacto y, si no
   * hay coincidencia, sugiere los más parecidos del curso.
   */
  private identificar(
    fila: FilaExtraida<TDatos>,
    alumnosCurso: readonly AlumnoDocument[],
    mapaPorNombre: Map<string, AlumnoDocument[]>,
    porId: Map<string, AlumnoDocument>,
    alias: MapaAliasNombres,
  ): FilaVistaPrevia {
    const base = {
      fila: fila.fila,
      numeroLista: fila.numeroLista,
      nombre: fila.nombre,
      ...this.armarDatosVistaPrevia(fila.datos),
      alumnoId: null,
      candidatos: [],
    };

    if (fila.error) return { ...base, estado: 'error', mensaje: fila.error };
    if (fila.sinResultado) return { ...base, estado: 'sinResultado' };

    const clave = claveNombre(fila.nombre);
    // El alias solo vale mientras el alumno siga matriculado en el curso ese año.
    const recordado = porId.get(alias.get(clave) ?? '');
    if (recordado) {
      const candidato = comoCandidato(recordado);
      return {
        ...base,
        estado: 'encontrado',
        alumnoId: candidato.id,
        candidatos: [candidato],
        porAlias: true,
      };
    }

    const candidatos = (mapaPorNombre.get(clave) ?? []).map(comoCandidato);

    if (candidatos.length === 1) {
      return {
        ...base,
        estado: 'encontrado',
        alumnoId: candidatos[0].id,
        candidatos,
      };
    }

    if (candidatos.length > 1) {
      return {
        ...base,
        estado: 'ambiguo',
        candidatos,
      };
    }

    const sugerencias = sugerirCandidatosSimilares(
      fila.nombre,
      alumnosCurso,
      (alumno) => alumno.nombreNormalizado,
    ).map(comoCandidato);

    return {
      ...base,
      estado: 'noEncontrado',
      candidatos: sugerencias,
    };
  }
}

function comoCandidato(alumno: AlumnoDocument) {
  return {
    id: String(alumno._id),
    nombreCompleto: [
      alumno.nombres,
      alumno.apellidoPaterno,
      alumno.apellidoMaterno,
    ]
      .filter(Boolean)
      .join(' '),
  };
}
