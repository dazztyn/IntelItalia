// shortcut: pdfjs-dist 3 (CommonJS) porque Jest no carga la 4 ni la 5, que solo traen
// módulos ES; subir de versión cuando el backend use módulos ES.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.js';
import { TextoPdf } from '../interfaces/archivo-asistencia.interface';
import { FormatoInvalidoError } from './comun';

/** Textos del PDF con su posición. Es lo único que depende de la librería. */
export async function extraerTextos(contenido: Buffer): Promise<TextoPdf[]> {
  let documento: Awaited<ReturnType<typeof getDocument>['promise']>;
  try {
    documento = await getDocument({
      data: new Uint8Array(contenido),
      // Mitigación del CVE-2024-4367: nunca evaluar código de las fuentes del PDF.
      isEvalSupported: false,
      verbosity: 0,
    }).promise;
  } catch {
    throw new FormatoInvalidoError('El archivo no es un PDF válido');
  }

  try {
    const textos: TextoPdf[] = [];
    for (let pagina = 1; pagina <= documento.numPages; pagina++) {
      const { items } = await (
        await documento.getPage(pagina)
      ).getTextContent();
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue;
        textos.push({
          pagina,
          x: item.transform[4] as number,
          y: item.transform[5] as number,
          texto: item.str.trim(),
        });
      }
    }
    return textos;
  } finally {
    await documento.destroy();
  }
}
