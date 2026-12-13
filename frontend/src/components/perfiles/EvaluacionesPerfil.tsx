import type { ResultadoEvaluacionFicha } from '../../api/types'
import { MEDICIONES_LETRAPPS, MOMENTOS_DIA, NOMBRE_AREA, NOMBRE_CALIDAD, NOMBRE_EJE, NOMBRE_VELOCIDAD } from '../../datos/tiposCarga'
import { formatoPorcentaje } from '../../utils/format'



function porEje(resultados: Record<string, unknown>): Record<string, number> {
  const valor = resultados.porcentajesPorEje
  return valor && typeof valor === 'object' ? (valor as Record<string, number>) : {}
}

function numero(valor: unknown): number | null {
  return typeof valor === 'number' ? valor : null
}

function Porcentaje({ valor, fuerte = false }: { valor: number | null | undefined; fuerte?: boolean }) {
  if (typeof valor !== 'number') return <span className="text-secundario">—</span>
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className={`tabular-nums ${fuerte ? 'font-semibold' : ''}`}>{formatoPorcentaje(valor)}</span>
      <span aria-hidden="true" className="h-1.5 w-12 overflow-hidden rounded-full bg-tinta/10 dark:bg-white/10">
        <span className="block h-full rounded-full bg-verde-fondo dark:bg-emerald-400" style={{ width: `${Math.min(100, valor)}%` }} />
      </span>
    </span>
  )
}

function TablaDia({ area, resultados }: { area: 'lenguaje' | 'matematica'; resultados: ResultadoEvaluacionFicha[] }) {
  const momentos = MOMENTOS_DIA.filter((momento) => resultados.some((r) => r.momento === momento.valor))
  const deMomento = (valor: string) => resultados.find((r) => r.momento === valor)
  const ejes = [...new Set(resultados.flatMap((r) => Object.keys(porEje(r.resultados))))]

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="mb-2 text-left font-semibold">DIA {NOMBRE_AREA[area]}</caption>
        <thead>
          <tr className="border-b border-tinta/10 text-left text-secundario dark:border-white/10">
            <th scope="col" className="py-2 pr-4 font-medium">Eje</th>
            {momentos.map((momento) => (
              <th key={momento.valor} scope="col" className="py-2 pl-4 text-right font-medium">
                {momento.etiqueta}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta/10 dark:divide-white/10">
          {ejes.map((eje) => (
            <tr key={eje}>
              <th scope="row" className="py-2 pr-4 text-left font-normal">{NOMBRE_EJE[eje] ?? eje}</th>
              {momentos.map((momento) => (
                <td key={momento.valor} className="py-2 pl-4 text-right">
                  <Porcentaje valor={porEje(deMomento(momento.valor)?.resultados ?? {})[eje]} />
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-2 pr-4 text-left font-semibold">Logro total</th>
            {momentos.map((momento) => (
              <td key={momento.valor} className="py-2 pl-4 text-right">
                <Porcentaje valor={numero(deMomento(momento.valor)?.resultados.porcentajeLogro)} fuerte />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function TablaLetrapps({ resultados }: { resultados: ResultadoEvaluacionFicha[] }) {
  const ordenados = MEDICIONES_LETRAPPS.flatMap((medicion) => {
    const resultado = resultados.find((r) => r.momento === medicion.valor)
    return resultado ? [{ medicion, resultado }] : []
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="mb-2 text-left font-semibold">Letrapps (velocidad lectora)</caption>
        <thead>
          <tr className="border-b border-tinta/10 text-left text-secundario dark:border-white/10">
            <th scope="col" className="py-2 pr-4 font-medium">Medición</th>
            <th scope="col" className="py-2 px-4 text-right font-medium">PPM</th>
            <th scope="col" className="py-2 px-4 font-medium">Velocidad</th>
            <th scope="col" className="py-2 pl-4 font-medium">Calidad</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta/10 dark:divide-white/10">
          {ordenados.map(({ medicion, resultado }) => {
            const { ppm, velocidad, calidad } = resultado.resultados
            return (
              <tr key={medicion.valor}>
                <th scope="row" className="py-2 pr-4 text-left font-normal">{medicion.etiqueta}</th>
                <td className="py-2 px-4 text-right font-semibold tabular-nums">{typeof ppm === 'number' ? ppm : '—'}</td>
                <td className="py-2 px-4">{typeof velocidad === 'string' ? (NOMBRE_VELOCIDAD[velocidad] ?? velocidad) : '—'}</td>
                <td className="py-2 pl-4">{typeof calidad === 'string' ? (NOMBRE_CALIDAD[calidad] ?? calidad) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

interface Props {
  evaluaciones: ResultadoEvaluacionFicha[]
  anio: number | undefined
}

export function EvaluacionesPerfil({ evaluaciones, anio }: Props) {
  const delAnio = evaluaciones.filter((evaluacion) => evaluacion.anio === anio)
  const dia = delAnio.filter((evaluacion) => evaluacion.tipo === 'DIA')
  const letrapps = delAnio.filter((evaluacion) => evaluacion.tipo === 'LETRAPPS')
  const otras = delAnio.filter((evaluacion) => !['DIA', 'LETRAPPS'].includes(evaluacion.tipo))
  const areasDia = (['lenguaje', 'matematica'] as const).filter((area) => dia.some((r) => r.area === area))

  return (
    <div>
      {delAnio.length === 0 ? (
        <p className="text-sm text-secundario">Todavía no hay evaluaciones cargadas este año.</p>
      ) : (
        <div className="flex flex-col gap-6">
          {areasDia.map((area) => (
            <TablaDia key={area} area={area} resultados={dia.filter((r) => r.area === area)} />
          ))}
          {letrapps.length > 0 && <TablaLetrapps resultados={letrapps} />}
          {otras.length > 0 && (
            <ul className="text-sm">
              {otras.map((evaluacion) => (
                <li key={`${evaluacion.tipo}-${evaluacion.momento}-${evaluacion.area}`}>
                  {evaluacion.nombre} · {evaluacion.momento}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}