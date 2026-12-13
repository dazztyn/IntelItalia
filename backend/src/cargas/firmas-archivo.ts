export const FIRMAS_ARCHIVO = {
  XLSX: [0x50, 0x4b, 0x03, 0x04],
  PDF: [0x25, 0x50, 0x44, 0x46],
} as const;

export function tieneFirma(buffer: Buffer, firma: readonly number[]): boolean {
  if (buffer.length < firma.length) return false;
  return firma.every((byte, indice) => buffer[indice] === byte);
}
