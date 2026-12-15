import { Types } from 'mongoose';
import type { ResultadoParaAlerta } from '../evaluaciones/interfaces/resultado-para-alerta.interface';
import {
  contarSemaforos,
  promedioAsistencia,
  ultimoDiaPorArea,
} from './resumen-estados';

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

describe('ultimoDiaPorArea', () => {
  const alumnoId = new Types.ObjectId();
  const resultado = (
    codigo: string,
    area: 'lenguaje' | 'matematica',
    momento: string,
    nivelLogro: string | null,
    nivelNormalizado: 'bajo' | 'medio' | 'adecuado',
  ): ResultadoParaAlerta => ({
    alumnoId,
    codigo,
    momentos: ['diagnostico', 'monitoreo', 'cierre'],
    momento,
    area,
    nivelLogro,
    nivelNormalizado,
  });

  it('sin resultados, las dos áreas van en null', () => {
    expect(ultimoDiaPorArea([])).toEqual({ lenguaje: null, matematica: null });
  });

  it('toma el último momento de cada área, sin importar el orden', () => {
    const dia = ultimoDiaPorArea([
      resultado('DIA', 'lenguaje', 'cierre', 'nivelIII', 'adecuado'),
      resultado('DIA', 'lenguaje', 'monitoreo', 'nivelI', 'bajo'),
      resultado('DIA', 'matematica', 'monitoreo', 'nivelII', 'medio'),
    ]);
    expect(dia).toEqual({
      lenguaje: {
        momento: 'cierre',
        nivelLogro: 'nivelIII',
        nivelNormalizado: 'adecuado',
      },
      matematica: {
        momento: 'monitoreo',
        nivelLogro: 'nivelII',
        nivelNormalizado: 'medio',
      },
    });
  });

  it('ignora otros instrumentos', () => {
    expect(
      ultimoDiaPorArea([
        resultado('LETRAPPS', 'lenguaje', 'medicion1', null, 'bajo'),
      ]),
    ).toEqual({ lenguaje: null, matematica: null });
  });
});
