import { FilaNominaFicticia } from '../../semilla/interfaces/opciones-nomina-ficticia.interface';
import { crearNominaFicticia } from '../../semilla/nomina-ficticia';
import { FormatoInvalidoError } from './comun';
import { interpretarNominaSige, parsearNominaSige } from './nomina-sige.parser';
import { extraerTextos } from './pdf';

const FILA: FilaNominaFicticia = {
  run: '50000000-7',
  nombre: 'ROJAS PÉREZ LUIS',
  edad: 6,
  fechaIngreso: '01/03/2026',
  comuna: 'COQUIMBO',
};

async function leerFilas(...filas: Partial<FilaNominaFicticia>[]) {
  const archivo = await crearNominaFicticia({
    filas: filas.map((fila) => ({ ...FILA, ...fila })),
  });
  return (await parsearNominaSige(archivo)).filas;
}

describe('parsearNominaSige', () => {
  it('lee el curso y el año, y no devuelve la edad ni la comuna', async () => {
    const leido = await parsearNominaSige(
      await crearNominaFicticia({
        curso: '110 Enseñanza Básica 3° básico B',
        filas: [FILA],
      }),
    );

    expect(leido).toEqual({
      nivel: '3',
      letra: 'B',
      anioDetectado: 2026,
      filas: [
        {
          fila: 1,
          rut: '50000000-7',
          ipe: null,
          apellidoPaterno: 'ROJAS',
          apellidoMaterno: 'PÉREZ',
          nombres: 'LUIS',
          fechaIngreso: '2026-03-01',
          fechaRetiro: null,
        },
      ],
    });
  });

  it('no adivina el año si las fechas son de años distintos', async () => {
    const leido = await parsearNominaSige(
      await crearNominaFicticia({
        filas: [FILA, { ...FILA, fechaIngreso: '02/03/2025' }],
      }),
    );
    expect(leido.anioDetectado).toBeNull();
  });

  it('distingue RUT, IPE y números inválidos o ausentes', async () => {
    const filas = await leerFilas(
      { run: '50.000.001-5' },
      { run: '10000013-k' },
      { run: '100900000-1' },
      { run: '50000000-1' },
      { run: null },
    );

    expect(filas.map((f) => [f.rut, f.ipe, f.error])).toEqual([
      ['50000001-5', null, undefined],
      ['10000013-K', null, undefined],
      // El DV del IPE no se valida todavía.
      [null, '100900000-1', undefined],
      [null, null, 'RUN inválido'],
      [null, null, 'Falta el RUN'],
    ]);
  });

  it('separa apellidos y nombres, también en dos líneas', async () => {
    const filas = await leerFilas(
      { nombre: 'SOTO DÍAZ ANA MARÍA' },
      { nombre: 'SOTO DÍAZ JUAN-PABLO' },
      { nombre: 'SOTO ANA' },
      { nombre: 'SOTO DÍAZ\nMARÍA JOSÉ' },
      { nombre: 'SOTO' },
    );

    expect(
      filas.map((f) => [f.apellidoPaterno, f.apellidoMaterno, f.nombres]),
    ).toEqual([
      ['SOTO', 'DÍAZ', 'ANA MARÍA'],
      ['SOTO', 'DÍAZ', 'JUAN-PABLO'],
      ['SOTO', null, 'ANA'],
      ['SOTO', 'DÍAZ', 'MARÍA JOSÉ'],
      ['SOTO', null, ''],
    ]);
    expect(filas.map((f) => f.error)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      'Falta el nombre o el apellido',
    ]);
  });

  it('lee el retiro y no copia las observaciones desconocidas', async () => {
    const filas = await leerFilas(
      { observacion: 'RET. 10/07/2026' },
      { observacion: 'DATO SENSIBLE' },
      { observacion: 'RET. 31/02/2026' },
      { fechaIngreso: '31/02/2026' },
    );

    expect(filas.map((f) => [f.fechaRetiro, f.error])).toEqual([
      ['2026-07-10', undefined],
      [null, 'Observación no reconocida'],
      [null, 'Fecha de retiro inválida'],
      [null, 'Fecha de incorporación inválida'],
    ]);
    expect(filas[0].fechaIngreso).toBe('2026-03-01');
    expect(JSON.stringify(filas)).not.toContain('SENSIBLE');
  });

  it.each([true, false])(
    'lee varias páginas (encabezado repetido: %s)',
    async (repetirEncabezadoColumnas) => {
      const archivo = await crearNominaFicticia({
        filas: Array.from({ length: 5 }, () => FILA),
        filasPorPagina: 3,
        repetirEncabezadoColumnas,
      });

      const { filas } = await parsearNominaSige(archivo);

      expect(filas.map((f) => [f.fila, f.nombres, f.error])).toEqual(
        [1, 2, 3, 4, 5].map((n) => [n, 'LUIS', undefined]),
      );
    },
  );

  it('no toma como fila un número solo', async () => {
    const textos = await extraerTextos(
      await crearNominaFicticia({ filas: [FILA] }),
    );
    textos.push({ pagina: 1, x: 34, y: 300, texto: '9' });

    expect(interpretarNominaSige(textos).filas).toHaveLength(1);
  });

  it.each([
    ['sin el título', { titulo: 'Otro informe' }, /Lista de Curso/],
    [
      'de prekínder',
      { curso: '10 Educación Parvularia Pre-Kínder A' },
      /Curso no reconocido/,
    ],
    ['sin alumnos', { filas: [] }, /no trae alumnos/],
  ])('rechaza un archivo %s', async (_caso, opciones, mensaje) => {
    const archivo = await crearNominaFicticia({ filas: [FILA], ...opciones });
    await expect(parsearNominaSige(archivo)).rejects.toThrow(mensaje);
  });

  it('rechaza un archivo que no es PDF', async () => {
    await expect(
      parsearNominaSige(Buffer.from('no soy un pdf')),
    ).rejects.toThrow(FormatoInvalidoError);
  });
});
