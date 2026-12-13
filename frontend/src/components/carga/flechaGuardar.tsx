interface Props {
  /** true: todavía hay filas dudosas sin decidir; la flecha lleva a la primera. */
  porResolver: boolean
  alClic: () => void
}

export function FlechaGuardar({ porResolver, alClic }: Props) {
  const texto = porResolver ? 'Ir a las filas por resolver' : 'Bajar al botón Guardar'

  return (
    <button
      type="button"
      onClick={alClic}
      aria-label={texto}
      title={texto}
      className={`fixed bottom-4 left-1/2 z-40 flex h-12 w-12 -translate-x-1/2 animate-avisar items-center justify-center rounded-full text-white shadow-lg transition-opacity duration-300 starting:opacity-0 motion-reduce:animate-none ${
        porResolver ? 'bg-amber-700 hover:bg-amber-800' : 'bg-verde-fondo hover:bg-green-900'
      }`}
    >
      <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-6 w-6">
        <path
          fillRule="evenodd"
          d="M10 17a1 1 0 0 1-.7-.3l-5-5a1 1 0 1 1 1.4-1.4L9 13.6V4a1 1 0 1 1 2 0v9.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-5 5A1 1 0 0 1 10 17Z"
          clipRule="evenodd"
        />
      </svg>
    </button>
  )
}