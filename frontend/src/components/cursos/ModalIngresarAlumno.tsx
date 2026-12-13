import { useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { ErrorApi } from '../../api/cliente'
import { ingresarAlumno, type AlumnoIngresado } from '../../api/cursos'
import type { Curso } from '../../api/types'
import { useTeclaEscape } from '../../hooks/useEscape'
import { esRutValido } from '../../utils/rut'

interface Props {
  curso: Curso | null
  alCerrar: () => void
}

const CAMPO =
  'w-full rounded-md border border-tinta/20 bg-white px-3 py-2 dark:border-white/20 dark:bg-noche'
const VACIO = { identificador: '', nombres: '', apellidoPaterno: '', apellidoMaterno: '' }

export function ModalIngresarAlumno({ curso, alCerrar }: Props) {
  if (!curso) return null
  // key: al abrir el modal de otro curso, el formulario parte vacío.
  return createPortal(<Formulario key={curso.id} curso={curso} alCerrar={alCerrar} />, document.body)
}

function Formulario({ curso, alCerrar }: { curso: Curso; alCerrar: () => void }) {
  const clienteConsultas = useQueryClient()
  const [tipoId, setTipoId] = useState<'rut' | 'ipe'>('rut')
  const [campos, setCampos] = useState(VACIO)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<AlumnoIngresado | null>(null)
  useTeclaEscape(!enviando, alCerrar)

  const cambiar = (campo: keyof typeof VACIO) => (valor: string) =>
    setCampos((previos) => ({ ...previos, [campo]: valor }))

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    const identificador = campos.identificador.trim()
    if (tipoId === 'rut' && !esRutValido(identificador)) {
      setError('El RUT no es válido: revisa el dígito verificador.')
      return
    }

    setEnviando(true)
    try {
      const alumno = await ingresarAlumno(curso.id, {
        ...(tipoId === 'rut' ? { rut: identificador } : { ipe: identificador }),
        nombres: campos.nombres.trim(),
        apellidoPaterno: campos.apellidoPaterno.trim(),
        apellidoMaterno: campos.apellidoMaterno.trim() || null,
      })
      await clienteConsultas.invalidateQueries({ queryKey: ['cursos', curso.id ] })
      await clienteConsultas.invalidateQueries({ queryKey: ['dashboard'] })
      setResultado(alumno)
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No pudimos agregar al alumno. Intenta de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  function agregarOtro() {
    setCampos(VACIO)
    setResultado(null)
    setError(null)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={enviando ? undefined : alCerrar}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-200 starting:opacity-0"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-ingresar-alumno"
        className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white text-tinta shadow-2xl transition duration-200 starting:scale-95 starting:opacity-0 dark:bg-noche dark:text-italia-blanco"
      >
        <div className="bg-linear-to-br from-verde-fondo to-green-900 px-6 py-4 text-white">
          <h2 id="titulo-ingresar-alumno" className="text-xl font-semibold">
            Agregar alumno
          </h2>
          <p className="text-sm text-white/90">
            {curso.nombre} · {curso.anio}
          </p>
        </div>

        {resultado ? (
          <div className="p-6">
            {resultado.existente ? (
              <div role="status" className="rounded-md bg-amber-100 p-4 text-amber-950">
                <p className="font-semibold">El alumno ya estaba en el sistema</p>
                <p className="mt-1 text-sm">
                  Se le agregó la matrícula en {curso.nombre} y se conservaron sus datos:{' '}
                  <strong>
                    {resultado.nombres} {resultado.apellidoPaterno} {resultado.apellidoMaterno ?? ''}
                  </strong>
                  . Si algo no coincide, corrígelo desde su ficha.
                </p>
                <Link
                  to={`/alumnos/${resultado.id}`}
                  className="mt-2 inline-block text-sm font-semibold underline"
                >
                  Abrir ficha
                </Link>
              </div>
            ) : (
              <div role="status" className="rounded-md bg-emerald-100 p-4 text-emerald-950">
                <p className="font-semibold">Alumno agregado</p>
                <p className="mt-1 text-sm">
                  {resultado.nombres} {resultado.apellidoPaterno} quedó matriculado en {curso.nombre}.
                </p>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={agregarOtro}
                className="rounded-md border border-tinta/20 px-4 py-2 font-medium hover:bg-tinta/10 dark:border-white/20 dark:hover:bg-white/10"
              >
                Agregar otro
              </button>
              <button
                type="button"
                autoFocus
                onClick={alCerrar}
                className="rounded-md bg-verde-texto px-4 py-2 font-semibold text-white hover:bg-green-900"
              >
                Listo
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-4 p-6">
            <fieldset>
              <legend className="text-sm font-medium">Identificación</legend>
              <div className="mt-1 inline-flex rounded-md border border-tinta/20 p-0.5 dark:border-white/20">
                {(['rut', 'ipe'] as const).map((opcion) => (
                  <label
                    key={opcion}
                    className={`cursor-pointer rounded px-4 py-1.5 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-verde-texto ${
                      tipoId === opcion ? 'bg-verde-texto text-white' : 'hover:bg-tinta/10 dark:hover:bg-white/10'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tipo-identificacion"
                      value={opcion}
                      checked={tipoId === opcion}
                      onChange={() => setTipoId(opcion)}
                      className="sr-only"
                    />
                    {opcion.toUpperCase()}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="flex flex-col gap-1 text-sm font-medium">
              {tipoId === 'rut' ? 'RUT' : 'IPE (Identificador Provisorio Escolar)'}
              <input
                autoFocus
                required
                value={campos.identificador}
                onChange={(evento) => cambiar('identificador')(evento.target.value)}
                maxLength={tipoId === 'rut' ? 12 : 20}
                placeholder={tipoId === 'rut' ? '12.345.678-5' : '100900000-K'}
                className={CAMPO}
              />
              {tipoId === 'ipe' && (
                <span className="text-xs font-normal text-secundario">Para alumnos que todavía no tienen RUT.</span>
              )}
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium">
              Nombres
              <input
                required
                value={campos.nombres}
                onChange={(evento) => cambiar('nombres')(evento.target.value)}
                maxLength={80}
                className={CAMPO}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm font-medium">
                Apellido paterno
                <input
                  required
                  value={campos.apellidoPaterno}
                  onChange={(evento) => cambiar('apellidoPaterno')(evento.target.value)}
                  maxLength={80}
                  className={CAMPO}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                <div className="flex flex-row gap-1 items-center">
                  Apellido materno <span className="text-xs font-normal text-secundario">(opcional)</span>
                </div>
                <input
                  value={campos.apellidoMaterno}
                  onChange={(evento) => cambiar('apellidoMaterno')(evento.target.value)}
                  maxLength={80}
                  className={CAMPO}
                />
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-md bg-red-100 px-3 py-2 text-sm text-red-900">
                {error}
              </p>
            )}

            <div className="mt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={alCerrar}
                disabled={enviando}
                className="rounded-md border border-tinta/20 px-4 py-2 font-medium hover:bg-tinta/10 disabled:opacity-60 dark:border-white/20 dark:hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviando}
                className="rounded-md bg-verde-texto px-4 py-2 font-semibold text-white hover:bg-green-900 disabled:opacity-60"
              >
                {enviando ? 'Agregando…' : 'Agregar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}