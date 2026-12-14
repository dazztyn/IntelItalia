import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { CursoDashboard } from '../../api/dashboard'
import type { ConteoSemaforo } from '../../api/types'
import { useDashboard } from '../../hooks/consultas'
import { useSesion } from '../../hooks/useSession'
import { formatoPorcentaje } from '../../utils/format'
import { aparienciaSemaforo, SEMAFOROS } from '../../utils/semaforo'

type Orden = 'curso' | 'riesgo'

// De mayor a menor riesgo: lo urgente se lee primero.
const ORDEN = ['rojo', 'naranjo', 'amarillo', 'verde', 'sinDatos'] as const

const apariencia = (color: (typeof ORDEN)[number]) => aparienciaSemaforo(color === 'sinDatos' ? null : color)
const total = (conteo: ConteoSemaforo) => ORDEN.reduce((suma, color) => suma + conteo[color], 0)
const conAlertas = (conteo: ConteoSemaforo) => conteo.rojo + conteo.naranjo + conteo.amarillo

function Aviso({ children }: { children: ReactNode }) {
  return <p className="px-4 py-10 text-center text-sm text-secundario">{children}</p>
}

/** Barra del semáforo: un tramo por color, proporcional a la cantidad de alumnos. */
function BarraSemaforo({ conteo }: { conteo: ConteoSemaforo }) {
  const alumnos = total(conteo)
  return (
    <span className="flex h-2.5 min-w-0 gap-0.5 overflow-hidden rounded-full bg-tinta/10 dark:bg-white/10">
      {ORDEN.filter((color) => conteo[color] > 0).map((color) => (
        <span
          key={color}
          aria-hidden="true"
          className={apariencia(color).barra}
          style={{ width: `${(conteo[color] / alumnos) * 100}%` }}
        />
      ))}
      <span className="sr-only">
        {conAlertas(conteo)} de {alumnos} alumnos con alertas
      </span>
    </span>
  )
}

function Indicador({ titulo, valor, detalle, destacado = '' }: {
  titulo: string
  valor: string
  detalle?: ReactNode
  destacado?: string
}) {
  return (
    <div className={`min-w-0 px-4 py-3 ${destacado || 'bg-white dark:bg-noche'}`}>
      <p className={`text-xs font-medium ${destacado ? '' : 'text-secundario'}`}>{titulo}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums">{valor}</p>
      {detalle && <p className={`mt-0.5 text-xs ${destacado ? '' : 'text-secundario'}`}>{detalle}</p>}
    </div>
  )
}

