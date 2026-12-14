import type { FuenteCarga } from '../api/cargas'

export interface OpcionPeriodo {
  valor: string
  etiqueta: string
}

export interface Periodo {
  /** 'momento': lo elige el usuario y se envía (DIA). 'mes': viene en el archivo y solo se compara. */
  tipo: 'momento' | 'mes'
  etiqueta: string
  /** Dependen del año escolar elegido (los meses de la asistencia llevan el año). */
  opciones: (anio: number) => OpcionPeriodo[]
  porDefecto: (anio: number) => string
}

export interface TipoCarga {
  id: string
  etiqueta: string
  descripcion: string
  /** null: el backend todavía no acepta esta fuente (la pestaña dice "Pronto"). */
  fuente: FuenteCarga | null
  /** Área que debe traer el archivo; el backend la detecta y aquí se compara. */
  area?: 'lenguaje' | 'matematica'
  /** Niveles en que se aplica: solo esos cursos tienen bloque. */
  niveles: string[]
  extension: '.xlsx' | '.pdf'
  periodo?: Periodo
}

export const MOMENTOS_DIA: OpcionPeriodo[] = [
  { valor: 'diagnostico', etiqueta: 'Diagnóstico' },
  { valor: 'monitoreo', etiqueta: 'Monitoreo intermedio' },
  { valor: 'cierre', etiqueta: 'Cierre' },
]

export const MEDICIONES_LETRAPPS: OpcionPeriodo[] = [
  { valor: 'medicion1', etiqueta: 'Medición 1' },
  { valor: 'medicion2', etiqueta: 'Medición 2' },
  { valor: 'medicion3', etiqueta: 'Medición 3' },
]
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

/** Como guarda el backend el mes de la asistencia: "2026-09". */
const periodoDelMes = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, '0')}`

/**
 * Año escolar con que parte la página. En Chile empieza en marzo: en enero y febrero
 * lo pendiente es cerrar el año anterior (p. ej. subir la asistencia de diciembre).
 */
export function anioEscolarPorDefecto(fecha = new Date()): number {
  return fecha.getMonth() < 2 ? fecha.getFullYear() - 1 : fecha.getFullYear()
}

/** Años que ofrece el selector: el actual y el anterior, del más nuevo al más viejo. */
export function aniosDisponibles(fecha = new Date()): number[] {
  const actual = fecha.getFullYear()
  return [actual, actual - 1]
}

/** Meses del año escolar (marzo a diciembre) de ese año. */
function mesesEscolares(anio: number): OpcionPeriodo[] {
  return MESES.slice(2).map((etiqueta, i) => ({ valor: periodoDelMes(anio, i + 3), etiqueta }))
}

/**
 * Año pasado: diciembre (lo más probable es que falte cerrarlo). Año actual: el mes en
 * curso, o marzo si todavía no empieza el año escolar.
 */
function mesPorDefecto(anio: number, fecha = new Date()): string {
  if (anio < fecha.getFullYear()) return periodoDelMes(anio, 12)
  const mes = fecha.getMonth() + 1
  return periodoDelMes(anio, anio === fecha.getFullYear() && mes >= 3 ? mes : 3)
}

/** "2026-09" → "septiembre". */
export function nombreMes(periodo: string): string {
  return MESES[Number(periodo.slice(5, 7)) - 1]?.toLowerCase() ?? periodo
}

// ⏳ Igual que en el backend (tipos-iniciales.ts): niveles del DIA a confirmar con la escuela.
const NIVELES_DIA = ['2', '3', '4', '5', '6', '7', '8']
// El lector de asistencia todavía no reconoce PK ni K (falta una muestra real).
const NIVELES_BASICA = ['1', '2', '3', '4', '5', '6', '7', '8']
const TODOS_LOS_NIVELES = ['PK', 'K', ...NIVELES_BASICA]

const PERIODO_DIA: Periodo = {
  tipo: 'momento',
  etiqueta: 'Momento',
  opciones: () => MOMENTOS_DIA,
  porDefecto: () => 'diagnostico',
}

export const TIPOS_CARGA: TipoCarga[] = [
  {
    id: 'dia-lectura',
    etiqueta: 'DIA Lectura',
    descripcion: 'Reporte .xlsx del DIA de cada curso, área Lectura.',
    fuente: 'dia',
    area: 'lenguaje',
    niveles: NIVELES_DIA,
    extension: '.xlsx',
    periodo: PERIODO_DIA,
  },
  {
    id: 'dia-matematica',
    etiqueta: 'DIA Matemática',
    descripcion: 'Reporte .xlsx del DIA de cada curso, área Matemática.',
    fuente: 'dia',
    area: 'matematica',
    niveles: NIVELES_DIA,
    extension: '.xlsx',
    periodo: PERIODO_DIA,
  },
  {
    id: 'asistencia',
    etiqueta: 'Asistencia',
    descripcion: 'Registro de asistencia mensual de Mi Aula (.pdf) de cada curso.',
    fuente: 'miAulaAsistencia',
    niveles: NIVELES_BASICA,
    extension: '.pdf',
    periodo: {
      tipo: 'mes',
      etiqueta: 'Mes',
      opciones: mesesEscolares,
      porDefecto: (anio) => mesPorDefecto(anio),
    },
  },
    {
    id: 'letrapps',
    etiqueta: 'Letrapps',
    descripcion: 'Informe de velocidad lectora de Letrapps (.pdf) de cada curso.',
    fuente: 'letrapps',
    // El backend guarda Letrapps como Lectura: así la comparación de área y el historial calzan.
    area: 'lenguaje',
    niveles: NIVELES_BASICA,
    extension: '.pdf',
    periodo: {
      tipo: 'momento',
      etiqueta: 'Medición',
      opciones: () => MEDICIONES_LETRAPPS,
      porDefecto: () => 'medicion1',
    },
  },
  { id: 'sepa', etiqueta: 'SEPA', descripcion: 'Resultados de 2° básico.', fuente: null, niveles: ['2'], extension: '.pdf' },
  { id: 'notas', etiqueta: 'Notas', descripcion: 'Exportación de Mi Aula.', fuente: null, niveles: TODOS_LOS_NIVELES, extension: '.pdf' },
]

export const NOMBRE_AREA = { lenguaje: 'Lectura', matematica: 'Matemática' } as const

export const NOMBRE_EJE: Record<string, string> = {
  localizar: 'Localizar',
  interpretarRelacionar: 'Interpretar y relacionar',
  reflexionar: 'Reflexionar',
  // DIA de monitoreo de Matemática (en diagnóstico, las claves son los OA).
  numerosOperaciones: 'Números y operaciones',
  patronesAlgebra: 'Patrones y álgebra',
  geometria: 'Geometría',
  medicion: 'Medición',
  datosProbabilidades: 'Datos y probabilidades',
}
export const NOMBRE_VELOCIDAD: Record<string, string> = {
  noLector: 'No lector',
  muyLenta: 'Muy lenta',
  lenta: 'Lenta',
  medioBaja: 'Medio baja',
  medioAlta: 'Medio alta',
  rapida: 'Rápida',
  muyRapida: 'Muy rápida',
}

export const NOMBRE_CALIDAD: Record<string, string> = {
  noLector: 'No lector',
  silabica: 'Silábica',
  palabraAPalabra: 'Palabra a palabra',
  unidadesCortas: 'Unidades cortas',
  fluida: 'Fluida',
}