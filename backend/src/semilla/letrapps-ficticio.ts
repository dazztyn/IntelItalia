import { PDFDocument, PDFPage, StandardFonts } from 'pdf-lib';
import { OpcionesLetrappsFicticio } from './interfaces/opciones-letrapps-ficticio.interface';

// Arma en memoria un informe por curso de Letrapps con el mismo diseño que el real
// (docs/ARQUITECTURA.md, sección 4.4): mismas posiciones, 21 filas en la página 1 y,
// en la 2, el resto de la tabla sobre el encabezado repetido y los gráficos.
// Siempre con datos FICTICIOS: nunca usar un archivo real de la escuela en los tests.

const ANCHO = 595.28; // A4 vertical
const ALTO = 841.89;
const Y_COLUMNAS = 668;
const Y_PRIMERA_FILA = { 1: 647, 2: 758 } as const;
const ALTO_FILA = 21;
const FILAS_PAGINA_1 = 21;
/** Centro de las columnas, que van centradas. */
const X_PPM = 371;
const X_VELOCIDAD = 432;
const X_CALIDAD = 518;

export async function crearLetrappsFicticio(
  opciones: OpcionesLetrappsFicticio,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const texto = (pagina: PDFPage, valor: string, x: number, y: number) =>
    pagina.drawText(valor, { x, y, size: 8, font: fuente, lineHeight: 10 });
  const centrado = (pagina: PDFPage, valor: string, x: number, y: number) =>
    texto(pagina, valor, x - fuente.widthOfTextAtSize(valor, 8) / 2, y);

  const titulo =
    opciones.encabezado === undefined
      ? `${opciones.curso ?? '3° Básico A'} • Medición N° ${opciones.medicion ?? 1}`
      : opciones.encabezado;
  /** Encabezado del informe; `y` es la altura de su primera línea. */
  const encabezado = (pagina: PDFPage, y: number) => {
    const lineas = [
      'Escuela Ficticia',
      'Informe por curso',
      titulo,
      `Lectura: ${opciones.textoLeido ?? 'Cómo plantar un árbol'}`,
      'Gráfico de Barras • Dominio Lector',
      `Resultados ${opciones.filas.length} de ${opciones.filas.length} estudiantes • 100% de avance`,
    ];
    lineas.forEach((linea, i) => {
      if (linea) centrado(pagina, linea, 250, y - i * 12.6);
    });
  };

  const primera = pdf.addPage([ANCHO, ALTO]);
  encabezado(primera, 763);
  texto(primera, '#', 50, Y_COLUMNAS);
  texto(primera, 'Nombre del Estudiante', 70, Y_COLUMNAS);
  texto(primera, 'PPM', 363, Y_COLUMNAS);
  texto(primera, 'Velocidad', 414, Y_COLUMNAS);
  texto(primera, 'Calidad', 504, Y_COLUMNAS);
  const segunda = pdf.addPage([ANCHO, ALTO]);

  opciones.filas.forEach((fila, i) => {
    const numeroPagina = i < FILAS_PAGINA_1 ? 1 : 2;
    const pagina = numeroPagina === 1 ? primera : segunda;
    const y = Y_PRIMERA_FILA[numeroPagina] - (i % FILAS_PAGINA_1) * ALTO_FILA;
    const numero = String(i + 1);
    texto(pagina, numero, numero.length === 1 ? 50 : 48, y);
    if (fila.nombre) texto(pagina, fila.nombre, 70, y);
    if (fila.ppm === null) return;
    centrado(pagina, `${fila.ppm} ppm`, X_PPM, y);
    if (fila.velocidad) centrado(pagina, fila.velocidad, X_VELOCIDAD, y);
    if (fila.calidad) centrado(pagina, fila.calidad, X_CALIDAD, y);
  });

  // En la página 2 el encabezado se repite DEBAJO de la tabla.
  const filasSegunda = Math.max(1, opciones.filas.length - FILAS_PAGINA_1);
  const desplazamiento = (filasSegunda - 1) * ALTO_FILA;
  encabezado(segunda, 741 - desplazamiento);
  texto(segunda, 'Categoría de Velocidad Lectora', 60, 635 - desplazamiento);
  texto(segunda, 'Categoría de Calidad Lectora', 60, 469 - desplazamiento);

  return Buffer.from(await pdf.save());
}
