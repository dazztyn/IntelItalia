import type { AlertaFicha, CategoriaAsistencia, FichaAlumno, ResultadoEvaluacionFicha, Severidad } from '../../api/types'
import { MEDICIONES_LETRAPPS, MOMENTOS_DIA, NOMBRE_VELOCIDAD } from '../../datos/tiposCarga'
import { formatoPorcentaje } from '../../utils/format'
import { CATEGORIAS_ASISTENCIA, nombreSemestre, SEMAFORO_DE_SEVERIDAD, SEMAFOROS } from '../../utils/semaforo'

const GRAVEDAD: Severidad[] = ['informativa', 'media', 'alta', 'critica']

function numero(valor: unknown): number | null {
  return typeof valor === 'number' ? valor : null
}

const MOMENTOS = [...MOMENTOS_DIA, ...MEDICIONES_LETRAPPS]

function nombreMomento(valor: unknown): string {
  if (typeof valor !== 'string') return ''
  return MOMENTOS.find((m) => m.valor === valor)?.etiqueta ?? valor
}

/** La explicación de una alerta, para el tooltip. */
function explicar(alerta: AlertaFicha): string {
  if (alerta.tipo === 'asistencia') {
    const presentes = numero(alerta.detalle.diasPresente)
    const trabajados = numero(alerta.detalle.diasTrabajados)
    const porcentaje = numero(alerta.detalle.porcentaje)
    const periodo = alerta.detalle.periodo
    return [
      presentes !== null && trabajados !== null ? `${presentes} de ${trabajados} días` : null,
      porcentaje !== null ? formatoPorcentaje(porcentaje) : null,
      typeof periodo === 'string' ? `en el ${nombreSemestre(periodo)}` : null,
    ]
      .filter(Boolean)
      .join(', ')
  }

  if (alerta.tipo === 'dia' || alerta.tipo === 'letrapps') {
    // El backend compara la última medición del año con la anterior (regla evaluacionesExternas).
    const { nivelNormalizado, momento, nivelAnterior, momentoAnterior } = alerta.detalle
    if (typeof nivelNormalizado === 'string') {
      const actual = `Nivel ${nivelNormalizado} en ${nombreMomento(momento)}`
      return typeof nivelAnterior === 'string'
        ? `${actual} (antes, nivel ${nivelAnterior} en ${nombreMomento(momentoAnterior)})`
        : actual
    }
  }

  return `Alerta de ${alerta.tipo}`
}

/** Etiqueta corta de una alerta: la categoría en asistencia, la severidad en las demás. */
function etiquetaAlerta(alerta: AlertaFicha): string {
  const categoria = alerta.detalle.categoria
  if (alerta.tipo === 'asistencia' && typeof categoria === 'string' && categoria in CATEGORIAS_ASISTENCIA) {
    return CATEGORIAS_ASISTENCIA[categoria as CategoriaAsistencia].corta
  }
  return SEMAFOROS[SEMAFORO_DE_SEVERIDAD[alerta.severidad]].etiqueta
}

/** El último momento cargado de una evaluación, según el orden de sus momentos. */
function ultimo(resultados: ResultadoEvaluacionFicha[], orden: { valor: string }[]) {
  return [...resultados].sort(
    (a, b) => orden.findIndex((o) => o.valor === b.momento) - orden.findIndex((o) => o.valor === a.momento),
  )[0]
}

function datoDia(evaluaciones: ResultadoEvaluacionFicha[], area: 'lenguaje' | 'matematica'): string {
  const resultado = ultimo(evaluaciones.filter((e) => e.tipo === 'DIA' && e.area === area), MOMENTOS_DIA)
  const logro = numero(resultado?.resultados.porcentajeLogro)
  if (!resultado || logro === null) return 'Sin datos'
  const momento = MOMENTOS_DIA.find((m) => m.valor === resultado.momento)?.etiqueta ?? resultado.momento
  return `${formatoPorcentaje(logro)} · ${momento}`
}

