import { useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { createPortal } from 'react-dom'
import { ErrorApi } from '../../api/cliente'
import type { Curso } from '../../api/types'
import { actualizarUsuario, crearUsuario, type DatosUsuario, type Rol, type UsuarioAdmin } from '../../api/usuarios'
import { useTeclaEscape } from '../../hooks/useEscape'

const CAMPO = 'w-full rounded-md border border-tinta/20 bg-white px-3 py-2 dark:border-white/20 dark:bg-noche'

interface Props {
  abierto: boolean
  /** null: agregar un usuario nuevo. */
  usuario: UsuarioAdmin | null
  /** El usuario que se edita es quien tiene la sesión: no puede cambiar su rol ni desactivarse. */
  esPropio: boolean
  roles: Rol[]
  cursos: Curso[]
  alCerrar: () => void
}

export function ModalUsuario({ abierto, ...props }: Props) {
  if (!abierto) return null
    return createPortal(<Formulario key={props.usuario?.id ?? 'nuevo'} {...props} />, document.body)
}

function Formulario({ usuario, esPropio, roles, cursos, alCerrar }: Omit<Props, 'abierto'>) {
  const clienteConsultas = useQueryClient()
  const [correo, setCorreo] = useState('')
  const [nombre, setNombre] = useState(usuario?.nombre ?? '')
  const [rol, setRol] = useState(usuario?.rol ?? roles.find((r) => r.codigo === 'docente')?.codigo ?? roles[0]?.codigo ?? '')
  const [cursoIds, setCursoIds] = useState<string[]>(usuario?.cursoIds ?? [])
  const [activo, setActivo] = useState(usuario?.activo ?? true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useTeclaEscape(!enviando, alCerrar)

  const rolElegido = roles.find((r) => r.codigo === rol)
  const porCursos = rolElegido?.alcance === 'cursosAsignados'

  function alternarCurso(id: string) {
    setCursoIds((actuales) => (actuales.includes(id) ? actuales.filter((c) => c !== id) : [...actuales, id]))
  }

    async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    setEnviando(true)

    
    const cursosElegidos = porCursos ? cursoIds : []
    try {
      if (usuario) {
        const cambios: Partial<DatosUsuario> = { nombre: nombre.trim(), cursoIds: cursosElegidos }
        // El backend rechaza que uno se cambie el rol o se desactive, aunque sea al mismo valor.
        if (!esPropio) {
          cambios.rol = rol
          cambios.activo = activo
        }
        await actualizarUsuario(usuario.id, cambios)
      } else {
        await crearUsuario({
          correo: correo.trim().toLowerCase(),
          nombre: nombre.trim(),
          rol,
          cursoIds: cursosElegidos,
          activo,
        })
      }
      await clienteConsultas.invalidateQueries({ queryKey: ['usuarios'] })
      alCerrar()
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 409) {
        setError('Ese correo ya está en la lista blanca.')
      } else {
        setError(e instanceof ErrorApi ? e.message : 'No pudimos guardar los cambios. Intenta de nuevo.')
      }
    } finally {
      setEnviando(false)
    }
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
        aria-labelledby="titulo-usuario"
        className="relative max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white text-tinta shadow-2xl transition duration-200 starting:scale-95 starting:opacity-0 dark:bg-noche dark:text-italia-blanco"
      >
        <div className="bg-linear-to-br from-verde-fondo to-green-900 px-6 py-4 text-white">
          <h2 id="titulo-usuario" className="text-xl font-semibold">
            {usuario ? 'Editar usuario' : 'Agregar usuario'}
          </h2>
          <p className="text-sm text-white/90">
            {usuario ? usuario.correo : 'Solo los correos de esta lista pueden iniciar sesión.'}
          </p>
        </div>

        <form onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-4 p-6">
          {!usuario && (
            <label className="flex flex-col gap-1 text-sm font-medium">
              Correo de Google
              <input
                autoFocus
                required
                type="email"
                value={correo}
                onChange={(evento) => setCorreo(evento.target.value)}
                maxLength={254}
                placeholder="nombre@escuela.cl"
                className={CAMPO}
              />
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm font-medium">
            Nombre
            <input
              autoFocus={Boolean(usuario)}
              required
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              maxLength={120}
              className={CAMPO}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Rol
            <select value={rol} onChange={(evento) => setRol(evento.target.value)} disabled={esPropio} className={CAMPO}>
              {roles.map((r) => (
                <option key={r.codigo} value={r.codigo}>
                  {r.nombre}
                </option>
              ))}
            </select>
            {esPropio && <span className="text-xs font-normal text-secundario">No puedes cambiar tu propio rol.</span>}
          </label>

          {porCursos && (
            <fieldset>
              <legend className="text-sm font-medium">Cursos asignados</legend>
              <p className="text-xs text-secundario">Solo verá y cargará datos de estos cursos.</p>
              {cursos.length === 0 ? (
                <p className="mt-2 text-sm text-secundario">No hay cursos creados este año.</p>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {cursos.map((curso) => (
                    <label
                      key={curso.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-tinta/15 px-2.5 py-2 text-sm has-[:checked]:border-verde-texto has-[:checked]:bg-italia-verde/10 dark:border-white/15"
                    >
                      <input
                        type="checkbox"
                        checked={cursoIds.includes(curso.id)}
                        onChange={() => alternarCurso(curso.id)}
                        className="accent-verde-texto"
                      />
                      {curso.nombre}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          {usuario && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={activo}
                onChange={(evento) => setActivo(evento.target.checked)}
                disabled={esPropio}
                className="mt-0.5 accent-verde-texto"
              />
              <span>
                <span className="font-medium">Puede iniciar sesión</span>
                <span className="block text-xs text-secundario">
                  {esPropio
                    ? 'No puedes desactivar tu propia cuenta.'
                    : 'Desactivar le quita el acceso sin borrar su historial.'}
                </span>
              </span>
            </label>
          )}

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
              {enviando ? 'Guardando…' : usuario ? 'Guardar' : 'Agregar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}