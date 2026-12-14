import { pedir } from './cliente'

export type FuenteCarga = 'dia' | 'miAulaAsistencia' | 'letrapps' | 'nominaSige'

export type EstadoFila = 'encontrado' | 'nuevo' | 'ambiguo' | 'noEncontrado' | 'sinResultado' | 'error'

export interface FilaVistaPrevia {
  fila: number
  numeroLista: number | null
  nombre: string
  estado: EstadoFila
  alumnoId: string | null
  candidatos: Array<{ id: string; nombreCompleto: string }>
  porAlias?: boolean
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

export interface DatosCarga {
  archivo: File
  fuente: FuenteCarga
  momento: string | null
  anio: number
}

function formulario({ archivo, fuente, momento, anio }: DatosCarga): FormData {
  const datos = new FormData()
  datos.append('archivo', archivo)
  datos.append('fuente', fuente)
  if (momento) datos.append('momento', momento)
  datos.append('anio', String(anio))
  return datos
}

export function previsualizarCarga(carga: DatosCarga) {
  return pedir<VistaPrevia>('/cargas/vista-previa', { method: 'POST', body: formulario(carga) })
}

export function confirmarCarga(carga: DatosCarga, resoluciones: Record<string, string | null> = {}) {
  const datos = formulario(carga)
  datos.append('resoluciones', JSON.stringify(resoluciones))
  return pedir<ResultadoCarga>('/cargas', { method: 'POST', body: datos })
}