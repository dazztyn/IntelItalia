import { pedir } from './cliente'
import type { FichaAlumno, Observacion, TipoObservacion } from './types'

export function obtenerFicha(alumnoId: string): Promise<FichaAlumno> {
  return pedir<FichaAlumno>(`/alumnos/${encodeURIComponent(alumnoId)}`)
}

export function crearObservacion(alumnoId: string, datos: { tipo: TipoObservacion; detalle: string }) {
  return pedir<Observacion>(`/alumnos/${encodeURIComponent(alumnoId)}/observaciones`, {
    method: 'POST',
    body: JSON.stringify(datos),
  })
}