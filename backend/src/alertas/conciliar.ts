import type { AlertaDetectada } from './interfaces/evaluador-alerta.interface';
import { SEVERIDADES, Severidad } from './schemas/alerta.schema';
import { SEMAFOROS, Semaforo } from './schemas/estado-alumno.schema';

function claveAlerta(tipo: string, area: AlertaDetectada['area']): string {
  return `${tipo}|${area ?? ''}`;
}

/**
 * Compara las alertas abiertas de un alumno con las detectadas, por tipo y área.
 * Las abiertas que ya no se detectan (o que estén repetidas) se cierran.
 */
export function conciliar<T extends Pick<AlertaDetectada, 'tipo' | 'area'>>(
  abiertas: T[],
  detectadas: AlertaDetectada[],
) {
  const pendientesPorClave = new Map<string, T[]>();
  for (const alerta of abiertas) {
    const clave = claveAlerta(alerta.tipo, alerta.area);
    const cola = pendientesPorClave.get(clave);
    if (cola) cola.push(alerta);
    else pendientesPorClave.set(clave, [alerta]);
  }

  const crear: AlertaDetectada[] = [];
  const actualizar: { alerta: T; deteccion: AlertaDetectada }[] = [];

  for (const deteccion of detectadas) {
    const cola = pendientesPorClave.get(
      claveAlerta(deteccion.tipo, deteccion.area),
    );
    const coincidencia = cola?.shift();
    if (!coincidencia) crear.push(deteccion);
    else actualizar.push({ alerta: coincidencia, deteccion });
  }

  const cerrar: T[] = [];
  for (const cola of pendientesPorClave.values()) {
    cerrar.push(...cola);
  }

  return { crear, actualizar, cerrar };
}

/** La severidad máxima manda (sección 5.3). Sin datos es `null`, nunca verde. */
export function semaforoPorSeveridad(
  severidades: Severidad[],
  hayDatos: boolean,
): Semaforo | null {
  if (!hayDatos) return null;
  return SEMAFOROS[
    Math.max(0, ...severidades.map((s) => SEVERIDADES.indexOf(s)))
  ];
}
