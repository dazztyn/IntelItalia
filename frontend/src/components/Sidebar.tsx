import { NavLink } from 'react-router'
import type { Permiso } from '../api/types'
import { useSesion } from '../hooks/useSession'
import { useTeclaEscape } from '../hooks/useEscape'
import { CapaDifusa } from './CapaDifusa'

interface OpcionMenu {
  texto: string
  /** null: la página todavía no existe. */
  ruta: string | null
  /** Basta con tener uno. Sin permisos, la ve todo usuario con sesión. */
  permisos?: Permiso[]
}

const OPCIONES: OpcionMenu[] = [
  { texto: 'Vista general', ruta: '/' },
  { texto: 'Carga de cursos', ruta: null, permisos: ['cargas.notas'] },
  { texto: 'Carga de evaluaciones y asistencia', ruta: '/cargas', permisos: ['cargas.evaluaciones'] },
  { texto: 'Vista de alertas', ruta: null, permisos: ['alertas.ver'] },
  { texto: 'Administrar usuarios', ruta: null, permisos: ['usuarios.gestionar'] },
]

interface Props {
  abierto: boolean
  alCerrar: () => void
  alAlternar: () => void
}

export function Sidebar({ abierto, alCerrar, alAlternar }: Props) {
  const { tienePermiso } = useSesion()
  useTeclaEscape(abierto, alCerrar)

  const visibles = OPCIONES.filter(
    (opcion) => !opcion.permisos || opcion.permisos.some((permiso) => tienePermiso(permiso)),
  )

  return (
    <>
      <CapaDifusa visible={abierto} alClic={alCerrar} className="z-10" />

      <aside
        id="menu-lateral"
        aria-label="Menú principal"
        inert={!abierto}
        className={`fixed inset-y-0 left-0 z-20 flex w-72 max-w-[85vw] flex-col bg-linear-to-br from-verde-fondo to-green-900 pt-20 text-white shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none ${
          abierto ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <nav>
          <ul className="flex flex-col gap-1 px-3">
            {visibles.map((opcion) => (
              <li key={opcion.texto}>
                {opcion.ruta ? (
                  <NavLink
                    to={opcion.ruta}
                    end
                    onClick={alCerrar}
                    className={({ isActive }) =>
                      `block rounded-md px-3 py-2.5 font-medium ${
                        isActive
                          ? 'bg-white/20'
                          : 'hover:bg-black/20 in-[.modo-senalar]:hover:bg-transparent'
                      }`
                    }
                  >
                    {opcion.texto}
                  </NavLink>
                ) : (
                  <span className="flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-white/90">
                    {opcion.texto}
                    <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-xs">
                      Pronto
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      {/* Pestaña del borde: deja claro que el menú existe. Viaja con la sidebar (mismo ancho
          y misma duración) y su flecha gira para indicar que vuelve a cerrarlo. */}
      <button
        type="button"
        onClick={alAlternar}
        aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={abierto}
        aria-controls="menu-lateral"
        className={`fixed left-0 top-1/2 z-30 flex h-14 w-6 -translate-y-1/2 items-center justify-center rounded-r-full bg-verde-fondo text-white shadow-lg transition-transform duration-300 ease-out hover:bg-green-900 motion-reduce:transition-none ${
          abierto ? 'translate-x-[min(18rem,85vw)]' : 'translate-x-0'
        }`}
      >
        <span
          aria-hidden="true"
          className={`block h-2.5 w-2.5 border-t-2 border-r-2 border-current transition-transform duration-300 motion-reduce:transition-none ${
            abierto ? 'ml-0.5 rotate-[225deg]' : '-ml-0.5 rotate-45'
          }`}
        />
      </button>
    </>
  )
}