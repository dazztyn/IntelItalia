import { Workbook } from 'exceljs';
import { OpcionesDiaFicticio } from './interfaces/opciones-dia-ficticio.interface';

// Arma en memoria un reporte del DIA con el mismo formato que el real
// (docs/ARQUITECTURA.md, sección 4.4), pero con datos FICTICIOS.
// Nunca usar un archivo real de la escuela en los tests.

export async function crearDiaFicticio(
  opciones: OpcionesDiaFicticio,
): Promise<Buffer> {
  const area = opciones.area ?? 'lenguaje';
  const ejes =
    opciones.ejes ??
    (area === 'lenguaje'
      ? ['Localizar', 'Interpretar y relacionar', 'Reflexionar']
      : opciones.monitoreo
        ? [
            'Números y operaciones',
            'Patrones y álgebra',
            'Geometría',
            'Medición',
            'Datos y probabilidades',
          ]
        : ['OA2', 'OA3', 'OA5']);

  const libro = new Workbook();
  const hoja = libro.addWorksheet('Reporte');
  hoja.getRow(5).values = ['Establecimiento', 'Escuela Ficticia'];
  hoja.getRow(6).values = ['Curso', opciones.curso ?? '3 A'];
  hoja.getRow(7).values = [
    'Fecha de descarga de este reporte',
    opciones.fechaDescarga ?? '23/04/2026 17:09:32',
  ];

  const titulo =
    area === 'lenguaje'
      ? 'EJES DE HABILIDAD'
      : opciones.monitoreo
        ? 'EJES TEMÁTICOS'
        : 'Porcentaje de respuestas de cada estudiante según aprendizajes previos';
  hoja.getRow(12).getCell(3).value = titulo;
  hoja.mergeCells(12, 3, 12, 2 + ejes.length);

  hoja.getRow(13).values = [
    'Número de Lista',
    'Nombre del Estudiante',
    ...ejes,
    ...(opciones.monitoreo ? ['NIVEL DE LOGRO'] : []),
  ];
  opciones.filas.forEach((fila, i) => {
    hoja.getRow(14 + i).values = fila;
  });

  return Buffer.from(await libro.xlsx.writeBuffer());
}
