import type { ReactNode } from 'react'
import type { FichaAlumno } from '../../api/types'
import { formatoRut } from '../../utils/format'
import { DetalleAsistencia } from './DetalleAsistencia'

function Tarjeta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-tinta/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
      <h3 className="font-semibold">{titulo}</h3>
      <div className="mt-3">{children}</div>
    </div>
  )
}

const ESTADO_MATRICULA = { activa: 'Activa', retirada: 'Retirada', trasladada: 'Trasladada' } as const

export function InformacionPerfil({ ficha }: { ficha: FichaAlumno }) {
  return (
    <section aria-labelledby="titulo-informacion">
      <h2 id="titulo-informacion" className="text-lg font-semibold">Información del estudiante</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <Tarjeta titulo="Matrícula">
          <dl className="text-sm">
            <dt className="text-secundario">{ficha.rut ? 'RUT' : 'IPE'}</dt>
            <dd className="mb-2 font-medium tabular-nums">
              {ficha.rut ? formatoRut(ficha.rut) : (ficha.ipe ?? '—')}
            </dd>
          </dl>
          <ul className="flex flex-col gap-1.5 text-sm">
            {ficha.matriculas.map((m) => (
              <li key={`${m.anio}-${m.curso.id}`} className="flex items-center justify-between gap-2">
                <span>
                  {m.curso.nombre ?? 'Curso'} · {m.anio}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    m.estado === 'activa' ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {ESTADO_MATRICULA[m.estado]}
                </span>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta titulo="Notas">
          <p className="text-sm text-secundario">Las notas llegarán con la carga de Mi Aula, que espera su formato.</p>
        </Tarjeta>

        <Tarjeta titulo="Asistencia">
          <DetalleAsistencia semestres={ficha.asistencia} />
        </Tarjeta>
      </div>
    </section>
  )
}