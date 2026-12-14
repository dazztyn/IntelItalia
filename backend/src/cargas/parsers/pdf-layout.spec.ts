import type { TextoPdf } from '../interfaces/texto-pdf.interface';
import {
  agruparPorPagina,
  extraerFranjasY,
  mismaLinea,
  ordenarPorPosicion,
} from './pdf-layout';

const item = (
  pagina: number,
  x: number,
  y: number,
  texto: string,
): TextoPdf => ({ pagina, x, y, texto });

describe('pdf-layout', () => {
  it('agrupa textos por página en orden ascendente', () => {
    const paginas = agruparPorPagina([
      item(2, 10, 500, 'B'),
      item(1, 10, 700, 'A1'),
      item(1, 50, 700, 'A2'),
    ]);

    expect(paginas.map((p) => p.pagina)).toEqual([1, 2]);
    expect(paginas[0].textos.map((t) => t.texto)).toEqual(['A1', 'A2']);
    expect(paginas[1].textos.map((t) => t.texto)).toEqual(['B']);
  });

  it('filtra textos en la misma línea y los ordena por x', () => {
    const textos = [
      item(1, 100, 501, 'DERECHA'),
      item(1, 20, 498, 'IZQUIERDA'),
      item(1, 50, 490, 'OTRA'),
    ];

    expect(mismaLinea(textos, 500).map((t) => t.texto)).toEqual([
      'IZQUIERDA',
      'DERECHA',
    ]);
  });

  it('extrae franjas Y con Sweep-Line respetando límites inclusivos, exclusivos y solapados', () => {
    const ordenados = ordenarPorPosicion([
      item(1, 20, 600, 'ENCABEZADO'),
      item(1, 50, 500, 'F1-B'),
      item(1, 10, 500, 'F1-A'),
      item(1, 10, 490, 'BORDE'),
      item(1, 10, 480, 'F2'),
    ]);

    const franjas = extraerFranjasY(ordenados, [
      { yMax: 503, yMin: 490, yMinExclusivo: true },
      { yMax: 492, yMin: 480, yMinExclusivo: false },
      { yMax: 485, yMin: -Infinity, yMinExclusivo: true },
    ]);

    expect(franjas.map((f) => f.map((t) => t.texto))).toEqual([
      ['F1-A', 'F1-B'],
      ['BORDE', 'F2'],
      ['F2'],
    ]);
  });
});
