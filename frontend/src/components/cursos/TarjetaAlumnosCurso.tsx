import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { confirmarCarga, previsualizarCarga, type FilaVistaPrevia, type ResultadoCarga } from '../../api/cargas'
import { ErrorApi } from '../../api/cliente'
import type { Curso } from '../../api/types'
import { useAlumnosDeCurso } from '../../hooks/consultas'

const FUENTE_NOMINA = 'nominaSige'
const TAMANO_MAXIMO = 5 * 1024 * 1024 // el mismo límite que el backend
const MAXIMO_ERRORES = 3

const BOTON =
  'inline-flex w-full items-center justify-center gap-2 rounded-md border border-tinta/10 bg-white px-3 py-2 text-sm font-semibold text-tinta shadow-sm hover:bg-italia-verde/5 hover:shadow-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-italia-verde focus-visible:ring-2 focus-visible:ring-italia-verde disabled:pointer-events-none disabled:opacity-50 dark:bg-noche dark:text-italia-blanco'

type EstadoNomina =
  | { tipo: 'ninguna' }
  | { tipo: 'revisando'; archivo: File }
  | {
      tipo: 'lista'
      archivo: File
      alumnos: number
      nuevos: number
      registrados: number
      errores: number
      cargando: boolean
    }
  | { tipo: 'cargada'; resultado: ResultadoCarga }
  | { tipo: 'error'; mensaje: string }

/** Qué hará la nómina con la fila, según la vista previa del backend. */
function accion(fila: FilaVistaPrevia): string {
  return String(fila.resultados?.accion ?? '')
}

function mensajeDeError(error: unknown, porDefecto: string): string {
  if (error instanceof ErrorApi) {
    // Por si el servidor todavía no tiene activa la nómina (responde 400 "fuente no soportada").
    if (error.estado === 400 && /fuente no soportada/i.test(error.message)) {
      return 'La carga de nóminas todavía no está activa en el servidor. Mientras, agrega a los alumnos a mano.'
    }
    return error.message
  }
  return porDefecto
}

interface Props {
  curso: Curso
  /** La vista general muestra solo el año actual: el enlace solo sirve en ese año. */
  conEnlaceLista: boolean
  alAgregar: () => void
}

