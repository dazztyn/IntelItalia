import { useState } from 'react'
import type { UsuarioAdmin } from '../api/usuarios'
import { ModalUsuario } from '../components/usuarios/ModalUsuario'
import { useCursos, useRoles, useUsuarios } from '../hooks/consultas'
import { useSesion } from '../hooks/useSession'

const fecha = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })

export function AdministrarUsuarios() {
  const { usuario: actual } = useSesion()
  const usuarios = useUsuarios()
  const roles = useRoles()
  const cursos = useCursos()
  const [busqueda, setBusqueda] = useState('')
  const [modal, setModal] = useState<{ usuario: UsuarioAdmin | null } | null>(null)

  const nombreRol = (codigo: string) => roles.data?.find((r) => r.codigo === codigo)?.nombre ?? codigo
  const alcanceRol = (codigo: string) => roles.data?.find((r) => r.codigo === codigo)?.alcance
  const nombreCurso = new Map((cursos.data ?? []).map((c) => [c.id, c.nombre]))

  function cursosDe(usuario: UsuarioAdmin): string {
    if (alcanceRol(usuario.rol) === 'escuela') return 'Toda la escuela'
    if (usuario.cursoIds.length === 0) return 'Sin cursos asignados'
    const nombres = usuario.cursoIds.map((id) => nombreCurso.get(id)).filter(Boolean)
    const deOtrosAnios = usuario.cursoIds.length - nombres.length
    return [nombres.join(', '), deOtrosAnios > 0 ? `${deOtrosAnios} de otros años` : null].filter(Boolean).join(' · ')
  }

  const texto = busqueda.trim().toLowerCase()
  const filtrados = (usuarios.data ?? []).filter(
    (u) => !texto || u.nombre.toLowerCase().includes(texto) || u.correo.includes(texto),
  )

  function contenido() {
    if (usuarios.isPending || roles.isPending) return <p className="p-6 text-sm text-secundario">Cargando usuarios…</p>
    if (usuarios.isError || roles.isError) {
      return <p className="p-6 text-sm text-secundario">No pudimos cargar los usuarios. Intenta recargar la página.</p>
    }
    if (filtrados.length === 0) {
      return <p className="p-6 text-sm text-secundario">{texto ? 'Ningún usuario coincide con la búsqueda.' : 'No hay usuarios.'}</p>
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-linear-to-br from-verde-fondo to-green-900 text-white">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Nombre</th>
              <th scope="col" className="px-4 py-3 font-semibold">Correo</th>
              <th scope="col" className="px-4 py-3 font-semibold">Rol</th>
              <th scope="col" className="px-4 py-3 font-semibold">Cursos</th>
              <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
              <th scope="col" className="px-4 py-3 font-semibold">Último acceso</th>
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-tinta/10 dark:divide-white/10">
            {filtrados.map((u) => {
              const esPropio = u._id === actual?.id
              return (
                <tr key={u._id} className={u.activo ? '' : 'text-secundario'}>
                  <td className="px-4 py-3 font-medium">
                    {u.nombre}
                    {esPropio && (
                      <span className="ml-2 rounded-full bg-italia-verde/15 px-2 py-0.5 text-xs font-semibold text-verde-texto dark:text-emerald-300">
                        Tú
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{u.correo}</td>
                  <td className="whitespace-nowrap px-4 py-3">{nombreRol(u.rol)}</td>
                  <td className="px-4 py-3">{cursosDe(u)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.activo ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {u.ultimoAcceso ? fecha.format(new Date(u.ultimoAcceso)) : 'Nunca'}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setModal({ usuario: u })}
                      aria-label={`Editar a ${u.nombre}`}
                      className="rounded-md border border-tinta/15 px-3 py-1.5 text-xs font-semibold hover:bg-italia-verde/10 dark:border-white/15"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Administrar usuarios</h1>
          <p className="text-sm text-secundario">Solo los correos de esta lista pueden iniciar sesión en la plataforma.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Buscar
            <input
              type="search"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Nombre o correo"
              className="w-56 rounded-md border border-tinta/20 bg-white px-3 py-2 dark:border-white/20 dark:bg-noche"
            />
          </label>
          <button
            type="button"
            onClick={() => setModal({ usuario: null })}
            disabled={!roles.data}
            className="inline-flex items-center gap-2 rounded-md bg-verde-texto px-4 py-2 font-semibold text-white hover:bg-green-900 disabled:opacity-60"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4">
              <path d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
            </svg>
            Agregar usuario
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-clip rounded-xl border border-tinta/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
        {contenido()}
      </div>

      <ModalUsuario
        abierto={modal !== null}
        usuario={modal?.usuario ?? null}
        esPropio={modal?.usuario?._id === actual?.id}
        roles={roles.data ?? []}
        cursos={cursos.data ?? []}
        alCerrar={() => setModal(null)}
      />
    </div>
  )
}