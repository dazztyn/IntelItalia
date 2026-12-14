import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AlumnosService } from '../alumnos/alumnos.service';
import type { UsuarioAutorizado } from '../comun/autorizacion';
import type { ObservacionDocument } from './observacion.schema';
import {
  ObservacionesService,
  tiposObservacionVisibles,
} from './observaciones.service';
import type { ObservacionesRepository } from './repositorios/observaciones.repository';

const cursoId = new Types.ObjectId();
const otroCursoId = new Types.ObjectId();
const alumnoId = new Types.ObjectId();

const crearUsuario = (
  overrides: Partial<UsuarioAutorizado> = {},
): UsuarioAutorizado => ({
  id: new Types.ObjectId(),
  correo: 'docente.ficticio@ejemplo.cl',
  nombre: 'Docente Ficticio',
  rol: 'docente',
  alcance: 'cursosAsignados',
  permisos: ['alumnos.ver', 'observaciones.crear'],
  cursoIds: [cursoId],
  ...overrides,
});

describe('ObservacionesService', () => {
  let repo: jest.Mocked<
    Pick<ObservacionesRepository, 'crear' | 'listarPorAlumno'>
  >;
  let alumnosService: jest.Mocked<Pick<AlumnosService, 'buscarPorId'>>;
  let servicio: ObservacionesService;

  beforeEach(() => {
    repo = {
      crear: jest.fn((datos) =>
        Promise.resolve({
          _id: new Types.ObjectId(),
          ...datos,
        } as unknown as ObservacionDocument),
      ),
      listarPorAlumno: jest.fn().mockResolvedValue([]),
    };
    alumnosService = {
      buscarPorId: jest.fn().mockResolvedValue({
        _id: alumnoId,
        matriculas: [{ anio: 2026, cursoId, estado: 'activa' }],
      }),
    };
    servicio = new ObservacionesService(
      repo,
      alumnosService as unknown as AlumnosService,
    );
  });

  it('filtra tipos visibles según permisos sensibles (psicosocial y PIE)', () => {
    expect(tiposObservacionVisibles({ permisos: ['alumnos.ver'] })).toEqual([
      'pedagogica',
      'convivencia',
      'general',
    ]);
    expect(
      tiposObservacionVisibles({ permisos: ['observaciones.verPsicosocial'] }),
    ).toEqual(['pedagogica', 'convivencia', 'psicosocial', 'general']);
    expect(tiposObservacionVisibles({ permisos: ['pie.ver'] })).toEqual([
      'pedagogica',
      'convivencia',
      'pie',
      'general',
    ]);
  });

  it('permite crear observaciones pedagógicas, de convivencia y generales', async () => {
    const docente = crearUsuario();

    await servicio.registrarParaAlumno(
      alumnoId,
      { tipo: 'pedagogica', detalle: 'Buen avance en lectura' },
      docente,
    );

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        alumnoId,
        cursoId,
        anio: 2026,
        tipo: 'pedagogica',
        detalle: 'Buen avance en lectura',
        autorId: docente.id,
      }),
    );
  });

  it('bloquea crear observaciones psicosociales o PIE sin su permiso', async () => {
    const docente = crearUsuario();

    await expect(
      servicio.registrarParaAlumno(
        alumnoId,
        { tipo: 'psicosocial', detalle: 'Seguimiento' },
        docente,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      servicio.registrarParaAlumno(
        alumnoId,
        { tipo: 'pie', detalle: 'Adecuación curricular' },
        docente,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('permite crear observación PIE con pie.ver y respeta alcance y existencia', async () => {
    const pie = crearUsuario({
      alcance: 'escuela',
      permisos: ['observaciones.crear', 'pie.ver'],
    });
    await servicio.registrarParaAlumno(
      alumnoId,
      { tipo: 'pie', detalle: 'Apoyo en aula' },
      pie,
    );
    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'pie' }),
    );

    const otroDocente = crearUsuario({ cursoIds: [otroCursoId] });
    await expect(
      servicio.registrarParaAlumno(
        alumnoId,
        { detalle: 'Fuera de alcance' },
        otroDocente,
      ),
    ).rejects.toThrow(ForbiddenException);

    alumnosService.buscarPorId.mockResolvedValueOnce(null);
    await expect(
      servicio.registrarParaAlumno(alumnoId, { detalle: 'No existe' }, pie),
    ).rejects.toThrow(NotFoundException);
  });
});
