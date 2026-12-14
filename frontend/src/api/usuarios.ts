import { pedir } from './cliente'
import type { Alcance, Permiso } from './types'

export interface UsuarioAdmin {
  id: string
  correo: string
  nombre: string
  rol: string
  cursoIds: string[]
  activo: boolean
  ultimoAcceso: string | null
}

export interface Rol {
  codigo: string
  nombre: string
  jerarquia: number
  alcance: Alcance
  permisos: Permiso[]
}

export interface DatosUsuario {
  nombre: string
  rol: string
  cursoIds: string[]
  activo: boolean
}

/**
 * master todavía responde con `_id` (documento de Mongo); el refactor del backend responde `id`.
 * Se aceptan ambos para que el panel funcione antes y después del merge.
 * Cuando el refactor esté en master, esto puede volver a ser `pedir<UsuarioAdmin>` directo.
 */
type UsuarioRecibido = Omit<UsuarioAdmin, 'id'> & { id?: string; _id?: string }

function normalizar(usuario: UsuarioRecibido): UsuarioAdmin {
  return { ...usuario, id: usuario.id ?? usuario._id ?? '' }
}

export async function listarUsuarios() {
  const usuarios = await pedir<UsuarioRecibido[]>('/usuarios')
  return usuarios.map(normalizar)
}

export function listarRoles() {
  return pedir<Rol[]>('/usuarios/roles')
}

export async function crearUsuario(datos: DatosUsuario & { correo: string }) {
  return normalizar(await pedir<UsuarioRecibido>('/usuarios', { method: 'POST', body: JSON.stringify(datos) }))
}

export async function actualizarUsuario(id: string, datos: Partial<DatosUsuario>) {
  const actualizado = await pedir<UsuarioRecibido>(`/usuarios/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(datos),
  })
  return normalizar(actualizado)
}