// Genera una "Lista de Curso" del SIGE FICTICIA (.pdf) para probar a mano o en una
// demo:
//   npm run nomina-ficticia [-- <nivel> <año>]   p. ej. npm run nomina-ficticia -- 3 2026
// Usa los mismos alumnos que crea `npm run semilla` (el generador es determinista).
// Nunca usa datos reales.
import { Logger } from '@nestjs/common';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { NIVELES, type Nivel } from '../cursos/niveles';
import { parsearNominaSige } from '../cargas/parsers/nomina-sige.parser';
import { generarAlumnosFicticios } from './datos-ficticios';
import { crearNominaFicticia } from './nomina-ficticia';
import { ALUMNOS_POR_CURSO } from './semilla.service';

const CARPETA_SALIDA = join(__dirname, '..', '..', 'archivos-ficticios');

async function main() {
  const logger = new Logger('NominaFicticia');
  if (process.env.NODE_ENV === 'production') {
    logger.error('No se generan archivos ficticios con NODE_ENV=production.');
    process.exitCode = 1;
    return;
  }

  const [nivelArg = '3', anioArg] = process.argv.slice(2);
  const nivel = nivelArg as Nivel;
  const anio = Number(anioArg ?? new Date().getFullYear());
  // shortcut: el lector solo reconoce "N° básico X"; PK y K esperan una muestra real.
  if (!NIVELES.includes(nivel) || ['PK', 'K'].includes(nivel)) {
    logger.error(`Nivel inválido: ${nivelArg} (usar 1 a 8)`);
    process.exitCode = 1;
    return;
  }

  const alumnos = generarAlumnosFicticios(
    NIVELES.indexOf(nivel),
    ALUMNOS_POR_CURSO,
  );
  const contenido = await crearNominaFicticia({
    curso: `110 Enseñanza Básica ${nivel}° básico A`,
    filas: alumnos.map((alumno, i) => ({
      run: alumno.rut ?? alumno.ipe,
      nombre: [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres]
        .filter(Boolean)
        .join(' ')
        .toUpperCase(),
      edad: Number(nivel) + 5,
      // Con un alumno que llega a mitad de año.
      fechaIngreso: i === 5 ? `08/04/${anio}` : `01/03/${anio}`,
      comuna: 'COQUIMBO',
      observacion: alumno.retirado ? `RET. 10/07/${anio}` : undefined,
    })),
  });

  // Autocomprobación: el archivo tiene que poder leerlo el mismo lector de la carga.
  const leido = await parsearNominaSige(contenido);
  const errores = leido.filas.filter((fila) => fila.error);
  if (errores.length > 0 || leido.filas.length !== alumnos.length) {
    logger.error(
      `El lector no reconoce el archivo: ${leido.filas.length} de ${alumnos.length} ` +
        `filas, ${errores.length} con error (${errores[0]?.error ?? '—'}).`,
    );
    process.exitCode = 1;
    return;
  }

  mkdirSync(CARPETA_SALIDA, { recursive: true });
  const ruta = join(CARPETA_SALIDA, `nomina-${nivel}basico-${anio}.pdf`);
  writeFileSync(ruta, contenido);
  const retirados = leido.filas.filter((fila) => fila.fechaRetiro).length;
  logger.log(
    `${ruta}\n  ${leido.filas.length} filas (${nivel}° básico A, ${anio}), ` +
      `${retirados} retirado(s).`,
  );
}

void main();
