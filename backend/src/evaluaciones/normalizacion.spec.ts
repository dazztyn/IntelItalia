import { normalizarResultado } from './normalizacion';
import { TIPOS_EVALUACION_INICIALES } from './tipos-iniciales';

const LETRAPPS = TIPOS_EVALUACION_INICIALES.find(
  (t) => t.codigo === 'LETRAPPS',
)!;
const DIA = TIPOS_EVALUACION_INICIALES.find((t) => t.codigo === 'DIA')!;

const lectura = (calidad: string, velocidad = 'muyLenta') => ({
  ppm: 50,
  velocidad,
  calidad,
  textoLeido: 'Texto',
});

describe('normalizarResultado', () => {
  it('compara la calidad con el estándar del nivel', () => {
    // 6°: estándar Fluida.
    expect(normalizarResultado(LETRAPPS, '6', lectura('fluida'))).toBe(
      'adecuado',
    );
    expect(normalizarResultado(LETRAPPS, '6', lectura('unidadesCortas'))).toBe(
      'medio',
    );
    expect(normalizarResultado(LETRAPPS, '6', lectura('palabraAPalabra'))).toBe(
      'bajo',
    );
  });

  it('sobre el estándar también es adecuado', () => {
    // 1°: estándar Silábica.
    expect(normalizarResultado(LETRAPPS, '1', lectura('fluida'))).toBe(
      'adecuado',
    );
    expect(normalizarResultado(LETRAPPS, '1', lectura('noLector'))).toBe(
      'medio',
    );
  });

  it('no usa la velocidad', () => {
    expect(
      normalizarResultado(LETRAPPS, '3', lectura('unidadesCortas', 'noLector')),
    ).toBe('adecuado');
  });

  it('respeta la tolerancia de la regla', () => {
    const estricta = {
      ...LETRAPPS,
      reglaNormalizacion: {
        ...(LETRAPPS.reglaNormalizacion as object),
        toleranciaMedio: 0,
      },
    };
    expect(normalizarResultado(estricta, '6', lectura('unidadesCortas'))).toBe(
      'bajo',
    );
  });

  it('con varios campos manda el peor', () => {
    const ambos = {
      ...LETRAPPS,
      reglaNormalizacion: {
        ...(LETRAPPS.reglaNormalizacion as object),
        campos: ['velocidad', 'calidad'],
      },
    };
    expect(
      normalizarResultado(ambos, '3', lectura('unidadesCortas', 'lenta')),
    ).toBe('bajo');
    expect(
      normalizarResultado(ambos, '3', lectura('fluida', 'medioBaja')),
    ).toBe('medio');
  });

  it('devuelve null si no puede clasificar', () => {
    expect(normalizarResultado(LETRAPPS, 'PK', lectura('fluida'))).toBeNull();
    expect(normalizarResultado(LETRAPPS, '3', lectura('otra'))).toBeNull();
    expect(
      normalizarResultado(LETRAPPS, '3', { ppm: 0, calidad: null }),
    ).toBeNull();
    // El diagnóstico del DIA no trae nivel de logro.
    expect(normalizarResultado(DIA, '3', { porcentajeLogro: 40 })).toBeNull();
  });

  it('DIA: traduce el nivel de logro de la Agencia', () => {
    const dia = (nivelLogro: string) =>
      normalizarResultado(DIA, '3', { porcentajeLogro: 50, nivelLogro });
    expect(dia('nivelI')).toBe('bajo');
    expect(dia('nivelII')).toBe('medio');
    expect(dia('nivelIII')).toBe('adecuado');
    expect(dia('nivelIV')).toBeNull();
  });
});
