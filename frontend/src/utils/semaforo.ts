import type { CategoriaAsistencia, Semaforo, Severidad } from '../api/types'

export interface AparienciaEstado {
  etiqueta: string
  insignia: string
  barra: string
  celda: string
}

export const SEMAFOROS: Record<Semaforo, AparienciaEstado> = {
  verde: {
    etiqueta: 'Sin alertas',
    insignia: 'bg-emerald-700 text-white',
    barra: 'bg-emerald-600',
    celda: 'bg-emerald-50 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-100',
  },
  amarillo: {
    etiqueta: 'Atención',
    insignia: 'bg-yellow-300 text-yellow-950',
    barra: 'bg-yellow-400',
    celda: 'bg-yellow-100 text-yellow-950 dark:bg-yellow-400/20 dark:text-yellow-100',
  },
  naranjo: {
    etiqueta: 'Alerta alta',
    insignia: 'bg-orange-400 text-orange-950',
    barra: 'bg-orange-500',
    celda: 'bg-orange-100 text-orange-950 dark:bg-orange-500/20 dark:text-orange-100',
  },
  rojo: {
    etiqueta: 'Crítico',
    insignia: 'bg-red-700 text-white',
    barra: 'bg-red-600',
    celda: 'bg-red-100 text-red-950 dark:bg-red-500/25 dark:text-red-100',
  },
}

export const SIN_DATOS: AparienciaEstado = {
  etiqueta: 'Sin datos',
  insignia: 'bg-slate-200 text-slate-800',
  barra: 'bg-slate-300',
  celda: 'text-secundario',
}

export const ORDEN_SEMAFORO: Semaforo[] = ['verde', 'amarillo', 'naranjo', 'rojo']

export function aparienciaSemaforo(semaforo: Semaforo | null): AparienciaEstado {
  return semaforo ? SEMAFOROS[semaforo] : SIN_DATOS
}

export function riesgo(semaforo: Semaforo | null | undefined): number {
  return semaforo ? ORDEN_SEMAFORO.indexOf(semaforo) + 1 : 0
}

export const CATEGORIAS_ASISTENCIA: Record<
  CategoriaAsistencia,
  { etiqueta: string; corta: string; semaforo: Semaforo }
> = {
  esperado: { etiqueta: 'Asistencia esperada', corta: 'Esperada', semaforo: 'verde' },
  reiterada: { etiqueta: 'Inasistencia reiterada', corta: 'Reiterada', semaforo: 'amarillo' },
  grave: { etiqueta: 'Inasistencia grave', corta: 'Grave', semaforo: 'naranjo' },
  critica: { etiqueta: 'Inasistencia crítica', corta: 'Crítica', semaforo: 'rojo' },
}


export function nombreSemestre(periodo: string): string {
  const [anio, semestre] = periodo.split('-')
  return `${semestre === 'S1' ? 'primer' : 'segundo'} semestre de ${anio}`
}
/** Mismo orden que el backend: informativa → verde … crítica → rojo. */
export const SEMAFORO_DE_SEVERIDAD: Record<Severidad, Semaforo> = {
  informativa: 'verde',
  media: 'amarillo',
  alta: 'naranjo',
  critica: 'rojo',
}

/** Primera letra en mayúscula: "segundo semestre…" → "Segundo semestre…". */
export function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}