export function TarjetaAlumnosCurso({ curso, conEnlaceLista, alAgregar }: Props) {
  const clienteConsultas = useQueryClient()
  const alumnos = useAlumnosDeCurso(curso.id)
  const [nomina, setNomina] = useState<EstadoNomina>({ tipo: 'ninguna' })
  const cantidad = alumnos.data?.length

  async function elegirNomina(archivo: File) {
    if (!archivo.name.toLowerCase().endsWith('.pdf')) {
      setNomina({ tipo: 'error', mensaje: 'La nómina del SIGE es un archivo .pdf' })
      return
    }
    if (archivo.size > TAMANO_MAXIMO) {
      setNomina({ tipo: 'error', mensaje: 'El archivo supera los 5 MB' })
      return
    }

    setNomina({ tipo: 'revisando', archivo })
    let siguiente: EstadoNomina
    try {
      const vista = await previsualizarCarga({ archivo, fuente: FUENTE_NOMINA, momento: null, anio: curso.anio })
      if (vista.anio !== curso.anio) {
        siguiente = { tipo: 'error', mensaje: `Esta nómina es de ${vista.anio}, no de ${curso.anio}` }
      } else if (vista.curso.id !== curso.id) {
        siguiente = { tipo: 'error', mensaje: `Esta nómina es de ${vista.curso.nombre}` }
      } else {
        siguiente = {
          tipo: 'lista',
          archivo,
          alumnos: vista.filas.length,
          // crear: alumno nuevo en el sistema. matricular, actualizar y sinCambios: ya existía.
          nuevos: vista.filas.filter((fila) => accion(fila) === 'crear').length,
          registrados: vista.filas.filter((fila) =>
            ['matricular', 'actualizar', 'sinCambios'].includes(accion(fila)),
          ).length,
          errores: vista.filas.filter((fila) => fila.estado === 'error').length,
          cargando: false,
        }
      }
    } catch (error) {
      siguiente = { tipo: 'error', mensaje: mensajeDeError(error, 'No pudimos revisar la nómina') }
    }
    // Si mientras tanto se eligió otro archivo, esta respuesta llegó tarde.
    setNomina((actual) => (actual.tipo === 'revisando' && actual.archivo === archivo ? siguiente : actual))
  }

  async function cargarNomina() {
    if (nomina.tipo !== 'lista') return
    setNomina({ ...nomina, cargando: true })
    try {
      const resultado = await confirmarCarga({
        archivo: nomina.archivo,
        fuente: FUENTE_NOMINA,
        momento: null,
        anio: curso.anio,
      })
      // La lista y el resumen de este curso cambian; también las fichas y el dashboard.
      await Promise.all([
        clienteConsultas.invalidateQueries({ queryKey: ['cursos', curso.id] }),
        clienteConsultas.invalidateQueries({ queryKey: ['alumnos'] }),
        clienteConsultas.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
      setNomina({ tipo: 'cargada', resultado })
    } catch (error) {
      setNomina({ tipo: 'error', mensaje: mensajeDeError(error, 'No se pudo cargar la nómina') })
    }
  }

  let estado: { etiqueta: string; insignia: string; barra: string; detalle: string }
  if (alumnos.isPending) {
    estado = { etiqueta: 'Cargando…', insignia: 'bg-slate-200 text-slate-800', barra: 'border-t-slate-300', detalle: 'Contando alumnos' }
  } else if (alumnos.isError || cantidad === undefined) {
    estado = { etiqueta: 'Error', insignia: 'bg-red-700 text-white', barra: 'border-t-red-500', detalle: 'No pudimos cargar la lista' }
  } else if (cantidad === 0) {
    estado = { etiqueta: 'Sin alumnos', insignia: 'bg-amber-300 text-amber-950', barra: 'border-t-amber-400', detalle: 'Sube la nómina o agrega alumnos a mano' }
  } else {
    estado = {
      etiqueta: 'Con alumnos',
      insignia: 'bg-emerald-700 text-white',
      barra: 'border-t-emerald-500',
      detalle: `${cantidad} ${cantidad === 1 ? 'alumno' : 'alumnos'} con matrícula activa`,
    }
  }

  const ocupada = nomina.tipo === 'revisando' || (nomina.tipo === 'lista' && nomina.cargando)

  return (
    <div
      className={`flex flex-col gap-3 rounded-lg border border-t-4 border-tinta/10 bg-italia-blanco p-4 dark:border-white/10 dark:bg-white/5 ${estado.barra}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{curso.nombre}</h3>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${estado.insignia}`}>
          {estado.etiqueta}
        </span>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm text-secundario">{estado.detalle}</p>
        {conEnlaceLista && cantidad ? (
          <Link
            to={`/?curso=${curso.id}`}
            className="text-sm font-medium text-verde-texto hover:underline dark:text-emerald-400"
          >
            Ver lista
          </Link>
        ) : null}
      </div>

      {nomina.tipo === 'revisando' && (
        <p role="status" className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-800">
          Revisando {nomina.archivo.name}…
        </p>
      )}

      {nomina.tipo === 'lista' && (
        <div className="rounded-md bg-emerald-100 p-3 text-sm text-emerald-950">
          <p className="font-semibold">
            Nómina con {nomina.alumnos} {nomina.alumnos === 1 ? 'alumno' : 'alumnos'}
          </p>
          <p className="mt-0.5">
            {nomina.nuevos} {nomina.nuevos === 1 ? 'nuevo' : 'nuevos'} · {nomina.registrados} ya{' '}
            {nomina.registrados === 1 ? 'registrado' : 'registrados'}
          </p>
          {nomina.errores > 0 && (
            <p className="mt-0.5">
              {nomina.errores} {nomina.errores === 1 ? 'fila tiene' : 'filas tienen'} errores y no se guardarán.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void cargarNomina()}
              disabled={nomina.cargando}
              className="rounded-md bg-verde-texto px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-900 disabled:opacity-60"
            >
              {nomina.cargando ? 'Cargando…' : 'Cargar nómina'}
            </button>
            <button
              type="button"
              onClick={() => setNomina({ tipo: 'ninguna' })}
              disabled={nomina.cargando}
              className="rounded-md px-3 py-1.5 text-xs font-semibold hover:bg-emerald-200 disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {nomina.tipo === 'cargada' && (
        <div role="status" className="rounded-md bg-emerald-100 p-3 text-sm text-emerald-950">
          <p className="font-semibold">
            Nómina cargada: {nomina.resultado.filasOk} de {nomina.resultado.filasTotales} filas
          </p>
          {nomina.resultado.errores.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {nomina.resultado.errores.slice(0, MAXIMO_ERRORES).map((error) => (
                <li key={`${error.fila}-${error.campo}`}>
                  Fila {error.fila}: {error.mensaje}
                </li>
              ))}
              {nomina.resultado.errores.length > MAXIMO_ERRORES && (
                <li>y {nomina.resultado.errores.length - MAXIMO_ERRORES} errores más</li>
              )}
            </ul>
          )}
        </div>
      )}

      {nomina.tipo === 'error' && (
        <div role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-900">
          <p>{nomina.mensaje}</p>
          <button
            type="button"
            onClick={() => setNomina({ tipo: 'ninguna' })}
            className="mt-1 text-xs font-semibold underline"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="mt-auto grid grid-cols-2 gap-2">
        <button type="button" onClick={alAgregar} disabled={ocupada} className={BOTON}>
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600">
            <path d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
          </svg>
          Agregar alumno
        </button>

        <label className={`${BOTON} ${ocupada ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}>
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600">
            <path
              fillRule="evenodd"
              d="M10 3a1 1 0 0 1 .7.3l4 4a1 1 0 0 1-1.4 1.4L11 6.4V16a1 1 0 1 1-2 0V6.4L6.7 8.7a1 1 0 0 1-1.4-1.4l4-4A1 1 0 0 1 10 3Z"
              clipRule="evenodd"
            />
          </svg>
          Subir nómina
          <input
            type="file"
            accept=".pdf"
            className="sr-only"
            disabled={ocupada}
            aria-label={`Nómina del SIGE de ${curso.nombre}`}
            onChange={(evento) => {
              const archivo = evento.target.files?.[0]
              if (archivo) void elegirNomina(archivo)
              // Permite volver a elegir el mismo archivo después de corregirlo.
              evento.target.value = ''
            }}
          />
        </label>
      </div>
    </div>
  )
}