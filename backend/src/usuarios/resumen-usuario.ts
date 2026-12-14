import type { RolDocument } from './schemas/rol.schema';
import type { UsuarioDocument } from './schemas/usuario.schema';

/** Respuesta HTTP de usuario: mapeo explícito sin `_id` ni metadatos de Mongoose. */
export function resumenUsuario(usuario: UsuarioDocument) {
  return {
    id: String(usuario._id),
    correo: usuario.correo,
    nombre: usuario.nombre,
    rol: usuario.rol,
    cursoIds: usuario.cursoIds.map(String),
    activo: usuario.activo,
    ultimoAcceso: usuario.ultimoAcceso,
  };
}

/** Respuesta HTTP de rol: mapeo explícito sin `_id` ni metadatos de Mongoose. */
export function resumenRol(rol: RolDocument) {
  return {
    codigo: rol.codigo,
    nombre: rol.nombre,
    jerarquia: rol.jerarquia,
    alcance: rol.alcance,
    permisos: rol.permisos,
  };
}
