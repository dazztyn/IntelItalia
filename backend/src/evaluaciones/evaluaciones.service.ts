import { Injectable, OnModuleInit } from '@nestjs/common';
import { Types } from 'mongoose';
import { DatosResultado } from './interfaces/datos-resultado.interface';
import { normalizarResultado } from './normalizacion';
import { EvaluacionesRepository } from './repositorios/evaluaciones.repository';
import { TipoEvaluacionDocument } from './schemas/tipo-evaluacion.schema';
import { TIPOS_EVALUACION_INICIALES } from './tipos-iniciales';

@Injectable()
export class EvaluacionesService implements OnModuleInit {
  constructor(private readonly evaluacionesRepo: EvaluacionesRepository) {}

  async onModuleInit(): Promise<void> {
    await this.asegurarTiposIniciales();
  }

  asegurarTiposIniciales(): Promise<number> {
    return this.evaluacionesRepo.asegurarTiposIniciales(
      TIPOS_EVALUACION_INICIALES,
    );
  }

  buscarTipoPorCodigo(codigo: string): Promise<TipoEvaluacionDocument | null> {
    return this.evaluacionesRepo.buscarTipoPorCodigo(codigo);
  }

  guardarResultado(datos: DatosResultado): Promise<void> {
    return this.evaluacionesRepo.guardarResultado(datos);
  }

  guardarResultadosLote(datos: DatosResultado[]): Promise<void> {
    return this.evaluacionesRepo.guardarResultadosLote(datos);
  }

  listarPorAlumno(alumnoId: Types.ObjectId) {
    return this.evaluacionesRepo.listarPorAlumno(alumnoId);
  }

  /** Resultados clasificados del año, para el motor de alertas (una consulta). */
  listarParaAlertas(alumnoIds: Types.ObjectId[], anio: number) {
    return this.evaluacionesRepo.listarParaAlertas(alumnoIds, anio);
  }

  /**
   * Copia `reglaNormalizacion` de los tipos iniciales a la base y vuelve a
   * clasificar los resultados del año. Pisa la regla guardada: hoy no hay API
   * para editarla, así que solo viene del código.
   */
  async renormalizarAnio(
    anio: number,
    nivelPorCurso: Map<string, string>,
  ): Promise<{ tiposActualizados: number; resultadosCambiados: number }> {
    const tiposActualizados =
      await this.evaluacionesRepo.sincronizarReglasNormalizacion(
        TIPOS_EVALUACION_INICIALES,
      );
    const [tipos, resultados] = await Promise.all([
      this.evaluacionesRepo.listarTipos(),
      this.evaluacionesRepo.listarResultadosPorAnio(anio),
    ]);
    const tipoPorId = new Map(tipos.map((t) => [String(t._id), t]));

    const cambios = resultados.flatMap((r) => {
      const tipo = tipoPorId.get(String(r.tipoEvaluacionId));
      const nivel = nivelPorCurso.get(String(r.cursoId));
      const nuevo =
        tipo && nivel ? normalizarResultado(tipo, nivel, r.resultados) : null;
      return nuevo === r.nivelNormalizado
        ? []
        : [{ id: r.id, nivelNormalizado: nuevo }];
    });
    await this.evaluacionesRepo.actualizarNivelesLote(cambios);
    return { tiposActualizados, resultadosCambiados: cambios.length };
  }
}
