import type { ObservacionDocument } from './observacion.schema';

/** Respuesta limpia de observación sin campos internos ni referencias crudas. */
export function resumenObservacion(observacion: ObservacionDocument) {
  return {
    id: String(observacion._id),
    alumnoId: String(observacion.alumnoId),
    cursoId: String(observacion.cursoId),
    anio: observacion.anio,
    tipo: observacion.tipo,
    detalle: observacion.detalle,
    autorId: String(observacion.autorId),
  };
}
