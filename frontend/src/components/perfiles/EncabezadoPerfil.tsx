import type { FichaAlumno } from '../../api/types'
import { formatoRut } from '../../utils/format'
import { aparienciaSemaforo, SEMAFOROS } from '../../utils/semaforo'

const VERDE_APP = 'bg-linear-to-br from-verde-fondo to-green-900 text-white'

interface Props {
  ficha: FichaAlumno
  matricula: FichaAlumno['matriculas'][number] | undefined
}

export function EncabezadoPerfil({ ficha, matricula }: Props) {
  const verAlertas = ficha.alertas !== undefined
  const activas = ficha.alertas?.filter((alerta) => alerta.estado !== 'cerrada').length ?? 0
  const fondo = ficha.semaforo ? SEMAFOROS[ficha.semaforo].insignia : VERDE_APP
  const estado = aparienciaSemaforo(ficha.semaforo ?? null).etiqueta
  const identificacion = ficha.rut ? `RUT ${formatoRut(ficha.rut)}` : ficha.ipe ? `IPE ${ficha.ipe}` : null
  const datos = [matricula?.curso.nombre ?? 'Sin curso', matricula && String(matricula.anio), identificacion]

  return (
    <header className={`flex items-center justify-between gap-4 rounded-2xl px-6 py-4 shadow-md ${fondo}`}>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold leading-tight">
          {ficha.nombres} {ficha.apellidoPaterno} {ficha.apellidoMaterno ?? ''}
        </h1>
        <p className="mt-0.5 text-sm opacity-90">
          {datos.filter(Boolean).join(' · ')}
          {matricula && matricula.estado !== 'activa' && ` · Matrícula ${matricula.estado}`}
        </p>
      </div>

      {verAlertas && (
        <div className="shrink-0 text-center" title={estado}>
          <p className="text-4xl font-bold leading-none tabular-nums">{ficha.semaforo === null ? '—' : activas}</p>
          <p className="mt-1 text-sm font-medium">Alertas</p>
          <span className="sr-only">Estado: {estado}</span>
        </div>
      )}
    </header>
  )
}