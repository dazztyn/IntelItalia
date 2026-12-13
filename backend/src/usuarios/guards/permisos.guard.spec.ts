import {
  Controller,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import { EVENTO_AUDITORIA_ACCESO } from '../../comun/auditoria';
import {
  Publica,
  RequierePermisos,
  SoloAutenticado,
  SolicitudAutorizada,
  UsuarioAutorizado,
} from '../../comun/autorizacion';
import { UsuariosService } from '../usuarios.service';
import { PermisosGuard } from './permisos.guard';

@Controller('usuarios')
class ControladorDePrueba {
  @Publica()
  salud() {}

  @RequierePermisos('cargas.notas')
  subirNotas() {}

  @RequierePermisos('usuarios.gestionar')
  gestionarUsuarios() {}

  @SoloAutenticado()
  perfil() {}

  sinDecorador() {}
}

function contexto(
  metodo: keyof ControladorDePrueba,
  solicitud: SolicitudAutorizada,
): ExecutionContext {
  return {
    // eslint-disable-next-line @typescript-eslint/unbound-method
    getHandler: () => ControladorDePrueba.prototype[metodo],
    getClass: () => ControladorDePrueba,
    switchToHttp: () => ({ getRequest: () => solicitud }),
  } as unknown as ExecutionContext;
}

describe('PermisosGuard', () => {
  const docente: UsuarioAutorizado = {
    id: new Types.ObjectId(),
    correo: 'docente.ficticio@ejemplo.cl',
    nombre: 'Docente Ficticio',
    rol: 'docente',
    alcance: 'cursosAsignados',
    permisos: ['cargas.notas', 'cargas.asistencia', 'observaciones.crear'],
    cursoIds: [new Types.ObjectId()],
  };
  const obtenerUsuarioAutorizado = jest.fn<
    Promise<UsuarioAutorizado | null>,
    [string]
  >();
  const eventos = { emit: jest.fn() };
  const guard = new PermisosGuard(
    new Reflector(),
    { obtenerUsuarioAutorizado } as unknown as UsuariosService,
    eventos as unknown as EventEmitter2,
  );
  const conSesion = () =>
    ({
      sesion: { usuarioId: String(docente.id) },
      ip: '127.0.0.1',
    }) as SolicitudAutorizada;

  beforeEach(() => {
    obtenerUsuarioAutorizado.mockReset().mockResolvedValue(docente);
    eventos.emit.mockReset();
  });

  it('deja pasar una ruta pública sin sesión', async () => {
    const solicitud = {} as SolicitudAutorizada;

    await expect(guard.canActivate(contexto('salud', solicitud))).resolves.toBe(
      true,
    );
    expect(obtenerUsuarioAutorizado).not.toHaveBeenCalled();
    expect(eventos.emit).not.toHaveBeenCalled();
  });

  it('responde 401 sin sesión', async () => {
    await expect(
      guard.canActivate(contexto('subirNotas', {} as SolicitudAutorizada)),
    ).rejects.toThrow(UnauthorizedException);
    expect(eventos.emit).not.toHaveBeenCalled();
  });

  it('responde 401 si el usuario no existe o está inactivo', async () => {
    obtenerUsuarioAutorizado.mockResolvedValue(null);

    await expect(
      guard.canActivate(contexto('subirNotas', conSesion())),
    ).rejects.toThrow(UnauthorizedException);
    expect(eventos.emit).not.toHaveBeenCalled();
  });

  it('responde 403 y audita si el rol no tiene el permiso', async () => {
    await expect(
      guard.canActivate(contexto('gestionarUsuarios', conSesion())),
    ).rejects.toThrow(ForbiddenException);

    expect(eventos.emit).toHaveBeenCalledWith(
      EVENTO_AUDITORIA_ACCESO,
      expect.objectContaining({
        usuarioId: docente.id,
        accion: 'accesoDenegado',
        recurso: 'usuarios',
        ip: '127.0.0.1',
      }),
    );
  });

  it('responde 403 y audita en una ruta sin @RequierePermisos', async () => {
    await expect(
      guard.canActivate(contexto('sinDecorador', conSesion())),
    ).rejects.toThrow(ForbiddenException);

    expect(eventos.emit).toHaveBeenCalledWith(
      EVENTO_AUDITORIA_ACCESO,
      expect.objectContaining({
        usuarioId: docente.id,
        accion: 'accesoDenegado',
        recurso: 'usuarios',
      }),
    );
  });

  it('con @SoloAutenticado basta la sesión, sin permisos', async () => {
    await expect(
      guard.canActivate(contexto('perfil', conSesion())),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(contexto('perfil', {} as SolicitudAutorizada)),
    ).rejects.toThrow(UnauthorizedException);
    expect(eventos.emit).not.toHaveBeenCalled();
  });

  it('con el permiso deja pasar y deja el usuario en la solicitud', async () => {
    const solicitud = conSesion();

    await expect(
      guard.canActivate(contexto('subirNotas', solicitud)),
    ).resolves.toBe(true);
    expect(obtenerUsuarioAutorizado).toHaveBeenCalledWith(String(docente.id));
    expect(solicitud.usuario).toBe(docente);
    expect(eventos.emit).not.toHaveBeenCalled();
  });
});
