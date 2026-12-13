// Genera un informe de Letrapps FICTICIO (.pdf) para probar la carga a mano o en
// una demo:
//   npm run letrapps-ficticio [-- <nivel> <medición> <año>]   p. ej. npm run letrapps-ficticio -- 3 1 2026
// Usa los mismos alumnos que crea `npm run semilla` (el generador es determinista),
// así que hay que haber corrido la semilla con el mismo año. Nunca usa datos reales.
import { Logger } from '@nestjs/common';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { NIVELES, type Nivel } from '../cursos/niveles';
import { parsearLetrapps } from '../cargas/parsers/letrapps.parser';
import { crearAleatorio, generarAlumnosFicticios } from './datos-ficticios';
import { FilaLetrappsFicticia } from './interfaces/opciones-letrapps-ficticio.interface';
import { crearLetrappsFicticio } from './letrapps-ficticio';
import { ALUMNOS_POR_CURSO } from './semilla.service';

const CARPETA_SALIDA = join(__dirname, '..', '..', 'archivos-ficticios');

/** PPM máximo de cada tramo (inventado, solo para que el archivo sea coherente). */
const TRAMOS = [
  { hasta: 0, velocidad: 'No Lector', calidad: 'No Lector' },
  { hasta: 35, velocidad: 'Muy lenta', calidad: 'Silábica' },
  { hasta: 55, velocidad: 'Lenta', calidad: 'Palabra a Palabra' },
  { hasta: 75, velocidad: 'Medio baja', calidad: 'Palabra a Palabra' },
  { hasta: 90, velocidad: 'Medio alta', calidad: 'Unidades Cortas' },
  { hasta: 110, velocidad: 'Rápida', calidad: 'Fluida' },
  { hasta: Infinity, velocidad: 'Muy rápida', calidad: 'Fluida' },
];

function conResultado(nombre: string, ppm: number): FilaLetrappsFicticia {
  const { velocidad, calidad } = TRAMOS.find((t) => ppm <= t.hasta)!;
  return { nombre, ppm, velocidad, calidad };
}

async function main() {
  const logger = new Logger('LetrappsFicticio');
  if (process.env.NODE_ENV === 'production') {
    logger.error('No se generan archivos ficticios con NODE_ENV=production.');
    process.exitCode = 1;
    return;
  }

  const [nivelArg = '3', medicionArg = '1', anioArg] = process.argv.slice(2);
  const nivel = nivelArg as Nivel;
  const medicion = Number(medicionArg);
  const anio = Number(anioArg ?? new Date().getFullYear());
  // shortcut: el lector solo reconoce "N° Básico X"; PK y K esperan una muestra real.
  if (!NIVELES.includes(nivel) || ['PK', 'K'].includes(nivel)) {
    logger.error(`Nivel inválido: ${nivelArg} (usar 1 a 8)`);
    process.exitCode = 1;
    return;
  }
  if (![1, 2, 3].includes(medicion)) {
    logger.error(`Medición inválida: ${medicionArg} (usar 1 a 3)`);
    process.exitCode = 1;
    return;
  }

  const aleatorio = crearAleatorio(900 + NIVELES.indexOf(nivel) * 3 + medicion);
  const alumnos = generarAlumnosFicticios(
    NIVELES.indexOf(nivel),
    ALUMNOS_POR_CURSO,
  );

  // Como lo escribe Letrapps: APELLIDOS NOMBRES, en mayúsculas. Con casos para la
  // vista previa: el retirado sale sin resultado, un "No Lector" con 0 ppm (sí es
  // un resultado) y un nombre que no existe en el curso.
  const filas = alumnos.map((alumno, i) => {
    const nombre = [
      alumno.apellidoPaterno,
      alumno.apellidoMaterno,
      alumno.nombres,
    ]
      .filter(Boolean)
      .join(' ')
      .toUpperCase();
    if (alumno.retirado) return { nombre, ppm: null };
    return conResultado(
      nombre,
      i === 3 ? 0 : 20 + Math.floor(aleatorio() * 110),
    );
  });
  filas.push(conResultado('ALUMNO INVENTADO PARA LA PRUEBA', 66));

  const contenido = await crearLetrappsFicticio({
    curso: `${nivel}° Básico A`,
    medicion,
    filas,
  });

  // Autocomprobación: el archivo tiene que poder leerlo el mismo lector de la carga.
  const leido = await parsearLetrapps(contenido);

  mkdirSync(CARPETA_SALIDA, { recursive: true });
  const ruta = join(
    CARPETA_SALIDA,
    `letrapps-${nivel}basico-${anio}-medicion${leido.medicion}.pdf`,
  );
  writeFileSync(ruta, contenido);
  const retirados = alumnos.filter((alumno) => alumno.retirado).length;
  logger.log(
    `${ruta}\n  ${leido.filas.length} filas (${nivel}° básico). Al cargar: ` +
      `momento=medicion${medicion}, anio=${anio}. Esperado en la vista previa: ` +
      `${alumnos.length - retirados} encontrados, ${retirados} sin resultado, ` +
      `1 no encontrado.`,
  );
}

void main();
