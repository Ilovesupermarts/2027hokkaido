/**
 * Admin-only PDF rasterizer (lazy-loaded so pdf.js never ships in the main app bundle).
 *
 * Booking PDFs are rendered page-by-page into JPEG data URLs which are then uploaded
 * to the user's Google Drive alongside the original PDF. The main app displays those
 * page images in the zoomable lightbox document viewer, which avoids Google Drive's
 * CORS restrictions on fetching raw PDF bytes from a static GitHub Pages site.
 */
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export interface RenderedPdfPages {
  totalPages: number
  pages: { dataUrl: string; width: number; height: number }[]
}

export async function renderPdfFileToJpegPages(
  file: Blob,
  options: {
    targetWidth?: number
    quality?: number
    maxPages?: number
    onProgress?: (pageNumber: number, totalToRender: number) => void
  } = {},
): Promise<RenderedPdfPages> {
  const targetWidth = options.targetWidth ?? 1800
  const quality = options.quality ?? 0.85
  const maxPages = Math.max(1, options.maxPages ?? 15)

  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = getDocument({ data })
  let pdf: Awaited<typeof loadingTask.promise>
  try {
    pdf = await loadingTask.promise
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'PasswordException') {
      throw new Error(
        'This PDF is password-protected. Save an unlocked copy (e.g. Print → Save as PDF) and upload that instead.',
      )
    }
    throw new Error('Could not read this PDF file. It may be damaged.')
  }

  try {
    const totalPages = pdf.numPages
    const toRender = Math.min(totalPages, maxPages)
    const pages: RenderedPdfPages['pages'] = []

    for (let pageNumber = 1; pageNumber <= toRender; pageNumber += 1) {
      options.onProgress?.(pageNumber, toRender)
      const page = await pdf.getPage(pageNumber)
      const baseViewport = page.getViewport({ scale: 1 })
      // Cap very large page sizes (e.g. A0 posters) to keep JPEGs reasonable
      const scale = Math.min(
        targetWidth / baseViewport.width,
        2600 / baseViewport.height,
        6,
      )
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Could not create a canvas to render the PDF page.')
      }
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      pages.push({
        dataUrl: canvas.toDataURL('image/jpeg', quality),
        width: canvas.width,
        height: canvas.height,
      })
      page.cleanup()
      canvas.width = 0
      canvas.height = 0
    }

    return { totalPages, pages }
  } finally {
    void loadingTask.destroy()
  }
}
