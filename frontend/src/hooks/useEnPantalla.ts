import { useEffect, useState } from 'react'


export function useEnPantalla<T extends Element>() {
  const [elemento, setElemento] = useState<T | null>(null)
  // Parte en true: así nada aparece antes de que el observador mida.
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    if (!elemento) return
    const observador = new IntersectionObserver(
      ([entrada]) => setVisible(entrada.isIntersecting),
      { threshold: 0 },
    )
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [elemento])

  return { elemento, asignar: setElemento, visible }
}