function datoLetrapps(evaluaciones: ResultadoEvaluacionFicha[]): string {
  const resultado = ultimo(evaluaciones.filter((e) => e.tipo === 'LETRAPPS'), MEDICIONES_LETRAPPS)
  if (!resultado) return 'Sin datos'
  const { ppm, velocidad } = resultado.resultados
  return [
    typeof ppm === 'number' ? `${ppm} PPM` : null,
    typeof velocidad === 'string' ? (NOMBRE_VELOCIDAD[velocidad] ?? velocidad) : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Sin datos'
}

interface Columna {
  titulo: string
  
  esDeAlerta: (alerta: AlertaFicha) => boolean
  dato: (ficha: FichaAlumno, evaluaciones: ResultadoEvaluacionFicha[]) => string
}

const COLUMNAS: Columna[] = [
  {
    titulo: 'Asistencia',
    esDeAlerta: (a) => a.tipo === 'asistencia',
    dato: (ficha) => {
      const semestre = [...ficha.asistencia].sort((a, b) => a.periodo.localeCompare(b.periodo)).at(-1)
      if (!semestre) return 'Sin datos'
      return `${formatoPorcentaje(semestre.porcentaje)} · ${semestre.periodo.endsWith('S1') ? '1.er' : '2.°'} semestre`
    },
  },
  { titulo: 'Prom. Lenguaje', esDeAlerta: (a) => a.tipo === 'promedio' && a.area === 'lenguaje', dato: () => 'Por definir' },
  { titulo: 'Prom. Matemática', esDeAlerta: (a) => a.tipo === 'promedio' && a.area === 'matematica', dato: () => 'Por definir' },
  { titulo: 'DIA Lenguaje', esDeAlerta: (a) => a.tipo === 'dia' && a.area === 'lenguaje', dato: (_f, e) => datoDia(e, 'lenguaje') },
  { titulo: 'DIA Matemática', esDeAlerta: (a) => a.tipo === 'dia' && a.area === 'matematica', dato: (_f, e) => datoDia(e, 'matematica') },
  { titulo: 'Letrapps', esDeAlerta: (a) => a.tipo === 'letrapps', dato: (_f, e) => datoLetrapps(e) },
]

const SEPA: Columna = { titulo: 'SEPA', esDeAlerta: (a) => a.tipo === 'sepa', dato: () => 'Sin datos' }

interface Props {
  ficha: FichaAlumno
  anio: number | undefined
  /** SEPA se rinde solo en 2° básico. */
  conSepa: boolean
}

export function ResumenPerfil({ ficha, anio, conSepa }: Props) {
  const evaluaciones = ficha.evaluaciones.filter((e) => e.anio === anio)
  const abiertas = ficha.alertas?.filter((a) => a.estado !== 'cerrada')
  const columnas = conSepa ? [...COLUMNAS, SEPA] : COLUMNAS
  const categoriaActual = [...ficha.asistencia].sort((a, b) => a.periodo.localeCompare(b.periodo)).at(-1)?.categoria

  function celdaAlerta(columna: Columna) {
    const propias = (abiertas ?? []).filter(columna.esDeAlerta)
    const peor = propias.sort((a, b) => GRAVEDAD.indexOf(b.severidad) - GRAVEDAD.indexOf(a.severidad))[0]

    if (peor) {
      const apariencia = SEMAFOROS[SEMAFORO_DE_SEVERIDAD[peor.severidad]]
      return (
        <td className={`px-3 py-2.5 text-center font-semibold ${apariencia.celda}`} title={explicar(peor)}>
          {etiquetaAlerta(peor)}
        </td>
      )
    }
    // La asistencia se evalúa siempre: sin alerta, su categoría es la esperada (verde).
    if (columna.titulo === 'Asistencia' && categoriaActual) {
      const datos = CATEGORIAS_ASISTENCIA[categoriaActual]
      return (
        <td className={`px-3 py-2.5 text-center font-semibold ${SEMAFOROS[datos.semaforo].celda}`}>{datos.corta}</td>
      )
    }
    return <td className="px-3 py-2.5 text-center text-secundario">Sin alertas</td>
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-tinta/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
      <table className="w-full text-sm">
        <thead className="bg-linear-to-br from-verde-fondo to-green-900 text-white">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-semibold">
              <span className="sr-only">Campo</span>
            </th>
            {columnas.map((columna) => (
              <th key={columna.titulo} scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">
                {columna.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta/10 dark:divide-white/10">
          {abiertas && (
            <tr>
              <th scope="row" className="px-3 py-2.5 text-left font-semibold">Alerta</th>
              {columnas.map((columna) => (
                <Celda key={columna.titulo}>{celdaAlerta(columna)}</Celda>
              ))}
            </tr>
          )}
          <tr>
            <th scope="row" className="px-3 py-2.5 text-left font-semibold">Dato</th>
            {columnas.map((columna) => (
              <td key={columna.titulo} className="whitespace-nowrap px-3 py-2.5 text-center tabular-nums">
                {columna.dato(ficha, evaluaciones)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function Celda({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}