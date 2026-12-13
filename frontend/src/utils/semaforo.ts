import type { CategoriaAsistencia, Semaforo } from '../api/types'

export interface AparienciaEstado {
  etiqueta: string
  insignia: string
  barra: string
}

// Siempre color + texto: el color solo no basta (accesibilidad, sección 9 de la arquitectura).
export const SEMAFOROS: Record<Semaforo, AparienciaEstado> = {
  verde: { etiqueta: 'Sin alertas', insignia: 'bg-emerald-700 text-white', barra: 'bg-emerald-600' },
  amarillo: { etiqueta: 'Atención', insignia: 'bg-yellow-300 text-yellow-950', barra: 'bg-yellow-400' },
  naranjo: { etiqueta: 'Alerta alta', insignia: 'bg-orange-400 text-orange-950', barra: 'bg-orange-500' },
  rojo: { etiqueta: 'Crítico', insignia: 'bg-red-700 text-white', barra: 'bg-red-600' },
}

/** Semáforo null: no hay datos para calcularlo. Nunca se muestra como verde. */
export const SIN_DATOS: AparienciaEstado = {
  etiqueta: 'Sin datos',
  insignia: 'bg-slate-200 text-slate-800',
  barra: 'bg-slate-300',
}

export const ORDEN_SEMAFORO: Semaforo[] = ['verde', 'amarillo', 'naranjo', 'rojo']

export function aparienciaSemaforo(semaforo: Semaforo | null): AparienciaEstado {
  return semaforo ? SEMAFOROS[semaforo] : SIN_DATOS
}

export function riesgo(semaforo: Semaforo | null | undefined): number {
  return semaforo ? ORDEN_SEMAFORO.indexOf(semaforo) + 1 : 0
}

export const CATEGORIAS_ASISTENCIA: Record<CategoriaAsistencia, { etiqueta: string; semaforo: Semaforo }> = {
  esperado: { etiqueta: 'Asistencia esperada', semaforo: 'verde' },
  reiterada: { etiqueta: 'Inasistencia reiterada', semaforo: 'amarillo' },
  grave: { etiqueta: 'Inasistencia grave', semaforo: 'naranjo' },
  critica: { etiqueta: 'Inasistencia crítica', semaforo: 'rojo' },
}


export function nombreSemestre(periodo: string): string {
  const [anio, semestre] = periodo.split('-')
  return `${semestre === 'S1' ? 'primer' : 'segundo'} semestre de ${anio}`
}