import { Types } from 'mongoose';
import {
  ErrorRegistroDuplicado,
  ErrorValidacionPersistencia,
} from '../comun/errores-persistencia';
import { AlumnoDocument } from './alumno.schema';
import { NominaAlumnosService } from './nomina-alumnos.service';
import { AlumnosRepository } from './repositorios/alumnos.repository';

// Datos ficticios; el RUT es válido pero inventado.
const RUT = '11111111-1';
const curso = { _id: new Types.ObjectId(), anio: 2026 };
const otroCurso = new Types.ObjectId();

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

describe('NominaAlumnosService', () => {
  let repo: jest.Mocked<
    Pick<AlumnosRepository, 'crear' | 'guardar' | 'buscarPorRutsEIpes'>
  >;
  let servicio: NominaAlumnosService;

  const planificar = async (
    matriculas: ReturnType<typeof matricula>[],
    datosFila: typeof fila | typeof retiro = fila,
  ) => {
    repo.buscarPorRutsEIpes.mockResolvedValue([
      {
        _id: new Types.ObjectId(),
        rut: RUT,
        ipe: null,
        matriculas,
        nombreNormalizado: 'ANA FICTICIA',
      } as unknown as AlumnoDocument,
    ]);
    const [accion] = await servicio.planificarNomina(curso, [datosFila]);
    return accion;
  };

  beforeEach(() => {
    repo = {
      crear: jest.fn((d) => Promise.resolve(d as unknown as AlumnoDocument)),
      guardar: jest.fn((a) => Promise.resolve(a)),
      buscarPorRutsEIpes: jest.fn().mockResolvedValue([]),
    };
    servicio = new NominaAlumnosService(repo as unknown as AlumnosRepository);
  });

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
    expect(await planificar([matricula(otroCurso, 'retirada')])).toMatchObject({
      accion: 'matricular',
    });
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

    expect(acciones.map((a) => a.accion)).toEqual(['crear', 'error', 'error']);
    expect(acciones[1].mensaje).toContain('otra fila');
    expect(acciones[2].mensaje).toBe('Falta el RUN');
  });

  it('al aplicar, el fallo de una fila no corta las demás', async () => {
    repo.crear
      .mockRejectedValueOnce(new ErrorRegistroDuplicado())
      .mockRejectedValueOnce(
        new ErrorValidacionPersistencia(['dato inválido']),
      );

    const acciones = await servicio.planificarNomina(curso, [
      fila,
      { ...fila, fila: 2, rut: '22222222-2' },
      { ...fila, fila: 3, rut: '33333333-3' },
    ]);

    await expect(servicio.aplicarNomina(curso, acciones)).resolves.toEqual({
      filasGuardadas: 1,
      errores: [
        { fila: 1, mensaje: 'Ya existe un alumno con ese RUT o IPE' },
        { fila: 2, mensaje: 'Los datos del alumno no pasan la validación' },
      ],
    });
  });
});
