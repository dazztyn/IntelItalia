import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { AlumnosService } from './../src/alumnos/alumnos.service';
import { MotorAlertasService } from './../src/alertas/motor-alertas.service';
import { AppModule } from './../src/app.module';
import { Asistencia } from './../src/asistencias/schemas/asistencia.schema';
import { RegistroAuditoria } from './../src/auditoria/schemas/registro-auditoria.schema';
import type { SolicitudAutorizada } from './../src/comun/autorizacion';
import { configurarApp } from './../src/configurar-app';
import { CursosService } from './../src/cursos/cursos.service';
import { EvaluacionesService } from './../src/evaluaciones/evaluaciones.service';
import { ResultadoEvaluacion } from './../src/evaluaciones/schemas/resultado-evaluacion.schema';
import { TipoEvaluacion } from './../src/evaluaciones/schemas/tipo-evaluacion.schema';
import { CLIENTE_REDIS_SALUD } from './../src/salud/salud.service';
import { SemillaModule } from './../src/semilla/semilla.module';
import { SemillaService } from './../src/semilla/semilla.service';
import { UsuariosService } from './../src/usuarios/usuarios.service';
import { crearDiaFicticio } from './../src/semilla/dia-ficticio';
import { crearAsistenciaFicticia } from './../src/semilla/asistencia-ficticia';
import { crearLetrappsFicticio } from './../src/semilla/letrapps-ficticio';

interface Fila {
  fila: number;
  estado: string;
  alumnoId: string | null;
  candidatos: Array<{ id: string }>;
  porAlias?: boolean;
  resultados: Record<string, unknown> | null;
  porcentajesPorEje: Record<string, number> | null;
  porcentajeLogro: number | null;
}
interface Carga {
  id: string;
  cursoId: string;
  estado: string;
  filasTotales: number;
  filasOk: number;
  errores: Array<{ fila: number; mensaje: string }>;
}

/** Cuerpo de la respuesta, sin el `any` de supertest. */
const cuerpo = (respuesta: { body: unknown }): unknown => respuesta.body;

