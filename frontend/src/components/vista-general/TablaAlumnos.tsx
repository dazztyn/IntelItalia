import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { FilaResumenCurso } from '../../api/types'
import { useCursos, useResumenCurso } from '../../hooks/consultas'
import { useSesion } from '../../hooks/useSession'
import { formatoPorcentaje, formatoRut } from '../../utils/format'
import { aparienciaSemaforo, CATEGORIAS_ASISTENCIA, riesgo, SEMAFOROS } from '../../utils/semaforo'
import { ResumenSemaforo } from './ResumenSemaforo'

type Orden = 'lista' | 'riesgo'

function Aviso({ children }: { children: ReactNode }) {
  return <p className="px-4 py-10 text-center text-sm text-secundario">{children}</p>
}

function nombreCompleto(alumno: FilaResumenCurso): string {
  const apellidos = [alumno.apellidoPaterno, alumno.apellidoMaterno].filter(Boolean).join(' ')
  return `${apellidos}, ${alumno.nombres}`
}

function identificacion(alumno: FilaResumenCurso): string {
  if (alumno.rut) return formatoRut(alumno.rut)
  if (alumno.ipe) return `IPE ${alumno.ipe}`
  return '—'
}

function CeldaAsistencia({ alumno }: { alumno: FilaResumenCurso }) {
  if (alumno.porcentajeAsistencia === null) {
    return <span className="text-secundario">—</span>
  }
  const categoria = alumno.categoriaAsistencia ? CATEGORIAS_ASISTENCIA[alumno.categoriaAsistencia] : null
  const barra = categoria ? SEMAFOROS[categoria.semaforo].barra : 'bg-slate-300'

  return (
    <span className="inline-flex items-center justify-end gap-2" title={categoria?.etiqueta}>
      <span className="tabular-nums">{formatoPorcentaje(alumno.porcentajeAsistencia)}</span>
      <span aria-hidden="true" className="h-1.5 w-12 overflow-hidden rounded-full bg-tinta/10 dark:bg-white/10">
        <span
          className={`block h-full rounded-full ${barra}`}
          style={{ width: `${Math.min(100, alumno.porcentajeAsistencia)}%` }}
        />
      </span>
      {categoria && <span className="sr-only">{categoria.etiqueta}</span>}
    </span>
  )
}

export function TablaAlumnos() {
  const { usuario } = useSesion()
  const [parametros, setParametros] = useSearchParams()
  const [orden, setOrden] = useState<Orden>('lista')
  const cursos = useCursos()
  const cursoId = parametros.get('curso') ?? cursos.data?.[0]?.id ?? null
  const resumen = useResumenCurso(cursoId)
  // El backend manda el semáforo y el conteo solo con alertas.ver.
  const verAlertas = resumen.data?.conteo !== undefined

  function elegirCurso(id: string) {
    setParametros(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales)
        siguientes.set('curso', id)
        return siguientes
      },
      { replace: true },
    )
  }

  function contenido() {
    if (cursos.isPending) return <Aviso>Cargando cursos…</Aviso>
    if (cursos.isError) return <Aviso>No pudimos cargar los cursos. Intenta recargar la página.</Aviso>
    if (cursos.data.length === 0) {
      return (
        <Aviso>
          {usuario?.alcance === 'cursosAsignados'
            ? 'Todavía no tienes cursos asignados. Pide a la Dirección que te los asigne.'
            : 'No hay cursos creados para este año.'}
        </Aviso>
      )
    }
    if (resumen.isPending) return <Aviso>Cargando alumnos…</Aviso>
    if (resumen.isError) return <Aviso>No pudimos cargar los alumnos de este curso.</Aviso>
    if (resumen.data.alumnos.length === 0) return <Aviso>Este curso no tiene alumnos matriculados.</Aviso>

    // El N° de lista se calcula antes de ordenar: cada alumno conserva el suyo.
    const filas = resumen.data.alumnos.map((alumno, indice) => ({ alumno, numero: indice + 1 }))
    if (orden === 'riesgo') {
      filas.sort(
        (a, b) =>
          riesgo(b.alumno.semaforo) - riesgo(a.alumno.semaforo) ||
          (a.alumno.porcentajeAsistencia ?? 101) - (b.alumno.porcentajeAsistencia ?? 101),
      )
    }

    return (
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 z-10 bg-linear-to-br from-verde-fondo to-green-900 text-white">
          <tr>
            <th scope="col" className="w-14 px-4 py-3 text-right font-semibold">N°</th>
            <th scope="col" className="px-4 py-3 font-semibold">Alumno</th>
            <th scope="col" className="px-4 py-3 font-semibold">RUT / IPE</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Asistencia</th>
            {verAlertas && <th scope="col" className="px-4 py-3 font-semibold">Estado</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta/10 dark:divide-white/10">
          {filas.map(({ alumno, numero }) => {
            const estado = aparienciaSemaforo(alumno.semaforo ?? null)
            return (
              <tr key={alumno.id} className="hover:bg-italia-verde/5">
                <td className="px-4 py-3 text-right tabular-nums text-secundario">{numero}</td>
                <td className="px-4 py-3">
                  <Link
                    to={`/alumnos/${alumno.id}`}
                    className="font-medium text-verde-texto hover:underline dark:text-emerald-400"
                  >
                    {nombreCompleto(alumno)}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-secundario">
                  {identificacion(alumno)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <CeldaAsistencia alumno={alumno} />
                </td>
                {verAlertas && (
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${estado.insignia}`}
                    >
                      {estado.etiqueta}
                    </span>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  const periodo = resumen.data?.alumnos.find((alumno) => alumno.periodoAsistencia)?.periodoAsistencia ?? null

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Listado de alumnos</h1>
          <p className="text-sm text-secundario">Alumnos con matrícula activa en el curso</p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {verAlertas && (
            <div role="group" aria-label="Orden de la lista" className="flex flex-col gap-1 text-sm font-medium">
              Orden
              <div className="inline-flex rounded-md border border-tinta/20 bg-white p-0.5 dark:border-white/20 dark:bg-noche">
                {(
                  [
                    ['lista', 'N° de lista'],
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
            </div>
          )}

          <label className="flex flex-col gap-1 text-sm font-medium">
            Curso
            <select
              value={cursoId ?? ''}
              onChange={(evento) => elegirCurso(evento.target.value)}
              disabled={!cursos.data?.length}
              className="min-w-44 rounded-md border border-tinta/20 bg-white px-3 py-2 dark:border-white/20 dark:bg-noche"
            >
              {cursos.data?.map((curso) => (
                <option key={curso.id} value={curso.id}>
                  {curso.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {resumen.data?.conteo && <ResumenSemaforo conteo={resumen.data.conteo} periodo={periodo} />}

      <div className="max-h-[60svh] overflow-auto rounded-xl border border-tinta/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
        {contenido()}
      </div>
    </div>
  )
}