import { getDocument, GlobalWorkerOptions, PasswordException, PasswordResponses } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { TextFrag } from './pdfLayout'
import { ImportError } from './tabular'

GlobalWorkerOptions.workerSrc = workerUrl

export const MAX_PDF_PAGES = 300

export class PdfPasswordError extends Error {
  constructor(public incorrect: boolean) {
    super(incorrect ? 'That password did not open the PDF.' : 'This PDF is password-protected.')
  }
}

/** Extract positioned text from a PDF entirely in the browser (pdf.js + local worker). */
export async function extractPdfText(data: ArrayBuffer, password?: string): Promise<{ frags: TextFrag[]; pages: number; chars: number }> {
  const task = getDocument({
    data: new Uint8Array(data),
    password,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    enableXfa: false,
    isOffscreenCanvasSupported: false,
    stopAtErrors: false,
  })
  let doc
  try {
    doc = await task.promise
  } catch (e) {
    if (e instanceof PasswordException) {
      throw new PdfPasswordError(e.code === PasswordResponses.INCORRECT_PASSWORD)
    }
    throw new ImportError('This PDF could not be opened. It may be damaged or not a real PDF.')
  }
  try {
    if (doc.numPages > MAX_PDF_PAGES) throw new ImportError(`This PDF has ${doc.numPages} pages. The limit is ${MAX_PDF_PAGES}; please export a shorter period.`)
    const frags: TextFrag[] = []
    let chars = 0
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const content = await page.getTextContent()
      for (const item of content.items) {
        if (!('str' in item)) continue
        chars += item.str.trim().length
        frags.push({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, page: p })
      }
      page.cleanup()
    }
    return { frags, pages: doc.numPages, chars }
  } finally {
    await task.destroy()
  }
}
