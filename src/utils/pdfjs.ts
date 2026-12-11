/**
 * Shared pdf.js entry point. Only ever imported lazily (dynamic `import()` or a
 * `React.lazy` component) so pdf.js and its worker never ship in the initial
 * main-app or admin bundles.
 */
import { GlobalWorkerOptions } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export {
  getDocument,
  RenderingCancelledException,
  TextLayer,
} from 'pdfjs-dist'
export type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
