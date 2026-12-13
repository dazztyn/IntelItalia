import type { OpcionPeriodo } from '../../datos/tiposCarga'

interface Props {
  etiqueta: string
  opciones: OpcionPeriodo[]
  valor: string
  alCambiar: (valor: string) => void
  completos: number
  total: number
  deshabilitado: boolean
}

export function SelectorPeriodo({
  etiqueta,
  opciones,
  valor,
  alCambiar,
  completos,
  total,
  deshabilitado,
}: Props) {
  const completo = total > 0 && completos === total
  const progreso = total > 0 ? (completos / total) * 100 : 0
  const avance = `${completos} de ${total} cursos cargados`

  return (
    <div className="flex min-w-48 flex-col gap-1.5">
      <label htmlFor="selector-periodo" className="text-sm font-medium">
        {etiqueta}
      </label>
      <select
        id="selector-periodo"
        value={valor}
        onChange={(evento) => alCambiar(evento.target.value)}
        disabled={deshabilitado}
        className={`rounded-md px-3 py-2 font-semibold text-white transition-colors duration-500 disabled:opacity-60 ${
          completo ? 'bg-emerald-700' : 'bg-amber-700'
        }`}
      >
        {opciones.map((opcion) => (
          <option
            key={opcion.valor}
            value={opcion.valor}
            className="bg-white text-tinta dark:bg-noche dark:text-italia-blanco"
          >
            {opcion.etiqueta}
          </option>
        ))}
      </select>

      <div
        role="progressbar"
        aria-label={avance}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completos}
        className="h-1.5 overflow-hidden rounded-full bg-amber-200 dark:bg-amber-900/40"
      >
        <div
          className="h-full rounded-full bg-emerald-600 transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${progreso}%` }}
        />
      </div>
      <p className="text-xs text-secundario">{avance}</p>
    </div>
  )
}