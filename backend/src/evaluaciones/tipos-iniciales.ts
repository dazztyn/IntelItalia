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
      // Solo monitoreo (y, ⏳ por confirmar, cierre): el diagnóstico no lo trae.
      {
        clave: 'nivelLogro',
        tipo: 'categoria',
        orden: ['nivelI', 'nivelII', 'nivelIII'],
      },
    ],
    // Niveles de logro oficiales de la Agencia (sección 4.3). Sin nivel (diagnóstico)
    // el resultado queda sin clasificar y no genera alertas.
    reglaNormalizacion: {
      tipo: 'mapa',
      campo: 'nivelLogro',
      mapa: { nivelI: 'bajo', nivelII: 'medio', nivelIII: 'adecuado' },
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
    // ⏳ PROVISIONAL, a validar con la Jefa Técnica (sección 4.3). Estándar Mineduc
    // de la Medición N° 1 de cada nivel (sirve para todas las mediciones). Solo
    // cuenta la calidad: la velocidad dejaba al 83% de las muestras en "bajo".
    reglaNormalizacion: {
      tipo: 'estandarNivel',
      campos: ['calidad'],
      toleranciaMedio: 1,
      estandarPorNivel: {
        '1': { velocidad: 'medioAlta', calidad: 'silabica' },
        '2': { velocidad: 'medioAlta', calidad: 'palabraAPalabra' },
        '3': { velocidad: 'medioAlta', calidad: 'unidadesCortas' },
        '4': { velocidad: 'medioAlta', calidad: 'unidadesCortas' },
        '5': { velocidad: 'medioAlta', calidad: 'unidadesCortas' },
        '6': { velocidad: 'medioAlta', calidad: 'fluida' },
        '7': { velocidad: 'medioAlta', calidad: 'fluida' },
        '8': { velocidad: 'medioAlta', calidad: 'fluida' },
      },
    },
    activo: true,
  },
];
