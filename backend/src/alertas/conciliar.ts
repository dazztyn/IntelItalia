import type { AlertaDetectada } from './interfaces/evaluador-alerta.interface';
import { SEVERIDADES, Severidad } from './schemas/alerta.schema';
import { SEMAFOROS, Semaforo } from './schemas/estado-alumno.schema';

/**
 * Compara las alertas abiertas de un alumno con las detectadas, por tipo y área.
 * Las abiertas que ya no se detectan (o que estén repetidas) se cierran.
 */
export function conciliar<T extends Pick<AlertaDetectada, 'tipo' | 'area'>>(
  abiertas: T[],
  detectadas: AlertaDetectada[],
) {
  const pendientes = [...abiertas];
  const crear: AlertaDetectada[] = [];
  const actualizar: { alerta: T; deteccion: AlertaDetectada }[] = [];

  for (const deteccion of detectadas) {
    const i = pendientes.findIndex(
      (a) => a.tipo === deteccion.tipo && a.area === deteccion.area,
    );
    if (i === -1) crear.push(deteccion);
    else actualizar.push({ alerta: pendientes.splice(i, 1)[0], deteccion });
  }

  return { crear, actualizar, cerrar: pendientes };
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
