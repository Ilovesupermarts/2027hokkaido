import {
  ExternalLink,
  FileText,
  ImageIcon,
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

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 1.25
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 24

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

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
  const [currentPage, setCurrentPage] = useState(1)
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
    ? 'h-[calc(100dvh-176px)] sm:h-[calc(100dvh-186px)]'
    : 'h-[calc(100dvh-210px)] sm:h-[calc(100dvh-220px)]'

  const toolbarBtnCls =
    // 44px touch targets on phones/tablets; compact 36px with a mouse
    'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#12354e] transition-colors hover:bg-[#12354e]/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 pointer-fine:h-9 pointer-fine:w-9'

  return (
    <div
      className={`flex flex-col ${
        maximized
          ? 'w-[calc(100vw-28px)] max-w-[1100px] sm:w-[calc(100vw-56px)]'
          : 'w-[calc(100vw-56px)] max-w-[920px] sm:w-[calc(100vw-112px)]'
      }`}
    >
      {/* Toolbar */}
      <div
        data-lightbox-controls="true"
        className={`mb-2 flex items-center justify-between gap-2 rounded-[6px] bg-[#f4f1ea] px-1.5 py-1 ${
          maximized ? 'pr-11 sm:pr-12' : 'pr-7 sm:pr-8'
        }`}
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
          {mode === 'images' && doc.fileId && (
            <span
              title={`Showing page images${fallbackReason ? ` (${fallbackReason.replace(/\.+$/, '')})` : ''}. Open the original PDF to select text.`}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-semibold text-amber-900"
            >
              <ImageIcon className="h-3 w-3" />
              <span className="hidden sm:inline">Image preview</span>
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
                className="h-11 min-w-12 shrink-0 cursor-pointer rounded-lg px-1 font-mono-code text-[0.6875rem] font-bold text-[#12354e] transition-colors hover:bg-[#12354e]/10 pointer-fine:h-9 pointer-fine:min-w-[3.25rem]"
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
      {isNative || mode === 'images' ? (
        <div
          ref={setScrollNode}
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
