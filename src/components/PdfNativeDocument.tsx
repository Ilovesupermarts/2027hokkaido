/**
 * Native PDF renderer for the lightbox document viewer (lazy-loaded via
 * `React.lazy`, so pdf.js is only downloaded when someone opens a booking PDF).
 *
 * Each page renders to a canvas plus a transparent pdf.js text layer, so real text
 * can be selected and copied. Pages render only while near the viewport, and
 * re-render at a sharper resolution shortly after the zoom level settles. While
 * zooming, the text layer tracks the page live through `--total-scale-factor`.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  getDocument,
  RenderingCancelledException,
  TextLayer,
  type PDFDocumentProxy,
  type RenderTask,
} from '../utils/pdfjs'
import './pdfTextLayer.css'

interface PdfNativeDocumentProps {
  data: ArrayBuffer
  zoom: number
  scrollRoot: HTMLDivElement | null
  title: string
  onLoaded: (pageCount: number) => void
  onError: (error: Error) => void
}

interface PageSize {
  width: number
  height: number
}

/** Keeps each canvas well under iOS Safari's ~16.7M pixel canvas limit. */
const MAX_CANVAS_PIXELS = 12_000_000
const RERENDER_DEBOUNCE_MS = 180
const NEAR_VIEWPORT_MARGIN = '1200px 0px'

export default function PdfNativeDocument({
  data,
  zoom,
  scrollRoot,
  title,
  onLoaded,
  onError,
}: PdfNativeDocumentProps) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [pageSizes, setPageSizes] = useState<PageSize[]>([])
  const onLoadedRef = useRef(onLoaded)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onLoadedRef.current = onLoaded
    onErrorRef.current = onError
  }, [onError, onLoaded])

  useEffect(() => {
    let cancelled = false
    const task = getDocument({ data: new Uint8Array(data.slice(0)) })
    task.promise
      .then(async (doc) => {
        const sizes: PageSize[] = []
        for (let i = 1; i <= doc.numPages; i += 1) {
          const page = await doc.getPage(i)
          const viewport = page.getViewport({ scale: 1 })
          sizes.push({ width: viewport.width, height: viewport.height })
          if (cancelled) return
        }
        if (cancelled) return
        setPdf(doc)
        setPageSizes(sizes)
        onLoadedRef.current(doc.numPages)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const name = err instanceof Error ? err.name : ''
        onErrorRef.current(
          new Error(
            name === 'PasswordException'
              ? 'This PDF is password-protected.'
              : 'Could not open this PDF.',
          ),
        )
      })
    return () => {
      cancelled = true
      void task.destroy()
    }
  }, [data])

  if (!pdf || pageSizes.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-xs font-medium text-[#5c6f7f]">
        Opening PDF…
      </div>
    )
  }

  return (
    <div
      className="mx-auto flex flex-col gap-2 p-2 sm:gap-3 sm:p-3"
      style={{ width: `${zoom * 100}%` }}
    >
      {pageSizes.map((size, idx) => (
        <NativePdfPage
          key={idx}
          pdf={pdf}
          pageNumber={idx + 1}
          pageCount={pageSizes.length}
          size={size}
          scrollRoot={scrollRoot}
          title={title}
        />
      ))}
    </div>
  )
}

interface NativePdfPageProps {
  pdf: PDFDocumentProxy
  pageNumber: number
  pageCount: number
  size: PageSize
  scrollRoot: HTMLDivElement | null
  title: string
}

