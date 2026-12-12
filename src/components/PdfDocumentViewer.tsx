import {
  Loader2,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { canLoadNativePdf, loadPdfBytes } from '../utils/pdfSource'
import { LockedFileError } from './LockedFileError'
import { StopPhotoImg } from './StopPhotoImg'

const PdfNativeDocument = lazy(() => import('./PdfNativeDocument'))

export interface LightboxDocument {
  /** Google Drive file ID of the original PDF (enables native, selectable-text rendering). */
  fileId?: string
  /** Rendered page image URLs (Google Drive inline URLs), used as a fallback. */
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
  /**
   * Near-full-screen sizing (booking lightbox `variant="maximized"`), where the
   * close button is pinned to the screen corner instead of the frame corner.
   */
  maximized?: boolean
}

/** 1 = page width fits the screen (shown as 100%). */
const FIT_WIDTH_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 1.25
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 24
/** The zoom % fades away this long after the last zoom change. */
const ZOOM_LABEL_HIDE_MS = 1000

type ViewerMode = 'native-loading' | 'native' | 'images' | 'embed' | 'none'

function getFallbackMode(doc: LightboxDocument): ViewerMode {
  if (doc.pages.length > 0) return 'images'
  if (doc.embedUrl) return 'embed'
  return 'none'
}

interface ZoomAnchor {
  ratioX: number
  ratioY: number
  viewportX: number
  viewportY: number
}

/**
 * Zoomable, scrollable multi-page document viewer shown inside `PhotoLightbox`
 * for booking PDF attachments. Renders the original PDF natively (selectable
 * text) when its bytes can be loaded, otherwise falls back to pre-rendered page
 * images, then Google Drive's embedded viewer. Supports toolbar +/- buttons,
 * pinch-to-zoom, Ctrl/⌘ + wheel zoom, double-tap zoom and keyboard shortcuts
 * (+, -, 0); image mode also supports double-click zoom and mouse drag panning
 * (native mode leaves the mouse free for selecting text).
 */
export function PdfDocumentViewer({
  document: doc,
  title,
  maximized = false,
}: PdfDocumentViewerProps) {
  const [zoom, setZoom] = useState(1)
  const currentPageRef = useRef(1)
  const [isPanning, setIsPanning] = useState(false)
  const [mode, setMode] = useState<ViewerMode>(() =>
    canLoadNativePdf(doc.fileId) ? 'native-loading' : getFallbackMode(doc),
  )
  const [nativeData, setNativeData] = useState<ArrayBuffer | null>(null)
  const [nativePageCount, setNativePageCount] = useState(0)
  const [fallbackReason, setFallbackReason] = useState<string | null>(null)
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const zoomRef = useRef(1)
  /** Smallest zoom allowed: "whole page on screen" (never above fit-width). */
  const minZoomRef = useRef(FIT_WIDTH_ZOOM)
  const pendingFitPageRef = useRef<number | null>(null)
  const lastFitPageZoomRef = useRef<number | null>(null)
  const [zoomLabelVisible, setZoomLabelVisible] = useState(true)
  const [zoomPing, setZoomPing] = useState(0)
  const showZoomPill = useCallback(() => {
    setZoomLabelVisible(true)
    setZoomPing((n) => n + 1)
  }, [])
  const [mouseActive, setMouseActive] = useState(false)
  const pendingAnchorRef = useRef<ZoomAnchor | null>(null)
  const isNative = mode === 'native' || mode === 'native-loading'
  const pageCount = isNative ? nativePageCount : doc.pages.length
  const hasPages = mode === 'native' || mode === 'images'

  const setScrollNode = useCallback((node: HTMLDivElement | null) => {
    scrollRef.current = node
    setScrollEl(node)
  }, [])

  const fallBack = useCallback(
    (reason: string) => {
      setFallbackReason(reason)
      setNativeData(null)
      setMode(getFallbackMode(doc))
    },
    [doc],
  )

  // Load the original PDF bytes for native rendering
  useEffect(() => {
    if (mode !== 'native-loading' || !doc.fileId) return
    let cancelled = false
    loadPdfBytes(doc.fileId)
      .then((buffer) => {
        if (cancelled) return
        setNativeData(buffer)
        setMode('native')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        fallBack(err instanceof Error ? err.message : 'Could not load the PDF.')
      })
    return () => {
      cancelled = true
    }
  }, [doc.fileId, fallBack, mode])

  const handleNativeLoaded = useCallback((count: number) => {
    setNativePageCount(count)
  }, [])

  const handleNativeError = useCallback(
    (err: Error) => fallBack(err.message),
    [fallBack],
  )

  const applyZoom = useCallback(
    (nextZoom: number, viewportX?: number, viewportY?: number) => {
      const el = scrollRef.current
      const bounded = Math.min(
        MAX_ZOOM,
        Math.max(minZoomRef.current, nextZoom),
      )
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
      showZoomPill()
    },
    [showZoomPill],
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
  const resetZoom = useCallback(
    () => applyZoom(FIT_WIDTH_ZOOM),
    [applyZoom],
  )

  /** Zoom at which the current page fits entirely on screen (width AND height). */
  const computeFitPageZoom = useCallback((): number => {
    const el = scrollRef.current
    if (!el) return FIT_WIDTH_ZOOM
    const pageEls = el.querySelectorAll<HTMLElement>('[data-pdf-page]')
    const pageEl = pageEls[Math.max(0, currentPageRef.current - 1)] ?? pageEls[0]
    if (!pageEl || pageEl.offsetHeight === 0) return FIT_WIDTH_ZOOM
    const heightAtFitWidth = pageEl.offsetHeight / zoomRef.current
    const gutter = 24
    const fit = (el.clientHeight - gutter) / heightAtFitWidth
    return Math.min(FIT_WIDTH_ZOOM, Math.max(0.2, fit))
  }, [])

  /** Shortcut: whole page on screen; tap again to go back to page width. */
  const fitPageToScreen = useCallback(() => {
    // Already showing the whole page (and not zoomed since)? Go back to width.
    const atFitPage =
      lastFitPageZoomRef.current !== null &&
      Math.abs(zoomRef.current - lastFitPageZoomRef.current) < 0.001
    let target: number
    if (atFitPage) {
      target = FIT_WIDTH_ZOOM
      lastFitPageZoomRef.current = null
    } else {
      const fit = computeFitPageZoom()
      minZoomRef.current = Math.min(FIT_WIDTH_ZOOM, fit)
      target = fit
      lastFitPageZoomRef.current = fit
    }
    if (Math.abs(target - zoomRef.current) < 0.001) return
    pendingAnchorRef.current = null
    pendingFitPageRef.current = currentPageRef.current
    zoomRef.current = target
    setZoom(target)
    showZoomPill()
  }, [computeFitPageZoom, showZoomPill])

  // After "fit page", line the current page up with the top of the view
  useLayoutEffect(() => {
    const el = scrollRef.current
    const page = pendingFitPageRef.current
    if (!el || page === null) return
    pendingFitPageRef.current = null
    const pageEl = el.querySelectorAll<HTMLElement>('[data-pdf-page]')[page - 1]
    el.scrollLeft = 0
    el.scrollTop = pageEl ? Math.max(0, pageEl.offsetTop - 8) : 0
  }, [zoom])

  // Show the zoom % while zooming; fade it 1s after the last change
  // (zoomPing changes on every zoom action; the pill also shows when the PDF opens)
  useEffect(() => {
    const t = window.setTimeout(
      () => setZoomLabelVisible(false),
      ZOOM_LABEL_HIDE_MS,
    )
    return () => window.clearTimeout(t)
  }, [zoomPing])

  // Desktop: reveal the −/+ buttons while the mouse moves over the page
  const mouseTimerRef = useRef<number | null>(null)
  const handleMouseActivity = useCallback(() => {
    setMouseActive(true)
    if (mouseTimerRef.current !== null) window.clearTimeout(mouseTimerRef.current)
    mouseTimerRef.current = window.setTimeout(() => {
      setMouseActive(false)
      mouseTimerRef.current = null
    }, ZOOM_LABEL_HIDE_MS + 500)
  }, [])
  useEffect(
    () => () => {
      if (mouseTimerRef.current !== null) window.clearTimeout(mouseTimerRef.current)
    },
    [],
  )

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
    currentPageRef.current = found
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
        minZoomRef.current = Math.min(FIT_WIDTH_ZOOM, computeFitPageZoom())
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
  }, [applyZoom, computeFitPageZoom, hasPages])

  // Desktop mouse drag-to-pan
  const panRef = useRef<{
    x: number
    y: number
    left: number
    top: number
  } | null>(null)

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current
    if (!el || e.button !== 0 || mode !== 'images') return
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

  const pageAreaHeightCls = maximized
    ? 'h-[calc(100dvh-124px)] sm:h-[calc(100dvh-134px)]'
    : 'h-[calc(100dvh-158px)] sm:h-[calc(100dvh-168px)]'


  return (
    <div
      className={`flex flex-col ${
        maximized
          ? 'w-[calc(100vw-28px)] max-w-[1100px] sm:w-[calc(100vw-56px)]'
          : 'w-[calc(100vw-56px)] max-w-[920px] sm:w-[calc(100vw-112px)]'
      }`}
    >
      {/* Scrollable, zoomable page area */}
      {isNative || mode === 'images' ? (
        <div className="relative">
        {hasPages && (
          <div
            data-lightbox-controls="true"
            data-testid="pdf-zoom-pill"
            aria-hidden={zoomLabelVisible || mouseActive ? undefined : true}
            className={`absolute z-10 flex items-center gap-0.5 rounded-full bg-[#1f1f1f]/85 p-1 text-white shadow-lg backdrop-blur-sm transition-opacity duration-300 ${
              maximized ? 'top-16 right-3 sm:top-3 sm:right-16' : 'top-3 right-3'
            } ${
              zoomLabelVisible || mouseActive
                ? 'opacity-100'
                : 'pointer-events-none opacity-0'
            }`}
          >
            {mouseActive && (
              <button
                type="button"
                onClick={zoomOut}
                aria-label="Zoom out"
                className="hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 pointer-fine:flex"
              >
                <ZoomOut className="h-5 w-5" />
              </button>
            )}
            <span
              aria-live="polite"
              className="px-2.5 text-center font-display text-[1.0625rem] font-semibold tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </span>
            {mouseActive && (
              <button
                type="button"
                onClick={zoomIn}
                aria-label="Zoom in"
                className="hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 pointer-fine:flex"
              >
                <ZoomIn className="h-5 w-5" />
              </button>
            )}
            <span className="mx-0.5 h-6 w-px bg-white/40" aria-hidden="true" />
            <button
              type="button"
              onClick={fitPageToScreen}
              aria-label="Fit page to screen"
              title="Fit page to screen"
              tabIndex={zoomLabelVisible || mouseActive ? 0 : -1}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-95"
            >
              <Maximize2 className="h-5 w-5" />
            </button>
          </div>
        )}
        <div
          ref={setScrollNode}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse') handleMouseActivity()
          }}
          data-lightbox-pan="true"
          onScroll={updateCurrentPage}
          onMouseDown={handleMouseDown}
          onDoubleClick={(e) => {
            // In native mode double-click selects a word instead
            const el = scrollRef.current
            if (!el || mode !== 'images') return
            const rect = el.getBoundingClientRect()
            applyZoom(
              zoomRef.current > 1.05 ? 1 : 2,
              e.clientX - rect.left,
              e.clientY - rect.top,
            )
          }}
          className={`overflow-auto overscroll-contain rounded-[4px] bg-[#e6e2d9] ${pageAreaHeightCls} ${
            mode === 'images'
              ? isPanning
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : ''
          }`}
          style={{ touchAction: 'pan-x pan-y' }}
          aria-label={`${title}${pageCount > 0 ? ` — ${pageCount} page${pageCount === 1 ? '' : 's'}` : ''}`}
        >
          {mode === 'native-loading' && (
            <div className="flex h-40 items-center justify-center gap-2 text-xs font-medium text-[#5c6f7f]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading PDF…</span>
            </div>
          )}
          {mode === 'native' && nativeData && (
            <Suspense
              fallback={
                <div className="flex h-40 items-center justify-center gap-2 text-xs font-medium text-[#5c6f7f]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Opening PDF…</span>
                </div>
              }
            >
              <PdfNativeDocument
                data={nativeData}
                zoom={zoom}
                scrollRoot={scrollEl}
                title={title}
                onLoaded={handleNativeLoaded}
                onError={handleNativeError}
              />
            </Suspense>
          )}
          {mode === 'images' && (
            <div
              className="mx-auto flex flex-col gap-2 p-2 sm:gap-3 sm:p-3"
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
                    loadingFallback={
                      <div className="flex min-h-40 items-center justify-center gap-2 text-sm font-semibold text-[#334155]">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Opening private file…</span>
                      </div>
                    }
                    renderError={(message, retry) => (
                      <div className="flex justify-center p-4">
                        <LockedFileError message={message} onRetry={retry} />
                      </div>
                    )}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      ) : mode === 'embed' && doc.embedUrl ? (
        <div
          className={`overflow-hidden rounded-[4px] bg-[#e6e2d9] ${pageAreaHeightCls}`}
        >
          <iframe
            src={doc.embedUrl}
            title={`${title} PDF viewer`}
            allow="fullscreen"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <div className="flex min-h-40 items-center justify-center rounded-[4px] bg-[#f4f1ea] px-4 py-4 text-center text-sm font-medium text-[#334155]">
          {fallbackReason ?? 'PDF preview unavailable'}
        </div>
      )}
    </div>
  )
}
