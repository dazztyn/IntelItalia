import { Link, useParams } from 'react-router'
import { ErrorApi } from '../api/cliente'
import { EncabezadoPerfil } from '../components/perfiles/EncabezadoPerfil'
import { EvaluacionesPerfil } from '../components/perfiles/EvaluacionesPerfil'
import { InformacionPerfil } from '../components/perfiles/InformacionPerfil'
import { ResumenPerfil } from '../components/perfiles/ResumenPerfil'
import { SeguimientoPie } from '../components/perfiles/SeguimientoPie'
import { useFicha } from '../hooks/consultas'
import { ObservacionesPerfil } from '../components/perfiles/ObservacionesPerfil'

function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi && error.estado === 403) return 'Este alumno no está en tus cursos.'
  if (error instanceof ErrorApi && error.estado === 404) return 'El alumno no existe.'
  return 'No pudimos cargar el perfil. Intenta de nuevo.'
}

const VOLVER = 'text-sm font-medium text-verde-texto hover:underline dark:text-emerald-400'

export function FichaAlumno() {
  const { id = '' } = useParams()
  const ficha = useFicha(id)

  if (ficha.isPending) return <p className="text-center text-secundario">Cargando perfil…</p>
  if (ficha.isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <Link to="/" className={VOLVER}>← Volver al listado</Link>
        <p role="alert" className="mt-4">{mensajeDeError(ficha.error)}</p>
      </div>
    )
  }

  const alumno = ficha.data
  const matricula = alumno.matriculas.find((m) => m.estado === 'activa') ?? alumno.matriculas[0]
  const conSepa = matricula?.curso.nombre?.startsWith('2°') ?? false

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div>
        <Link to={matricula ? `/?curso=${matricula.curso.id}` : '/'} className={VOLVER}>
          ← Volver al listado
        </Link>
        <div className="mt-3">
          <EncabezadoPerfil ficha={alumno} matricula={matricula} />
        </div>
      </div>

      <section aria-labelledby="titulo-overview">
        <h2 id="titulo-overview" className="text-lg font-semibold">Resumen</h2>
        <div className="mt-3">
          <ResumenPerfil ficha={alumno} anio={matricula?.anio} conSepa={conSepa} />
        </div>
        <details className="group mt-3">
          <summary className="cursor-pointer list-none text-sm font-medium text-verde-texto hover:underline dark:text-emerald-400">
            <span className="group-open:hidden">Ver detalle de evaluaciones</span>
            <span className="hidden group-open:inline">Ocultar detalle de evaluaciones</span>
          </summary>
          <div className="mt-3 rounded-xl border border-tinta/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
            <EvaluacionesPerfil evaluaciones={alumno.evaluaciones} anio={matricula?.anio} />
          </div>
        </details>
      </section>

      <InformacionPerfil ficha={alumno} />
      <ObservacionesPerfil ficha={alumno} anio={matricula?.anio} />
      {alumno.pie !== undefined && <SeguimientoPie pie={alumno.pie} />}
    </div>
  )
}