import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import {
  EVENTO_AUDITORIA_ACCESO,
  type NuevoRegistroAuditoria,
} from '../comun/auditoria';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import { CachePuerto } from '../comun/cache/cache.puerto';
import { ErrorRegistroDuplicado } from '../comun/errores-persistencia';
import { VariablesEntorno } from '../configuracion/validacion';
import {
  DatosActualizarUsuario,
  DatosCrearUsuario,
} from './interfaces/datos-usuario.interface';
import { Permiso, ROLES_INICIALES } from './permisos';
import { RolesRepository } from './repositorios/roles.repository';
import { UsuariosRepository } from './repositorios/usuarios.repository';
import { Rol, RolDocument } from './schemas/rol.schema';
import { UsuarioDocument } from './schemas/usuario.schema';

type RolEnCache = Pick<Rol, 'codigo' | 'alcance' | 'permisos'>;

const TTL_CACHE_ROL_SEGUNDOS = 300;
const claveCacheRol = (codigo: string) => `rol:${codigo}`;

@Injectable()
export class UsuariosService implements OnModuleInit {
  constructor(
    private readonly usuariosRepo: UsuariosRepository,
    private readonly rolesRepo: RolesRepository,
    private readonly configuracion: ConfigService<VariablesEntorno, true>,
    private readonly eventos: EventEmitter2,
    @Optional() private readonly cache?: CachePuerto,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.asegurarRolesIniciales();

    const correoDirectora = this.configuracion.get('CORREO_DIRECTORA_INICIAL', {
      infer: true,
    });
    if (correoDirectora) {
      await this.usuariosRepo.asegurarDirectoraInicial(correoDirectora);
    }
  }

  async asegurarRolesIniciales(): Promise<number> {
    const creados =
      await this.rolesRepo.asegurarRolesIniciales(ROLES_INICIALES);
    if (this.cache) {
      await Promise.all(
        ROLES_INICIALES.map((rol) =>
          this.cache!.eliminar(claveCacheRol(rol.codigo)),
        ),
      );
    }
    return creados;
  }

  crear(datos: DatosCrearUsuario): Promise<UsuarioDocument> {
    return this.usuariosRepo.crear(datos);
  }

  async registrarEnListaBlanca(
    datos: DatosCrearUsuario,
    usuarioActualId?: Types.ObjectId,
    ip = 'desconocida',
  ): Promise<UsuarioDocument> {
    const rol = await this.rolesRepo.buscarPorCodigo(datos.rol);
    if (!rol) {
      throw new BadRequestException(`El rol '${datos.rol}' no existe`);
    }

    const existente = await this.usuariosRepo.buscarPorCorreo(datos.correo);
    if (existente) {
      throw new ConflictException(
        'Ya existe un usuario registrado con ese correo',
      );
    }

    let creado: UsuarioDocument;
    try {
      creado = await this.usuariosRepo.crear(datos);
    } catch (error) {
      if (error instanceof ErrorRegistroDuplicado) {
        throw new ConflictException(
          'Ya existe un usuario registrado con ese correo',
        );
      }
      throw error;
    }

    this.auditar({
      usuarioId: usuarioActualId ?? null,
      accion: 'usuario.crear',
      recurso: 'usuarios',
      recursoId: String(creado._id),
      ip,
    });
    return creado;
  }

  listarUsuarios(): Promise<UsuarioDocument[]> {
    return this.usuariosRepo.listarTodos();
  }

  listarRoles(): Promise<RolDocument[]> {
    return this.rolesRepo.listarTodos();
  }

