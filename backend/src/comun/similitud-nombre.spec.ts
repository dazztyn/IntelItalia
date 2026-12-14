import {
  distanciaLevenshtein,
  similitudNombre,
  sugerirCandidatosSimilares,
} from './similitud-nombre';

describe('similitud-nombre', () => {
  it('calcula distancia de Levenshtein correctamente', () => {
    expect(distanciaLevenshtein('PEREZ', 'PEREZ')).toBe(0);
    expect(distanciaLevenshtein('PERES', 'PEREZ')).toBe(1);
    expect(distanciaLevenshtein('JOSEFITA', 'JOSEFA')).toBe(2);
    expect(distanciaLevenshtein('', 'ANA')).toBe(3);
  });

  it('reconoce nombres con orden distinto, falta de segundo nombre o tipeo', () => {
    expect(similitudNombre('PEREZ SOTO ANA', 'Ana María Pérez Soto')).toBe(
      0.75,
    );
    expect(
      similitudNombre('PERES SOTO JOSEFITA', 'Josefa Pérez Soto'),
    ).toBeGreaterThan(0.8);
    expect(
      similitudNombre('NOMBRE QUE NO EXISTE', 'Sofía González Muñoz'),
    ).toBe(0);
  });

  it('sugiere candidatos ordenados por parecido y omite irrelevantes', () => {
    const alumnos = [
      { id: '1', nombre: 'Sofía González Muñoz' },
      { id: '2', nombre: 'Josefa Pérez Soto' },
      { id: '3', nombre: 'Josefa Paz Pérez Soto' },
    ];

    const sugerencias = sugerirCandidatosSimilares(
      'PERES SOTO JOSEFITA',
      alumnos,
      (a) => a.nombre,
    );

    expect(sugerencias.map((s) => s.id)).toEqual(['2', '3']);
    expect(
      sugerirCandidatosSimilares(
        'NOMBRE QUE NO EXISTE',
        alumnos,
        (a) => a.nombre,
      ),
    ).toEqual([]);
  });
});
