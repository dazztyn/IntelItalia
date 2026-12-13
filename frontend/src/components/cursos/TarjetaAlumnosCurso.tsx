import { Link } from 'react-router'
import type { Curso } from '../../api/types'
import { useAlumnosDeCurso } from '../../hooks/consultas'

interface Props {
  curso: Curso
  conEnlaceLista: boolean
  alAgregar: () => void
}

export function TarjetaAlumnosCurso({ curso, conEnlaceLista, alAgregar }: Props) {
  const alumnos = useAlumnosDeCurso(curso.id)
  const cantidad = alumnos.data?.length

  let estado: { etiqueta: string; insignia: string; barra: string; detalle: string }
  if (alumnos.isPending) {
    estado = { etiqueta: 'Cargando…', insignia: 'bg-slate-200 text-slate-800', barra: 'border-t-slate-300', detalle: 'Contando alumnos' }
  } else if (alumnos.isError || cantidad === undefined) {
    estado = { etiqueta: 'Error', insignia: 'bg-red-700 text-white', barra: 'border-t-red-500', detalle: 'No pudimos cargar la lista' }
  } else if (cantidad === 0) {
    estado = { etiqueta: 'Sin alumnos', insignia: 'bg-amber-300 text-amber-950', barra: 'border-t-amber-400', detalle: 'Todavía no tiene alumnos matriculados' }
  } else {
    estado = {
      etiqueta: 'Con alumnos',
      insignia: 'bg-emerald-700 text-white',
      barra: 'border-t-emerald-500',
      detalle: `${cantidad} ${cantidad === 1 ? 'alumno' : 'alumnos'} con matrícula activa`,
    }
  }

  return (
    <div
      className={`flex flex-col gap-3 rounded-lg border border-t-4 border-tinta/10 bg-italia-blanco p-4 dark:border-white/10 dark:bg-white/5 ${estado.barra}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{curso.nombre}</h3>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${estado.insignia}`}>
          {estado.etiqueta}
        </span>
      </div>

      <p className="min-h-10 text-sm text-secundario">{estado.detalle}</p>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        {conEnlaceLista && cantidad ? (
          <Link
            to={`/?curso=${curso.id}`}
            className="text-sm font-medium text-verde-texto hover:underline dark:text-emerald-400"
          >
            Ver lista
          </Link>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={alAgregar}
          className="inline-flex items-center gap-2 rounded-md border border-tinta/10 bg-white px-3 py-2 text-sm font-semibold text-tinta shadow-sm hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-verde-texto dark:bg-noche dark:text-italia-blanco"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4 text-emerald-600">
            <path d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
          </svg>
          Agregar alumno
        </button>
      </div>
    </div>
  )
}