  async actualizarUsuario(
    id: string,
    datos: DatosActualizarUsuario,
    usuarioActualId?: Types.ObjectId,
    ip = 'desconocida',
  ): Promise<UsuarioDocument> {
    if (datos.rol) {
      const rol = await this.rolesRepo.buscarPorCodigo(datos.rol);
      if (!rol) {
        throw new BadRequestException(`El rol '${datos.rol}' no existe`);
      }
    }

    if (
      datos.activo === false &&
      usuarioActualId &&
      String(usuarioActualId) === id
    ) {
      throw new BadRequestException(
        'No puede desactivar su propia cuenta de usuario',
      );
    }

    if (datos.rol && usuarioActualId && String(usuarioActualId) === id) {
      throw new BadRequestException('No puede cambiar su propio rol');
    }

    const actualizado = await this.usuariosRepo.actualizar(id, datos);
    if (!actualizado) {
      throw new NotFoundException('El usuario no existe');
    }

    this.auditar({
      usuarioId: usuarioActualId ?? null,
      accion: 'usuario.actualizar',
      recurso: 'usuarios',
      recursoId: String(actualizado._id),
      ip,
    });
    return actualizado;
  }

  async actualizarPermisosRol(
    codigo: string,
    permisos: Permiso[],
    usuarioActualId?: Types.ObjectId,
    ip = 'desconocida',
  ): Promise<RolDocument> {
    if (codigo === 'directora' && !permisos.includes('usuarios.gestionar')) {
      throw new BadRequestException(
        'El rol de Directora no puede perder el permiso usuarios.gestionar',
      );
    }

    const rol = await this.rolesRepo.actualizarPermisos(codigo, permisos);
    if (!rol) {
      throw new NotFoundException(`El rol '${codigo}' no existe`);
    }

    await this.cache?.eliminar(claveCacheRol(rol.codigo));

    this.auditar({
      usuarioId: usuarioActualId ?? null,
      accion: 'rol.actualizarPermisos',
      recurso: 'roles',
      recursoId: rol.codigo,
      ip,
    });
    return rol;
  }

  async obtenerUsuarioAutorizado(
    usuarioId: string,
  ): Promise<UsuarioAutorizado | null> {
    const usuario = await this.usuariosRepo.buscarActivoPorId(usuarioId);
    return this.armarUsuarioAutorizado(usuario);
  }

  async obtenerUsuarioAutorizadoPorCorreo(
    correo: string,
  ): Promise<UsuarioAutorizado | null> {
    const usuario = await this.usuariosRepo.buscarPorCorreo(correo);
    return this.armarUsuarioAutorizado(usuario);
  }

  async registrarUltimoAcceso(id: string, fecha: Date): Promise<void> {
    await this.usuariosRepo.registrarUltimoAcceso(id, fecha);
  }

  private async armarUsuarioAutorizado(
    usuario: UsuarioDocument | null,
  ): Promise<UsuarioAutorizado | null> {
    if (!usuario || !usuario.activo) return null;

    const rol = await this.obtenerRolParaAutorizacion(usuario.rol);
    if (!rol) return null;

    return {
      id: usuario._id,
      correo: usuario.correo,
      nombre: usuario.nombre,
      rol: rol.codigo,
      alcance: rol.alcance,
      permisos: rol.permisos,
      cursoIds: usuario.cursoIds,
    };
  }

  private async obtenerRolParaAutorizacion(
    codigo: string,
  ): Promise<RolEnCache | null> {
    const clave = claveCacheRol(codigo);
    const cacheado = await this.cache?.obtener<RolEnCache>(clave);
    if (cacheado) return cacheado;

    const rol = await this.rolesRepo.buscarPorCodigo(codigo);
    if (!rol) return null;

    const resumen: RolEnCache = {
      codigo: rol.codigo,
      alcance: rol.alcance,
      permisos: rol.permisos,
    };
    await this.cache?.guardar(clave, resumen, TTL_CACHE_ROL_SEGUNDOS);
    return resumen;
  }

  private auditar(datos: Omit<NuevoRegistroAuditoria, 'fecha'>): void {
    const registro: NuevoRegistroAuditoria = {
      ...datos,
      fecha: new Date(),
    };
    this.eventos.emit(EVENTO_AUDITORIA_ACCESO, registro);
  }
}
