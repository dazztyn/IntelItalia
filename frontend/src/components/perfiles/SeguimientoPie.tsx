import type { FichaAlumno } from '../../api/types'

export function SeguimientoPie({ pie }: { pie: FichaAlumno['pie'] }) {
  return (
    <section
      aria-labelledby="titulo-pie"
      className="rounded-xl border border-tinta/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-pie" className="text-lg font-semibold">Seguimiento PIE</h2>
        <span className="text-xs text-secundario">Dato sensible: solo lo ven los roles autorizados</span>
      </div>
      <p className="mt-3 text-sm">
        {!pie
          ? 'Sin registro en el Programa de Integración Escolar.'
          : pie.participa
            ? `Participa en el PIE${pie.tipoNee ? ` · NEE ${pie.tipoNee}` : ''}.`
            : 'No participa en el PIE.'}
      </p>
      <p className="mt-3 rounded-md bg-italia-blanco px-3 py-2 text-sm text-secundario dark:bg-white/5">
        Los seguimientos del equipo PIE llegarán con el módulo de observaciones.
      </p>
    </section>
  )
}