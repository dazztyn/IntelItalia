import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { AlumnosService } from './../src/alumnos/alumnos.service';
import { AppModule } from './../src/app.module';
import { RegistroAuditoria } from './../src/auditoria/schemas/registro-auditoria.schema';
import type { SolicitudAutorizada } from './../src/comun/autorizacion';
import { configurarApp } from './../src/configurar-app';
import { CursosService } from './../src/cursos/cursos.service';
import { CLIENTE_REDIS_SALUD } from './../src/salud/salud.service';
import { SemillaModule } from './../src/semilla/semilla.module';
import { SemillaService } from './../src/semilla/semilla.service';
import { ROLES_INICIALES } from './../src/usuarios/permisos';
import { UsuariosService } from './../src/usuarios/usuarios.service';

// Ingreso manual y corrección de alumnos, con datos ficticios en MongoDB en memoria.
// Los RUT son válidos (módulo 11) pero inventados.
describe('Ingreso y corrección de alumnos (e2e)', () => {
  const ANIO = 2026;
  const RUT_NUEVO = '11111111-1';
  const RUT_OTRO = '22222222-2';
  let app: INestApplication<App>;
  let directoraId: string;
  let docenteId: string;
  let tercero: Types.ObjectId;
  let cuarto: Types.ObjectId;
  let alumnoNuevoId: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule, SemillaModule],
    })
      .overrideProvider(CLIENTE_REDIS_SALUD)
      .useValue({ ping: jest.fn(), quit: jest.fn().mockResolvedValue('OK') })
      .compile();

    app = modulo.createNestApplication();
    // Solo en el test: simula la sesión que llena el login.
    app.use((solicitud: Request, _respuesta: Response, next: NextFunction) => {
      const usuarioId = solicitud.header('x-usuario-prueba');
      if (usuarioId) (solicitud as SolicitudAutorizada).sesion = { usuarioId };
      next();
    });
    configurarApp(app);
    await app.init();

    const conexion = app.get<Connection>(getConnectionToken());
    await conexion.dropDatabase();
    for (const modelo of Object.values(conexion.models)) {
      await modelo.syncIndexes();
    }
    await app.get(SemillaService).ejecutar(ANIO);

    const cursos = app.get(CursosService);
    const idDe = async (nivel: '3' | '4') => {
      const resultado = await cursos.resolverCurso(ANIO, nivel);
      if (resultado.estado !== 'encontrado') throw new Error(`sin ${nivel}°`);
      return resultado.curso._id;
    };
    tercero = await idDe('3');
    cuarto = await idDe('4');

    const usuarios = app.get(UsuariosService);
    await usuarios.asegurarRolesIniciales();
    directoraId = String(
      (
        await usuarios.crear({
          correo: 'directora.ficticia@ejemplo.cl',
          nombre: 'Directora Ficticia',
          rol: 'directora',
        })
      )._id,
    );
    docenteId = String(
      (
        await usuarios.crear({
          correo: 'docente.ficticio@ejemplo.cl',
          nombre: 'Docente Ficticio',
          rol: 'docente',
          cursoIds: [tercero],
        })
      )._id,
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  const ingresar = (
    cursoId: Types.ObjectId,
    cuerpo: object,
    usuarioId: string,
  ) =>
    request(app.getHttpServer())
      .post(`/api/cursos/${String(cursoId)}/alumnos`)
      .set('x-usuario-prueba', usuarioId)
      .send(cuerpo);
  const corregir = (id: string, cuerpo: object, usuarioId: string) =>
    request(app.getHttpServer())
      .patch(`/api/alumnos/${id}`)
      .set('x-usuario-prueba', usuarioId)
      .send(cuerpo);
  const nuevo = {
    rut: '11.111.111-1',
    nombres: 'Tomasa',
    apellidoPaterno: 'Ficticia',
    apellidoMaterno: 'Inventada',
  };

  describe('POST /api/cursos/:id/alumnos', () => {
    it('la directora ingresa a un alumno nuevo y aparece en el listado', async () => {
      const { body } = (await ingresar(tercero, nuevo, directoraId).expect(
        201,
      )) as { body: { id: string } };

      expect(body).toEqual({
        id: expect.any(String) as unknown,
        rut: RUT_NUEVO,
        ipe: null,
        nombres: 'Tomasa',
        apellidoPaterno: 'Ficticia',
        apellidoMaterno: 'Inventada',
        existente: false,
      });
      alumnoNuevoId = body.id;

      const listado = await request(app.getHttpServer())
        .get(`/api/cursos/${String(tercero)}/alumnos`)
        .set('x-usuario-prueba', directoraId)
        .expect(200);
      expect(listado.body).toContainEqual(
        expect.objectContaining({ id: alumnoNuevoId }),
      );
    });

    it('responde 409 si el alumno ya está matriculado', async () => {
      await ingresar(tercero, nuevo, directoraId).expect(409);
      await ingresar(cuarto, nuevo, directoraId).expect(409);
    });

    it('valida el cuerpo y el curso', async () => {
      await ingresar(
        tercero,
        { ...nuevo, rut: '11111111-2' },
        directoraId,
      ).expect(400);
      await ingresar(tercero, { ...nuevo, rut: undefined }, directoraId).expect(
        400,
      );
      await ingresar(tercero, { ...nuevo, nombres: '' }, directoraId).expect(
        400,
      );
      await ingresar(tercero, { ...nuevo, curso: 'x' }, directoraId).expect(
        400,
      );
      await ingresar(new Types.ObjectId(), nuevo, directoraId).expect(404);
    });

    it('el docente no tiene el permiso por defecto', async () => {
      await ingresar(tercero, { ...nuevo, rut: RUT_OTRO }, docenteId).expect(
        403,
      );
    });
  });

  describe('PATCH /api/alumnos/:id', () => {
    it('corrige el nombre y recalcula la clave para identificarlo', async () => {
      const { body } = (await corregir(
        alumnoNuevoId,
        { nombres: 'Tomasa Josefa' },
        directoraId,
      ).expect(200)) as { body: unknown };

      expect(body).toEqual(
        expect.objectContaining({
          id: alumnoNuevoId,
          nombres: 'Tomasa Josefa',
        }),
      );
      const encontrados = await app
        .get(AlumnosService)
        .buscarPorNombreEnCurso(
          'Ficticia Inventada Tomasa Josefa',
          tercero,
          ANIO,
        );
      expect(encontrados.map((a) => String(a._id))).toEqual([alumnoNuevoId]);
    });

    it('rechaza dejarlo sin RUT ni IPE, un RUT repetido y un cuerpo vacío', async () => {
      const otro = await ingresar(
        cuarto,
        { ...nuevo, rut: RUT_OTRO },
        directoraId,
      ).expect(201);

      await corregir(alumnoNuevoId, { rut: null }, directoraId).expect(400);
      await corregir(
        (otro.body as { id: string }).id,
        { rut: RUT_NUEVO },
        directoraId,
      ).expect(409);
      await corregir(alumnoNuevoId, {}, directoraId).expect(400);
      await corregir(
        String(new Types.ObjectId()),
        { nombres: 'X' },
        directoraId,
      ).expect(404);
    });
  });

  describe('con el permiso dado al rol docente', () => {
    beforeAll(async () => {
      const docente = ROLES_INICIALES.find((rol) => rol.codigo === 'docente')!;
      await app
        .get(UsuariosService)
        .actualizarPermisosRol('docente', [
          ...docente.permisos,
          'alumnos.gestionar',
        ]);
    });

    it('solo ingresa y corrige en sus cursos', async () => {
      await ingresar(
        tercero,
        { ...nuevo, rut: undefined, ipe: 'IPE-FICTICIO-1' },
        docenteId,
      ).expect(201);
      await ingresar(
        cuarto,
        { ...nuevo, rut: undefined, ipe: 'IPE-FICTICIO-2' },
        docenteId,
      ).expect(403);

      await corregir(
        alumnoNuevoId,
        { apellidoMaterno: null },
        docenteId,
      ).expect(200);
      const deCuarto = await app.get(AlumnosService).buscarPorRut(RUT_OTRO);
      await corregir(
        String(deCuarto!._id),
        { nombres: 'Otra' },
        docenteId,
      ).expect(403);
    });
  });

  it('registra en la auditoría el ingreso y la corrección, sin datos personales', async () => {
    const auditoria = app.get<Model<RegistroAuditoria>>(
      getModelToken(RegistroAuditoria.name),
    );
    const filtro = {
      alumnoId: new Types.ObjectId(alumnoNuevoId),
      accion: { $in: ['alumno.ingresar', 'alumno.corregir'] },
    };
    // El registro es asíncrono (evento): se espera a que aparezca.
    for (let intento = 0; intento < 20; intento++) {
      if ((await auditoria.countDocuments(filtro)) >= 3) break;
      await new Promise((resolver) => setTimeout(resolver, 50));
    }

    const registros = await auditoria.find(filtro).lean();
    expect(registros.map((r) => r.accion).sort()).toEqual([
      'alumno.corregir',
      'alumno.corregir',
      'alumno.ingresar',
    ]);
    const texto = JSON.stringify(registros);
    expect(texto).not.toContain('11111111');
    expect(texto).not.toContain('Tomasa');
  });
});
