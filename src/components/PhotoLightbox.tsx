import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getEncryptedFileRef } from '../utils/encryptedFiles'
import { resolveStopImageUrl } from '../utils/stopImages'
import { LockedFileError } from './LockedFileError'
import { PdfDocumentViewer, type LightboxDocument } from './PdfDocumentViewer'
import { StopPhotoImg } from './StopPhotoImg'

export type { LightboxDocument } from './PdfDocumentViewer'

export interface LightboxPhoto {
  rawUrl: string
  alt: string
  attribution?: string
  /** When set, the item is a multi-page PDF shown in the zoomable document viewer. */
  document?: LightboxDocument
}

export type LightboxVariant = 'default' | 'maximized'

export interface PhotoLightboxState {
  photos: LightboxPhoto[]
  initialIndex: number
  title?: string
  variant?: LightboxVariant
}

interface PhotoLightboxProps {
  photos: LightboxPhoto[]
  initialIndex: number
  title?: string
  variant?: LightboxVariant
  onClose: () => void
}

type TransitionPhase = 'idle' | 'fading-out' | 'fading-in'

interface ZoomState {
  scale: number
  panX: number
  panY: number
}

const FADE_OUT_MS = 160
const CLOSE_FADE_MS = 180
const SWIPE_COMMIT_PX = 44
const SWIPE_FLICK_MIN_PX = 22
const SWIPE_FLICK_VELOCITY = 0.28
const AXIS_LOCK_PX = 8
const DRAG_FADE_DISTANCE_PX = 140
const MIN_ZOOM = 1
const MAX_ZOOM = 5
const DOUBLE_TAP_ZOOM = 2.5
const DOUBLE_TAP_WINDOW_MS = 300
const DOUBLE_TAP_DIST_PX = 28
const INITIAL_ZOOM: ZoomState = { scale: 1, panX: 0, panY: 0 }

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/**
 * True when an event starts inside the PDF viewer's own scrollable page area,
 * which handles its own scrolling, panning, pinch-zoom and text selection.
 */
function isPanAreaTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('[data-lightbox-pan="true"]') !== null
  )
}

function getPanArea(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element
    ? target.closest<HTMLElement>('[data-lightbox-pan="true"]')
    : null
}

/**
 * A sideways swipe inside the PDF viewer may switch attachments only when its
 * pages can't scroll sideways (i.e. not zoomed in) and no text is selected there.
 */
function panAreaAllowsSwipe(panArea: HTMLElement): boolean {
  if (panArea.scrollWidth > panArea.clientWidth + 1) return false
  const selection = window.getSelection()
  if (
    selection &&
    !selection.isCollapsed &&
    selection.anchorNode &&
    panArea.contains(selection.anchorNode)
  ) {
    return false
  }
  return true
}

function getTouchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
}

function getTouchMidpoint(t1: Touch, t2: Touch): { x: number; y: number } {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  }
}

