
import { pedir } from './cliente'
import type { Alcance, Permiso } from './types'

export interface UsuarioAdmin {
  _id: string
  correo: string
  nombre: string
  rol: string
  cursoIds: string[]
  activo: boolean
  ultimoAcceso: string | null
  creadoEn: string
}

export interface Rol {
  _id: string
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

export function listarUsuarios() {
  return pedir<UsuarioAdmin[]>('/usuarios')
}

export function listarRoles() {
  return pedir<Rol[]>('/usuarios/roles')
}

export function crearUsuario(datos: DatosUsuario & { correo: string }) {
  return pedir<UsuarioAdmin>('/usuarios', { method: 'POST', body: JSON.stringify(datos) })
}

export function actualizarUsuario(id: string, datos: Partial<DatosUsuario>) {
  return pedir<UsuarioAdmin>(`/usuarios/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(datos),
  })
}