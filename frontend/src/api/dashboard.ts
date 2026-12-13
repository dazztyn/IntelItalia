import { pedir } from './cliente'
import type { ConteoSemaforo } from './types'

export interface ResumenGrupo {
  totalAlumnos: number
  asistenciaPromedio: number | null
  conteo?: ConteoSemaforo
}

export interface CursoDashboard extends ResumenGrupo {
  id: string
  nombre: string
}

export interface Dashboard extends ResumenGrupo {
  anio: number
  porCurso: CursoDashboard[]
}

export function obtenerDashboard(anio?: number): Promise<Dashboard> {
  return pedir<Dashboard>(anio ? `/dashboard?anio=${anio}` : '/dashboard')
}