export function PhotoLightbox({
  photos,
  initialIndex,
  title,
  variant = 'default',
  onClose,
}: PhotoLightboxProps) {
  const safeInitial = Math.max(0, Math.min(photos.length - 1, initialIndex))
  const [activeIndex, setActiveIndex] = useState(safeInitial)
  const [phase, setPhase] = useState<TransitionPhase>('idle')
  const [dragFade, setDragFade] = useState(0)
  const [isOpenVisible, setIsOpenVisible] = useState(false)
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const [failedMessages, setFailedMessages] = useState<Record<string, string>>(
    {},
  )
  const [zoom, setZoom] = useState<ZoomState>(INITIAL_ZOOM)
  const [isZoomInteracting, setIsZoomInteracting] = useState(false)
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  })
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  })
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(
    () => ({
      w: typeof window !== 'undefined' ? window.innerWidth : 1280,
      h: typeof window !== 'undefined' ? window.innerHeight : 720,
    }),
  )

  const overlayRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const imageViewportRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const activeIndexRef = useRef(safeInitial)
  const targetIndexRef = useRef(safeInitial)
  const phaseRef = useRef<TransitionPhase>('idle')
  const isClosingRef = useRef(false)
  const suppressNextClickRef = useRef(false)
  const mouseDownOnBackdropRef = useRef(false)
  const zoomRef = useRef<ZoomState>(INITIAL_ZOOM)
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null)
  const fadeTimerRef = useRef<number | null>(null)
  const loadFallbackTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const raf1Ref = useRef<number | null>(null)
  const raf2Ref = useRef<number | null>(null)

  const isMulti = photos.length > 1
  const isMaximized = variant === 'maximized'
  const currentPhoto = photos[activeIndex] ?? photos[0]
  const isDocument = Boolean(currentPhoto?.document)
  const canPrev = activeIndex > 0
  const canNext = activeIndex < photos.length - 1
  const isZoomed = zoom.scale > 1.01

  const clampZoomState = useCallback(
    (nextScale: number, nextPanX: number, nextPanY: number): ZoomState => {
      const s = clamp(nextScale, MIN_ZOOM, MAX_ZOOM)
      if (s <= 1.01) {
        return INITIAL_ZOOM
      }
      const box = imageViewportRef.current?.getBoundingClientRect()
      const baseW = box?.width ?? 0
      const baseH = box?.height ?? 0
      const maxPanX = Math.max(0, (baseW * s - baseW) / 2)
      const maxPanY = Math.max(0, (baseH * s - baseH) / 2)
      return {
        scale: s,
        panX: clamp(nextPanX, -maxPanX, maxPanX),
        panY: clamp(nextPanY, -maxPanY, maxPanY),
      }
    },
    [],
  )

  const applyZoom = useCallback(
    (nextScale: number, nextPanX: number, nextPanY: number) => {
      const clamped = clampZoomState(nextScale, nextPanX, nextPanY)
      zoomRef.current = clamped
      setZoom(clamped)
    },
    [clampZoomState],
  )

  const resetZoom = useCallback(() => {
    zoomRef.current = INITIAL_ZOOM
    setZoom(INITIAL_ZOOM)
  }, [])

  /**
   * Zooms smoothly around a given viewport client coordinate (clientX, clientY),
   * keeping the pixel under that point stationary inside the image frame.
   */
  const zoomAtPoint = useCallback(
    (targetScale: number, clientX: number, clientY: number) => {
      const cur = zoomRef.current
      const clampedTarget = clamp(targetScale, MIN_ZOOM, MAX_ZOOM)
      if (clampedTarget <= 1.01) {
        resetZoom()
        return
      }
      const box = imageViewportRef.current?.getBoundingClientRect()
      if (!box || box.width <= 0 || box.height <= 0) {
        applyZoom(clampedTarget, cur.panX, cur.panY)
        return
      }
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      const offsetX = clientX - cx
      const offsetY = clientY - cy
      const ratio = clampedTarget / cur.scale
      const nextPanX = offsetX - (offsetX - cur.panX) * ratio
      const nextPanY = offsetY - (offsetY - cur.panY) * ratio
      applyZoom(clampedTarget, nextPanX, nextPanY)
    },
    [applyZoom, resetZoom],
  )

  // Track center stage & viewport size for aspect-ratio sizing & pan clamping
  useEffect(() => {
    const onResize = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight })
      const cur = zoomRef.current
      if (cur.scale > 1.01) {
        applyZoom(cur.scale, cur.panX, cur.panY)
      }
    }
    window.addEventListener('resize', onResize)

    const stageEl = stageRef.current
    if (!stageEl || typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', onResize)
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const nextW = Math.floor(entry.contentRect.width)
      const nextH = Math.floor(entry.contentRect.height)
      setStageSize((prev) =>
        prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH },
      )
    })
    observer.observe(stageEl)

    return () => {
      window.removeEventListener('resize', onResize)
      observer.disconnect()
    }
  }, [applyZoom])

  // Compute exact maximized frame dimensions preserving image aspect ratio
  // so small booking screenshots scale up crisply to fill the center stage
  const maximizedSize = useMemo(() => {
    if (!isMaximized || naturalDims.w <= 0 || naturalDims.h <= 0) return null
    const isDesktop = viewportSize.w >= 640
    const availW = Math.max(
      180,
      stageSize.w > 0
        ? stageSize.w
        : viewportSize.w - (isDesktop ? 112 : 16),
    )
    const availH = Math.max(
      180,
      stageSize.h > 0
        ? stageSize.h
        : viewportSize.h - (currentPhoto?.attribution ? 172 : 144),
    )
    const fitScale = Math.min(availW / naturalDims.w, availH / naturalDims.h)
    return {
      width: Math.max(1, Math.round(naturalDims.w * fitScale)),
      height: Math.max(1, Math.round(naturalDims.h * fitScale)),
    }
  }, [
    currentPhoto?.attribution,
    isMaximized,
    naturalDims.h,
    naturalDims.w,
    stageSize.h,
    stageSize.w,
    viewportSize.h,
    viewportSize.w,
  ])

  const isBackdropTarget = useCallback((target: EventTarget | null): boolean => {
    if (!(target instanceof Node)) return false
    if (frameRef.current?.contains(target)) return false
    if (
      target instanceof HTMLElement &&
      target.closest('button, [data-lightbox-controls="true"]') !== null
    ) {
      return false
    }
    return true
  }, [])

  const clearTransitionTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
    if (loadFallbackTimerRef.current !== null) {
      window.clearTimeout(loadFallbackTimerRef.current)
      loadFallbackTimerRef.current = null
    }
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current)
      raf1Ref.current = null
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current)
      raf2Ref.current = null
    }
  }, [])

  const finishFadeIn = useCallback(() => {
    if (loadFallbackTimerRef.current !== null) {
      window.clearTimeout(loadFallbackTimerRef.current)
      loadFallbackTimerRef.current = null
    }
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current)
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current)
    }
    // Double rAF guarantees the browser paints the newly swapped photo at opacity 0
    // before transitioning smoothly to opacity 1.
    raf1Ref.current = window.requestAnimationFrame(() => {
      raf1Ref.current = null
      raf2Ref.current = window.requestAnimationFrame(() => {
        raf2Ref.current = null
        phaseRef.current = 'idle'
        setPhase('idle')
      })
    })
  }, [])

  const navigateTo = useCallback(
    (nextIndex: number) => {
      if (isClosingRef.current || photos.length <= 1) return
      const bounded = Math.max(0, Math.min(photos.length - 1, nextIndex))
      if (bounded === targetIndexRef.current && phaseRef.current !== 'idle') {
        return
      }
      if (bounded === activeIndexRef.current && phaseRef.current === 'idle') {
        setDragFade(0)
        return
      }

      clearTransitionTimers()
      resetZoom()
      targetIndexRef.current = bounded
      setDragFade(0)
      phaseRef.current = 'fading-out'
      setPhase('fading-out')

      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null
        activeIndexRef.current = bounded
        setNaturalDims({ w: 0, h: 0 })
        setActiveIndex(bounded)
        phaseRef.current = 'fading-in'
        setPhase('fading-in')

        // Safety fallback so a slow network image never stays hidden indefinitely
        loadFallbackTimerRef.current = window.setTimeout(() => {
          loadFallbackTimerRef.current = null
          if (phaseRef.current === 'fading-in') {
            finishFadeIn()
          }
        }, 260)
      }, FADE_OUT_MS)
    },
    [clearTransitionTimers, finishFadeIn, photos.length, resetZoom],
  )

  // If the newly swapped image is already cached/complete (or failed), sync dims & fade in
  useEffect(() => {
    const imgEl = imgRef.current
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setNaturalDims({ w: imgEl.naturalWidth, h: imgEl.naturalHeight })
    }
    if (phase !== 'fading-in') return
    if (
      !currentPhoto ||
      currentPhoto.document ||
      failedUrls.includes(currentPhoto.rawUrl) ||
      (imgEl && imgEl.complete && imgEl.naturalWidth > 0)
    ) {
      finishFadeIn()
    }
  }, [activeIndex, currentPhoto, failedUrls, finishFadeIn, phase])

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return
    isClosingRef.current = true
    clearTransitionTimers()
    setIsOpenVisible(false)
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      onClose()
    }, CLOSE_FADE_MS)
  }, [clearTransitionTimers, onClose])

  // Trigger open fade-in, save/restore focus, and lock document scrolling
  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null

    const htmlEl = document.documentElement
    const bodyEl = document.body
    const prevHtmlOverflow = htmlEl.style.overflow
    const prevBodyOverflow = bodyEl.style.overflow
    const prevHtmlOverscroll = htmlEl.style.overscrollBehavior
    const prevBodyOverscroll = bodyEl.style.overscrollBehavior

    htmlEl.style.overflow = 'hidden'
    bodyEl.style.overflow = 'hidden'
    htmlEl.style.overscrollBehavior = 'none'
    bodyEl.style.overscrollBehavior = 'none'

    const openRaf = window.requestAnimationFrame(() => {
      setIsOpenVisible(true)
      closeBtnRef.current?.focus({ preventScroll: true })
    })

    return () => {
      window.cancelAnimationFrame(openRaf)
      clearTransitionTimers()
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
      }
      htmlEl.style.overflow = prevHtmlOverflow
      bodyEl.style.overflow = prevBodyOverflow
      htmlEl.style.overscrollBehavior = prevHtmlOverscroll
      bodyEl.style.overscrollBehavior = prevBodyOverscroll
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  }, [clearTransitionTimers])

  // Preload adjacent photos so swipe fade-in is immediate and crisp
  useEffect(() => {
    if (photos.length <= 1) return
    const candidates = [photos[activeIndex - 1], photos[activeIndex + 1]]
    for (const item of candidates) {
      if (!item) continue
      const raw = item.document?.pages[0] ?? item.rawUrl
      // Locked (encrypted) files are decrypted on demand, never preloaded as images
      if (getEncryptedFileRef(raw)) continue
      const src = resolveStopImageUrl(raw)
      if (!src) continue
      const preload = new Image()
      preload.referrerPolicy = 'no-referrer'
      preload.decoding = 'async'
      preload.src = src
    }
  }, [activeIndex, photos])

  // Keyboard shortcuts (Escape to close, +/-/0 for zoom, ArrowLeft/ArrowRight to navigate)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const zoomKey = ['+', '=', '-', '0'].includes(e.key)
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        handleClose()
      } else if (zoomKey && isDocument) {
        // The PDF viewer handles its own +/-/0 zoom shortcuts
        return
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        e.stopPropagation()
        const cur = zoomRef.current
        applyZoom(cur.scale * 1.35, cur.panX, cur.panY)
      } else if (e.key === '-') {
        e.preventDefault()
        e.stopPropagation()
        const cur = zoomRef.current
        applyZoom(cur.scale / 1.35, cur.panX, cur.panY)
      } else if (e.key === '0') {
        e.preventDefault()
        e.stopPropagation()
        resetZoom()
      } else if (
        e.key === 'ArrowLeft' &&
        photos.length > 1 &&
        zoomRef.current.scale <= 1.01
      ) {
        e.preventDefault()
        e.stopPropagation()
        navigateTo(targetIndexRef.current - 1)
      } else if (
        e.key === 'ArrowRight' &&
        photos.length > 1 &&
        zoomRef.current.scale <= 1.01
      ) {
        e.preventDefault()
        e.stopPropagation()
        navigateTo(targetIndexRef.current + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [applyZoom, handleClose, isDocument, navigateTo, photos.length, resetZoom])

  // Native touch & wheel handling:
  // - Two-finger pinch-in / pinch-out to zoom strictly within the image frame
  // - One-finger pan within the image frame while zoomed in
  // - Double-tap on image to toggle 1x <-> 2.5x zoom
  // - One-finger horizontal swipe between multi-photos when at 1x zoom
  // - Clean tap on backdrop closes lightbox
  // - Desktop trackpad pinch / mouse wheel zooms in/out within frame
  useEffect(() => {
    const el = overlayRef.current
    if (!el) return

    let touchGesture:
      | {
          mode: 'swipe-or-tap'
          startX: number
          startY: number
          startTime: number
          axis: 'horizontal' | 'vertical' | null
          lastDx: number
          startedOnBackdrop: boolean
          startedInImage: boolean
          didMove: boolean
          /** PDF viewer scroll area the swipe started in, if any. */
          panArea: HTMLElement | null
        }
      | {
          mode: 'pan'
          startX: number
          startY: number
          startPanX: number
          startPanY: number
          didMove: boolean
        }
      | {
          mode: 'pinch'
          startDist: number
          startScale: number
          startMidX: number
          startMidY: number
          startPanX: number
          startPanY: number
        }
      | null = null

    const beginPinch = (t1: Touch, t2: Touch) => {
      const dist = Math.max(10, getTouchDistance(t1, t2))
      const mid = getTouchMidpoint(t1, t2)
      const cur = zoomRef.current
      touchGesture = {
        mode: 'pinch',
        startDist: dist,
        startScale: cur.scale,
        startMidX: mid.x,
        startMidY: mid.y,
        startPanX: cur.panX,
        startPanY: cur.panY,
      }
      setDragFade(0)
      setIsZoomInteracting(true)
      suppressNextClickRef.current = true
    }

    const onTouchStart = (e: globalThis.TouchEvent) => {
      e.stopPropagation()
      suppressNextClickRef.current = false
      if (isClosingRef.current) return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('button, [data-lightbox-controls="true"]') !== null
      ) {
        touchGesture = null
        return
      }

      // Inside the PDF viewer: it scrolls / pans / pinch-zooms / selects text
      // itself. A one-finger sideways swipe there only switches attachments
      // when the pages aren't zoomed in.
      const panArea = getPanArea(e.target)
      if (panArea) {
        if (
          e.touches.length !== 1 ||
          photos.length <= 1 ||
          !panAreaAllowsSwipe(panArea)
        ) {
          touchGesture = null
          setDragFade(0)
          return
        }
        const touch = e.touches[0]
        touchGesture = {
          mode: 'swipe-or-tap',
          startX: touch.clientX,
          startY: touch.clientY,
          startTime: performance.now(),
          axis: null,
          lastDx: 0,
          startedOnBackdrop: false,
          startedInImage: false,
          didMove: false,
          panArea,
        }
        return
      }

      // Two-finger pinch-to-zoom anywhere on the lightbox
      if (e.touches.length === 2) {
        beginPinch(e.touches[0], e.touches[1])
        return
      }

      if (e.touches.length !== 1) {
        touchGesture = null
        setDragFade(0)
        setIsZoomInteracting(false)
        return
      }

      const touch = e.touches[0]
      const inImage = Boolean(
        imageViewportRef.current &&
          e.target instanceof Node &&
          imageViewportRef.current.contains(e.target),
      )

      // When already zoomed in, 1-finger drag pans within the image frame
      if (zoomRef.current.scale > 1.01 && inImage) {
        touchGesture = {
          mode: 'pan',
          startX: touch.clientX,
          startY: touch.clientY,
          startPanX: zoomRef.current.panX,
          startPanY: zoomRef.current.panY,
          didMove: false,
        }
        setIsZoomInteracting(true)
        return
      }

      touchGesture = {
        mode: 'swipe-or-tap',
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        axis: null,
        lastDx: 0,
        startedOnBackdrop: isBackdropTarget(e.target),
        startedInImage: inImage,
        didMove: false,
        panArea: null,
      }
    }

    const onTouchMove = (e: globalThis.TouchEvent) => {
      e.stopPropagation()
      if (isPanAreaTarget(e.target)) {
        const g = touchGesture
        if (
          !g ||
          g.mode !== 'swipe-or-tap' ||
          !g.panArea ||
          e.touches.length !== 1
        ) {
          // Native scroll / the PDF viewer's own pinch handle this touch
          touchGesture = null
          setDragFade(0)
          return
        }
        if (g.axis === null) {
          const t = e.touches[0]
          const dx = t.clientX - g.startX
          const dy = t.clientY - g.startY
          if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_PX) return
          // Vertical drags scroll the PDF; a long press (text selection) or a
          // selection in progress never switches attachments.
          const heldTooLong = performance.now() - g.startTime > 450
          if (
            heldTooLong ||
            Math.abs(dx) <= Math.abs(dy) * 1.2 ||
            !panAreaAllowsSwipe(g.panArea)
          ) {
            touchGesture = null
            return
          }
          g.axis = 'horizontal'
        }
      }
      if (e.cancelable) {
        e.preventDefault()
      }
      if (isClosingRef.current) return

      // Upgrade seamlessly to pinch if a second finger touches down mid-gesture
      if (e.touches.length === 2) {
        if (!touchGesture || touchGesture.mode !== 'pinch') {
          beginPinch(e.touches[0], e.touches[1])
        }
        if (touchGesture && touchGesture.mode === 'pinch') {
          const dist = Math.max(10, getTouchDistance(e.touches[0], e.touches[1]))
          const mid = getTouchMidpoint(e.touches[0], e.touches[1])
          const nextScale = clamp(
            touchGesture.startScale * (dist / touchGesture.startDist),
            MIN_ZOOM,
            MAX_ZOOM,
          )
          const box = imageViewportRef.current?.getBoundingClientRect()
          if (box && box.width > 0 && box.height > 0) {
            const cx = box.left + box.width / 2
            const cy = box.top + box.height / 2
            const startOffsetX = touchGesture.startMidX - cx
            const startOffsetY = touchGesture.startMidY - cy
            const ratio = nextScale / touchGesture.startScale
            const panX =
              mid.x - cx - (startOffsetX - touchGesture.startPanX) * ratio
            const panY =
              mid.y - cy - (startOffsetY - touchGesture.startPanY) * ratio
            applyZoom(nextScale, panX, panY)
          } else {
            applyZoom(nextScale, touchGesture.startPanX, touchGesture.startPanY)
          }
        }
        return
      }

      if (!touchGesture || e.touches.length !== 1) return
      const touch = e.touches[0]

      if (touchGesture.mode === 'pan') {
        const dx = touch.clientX - touchGesture.startX
        const dy = touch.clientY - touchGesture.startY
        if (Math.hypot(dx, dy) >= 4) {
          touchGesture.didMove = true
          suppressNextClickRef.current = true
        }
        applyZoom(
          zoomRef.current.scale,
          touchGesture.startPanX + dx,
          touchGesture.startPanY + dy,
        )
        return
      }

      if (touchGesture.mode !== 'swipe-or-tap') return

      const dx = touch.clientX - touchGesture.startX
      const dy = touch.clientY - touchGesture.startY

      if (Math.max(Math.abs(dx), Math.abs(dy)) >= AXIS_LOCK_PX) {
        touchGesture.didMove = true
        suppressNextClickRef.current = true
      }

      if (photos.length <= 1) return

      if (touchGesture.axis === null) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_PX) {
          return
        }
        touchGesture.axis =
          Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical'
      }

      if (touchGesture.axis !== 'horizontal') return

      touchGesture.lastDx = dx
      const curIdx = activeIndexRef.current
      const movingNext = dx < 0 && curIdx < photos.length - 1
      const movingPrev = dx > 0 && curIdx > 0

      if (movingNext || movingPrev) {
        const progress = Math.min(1, Math.abs(dx) / DRAG_FADE_DISTANCE_PX)
        setDragFade(progress * 0.45)
      } else {
        setDragFade(0)
      }
    }

    const onTouchEnd = (e: globalThis.TouchEvent) => {
      e.stopPropagation()

      // Smooth handoff from 2-finger pinch to 1-finger pan when 1 finger remains
      if (
        touchGesture?.mode === 'pinch' &&
        e.touches.length === 1 &&
        zoomRef.current.scale > 1.02
      ) {
        const remaining = e.touches[0]
        touchGesture = {
          mode: 'pan',
          startX: remaining.clientX,
          startY: remaining.clientY,
          startPanX: zoomRef.current.panX,
          startPanY: zoomRef.current.panY,
          didMove: true,
        }
        return
      }

      if (!touchGesture) {
        setIsZoomInteracting(false)
        return
      }
      const gesture = touchGesture
      touchGesture = null
      setIsZoomInteracting(false)

      if (gesture.mode === 'pinch') {
        if (zoomRef.current.scale <= 1.04) {
          resetZoom()
        }
        return
      }

      const endTouch = e.changedTouches[0]

      if (gesture.mode === 'pan') {
        // Double-tap while zoomed resets to 1x
        if (!gesture.didMove && endTouch) {
          const now = performance.now()
          const prevTap = lastTapRef.current
          if (
            prevTap &&
            now - prevTap.time <= DOUBLE_TAP_WINDOW_MS &&
            Math.hypot(
              endTouch.clientX - prevTap.x,
              endTouch.clientY - prevTap.y,
            ) <= DOUBLE_TAP_DIST_PX
          ) {
            lastTapRef.current = null
            suppressNextClickRef.current = true
            resetZoom()
            return
          }
          lastTapRef.current = {
            time: now,
            x: endTouch.clientX,
            y: endTouch.clientY,
          }
        }
        return
      }

      const dx = endTouch ? endTouch.clientX - gesture.startX : gesture.lastDx
      const dy = endTouch ? endTouch.clientY - gesture.startY : 0

      // Clean tap anywhere outside the photo frame closes the lightbox immediately
      if (
        gesture.startedOnBackdrop &&
        !gesture.didMove &&
        Math.hypot(dx, dy) <= 10
      ) {
        suppressNextClickRef.current = true
        setDragFade(0)
        handleClose()
        return
      }

      // Double-tap inside the image zooms cleanly to 2.5x around tapped point
      if (
        gesture.startedInImage &&
        !gesture.didMove &&
        endTouch &&
        Math.hypot(dx, dy) <= 10
      ) {
        const now = performance.now()
        const prevTap = lastTapRef.current
        if (
          prevTap &&
          now - prevTap.time <= DOUBLE_TAP_WINDOW_MS &&
          Math.hypot(
            endTouch.clientX - prevTap.x,
            endTouch.clientY - prevTap.y,
          ) <= DOUBLE_TAP_DIST_PX
        ) {
          lastTapRef.current = null
          suppressNextClickRef.current = true
          if (zoomRef.current.scale > 1.05) {
            resetZoom()
          } else {
            zoomAtPoint(DOUBLE_TAP_ZOOM, endTouch.clientX, endTouch.clientY)
          }
          return
        }
        lastTapRef.current = {
          time: now,
          x: endTouch.clientX,
          y: endTouch.clientY,
        }
      }

      if (gesture.axis !== 'horizontal' || photos.length <= 1) {
        setDragFade(0)
        return
      }

      const elapsedMs = Math.max(1, performance.now() - gesture.startTime)
      const velocity = Math.abs(dx) / elapsedMs
      const shouldCommit =
        Math.abs(dx) >= SWIPE_COMMIT_PX ||
        (Math.abs(dx) >= SWIPE_FLICK_MIN_PX && velocity >= SWIPE_FLICK_VELOCITY)

      const curIdx = activeIndexRef.current
      if (shouldCommit && dx < 0 && curIdx < photos.length - 1) {
        navigateTo(curIdx + 1)
      } else if (shouldCommit && dx > 0 && curIdx > 0) {
        navigateTo(curIdx - 1)
      } else {
        setDragFade(0)
      }
    }

    const onTouchCancel = (e: globalThis.TouchEvent) => {
      e.stopPropagation()
      touchGesture = null
      setDragFade(0)
      setIsZoomInteracting(false)
    }

    const onWheel = (e: WheelEvent) => {
      e.stopPropagation()
      // The PDF viewer scrolls natively and handles Ctrl/⌘ + wheel zoom itself
      if (isPanAreaTarget(e.target)) return
      if (e.cancelable) {
        e.preventDefault()
      }
      if (isClosingRef.current) return
      // Support both trackpad pinch (ctrlKey) and mouse wheel zoom over the image frame
      const inFrame = Boolean(
        frameRef.current &&
          e.target instanceof Node &&
          frameRef.current.contains(e.target),
      )
      if (!inFrame && !e.ctrlKey) return
      const sensitivity = e.ctrlKey ? 0.01 : 0.0022
      const factor = Math.exp(-e.deltaY * sensitivity)
      zoomAtPoint(zoomRef.current.scale * factor, e.clientX, e.clientY)
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchCancel, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchCancel)
      el.removeEventListener('wheel', onWheel)
    }
  }, [
    applyZoom,
    handleClose,
    isBackdropTarget,
    navigateTo,
    photos.length,
    resetZoom,
    zoomAtPoint,
  ])

  // Desktop mouse drag: pans when zoomed in, swipes multi-photos when at 1x
  const mouseDragRef = useRef<{
    mode: 'pan' | 'swipe'
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    startTime: number
    active: boolean
    didDrag: boolean
  } | null>(null)

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    suppressNextClickRef.current = false
    mouseDownOnBackdropRef.current = isBackdropTarget(e.target)
    if (isClosingRef.current || e.button !== 0) return
    // Leave the mouse free for selecting text / scrolling inside the PDF
    if (isPanAreaTarget(e.target)) return
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('button, [data-lightbox-controls="true"]')
    ) {
      return
    }
    const inImage = Boolean(
      imageViewportRef.current &&
        e.target instanceof Node &&
        imageViewportRef.current.contains(e.target),
    )
    const mode = zoomRef.current.scale > 1.01 && inImage ? 'pan' : 'swipe'
    if (mode === 'pan') {
      setIsZoomInteracting(true)
    }
    mouseDragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: zoomRef.current.panX,
      startPanY: zoomRef.current.panY,
      startTime: performance.now(),
      active: true,
      didDrag: false,
    }
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const drag = mouseDragRef.current
    if (!drag || !drag.active) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY

    if (drag.mode === 'pan') {
      if (Math.hypot(dx, dy) >= 4) {
        drag.didDrag = true
        suppressNextClickRef.current = true
      }
      applyZoom(zoomRef.current.scale, drag.startPanX + dx, drag.startPanY + dy)
      return
    }

    if (Math.max(Math.abs(dx), Math.abs(dy)) >= AXIS_LOCK_PX) {
      drag.didDrag = true
      suppressNextClickRef.current = true
    }
    if (!isMulti || Math.abs(dx) < AXIS_LOCK_PX || Math.abs(dx) < Math.abs(dy)) {
      return
    }
    const curIdx = activeIndexRef.current
    const canMove =
      (dx < 0 && curIdx < photos.length - 1) || (dx > 0 && curIdx > 0)
    if (canMove) {
      setDragFade(Math.min(1, Math.abs(dx) / DRAG_FADE_DISTANCE_PX) * 0.45)
    }
  }

  const finishMouseDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    const drag = mouseDragRef.current
    if (!drag) return
    mouseDragRef.current = null
    setIsZoomInteracting(false)
    if (drag.didDrag) {
      suppressNextClickRef.current = true
    }
    if (drag.mode === 'pan' || !isMulti) return
    const dx = e.clientX - drag.startX
    const elapsedMs = Math.max(1, performance.now() - drag.startTime)
    const velocity = Math.abs(dx) / elapsedMs
    const shouldCommit =
      Math.abs(dx) >= SWIPE_COMMIT_PX ||
      (Math.abs(dx) >= SWIPE_FLICK_MIN_PX && velocity >= SWIPE_FLICK_VELOCITY)
    const curIdx = activeIndexRef.current
    if (shouldCommit && dx < 0 && curIdx < photos.length - 1) {
      navigateTo(curIdx + 1)
    } else if (shouldCommit && dx > 0 && curIdx > 0) {
      navigateTo(curIdx - 1)
    } else {
      setDragFade(0)
    }
  }

  const handleImageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    if (zoomRef.current.scale > 1.05) {
      resetZoom()
    } else {
      zoomAtPoint(DOUBLE_TAP_ZOOM, e.clientX, e.clientY)
    }
  }

  if (!currentPhoto || typeof document === 'undefined') return null

  const isCurrentFailed = failedUrls.includes(currentPhoto.rawUrl)
  const cardOpacity = !isOpenVisible
    ? 0
    : phase === 'fading-out' || phase === 'fading-in'
      ? 0
      : Math.max(0.55, 1 - dragFade)

  const cardTransitionDuration =
    dragFade > 0
      ? '0ms'
      : phase === 'fading-out'
        ? `${FADE_OUT_MS}ms`
        : '220ms'

  const zoomPercent = Math.round(zoom.scale * 100)
  const showZoomControls = !isCurrentFailed && !isDocument
  const showBottomPill = showZoomControls || isMulti
  const hasBottomBar = showBottomPill || Boolean(currentPhoto.attribution)
  const bottomBarHiddenOnSm = !showZoomControls && !currentPhoto.attribution
  const stageMaxStyle =
    !maximizedSize && stageSize.w > 0 && stageSize.h > 0
      ? {
          maxWidth: `${stageSize.w}px`,
          maxHeight: `${stageSize.h}px`,
        }
      : undefined

  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title} photo viewer` : 'Photo viewer'}
      onClick={(e) => {
        e.stopPropagation()
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false
          return
        }
        if (mouseDownOnBackdropRef.current && isBackdropTarget(e.target)) {
          handleClose()
        }
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={finishMouseDrag}
      onMouseLeave={finishMouseDrag}
      className={`fixed inset-0 z-[9999] flex touch-none flex-col overscroll-none bg-[#0a0f14]/92 backdrop-blur-md select-none transition-opacity duration-200 ease-out ${
        isOpenVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Clean Top Bar: subtle photo counter (left) + Close button (right) */}
      <div className="pointer-events-none flex w-full shrink-0 items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-5 sm:pt-4">
        <div className="flex min-w-0 items-center">
          {isMulti && (
            <span
              aria-live="polite"
              className="px-2 font-mono-code text-sm font-medium tabular-nums text-white/80"
            >
              {activeIndex + 1} / {photos.length}
            </span>
          )}
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          data-lightbox-controls="true"
          onClick={(e) => {
            e.stopPropagation()
            handleClose()
          }}
          aria-label={isDocument ? 'Close document' : 'Close photo'}
          className="pointer-events-auto flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/12 text-white shadow-[0_4px_16px_rgba(0,0,0,0.35)] backdrop-blur-md transition-all duration-150 hover:bg-white/22 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <X className="h-5 w-5" strokeWidth={2.25} />
        </button>
      </div>

      {/* Center Stage: borderless photo / PDF with tablet & desktop side arrows */}
      <div
        ref={stageRef}
        className={`relative flex min-h-0 w-full flex-1 items-center justify-center ${
          isMaximized
            ? 'px-2 py-1 sm:px-16 sm:py-1.5'
            : 'px-3 py-1 sm:px-16 sm:py-2'
        } ${
          !hasBottomBar
            ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4'
            : bottomBarHiddenOnSm
              ? 'sm:pb-4'
              : ''
        }`}
      >
        {/* Tablet & Desktop Left / Right Navigation Arrows */}
        {isMulti && canPrev && !isZoomed && (
          <button
            type="button"
            data-lightbox-controls="true"
            onClick={(e) => {
              e.stopPropagation()
              navigateTo(activeIndex - 1)
            }}
            aria-label="Previous photo"
            className="absolute top-1/2 left-3 z-20 hidden h-[44px] w-[44px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/12 text-white shadow-[0_4px_16px_rgba(0,0,0,0.35)] backdrop-blur-md transition-all hover:bg-white/22 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:left-4 sm:flex"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {isMulti && canNext && !isZoomed && (
          <button
            type="button"
            data-lightbox-controls="true"
            onClick={(e) => {
              e.stopPropagation()
              navigateTo(activeIndex + 1)
            }}
            aria-label="Next photo"
            className="absolute top-1/2 right-3 z-20 hidden h-[44px] w-[44px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/12 text-white shadow-[0_4px_16px_rgba(0,0,0,0.35)] backdrop-blur-md transition-all hover:bg-white/22 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:right-4 sm:flex"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {/* Photo / Document Frame (shrink-wraps content so tapping backdrop around it closes) */}
        <div
          ref={frameRef}
          className={`relative inline-flex items-center justify-center transition-all ease-out ${
            isDocument ? 'h-full' : ''
          }`}
          style={{
            opacity: cardOpacity,
            transform: isOpenVisible ? 'scale(1)' : 'scale(0.97)',
            transitionProperty: 'opacity, transform',
            transitionDuration: cardTransitionDuration,
          }}
        >
          {currentPhoto.document ? (
            <PdfDocumentViewer
              key={`${currentPhoto.rawUrl}-${activeIndex}`}
              document={currentPhoto.document}
              title={currentPhoto.alt}
              maximized={isMaximized}
            />
          ) : isCurrentFailed ? (
            failedMessages[currentPhoto.rawUrl] ? (
              <div className="rounded-xl bg-[#faf8f4] p-3 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
                <LockedFileError
                  message={failedMessages[currentPhoto.rawUrl]}
                  onRetry={() => {
                    const url = currentPhoto.rawUrl
                    setFailedMessages((prev) => {
                      const next = { ...prev }
                      delete next[url]
                      return next
                    })
                    setFailedUrls((prev) => prev.filter((u) => u !== url))
                  }}
                />
              </div>
            ) : (
              <div className="flex min-h-40 w-72 max-w-[calc(100vw-32px)] items-center justify-center rounded-xl bg-[#faf8f4] px-4 py-4 text-center text-sm font-medium text-[#334155] shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
                Photo unavailable
              </div>
            )
          ) : (
            <div
              ref={imageViewportRef}
              data-testid="lightbox-image-viewport"
              onDoubleClick={handleImageDoubleClick}
              style={
                maximizedSize
                  ? {
                      width: `${maximizedSize.width}px`,
                      height: `${maximizedSize.height}px`,
                    }
                  : undefined
              }
              className={`relative overflow-hidden rounded-lg shadow-[0_20px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/10 sm:rounded-xl ${
                isZoomed
                  ? 'cursor-grab active:cursor-grabbing'
                  : 'cursor-zoom-in'
              }`}
            >
              <StopPhotoImg
                key={`${currentPhoto.rawUrl}-${activeIndex}`}
                ref={imgRef}
                rawUrl={currentPhoto.rawUrl}
                alt={
                  isMulti
                    ? `${currentPhoto.alt} (${activeIndex + 1} of ${photos.length})`
                    : currentPhoto.alt
                }
                draggable={false}
                decoding="async"
                onLoad={(e) => {
                  const img = e.currentTarget
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalDims({
                      w: img.naturalWidth,
                      h: img.naturalHeight,
                    })
                  }
                  if (phaseRef.current === 'fading-in') {
                    finishFadeIn()
                  }
                }}
                loadingFallback={
                  <div className="flex h-40 w-64 max-w-full items-center justify-center gap-2 rounded-xl bg-[#faf8f4] px-4 text-center text-sm font-semibold text-[#334155]">
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    <span>Opening private file…</span>
                  </div>
                }
                onFinalError={(message) => {
                  if (message) {
                    setFailedMessages((prev) => ({
                      ...prev,
                      [currentPhoto.rawUrl]: message,
                    }))
                  }
                  setFailedUrls((prev) =>
                    prev.includes(currentPhoto.rawUrl)
                      ? prev
                      : [...prev, currentPhoto.rawUrl],
                  )
                  if (phaseRef.current === 'fading-in') {
                    finishFadeIn()
                  }
                }}
                style={{
                  ...stageMaxStyle,
                  transform: `translate3d(${zoom.panX}px, ${zoom.panY}px, 0) scale(${zoom.scale})`,
                  transformOrigin: 'center center',
                  transition: isZoomInteracting
                    ? 'none'
                    : 'transform 160ms ease-out',
                  willChange: isZoomed ? 'transform' : undefined,
                }}
                className={
                  maximizedSize
                    ? 'block h-full w-full object-contain select-none'
                    : 'block h-auto w-auto max-h-[calc(100dvh-160px)] max-w-[calc(100vw-24px)] select-none sm:max-h-[calc(100dvh-168px)] sm:max-w-[calc(100vw-128px)]'
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Clean Bottom Dock: one unified control pill + quiet borderless attribution */}
      {hasBottomBar && (
        <div
          className={`pointer-events-none flex w-full shrink-0 flex-col items-center gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-4 ${
            bottomBarHiddenOnSm ? 'sm:hidden' : ''
          }`}
        >
          {showBottomPill && (
            <div
              data-lightbox-controls="true"
              className={`pointer-events-auto inline-flex items-center rounded-full border border-white/15 bg-white/12 px-0.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md ${
                !showZoomControls ? 'sm:hidden' : ''
              }`}
            >
              {isMulti && (
                <>
                  <button
                    type="button"
                    disabled={!canPrev}
                    onClick={(e) => {
                      e.stopPropagation()
                      navigateTo(activeIndex - 1)
                    }}
                    aria-label="Previous photo"
                    className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/15 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent sm:hidden"
                  >
                    <ChevronLeft className="h-[18px] w-[18px]" />
                  </button>
                  <span
                    aria-hidden="true"
                    className="h-4 w-px bg-white/20 sm:hidden"
                  />
                </>
              )}

              {showZoomControls && (
                <>
                  <button
                    type="button"
                    disabled={zoom.scale <= 1.01}
                    onClick={(e) => {
                      e.stopPropagation()
                      applyZoom(zoom.scale / 1.4, zoom.panX, zoom.panY)
                    }}
                    aria-label="Zoom out"
                    className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/15 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent pointer-fine:h-9 pointer-fine:w-9"
                  >
                    <ZoomOut className="h-[17px] w-[17px]" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (isZoomed) resetZoom()
                      else applyZoom(2, 0, 0)
                    }}
                    title={isZoomed ? 'Tap to reset zoom' : 'Tap to zoom 2x'}
                    aria-label={
                      isZoomed
                        ? `Zoom ${zoomPercent}%, reset to 100%`
                        : 'Zoom 100%, tap to zoom 2x'
                    }
                    className="inline-flex h-[44px] min-w-[3.25rem] cursor-pointer items-center justify-center gap-1 rounded-full px-2 font-mono-code text-xs font-semibold tabular-nums transition-colors hover:bg-white/15 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 pointer-fine:h-9"
                  >
                    <span>{zoomPercent}%</span>
                    {isZoomed && (
                      <RotateCcw
                        className="h-3 w-3 opacity-80"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={zoom.scale >= MAX_ZOOM - 0.05}
                    onClick={(e) => {
                      e.stopPropagation()
                      applyZoom(zoom.scale * 1.4, zoom.panX, zoom.panY)
                    }}
                    aria-label="Zoom in"
                    className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/15 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent pointer-fine:h-9 pointer-fine:w-9"
                  >
                    <ZoomIn className="h-[17px] w-[17px]" />
                  </button>
                </>
              )}

              {isMulti && (
                <>
                  {showZoomControls && (
                    <span
                      aria-hidden="true"
                      className="h-4 w-px bg-white/20 sm:hidden"
                    />
                  )}
                  <button
                    type="button"
                    disabled={!canNext}
                    onClick={(e) => {
                      e.stopPropagation()
                      navigateTo(activeIndex + 1)
                    }}
                    aria-label="Next photo"
                    className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/15 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent sm:hidden"
                  >
                    <ChevronRight className="h-[18px] w-[18px]" />
                  </button>
                </>
              )}
            </div>
          )}

          {currentPhoto.attribution && (
            <p className="max-w-[calc(100vw-32px)] truncate text-center text-xs font-normal text-white/60">
              {currentPhoto.attribution}
            </p>
          )}
        </div>
      )}
    </div>,
    document.body,
  )
}
