import { asistenciaPorSemestre, categorizar } from '../asistencia-semestral';
import type { ParametrosAsistencia } from '../interfaces/asistencia-semestral.interface';
import type {
  ContextoAlumno,
  EvaluadorAlerta,
  ResultadoEvaluador,
} from '../interfaces/evaluador-alerta.interface';
import type { ReglaAlerta } from '../schemas/regla-alerta.schema';

/** Asistencia del semestre en curso (sección 5.2 a). */
export class EvaluadorAsistencia implements EvaluadorAlerta {
  readonly codigoRegla = 'asistencia';

  evaluar(
    { asistenciaMensual }: ContextoAlumno,
    regla: ReglaAlerta,
  ): ResultadoEvaluador | null {
    const parametros = regla.parametros as ParametrosAsistencia;
    const actual = asistenciaPorSemestre(asistenciaMensual, parametros).at(-1);
    if (!actual) return null;

    const { severidad, ...semestre } = actual;
    const estado = {
      categoriaAsistencia: semestre.categoria,
      porcentajeAsistencia: semestre.porcentaje,
      periodoAsistencia: semestre.periodo,
    };
    if (severidad === 'ninguna') return { alertas: [], estado };

    const { desde, hasta } = categorizar(
      semestre.porcentaje,
      parametros.rangos,
    );
    return {
      alertas: [
        {
          tipo: 'asistencia',
          area: null,
          severidad,
          detalle: { ...semestre, desde, hasta },
        },
      ],
      estado,
    };
  }
}
