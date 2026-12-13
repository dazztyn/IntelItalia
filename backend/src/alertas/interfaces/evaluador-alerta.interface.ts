import type { Types } from 'mongoose';
import type { Area } from '../../asignaturas/asignatura.schema';
import type { Severidad } from '../schemas/alerta.schema';
import type { EstadoAlumno } from '../schemas/estado-alumno.schema';
import type { ReglaAlerta } from '../schemas/regla-alerta.schema';
import type { RegistroMensual } from './asistencia-semestral.interface';

export interface ContextoAlumno {
  alumnoId: Types.ObjectId;
  anio: number;
  asistenciaMensual: RegistroMensual[];
}

export interface AlertaDetectada {
  tipo: string;
  area: Area | null;
  severidad: Severidad;
  detalle: Record<string, unknown>;
}

export interface ResultadoEvaluador {
  alertas: AlertaDetectada[];
  estado?: Partial<
    Pick<
      EstadoAlumno,
      'categoriaAsistencia' | 'porcentajeAsistencia' | 'periodoAsistencia'
    >
  >;
}

export interface EvaluadorAlerta {
  /** `codigo` de la regla de `reglasAlerta` que usa. */
  readonly codigoRegla: string;
  /** `null` si no tiene datos del alumno. */
  evaluar(
    contexto: ContextoAlumno,
    regla: ReglaAlerta,
  ): ResultadoEvaluador | null;
}
