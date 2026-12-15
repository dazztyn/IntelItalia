import type { ResultadoParaAlerta } from '../evaluaciones/interfaces/resultado-para-alerta.interface';
import type { Semaforo } from './schemas/estado-alumno.schema';

// Lo comparten `/cursos/:id/resumen` y `/dashboard`, para que cuenten igual.

export function contarSemaforos(semaforos: Array<Semaforo | null>) {
  const conteo = { verde: 0, amarillo: 0, naranjo: 0, rojo: 0, sinDatos: 0 };
  for (const semaforo of semaforos) conteo[semaforo ?? 'sinDatos']++;
  return conteo;
}

/** Promedio de los alumnos con datos, con un decimal; `null` si no hay ninguno. */
export function promedioAsistencia(
  porcentajes: Array<number | null>,
): number | null {
  const conDatos = porcentajes.filter((porcentaje) => porcentaje !== null);
  if (conDatos.length === 0) return null;
  const suma = conDatos.reduce((total, porcentaje) => total + porcentaje, 0);
  return Math.round((suma / conDatos.length) * 10) / 10;
}

type NivelDia = Pick<
  ResultadoParaAlerta,
  'momento' | 'nivelLogro' | 'nivelNormalizado'
>;

/**
 * Último DIA con nivel de cada área (sección 9.2), según el orden de sus momentos.
 * Recibe solo resultados ya clasificados: el diagnóstico, sin nivel, no llega.
 */
export function ultimoDiaPorArea(resultados: ResultadoParaAlerta[]): {
  lenguaje: NivelDia | null;
  matematica: NivelDia | null;
} {
  const ultimo = (area: ResultadoParaAlerta['area']) => {
    const [r] = resultados
      .filter((x) => x.codigo === 'DIA' && x.area === area)
      .sort(
        (a, b) => b.momentos.indexOf(b.momento) - a.momentos.indexOf(a.momento),
      );
    return r
      ? {
          momento: r.momento,
          nivelLogro: r.nivelLogro,
          nivelNormalizado: r.nivelNormalizado,
        }
      : null;
  };
  return { lenguaje: ultimo('lenguaje'), matematica: ultimo('matematica') };
}
