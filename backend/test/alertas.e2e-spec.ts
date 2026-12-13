import { INestApplication, Logger } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { MotorAlertasService } from './../src/alertas/motor-alertas.service';
import { Alerta } from './../src/alertas/schemas/alerta.schema';
import { EstadoAlumno } from './../src/alertas/schemas/estado-alumno.schema';
import { ReglaAlerta } from './../src/alertas/schemas/regla-alerta.schema';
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

/** Cuerpo de la respuesta, sin el `any` de supertest. */
const cuerpo = (respuesta: { body: unknown }) =>
  respuesta.body as Record<string, unknown>;

// Corre contra MongoDB en memoria (test/entorno-global.ts) con datos FICTICIOS.
describe('Alertas de asistencia (e2e)', () => {
  const ANIO = 2026;
  /** Días presentes de 20: un alumno en cada categoría. */
  const PRESENTES = [18, 17, 10, 9];
  let app: INestApplication<App>;
  let directoraId: string;
  let docenteId: string;
  let terceroId: Types.ObjectId;
  let cuartoId: string;
  /** Ids de los cuatro alumnos con asistencia, en el orden de `PRESENTES`. */
  let ids: string[];
  let nombres: string[];
  let totalAlumnos: number;
  let motor: MotorAlertasService;
  let alertas: Model<Alerta>;
  let estados: Model<EstadoAlumno>;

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
    motor = app.get(MotorAlertasService);
    await motor.asegurarReglasIniciales();
    alertas = app.get<Model<Alerta>>(getModelToken(Alerta.name));
    estados = app.get<Model<EstadoAlumno>>(getModelToken(EstadoAlumno.name));

    const cursos = app.get(CursosService);
    const cursoDe = async (nivel: '3' | '4') => {
      const resultado = await cursos.resolverCurso(ANIO, nivel);
      if (resultado.estado !== 'encontrado') throw new Error(`sin ${nivel}°`);
      return resultado.curso;
    };
    terceroId = (await cursoDe('3'))._id;
    cuartoId = String((await cursoDe('4'))._id);
    const alumnos = await app
      .get(AlumnosService)
      .listarPorCurso(terceroId, ANIO);
    totalAlumnos = alumnos.length;
    ids = alumnos.slice(0, 4).map((alumno) => String(alumno._id));
    nombres = alumnos
      .slice(0, 4)
      .map((alumno) =>
        [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres]
          .filter(Boolean)
          .join(' ')
          .toUpperCase(),
      );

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
          cursoIds: [terceroId],
        })
      )._id,
    );
  });

  afterAll(async () => {
    // La auditoría es asíncrona: que la última termine antes de cerrar la base.
    await new Promise((resolver) => setTimeout(resolver, 200));
    await app?.close();
  });

  const cargarAsistencia = async (presentes: number[]) => {
    const archivo = await crearAsistenciaFicticia({
      curso: '3° Básico A',
      mes: 'SEPTIEMBRE',
      anio: String(ANIO),
      filas: presentes.map((dias, i) => ({
        nombre: nombres[i],
        presentes: dias,
        ausentes: 20 - dias,
      })),
    });
    const respuesta = await request(app.getHttpServer())
      .post('/api/cargas')
      .set('x-usuario-prueba', directoraId)
      .attach('archivo', archivo, 'asistencia-3a.pdf')
      .field('fuente', 'miAulaAsistencia')
      .expect(201);
    expect(respuesta.body).toMatchObject({ estado: 'completada' });
  };

  const pedir = (ruta: string, usuarioId: string) =>
    request(app.getHttpServer()).get(ruta).set('x-usuario-prueba', usuarioId);
  const ficha = async (alumnoId: string, usuarioId = directoraId) =>
    cuerpo(await pedir(`/api/alumnos/${alumnoId}`, usuarioId).expect(200));
  const resumen = async (usuarioId = directoraId) =>
    cuerpo(
      await pedir(`/api/cursos/${String(terceroId)}/resumen`, usuarioId).expect(
        200,
      ),
    ) as {
      curso: unknown;
      alumnos: Array<Record<string, unknown>>;
      conteo?: Record<string, number>;
    };
  const semaforos = async () =>
    Promise.all(
      ids.map(
        async (id) =>
          (await estados.findOne({ alumnoId: new Types.ObjectId(id) }).lean())
            ?.semaforo,
      ),
    );
  const alertaDe = (indice: number) =>
    alertas.findOne({ alumnoId: new Types.ObjectId(ids[indice]) }).lean();

  it('sin datos, el semáforo es null y no verde', async () => {
    await motor.recalcularAnio(ANIO);

    expect(await alertas.countDocuments()).toBe(0);
    expect(await estados.countDocuments({ semaforo: null })).toBe(
      await estados.countDocuments(),
    );
    expect((await resumen()).conteo).toEqual({
      verde: 0,
      amarillo: 0,
      naranjo: 0,
      rojo: 0,
      sinDatos: totalAlumnos,
    });
  });

  it('recalcula el curso al confirmar la carga', async () => {
    await cargarAsistencia(PRESENTES);

    expect(await semaforos()).toEqual(['verde', 'amarillo', 'naranjo', 'rojo']);
    expect(await alertas.countDocuments()).toBe(3);
    expect(await alertaDe(0)).toBeNull();
    expect(await alertaDe(3)).toMatchObject({
      anio: ANIO,
      tipo: 'asistencia',
      area: null,
      severidad: 'critica',
      estado: 'activa',
    });
    expect(
      await estados.findOne({ alumnoId: new Types.ObjectId(ids[1]) }).lean(),
    ).toMatchObject({
      cursoId: terceroId,
      categoriaAsistencia: 'reiterada',
      porcentajeAsistencia: 85,
      periodoAsistencia: '2026-S2',
    });
  });

  it('la ficha trae semáforo, alertas y asistencia', async () => {
    const datos = await ficha(ids[3]);

    expect(datos).toMatchObject({
      semaforo: 'rojo',
      asistencia: [
        {
          periodo: '2026-S2',
          diasPresente: 9,
          diasTrabajados: 20,
          porcentaje: 45,
          categoria: 'critica',
        },
      ],
      alertas: [
        {
          tipo: 'asistencia',
          area: null,
          severidad: 'critica',
          estado: 'activa',
          detalle: { periodo: '2026-S2', porcentaje: 45, hasta: 50 },
        },
      ],
    });
    expect((datos.alertas as unknown[])[0]).toHaveProperty('id');
    expect((datos.alertas as unknown[])[0]).toHaveProperty('fechaDeteccion');
  });

  it('el resumen cuenta el curso, con alcance y 404', async () => {
    const datos = await resumen(docenteId);

    expect(datos.curso).toEqual({
      id: String(terceroId),
      nombre: '3° Básico',
      anio: ANIO,
    });
    expect(datos.alumnos).toHaveLength(totalAlumnos);
    expect(datos.alumnos.find((a) => a.id === ids[2])).toMatchObject({
      porcentajeAsistencia: 50,
      categoriaAsistencia: 'grave',
      periodoAsistencia: '2026-S2',
      semaforo: 'naranjo',
      alertasActivas: 1,
    });
    expect(datos.alumnos[0]).not.toHaveProperty('nombreNormalizado');
    expect(datos.conteo).toEqual({
      verde: 1,
      amarillo: 1,
      naranjo: 1,
      rojo: 1,
      sinDatos: totalAlumnos - 4,
    });

    await pedir(`/api/cursos/${cuartoId}/resumen`, docenteId).expect(403);
    const inexistente = `/api/cursos/${String(new Types.ObjectId())}/resumen`;
    await pedir(inexistente, docenteId).expect(403);
    await pedir(inexistente, directoraId).expect(404);
  });

  it('sin alertas.ver no muestra semáforo ni alertas', async () => {
    const usuarios = app.get(UsuariosService);
    await usuarios.actualizarPermisosRol('docente', ['alumnos.ver']);

    const datos = await ficha(ids[3], docenteId);
    expect(datos).toHaveProperty('asistencia');
    expect(datos).not.toHaveProperty('semaforo');
    expect(datos).not.toHaveProperty('alertas');

    const curso = await resumen(docenteId);
    expect(curso).not.toHaveProperty('conteo');
    expect(curso.alumnos[0]).toHaveProperty('porcentajeAsistencia');
    expect(curso.alumnos[0]).not.toHaveProperty('semaforo');
    expect(curso.alumnos[0]).not.toHaveProperty('alertasActivas');
  });

  it('al volver a cargar actualiza o cierra las alertas', async () => {
    await alertas.updateOne(
      { alumnoId: new Types.ObjectId(ids[2]) },
      { estado: 'enSeguimiento' },
    );
    const antes = await alertaDe(2);

    // El tercero empeora y el cuarto mejora.
    await cargarAsistencia([18, 17, 9, 20]);

    expect(await semaforos()).toEqual(['verde', 'amarillo', 'rojo', 'verde']);
    expect(await alertas.countDocuments()).toBe(3);
    expect(await alertaDe(2)).toMatchObject({
      estado: 'enSeguimiento',
      severidad: 'critica',
      fechaDeteccion: antes!.fechaDeteccion,
    });
    const cerrada = await alertaDe(3);
    expect(cerrada).toMatchObject({
      estado: 'cerrada',
      cerradaPor: null,
      comentarioCierre: 'Cerrada automáticamente: dejó de cumplirse',
    });
    expect(cerrada!.cerradaEn).toBeInstanceOf(Date);
    expect((await ficha(ids[3])).alertas).toEqual([]);
  });

  it('usa los umbrales de la regla guardada, sin pisarlos al iniciar', async () => {
    const reglas = app.get<Model<ReglaAlerta>>(getModelToken(ReglaAlerta.name));
    await reglas.updateOne(
      { codigo: 'asistencia' },
      {
        $set: {
          'parametros.rangos.0.desde': 95,
          'parametros.rangos.1.hasta': 95,
        },
      },
    );
    await motor.asegurarReglasIniciales();
    await motor.recalcularCurso(terceroId, ANIO);

    // 90% era "esperado".
    expect((await semaforos())[0]).toBe('amarillo');
    expect((await ficha(ids[0])).asistencia).toMatchObject([
      { porcentaje: 90, categoria: 'reiterada' },
    ]);
  });

  it('un error al recalcular no hace fallar la carga', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest
      .spyOn(motor, 'recalcularCurso')
      .mockRejectedValueOnce(new Error('falla simulada'));

    await cargarAsistencia(PRESENTES);

    expect(log).toHaveBeenCalledWith(
      `No se pudieron recalcular las alertas del curso ${String(terceroId)}`,
    );
    jest.restoreAllMocks();
  });
});
