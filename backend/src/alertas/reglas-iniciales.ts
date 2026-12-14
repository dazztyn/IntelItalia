import type { ParametrosAsistencia } from './interfaces/asistencia-semestral.interface';
import type { ParametrosEvaluacionesExternas } from './interfaces/evaluaciones-externas.interface';
import type { ReglaAlerta } from './schemas/regla-alerta.schema';

const PARAMETROS_ASISTENCIA: ParametrosAsistencia = {
  // "desde" inclusivo, "hasta" exclusivo: 50 ≤ X < 85 → grave
  rangos: [
    { desde: 90, hasta: null, categoria: 'esperado', severidad: 'ninguna' },
    { desde: 85, hasta: 90, categoria: 'reiterada', severidad: 'media' },
    { desde: 50, hasta: 85, categoria: 'grave', severidad: 'alta' },
    { desde: null, hasta: 50, categoria: 'critica', severidad: 'critica' },
  ],
  // ⏳ Confirmar con la escuela. Meses 1–12.
  semestres: [
    { codigo: 'S1', meses: [3, 4, 5, 6, 7] },
    { codigo: 'S2', meses: [8, 9, 10, 11, 12] },
  ],
};

// ⏳ Provisional, a validar con la Jefa Técnica (sección 5.2 c).
const PARAMETROS_EVALUACIONES_EXTERNAS: ParametrosEvaluacionesExternas = {
  severidadBajo: 'alta',
  severidadMedio: 'media',
  medioSoloSiSeRepite: true,
};

/** Se crean al iniciar si no existen; las que ya existen no se tocan. */
export const REGLAS_INICIALES: ReglaAlerta[] = [
  {
    codigo: 'asistencia',
    descripcion: 'Categorías de asistencia de la escuela (sección 5.2 a)',
    activa: true,
    parametros: PARAMETROS_ASISTENCIA,
  },
  {
    codigo: 'evaluacionesExternas',
    descripcion:
      'Nivel normalizado de la última medición de cada evaluación externa (sección 5.2 c)',
    activa: true,
    parametros: PARAMETROS_EVALUACIONES_EXTERNAS,
  },
];
