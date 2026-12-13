import { calcularPorcentaje } from '../asistencias/asistencias.service';
import type {
  AsistenciaSemestre,
  ParametrosAsistencia,
  RangoAsistencia,
  RegistroMensual,
} from './interfaces/asistencia-semestral.interface';

/** Rango que contiene el porcentaje: `desde` inclusivo, `hasta` exclusivo. */
export function categorizar(
  porcentaje: number,
  rangos: RangoAsistencia[],
): RangoAsistencia {
  const rango = rangos.find(
    ({ desde, hasta }) =>
      (desde === null || porcentaje >= desde) &&
      (hasta === null || porcentaje < hasta),
  );
  // Una regla con huecos no puede pasar como "sin alerta".
  if (!rango) {
    throw new Error(`Ningún rango de asistencia contiene ${porcentaje}%`);
  }
  return rango;
}

/**
 * Asistencia de cada semestre con datos, en el orden de la regla (el último es
 * el semestre en curso). `meses` son los registros de un alumno en un año. El %
 * suma los días de los meses; nunca promedia porcentajes.
 */
export function asistenciaPorSemestre(
  meses: RegistroMensual[],
  { rangos, semestres }: ParametrosAsistencia,
): AsistenciaSemestre[] {
  return semestres.flatMap((semestre) => {
    const registros = meses.filter(({ periodo }) =>
      semestre.meses.includes(Number(periodo.slice(5))),
    );
    if (registros.length === 0) return [];

    let diasPresente = 0;
    let diasTrabajados = 0;
    for (const registro of registros) {
      diasPresente += registro.diasPresente;
      diasTrabajados += registro.diasTrabajados;
    }
    const porcentaje = calcularPorcentaje(diasPresente, diasTrabajados);
    const { categoria, severidad } = categorizar(porcentaje, rangos);

    return [
      {
        periodo: `${registros[0].periodo.slice(0, 4)}-${semestre.codigo}`,
        diasPresente,
        diasTrabajados,
        porcentaje,
        categoria,
        severidad,
      },
    ];
  });
}
