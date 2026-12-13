interface Props {
  alClic: () => void
}

export function FlechaGuardar({ alClic }: Props) {
  return (
    <button
      type="button"
      onClick={alClic}
      aria-label="Bajar al botón Guardar"
      title="Hay archivos listos para guardar"
      className="fixed bottom-4 left-1/2 z-40 flex h-12 w-12 -translate-x-1/2 animate-avisar items-center justify-center rounded-full bg-verde-fondo text-white shadow-lg transition-opacity duration-300 hover:bg-green-900 starting:opacity-0 motion-reduce:animate-none"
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