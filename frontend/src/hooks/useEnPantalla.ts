import { useEffect, useRef, useState } from 'react'

/** Si el elemento se ve en pantalla (al menos la mitad), según un IntersectionObserver. */
export function useEnPantalla<T extends Element>() {
  const ref = useRef<T>(null)
  // Parte en true: así nada aparece antes de que el observador mida.
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const elemento = ref.current
    if (!elemento) return
    const observador = new IntersectionObserver(
      ([entrada]) => setVisible(entrada.isIntersecting),
      { threshold: 0.5 },
    )
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  return { ref, visible }
}