function NativePdfPage({
  pdf,
  pageNumber,
  pageCount,
  size,
  scrollRoot,
  title,
}: NativePdfPageProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasHolderRef = useRef<HTMLDivElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const renderedScaleRef = useRef(0)
  const textLayerStateRef = useRef<'idle' | 'rendering' | 'done'>('idle')
  const [cssWidth, setCssWidth] = useState(0)
  const [renderWidth, setRenderWidth] = useState(0)
  const [isNear, setIsNear] = useState(false)

  // Track the page's on-screen width (changes with zoom and window size)
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0)
      setCssWidth(width)
      // First measurement renders immediately; later ones are debounced below
      setRenderWidth((prev) => (prev === 0 ? width : prev))
    })
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  // Only render pages near the visible area of the scroll container
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const observer = new IntersectionObserver(
      (entries) => setIsNear(entries.some((e) => e.isIntersecting)),
      { root: scrollRoot, rootMargin: NEAR_VIEWPORT_MARGIN },
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [scrollRoot])

  // Re-render the canvas sharply once zooming settles
  useEffect(() => {
    if (cssWidth <= 0 || renderWidth === 0 || cssWidth === renderWidth) return
    const timer = window.setTimeout(
      () => setRenderWidth(cssWidth),
      RERENDER_DEBOUNCE_MS,
    )
    return () => window.clearTimeout(timer)
  }, [cssWidth, renderWidth])

  // Canvas rendering
  useEffect(() => {
    const holder = canvasHolderRef.current
    if (!holder) return
    if (!isNear || renderWidth <= 0) {
      // Release far-away canvases to keep memory low on phones
      if (!isNear && holder.firstChild) {
        const old = holder.firstChild as HTMLCanvasElement
        old.width = 0
        old.height = 0
        holder.replaceChildren()
        renderedScaleRef.current = 0
      }
      return
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const wanted = (renderWidth * dpr) / size.width
    const cap = Math.sqrt(MAX_CANVAS_PIXELS / (size.width * size.height))
    const scale = Math.min(wanted, cap)
    if (
      renderedScaleRef.current > 0 &&
      Math.abs(renderedScaleRef.current - scale) / scale < 0.04
    ) {
      return
    }

    let cancelled = false
    let renderTask: RenderTask | null = null
    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        const viewport = page.getViewport({ scale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        canvas.className = 'absolute inset-0 block h-full w-full'
        canvas.setAttribute('aria-hidden', 'true')
        renderTask = page.render({ canvas, viewport })
        await renderTask.promise
        if (cancelled) return
        // Swap in the finished canvas so there is never a blank flash
        const old = holder.firstChild as HTMLCanvasElement | null
        holder.replaceChildren(canvas)
        if (old) {
          old.width = 0
          old.height = 0
        }
        renderedScaleRef.current = scale
      } catch (err) {
        // A cancelled render is expected when zooming; on a real failure the
        // page stays white but its text layer still works.
        if (!(err instanceof RenderingCancelledException)) {
          renderedScaleRef.current = 0
        }
      }
    })()

    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [isNear, pageNumber, pdf, renderWidth, size.height, size.width])

  // Selectable text layer (rendered once; scales via CSS custom property)
  useEffect(() => {
    const container = textLayerRef.current
    if (!container || !isNear || textLayerStateRef.current !== 'idle') return
    textLayerStateRef.current = 'rendering'
    let cancelled = false
    let textLayer: TextLayer | null = null

    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        textLayer = new TextLayer({
          textContentSource: page.streamTextContent({
            includeMarkedContent: true,
            disableNormalization: true,
          }),
          container,
          viewport: page.getViewport({ scale: 1 }),
        })
        await textLayer.render()
        if (cancelled) return
        const endOfContent = document.createElement('div')
        endOfContent.className = 'endOfContent'
        container.append(endOfContent)
        textLayerStateRef.current = 'done'
      } catch {
        if (!cancelled) textLayerStateRef.current = 'idle'
      }
    })()

    return () => {
      if (textLayerStateRef.current === 'rendering') {
        cancelled = true
        textLayer?.cancel()
        container.replaceChildren()
        textLayerStateRef.current = 'idle'
      }
    }
  }, [isNear, pageNumber, pdf])

  // Mirror pdf.js viewer behaviour: while dragging a selection, stretch the
  // end-of-content element so selection doesn't jump around between lines.
  useEffect(() => {
    const container = textLayerRef.current
    if (!container) return
    const onDown = () => container.classList.add('selecting')
    const onUp = () => container.classList.remove('selecting')
    container.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      container.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  const scaleFactor = cssWidth > 0 ? cssWidth / size.width : 1

  return (
    <div
      ref={hostRef}
      data-pdf-page={pageNumber}
      title={`${title} — page ${pageNumber} of ${pageCount}`}
      className="pdf-native-page relative w-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.18)]"
      style={
        {
          aspectRatio: `${size.width} / ${size.height}`,
          '--total-scale-factor': scaleFactor,
        } as CSSProperties
      }
    >
      <div ref={canvasHolderRef} className="absolute inset-0" />
      <div ref={textLayerRef} className="textLayer" />
    </div>
  )
}
