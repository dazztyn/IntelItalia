import type { AsistenciaSemestre } from '../../api/types'
import { formatoPorcentaje } from '../../utils/format'
import { capitalizar, CATEGORIAS_ASISTENCIA, nombreSemestre, SEMAFOROS } from '../../utils/semaforo'

export function DetalleAsistencia({ semestres }: { semestres: AsistenciaSemestre[] }) {
  if (semestres.length === 0) {
    return <p className="text-sm text-secundario">Todavía no hay asistencia cargada este año.</p>
  }
  return (
    <ul className="flex flex-col gap-3">
      {semestres.map((semestre) => {
        const categoria = CATEGORIAS_ASISTENCIA[semestre.categoria]
        const apariencia = SEMAFOROS[categoria.semaforo]
        return (
          <li key={semestre.periodo}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-medium">{capitalizar(nombreSemestre(semestre.periodo))}</p>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${apariencia.insignia}`}>
                {categoria.corta}
              </span>
            </div>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatoPorcentaje(semestre.porcentaje)}</p>
            <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-tinta/10 dark:bg-white/10">
              <div className={`h-full rounded-full ${apariencia.barra}`} style={{ width: `${Math.min(100, semestre.porcentaje)}%` }} />
            </div>
            <p className="mt-1 text-xs text-secundario">
              {semestre.diasPresente} de {semestre.diasTrabajados} días trabajados
            </p>
          </li>
        )
      })}
    </ul>
  )
}