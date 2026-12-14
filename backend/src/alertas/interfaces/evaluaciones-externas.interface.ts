import type { Severidad } from '../schemas/alerta.schema';

/** `parametros` de la regla `evaluacionesExternas` (sección 5.2 c). */
export interface ParametrosEvaluacionesExternas {
  /** Última medición del año en nivel `bajo`. */
  severidadBajo: Severidad;
  /** Última medición en nivel `medio`. */
  severidadMedio: Severidad;
  /** `true`: el `medio` alerta solo si la medición anterior fue `medio` o `bajo`. */
  medioSoloSiSeRepite: boolean;
}
