import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Alumno } from './../src/alumnos/alumno.schema';
import { AppModule } from './../src/app.module';
import type { SolicitudAutorizada } from './../src/comun/autorizacion';
import { calcularDigitoVerificador } from './../src/comun/rut';
import { configurarApp } from './../src/configurar-app';
import { CursosService } from './../src/cursos/cursos.service';
import { CLIENTE_REDIS_SALUD } from './../src/salud/salud.service';
import type { FilaNominaFicticia } from './../src/semilla/interfaces/opciones-nomina-ficticia.interface';
import { crearNominaFicticia } from './../src/semilla/nomina-ficticia';
import { UsuariosService } from './../src/usuarios/usuarios.service';

interface Vista {
  curso: { nombre: string };
  anio: number;
  momento: string;
  filas: Array<{
    estado: string;
    alumnoId: string | null;
    mensaje?: string;
    resultados: Record<string, unknown>;
  }>;
}
interface Carga {
  fuente: string;
  estado: string;
  filasTotales: number;
  filasOk: number;
  errores: Array<{ fila: number; campo: string; mensaje: string }>;
}

/** Cuerpo de la respuesta, sin el `any` de supertest. */
const cuerpo = <T>(respuesta: { body: unknown }): T => respuesta.body as T;

/** RUN o IPE ficticio con dígito verificador válido. */
const run = (numero: number) =>
  `${numero}-${calcularDigitoVerificador(String(numero))}`;

const fila = (
  numero: number,
  nombre: string,
  extra: Partial<FilaNominaFicticia> = {},
): FilaNominaFicticia => ({
  run: run(numero),
  nombre,
  edad: 8,
  fechaIngreso: '01/03/2026',
  comuna: 'COQUIMBO',
  ...extra,
});

const nomina = (nivel: number, filas: FilaNominaFicticia[]) =>
  crearNominaFicticia({
    curso: `110 Enseñanza Básica ${nivel}° básico A`,
    filas,
  });

