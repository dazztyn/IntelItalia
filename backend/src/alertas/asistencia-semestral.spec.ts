import { asistenciaPorSemestre, categorizar } from './asistencia-semestral';
import type { ParametrosAsistencia } from './interfaces/asistencia-semestral.interface';
import { REGLAS_INICIALES } from './reglas-iniciales';

const parametros = REGLAS_INICIALES[0].parametros as ParametrosAsistencia;
const mes = (
  periodo: string,
  diasPresente: number,
  diasTrabajados: number,
) => ({ periodo, diasPresente, diasTrabajados });

describe('asistencia por semestre', () => {
  it('suma los días del semestre en vez de promediar porcentajes', () => {
    // 100% y 80% promediarían 90; sumando días son 18 de 22.
    const [semestre] = asistenciaPorSemestre(
      [mes('2026-03', 2, 2), mes('2026-04', 16, 20)],
      parametros,
    );

    expect(semestre).toEqual({
      periodo: '2026-S1',
      diasPresente: 18,
      diasTrabajados: 22,
      porcentaje: 81.8,
      categoria: 'grave',
      severidad: 'alta',
    });
  });

  it('ignora enero y febrero, y deja al final el semestre en curso', () => {
    const semestres = asistenciaPorSemestre(
      [mes('2026-09', 9, 10), mes('2026-02', 0, 10), mes('2026-07', 4, 10)],
      parametros,
    );

    expect(semestres.map((s) => [s.periodo, s.porcentaje])).toEqual([
      ['2026-S1', 40],
      ['2026-S2', 90],
    ]);
    expect(asistenciaPorSemestre([mes('2026-01', 1, 1)], parametros)).toEqual(
      [],
    );
  });

  it.each([
    [100, 'esperado'],
    [90, 'esperado'],
    [89.9, 'reiterada'],
    [85, 'reiterada'],
    [84.9, 'grave'],
    [50, 'grave'],
    [49.9, 'critica'],
    [0, 'critica'],
  ])('%s%% es %s', (porcentaje, categoria) => {
    expect(categorizar(porcentaje, parametros.rangos).categoria).toBe(
      categoria,
    );
  });

  it('falla si la regla deja un porcentaje sin rango', () => {
    expect(() => categorizar(10, parametros.rangos.slice(0, 1))).toThrow();
  });
});
