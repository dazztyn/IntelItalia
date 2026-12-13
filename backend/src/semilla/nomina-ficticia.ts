import { PDFDocument, PDFPage, StandardFonts } from 'pdf-lib';
import { OpcionesNominaFicticia } from './interfaces/opciones-nomina-ficticia.interface';

// Arma en memoria una "Lista de Curso" del SIGE con las posiciones medidas en la
// muestra censurada (docs/ARQUITECTURA.md, sección 4.4). La x del RUN y del nombre
// es inventada, porque en la muestra están tapados.
// Siempre con datos FICTICIOS: nunca usar un archivo real de la escuela en los tests.

const ANCHO = 595.28; // A4 vertical
const ALTO = 841.89;
const Y_COLUMNAS = 611;
const Y_PRIMERA_FILA = 597;
/** En una página sin encabezado, la tabla sigue desde arriba. */
const Y_SIN_ENCABEZADO = 800;
const ALTO_FILA = 16.6;
const FILAS_POR_PAGINA = 34;

export async function crearNominaFicticia(
  opciones: OpcionesNominaFicticia,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const texto = (
    pagina: PDFPage,
    valor: string,
    x: number,
    y: number,
    size = 7,
  ) => pagina.drawText(valor, { x, y, size, font: fuente, lineHeight: 8 });

  const encabezado = (pagina: PDFPage) => {
    texto(pagina, opciones.titulo ?? 'Lista de Curso', 307, 763, 14);
    const datos = [
      ['Establecimiento', '13557 ESCUELA BASICA REPUBLICA DE ITALIA', 693],
      ['Curso', opciones.curso ?? '110 Enseñanza Básica 1° básico A', 675],
      ['Profesor Jefe', 'DOCENTE INVENTADO', 656],
    ] as const;
    for (const [etiqueta, valor, y] of datos) {
      texto(pagina, etiqueta, 34, y, 9);
      texto(pagina, ':', 177, y, 9);
      texto(pagina, valor, 180, y, 9);
    }
    const columnas = [
      ['N/L', 33],
      ['RUN', 73],
      ['Nombre', 186],
      ['Edad 31 Marzo', 294],
      ['Fecha Incorporación', 355],
      ['Comuna', 448],
      ['Observaciones', 511],
    ] as const;
    for (const [titulo, x] of columnas) texto(pagina, titulo, x, Y_COLUMNAS);
  };

  const porPagina = opciones.filasPorPagina ?? FILAS_POR_PAGINA;
  const totalPaginas = Math.max(
    1,
    Math.ceil(opciones.filas.length / porPagina),
  );

  for (let numero = 0; numero < totalPaginas; numero++) {
    const pagina = pdf.addPage([ANCHO, ALTO]);
    const conEncabezado =
      numero === 0 || opciones.repetirEncabezadoColumnas === true;
    if (conEncabezado) encabezado(pagina);
    const inicio = conEncabezado ? Y_PRIMERA_FILA : Y_SIN_ENCABEZADO;

    opciones.filas
      .slice(numero * porPagina, (numero + 1) * porPagina)
      .forEach((fila, i) => {
        const y = inicio - i * ALTO_FILA;
        texto(pagina, String(numero * porPagina + i + 1), 34, y);
        if (fila.run) texto(pagina, fila.run, 52, y);
        texto(pagina, fila.nombre, 112, y);
        texto(pagina, String(fila.edad), 312, y);
        texto(pagina, fila.fechaIngreso, 367, y);
        texto(pagina, fila.comuna, 427, y);
        if (fila.observacion) texto(pagina, fila.observacion, 499, y);
      });

    texto(pagina, 'SIGE - Ministerio de Educación', 34, 12);
    texto(pagina, `${numero + 1} de ${totalPaginas}`, 552, 12);
  }

  return Buffer.from(await pdf.save());
}