// Corre contra MongoDB en memoria (test/entorno-global.ts) con datos FICTICIOS:
// los PDF se arman en el test.
describe('Carga de la nómina del SIGE (e2e)', () => {
  const ANIO = 2026;
  let app: INestApplication<App>;
  let alumnos: Model<Alumno>;
  let directoraId: string;
  let docenteId: string;
  let terceroId: Types.ObjectId;
  let tercero: Buffer;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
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
    alumnos = app.get<Model<Alumno>>(getModelToken(Alumno.name));

    // Cursos sin alumnos: los crea la nómina.
    const cursos = app.get(CursosService);
    await cursos.prepararAnio(ANIO);
    const resultado = await cursos.resolverCurso(ANIO, '3');
    if (resultado.estado !== 'encontrado') throw new Error('sin 3°');
    terceroId = resultado.curso._id;

    tercero = await nomina(3, [
      fila(11_000_001, 'PRUEBA UNO ANA'),
      // Un IPE, y llega a mitad de año.
      fila(100_000_002, 'PRUEBA DOS BENITO', { fechaIngreso: '08/04/2026' }),
      fila(11_000_003, 'PRUEBA TRES CARLA', {
        observacion: 'RET. 10/07/2026',
      }),
    ]);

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
    await app?.close();
  });

  const subir = (
    ruta: string,
    contenido: Buffer,
    usuarioId = directoraId,
    anio?: number,
  ) => {
    let peticion = request(app.getHttpServer())
      .post(ruta)
      .set('x-usuario-prueba', usuarioId)
      .attach('archivo', contenido, 'nomina.pdf')
      .field('fuente', 'nominaSige');
    if (anio) peticion = peticion.field('anio', String(anio));
    return peticion;
  };
  const vistaPrevia = async (contenido: Buffer) =>
    cuerpo<Vista>(
      await subir('/api/cargas/vista-previa', contenido).expect(200),
    );
  const confirmar = async (contenido: Buffer) =>
    cuerpo<Carga>(await subir('/api/cargas', contenido).expect(201));

  it('la vista previa de un curso nuevo no guarda nada', async () => {
    const vista = await vistaPrevia(tercero);

    expect(vista).toMatchObject({
      curso: { nombre: '3° Básico' },
      anio: ANIO,
      momento: 'nomina',
    });
    expect(vista.filas.map((f) => f.estado)).toEqual([
      'nuevo',
      'nuevo',
      'nuevo',
    ]);
    expect(vista.filas[1].resultados).toEqual({
      accion: 'crear',
      rut: null,
      ipe: run(100_000_002),
      apellidoPaterno: 'PRUEBA',
      apellidoMaterno: 'DOS',
      nombres: 'BENITO',
      fechaIngreso: '2026-04-08',
      fechaRetiro: null,
      nombreDistinto: false,
    });
    expect(await alumnos.countDocuments()).toBe(0);
  });

  it('al confirmar crea y matricula, con las fechas y el retiro', async () => {
    expect(await confirmar(tercero)).toMatchObject({
      estado: 'completada',
      filasTotales: 3,
      filasOk: 3,
      errores: [],
    });

    const retirado = await alumnos.findOne({ rut: run(11_000_003) }).lean();
    expect(retirado?.matriculas).toEqual([
      {
        anio: ANIO,
        cursoId: terceroId,
        estado: 'retirada',
        fechaIngreso: new Date('2026-03-01'),
        fechaRetiro: new Date('2026-07-10'),
      },
    ]);
    const conIpe = await alumnos.findOne({ ipe: run(100_000_002) }).lean();
    expect(conIpe).toMatchObject({
      rut: null,
      nombres: 'BENITO',
      matriculas: [{ estado: 'activa', fechaRetiro: null }],
    });

    const listado = await request(app.getHttpServer())
      .get(`/api/cursos/${String(terceroId)}/alumnos`)
      .set('x-usuario-prueba', directoraId)
      .expect(200);
    expect(listado.body).toHaveLength(2);
  });

  it('subir el mismo archivo de nuevo no cambia ni duplica nada', async () => {
    const vista = await vistaPrevia(tercero);
    expect(vista.filas.map((f) => f.resultados.accion)).toEqual([
      'sinCambios',
      'sinCambios',
      'sinCambios',
    ]);

    expect(await confirmar(tercero)).toMatchObject({
      estado: 'completada',
      filasOk: 0,
      errores: [],
    });
    expect(await alumnos.countDocuments()).toBe(3);
  });

  it('un alumno activo en otro curso es error de fila y no se toca', async () => {
    const cuarto = await nomina(4, [
      fila(11_000_001, 'PRUEBA UNO ANA'),
      fila(11_000_004, 'PRUEBA CUATRO DIEGO'),
    ]);
    const antes = await alumnos.findOne({ rut: run(11_000_001) }).lean();

    const vista = await vistaPrevia(cuarto);
    expect(vista.filas.map((f) => f.estado)).toEqual(['error', 'nuevo']);
    expect(vista.filas[0].alumnoId).toBe(String(antes?._id));

    const carga = await confirmar(cuarto);
    expect(carga).toMatchObject({
      estado: 'completadaConErrores',
      filasOk: 1,
      errores: [{ fila: 1, campo: 'alumno' }],
    });
    expect(carga.errores[0].mensaje).toContain('otro curso');
    expect(
      (await alumnos.findOne({ rut: run(11_000_001) }).lean())?.matriculas,
    ).toEqual(antes?.matriculas);
  });

  it('responde 403 sin alumnos.gestionar', async () => {
    await subir('/api/cargas/vista-previa', tercero, docenteId).expect(403);
    await subir('/api/cargas', tercero, docenteId).expect(403);
  });

  it('responde 400 si el año no se puede deducir o no coincide', async () => {
    const dosAnios = await nomina(3, [
      fila(11_000_001, 'PRUEBA UNO ANA'),
      fila(11_000_005, 'PRUEBA CINCO ELSA', { fechaIngreso: '01/03/2025' }),
    ]);
    await subir('/api/cargas/vista-previa', dosAnios).expect(400);
    await subir('/api/cargas/vista-previa', dosAnios, directoraId, ANIO).expect(
      200,
    );
    await subir('/api/cargas/vista-previa', tercero, directoraId, 2025).expect(
      400,
    );
  });

  it('deja la carga en el historial', async () => {
    const historial = cuerpo<Carga[]>(
      await request(app.getHttpServer())
        .get('/api/cargas')
        .set('x-usuario-prueba', directoraId)
        .expect(200),
    );

    expect(historial).toHaveLength(3);
    expect(historial.every((c) => c.fuente === 'nominaSige')).toBe(true);
  });
});
