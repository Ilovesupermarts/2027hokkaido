import {
  ExternalLink,
  FileText,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { StopPhotoImg } from './StopPhotoImg'

export interface LightboxDocument {
  /** Rendered page image URLs (Google Drive inline URLs). */
  pages: string[]
  /** Google Drive embeddable viewer URL, used when no rendered pages exist. */
  embedUrl?: string
  /** Google Drive "open original file" URL. */
  viewUrl?: string
  fileName?: string
}

interface PdfDocumentViewerProps {
  document: LightboxDocument
  title: string
}

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 1.25
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 24

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

interface ZoomAnchor {
  ratioX: number
  ratioY: number
  viewportX: number
  viewportY: number
}

/**
 * Zoomable, scrollable multi-page document viewer shown inside `PhotoLightbox`
 * for booking PDF attachments. Supports toolbar +/- buttons, pinch-to-zoom,
 * Ctrl/⌘ + wheel zoom, double-tap / double-click zoom, mouse drag panning and
 * keyboard shortcuts (+, -, 0).
 */
export function PdfDocumentViewer({ document: doc, title }: PdfDocumentViewerProps) {
  const [zoom, setZoom] = useState(1)
  const [currentPage, setCurrentPage] = useState(1)
  const [isPanning, setIsPanning] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(1)
  const pendingAnchorRef = useRef<ZoomAnchor | null>(null)
  const pageCount = doc.pages.length
  const hasPages = pageCount > 0

  const applyZoom = useCallback(
    (nextZoom: number, viewportX?: number, viewportY?: number) => {
      const el = scrollRef.current
      const bounded = clampZoom(nextZoom)
      if (!el || Math.abs(bounded - zoomRef.current) < 0.001) return
      const vx = viewportX ?? el.clientWidth / 2
      const vy = viewportY ?? el.clientHeight / 2
      pendingAnchorRef.current = {
        ratioX: el.scrollWidth > 0 ? (el.scrollLeft + vx) / el.scrollWidth : 0,
        ratioY:
          el.scrollHeight > 0 ? (el.scrollTop + vy) / el.scrollHeight : 0,
        viewportX: vx,
        viewportY: vy,
      }
      zoomRef.current = bounded
      setZoom(bounded)
    },
    [],
  )

  // Keep the point under the pinch/cursor/viewport-centre fixed while zooming
  useLayoutEffect(() => {
    const el = scrollRef.current
    const anchor = pendingAnchorRef.current
    if (!el || !anchor) return
    pendingAnchorRef.current = null
    el.scrollLeft = anchor.ratioX * el.scrollWidth - anchor.viewportX
    el.scrollTop = anchor.ratioY * el.scrollHeight - anchor.viewportY
  }, [zoom])

  const zoomIn = useCallback(
    () => applyZoom(zoomRef.current * ZOOM_STEP),
    [applyZoom],
  )
  const zoomOut = useCallback(
    () => applyZoom(zoomRef.current / ZOOM_STEP),
    [applyZoom],
  )
  const resetZoom = useCallback(() => applyZoom(1), [applyZoom])

  // Track which page is in the middle of the viewport
  const updateCurrentPage = useCallback(() => {
    const el = scrollRef.current
    if (!el || pageCount <= 1) return
    const middle = el.scrollTop + el.clientHeight / 2
    const pageEls = el.querySelectorAll<HTMLElement>('[data-pdf-page]')
    let found = 1
    pageEls.forEach((pageEl, idx) => {
      if (pageEl.offsetTop <= middle) found = idx + 1
    })
    setCurrentPage(found)
  }, [pageCount])

  // Keyboard zoom shortcuts
  useEffect(() => {
    if (!hasPages) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        zoomIn()
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        zoomOut()
      } else if (e.key === '0') {
        e.preventDefault()
        resetZoom()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasPages, resetZoom, zoomIn, zoomOut])

  // Native pinch-to-zoom, double-tap zoom and Ctrl/⌘ + wheel zoom
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !hasPages) return

    let pinch: { startDist: number; startZoom: number } | null = null
    let lastTap: { time: number; x: number; y: number } | null = null
    let singleTouchMoved = false

    const localPoint = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect()
      return { x: clientX - rect.left, y: clientY - rect.top }
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const [a, b] = [e.touches[0], e.touches[1]]
        pinch = {
          startDist: Math.max(
            1,
            Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          ),
          startZoom: zoomRef.current,
        }
        lastTap = null
      } else if (e.touches.length === 1) {
        singleTouchMoved = false
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (pinch && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault()
        const [a, b] = [e.touches[0], e.touches[1]]
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
        const mid = localPoint(
          (a.clientX + b.clientX) / 2,
          (a.clientY + b.clientY) / 2,
        )
        applyZoom((pinch.startZoom * dist) / pinch.startDist, mid.x, mid.y)
      } else if (e.touches.length === 1) {
        singleTouchMoved = true
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        pinch = null
        lastTap = null
        return
      }
      if (e.touches.length > 0 || singleTouchMoved) return
      const touch = e.changedTouches[0]
      if (!touch) return
      const now = performance.now()
      if (
        lastTap &&
        now - lastTap.time <= DOUBLE_TAP_MS &&
        Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) <=
          DOUBLE_TAP_PX
      ) {
        if (e.cancelable) e.preventDefault()
        const point = localPoint(touch.clientX, touch.clientY)
        applyZoom(zoomRef.current > 1.05 ? 1 : 2.5, point.x, point.y)
        lastTap = null
      } else {
        lastTap = { time: now, x: touch.clientX, y: touch.clientY }
      }
    }

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      if (e.cancelable) e.preventDefault()
      const point = localPoint(e.clientX, e.clientY)
      const factor = Math.exp(-e.deltaY * 0.0025)
      applyZoom(zoomRef.current * factor, point.x, point.y)
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: false })
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('wheel', onWheel)
    }
  }, [applyZoom, hasPages])

  // Desktop mouse drag-to-pan
  const panRef = useRef<{
    x: number
    y: number
    left: number
    top: number
  } | null>(null)

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current
    if (!el || e.button !== 0) return
    e.preventDefault()
    panRef.current = {
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    }
    setIsPanning(true)
  }

  useEffect(() => {
    if (!isPanning) return
    const onMove = (e: MouseEvent) => {
      const el = scrollRef.current
      const pan = panRef.current
      if (!el || !pan) return
      el.scrollLeft = pan.left - (e.clientX - pan.x)
      el.scrollTop = pan.top - (e.clientY - pan.y)
    }
    const onUp = () => {
      panRef.current = null
      setIsPanning(false)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [isPanning])

  const toolbarBtnCls =
    'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#12354e] transition-colors hover:bg-[#12354e]/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:h-9 sm:w-9'

  return (
    <div className="flex w-[calc(100vw-56px)] max-w-[920px] flex-col sm:w-[calc(100vw-112px)]">
      {/* Toolbar */}
      <div
        data-lightbox-controls="true"
        className="mb-2 flex items-center justify-between gap-2 rounded-[6px] bg-[#f4f1ea] px-1.5 py-1 pr-7 sm:pr-8"
      >
        <div className="flex min-w-0 items-center gap-1.5 pl-1 text-[#12354e]">
          <FileText className="h-4 w-4 shrink-0" />
          <span className="truncate text-xs font-bold sm:text-sm">
            {doc.fileName || title}
          </span>
          {pageCount > 1 && (
            <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold text-[#5c6f7f] ring-1 ring-black/10">
              {currentPage}/{pageCount}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {hasPages && (
            <>
              <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= MIN_ZOOM + 0.001}
                aria-label="Zoom out"
                title="Zoom out (−)"
                className={toolbarBtnCls}
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={resetZoom}
                aria-label="Reset zoom to fit width"
                title="Fit width (0)"
                className="h-8 min-w-[3.25rem] cursor-pointer rounded-lg px-1 font-mono-code text-[0.6875rem] font-bold text-[#12354e] transition-colors hover:bg-[#12354e]/10 sm:h-9"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= MAX_ZOOM - 0.001}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className={toolbarBtnCls}
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              {zoom > 1.001 && (
                <button
                  type="button"
                  onClick={resetZoom}
                  aria-label="Fit page width"
                  title="Fit width"
                  className={`${toolbarBtnCls} hidden sm:flex`}
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              )}
            </>
          )}
          {doc.viewUrl && (
            <a
              href={doc.viewUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open original PDF in Google Drive"
              aria-label="Open original PDF in Google Drive"
              className={toolbarBtnCls}
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>

      {/* Scrollable, zoomable page area */}
      {hasPages ? (
        <div
          ref={scrollRef}
          data-lightbox-pan="true"
          onScroll={updateCurrentPage}
          onMouseDown={handleMouseDown}
          onDoubleClick={(e) => {
            const el = scrollRef.current
            if (!el) return
            const rect = el.getBoundingClientRect()
            applyZoom(
              zoomRef.current > 1.05 ? 1 : 2,
              e.clientX - rect.left,
              e.clientY - rect.top,
            )
          }}
          className={`h-[calc(100dvh-210px)] overflow-auto overscroll-contain rounded-[4px] bg-[#e6e2d9] sm:h-[calc(100dvh-220px)] ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{ touchAction: 'pan-x pan-y' }}
          aria-label={`${title} — ${pageCount} page${pageCount === 1 ? '' : 's'}`}
        >
          <div
            className="flex flex-col gap-2 p-2 sm:gap-3 sm:p-3"
            style={{ width: `${zoom * 100}%` }}
          >
            {doc.pages.map((pageUrl, idx) => (
              <div
                key={`${pageUrl}-${idx}`}
                data-pdf-page={idx + 1}
                className="relative min-h-[120px] w-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.18)]"
              >
                <StopPhotoImg
                  rawUrl={pageUrl}
                  alt={`${title} — page ${idx + 1} of ${pageCount}`}
                  draggable={false}
                  loading={idx < 2 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="block h-auto w-full select-none"
                />
              </div>
            ))}
          </div>
        </div>
      ) : doc.embedUrl ? (
        <div className="h-[calc(100dvh-210px)] overflow-hidden rounded-[4px] bg-[#e6e2d9] sm:h-[calc(100dvh-220px)]">
          <iframe
            src={doc.embedUrl}
            title={`${title} PDF viewer`}
            allow="fullscreen"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <div className="flex h-40 items-center justify-center rounded-[4px] bg-[#f4f1ea] px-4 text-center text-xs font-medium text-[#5c6f7f]">
          PDF preview unavailable
        </div>
      )}
    </div>
  )
}
