export const PERMISOS = [
  'alumnos.ver',
  'alumnos.gestionar',
  'alertas.ver',
  'alertas.gestionar',
  'cargas.notas',
  'cargas.asistencia',
  'cargas.evaluaciones',
  'observaciones.crear',
  'observaciones.verPsicosocial',
  'pie.ver',
  'simce.ver',
  'reportes.exportar',
  'reglasAlerta.gestionar',
  'cursos.gestionar',
  'usuarios.gestionar',
  'auditoria.ver',
] as const
export type Permiso = (typeof PERMISOS)[number]

export type Alcance = 'escuela' | 'cursosAsignados'

export interface Usuario {
  id: string
  correo: string
  nombre: string
  rol: string
  alcance: Alcance
  permisos: Permiso[]
  cursoIds: string[]
}
export type Semaforo = 'verde' | 'amarillo' | 'naranjo' | 'rojo'

export interface Curso {
  id: string
  anio: number
  nivel: string
  letra: string | null
  nombre: string
}

export interface AlumnoListado {
  id: string
  rut: string | null
  ipe: string | null
  nombres: string
  apellidoPaterno: string
  apellidoMaterno: string | null
}

export type Area = 'lenguaje' | 'matematica' | 'otra'

export interface ResultadoEvaluacionFicha {
  tipo: string
  nombre: string
  anio: number
  momento: string
  area: Area
  resultados: Record<string, unknown>
  nivelNormalizado: 'bajo' | 'medio' | 'adecuado' | null
}
export interface NivelDia {
  momento: string
  /** "nivelI" | "nivelII" | "nivelIII"; puede venir null fuera del monitoreo. */
  nivelLogro: string | null
  nivelNormalizado: 'bajo' | 'medio' | 'adecuado'
}
export type Severidad = 'informativa' | 'media' | 'alta' | 'critica'

export interface AsistenciaSemestre {
  /** "2026-S2". */
  periodo: string
  diasPresente: number
  diasTrabajados: number
  /** 0 a 100. */
  porcentaje: number
  categoria: CategoriaAsistencia
}

export interface AlertaFicha {
  id: string
  /** Texto abierto: hoy "asistencia"; después, promedio, DIA… */
  tipo: string
  area: Area | null
  severidad: Severidad
  /** Los datos que generaron la alerta; su forma depende del tipo. */
  detalle: Record<string, unknown>
  estado: 'activa' | 'enSeguimiento' | 'cerrada'
  fechaDeteccion: string
}

export interface FichaAlumno extends AlumnoListado {
  matriculas: Array<{
    anio: number
    estado: 'activa' | 'retirada' | 'trasladada'
    curso: { id: string; nombre: string | null }
  }>
  /** Dato sensible: solo viene si el usuario tiene el permiso pie.ver. */
  pie?: { participa: boolean; tipoNee: 'transitoria' | 'permanente' | null } | null
  evaluaciones: ResultadoEvaluacionFicha[]
  /** Del año de la matrícula activa. */
  asistencia: AsistenciaSemestre[]
  /** Solo con alertas.ver. null = sin datos (nunca verde). */
  semaforo?: Semaforo | null
  /** Solo con alertas.ver. */
  alertas?: AlertaFicha[]
    /** Del año de la matrícula activa. Las psicosociales solo llegan con observaciones.verPsicosocial. */
  observaciones: Observacion[]
}

export type CategoriaAsistencia = 'esperado' | 'reiterada' | 'grave' | 'critica'

export interface FilaResumenCurso extends AlumnoListado {
  porcentajeAsistencia: number | null
  categoriaAsistencia: CategoriaAsistencia | null
  /** "2026-S2". */
  periodoAsistencia: string | null
  /** Solo con alertas.ver. null = sin datos (nunca se muestra como verde). */
  semaforo?: Semaforo | null
  alertasActivas?: number
  promedios?: { lenguaje: PromedioArea; matematica: PromedioArea }
  dia: { lenguaje: NivelDia | null; matematica: NivelDia | null }
}
/** Promedio de un área con el color que calcula el backend según reglasAlerta. */
export interface PromedioArea {
  promedio: number | null
  semaforo: Semaforo | null
}
export type ConteoSemaforo = Record<Semaforo | 'sinDatos', number>

export interface ResumenCurso {
  curso: { id: string; nombre: string; anio: number }
  alumnos: FilaResumenCurso[]
  /** Solo con alertas.ver. */
  conteo?: ConteoSemaforo
}
export type TipoObservacion = 'general' | 'psicosocial'

export interface Observacion {
  id: string
  alumnoId: string
  cursoId: string
  anio: number
  tipo: TipoObservacion
  detalle: string
  autorId: string
  creadoEn?: string
  autor?: { id: string; nombre: string }
}
