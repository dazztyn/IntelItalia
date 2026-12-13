import { contarSemaforos, promedioAsistencia } from './resumen-estados';

describe('resumen de estados', () => {
  it('cuenta como sinDatos al alumno sin semáforo', () => {
    expect(contarSemaforos(['verde', 'rojo', 'rojo', null])).toEqual({
      verde: 1,
      amarillo: 0,
      naranjo: 0,
      rojo: 2,
      sinDatos: 1,
    });
  });

  it('promedia solo a los alumnos con datos, con un decimal', () => {
    expect(promedioAsistencia([90, 85, null, 50, 0])).toBe(56.3);
  });

  it('sin datos el promedio es null, no 0', () => {
    expect(promedioAsistencia([])).toBeNull();
    expect(promedioAsistencia([null])).toBeNull();
  });
});
