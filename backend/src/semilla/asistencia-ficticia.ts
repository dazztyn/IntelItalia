import { PDFDocument, PDFFont, PDFPage, StandardFonts } from 'pdf-lib';
import { OpcionesAsistenciaFicticia } from './interfaces/opciones-asistencia-ficticia.interface';

// Arma en memoria un "Registro de asistencia" mensual de Mi Aula con el mismo
// diseño que el real (docs/ARQUITECTURA.md, sección 4.4): mismas posiciones, una
// fila por alumno con las marcas de cada día y los totales, pie y página 2.
// Siempre con datos FICTICIOS: nunca usar un archivo real de la escuela en los tests.

const ANCHO = 841.89; // A4 apaisada
const ALTO = 595.28;
const Y_ENCABEZADO = 466.1;
const Y_PRIMERA_FILA = { 1: 450.9, 2: 498.4 } as const;
const Y_MINIMA = 50;
const ALTO_FILA = 15.2;
const ALTO_SEGUNDA_LINEA = 6.7;
const X_DIA_1 = 204.7;
const ANCHO_DIA = 15.6;
const DIAS = 30;
const X_NOMBRE = 35;
const ANCHO_NOMBRE = X_DIA_1 - X_NOMBRE - 6;
/** Borde derecho de los totales, que van alineados a la derecha. */
const DERECHA_ASISTENCIA = 725.1;
const DERECHA_INASISTENCIA = 787.5;

export async function crearAsistenciaFicticia(
  opciones: OpcionesAsistenciaFicticia,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const titulo =
    opciones.titulo === undefined
      ? `REGISTRO DE ASISTENCIA - ${opciones.curso ?? '3° Básico A'}`
      : opciones.titulo;

  const nuevaPagina = () => {
    const pagina = pdf.addPage([ANCHO, ALTO]);
    if (titulo) texto(pagina, fuente, titulo, 278.2, 547.1, 14);
    return pagina;
  };

  let pagina = nuevaPagina();
  texto(pagina, fuente, 'MES:', 60.8, 488.1);
  texto(pagina, fuente, opciones.mes ?? 'SEPTIEMBRE', 105.2, 488.1);
  texto(pagina, fuente, 'DE:', 282.6, 488.1);
  texto(pagina, fuente, opciones.anio ?? '2026', 313.6, 488.1);
  texto(pagina, fuente, 'N°', 16.6, Y_ENCABEZADO);
  texto(pagina, fuente, 'Nombre Alumno', X_NOMBRE, Y_ENCABEZADO);
  for (let dia = 1; dia <= DIAS; dia++) {
    texto(pagina, fuente, String(dia), xDia(dia), Y_ENCABEZADO);
  }
  texto(pagina, fuente, 'Asistencia', 672.4, Y_ENCABEZADO);
  texto(pagina, fuente, 'Inasistencia', 729, Y_ENCABEZADO);

  let y: number = Y_PRIMERA_FILA[1];
  for (const [i, fila] of opciones.filas.entries()) {
    const lineas = partirNombre(fila.nombre, fuente);
    if (y - ALTO_SEGUNDA_LINEA * (lineas.length - 1) < Y_MINIMA) {
      pagina = nuevaPagina();
      y = Y_PRIMERA_FILA[2];
    }
    const numero = String(i + 1);
    texto(pagina, fuente, numero, numero.length === 1 ? 21.6 : 19.3, y, 8);
    lineas.forEach((linea, j) =>
      texto(pagina, fuente, linea, X_NOMBRE, y - j * ALTO_SEGUNDA_LINEA, 8),
    );

    // Marcas de cada día: "." presente, "X" ausente, "/" sin clases.
    const yMarcas = y - 1.8;
    const presentes = fila.presentes ?? 0;
    const ausentes = fila.ausentes ?? 0;
    for (let dia = 1; dia <= DIAS; dia++) {
      const marca =
        dia <= presentes ? '.' : dia <= presentes + ausentes ? 'X' : '/';
      texto(pagina, fuente, marca, xDia(dia) + 4, yMarcas);
    }
    if (fila.presentes !== null) {
      derecha(
        pagina,
        fuente,
        String(fila.presentes),
        DERECHA_ASISTENCIA,
        yMarcas,
      );
    }
    if (fila.ausentes !== null) {
      derecha(
        pagina,
        fuente,
        String(fila.ausentes),
        DERECHA_INASISTENCIA,
        yMarcas,
      );
    }
    y -= ALTO_FILA + ALTO_SEGUNDA_LINEA * (lineas.length - 1);
  }

  // Pie con los totales por día (el lector se detiene aquí).
  for (const etiqueta of ['ASIST', 'INASIST', 'MATRIC']) {
    if (y < Y_MINIMA) {
      pagina = nuevaPagina();
      y = Y_PRIMERA_FILA[2];
    }
    texto(pagina, fuente, '-', 22.5, y, 8);
    texto(pagina, fuente, etiqueta, X_NOMBRE, y, 8);
    y -= ALTO_FILA;
  }

  return Buffer.from(await pdf.save());
}

function xDia(dia: number): number {
  return X_DIA_1 + (dia - 1) * ANCHO_DIA;
}

function texto(
  pagina: PDFPage,
  fuente: PDFFont,
  valor: string,
  x: number,
  y: number,
  tamano = 10,
): void {
  pagina.drawText(valor, { x, y, size: tamano, font: fuente });
}

function derecha(
  pagina: PDFPage,
  fuente: PDFFont,
  valor: string,
  borde: number,
  y: number,
): void {
  texto(pagina, fuente, valor, borde - fuente.widthOfTextAtSize(valor, 10), y);
}

/** Como Mi Aula: un nombre que no cabe en la columna sigue en una segunda línea. */
function partirNombre(nombre: string, fuente: PDFFont): string[] {
  const lineas: string[] = [];
  let actual = '';
  for (const palabra of nombre.split(' ')) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (actual && fuente.widthOfTextAtSize(prueba, 8) > ANCHO_NOMBRE) {
      lineas.push(actual);
      actual = palabra;
    } else {
      actual = prueba;
    }
  }
  return [...lineas, actual];
}
