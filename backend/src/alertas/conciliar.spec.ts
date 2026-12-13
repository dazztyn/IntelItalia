import { conciliar, semaforoPorSeveridad } from './conciliar';
import type { AlertaDetectada } from './interfaces/evaluador-alerta.interface';

const asistencia: AlertaDetectada = {
  tipo: 'asistencia',
  area: null,
  severidad: 'alta',
  detalle: {},
};
const rendimiento: AlertaDetectada = {
  tipo: 'rendimientoArea',
  area: 'lenguaje',
  severidad: 'media',
  detalle: {},
};

describe('conciliar', () => {
  it('crea lo nuevo', () => {
    expect(conciliar([], [asistencia])).toEqual({
      crear: [asistencia],
      actualizar: [],
      cerrar: [],
    });
  });

  it('actualiza la abierta del mismo tipo y área, sin perder su estado', () => {
    const abierta = { tipo: 'asistencia', area: null, estado: 'enSeguimiento' };

    expect(conciliar([abierta], [asistencia])).toEqual({
      crear: [],
      actualizar: [{ alerta: abierta, deteccion: asistencia }],
      cerrar: [],
    });
  });

  it('cierra la que ya no se detecta y las repetidas; distingue el área', () => {
    const repetida = { tipo: 'asistencia', area: null };
    const matematica = {
      tipo: 'rendimientoArea',
      area: 'matematica' as const,
    };

    const { crear, cerrar } = conciliar(
      [{ tipo: 'asistencia', area: null }, repetida, matematica],
      [asistencia, rendimiento],
    );

    expect(crear).toEqual([rendimiento]);
    expect(cerrar).toEqual([repetida, matematica]);
  });
});

describe('semáforo', () => {
  it('manda la severidad máxima', () => {
    expect(semaforoPorSeveridad([], true)).toBe('verde');
    expect(semaforoPorSeveridad(['informativa'], true)).toBe('verde');
    expect(semaforoPorSeveridad(['media'], true)).toBe('amarillo');
    expect(semaforoPorSeveridad(['media', 'alta'], true)).toBe('naranjo');
    expect(semaforoPorSeveridad(['critica', 'media'], true)).toBe('rojo');
  });

  it('es `null` sin datos, nunca verde', () => {
    expect(semaforoPorSeveridad([], false)).toBeNull();
  });
});
