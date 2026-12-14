import { Types } from 'mongoose';
import { REGLAS_INICIALES } from '../reglas-iniciales';
import { EvaluadorAsistencia } from './evaluador-asistencia';

const evaluador = new EvaluadorAsistencia();
const evaluar = (...meses: [string, number, number][]) =>
  evaluador.evaluar(
    {
      alumnoId: new Types.ObjectId(),
      anio: 2026,
      evaluaciones: [],
      asistenciaMensual: meses.map(
        ([periodo, diasPresente, diasTrabajados]) => ({
          periodo,
          diasPresente,
          diasTrabajados,
        }),
      ),
    },
    REGLAS_INICIALES[0],
  );

describe('EvaluadorAsistencia', () => {
  it('evalúa solo el semestre en curso y explica la alerta', () => {
    expect(evaluar(['2026-05', 20, 20], ['2026-09', 9, 20])).toEqual({
      alertas: [
        {
          tipo: 'asistencia',
          area: null,
          severidad: 'critica',
          detalle: {
            periodo: '2026-S2',
            porcentaje: 45,
            categoria: 'critica',
            diasPresente: 9,
            diasTrabajados: 20,
            desde: null,
            hasta: 50,
          },
        },
      ],
      estado: {
        categoriaAsistencia: 'critica',
        porcentajeAsistencia: 45,
        periodoAsistencia: '2026-S2',
      },
    });
  });

  it('en lo esperado no crea alerta, pero informa el estado', () => {
    expect(evaluar(['2026-09', 18, 20])).toMatchObject({
      alertas: [],
      estado: { categoriaAsistencia: 'esperado', porcentajeAsistencia: 90 },
    });
  });

  it('sin datos no devuelve nada', () => {
    expect(evaluar()).toBeNull();
    expect(evaluar(['2026-02', 1, 1])).toBeNull();
  });
});
