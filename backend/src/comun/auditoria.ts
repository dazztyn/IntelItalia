import { Types } from 'mongoose';

export const EVENTO_AUDITORIA_ACCESO = 'auditoria.acceso';

export const ACCIONES_AUDITORIA = [
  'inicioSesion',
  'cierreSesion',
  'accesoDenegado',
  'ficha.ver',
  'carga.crear',
  'alumno.ingresar',
  'alumno.corregir',
  'usuario.crear',
  'usuario.actualizar',
  'rol.actualizarPermisos',
] as const;

export type AccionAuditoria = (typeof ACCIONES_AUDITORIA)[number];

export const RECURSOS_AUDITORIA = [
  'sesion',
  'alumnos',
  'cargas',
  'cursos',
  'usuarios',
  'roles',
  'auditoria',
  'api',
] as const;

export type RecursoAuditoria = (typeof RECURSOS_AUDITORIA)[number];

export function esRecursoAuditoria(valor: string): valor is RecursoAuditoria {
  return (RECURSOS_AUDITORIA as readonly string[]).includes(valor);
}

export interface NuevoRegistroAuditoria {
  usuarioId?: Types.ObjectId | string | null;
  accion: AccionAuditoria;
  recurso: RecursoAuditoria;
  recursoId?: string | null;
  alumnoId?: Types.ObjectId | string | null;
  ip: string;
  fecha?: Date;
}
