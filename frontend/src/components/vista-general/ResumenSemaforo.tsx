import { Link } from 'react-router'
import type { ConteoSemaforo } from '../../api/types'
import { useSesion } from '../../hooks/useSession'
import { aparienciaSemaforo, nombreSemestre } from '../../utils/semaforo'

const ORDEN = ['rojo', 'naranjo', 'amarillo', 'verde', 'sinDatos'] as const

interface Props {
  conteo: ConteoSemaforo
  periodo: string | null
}

export function ResumenSemaforo({ conteo, periodo }: Props) {
  const { tienePermiso } = useSesion()
  const total = ORDEN.reduce((suma, color) => suma + conteo[color], 0)
  const conAlertas = conteo.rojo + conteo.naranjo + conteo.amarillo
  const apariencia = (color: (typeof ORDEN)[number]) =>
    aparienciaSemaforo(color === 'sinDatos' ? null : color)

  if (total === 0) return null

  return (
    <section
      aria-label="Semáforo del curso"
      className="mb-4 rounded-xl border border-tinta/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-semibold">
          {conAlertas === 0
            ? 'Ningún alumno con alertas'
            : `${conAlertas} de ${total} ${total === 1 ? 'alumno' : 'alumnos'} con alertas`}
        </p>
        <p className="text-sm text-secundario">
          {periodo ? `Asistencia del ${nombreSemestre(periodo)}` : 'Sin asistencia cargada'}
        </p>
      </div>

      <div aria-hidden="true" className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full">
        {ORDEN.filter((color) => conteo[color] > 0).map((color) => (
          <div
            key={color}
            className={apariencia(color).barra}
            style={{ width: `${(conteo[color] / total) * 100}%` }}
          />
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {ORDEN.map((color) => (
          <li
            key={color}
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${apariencia(color).insignia}`}
          >
            {apariencia(color).etiqueta}: <span className="tabular-nums">{conteo[color]}</span>
          </li>
        ))}
      </ul>

      {conteo.sinDatos === total && (
        <p className="mt-3 text-sm text-secundario">
          El semáforo se calcula con la asistencia.
          {tienePermiso('cargas.evaluaciones') && (
            <>
              {' '}
              Cárgala en{' '}
              <Link to="/cargas" className="font-medium text-verde-texto hover:underline dark:text-emerald-400">
                Carga de evaluaciones y asistencia
              </Link>
              .
            </>
          )}
        </p>
      )}
    </section>
  )
}