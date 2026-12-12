import { crearAsistenciaFicticia } from '../../semilla/asistencia-ficticia';
import { parsearAsistencia } from './asistencia.parser';
import { FormatoInvalidoError } from './comun';

describe('parsearAsistencia', () => {
  it('lee el curso, el mes y los totales de cada alumno', async () => {
    const archivo = await crearAsistenciaFicticia({
      curso: '3° Básico A',
      mes: 'SEPTIEMBRE',
      anio: '2026',
      filas: [
        { nombre: 'ROJAS PÉREZ LUIS', presentes: 15, ausentes: 2 },
        { nombre: 'MUÑOZ SOTO ANA', presentes: 17, ausentes: 0 },
        { nombre: 'TAPIA VERA JOSÉ', presentes: 0, ausentes: 0 },
      ],
    });

    const leido = await parsearAsistencia(archivo);

    expect(leido).toMatchObject({
      nivel: '3',
      letra: 'A',
      anio: 2026,
      periodo: '2026-09',
    });
    expect(leido.filas).toEqual([
      {
        fila: 1,
        nombre: 'ROJAS PÉREZ LUIS',
        diasPresente: 15,
        diasTrabajados: 17,
      },
      {
        fila: 2,
        nombre: 'MUÑOZ SOTO ANA',
        diasPresente: 17,
        diasTrabajados: 17,
      },
      // 0 y 0: sin matrícula ese mes.
      {
        fila: 3,
        nombre: 'TAPIA VERA JOSÉ',
        diasPresente: null,
        diasTrabajados: null,
        sinResultado: true,
      },
    ]);
  });

  it('une los nombres en dos líneas y sigue en la página 2 sin encabezado', async () => {
    const largo = 'GONZÁLEZ DE LA FUENTE MARÍA JOSÉ ANTONIA DE LOS ÁNGELES';
    const filas = Array.from({ length: 30 }, (_, i) => ({
      nombre: i === 0 ? largo : `ALUMNO FICTICIO ${i + 1}`,
      presentes: 10 + (i % 7),
      ausentes: 7 - (i % 7),
    }));

    const leido = await parsearAsistencia(
      await crearAsistenciaFicticia({ mes: 'Setiembre', filas }),
    );

    expect(leido.filas).toHaveLength(30);
    expect(leido.filas[0]).toMatchObject({
      nombre: largo,
      diasPresente: 10,
      diasTrabajados: 17,
    });
    expect(leido.filas[29]).toMatchObject({
      fila: 30,
      nombre: 'ALUMNO FICTICIO 30',
      diasPresente: 11,
      diasTrabajados: 17,
    });
    expect(leido.periodo).toBe('2026-09');
  });

  it('marca como error una fila sin totales', async () => {
    const leido = await parsearAsistencia(
      await crearAsistenciaFicticia({
        filas: [{ nombre: 'ROJAS LUIS', presentes: 12, ausentes: null }],
      }),
    );
    expect(leido.filas[0]).toMatchObject({
      fila: 1,
      error: 'Faltan los totales de asistencia',
    });
  });

  it.each([
    ['sin título', { titulo: null }, /título/],
    ['con un mes desconocido', { mes: 'TRIMESTRE' }, /Mes no reconocido/],
    ['con un año inválido', { anio: '26' }, /Año no reconocido/],
  ])('rechaza un archivo %s', async (_caso, opciones, mensaje) => {
    const archivo = await crearAsistenciaFicticia({
      ...opciones,
      filas: [{ nombre: 'ROJAS LUIS', presentes: 12, ausentes: 5 }],
    });
    await expect(parsearAsistencia(archivo)).rejects.toThrow(mensaje);
  });

  it('rechaza un archivo que no es PDF', async () => {
    await expect(
      parsearAsistencia(Buffer.from('no soy un pdf')),
    ).rejects.toThrow(FormatoInvalidoError);
  });
});
