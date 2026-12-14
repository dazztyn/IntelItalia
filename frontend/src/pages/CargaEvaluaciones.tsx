import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { confirmarCarga, previsualizarCarga, type EstadoFila } from '../api/cargas'
import { ErrorApi } from '../api/cliente'
import type { Curso } from '../api/types'
import { ModalResultadoCarga } from '../components/carga/modalResultadoCarga'
import { PestanasCarga } from '../components/carga/pestanasCarga'
import { SelectorPeriodo } from '../components/carga/selectorPeriodo'
import { TarjetaCurso } from '../components/carga/tarjetasCurso'
import {
  filasPorResolver,
  type EstadoArchivo,
  type EstadoPestana,
  type ResumenCurso,
} from '../components/carga/tipos'
import {
  anioEscolarPorDefecto,
  aniosDisponibles,
  NOMBRE_AREA,
  nombreMes,
  TIPOS_CARGA,
  type TipoCarga,
} from '../datos/tiposCarga'
import { useCargas, useCursos } from '../hooks/consultas'
import { FlechaGuardar } from '../components/carga/flechaGuardar'
import { useEnPantalla } from '../hooks/useEnPantalla'

const PENDIENTE: EstadoArchivo = { tipo: 'pendiente' }
const TAMANO_MAXIMO = 5 * 1024 * 1024 // el mismo límite que el backend
const DUDOSAS: EstadoFila[] = ['ambiguo', 'noEncontrado']
const ANIOS = aniosDisponibles()

/** Estados en que el curso ya tiene sus datos en el sistema. */
const SUBIDOS: EstadoArchivo['tipo'][] = ['guardado', 'previo']
/** Estados en que el curso tiene archivo (por guardar o ya guardado). */
const CON_ARCHIVO: EstadoArchivo['tipo'][] = ['listo', 'guardado', 'previo']

// Decisión del equipo pendiente:
// - true: "Guardar" se habilita solo cuando todos los cursos tienen archivo (diseño original).
// - false: basta con un archivo listo, porque los archivos no llegan de todos los cursos a la vez.
// En ambos casos, toda fila dudosa debe tener una decisión antes de guardar.
const EXIGIR_TODOS_LOS_CURSOS = false

function mensajeDeError(error: unknown, porDefecto: string): string {
  // El backend responde en español ("No existe el curso…", "Solo se aceptan archivos .pdf").
  return error instanceof ErrorApi ? error.message : porDefecto
}

/** Qué se envía como `momento`: el DIA lo necesita; la asistencia lo trae en el archivo. */
function momentoParaEnviar(tipo: TipoCarga, periodo: string | null): string | null {
  return tipo.periodo?.tipo === 'momento' ? periodo : null
}

