import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { FilaResumenCurso, NivelDia, Semaforo } from '../../api/types'
import { MOMENTOS_DIA } from '../../datos/tiposCarga'
import { useCursos, useResumenCurso } from '../../hooks/consultas'
import { useSesion } from '../../hooks/useSession'
import { formatoPorcentaje, formatoRut } from '../../utils/format'
import { aparienciaSemaforo, CATEGORIAS_ASISTENCIA, riesgo, SEMAFOROS, SIN_DATOS } from '../../utils/semaforo'
import { ResumenCurso } from './ResumenCurso'

type Orden = 'lista' | 'riesgo'

const NOMBRE_NIVEL_LOGRO: Record<string, string> = { nivelI: 'Nivel I', nivelII: 'Nivel II', nivelIII: 'Nivel III' }

/** Solo presentación: el amarillo no significa que haya alerta (eso lo decide la regla evaluacionesExternas). */
const SEMAFORO_DE_NIVEL: Record<NivelDia['nivelNormalizado'], Semaforo> = {
  bajo: 'naranjo',
  medio: 'amarillo',
  adecuado: 'verde',
}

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

/** Asistencia: "Grave (71 %)", pintada con el color de su categoría. */
function CeldaAsistencia({ alumno }: { alumno: FilaResumenCurso }) {
  const categoria = alumno.categoriaAsistencia ? CATEGORIAS_ASISTENCIA[alumno.categoriaAsistencia] : null
  if (alumno.porcentajeAsistencia === null || !categoria) {
    return <td className={`px-4 py-3 ${SIN_DATOS.celda}`}>Sin datos</td>
  }
  return (
    <td
      className={`whitespace-nowrap px-4 py-3 font-medium ${SEMAFOROS[categoria.semaforo].celda}`}
      title={categoria.etiqueta}
    >
      {categoria.corta} <span className="tabular-nums">({formatoPorcentaje(alumno.porcentajeAsistencia)})</span>
    </td>
  )
}

/** Último nivel de logro del DIA en un área: "Nivel II", pintado según el nivel normalizado. */
function CeldaDia({ dia }: { dia: NivelDia | null }) {
  if (!dia) return <td className={`px-4 py-3 ${SIN_DATOS.celda}`}>Sin datos</td>

  const apariencia = SEMAFOROS[SEMAFORO_DE_NIVEL[dia.nivelNormalizado]]
  const texto = (dia.nivelLogro && NOMBRE_NIVEL_LOGRO[dia.nivelLogro]) || `Nivel ${dia.nivelNormalizado}`
  const momento = MOMENTOS_DIA.find((m) => m.valor === dia.momento)?.etiqueta ?? dia.momento
  const explicacion = `${momento}, nivel ${dia.nivelNormalizado}`

  return (
    <td className={`whitespace-nowrap px-4 py-3 font-medium ${apariencia.celda}`} title={explicacion}>
      {texto}
      <span className="sr-only">, {explicacion}</span>
    </td>
  )
}

export function TablaAlumnos() {
  const { usuario } = useSesion()
  const [parametros, setParametros] = useSearchParams()
  const [orden, setOrden] = useState<Orden>('lista')
  const cursos = useCursos()
  const cursoId = parametros.get('curso') ?? cursos.data?.[0]?.id ?? null
  const resumen = useResumenCurso(cursoId)
  // El backend manda semáforo, alertas y conteo solo con alertas.ver.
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

    const filas = [...resumen.data.alumnos]
    if (orden === 'riesgo') {
      filas.sort(
        (a, b) =>
          riesgo(b.semaforo) - riesgo(a.semaforo) ||
          (b.alertasActivas ?? 0) - (a.alertasActivas ?? 0) ||
          (a.porcentajeAsistencia ?? 101) - (b.porcentajeAsistencia ?? 101),
      )
    }

    return (
      <table className="w-full text-left text-sm">
        <thead className="sticky top-16 z-10 bg-linear-to-br from-verde-fondo to-green-900 text-white">
          <tr>
            {verAlertas && <th scope="col" className="w-20 px-4 py-3 text-center font-semibold">Alertas</th>}
            <th scope="col" className="px-4 py-3 font-semibold">Alumno</th>
            <th scope="col" className="px-4 py-3 font-semibold">RUT / IPE</th>
            <th scope="col" className="px-4 py-3 font-semibold">Asistencia</th>
            <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">DIA Lenguaje</th>
            <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">DIA Matemática</th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Perfil</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta/10 dark:divide-white/10">
          {filas.map((alumno) => {
            const general = aparienciaSemaforo(alumno.semaforo ?? null)
            const cantidad = alumno.alertasActivas ?? 0
            const nombre = nombreCompleto(alumno)
            return (
              <tr key={alumno.id}>
                {verAlertas && (
                  <td
                    className={`px-4 py-3 text-center text-base font-bold tabular-nums ${general.celda}`}
                    title={general.etiqueta}
                  >
                    {alumno.semaforo === null ? '—' : cantidad}
                    <span className="sr-only">
                      {alumno.semaforo === null
                        ? 'Sin datos'
                        : ` ${cantidad === 1 ? 'alerta' : 'alertas'}, ${general.etiqueta}`}
                    </span>
                  </td>
                )}
                <td className="px-4 py-3 font-medium">{nombre}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-secundario">{identificacion(alumno)}</td>
                <CeldaAsistencia alumno={alumno} />
                <CeldaDia dia={alumno.dia.lenguaje} />
                <CeldaDia dia={alumno.dia.matematica} />
                <td className="px-4 py-2 text-right">
                  <Link
                    to={`/alumnos/${alumno.id}`}
                    aria-label={`Ver perfil de ${nombre}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-verde-texto px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-verde-texto dark:bg-emerald-400 dark:text-noche dark:hover:bg-emerald-300"
                  >
                    Ver perfil
                    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-3.5 w-3.5">
                      <path
                        fillRule="evenodd"
                        d="M7.3 4.3a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4-1.4L11.6 10 7.3 5.7a1 1 0 0 1 0-1.4Z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Listado de alumnos</h1>
          <p className="text-sm text-secundario">Situación de cada alumno con matrícula activa en el curso</p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {verAlertas && (
            <div role="group" aria-label="Orden de la lista" className="flex flex-col gap-1 text-sm font-medium">
              Orden
              <div className="inline-flex rounded-md border border-tinta/20 bg-white p-0.5 dark:border-white/20 dark:bg-noche">
                {(
                  [
                    ['lista', 'Por apellido'],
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

      {resumen.data?.conteo && <ResumenCurso filas={resumen.data.alumnos} conteo={resumen.data.conteo} />}

      <div className="overflow-clip rounded-xl border border-tinta/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
        {contenido()}
      </div>
    </div>
  )
}