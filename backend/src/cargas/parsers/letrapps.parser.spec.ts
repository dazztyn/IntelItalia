import { crearLetrappsFicticio } from '../../semilla/letrapps-ficticio';
import { FormatoInvalidoError } from './comun';
import { interpretarLetrapps, parsearLetrapps } from './letrapps.parser';
import { extraerTextos } from './pdf';

const ROJAS = {
  nombre: 'ROJAS PÉREZ LUIS',
  ppm: 66,
  velocidad: 'Lenta',
  calidad: 'Palabra a Palabra',
};

describe('parsearLetrapps', () => {
  it('lee el encabezado y las filas, también la de la página 2', async () => {
    const filas = Array.from({ length: 22 }, (_, i) => ({
      ...ROJAS,
      nombre: `ALUMNO FICTICIO ${i + 1}`,
    }));

    const leido = await parsearLetrapps(
      await crearLetrappsFicticio({ medicion: 2, filas }),
    );

    expect(leido).toMatchObject({
      nivel: '3',
      letra: 'A',
      medicion: 2,
      textoLeido: 'Cómo plantar un árbol',
    });
    expect(leido.filas).toHaveLength(22);
    // El encabezado que se repite debajo no se pega al nombre de la última fila.
    expect(leido.filas[21]).toEqual({
      fila: 22,
      nombre: 'ALUMNO FICTICIO 22',
      ppm: 66,
      velocidad: 'lenta',
      calidad: 'palabraAPalabra',
    });
  });

  it('traduce todas las categorías y une un nombre en dos líneas', async () => {
    const categorias = [
      ['No Lector', 'No Lector', 'noLector', 'noLector'],
      ['Muy lenta', 'Silábica', 'muyLenta', 'silabica'],
      ['Lenta', 'Palabra a Palabra', 'lenta', 'palabraAPalabra'],
      ['Medio baja', 'Unidades Cortas', 'medioBaja', 'unidadesCortas'],
      ['Medio alta', 'Fluida', 'medioAlta', 'fluida'],
      ['Rápida', 'Fluida', 'rapida', 'fluida'],
      ['Muy rápida', 'Fluida', 'muyRapida', 'fluida'],
    ];
    const leido = await parsearLetrapps(
      await crearLetrappsFicticio({
        filas: categorias.map(([velocidad, calidad], i) => ({
          nombre: i === 0 ? 'GONZÁLEZ DE LA FUENTE\nMARÍA JOSÉ' : 'SOTO ANA',
          ppm: i * 20, // la primera es "0 ppm No Lector": es un resultado
          velocidad,
          calidad,
        })),
      }),
    );

    expect(leido.filas.map((f) => [f.velocidad, f.calidad])).toEqual(
      categorias.map(([, , velocidad, calidad]) => [velocidad, calidad]),
    );
    expect(leido.filas[0]).toMatchObject({
      nombre: 'GONZÁLEZ DE LA FUENTE MARÍA JOSÉ',
      ppm: 0,
    });
    expect(leido.filas[0].sinResultado).toBeUndefined();
    expect(leido.filas[1].nombre).toBe('SOTO ANA');
  });

  it('distingue las filas sin resultado de las que tienen errores', async () => {
    const leido = await parsearLetrapps(
      await crearLetrappsFicticio({
        filas: [
          { nombre: 'TAPIA VERA JOSÉ', ppm: null },
          { ...ROJAS, velocidad: 'Supersónica' },
          { ...ROJAS, calidad: undefined },
          { ...ROJAS, nombre: '' },
          { nombre: '', ppm: null }, // solo el número: no es una fila
        ],
      }),
    );

    expect(leido.filas).toHaveLength(4);
    expect(leido.filas[0]).toMatchObject({ ppm: null, sinResultado: true });
    expect(leido.filas.slice(1).map((f) => [f.ppm, f.error])).toEqual([
      [null, 'Velocidad no reconocida: "Supersónica"'],
      [null, 'Calidad no reconocida: ""'],
      [null, 'Falta el nombre del alumno'],
    ]);
  });

  it('marca un PPM no numérico e ignora lo que hay bajo los gráficos', async () => {
    const textos = await extraerTextos(
      await crearLetrappsFicticio({ filas: [ROJAS] }),
    );
    textos.find((t) => t.texto === '66 ppm')!.texto = 'x ppm';
    textos.push(
      { pagina: 2, x: 50, y: 400, texto: '10' },
      { pagina: 2, x: 80, y: 400, texto: 'Lenta' },
    );

    expect(interpretarLetrapps(textos).filas).toEqual([
      expect.objectContaining({ fila: 1, error: 'PPM no válido: "x ppm"' }),
    ]);
  });

  it.each([
    ['sin la línea de medición', { encabezado: null }, /medición/],
    ['de un curso desconocido', { curso: 'Kínder' }, /Curso no reconocido/],
    ['sin alumnos', { filas: [] }, /no trae alumnos/],
  ])('rechaza un archivo %s', async (_caso, opciones, mensaje) => {
    const archivo = await crearLetrappsFicticio({
      filas: [ROJAS],
      ...opciones,
    });
    await expect(parsearLetrapps(archivo)).rejects.toThrow(mensaje);
  });

  it('rechaza un archivo que no es PDF', async () => {
    await expect(parsearLetrapps(Buffer.from('no soy un pdf'))).rejects.toThrow(
      FormatoInvalidoError,
    );
  });
});
