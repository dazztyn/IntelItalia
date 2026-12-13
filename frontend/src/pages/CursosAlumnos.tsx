import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ErrorApi } from '../api/cliente'
import { crearCurso, type NivelCurso } from '../api/cursos'
import type { Curso } from '../api/types'
import { ModalIngresarAlumno } from '../components/cursos/ModalIngresarAlumno'
import { TarjetaAlumnosCurso } from '../components/cursos/TarjetaAlumnosCurso'
import { anioEscolarPorDefecto, aniosDisponibles } from '../datos/tiposCarga'
import { useCursos } from '../hooks/consultas'
import { useSesion } from '../hooks/useSession'

const ANIOS = aniosDisponibles()
const ANIO_ACTUAL = new Date().getFullYear()
const PARVULARIA: Array<{ nivel: NivelCurso; nombre: string }> = [
  { nivel: 'PK', nombre: 'Pre-kínder' },
  { nivel: 'K', nombre: 'Kínder' },
]
const BASICA: NivelCurso[] = ['1', '2', '3', '4', '5', '6', '7', '8']

export function CursosAlumnos() {
  const clienteConsultas = useQueryClient()
  const { tienePermiso } = useSesion()
  const [anio, setAnio] = useState(anioEscolarPorDefecto)
  const cursos = useCursos(anio)
  const [cursoActivo, setCursoActivo] = useState<Curso | null>(null)
  const [creando, setCreando] = useState(false)
  const [erroresCreacion, setErroresCreacion] = useState<string[]>([])

  const puedeCrearCursos = tienePermiso('cursos.gestionar')
  const lista = cursos.data ?? []
  const faltantesParvularia = PARVULARIA.filter(({ nivel }) => !lista.some((curso) => curso.nivel === nivel))

  async function crearCursos(niveles: NivelCurso[]) {
    setCreando(true)
    setErroresCreacion([])
    const errores: string[] = []
    // Uno por uno: si uno falla, los demás se crean igual y el error queda a la vista.
    for (const nivel of niveles) {
      try {
        await crearCurso(anio, nivel)
      } catch (error) {
        errores.push(error instanceof ErrorApi ? error.message : `No se pudo crear el curso ${nivel}`)
      }
    }
    // Refresca esta lista, el selector de la vista general y las cargas.
    await clienteConsultas.invalidateQueries({ queryKey: ['cursos'] })
    setErroresCreacion(errores)
    setCreando(false)
  }

  const etiquetaParvularia = faltantesParvularia.map(({ nombre }) => nombre).join(' y ')

  function contenido() {
    if (cursos.isPending) return <p className="text-sm text-secundario">Cargando cursos…</p>
    if (cursos.isError) return <p className="text-sm text-secundario">No pudimos cargar los cursos.</p>
    if (lista.length === 0) {
      return (
        <div className="flex min-h-60 flex-col items-center justify-center gap-4 text-center">
          <p className="text-secundario">No hay cursos creados para {anio}.</p>
          {puedeCrearCursos && (
            <button
              type="button"
              onClick={() => void crearCursos(BASICA)}
              disabled={creando}
              className="rounded-md bg-verde-texto px-5 py-2.5 font-semibold text-white hover:bg-green-900 disabled:opacity-60"
            >
              {creando ? 'Creando…' : 'Crear cursos de 1° a 8° básico'}
            </button>
          )}
        </div>
      )
    }

    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {lista.map((curso) => (
          <TarjetaAlumnosCurso
            key={curso.id}
            curso={curso}
            conEnlaceLista={anio === ANIO_ACTUAL}
            alAgregar={() => setCursoActivo(curso)}
          />
        ))}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Cursos y alumnos</h1>
          <p className="text-sm text-secundario">
            Agrega a mano a los alumnos que lleguen durante el año. La nómina completa se cargará desde Mi Aula.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Año escolar
          <select
            value={anio}
            onChange={(evento) => setAnio(Number(evento.target.value))}
            disabled={creando}
            className="rounded-md border border-tinta/20 bg-white px-3 py-2 dark:border-white/20 dark:bg-noche"
          >
            {ANIOS.map((opcion) => (
              <option key={opcion} value={opcion}>
                {opcion}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 rounded-2xl bg-linear-to-br from-verde-fondo to-green-900 p-4 shadow-lg md:p-6">
        <section className="rounded-xl bg-white p-5 text-tinta md:p-6 dark:bg-noche dark:text-italia-blanco">
          {contenido()}
        </section>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-white/90">
            {lista.length > 0 && `${lista.length} ${lista.length === 1 ? 'curso' : 'cursos'} en ${anio}`}
          </p>
          {puedeCrearCursos && lista.length > 0 && faltantesParvularia.length > 0 && (
            <button
              type="button"
              onClick={() => void crearCursos(faltantesParvularia.map(({ nivel }) => nivel))}
              disabled={creando}
              className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 font-semibold text-verde-texto hover:bg-italia-blanco disabled:opacity-60"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4">
                <path d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
              </svg>
              {creando ? 'Creando…' : `Agregar ${etiquetaParvularia}`}
            </button>
          )}
        </div>

        {erroresCreacion.length > 0 && (
          <ul role="alert" className="mt-3 space-y-1 rounded-md bg-red-700 px-4 py-3 text-sm text-white">
            {erroresCreacion.map((mensaje) => (
              <li key={mensaje}>{mensaje}</li>
            ))}
          </ul>
        )}
      </div>

      <ModalIngresarAlumno curso={cursoActivo} alCerrar={() => setCursoActivo(null)} />
    </div>
  )
}