// Corre contra MongoDB en memoria (test/entorno-global.ts) con datos FICTICIOS:
// el archivo DIA se arma en el test con nombres de la semilla.
describe('Carga del DIA (e2e)', () => {
  const ANIO = 2026;
  let app: INestApplication<App>;
  let directoraId: string;
  let docenteId: string;
  let archivo: Buffer;
  let alumnoDeCuarto: string;
  let alumnoSinCoincidencia: string;
  let resultados: Model<ResultadoEvaluacion>;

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
    await app.get(EvaluacionesService).asegurarTiposIniciales();
    // Para que Letrapps genere su alerta al confirmar.
    await app.get(MotorAlertasService).asegurarReglasIniciales();
    resultados = app.get<Model<ResultadoEvaluacion>>(
      getModelToken(ResultadoEvaluacion.name),
    );

    // Alumnos ficticios de 3° y 4° básico.
    const cursos = app.get(CursosService);
    const alumnos = app.get(AlumnosService);
    const cursoDe = async (nivel: '3' | '4') => {
      const resultado = await cursos.resolverCurso(ANIO, nivel);
      if (resultado.estado !== 'encontrado') throw new Error(`sin ${nivel}°`);
      return resultado.curso;
    };
    const tercero = await cursoDe('3');
    const [a, b, c, d] = await alumnos.listarPorCurso(tercero._id, ANIO);
    alumnoSinCoincidencia = String(d._id);
    alumnoDeCuarto = String(
      (await alumnos.listarPorCurso((await cursoDe('4'))._id, ANIO))[0]._id,
    );
    // Un homónimo de `c` en el mismo curso, para el caso ambiguo.
    await alumnos.crear({
      ipe: 'IPE-HOMONIMO-1',
      nombres: c.nombres,
      apellidoPaterno: c.apellidoPaterno,
      apellidoMaterno: c.apellidoMaterno,
      matriculas: [{ anio: ANIO, cursoId: tercero._id }],
    });

    // Como lo escribe el DIA: APELLIDOS NOMBRES, en mayúsculas.
    const comoDia = (alumno: typeof a) =>
      [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres]
        .filter(Boolean)
        .join(' ')
        .toUpperCase();
    archivo = await crearDiaFicticio({
      curso: '3 A',
      filas: [
        [1, comoDia(a), '55,5', '70', '20'], // 14: encontrado
        // 15: otro orden y sin tildes, igual se encuentra
        [
          2,
          `${b.nombres} ${b.apellidoPaterno} ${b.apellidoMaterno ?? ''}`
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, ''),
          10,
          20,
          30,
        ],
        [3, comoDia(c), 40, 50, 60], // 16: ambiguo (homónimo)
        [4, 'NOMBRE QUE NO EXISTE', 80, 80, 80], // 17: noEncontrado
        [5, comoDia(d), null, null, null], // 18: sin resultado (no rindió)
      ],
    });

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
          cursoIds: [tercero._id],
        })
      )._id,
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  const subir = (
    ruta: string,
    usuarioId: string | null,
    campos: Record<string, string> = {},
    contenido: Buffer = archivo,
    nombre = 'dia-3a-lectura.xlsx',
  ) => {
    let peticion = request(app.getHttpServer())
      .post(ruta)
      .attach('archivo', contenido, nombre)
      .field('fuente', campos.fuente ?? 'dia')
      .field('momento', campos.momento ?? 'diagnostico');
    if (campos.resoluciones) {
      peticion = peticion.field('resoluciones', campos.resoluciones);
    }
    return usuarioId ? peticion.set('x-usuario-prueba', usuarioId) : peticion;
  };

  describe('POST /api/cargas/vista-previa', () => {
    it('identifica a cada alumno sin guardar nada', async () => {
      const body = cuerpo(
        await subir('/api/cargas/vista-previa', directoraId).expect(200),
      );
      const vista = body as {
        curso: { nombre: string };
        anio: number;
        area: string;
        filas: Fila[];
      };

      expect(vista).toMatchObject({
        curso: { nombre: '3° Básico' },
        anio: ANIO,
        area: 'lenguaje',
      });
      expect(vista.filas.map((f) => f.estado)).toEqual([
        'encontrado',
        'encontrado',
        'ambiguo',
        'noEncontrado',
        'sinResultado',
      ]);
      expect(vista.filas[2].candidatos).toHaveLength(2);
      expect(await resultados.countDocuments()).toBe(0);
    });

    it('responde 401 sin sesión y 403 sin el permiso cargas.evaluaciones', async () => {
      await subir('/api/cargas/vista-previa', null).expect(401);
      await subir('/api/cargas/vista-previa', docenteId).expect(403);
    });

    it('rechaza archivos, fuentes y momentos inválidos', async () => {
      await subir(
        '/api/cargas/vista-previa',
        directoraId,
        {},
        Buffer.from('x'),
        'notas.csv',
      ).expect(400);
      const xls = await subir(
        '/api/cargas/vista-previa',
        directoraId,
        {},
        Buffer.from('x'),
        'dia-3a-lectura.xls',
      ).expect(400);
      expect(cuerpo(xls)).toMatchObject({
        message:
          'El archivo es .xls (formato antiguo): ábralo en Excel y guárdelo como .xlsx',
      });
      await subir(
        '/api/cargas/vista-previa',
        directoraId,
        {},
        Buffer.from('x'),
      ).expect(400);
      await subir('/api/cargas/vista-previa', directoraId, {
        fuente: 'miAulaNotas',
      }).expect(400);
      await subir('/api/cargas/vista-previa', directoraId, {
        momento: 'final',
      }).expect(400);
    });
  });

  describe('POST /api/cargas', () => {
    it('sin resolver las filas dudosas, guarda las identificadas y marca errores', async () => {
      const body = cuerpo(await subir('/api/cargas', directoraId).expect(201));
      const carga = body as Carga;

      expect(carga).toMatchObject({
        estado: 'completadaConErrores',
        filasTotales: 5,
        filasOk: 2,
      });
      expect(carga.errores.map((e) => e.fila)).toEqual([16, 17]);
      expect(await resultados.countDocuments()).toBe(2);
    });

    it('con las filas resueltas guarda todo y no duplica lo ya cargado', async () => {
      const vista = cuerpo(
        await subir('/api/cargas/vista-previa', directoraId).expect(200),
      );
      const filas = (vista as { filas: Fila[] }).filas;
      const resoluciones = JSON.stringify({
        16: filas[2].candidatos[0].id,
        17: alumnoSinCoincidencia,
      });

      const body = cuerpo(
        await subir('/api/cargas', directoraId, {
          resoluciones,
        }).expect(201),
      );

      expect(body).toMatchObject({
        estado: 'completada',
        filasOk: 4,
        errores: [],
      });
      expect(await resultados.countDocuments()).toBe(4);
      const guardado = await resultados
        .findOne({ alumnoId: new Types.ObjectId(filas[0].alumnoId!) })
        .lean();
      expect(guardado).toMatchObject({
        anio: ANIO,
        momento: 'diagnostico',
        area: 'lenguaje',
        nivelNormalizado: null,
        resultados: {
          porcentajesPorEje: {
            localizar: 55.5,
            interpretarRelacionar: 70,
            reflexionar: 20,
          },
          porcentajeLogro: 48.5,
        },
      });
    });

    it('no acepta un alumno de otro curso ni resoluciones mal formadas', async () => {
      const body = cuerpo(
        await subir('/api/cargas', directoraId, {
          resoluciones: JSON.stringify({ 16: null, 17: alumnoDeCuarto }),
        }).expect(201),
      );

      expect((body as Carga).errores).toEqual([
        {
          fila: 17,
          campo: 'nombre',
          mensaje: 'El alumno elegido no está matriculado en el curso',
        },
      ]);
      await subir('/api/cargas', directoraId, {
        resoluciones: '{"16": "no-es-un-id"}',
      }).expect(400);
    });
  });

  describe('GET /api/cargas', () => {
    it('lista el historial y muestra el detalle con errores', async () => {
      const historial = cuerpo(
        await request(app.getHttpServer())
          .get('/api/cargas')
          .set('x-usuario-prueba', directoraId)
          .expect(200),
      );
      const cargas = historial as Carga[];
      expect(cargas).toHaveLength(3);
      expect(cargas[0]).not.toHaveProperty('errores');

      const conErrores = cargas.find(
        (c) => c.estado === 'completadaConErrores',
      )!;
      const detalle = cuerpo(
        await request(app.getHttpServer())
          .get(`/api/cargas/${conErrores.id}`)
          .set('x-usuario-prueba', directoraId)
          .expect(200),
      );
      expect((detalle as Carga).errores.length).toBeGreaterThan(0);
    });

    it('registra cada carga en la auditoría', async () => {
      const auditoria = app.get<Model<RegistroAuditoria>>(
        getModelToken(RegistroAuditoria.name),
      );
      // El registro es asíncrono (evento): se espera a que aparezca.
      let registros = 0;
      for (let intento = 0; intento < 20 && registros < 3; intento++) {
        registros = await auditoria.countDocuments({ accion: 'carga.crear' });
        if (registros < 3) await new Promise((r) => setTimeout(r, 50));
      }
      expect(registros).toBe(3);
    });
  });

  // Van al final: dependen de lo que resolvieron los tests de arriba (filas 16 y 17).
  describe('alias de nombres', () => {
    const vistaPrevia = async (contenido?: Buffer, usuarioId = directoraId) =>
      (
        cuerpo(
          await subir(
            '/api/cargas/vista-previa',
            usuarioId,
            {},
            contenido,
          ).expect(200),
        ) as { filas: Fila[] }
      ).filas;
    let archivoCuarto: Buffer;

    beforeAll(async () => {
      archivoCuarto = await crearDiaFicticio({
        curso: '4 A',
        filas: [[1, 'NOMBRE QUE NO EXISTE', 80, 80, 80]],
      });
    });

    it('recuerda lo que se resolvió en una carga anterior', async () => {
      const filas = await vistaPrevia();

      expect(filas.map((f) => [f.estado, f.porAlias ?? false])).toEqual([
        ['encontrado', false],
        ['encontrado', false],
        ['encontrado', true], // 16: antes ambiguo
        ['encontrado', true], // 17: antes noEncontrado
        ['sinResultado', false],
      ]);
      expect(filas[3].alumnoId).toBe(alumnoSinCoincidencia);

      // Sin resoluciones: ya no hay nada que preguntar.
      const carga = cuerpo(await subir('/api/cargas', directoraId).expect(201));
      expect(carga).toMatchObject({ estado: 'completada', errores: [] });
    });

    it('entrega `resultados` y mantiene los campos del DIA', async () => {
      const [fila] = await vistaPrevia();

      expect(fila.resultados).toEqual({
        porcentajesPorEje: fila.porcentajesPorEje,
        porcentajeLogro: fila.porcentajeLogro,
      });
      expect(fila.porcentajeLogro).toBe(48.5);
    });

    it('no usa el alias en otro curso ni lo crea al descartar una fila', async () => {
      expect((await vistaPrevia(archivoCuarto))[0].estado).toBe('noEncontrado');

      await subir(
        '/api/cargas',
        directoraId,
        { resoluciones: JSON.stringify({ 14: null }) },
        archivoCuarto,
      ).expect(201);

      expect((await vistaPrevia(archivoCuarto))[0].estado).toBe('noEncontrado');
    });

    it('con el permiso, un docente solo carga y consulta sus cursos', async () => {
      await app
        .get(UsuariosService)
        .actualizarPermisosRol('docente', ['cargas.evaluaciones']);

      await vistaPrevia(archivo, docenteId);
      await subir(
        '/api/cargas/vista-previa',
        docenteId,
        {},
        archivoCuarto,
      ).expect(403);

      const pedir = (ruta: string, usuarioId: string) =>
        request(app.getHttpServer())
          .get(ruta)
          .set('x-usuario-prueba', usuarioId);
      const todas = cuerpo(
        await pedir('/api/cargas', directoraId).expect(200),
      ) as Carga[];
      const delDocente = cuerpo(
        await pedir('/api/cargas', docenteId).expect(200),
      ) as Carga[];
      const deCuarto = todas.find(
        (carga) => !delDocente.some((suya) => suya.id === carga.id),
      );

      expect(delDocente.length).toBeGreaterThan(0);
      expect(new Set(delDocente.map((carga) => carga.cursoId)).size).toBe(1);
      expect(deCuarto).toBeDefined();
      await pedir(`/api/cargas/${deCuarto!.id}`, docenteId).expect(403);
    });
  });

  describe('asistencia de Mi Aula', () => {
    let asistencia: Buffer;
    let asistenciaCuarto: Buffer;
    let alumnoA: string;
    let asistencias: Model<Asistencia>;

    // Sin `momento`: el mes viene en el archivo.
    const subirAsistencia = (
      ruta: string,
      usuarioId: string,
      contenido: Buffer = asistencia,
      nombre = 'asistencia-3a-septiembre.pdf',
    ) =>
      request(app.getHttpServer())
        .post(ruta)
        .set('x-usuario-prueba', usuarioId)
        .attach('archivo', contenido, nombre)
        .field('fuente', 'miAulaAsistencia');

    beforeAll(async () => {
      asistencias = app.get<Model<Asistencia>>(getModelToken(Asistencia.name));
      const cursos = app.get(CursosService);
      const alumnos = app.get(AlumnosService);
      const tercero = await cursos.resolverCurso(ANIO, '3');
      if (tercero.estado !== 'encontrado') throw new Error('sin 3°');
      const [a, b] = await alumnos.listarPorCurso(tercero.curso._id, ANIO);
      alumnoA = String(a._id);
      const comoMiAula = (alumno: typeof a) =>
        [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres]
          .filter(Boolean)
          .join(' ')
          .toUpperCase();

      asistencia = await crearAsistenciaFicticia({
        curso: '3° Básico A',
        mes: 'SEPTIEMBRE',
        anio: String(ANIO),
        filas: [
          { nombre: comoMiAula(a), presentes: 15, ausentes: 2 },
          { nombre: comoMiAula(b), presentes: 17, ausentes: 0 },
          { nombre: 'ALUMNO SIN MATRICULA', presentes: 0, ausentes: 0 },
          { nombre: 'NOMBRE QUE NO EXISTE', presentes: 10, ausentes: 7 },
        ],
      });
      asistenciaCuarto = await crearAsistenciaFicticia({
        curso: '4° Básico A',
        filas: [{ nombre: 'ALGUIEN DE CUARTO', presentes: 16, ausentes: 1 }],
      });
      await app
        .get(UsuariosService)
        .actualizarPermisosRol('docente', ['cargas.asistencia']);
    });

    it('la vista previa trae el mes y los días de cada alumno', async () => {
      const vista = cuerpo(
        await subirAsistencia('/api/cargas/vista-previa', directoraId).expect(
          200,
        ),
      ) as { area: string | null; momento: string; filas: Fila[] };

      expect(vista).toMatchObject({ area: null, momento: '2026-09' });
      expect(vista.filas.map((f) => f.estado)).toEqual([
        'encontrado',
        'encontrado',
        'sinResultado',
        'noEncontrado',
      ]);
      expect(vista.filas[0].resultados).toEqual({
        periodo: '2026-09',
        diasPresente: 15,
        diasTrabajados: 17,
        porcentaje: 88.2,
      });
      expect(await asistencias.countDocuments()).toBe(0);
    });

    it('guarda la asistencia del mes y no la duplica al volver a cargar', async () => {
      const carga = cuerpo(
        await subirAsistencia('/api/cargas', directoraId).expect(201),
      ) as Carga & { momento: string; area: string | null };

      expect(carga).toMatchObject({
        estado: 'completadaConErrores',
        momento: '2026-09',
        area: null,
        filasTotales: 4,
        filasOk: 2,
      });
      expect(await asistencias.countDocuments()).toBe(2);
      expect(
        await asistencias.findOne({ alumnoId: alumnoA }).lean(),
      ).toMatchObject({
        periodo: '2026-09',
        diasPresente: 15,
        diasTrabajados: 17,
        porcentaje: 88.2,
        cargaId: new Types.ObjectId(carga.id),
      });

      await subirAsistencia('/api/cargas', directoraId).expect(201);
      expect(await asistencias.countDocuments()).toBe(2);
    });

    it('rechaza otra extensión y un archivo que no es el informe', async () => {
      await subirAsistencia(
        '/api/cargas/vista-previa',
        directoraId,
        asistencia,
        'asistencia.xlsx',
      ).expect(400);
      await subirAsistencia(
        '/api/cargas/vista-previa',
        directoraId,
        archivo,
        'asistencia.pdf',
      ).expect(400);
    });

    it('el DIA sigue exigiendo el momento', async () => {
      await request(app.getHttpServer())
        .post('/api/cargas/vista-previa')
        .set('x-usuario-prueba', directoraId)
        .attach('archivo', archivo, 'dia-3a-lectura.xlsx')
        .field('fuente', 'dia')
        .expect(400);
    });

    it('un docente carga la asistencia solo de sus cursos y con el permiso', async () => {
      await subirAsistencia('/api/cargas/vista-previa', docenteId).expect(200);
      await subirAsistencia(
        '/api/cargas/vista-previa',
        docenteId,
        asistenciaCuarto,
      ).expect(403);

      await app
        .get(UsuariosService)
        .actualizarPermisosRol('docente', ['cargas.evaluaciones']);
      await subirAsistencia('/api/cargas/vista-previa', docenteId).expect(403);
    });
  });

  describe('Letrapps', () => {
    let letrapps: Buffer;
    let letrappsCuarto: Buffer;
    let alumnoA: string;

    const subirLetrapps = (
      ruta: string,
      usuarioId: string,
      campos: Record<string, string> = {
        momento: 'medicion1',
        anio: String(ANIO),
      },
      contenido: Buffer = letrapps,
      nombre = 'letrapps-3a-medicion1.pdf',
    ) =>
      request(app.getHttpServer())
        .post(ruta)
        .set('x-usuario-prueba', usuarioId)
        .attach('archivo', contenido, nombre)
        .field({ fuente: 'letrapps', ...campos });

    beforeAll(async () => {
      const tercero = await app.get(CursosService).resolverCurso(ANIO, '3');
      if (tercero.estado !== 'encontrado') throw new Error('sin 3°');
      const [a] = await app
        .get(AlumnosService)
        .listarPorCurso(tercero.curso._id, ANIO);
      alumnoA = String(a._id);
      const nombre = [a.apellidoPaterno, a.apellidoMaterno, a.nombres]
        .filter(Boolean)
        .join(' ')
        .toUpperCase();

      letrapps = await crearLetrappsFicticio({
        filas: [
          { nombre, ppm: 0, velocidad: 'No Lector', calidad: 'No Lector' },
          { nombre: 'ALUMNO QUE NO RINDIO', ppm: null },
        ],
      });
      letrappsCuarto = await crearLetrappsFicticio({
        curso: '4° Básico A',
        filas: [{ nombre: 'ALGUIEN DE CUARTO', ppm: null }],
      });
    });

    it('la vista previa trae el PPM y las categorías', async () => {
      const vista = cuerpo(
        await subirLetrapps('/api/cargas/vista-previa', directoraId).expect(
          200,
        ),
      ) as { filas: Fila[] };

      expect(vista).toMatchObject({
        anio: ANIO,
        area: 'lenguaje',
        momento: 'medicion1',
      });
      expect(vista.filas.map((f) => f.estado)).toEqual([
        'encontrado',
        'sinResultado',
      ]);
      expect(vista.filas[0].resultados).toEqual({
        ppm: 0,
        velocidad: 'noLector',
        calidad: 'noLector',
        textoLeido: 'Cómo plantar un árbol',
      });
      expect(vista.filas[1].resultados).toBeNull();
    });

    it('rechaza otra medición, la falta del año y otra extensión', async () => {
      const ruta = '/api/cargas/vista-previa';
      const respuesta = await subirLetrapps(ruta, directoraId, {
        momento: 'medicion2',
        anio: String(ANIO),
      }).expect(400);
      expect(cuerpo(respuesta)).toMatchObject({
        message: 'El archivo es de la Medición N° 1 y se eligió medicion2',
      });
      await subirLetrapps(ruta, directoraId, { momento: 'medicion1' }).expect(
        400,
      );
      await subirLetrapps(
        ruta,
        directoraId,
        undefined,
        archivo,
        'a.xlsx',
      ).expect(400);
    });

    it('guarda el resultado, sin duplicarlo, y lo muestra en la ficha', async () => {
      await subirLetrapps('/api/cargas', directoraId).expect(201);
      const carga = cuerpo(
        await subirLetrapps('/api/cargas', directoraId).expect(201),
      );
      expect(carga).toMatchObject({
        estado: 'completada',
        momento: 'medicion1',
        area: 'lenguaje',
        filasOk: 1,
      });

      const guardados = await resultados
        .find({ alumnoId: new Types.ObjectId(alumnoA), momento: 'medicion1' })
        .lean();
      expect(guardados).toHaveLength(1);
      // No Lector en 3° (estándar Unidades cortas): tres categorías bajo él.
      expect(guardados[0]).toMatchObject({
        anio: ANIO,
        area: 'lenguaje',
        nivelNormalizado: 'bajo',
      });

      const ficha = cuerpo(
        await request(app.getHttpServer())
          .get(`/api/alumnos/${alumnoA}`)
          .set('x-usuario-prueba', directoraId)
          .expect(200),
      ) as { evaluaciones: unknown[]; semaforo: string; alertas: unknown[] };
      expect(ficha.evaluaciones).toContainEqual(
        expect.objectContaining({ tipo: 'LETRAPPS', momento: 'medicion1' }),
      );
      // La carga recalcula el curso: `bajo` es una alerta alta (sección 5.2 c).
      expect(ficha.semaforo).toBe('naranjo');
      expect(ficha.alertas).toContainEqual(
        expect.objectContaining({
          tipo: 'letrapps',
          area: 'lenguaje',
          severidad: 'alta',
          detalle: expect.objectContaining({
            nivelNormalizado: 'bajo',
          }) as unknown,
        }),
      );
    });

    it('renormalizarAnio trae la regla del código y reclasifica', async () => {
      // Una base con la regla vieja (sin estándar de 3°) y el resultado sin clasificar.
      const tipos = app.get<Model<TipoEvaluacion>>(
        getModelToken(TipoEvaluacion.name),
      );
      await tipos.updateOne(
        { codigo: 'LETRAPPS' },
        { $set: { 'reglaNormalizacion.estandarPorNivel': {} } },
      );
      await resultados.updateMany({}, { $set: { nivelNormalizado: null } });

      const tercero = await app.get(CursosService).resolverCurso(ANIO, '3');
      if (tercero.estado !== 'encontrado') throw new Error('sin 3°');
      const evaluaciones = app.get(EvaluacionesService);
      const nivelPorCurso = new Map([[String(tercero.curso._id), '3']]);

      expect(await evaluaciones.renormalizarAnio(ANIO, nivelPorCurso)).toEqual({
        tiposActualizados: 1,
        resultadosCambiados: 1,
      });
      expect(
        await resultados
          .findOne({
            alumnoId: new Types.ObjectId(alumnoA),
            momento: 'medicion1',
          })
          .lean(),
      ).toMatchObject({ nivelNormalizado: 'bajo' });
      // Sin cambios, no reescribe nada.
      expect(await evaluaciones.renormalizarAnio(ANIO, nivelPorCurso)).toEqual({
        tiposActualizados: 0,
        resultadosCambiados: 0,
      });
    });

    it('un docente no carga Letrapps de un curso que no es suyo', async () => {
      await subirLetrapps('/api/cargas/vista-previa', docenteId).expect(200);
      await subirLetrapps(
        '/api/cargas/vista-previa',
        docenteId,
        undefined,
        letrappsCuarto,
      ).expect(403);
    });
  });

  // Después de Letrapps: el test de renormalizarAnio cuenta los resultados del año.
  describe('DIA de monitoreo', () => {
    let monitoreo: Buffer;
    let alumnoNivelI: string;
    let terceroId: string;

    beforeAll(async () => {
      const tercero = await app.get(CursosService).resolverCurso(ANIO, '3');
      if (tercero.estado !== 'encontrado') throw new Error('sin 3°');
      terceroId = String(tercero.curso._id);
      const [a, b] = await app
        .get(AlumnosService)
        .listarPorCurso(tercero.curso._id, ANIO);
      alumnoNivelI = String(a._id);
      const comoDia = (alumno: typeof a) =>
        [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres]
          .filter(Boolean)
          .join(' ')
          .toUpperCase();
      monitoreo = await crearDiaFicticio({
        curso: '3 A',
        area: 'matematica',
        monitoreo: true,
        filas: [
          [1, comoDia(a), '20', '30', '40', '10', '25', 'nivel I'],
          [2, comoDia(b), '90', '95', '100', '80', '85', 'nivel III'],
        ],
      });
    });

    it('rechaza el momento que no calza con el formato', async () => {
      const ruta = '/api/cargas/vista-previa';
      const conNivel = await subir(
        ruta,
        directoraId,
        { momento: 'diagnostico' },
        monitoreo,
      ).expect(400);
      expect(cuerpo(conNivel)).toMatchObject({
        message: 'El archivo trae nivel de logro: es de monitoreo o cierre',
      });
      await subir(ruta, directoraId, { momento: 'monitoreo' }).expect(400);
    });

    it('guarda el nivel de logro, lo normaliza y genera la alerta', async () => {
      await subir(
        '/api/cargas',
        directoraId,
        { momento: 'monitoreo' },
        monitoreo,
      ).expect(201);

      expect(
        await resultados
          .findOne({
            alumnoId: new Types.ObjectId(alumnoNivelI),
            momento: 'monitoreo',
            area: 'matematica',
          })
          .lean(),
      ).toMatchObject({
        resultados: { nivelLogro: 'nivelI' },
        nivelNormalizado: 'bajo',
      });

      const ficha = cuerpo(
        await request(app.getHttpServer())
          .get(`/api/alumnos/${alumnoNivelI}`)
          .set('x-usuario-prueba', directoraId)
          .expect(200),
      ) as { alertas: unknown[] };
      expect(ficha.alertas).toContainEqual(
        expect.objectContaining({
          tipo: 'dia',
          area: 'matematica',
          severidad: 'alta',
        }),
      );
    });

    it('el resumen del curso trae el último DIA con nivel de cada área', async () => {
      const resumen = cuerpo(
        await request(app.getHttpServer())
          .get(`/api/cursos/${terceroId}/resumen`)
          .set('x-usuario-prueba', directoraId)
          .expect(200),
      ) as { alumnos: { id: string; dia: unknown }[] };

      // Lectura solo tiene diagnóstico (sin nivel): queda en null.
      expect(resumen.alumnos.find((a) => a.id === alumnoNivelI)?.dia).toEqual({
        lenguaje: null,
        matematica: {
          momento: 'monitoreo',
          nivelLogro: 'nivelI',
          nivelNormalizado: 'bajo',
        },
      });
    });
  });
});
