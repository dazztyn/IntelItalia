import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { MotorAlertasService } from './../src/alertas/motor-alertas.service';
import { Alumno } from './../src/alumnos/alumno.schema';
import { AlumnosService } from './../src/alumnos/alumnos.service';
import { AppModule } from './../src/app.module';
import type { SolicitudAutorizada } from './../src/comun/autorizacion';
import { configurarApp } from './../src/configurar-app';
import { CursosService } from './../src/cursos/cursos.service';
import { CLIENTE_REDIS_SALUD } from './../src/salud/salud.service';
import { crearAsistenciaFicticia } from './../src/semilla/asistencia-ficticia';
import { SemillaModule } from './../src/semilla/semilla.module';
import { SemillaService } from './../src/semilla/semilla.service';
import { UsuariosService } from './../src/usuarios/usuarios.service';

interface Resumen {
  totalAlumnos: number;
  asistenciaPromedio: number | null;
  conteo?: Record<string, number>;
}
interface Dashboard extends Resumen {
  anio: number;
  porCurso: Array<Resumen & { id: string; nombre: string }>;
}

// Corre contra MongoDB en memoria (test/entorno-global.ts) con datos FICTICIOS.
describe('Dashboard (e2e)', () => {
  const ANIO = 2026;
  /** Días presentes de 20: un alumno en cada semáforo (90, 85, 50 y 45%). */
  const PRESENTES = [18, 17, 10, 9];
  let app: INestApplication<App>;
  let directoraId: string;
  let docenteId: string;
  let terceroId: string;
  let ids: string[];
  let alumnosDeTercero: number;
  let cursosDelAnio: number;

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
    await app.get(MotorAlertasService).asegurarReglasIniciales();

    const cursos = app.get(CursosService);
    cursosDelAnio = (await cursos.listarPorAnio(ANIO)).length;
    const tercero = await cursos.resolverCurso(ANIO, '3');
    if (tercero.estado !== 'encontrado') throw new Error('sin 3°');
    terceroId = String(tercero.curso._id);
    const alumnos = await app
      .get(AlumnosService)
      .listarPorCurso(tercero.curso._id, ANIO);
    alumnosDeTercero = alumnos.length;
    ids = alumnos.slice(0, 4).map((alumno) => String(alumno._id));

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
          cursoIds: [tercero.curso._id],
        })
      )._id,
    );

    const archivo = await crearAsistenciaFicticia({
      curso: '3° Básico A',
      mes: 'SEPTIEMBRE',
      anio: String(ANIO),
      filas: PRESENTES.map((dias, i) => ({
        nombre: [
          alumnos[i].apellidoPaterno,
          alumnos[i].apellidoMaterno,
          alumnos[i].nombres,
        ]
          .filter(Boolean)
          .join(' ')
          .toUpperCase(),
        presentes: dias,
        ausentes: 20 - dias,
      })),
    });
    const carga = await request(app.getHttpServer())
      .post('/api/cargas')
      .set('x-usuario-prueba', directoraId)
      .attach('archivo', archivo, 'asistencia-3a.pdf')
      .field('fuente', 'miAulaAsistencia')
      .expect(201);
    expect(carga.body).toMatchObject({ estado: 'completada' });
  });

  afterAll(async () => {
    // La auditoría es asíncrona: que la última termine antes de cerrar la base.
    await new Promise((resolver) => setTimeout(resolver, 200));
    await app?.close();
  });

  const pedir = (ruta: string, usuarioId: string) =>
    request(app.getHttpServer()).get(ruta).set('x-usuario-prueba', usuarioId);
  const dashboard = async (usuarioId = directoraId) =>
    (await pedir(`/api/dashboard?anio=${ANIO}`, usuarioId).expect(200))
      .body as Dashboard;
  const conUnoPorColor = (total: number) => ({
    verde: 1,
    amarillo: 1,
    naranjo: 1,
    rojo: 1,
    sinDatos: total - 4,
  });

  it('cuenta el total y cada curso', async () => {
    const datos = await dashboard();
    const total = datos.porCurso.reduce((suma, c) => suma + c.totalAlumnos, 0);

    expect(datos).toMatchObject({
      anio: ANIO,
      totalAlumnos: total,
      asistenciaPromedio: 67.5,
      conteo: conUnoPorColor(total),
    });
    expect(datos.porCurso).toHaveLength(cursosDelAnio);
    expect(datos.porCurso.find((c) => c.id === terceroId)).toEqual({
      id: terceroId,
      nombre: '3° Básico',
      totalAlumnos: alumnosDeTercero,
      asistenciaPromedio: 67.5,
      conteo: conUnoPorColor(alumnosDeTercero),
    });
    const otro = datos.porCurso.find((c) => c.id !== terceroId)!;
    expect(otro.asistenciaPromedio).toBeNull();
    expect(otro.conteo).toEqual({
      verde: 0,
      amarillo: 0,
      naranjo: 0,
      rojo: 0,
      sinDatos: otro.totalAlumnos,
    });
  });

  it('un docente solo ve su curso', async () => {
    const datos = await dashboard(docenteId);

    expect(datos.porCurso.map((c) => c.id)).toEqual([terceroId]);
    expect(datos.totalAlumnos).toBe(alumnosDeTercero);
    expect(datos.conteo).toEqual(conUnoPorColor(alumnosDeTercero));
  });

  it('sin alertas.ver no trae ningún conteo', async () => {
    await app
      .get(UsuariosService)
      .actualizarPermisosRol('docente', ['alumnos.ver']);

    const datos = await dashboard(docenteId);

    expect(datos.asistenciaPromedio).toBe(67.5);
    expect(datos).not.toHaveProperty('conteo');
    expect(datos.porCurso[0]).not.toHaveProperty('conteo');
  });

  it('no cuenta el estado de un alumno retirado', async () => {
    await app
      .get<Model<Alumno>>(getModelToken(Alumno.name))
      .updateOne(
        { _id: new Types.ObjectId(ids[3]) },
        { $set: { 'matriculas.0.estado': 'retirada' } },
      );

    const datos = await dashboard();
    const tercero = datos.porCurso.find((c) => c.id === terceroId)!;

    expect(tercero).toMatchObject({
      totalAlumnos: alumnosDeTercero - 1,
      asistenciaPromedio: 75,
    });
    expect(tercero.conteo!.rojo).toBe(0);
  });

  it('usa el año actual por defecto y valida el año y la sesión', async () => {
    const respuesta = await pedir('/api/dashboard', directoraId).expect(200);
    expect(respuesta.body).toMatchObject({ anio: new Date().getFullYear() });

    await pedir('/api/dashboard?anio=abc', directoraId).expect(400);
    await request(app.getHttpServer()).get('/api/dashboard').expect(401);
  });
});
