import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import { AlumnoDocument } from './alumno.schema';
import { AlumnosService } from './alumnos.service';
import { AlumnosRepository } from './repositorios/alumnos.repository';

// Datos ficticios; el RUT es válido pero inventado.
const RUT = '11111111-1';
const curso = { _id: new Types.ObjectId(), anio: 2026 };
const otroCurso = new Types.ObjectId();
const datos = { rut: RUT, nombres: 'Ana', apellidoPaterno: 'Ficticia' };
const directora = {
  id: new Types.ObjectId(),
  alcance: 'escuela',
  cursoIds: [],
} as unknown as UsuarioAutorizado;

function alumnoGuardado(
  matriculas: Array<{ anio: number; cursoId: Types.ObjectId; estado: string }>,
) {
  return { _id: new Types.ObjectId(), matriculas, set: jest.fn() };
}

describe('AlumnosService', () => {
  let repo: jest.Mocked<
    Pick<
      AlumnosRepository,
      'crear' | 'guardar' | 'buscarPorRut' | 'buscarPorId'
    >
  >;
  let eventos: { emit: jest.Mock };
  let servicio: AlumnosService;

  beforeEach(() => {
    repo = {
      crear: jest.fn((d) => Promise.resolve(d as unknown as AlumnoDocument)),
      guardar: jest.fn((a) => Promise.resolve(a)),
      buscarPorRut: jest.fn().mockResolvedValue(null),
      buscarPorId: jest.fn(),
    };
    eventos = { emit: jest.fn() };
    servicio = new AlumnosService(
      repo as unknown as AlumnosRepository,
      eventos as unknown as EventEmitter2,
    );
  });

  describe('ingresarEnCurso', () => {
    it('crea al alumno nuevo con matrícula activa en el curso', async () => {
      const { existente } = await servicio.ingresarEnCurso(
        curso,
        datos,
        directora,
        'ip',
      );

      expect(existente).toBe(false);
      expect(repo.crear).toHaveBeenCalledWith(
        expect.objectContaining({
          rut: RUT,
          matriculas: [
            {
              anio: 2026,
              cursoId: curso._id,
              estado: 'activa',
              fechaIngreso: null,
              fechaRetiro: null,
            },
          ],
        }),
      );
      expect(eventos.emit).toHaveBeenCalledWith(
        'auditoria.acceso',
        expect.objectContaining({ accion: 'alumno.ingresar' }),
      );
    });

    it('a un RUT existente sin matrícula ese año solo le agrega la matrícula', async () => {
      const previo = alumnoGuardado([
        { anio: 2025, cursoId: otroCurso, estado: 'activa' },
      ]);
      repo.buscarPorRut.mockResolvedValue(previo as unknown as AlumnoDocument);

      const { existente } = await servicio.ingresarEnCurso(
        curso,
        datos,
        directora,
        'ip',
      );

      expect(existente).toBe(true);
      expect(repo.crear).not.toHaveBeenCalled();
      expect(previo.matriculas).toHaveLength(2);
      expect(repo.guardar).toHaveBeenCalledWith(previo);
    });

    it.each([
      ['este curso', curso._id, 'ya está matriculado'],
      ['otro curso', otroCurso, 'otro curso'],
    ])(
      'responde 409 si ya tiene matrícula activa en %s',
      async (_, cursoId, mensaje) => {
        repo.buscarPorRut.mockResolvedValue(
          alumnoGuardado([
            { anio: 2026, cursoId, estado: 'activa' },
          ]) as unknown as AlumnoDocument,
        );

        const promesa = servicio.ingresarEnCurso(curso, datos, directora, 'ip');
        await expect(promesa).rejects.toThrow(ConflictException);
        await expect(promesa).rejects.toThrow(mensaje);
      },
    );

    it('responde 400 con un RUT inválido o sin RUT ni IPE', async () => {
      await expect(
        servicio.ingresarEnCurso(
          curso,
          { ...datos, rut: '11111111-2' },
          directora,
          'ip',
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        servicio.ingresarEnCurso(
          curso,
          { ...datos, rut: undefined },
          directora,
          'ip',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(repo.crear).not.toHaveBeenCalled();
    });

    it('traduce la clave duplicada a 409', async () => {
      repo.crear.mockRejectedValue(Object.assign(new Error(), { code: 11000 }));

      await expect(
        servicio.ingresarEnCurso(curso, datos, directora, 'ip'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('planificarNomina', () => {
    const fila = {
      fila: 1,
      rut: RUT,
      ipe: null,
      apellidoPaterno: 'FICTICIA',
      apellidoMaterno: null,
      nombres: 'ANA',
      fechaIngreso: '2026-03-01',
      fechaRetiro: null,
    };
    const retiro = { ...fila, fechaRetiro: '2026-07-10' };
    const matricula = (
      cursoId: Types.ObjectId,
      estado: string,
      fechaRetiro: Date | null = null,
    ) => ({
      anio: 2026,
      cursoId,
      estado,
      fechaIngreso: new Date('2026-03-01'),
      fechaRetiro,
    });
    const planificar = async (
      matriculas: ReturnType<typeof matricula>[],
      datosFila: typeof fila | typeof retiro = fila,
    ) => {
      repo.buscarPorRut.mockResolvedValue({
        ...alumnoGuardado(matriculas),
        nombreNormalizado: 'ANA FICTICIA',
      } as unknown as AlumnoDocument);
      const [accion] = await servicio.planificarNomina(curso, [datosFila]);
      return accion;
    };

    it('crea al que no existe, sin guardar nada', async () => {
      const [accion] = await servicio.planificarNomina(curso, [fila]);

      expect(accion).toMatchObject({ accion: 'crear', alumno: null });
      expect(repo.crear).not.toHaveBeenCalled();
    });

    it('no toca al que ya está igual, aunque el nombre venga en mayúsculas', async () => {
      expect(await planificar([matricula(curso._id, 'activa')])).toMatchObject({
        accion: 'sinCambios',
        nombreDistinto: false,
      });
    });

    it('avisa que el nombre del SIGE es distinto', async () => {
      expect(
        await planificar([matricula(curso._id, 'activa')], {
          ...fila,
          nombres: 'ANA MARIA',
        }),
      ).toMatchObject({ accion: 'sinCambios', nombreDistinto: true });
    });

    it('actualiza a retirada y de vuelta a activa', async () => {
      expect(
        await planificar([matricula(curso._id, 'activa')], retiro),
      ).toMatchObject({ accion: 'actualizar' });
      expect(
        await planificar([
          matricula(curso._id, 'retirada', new Date('2026-07-10')),
        ]),
      ).toMatchObject({ accion: 'actualizar' });
    });

    it('matricula al que no tiene matrícula ese año o quedó retirado en otro curso', async () => {
      expect(await planificar([])).toMatchObject({ accion: 'matricular' });
      expect(
        await planificar([matricula(otroCurso, 'retirada')]),
      ).toMatchObject({ accion: 'matricular' });
    });

    it('no matricula al que está activo en otro curso, salvo que sea un retiro', async () => {
      const enOtro = matricula(otroCurso, 'activa');

      expect(await planificar([enOtro])).toMatchObject({
        accion: 'error',
        mensaje: expect.stringContaining('otro curso') as string,
      });
      expect(await planificar([enOtro], retiro)).toMatchObject({
        accion: 'matricular',
      });
      // Reactivar la retirada de este curso dejaría dos activas.
      expect(
        await planificar([matricula(curso._id, 'retirada'), enOtro]),
      ).toMatchObject({ accion: 'error' });
    });

    it('marca como error el RUT repetido y la fila ilegible', async () => {
      const acciones = await servicio.planificarNomina(curso, [
        fila,
        { ...fila, fila: 2 },
        { ...fila, fila: 3, rut: null, error: 'Falta el RUN' },
      ]);

      expect(acciones.map((a) => a.accion)).toEqual([
        'crear',
        'error',
        'error',
      ]);
      expect(acciones[1].mensaje).toContain('otra fila');
      expect(acciones[2].mensaje).toBe('Falta el RUN');
    });

    it('al aplicar, el fallo de una fila no corta las demás', async () => {
      repo.crear.mockRejectedValueOnce(
        Object.assign(new Error(), { code: 11000 }),
      );
      const acciones = await servicio.planificarNomina(curso, [
        fila,
        { ...fila, fila: 2, rut: '22222222-2' },
      ]);

      await expect(servicio.aplicarNomina(curso, acciones)).resolves.toEqual({
        filasGuardadas: 1,
        errores: [
          { fila: 1, mensaje: 'Ya existe un alumno con ese RUT o IPE' },
        ],
      });
    });
  });

  describe('corregir', () => {
    it('aplica solo los campos que vinieron', async () => {
      const alumno = alumnoGuardado([
        { anio: 2026, cursoId: curso._id, estado: 'activa' },
      ]);
      repo.buscarPorId.mockResolvedValue(alumno as unknown as AlumnoDocument);

      await servicio.corregir(
        alumno._id,
        { nombres: 'Ana María', rut: undefined },
        directora,
        'ip',
      );

      expect(alumno.set).toHaveBeenCalledWith({ nombres: 'Ana María' });
      expect(eventos.emit).toHaveBeenCalledWith(
        'auditoria.acceso',
        expect.objectContaining({ accion: 'alumno.corregir' }),
      );
    });

    it('responde 400 sin cambios y 403 fuera del alcance', async () => {
      await expect(
        servicio.corregir(new Types.ObjectId(), {}, directora, 'ip'),
      ).rejects.toThrow(BadRequestException);

      repo.buscarPorId.mockResolvedValue(
        alumnoGuardado([
          { anio: 2026, cursoId: otroCurso, estado: 'activa' },
        ]) as unknown as AlumnoDocument,
      );
      const docente = {
        ...directora,
        alcance: 'cursosAsignados',
        cursoIds: [curso._id],
      } as UsuarioAutorizado;
      await expect(
        servicio.corregir(
          new Types.ObjectId(),
          { nombres: 'Ana' },
          docente,
          'ip',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
