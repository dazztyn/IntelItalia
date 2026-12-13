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

export interface FichaAlumno extends AlumnoListado {
  matriculas: Array<{
    anio: number
    estado: 'activa' | 'retirada' | 'trasladada'
    curso: { id: string; nombre: string | null }
  }>
  pie?: { participa: boolean; tipoNee: 'transitoria' | 'permanente' | null } | null
  evaluaciones: ResultadoEvaluacionFicha[]
  semaforo: Semaforo | null
  alertas: unknown[]
}
/** Categorías de asistencia de la escuela, como las guarda el motor de alertas. */
export type CategoriaAsistencia = 'esperado' | 'reiterada' | 'grave' | 'critica'

/** Una fila de GET /api/cursos/:id/resumen. */
export interface FilaResumenCurso extends AlumnoListado {
  /** 0 a 100, del semestre en curso; null si no hay asistencia cargada. */
  porcentajeAsistencia: number | null
  categoriaAsistencia: CategoriaAsistencia | null
  /** "2026-S2". */
  periodoAsistencia: string | null
  /** Solo con alertas.ver. null = sin datos (nunca se muestra como verde). */
  semaforo?: Semaforo | null
  alertasActivas?: number
  promedios?: { lenguaje: PromedioArea; matematica: PromedioArea }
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