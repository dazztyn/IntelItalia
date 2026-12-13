import { pedir } from './cliente'

export type FuenteCarga = 'dia' | 'miAulaAsistencia'

export type EstadoFila = 'encontrado' | 'ambiguo' | 'noEncontrado' | 'sinResultado' | 'error'

export interface FilaVistaPrevia {
  fila: number
  numeroLista: number | null
  nombre: string
  estado: EstadoFila
  alumnoId: string | null
  candidatos: Array<{ id: string; nombreCompleto: string }>
  /** true si se identificó por lo que alguien resolvió en una carga anterior. */
  porAlias?: boolean
  /** Lo que se va a guardar; su forma depende de la fuente. */
  resultados: Record<string, unknown> | null
  /** @deprecated Solo DIA: usar `resultados.porcentajesPorEje`. */
  porcentajesPorEje?: Record<string, number> | null
  /** @deprecated Solo DIA: usar `resultados.porcentajeLogro`. */
  porcentajeLogro?: number | null
  mensaje?: string
}

export interface VistaPrevia {
  curso: { id: string; nombre: string }
  anio: number
  /** null en las fuentes sin área (asistencia). */
  area: 'lenguaje' | 'matematica' | null
  /** El que eligió el usuario (DIA) o el mes que trae el archivo (asistencia: "2026-09"). */
  momento: string
  ejes: string[]
  filas: FilaVistaPrevia[]
}

export interface ResultadoCarga {
  id: string
  fuente: FuenteCarga
  nombreArchivo: string
  cursoId: string
  anio: number
  momento: string
  area: string | null
  estado: 'completada' | 'completadaConErrores' | 'fallida'
  filasTotales: number
  filasOk: number
  iniciadaEn: string
  finalizadaEn: string
  errores: Array<{ fila: number; campo: string; mensaje: string }>
}

export type ResumenCarga = Omit<ResultadoCarga, 'errores'>

// shortcut: el backend devuelve solo las últimas 50 cargas del usuario; filtrar por año en la API cuando haya más.
export function listarCargas(): Promise<ResumenCarga[]> {
  return pedir<ResumenCarga[]>('/cargas')
}

/** `momento` null: la fuente lo trae en el archivo (asistencia) y no se envía. */
function formulario(archivo: File, fuente: FuenteCarga, momento: string | null): FormData {
  const datos = new FormData()
  datos.append('archivo', archivo)
  datos.append('fuente', fuente)
  if (momento) datos.append('momento', momento)
  return datos
}

export function previsualizarCarga(archivo: File, fuente: FuenteCarga, momento: string | null) {
  return pedir<VistaPrevia>('/cargas/vista-previa', {
    method: 'POST',
    body: formulario(archivo, fuente, momento),
  })
}

/** `resoluciones`: `{ "<fila>": alumnoId | null }` para las filas dudosas; `null` la descarta. */
export function confirmarCarga(
  archivo: File,
  fuente: FuenteCarga,
  momento: string | null,
  resoluciones: Record<string, string | null> = {},
) {
  const datos = formulario(archivo, fuente, momento)
  datos.append('resoluciones', JSON.stringify(resoluciones))
  return pedir<ResultadoCarga>('/cargas', { method: 'POST', body: datos })
}