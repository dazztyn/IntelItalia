// Recalcula las alertas y el semáforo de todos los cursos del año (sección 5.4):
//   npm run recalcular-alertas -- <año>
// Sirve para los datos cargados antes del motor. Escribe en el MONGO_URI de .env.
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MotorAlertasService } from '../alertas/motor-alertas.service';
import { SemillaModule } from './semilla.module';

async function main() {
  const logger = new Logger('Alertas');

  const anio = Number(process.argv[2]);
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    logger.error('Uso: npm run recalcular-alertas -- <año>');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(SemillaModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const cursos = await app.get(MotorAlertasService).recalcularAnio(anio);
    logger.log(`Año ${anio}: alertas recalculadas en ${cursos} cursos.`);
  } finally {
    await app.close();
  }
}

void main();
