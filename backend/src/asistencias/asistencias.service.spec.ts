import { calcularPorcentaje } from './asistencias.service';

describe('calcularPorcentaje', () => {
  it('redondea a un decimal', () => {
    expect(calcularPorcentaje(15, 17)).toBe(88.2);
    expect(calcularPorcentaje(17, 17)).toBe(100);
    expect(calcularPorcentaje(0, 17)).toBe(0);
  });

  it('rechaza días imposibles', () => {
    expect(() => calcularPorcentaje(18, 17)).toThrow();
    expect(() => calcularPorcentaje(0, 0)).toThrow();
    expect(() => calcularPorcentaje(-1, 17)).toThrow();
    expect(() => calcularPorcentaje(1.5, 17)).toThrow();
  });
});
