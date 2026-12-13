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
