import { pedir } from './cliente'
import type { AlumnoListado, Curso } from './types'

export type NivelCurso = 'PK' | 'K' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8'

export function listarCursos(anio?: number): Promise<Curso[]> {
  return pedir<Curso[]>(anio ? `/cursos?anio=${anio}` : '/cursos')
}

export function listarAlumnosDeCurso(cursoId: string): Promise<AlumnoListado[]> {
  return pedir<AlumnoListado[]>(`/cursos/${encodeURIComponent(cursoId)}/alumnos`)
}

/** Requiere cursos.gestionar. 409 si el curso ya existe. */
export function crearCurso(anio: number, nivel: NivelCurso): Promise<Curso> {
  return pedir<Curso>('/cursos', { method: 'POST', body: JSON.stringify({ anio, nivel }) })
}

export interface DatosIngresoAlumno {
  rut?: string
  ipe?: string
  nombres: string
  apellidoPaterno: string
  apellidoMaterno?: string | null
}

export type AlumnoIngresado = AlumnoListado & { existente: boolean }

/** Requiere alumnos.gestionar. 409 si ya tiene matrícula activa ese año. */
export function ingresarAlumno(cursoId: string, datos: DatosIngresoAlumno): Promise<AlumnoIngresado> {
  return pedir<AlumnoIngresado>(`/cursos/${encodeURIComponent(cursoId)}/alumnos`, {
    method: 'POST',
    body: JSON.stringify(datos),
  })
}