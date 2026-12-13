import type { TipoEvaluacion } from './schemas/tipo-evaluacion.schema';

// Instrumentos con los que parte el sistema. Igual que los roles iniciales: se crean
// al iniciar la API si no existen y después no se vuelven a pisar.
// SEPA se agrega cuando tenga su carga (sección 4.4).
export const TIPOS_EVALUACION_INICIALES: TipoEvaluacion[] = [
  {
    codigo: 'DIA',
    nombre: 'Diagnóstico Integral de Aprendizajes',
    areas: ['lenguaje', 'matematica'],
    niveles: ['2', '3', '4', '5', '6', '7', '8'], // ⏳ a confirmar con la escuela
    momentos: ['diagnostico', 'monitoreo', 'cierre'],
    campos: [
      // lenguaje: localizar, interpretarRelacionar, reflexionar; matemática: OA2, OA3…
      { clave: 'porcentajesPorEje', tipo: 'mapaNumeros', min: 0, max: 100 },
      { clave: 'porcentajeLogro', tipo: 'numero', min: 0, max: 100 },
    ],
    // ⏳ La escuela (Jefa Técnica) define los cortes; mientras, nivelNormalizado = null.
    reglaNormalizacion: {
      tipo: 'rangos',
      campo: 'porcentajeLogro',
      rangos: [],
    },
    activo: true,
  },
  {
    codigo: 'LETRAPPS',
    nombre: 'Letrapps — Dominio lector',
    areas: ['lenguaje'],
    niveles: ['1', '2', '3', '4', '5', '6', '7', '8'], // ⏳ a confirmar
    momentos: ['medicion1', 'medicion2', 'medicion3'], // ⏳ cuántas hay al año
    campos: [
      { clave: 'ppm', tipo: 'numero', min: 0 },
      {
        clave: 'velocidad',
        tipo: 'categoria',
        orden: [
          'noLector',
          'muyLenta',
          'lenta',
          'medioBaja',
          'medioAlta',
          'rapida',
          'muyRapida',
        ],
      },
      {
        clave: 'calidad',
        tipo: 'categoria',
        orden: [
          'noLector',
          'silabica',
          'palabraAPalabra',
          'unidadesCortas',
          'fluida',
        ],
      },
      { clave: 'textoLeido', tipo: 'texto' },
    ],
    // ⏳ Falta el estándar de los otros niveles y decidir si manda la velocidad o la
    // calidad; mientras, nivelNormalizado = null.
    reglaNormalizacion: {
      tipo: 'estandarNivel',
      campos: ['velocidad', 'calidad'],
      estandarPorNivel: {
        '3': { velocidad: 'medioAlta', calidad: 'unidadesCortas' },
      },
    },
    activo: true,
  },
];
