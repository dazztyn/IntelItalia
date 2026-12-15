import { Types } from 'mongoose';
import type { ResultadoParaAlerta } from '../../evaluaciones/interfaces/resultado-para-alerta.interface';
import type { NivelNormalizado } from '../../evaluaciones/schemas/resultado-evaluacion.schema';
import { REGLAS_INICIALES } from '../reglas-iniciales';
import { EvaluadorEvaluacionesExternas } from './evaluador-evaluaciones-externas';

const evaluador = new EvaluadorEvaluacionesExternas();
const regla = REGLAS_INICIALES.find(
  (r) => r.codigo === 'evaluacionesExternas',
)!;
const alumnoId = new Types.ObjectId();
const MOMENTOS = ['medicion1', 'medicion2', 'medicion3'];

const letrapps = (...niveles: NivelNormalizado[]): ResultadoParaAlerta[] =>
  niveles.map((nivelNormalizado, i) => ({
    alumnoId,
    codigo: 'LETRAPPS',
    momentos: MOMENTOS,
    momento: MOMENTOS[i],
    area: 'lenguaje',
    nivelNormalizado,
    nivelLogro: null,
  }));

const evaluar = (evaluaciones: ResultadoParaAlerta[], r = regla) =>
  evaluador.evaluar(
    { alumnoId, anio: 2026, asistenciaMensual: [], evaluaciones },
    r,
  );

/** Severidad de la alerta de Letrapps, o `null` si no hay. */
const severidad = (...niveles: NivelNormalizado[]) =>
  evaluar(letrapps(...niveles))?.alertas[0]?.severidad ?? null;

describe('EvaluadorEvaluacionesExternas', () => {
  it('sin resultados clasificados no tiene datos', () => {
    expect(evaluar([])).toBeNull();
  });

  it('una medición: bajo alerta, medio y adecuado no', () => {
    expect(severidad('bajo')).toBe('alta');
    expect(severidad('medio')).toBeNull();
    expect(severidad('adecuado')).toBeNull();
    // Hay datos aunque no haya alerta: el semáforo queda verde, no "sin datos".
    expect(evaluar(letrapps('adecuado'))).toEqual({ alertas: [] });
  });

  it('medio alerta solo si la anterior fue medio o bajo', () => {
    expect(severidad('medio', 'medio')).toBe('media');
    expect(severidad('bajo', 'medio')).toBe('media');
    expect(severidad('adecuado', 'medio')).toBeNull();
    expect(severidad('medio', 'adecuado', 'medio')).toBeNull();
    expect(severidad('bajo', 'medio', 'adecuado')).toBeNull();
    expect(severidad('adecuado', 'medio', 'bajo')).toBe('alta');
  });

  it('ordena por momento, no por orden de carga', () => {
    const [m1, m2] = letrapps('bajo', 'adecuado');
    expect(evaluar([m2, m1])?.alertas).toEqual([]);
  });

  it('con medioSoloSiSeRepite = false, medio siempre alerta', () => {
    const siempre = {
      ...regla,
      parametros: {
        ...(regla.parametros as object),
        medioSoloSiSeRepite: false,
      },
    };
    expect(evaluar(letrapps('medio'), siempre)?.alertas[0]?.severidad).toBe(
      'media',
    );
  });

  it('la alerta explica el motivo sin datos personales', () => {
    expect(evaluar(letrapps('medio', 'bajo'))?.alertas).toEqual([
      {
        tipo: 'letrapps',
        area: 'lenguaje',
        severidad: 'alta',
        detalle: {
          instrumento: 'LETRAPPS',
          momento: 'medicion2',
          nivelNormalizado: 'bajo',
          momentoAnterior: 'medicion1',
          nivelAnterior: 'medio',
        },
      },
    ]);
  });

  it('una alerta por instrumento y área', () => {
    const dia: ResultadoParaAlerta = {
      alumnoId,
      codigo: 'DIA',
      momentos: ['diagnostico', 'monitoreo', 'cierre'],
      momento: 'diagnostico',
      area: 'matematica',
      nivelNormalizado: 'bajo',
      nivelLogro: 'nivelI',
    };
    const alertas = evaluar([...letrapps('bajo'), dia])?.alertas ?? [];
    expect(alertas.map((a) => [a.tipo, a.area])).toEqual([
      ['letrapps', 'lenguaje'],
      ['dia', 'matematica'],
    ]);
  });
});
