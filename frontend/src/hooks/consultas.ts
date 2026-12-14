import { useQuery } from '@tanstack/react-query'
import { obtenerFicha } from '../api/alumnos'
import { listarCargas } from '../api/cargas'
import { listarAlumnosDeCurso, listarCursos, obtenerResumenCurso } from '../api/cursos'
import { obtenerDashboard } from '../api/dashboard'
import { listarRoles, listarUsuarios } from '../api/usuarios'

export function useCursos(anio?: number) {
  return useQuery({
    queryKey: ['cursos', 'anio', anio ?? 'actual'],
    queryFn: () => listarCursos(anio),
  })
}
export function useUsuarios() {
  return useQuery({ queryKey: ['usuarios'], queryFn: listarUsuarios })
}

export function useRoles() {
  // Los roles casi no cambian: se piden una vez por sesión.
  return useQuery({ queryKey: ['usuarios', 'roles'], queryFn: listarRoles, staleTime: Infinity })
}
export function useDashboard(anio?: number) {
  return useQuery({
    queryKey: ['dashboard', anio ?? 'actual'],
    queryFn: () => obtenerDashboard(anio),
  })
}
export function useCargas() {
  return useQuery({ queryKey: ['cargas'], queryFn: listarCargas })
}

export function useAlumnosDeCurso(cursoId: string | null) {
  return useQuery({
    queryKey: ['cursos', cursoId, 'alumnos'],
    queryFn: () => listarAlumnosDeCurso(cursoId as string),
    // Sin curso elegido todavía, no se pide nada.
    enabled: cursoId !== null,
  })
}

export function useFicha(alumnoId: string) {
  return useQuery({
    queryKey: ['alumnos', alumnoId],
    queryFn: () => obtenerFicha(alumnoId),
    staleTime: Infinity,
  })
}
export function useResumenCurso(cursoId: string | null) {
  return useQuery({
    queryKey: ['cursos', cursoId, 'resumen'],
    queryFn: () => obtenerResumenCurso(cursoId as string),
    enabled: cursoId !== null,
  })
}