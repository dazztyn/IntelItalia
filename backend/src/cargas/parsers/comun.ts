import { normalizarTexto } from '../../comun/texto';
import { NIVELES, type Nivel } from '../../cursos/niveles';

// Piezas que comparten los lectores de archivos (DIA, asistencia de Mi Aula…).

/** El archivo no tiene el formato esperado: la carga responde 400 con el mensaje. */
export class FormatoInvalidoError extends Error {}

/** "3 A", "3°B", "3 Básico A" → nivel 3, letra A. */
export function leerCurso(valor: string): {
  nivel: Nivel;
  letra: string | null;
} {
  const coincidencia = /^(\d)\D*?([A-Z])?$/.exec(
    normalizarTexto(valor).replace(/ BASICO/, ''),
  );
  const nivel = coincidencia?.[1] as Nivel | undefined;
  if (!nivel || !NIVELES.includes(nivel)) {
    throw new FormatoInvalidoError(`Curso no reconocido: "${valor}"`);
  }
  return { nivel, letra: coincidencia?.[2] ?? null };
}
