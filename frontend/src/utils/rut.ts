export function normalizarRut(valor: string): string {
  const limpio = valor.replace(/[.\s]/g, '').toUpperCase()
  if (limpio.includes('-')) {
    const [cuerpo, dv] = limpio.split('-')
    return `${cuerpo.replace(/^0+/, '')}-${dv}`
  }
  return `${limpio.slice(0, -1).replace(/^0+/, '')}-${limpio.slice(-1)}`
}

function digitoVerificador(cuerpo: string): string {
  let suma = 0
  let multiplicador = 2
  for (const digito of cuerpo.split('').reverse()) {
    suma += Number(digito) * multiplicador
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1
  }
  const resto = 11 - (suma % 11)
  if (resto === 11) return '0'
  if (resto === 10) return 'K'
  return String(resto)
}
export function esRutValido(valor: string): boolean {
  const coincidencia = /^(\d{1,8})-([\dK])$/.exec(normalizarRut(valor))
  if (!coincidencia) return false
  const [, cuerpo, dv] = coincidencia
  return Number(cuerpo) > 0 && digitoVerificador(cuerpo) === dv
}