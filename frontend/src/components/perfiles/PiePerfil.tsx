import type { FichaAlumno } from '../../api/types'

export function PiePerfil({ pie }: { pie: FichaAlumno['pie'] }) {
  return (
    <details className="group rounded-xl border border-tinta/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold">
        Programa de Integración Escolar
        <span className="text-xs font-normal text-secundario group-open:hidden">Dato sensible · mostrar</span>
        <span className="hidden text-xs font-normal text-secundario group-open:inline">Ocultar</span>
      </summary>
      <p className="mt-3 text-sm">
        {!pie
          ? 'Sin registro en el programa.'
          : pie.participa
            ? `Participa en el PIE${pie.tipoNee ? ` (NEE ${pie.tipoNee})` : ''}.`
            : 'No participa en el PIE.'}
      </p>
    </details>
  )
}