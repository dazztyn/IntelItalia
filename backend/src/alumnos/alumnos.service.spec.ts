import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import { EVENTO_AUDITORIA_ACCESO } from '../comun/auditoria';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import {
  ErrorRegistroDuplicado,
  ErrorValidacionPersistencia,
} from '../comun/errores-persistencia';
import { AlumnoDocument } from './alumno.schema';
import { AlumnosService } from './alumnos.service';
import type { DatosPersonalesAlumno } from './interfaces/datos-alumno.interface';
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
  return { _id: new Types.ObjectId(), matriculas };
}

describe('AlumnosService', () => {
  let repo: jest.Mocked<
    Pick<
      AlumnosRepository,
      | 'crear'
      | 'guardar'
      | 'actualizarDatosPersonales'
      | 'buscarPorRut'
      | 'buscarPorId'
    >
  >;
  let eventos: { emit: jest.Mock };
  let servicio: AlumnosService;

  beforeEach(() => {
    repo = {
      crear: jest.fn((d) => Promise.resolve(d as unknown as AlumnoDocument)),
      guardar: jest.fn((a) => Promise.resolve(a)),
      actualizarDatosPersonales: jest.fn<
        Promise<AlumnoDocument>,
        [AlumnoDocument, Partial<DatosPersonalesAlumno>]
      >((a) => Promise.resolve(a)),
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
        EVENTO_AUDITORIA_ACCESO,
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

    it('traduce la clave duplicada a 409 y errores de validación a 400', async () => {
      repo.crear.mockRejectedValueOnce(new ErrorRegistroDuplicado());
      await expect(
        servicio.ingresarEnCurso(curso, datos, directora, 'ip'),
      ).rejects.toThrow(ConflictException);

      repo.crear.mockRejectedValueOnce(
        new ErrorValidacionPersistencia(['El RUT no es válido']),
      );
      await expect(
        servicio.ingresarEnCurso(curso, datos, directora, 'ip'),
      ).rejects.toThrow(BadRequestException);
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

      expect(repo.actualizarDatosPersonales).toHaveBeenCalledWith(alumno, {
        nombres: 'Ana María',
      });
      expect(eventos.emit).toHaveBeenCalledWith(
        EVENTO_AUDITORIA_ACCESO,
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
