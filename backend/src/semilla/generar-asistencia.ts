// Genera un "Registro de asistencia" mensual de Mi Aula FICTICIO (.pdf) para probar
// la carga a mano o en una demo:
//   npm run asistencia-ficticia [-- <nivel> <año> <mes>]   p. ej. npm run asistencia-ficticia -- 3 2026 9
// Usa los mismos alumnos que crea `npm run semilla` (el generador es determinista),
// así que hay que haber corrido la semilla con el mismo año. Nunca usa datos reales.
import { Logger } from '@nestjs/common';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { NIVELES, type Nivel } from '../cursos/niveles';
import { parsearAsistencia } from '../cargas/parsers/asistencia.parser';
import { crearAsistenciaFicticia } from './asistencia-ficticia';
import { crearAleatorio, generarAlumnosFicticios } from './datos-ficticios';
import { FilaAsistenciaFicticia } from './interfaces/opciones-asistencia-ficticia.interface';
import { ALUMNOS_POR_CURSO } from './semilla.service';

const CARPETA_SALIDA = join(__dirname, '..', '..', 'archivos-ficticios');
const MESES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];
const DIAS_TRABAJADOS = 17;

async function main() {
  const logger = new Logger('AsistenciaFicticia');
  if (process.env.NODE_ENV === 'production') {
    logger.error('No se generan archivos ficticios con NODE_ENV=production.');
    process.exitCode = 1;
    return;
  }

  const [nivelArg = '3', anioArg, mesArg] = process.argv.slice(2);
  const nivel = nivelArg as Nivel;
  const anio = Number(anioArg ?? new Date().getFullYear());
  const mes = Number(mesArg ?? new Date().getMonth() + 1);
  // shortcut: el lector solo reconoce "N° Básico X"; PK y K esperan una muestra real.
  if (!NIVELES.includes(nivel) || ['PK', 'K'].includes(nivel)) {
    logger.error(`Nivel inválido: ${nivelArg} (usar 1 a 8)`);
    process.exitCode = 1;
    return;
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    logger.error(`Mes inválido: ${mesArg} (usar 1 a 12)`);
    process.exitCode = 1;
    return;
  }

  const aleatorio = crearAleatorio(700 + NIVELES.indexOf(nivel) * 12 + mes);
  const alumnos = generarAlumnosFicticios(
    NIVELES.indexOf(nivel),
    ALUMNOS_POR_CURSO,
  );

  // Como lo escribe Mi Aula: APELLIDOS NOMBRES, en mayúsculas. Con casos para la
  // vista previa: el retirado sale con 0 y 0 (sin resultado), un nombre en otro
  // orden (se encuentra igual) y un nombre que no existe en el curso.
  const filas: FilaAsistenciaFicticia[] = alumnos.map((alumno, i) => {
    const partes =
      i === 4
        ? [alumno.nombres, alumno.apellidoPaterno, alumno.apellidoMaterno]
        : [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres];
    const nombre = partes.filter(Boolean).join(' ').toUpperCase();
    if (alumno.retirado) return { nombre, presentes: 0, ausentes: 0 };
    // Asistencia variada para que aparezcan los distintos tramos de alerta.
    const ausentes = Math.min(
      DIAS_TRABAJADOS,
      Math.floor(aleatorio() ** 3 * DIAS_TRABAJADOS),
    );
    return { nombre, presentes: DIAS_TRABAJADOS - ausentes, ausentes };
  });
  filas.push({
    nombre: 'ALUMNO INVENTADO PARA LA PRUEBA',
    presentes: 15,
    ausentes: 2,
  });

  const contenido = await crearAsistenciaFicticia({
    curso: `${nivel}° Básico A`,
    mes: MESES[mes - 1],
    anio: String(anio),
    filas,
  });

  // Autocomprobación: el archivo tiene que poder leerlo el mismo lector de la carga.
  const leido = await parsearAsistencia(contenido);

  mkdirSync(CARPETA_SALIDA, { recursive: true });
  const ruta = join(
    CARPETA_SALIDA,
    `asistencia-${nivel}basico-${leido.periodo}.pdf`,
  );
  writeFileSync(ruta, contenido);
  const retirados = alumnos.filter((alumno) => alumno.retirado).length;
  logger.log(
    `${ruta}\n  ${leido.filas.length} filas (${nivel}° básico, ${leido.periodo}). ` +
      `Esperado en la vista previa: ${alumnos.length - retirados} encontrados, ` +
      `${retirados} sin resultado, 1 no encontrado.`,
  );
}

void main();