function FilaCurso({ curso }: { curso: CursoDashboard }) {
  const criticos = curso.conteo?.rojo ?? 0
  return (
    <li>
      <Link
        to={`/?curso=${curso.id}`}
        className="grid grid-cols-1 gap-2 px-4 py-3 hover:bg-italia-verde/5 sm:grid-cols-[9rem_minmax(0,1fr)_7rem_6rem] sm:items-center sm:gap-4"
      >
        <span className="font-medium text-verde-texto dark:text-emerald-400">{curso.nombre}</span>
        {curso.conteo ? <BarraSemaforo conteo={curso.conteo} /> : <span />}
        <span>
          {curso.conteo && (
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                criticos > 0 ? SEMAFOROS.rojo.insignia : 'bg-slate-200 text-slate-800'
              }`}
            >
              {criticos} {criticos === 1 ? 'crítico' : 'críticos'}
            </span>
          )}
        </span>
        <span className="tabular-nums sm:text-right">
          {curso.asistenciaPromedio === null ? (
            <span className="text-secundario">Sin datos</span>
          ) : (
            formatoPorcentaje(curso.asistenciaPromedio)
          )}
        </span>
      </Link>
    </li>
  )
}

export function DashboardDesempeno() {
  const { tienePermiso } = useSesion()
  const [orden, setOrden] = useState<Orden>('curso')
  const dashboard = useDashboard()

  function contenido() {
    if (dashboard.isPending) return <Aviso>Cargando el dashboard…</Aviso>
    if (dashboard.isError) return <Aviso>No pudimos cargar el dashboard. Intenta recargar la página.</Aviso>

    const datos = dashboard.data
    if (datos.porCurso.length === 0) return <Aviso>No hay cursos para mostrar en {datos.anio}.</Aviso>

    const cursos = [...datos.porCurso]
    if (orden === 'riesgo') {
      cursos.sort(
        (a, b) =>
          (b.conteo?.rojo ?? 0) - (a.conteo?.rojo ?? 0) ||
          (b.conteo?.naranjo ?? 0) - (a.conteo?.naranjo ?? 0) ||
          (b.conteo?.amarillo ?? 0) - (a.conteo?.amarillo ?? 0) ||
          (a.asistenciaPromedio ?? 101) - (b.asistenciaPromedio ?? 101),
      )
    }

    return (
      <>
        <section
          aria-label="Indicadores de la escuela"
          className="mb-6 grid grid-cols-2 gap-px overflow-clip rounded-xl border border-tinta/10 bg-tinta/10 shadow-sm lg:grid-cols-[2fr_repeat(4,minmax(0,1fr))] dark:border-white/10 dark:bg-white/10"
        >
          {datos.conteo && (
            <div className="col-span-2 min-w-0 bg-white px-4 py-3 lg:col-span-1 dark:bg-noche">
              <p className="text-xs font-medium text-secundario">Estado de la escuela</p>
              <p className="mt-0.5 text-base font-semibold">
                {conAlertas(datos.conteo) === 0
                  ? 'Ningún alumno con alertas'
                  : `${conAlertas(datos.conteo)} de ${datos.totalAlumnos} con alertas`}
              </p>
              <div className="mt-2">
                <BarraSemaforo conteo={datos.conteo} />
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {ORDEN.filter((color) => datos.conteo![color] > 0).map((color) => (
                  <li key={color} className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${apariencia(color).barra}`} />
                    {apariencia(color).etiqueta}: <span className="font-semibold tabular-nums">{datos.conteo![color]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {datos.conteo && (
            <Indicador
              titulo="Alumnos críticos"
              valor={String(datos.conteo.rojo)}
              detalle={datos.conteo.rojo === 0 ? 'Ninguno en rojo' : 'Necesitan atención prioritaria'}
              destacado={datos.conteo.rojo > 0 ? SEMAFOROS.rojo.celda : ''}
            />
          )}

          <Indicador
            titulo="Asistencia promedio"
            valor={datos.asistenciaPromedio === null ? '—' : formatoPorcentaje(datos.asistenciaPromedio)}
            detalle={
              datos.asistenciaPromedio !== null ? (
                `${datos.totalAlumnos} alumnos · semestre en curso`
              ) : tienePermiso('cargas.evaluaciones') ? (
                <Link to="/cargas" className="font-medium text-verde-texto hover:underline dark:text-emerald-400">
                  Cargar asistencia
                </Link>
              ) : (
                'Sin asistencia cargada'
              )
            }
          />
          <Indicador titulo="Promedio Lenguaje" valor="—" detalle="Pendiente de Mi Aula" />
          <Indicador titulo="Promedio Matemática" valor="—" detalle="Pendiente de Mi Aula" />
        </section>

        <section aria-labelledby="titulo-cursos">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <h2 id="titulo-cursos" className="text-lg font-semibold">Cursos</h2>
            {datos.conteo && (
              <div role="group" aria-label="Orden de los cursos" className="inline-flex rounded-md border border-tinta/20 bg-white p-0.5 text-sm dark:border-white/20 dark:bg-noche">
                {(
                  [
                    ['curso', 'Por nivel'],
                    ['riesgo', 'Mayor riesgo'],
                  ] as const
                ).map(([valor, texto]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setOrden(valor)}
                    aria-pressed={orden === valor}
                    className={`rounded px-3 py-1.5 font-semibold ${
                      orden === valor ? 'bg-verde-texto text-white' : 'hover:bg-tinta/10 dark:hover:bg-white/10'
                    }`}
                  >
                    {texto}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-clip rounded-xl border border-tinta/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
            <div
              aria-hidden="true"
              className="hidden bg-linear-to-br from-verde-fondo to-green-900 px-4 py-2.5 text-sm font-semibold text-white sm:grid sm:grid-cols-[9rem_minmax(0,1fr)_7rem_6rem] sm:gap-4"
            >
              <span>Curso</span>
              <span>{datos.conteo ? 'Semáforo' : ''}</span>
              <span>{datos.conteo ? 'Críticos' : ''}</span>
              <span className="text-right">Asistencia</span>
            </div>
            <ul className="divide-y divide-tinta/10 dark:divide-white/10">
              {cursos.map((curso) => (
                <FilaCurso key={curso.id} curso={curso} />
              ))}
            </ul>
          </div>
          <p className="mt-2 text-xs text-secundario">Haz clic en un curso para ver a sus alumnos.</p>
        </section>
      </>
    )
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold">Dashboard de desempeño</h1>
        <p className="text-sm text-secundario">
          Situación de la escuela{dashboard.data ? ` en ${dashboard.data.anio}` : ''}
        </p>
      </div>
      {contenido()}
    </div>
  )
}