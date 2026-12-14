// Vuelve a clasificar las evaluaciones externas del año y recalcula las alertas
// (secciones 4.3 y 5.4):
//   npm run renormalizar-evaluaciones -- <año>
// 1. Copia `reglaNormalizacion` de `TIPOS_EVALUACION_INICIALES` a la base: la API
//    no pisa los tipos que ya existen al iniciar. Hoy no hay API para editar la
//    regla, así que esto no borra cambios de la escuela; revisarlo cuando la haya.
// 2. Recalcula `nivelNormalizado` de los resultados del año con el nivel de su curso.
// 3. Recalcula alertas y semáforo de todos los cursos del año.
// Escribe en el MONGO_URI de .env.
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MotorAlertasService } from '../alertas/motor-alertas.service';
import { CursosService } from '../cursos/cursos.service';
import { EvaluacionesService } from '../evaluaciones/evaluaciones.service';
import { SemillaModule } from './semilla.module';

async function main() {
  const logger = new Logger('Evaluaciones');

  const anio = Number(process.argv[2]);
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    logger.error('Uso: npm run renormalizar-evaluaciones -- <año>');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(SemillaModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const cursos = await app.get(CursosService).listarPorAnio(anio);
    const nivelPorCurso = new Map(cursos.map((c) => [String(c._id), c.nivel]));
    const { tiposActualizados, resultadosCambiados } = await app
      .get(EvaluacionesService)
      .renormalizarAnio(anio, nivelPorCurso);
    logger.log(
      `Año ${anio}: ${tiposActualizados} reglas actualizadas, ${resultadosCambiados} resultados reclasificados.`,
    );

    const recalculados = await app
      .get(MotorAlertasService)
      .recalcularAnio(anio);
    logger.log(`Alertas recalculadas en ${recalculados} cursos.`);
  } finally {
    await app.close();
  }
}

void main();