export function CargaEvaluaciones() {
  const clienteConsultas = useQueryClient()
  const [anio, setAnio] = useState(anioEscolarPorDefecto)
  const cursos = useCursos(anio)
  const cargas = useCargas()
  const [tipoId, setTipoId] = useState(TIPOS_CARGA[0].id)
  // Período elegido por pestaña y año ("asistencia-2026" → "2026-09").
  const [periodos, setPeriodos] = useState<Record<string, string>>({})
  // Archivos por pestaña, año y período: cambiar cualquiera de los tres no pierde lo elegido.
  const [archivos, setArchivos] = useState<Record<string, Record<string, EstadoArchivo>>>({})
  const [guardando, setGuardando] = useState(false)
  const [resumen, setResumen] = useState<ResumenCurso[] | null>(null)
  const {
    elemento: botonGuardar,
    asignar: asignarBotonGuardar,
    visible: guardarVisible,
  } = useEnPantalla<HTMLButtonElement>()


  function irAlSiguientePaso() {
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pendiente = document.querySelector<HTMLElement>('[data-por-resolver]')
    const destino = !puedeGuardar && pendiente ? pendiente : botonGuardar
    destino?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' })
    // El foco queda en lo que hay que usar: el primer selector de fila o el botón.
    const enfocable = destino === botonGuardar ? botonGuardar : destino?.querySelector('select')
    enfocable?.focus({ preventScroll: true })
  }
  const tipo = TIPOS_CARGA.find((t) => t.id === tipoId) ?? TIPOS_CARGA[0]
  const periodoDe = (t: TipoCarga) => periodos[`${t.id}-${anio}`] ?? t.periodo?.porDefecto(anio) ?? null
  const claveDe = (t: TipoCarga) => `${t.id}-${anio}-${periodoDe(t) ?? ''}`
  const periodo = periodoDe(tipo)
  const clave = claveDe(tipo)

  function cursosDe(t: TipoCarga): Curso[] {
    return (cursos.data ?? []).filter((curso) => t.niveles.includes(curso.nivel))
  }

  function estadoDe(t: TipoCarga, cursoId: string): EstadoArchivo {
    const local = archivos[claveDe(t)]?.[cursoId]
    if (local) return local
    // Lo guardado antes (otra visita a la página). La lista viene de la más nueva a la más
    // vieja, así que la primera que coincide es la vigente. El cursoId ya fija el año.
    // El backend guarda `area: null` en la asistencia, y la pestaña no tiene área
    // (undefined): `?? null` iguala los dos casos. Una carga fallida no guardó nada.
    const periodoTab = periodoDe(t)
    const previa = cargas.data?.find(
      (carga) =>
        carga.cursoId === cursoId &&
        carga.fuente === t.fuente &&
        (carga.area ?? null) === (t.area ?? null) &&
        carga.momento === periodoTab &&
        carga.estado !== 'fallida',
    )
    return previa ? { tipo: 'previo', carga: previa } : PENDIENTE
  }

  const cursosDelTipo = cursosDe(tipo)

  const estadosPestanas: Record<string, EstadoPestana | undefined> = Object.fromEntries(
    TIPOS_CARGA.map((t) => {
      if (!t.fuente || cursos.isPending || cargas.isPending) return [t.id, undefined]
      const lista = cursosDe(t)
      const completo =
        lista.length > 0 && lista.every((curso) => SUBIDOS.includes(estadoDe(t, curso.id).tipo))
      return [t.id, completo ? 'completo' : 'pendiente']
    }),
  )

  function fijar(claveTab: string, cursoId: string, estado: EstadoArchivo) {
    setArchivos((previos) => ({
      ...previos,
      [claveTab]: { ...previos[claveTab], [cursoId]: estado },
    }))
  }

  async function elegirArchivo(curso: Curso, archivo: File) {
    if (!tipo.fuente) return
    const claveTab = clave

    const nombre = archivo.name.toLowerCase()
    if (!nombre.endsWith(tipo.extension)) {
      fijar(claveTab, curso.id, {
        tipo: 'invalido',
        archivo,
        mensaje:
          tipo.extension === '.xlsx' && nombre.endsWith('.xls')
            ? 'El archivo es .xls (formato antiguo): ábralo en Excel y guárdelo como .xlsx'
            : `Solo se aceptan archivos ${tipo.extension}`,
      })
      return
    }
    if (archivo.size > TAMANO_MAXIMO) {
      fijar(claveTab, curso.id, { tipo: 'invalido', archivo, mensaje: 'El archivo supera los 5 MB' })
      return
    }

    fijar(claveTab, curso.id, { tipo: 'verificando', archivo })

    let siguiente: EstadoArchivo
    try {
            const vista = await previsualizarCarga({
        archivo,
        fuente: tipo.fuente,
        momento: momentoParaEnviar(tipo, periodo),
        anio,
      })
      if (vista.anio !== anio) {
        siguiente = { tipo: 'invalido', archivo, mensaje: `Este archivo es de ${vista.anio}, no de ${anio}` }
      } else if (vista.curso.id !== curso.id) {
        siguiente = { tipo: 'invalido', archivo, mensaje: `Este archivo es de ${vista.curso.nombre}` }
      } else if (tipo.area && vista.area !== tipo.area) {
        siguiente = {
          tipo: 'invalido',
          archivo,
          mensaje: `Este archivo es de ${vista.area ? NOMBRE_AREA[vista.area] : 'otra prueba'}, no de ${NOMBRE_AREA[tipo.area]}`,
        }
      } else if (tipo.periodo?.tipo === 'mes' && periodo !== null && vista.momento !== periodo) {
        siguiente = {
          tipo: 'invalido',
          archivo,
          mensaje: `Este archivo es de ${nombreMes(vista.momento)}, no de ${nombreMes(periodo)}`,
        }
      } else {
        siguiente = {
          tipo: 'listo',
          archivo,
          filas: vista.filas.length,
          dudosas: vista.filas.filter((fila) => DUDOSAS.includes(fila.estado)),
          ocupados: vista.filas.flatMap((fila) =>
            fila.estado === 'encontrado' && fila.alumnoId ? [fila.alumnoId] : [],
          ),
          errores: vista.filas.filter((fila) => fila.estado === 'error').length,
          resoluciones: {},
        }
      }
    } catch (error) {
      siguiente = { tipo: 'invalido', archivo, mensaje: mensajeDeError(error, 'No pudimos revisar el archivo') }
    }

    // Si mientras tanto se eligió otro archivo para este curso, esta respuesta llegó tarde.
    setArchivos((previos) => {
      const actual = previos[claveTab]?.[curso.id]
      if (!actual || !('archivo' in actual) || actual.archivo !== archivo) return previos
      return { ...previos, [claveTab]: { ...previos[claveTab], [curso.id]: siguiente } }
    })
  }

  function resolver(cursoId: string, fila: number, alumnoId: string | null) {
    const estado = estadoDe(tipo, cursoId)
    if (estado.tipo !== 'listo') return
    fijar(clave, cursoId, {
      ...estado,
      resoluciones: { ...estado.resoluciones, [String(fila)]: alumnoId },
    })
  }

  const listos = cursosDelTipo.filter((curso) => estadoDe(tipo, curso.id).tipo === 'listo')
  const subidos = cursosDelTipo.filter((curso) => SUBIDOS.includes(estadoDe(tipo, curso.id).tipo))
  const conArchivo = cursosDelTipo.filter((curso) => CON_ARCHIVO.includes(estadoDe(tipo, curso.id).tipo))
  // Nada se descarta sin que el usuario lo elija: cada fila dudosa necesita una decisión.
  const todoResuelto = listos.every((curso) => {
    const estado = estadoDe(tipo, curso.id)
    return estado.tipo === 'listo' && filasPorResolver(estado) === 0
  })
  const cursosCubiertos = !EXIGIR_TODOS_LOS_CURSOS || conArchivo.length === cursosDelTipo.length
  const puedeGuardar =
    tipo.fuente !== null && listos.length > 0 && todoResuelto && cursosCubiertos && !guardando

  async function guardar() {
    if (!tipo.fuente) return
    const claveTab = clave
    const momento = momentoParaEnviar(tipo, periodo)
    setGuardando(true)
    const resultados: ResumenCurso[] = []

    // Uno por uno: el informe sale en orden y el servidor no recibe todo de golpe.
    for (const curso of listos) {
      const estado = estadoDe(tipo, curso.id)
      if (estado.tipo !== 'listo') continue
      try {
                const resultado = await confirmarCarga(
          { archivo: estado.archivo, fuente: tipo.fuente, momento, anio },
          estado.resoluciones,
        )
        fijar(claveTab, curso.id, { tipo: 'guardado', resultado })
        resultados.push({ curso: curso.nombre, resultado })
      } catch (error) {
        const mensaje = mensajeDeError(error, 'No se pudo guardar el archivo')
        fijar(claveTab, curso.id, { tipo: 'invalido', archivo: estado.archivo, mensaje })
        resultados.push({ curso: curso.nombre, error: mensaje })
      }
    }

    setGuardando(false)
    await Promise.all([
      clienteConsultas.invalidateQueries({ queryKey: ['alumnos'] }),
      clienteConsultas.invalidateQueries({ queryKey: ['cargas'] }),
      clienteConsultas.invalidateQueries({ queryKey: ['cursos'] }),
      clienteConsultas.invalidateQueries({ queryKey: ['dashboard'] }),
    ])
    setResumen(resultados)
  }

  function contenidoPanel() {
    if (!tipo.fuente) {
      return (
        <div className="flex h-full min-h-72 flex-col items-center justify-center text-center text-secundario">
          <p className="text-lg font-semibold">{tipo.etiqueta}: próximamente</p>
          <p className="mt-1 max-w-sm text-sm">
            Esta carga se habilita cuando el sistema reciba el formato real del archivo.
          </p>
        </div>
      )
    }
    if (cursos.isPending) return <p className="text-sm text-secundario">Cargando cursos…</p>
    if (cursos.isError) return <p className="text-sm text-secundario">No pudimos cargar los cursos.</p>
    if (cursos.data.length === 0) {
      return <p className="text-sm text-secundario">No hay cursos creados para {anio}.</p>
    }
    if (cursosDelTipo.length === 0) {
      return (
        <p className="text-sm text-secundario">
          No hay cursos de los niveles en que se aplica esta carga.
        </p>
      )
    }

    return (
      <>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{tipo.etiqueta}</h2>
            <p className="text-sm text-secundario">{tipo.descripcion}</p>
          </div>
          {tipo.periodo && periodo && (
            <SelectorPeriodo
              etiqueta={tipo.periodo.etiqueta}
              opciones={tipo.periodo.opciones(anio)}
              valor={periodo}
              alCambiar={(valor) =>
                setPeriodos((previos) => ({ ...previos, [`${tipo.id}-${anio}`]: valor }))
              }
              completos={subidos.length}
              total={cursosDelTipo.length}
              deshabilitado={guardando}
            />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cursosDelTipo.map((curso) => (
            <TarjetaCurso
              key={curso.id}
              curso={curso}
              estado={estadoDe(tipo, curso.id)}
              extension={tipo.extension}
              deshabilitada={guardando}
              alElegirArchivo={(archivo) => void elegirArchivo(curso, archivo)}
              alResolver={(fila, alumnoId) => resolver(curso.id, fila, alumnoId)}
            />
          ))}
        </div>
      </>
    )
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Carga de evaluaciones y asistencia</h1>
          <p className="text-sm text-secundario">Elige el tipo de carga y sube un archivo por curso.</p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Año escolar
          <select
            value={anio}
            onChange={(evento) => setAnio(Number(evento.target.value))}
            disabled={guardando}
            className="rounded-md border border-tinta/20 bg-white px-3 py-2 dark:border-white/20 dark:bg-noche"
          >
            {ANIOS.map((opcion) => (
              <option key={opcion} value={opcion}>
                {opcion}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 rounded-2xl bg-linear-to-br from-verde-fondo to-green-900 p-4 shadow-lg md:p-6">
        <div className="flex flex-col md:flex-row">
          <PestanasCarga
            tipos={TIPOS_CARGA}
            activo={tipo.id}
            estados={estadosPestanas}
            alElegir={setTipoId}
          />

          <section
            id="panel-carga"
            role="tabpanel"
            className="min-h-80 flex-1 rounded-xl bg-white p-5 text-tinta md:p-6 dark:bg-noche dark:text-italia-blanco"
          >
            {contenidoPanel()}
          </section>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-4">
          {tipo.fuente && cursosDelTipo.length > 0 && (
            <p className="text-sm text-white/90">
              {conArchivo.length} de {cursosDelTipo.length} cursos con archivo
            </p>
          )}
          <button
            type="button"
            ref={asignarBotonGuardar}
            onClick={() => void guardar()}
            disabled={!puedeGuardar}
            className={`rounded-md px-6 py-2.5 font-semibold transition-colors ${
              puedeGuardar
                ? 'bg-white text-verde-texto hover:bg-italia-blanco'
                : 'cursor-not-allowed bg-white/25 text-white/60'
            }`}
          >
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
            {listos.length > 0 && !guardando && !guardarVisible && (
        <FlechaGuardar porResolver={!todoResuelto} alClic={irAlSiguientePaso} />
      )}
      <ModalResultadoCarga resumen={resumen} alCerrar={() => setResumen(null)} />
    </div>
  )
}