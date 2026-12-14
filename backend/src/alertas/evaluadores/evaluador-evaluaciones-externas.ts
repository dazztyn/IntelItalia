import { Injectable } from '@nestjs/common';
import type { ResultadoParaAlerta } from '../../evaluaciones/interfaces/resultado-para-alerta.interface';
import type { ParametrosEvaluacionesExternas } from '../interfaces/evaluaciones-externas.interface';
import type {
  AlertaDetectada,
  ContextoAlumno,
  EvaluadorAlerta,
  ResultadoEvaluador,
} from '../interfaces/evaluador-alerta.interface';
import type { ReglaAlerta } from '../schemas/regla-alerta.schema';

/**
 * Evaluaciones externas con nivel normalizado (sección 5.2 c): una alerta por
 * instrumento y área, según la última medición del año y la anterior.
 */
@Injectable()
export class EvaluadorEvaluacionesExternas implements EvaluadorAlerta {
  readonly codigoRegla = 'evaluacionesExternas';

  evaluar(
    { evaluaciones }: ContextoAlumno,
    regla: ReglaAlerta,
  ): ResultadoEvaluador | null {
    if (evaluaciones.length === 0) return null;
    const parametros = regla.parametros as ParametrosEvaluacionesExternas;

    const grupos = new Map<string, ResultadoParaAlerta[]>();
    for (const resultado of evaluaciones) {
      const clave = `${resultado.codigo}|${resultado.area}`;
      grupos.set(clave, [...(grupos.get(clave) ?? []), resultado]);
    }

    const alertas: AlertaDetectada[] = [];
    for (const grupo of grupos.values()) {
      const [ultima, anterior] = grupo.sort(
        (a, b) => b.momentos.indexOf(b.momento) - a.momentos.indexOf(a.momento),
      );
      const severidad = severidadDe(ultima, anterior, parametros);
      if (!severidad) continue;
      alertas.push({
        tipo: ultima.codigo.toLowerCase(),
        area: ultima.area,
        severidad,
        detalle: {
          instrumento: ultima.codigo,
          momento: ultima.momento,
          nivelNormalizado: ultima.nivelNormalizado,
          momentoAnterior: anterior?.momento ?? null,
          nivelAnterior: anterior?.nivelNormalizado ?? null,
        },
      });
    }
    return { alertas };
  }
}

function severidadDe(
  ultima: ResultadoParaAlerta,
  anterior: ResultadoParaAlerta | undefined,
  parametros: ParametrosEvaluacionesExternas,
) {
  if (ultima.nivelNormalizado === 'bajo') return parametros.severidadBajo;
  if (ultima.nivelNormalizado !== 'medio') return null;
  const seRepite =
    anterior !== undefined && anterior.nivelNormalizado !== 'adecuado';
  return !parametros.medioSoloSiSeRepite || seRepite
    ? parametros.severidadMedio
    : null;
}
