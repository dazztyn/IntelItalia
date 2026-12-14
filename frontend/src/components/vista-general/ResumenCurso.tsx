import { Link } from 'react-router'
import type { ConteoSemaforo, FilaResumenCurso } from '../../api/types'
import { useSesion } from '../../hooks/useSession'
import { formatoNota, formatoPorcentaje } from '../../utils/format'
import { aparienciaSemaforo, nombreSemestre, SEMAFOROS } from '../../utils/semaforo'

// De mayor a menor riesgo: lo urgente se lee primero.
const ORDEN = ['rojo', 'naranjo', 'amarillo', 'verde', 'sinDatos'] as const

/** Promedio simple de los valores que existen; null si no hay ninguno. */
function promedio(valores: Array<number | null | undefined>): number | null {
  const conDatos = valores.filter((valor): valor is number => typeof valor === 'number')
  return conDatos.length ? conDatos.reduce((suma, valor) => suma + valor, 0) / conDatos.length : null
}

function Indicador({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: React.ReactNode }) {
  return (
    <div className="min-w-0 bg-white px-4 py-3 dark:bg-noche">
      <p className="text-xs font-medium text-secundario">{titulo}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums">{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-secundario">{detalle}</p>}
    </div>
  )
}

interface Props {
  filas: FilaResumenCurso[]
  /** Solo viene con alertas.ver. */
  conteo?: ConteoSemaforo
}

export function ResumenCurso({ filas, conteo }: Props) {
  const { tienePermiso } = useSesion()
  if (filas.length === 0) return null

  const periodo = filas.find((fila) => fila.periodoAsistencia)?.periodoAsistencia ?? null
  const asistencia = promedio(filas.map((fila) => fila.porcentajeAsistencia))
  const lenguaje = promedio(filas.map((fila) => fila.promedios?.lenguaje.promedio))
  const matematica = promedio(filas.map((fila) => fila.promedios?.matematica.promedio))

  const total = conteo ? ORDEN.reduce((suma, color) => suma + conteo[color], 0) : 0
  const conAlertas = conteo ? conteo.rojo + conteo.naranjo + conteo.amarillo : 0
  const apariencia = (color: (typeof ORDEN)[number]) =>
    aparienciaSemaforo(color === 'sinDatos' ? null : color)

  return (
    <section
      aria-label="Resumen del curso"
      className="mb-4 grid grid-cols-2 gap-px overflow-clip rounded-xl border border-tinta/10 bg-tinta/10 shadow-sm lg:grid-cols-[2fr_repeat(4,minmax(0,1fr))] dark:border-white/10 dark:bg-white/10"
    >
      {conteo && (
        <div className="col-span-2 min-w-0 bg-white px-4 py-3 lg:col-span-1 dark:bg-noche">
          <p className="text-xs font-medium text-secundario">Estado del curso</p>
          <p className="mt-0.5 text-base font-semibold">
            {conAlertas === 0 ? 'Ningún alumno con alertas' : `${conAlertas} de ${total} con alertas`}
          </p>
          <div aria-hidden="true" className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
            {ORDEN.filter((color) => conteo[color] > 0).map((color) => (
              <div
                key={color}
                className={apariencia(color).barra}
                style={{ width: `${(conteo[color] / total) * 100}%` }}
              />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {ORDEN.filter((color) => conteo[color] > 0).map((color) => (
              <li key={color} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${apariencia(color).barra}`} />
                {apariencia(color).etiqueta}: <span className="font-semibold tabular-nums">{conteo[color]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

            {conteo && (
        <div
          className={`min-w-0 px-4 py-3 ${
            conteo.rojo > 0 ? SEMAFOROS.rojo.celda : 'bg-white dark:bg-noche'
          }`}
        >
          <p className="text-xs font-medium">Alumnos críticos</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums">{conteo.rojo}</p>
          <p className="mt-0.5 text-xs">
            {conteo.rojo === 0
              ? 'Ninguno en rojo'
              : conteo.rojo === 1
                ? 'Necesita atención prioritaria'
                : 'Necesitan atención prioritaria'}
          </p>
        </div>
      )}

      <Indicador
        titulo="Asistencia promedio"
        valor={asistencia === null ? '—' : formatoPorcentaje(asistencia)}
        detalle={
          periodo ? (
            nombreSemestre(periodo)
          ) : tienePermiso('cargas.evaluaciones') ? (
            <Link to="/cargas" className="font-medium text-verde-texto hover:underline dark:text-emerald-400">
              Cargar asistencia
            </Link>
          ) : (
            'Sin asistencia cargada'
          )
        }
      />
      <Indicador
        titulo="Promedio Lenguaje"
        valor={lenguaje === null ? '—' : formatoNota(lenguaje)}
        detalle={lenguaje === null ? 'Por definir' : undefined}
      />
      <Indicador
        titulo="Promedio Matemática"
        valor={matematica === null ? '—' : formatoNota(matematica)}
        detalle={matematica === null ? 'Por definir' : undefined}
      />
    </section>
  )
}