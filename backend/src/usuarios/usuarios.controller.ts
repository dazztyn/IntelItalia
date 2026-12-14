import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Types } from 'mongoose';
import {
  RequierePermisos,
  UsuarioActual,
  type UsuarioAutorizado,
} from '../comun/autorizacion';
import { ActualizarPermisosRolDto } from './dto/actualizar-permisos-rol.dto';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { resumenRol, resumenUsuario } from './resumen-usuario';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  @RequierePermisos('usuarios.gestionar')
  async listarUsuarios() {
    const usuarios = await this.usuariosService.listarUsuarios();
    return usuarios.map(resumenUsuario);
  }

  @Post()
  @RequierePermisos('usuarios.gestionar')
  async crearUsuario(
    @Body() dto: CrearUsuarioDto,
    @Req() peticion: Request,
    @UsuarioActual() usuarioActual?: UsuarioAutorizado,
  ) {
    const creado = await this.usuariosService.registrarEnListaBlanca(
      {
        correo: dto.correo,
        nombre: dto.nombre,
        rol: dto.rol,
        cursoIds: dto.cursoIds?.map((id) => new Types.ObjectId(id)),
        activo: dto.activo,
      },
      usuarioActual?.id,
      peticion.ip || 'desconocida',
    );
    return resumenUsuario(creado);
  }

  @Patch(':id')
  @RequierePermisos('usuarios.gestionar')
  async actualizarUsuario(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: ActualizarUsuarioDto,
    @Req() peticion: Request,
    @UsuarioActual() usuarioActual?: UsuarioAutorizado,
  ) {
    const actualizado = await this.usuariosService.actualizarUsuario(
      String(id),
      {
        nombre: dto.nombre,
        rol: dto.rol,
        cursoIds: dto.cursoIds?.map((cursoId) => new Types.ObjectId(cursoId)),
        activo: dto.activo,
      },
      usuarioActual?.id,
      peticion.ip || 'desconocida',
    );
    return resumenUsuario(actualizado);
  }

  @Get('roles')
  @RequierePermisos('usuarios.gestionar')
  async listarRoles() {
    const roles = await this.usuariosService.listarRoles();
    return roles.map(resumenRol);
  }

  @Patch('roles/:codigo/permisos')
  @RequierePermisos('usuarios.gestionar')
  async actualizarPermisosRol(
    @Param('codigo') codigo: string,
    @Body() dto: ActualizarPermisosRolDto,
    @Req() peticion: Request,
    @UsuarioActual() usuarioActual?: UsuarioAutorizado,
  ) {
    const rol = await this.usuariosService.actualizarPermisosRol(
      codigo,
      dto.permisos,
      usuarioActual?.id,
      peticion.ip || 'desconocida',
    );
    return resumenRol(rol);
  }
}
