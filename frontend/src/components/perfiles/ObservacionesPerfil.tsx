import { useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { crearObservacion } from '../../api/alumnos'
import { ErrorApi } from '../../api/cliente'
import type { FichaAlumno, Observacion, TipoObservacion } from '../../api/types'
import { useSesion } from '../../hooks/useSession'

const MAXIMO = 1000
const fecha = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })

const TIPOS: Record<TipoObservacion, { etiqueta: string; insignia: string }> = {
  general: { etiqueta: 'General', insignia: 'bg-slate-200 text-slate-800' },
  psicosocial: { etiqueta: 'Psicosocial', insignia: 'bg-violet-700 text-white' },
}

interface Props {
  ficha: FichaAlumno
  anio?: number
}

export function ObservacionesPerfil({ ficha, anio }: Props) {
  const { usuario, tienePermiso } = useSesion()
  const { observaciones } = ficha

  function autorDe(observacion: Observacion): string | null {
    if (observacion.autorId === usuario?.id) return 'Por ti'
    return observacion.autor ? `Por ${observacion.autor.nombre}` : null
  }

  return (
    <section
      aria-labelledby="titulo-observaciones"
      className="rounded-xl border border-tinta/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-observaciones" className="text-lg font-semibold">Observaciones</h2>
        <span className="text-xs text-secundario">
          {anio ? `Año ${anio} · ` : ''}
          {observaciones.length === 1 ? '1 observación' : `${observaciones.length} observaciones`}
        </span>
      </div>

      {tienePermiso('observaciones.crear') && (
        <FormularioObservacion alumnoId={ficha.id} conPsicosocial={tienePermiso('observaciones.verPsicosocial')} />
      )}

      {observaciones.length === 0 ? (
        <p className="mt-4 text-sm text-secundario">Todavía no hay observaciones este año.</p>
      ) : (
        <ul className="mt-4 divide-y divide-tinta/10 dark:divide-white/10">
          {observaciones.map((observacion) => {
            const tipo = TIPOS[observacion.tipo]
            const autor = autorDe(observacion)
            return (
              <li key={observacion.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${tipo.insignia}`}>{tipo.etiqueta}</span>
                  {observacion.creadoEn && (
                    <time dateTime={observacion.creadoEn} className="text-secundario">
                      {fecha.format(new Date(observacion.creadoEn))}
                    </time>
                  )}
                  {autor && <span className="text-secundario">{autor}</span>}
                </div>

                {observacion.tipo === 'psicosocial' ? (
                  <details className="group mt-1">
                    <summary className="cursor-pointer list-none text-sm text-secundario hover:underline">
                      <span className="group-open:hidden">Dato sensible · mostrar</span>
                      <span className="hidden group-open:inline">Ocultar</span>
                    </summary>
                    <p className="mt-1 whitespace-pre-line text-sm">{observacion.detalle}</p>
                  </details>
                ) : (
                  <p className="mt-1 whitespace-pre-line text-sm">{observacion.detalle}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function FormularioObservacion({ alumnoId, conPsicosocial }: { alumnoId: string; conPsicosocial: boolean }) {
  const clienteConsultas = useQueryClient()
  const [detalle, setDetalle] = useState('')
  const [tipo, setTipo] = useState<TipoObservacion>('general')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const texto = detalle.trim()
    if (!texto) return

    setError(null)
    setEnviando(true)
    try {
      const creada = await crearObservacion(alumnoId, { tipo, detalle: texto })
      // Se agrega a la ficha en memoria en vez de volver a pedirla:
      // cada GET de la ficha deja un registro "ficha.ver" en la auditoría.
      clienteConsultas.setQueryData<FichaAlumno>(['alumnos', alumnoId], (ficha) =>
        ficha ? { ...ficha, observaciones: [creada, ...ficha.observaciones] } : ficha,
      )
      setDetalle('')
      setTipo('general')
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No pudimos guardar la observación. Intenta de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={(evento) => void enviar(evento)} className="mt-4 flex flex-col gap-2">
      <label htmlFor="nueva-observacion" className="text-sm font-medium">
        Nueva observación
      </label>
      <textarea
        id="nueva-observacion"
        required
        rows={3}
        maxLength={MAXIMO}
        value={detalle}
        onChange={(evento) => setDetalle(evento.target.value)}
        aria-describedby="contador-observacion"
        className="w-full resize-y rounded-md border border-tinta/20 bg-white px-3 py-2 text-sm dark:border-white/20 dark:bg-noche"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {conPsicosocial && (
            <label className="flex items-center gap-2 text-sm">
              Tipo
              <select
                value={tipo}
                onChange={(evento) => setTipo(evento.target.value as TipoObservacion)}
                className="rounded-md border border-tinta/20 bg-white px-2 py-1.5 dark:border-white/20 dark:bg-noche"
              >
                <option value="general">General</option>
                <option value="psicosocial">Psicosocial</option>
              </select>
            </label>
          )}
          <span id="contador-observacion" className="text-xs tabular-nums text-secundario">
            {detalle.length}/{MAXIMO}
          </span>
        </div>

        <button
          type="submit"
          disabled={enviando || !detalle.trim()}
          className="rounded-md bg-verde-texto px-4 py-2 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-60"
        >
          {enviando ? 'Guardando…' : 'Registrar'}
        </button>
      </div>

      {tipo === 'psicosocial' && (
        <p className="text-xs text-secundario">
          Solo la verán quienes tengan permiso para datos psicosociales.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md bg-red-100 px-3 py-2 text-sm text-red-900">
          {error}
        </p>
      )}
    </form>
  )
}