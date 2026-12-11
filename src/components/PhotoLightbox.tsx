import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { resolveStopImageUrl } from '../utils/stopImages'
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

/**
 * True when a touch/mouse/wheel event starts inside the PDF viewer's own
 * scrollable page area, which handles its own scrolling, panning and zooming.
 */
function isPanAreaTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('[data-lightbox-pan="true"]') !== null
  )
}

export interface PhotoLightboxState {
  photos: LightboxPhoto[]
  initialIndex: number
  title?: string
}

interface PhotoLightboxProps {
  photos: LightboxPhoto[]
  initialIndex: number
  title?: string
  onClose: () => void
}

type TransitionPhase = 'idle' | 'fading-out' | 'fading-in'

const FADE_OUT_MS = 160
const CLOSE_FADE_MS = 180
const SWIPE_COMMIT_PX = 44
const SWIPE_FLICK_MIN_PX = 22
const SWIPE_FLICK_VELOCITY = 0.28
const AXIS_LOCK_PX = 8
const DRAG_FADE_DISTANCE_PX = 140

export function PhotoLightbox({
  photos,
  initialIndex,
  title,
  onClose,
}: PhotoLightboxProps) {
  const safeInitial = Math.max(0, Math.min(photos.length - 1, initialIndex))
  const [activeIndex, setActiveIndex] = useState(safeInitial)
  const [phase, setPhase] = useState<TransitionPhase>('idle')
  const [dragFade, setDragFade] = useState(0)
  const [isOpenVisible, setIsOpenVisible] = useState(false)
  const [failedUrls, setFailedUrls] = useState<string[]>([])

  const overlayRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const activeIndexRef = useRef(safeInitial)
  const targetIndexRef = useRef(safeInitial)
  const phaseRef = useRef<TransitionPhase>('idle')
  const isClosingRef = useRef(false)
  const suppressNextClickRef = useRef(false)
  const mouseDownOnBackdropRef = useRef(false)
  const fadeTimerRef = useRef<number | null>(null)
  const loadFallbackTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const raf1Ref = useRef<number | null>(null)
  const raf2Ref = useRef<number | null>(null)

  const isMulti = photos.length > 1
  const currentPhoto = photos[activeIndex] ?? photos[0]
  const canPrev = activeIndex > 0
  const canNext = activeIndex < photos.length - 1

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
      targetIndexRef.current = bounded
      setDragFade(0)
      phaseRef.current = 'fading-out'
      setPhase('fading-out')

      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null
        activeIndexRef.current = bounded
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
    [clearTransitionTimers, finishFadeIn, photos.length],
  )

  // If the newly swapped image is already cached/complete (or failed), fade it in right away
  useEffect(() => {
    if (phase !== 'fading-in') return
    const imgEl = imgRef.current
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
      const src = resolveStopImageUrl(
        item.document?.pages[0] ?? item.rawUrl,
      )
      if (!src) continue
      const preload = new Image()
      preload.referrerPolicy = 'no-referrer'
      preload.decoding = 'async'
      preload.src = src
    }
  }, [activeIndex, photos])

  // Keyboard shortcuts (Escape to close, ArrowLeft/ArrowRight to navigate)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        handleClose()
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        e.preventDefault()
        e.stopPropagation()
        navigateTo(targetIndexRef.current - 1)
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        e.preventDefault()
        e.stopPropagation()
        navigateTo(targetIndexRef.current + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [handleClose, navigateTo, photos.length])

  // Native touch & wheel handling: locks background scroll/touch completely,
  // powers swipe navigation, and closes on clean tap outside the photo
  useEffect(() => {
    const el = overlayRef.current
    if (!el) return

    let touchGesture: {
      startX: number
      startY: number
      startTime: number
      axis: 'horizontal' | 'vertical' | null
      lastDx: number
      startedOnBackdrop: boolean
      didMove: boolean
      /** Scroll area of the PDF viewer the touch started in, if any. */
      panArea: HTMLElement | null
    } | null = null

    // A swipe inside the PDF viewer may switch attachments only when the page
    // can't scroll sideways (i.e. not zoomed in) and no text is being selected.
    const panAreaAllowsSwipe = (panArea: HTMLElement): boolean => {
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

    const onTouchStart = (e: globalThis.TouchEvent) => {
      e.stopPropagation()
      suppressNextClickRef.current = false
      if (isClosingRef.current) return
      if (e.touches.length !== 1) {
        touchGesture = null
        setDragFade(0)
        return
      }
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('button, [data-lightbox-controls="true"]') !== null
      ) {
        touchGesture = null
        return
      }
      // The PDF viewer handles its own scroll / pan / pinch-zoom gestures;
      // a sideways swipe there only switches attachments when not zoomed in.
      const panArea =
        isPanAreaTarget(e.target) && e.target instanceof Element
          ? e.target.closest<HTMLElement>('[data-lightbox-pan="true"]')
          : null
      if (panArea && (photos.length <= 1 || !panAreaAllowsSwipe(panArea))) {
        touchGesture = null
        setDragFade(0)
        return
      }
      const touch = e.touches[0]
      touchGesture = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        axis: null,
        lastDx: 0,
        startedOnBackdrop: !panArea && isBackdropTarget(e.target),
        didMove: false,
        panArea,
      }
    }

    const onTouchMove = (e: globalThis.TouchEvent) => {
      e.stopPropagation()
      const panGesture = touchGesture?.panArea ? touchGesture : null
      if (isPanAreaTarget(e.target) && !panGesture) {
        // Let the PDF viewer scroll natively (it contains its own overscroll)
        return
      }
      if (!panGesture && e.cancelable) {
        // Always prevent native scroll/bounce while the lightbox is open
        e.preventDefault()
      }
      if (!touchGesture || e.touches.length !== 1) return

      const touch = e.touches[0]
      const dx = touch.clientX - touchGesture.startX
      const dy = touch.clientY - touchGesture.startY

      if (panGesture) {
        // Inside the PDF: vertical drags scroll the document natively; a
        // long press (text selection) or a selection in progress never swipes.
        if (panGesture.axis === null) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_PX) return
          const heldTooLong = performance.now() - panGesture.startTime > 450
          panGesture.axis =
            !heldTooLong &&
            Math.abs(dx) > Math.abs(dy) * 1.2 &&
            panGesture.panArea !== null &&
            panAreaAllowsSwipe(panGesture.panArea)
              ? 'horizontal'
              : 'vertical'
          if (panGesture.axis === 'vertical') {
            touchGesture = null
            return
          }
        }
        if (e.cancelable) e.preventDefault()
      }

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
      if (!touchGesture) return
      const gesture = touchGesture
      touchGesture = null

      const endTouch = e.changedTouches[0]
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
    }

    const onWheel = (e: WheelEvent) => {
      e.stopPropagation()
      if (isPanAreaTarget(e.target)) return
      if (e.cancelable) {
        e.preventDefault()
      }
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
  }, [handleClose, isBackdropTarget, navigateTo, photos.length])

  // Optional desktop mouse drag swipe support
  const mouseDragRef = useRef<{
    startX: number
    startY: number
    startTime: number
    active: boolean
    didDrag: boolean
  } | null>(null)

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    suppressNextClickRef.current = false
    mouseDownOnBackdropRef.current = isBackdropTarget(e.target)
    if (isClosingRef.current || e.button !== 0) return
    if (isPanAreaTarget(e.target)) return
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('button, [data-lightbox-controls="true"]')
    ) {
      return
    }
    mouseDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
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
    if (drag.didDrag) {
      suppressNextClickRef.current = true
    }
    if (!isMulti) return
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
      className={`fixed inset-0 z-[9999] flex touch-none flex-col items-center justify-center overscroll-none bg-black/70 px-5 py-6 backdrop-blur-[4px] select-none transition-opacity duration-200 ease-out sm:px-10 sm:py-8 ${
        isOpenVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Subtle Desktop Left / Right Navigation Arrows */}
      {isMulti && canPrev && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            navigateTo(activeIndex - 1)
          }}
          aria-label="Previous photo"
          className="fixed top-1/2 left-3 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white shadow-lg backdrop-blur-xs transition-all hover:scale-105 hover:bg-black/65 active:scale-95 sm:flex"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      {isMulti && canNext && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            navigateTo(activeIndex + 1)
          }}
          aria-label="Next photo"
          className="fixed top-1/2 right-3 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white shadow-lg backdrop-blur-xs transition-all hover:scale-105 hover:bg-black/65 active:scale-95 sm:flex"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {/* White-Bordered Photo Frame with Drop Shadow & Top-Right Close Button */}
      <div
        ref={frameRef}
        className="relative inline-block rounded-[10px] bg-white p-2 shadow-[0_24px_64px_rgba(0,0,0,0.58),0_8px_22px_rgba(0,0,0,0.34)] transition-all ease-out sm:rounded-xl sm:p-2.5"
        style={{
          opacity: cardOpacity,
          transform: isOpenVisible ? 'scale(1)' : 'scale(0.96)',
          transitionProperty: 'opacity, transform',
          transitionDuration: cardTransitionDuration,
        }}
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            handleClose()
          }}
          aria-label={currentPhoto.document ? 'Close document' : 'Close photo'}
          className="absolute -top-3.5 -right-3.5 z-30 flex h-9 w-9 cursor-pointer before:absolute before:-inset-1.5 before:rounded-full before:content-[''] items-center justify-center rounded-full border-2 border-white bg-[#12354e]/95 text-white shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-150 hover:scale-105 hover:bg-[#12354e] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:-top-4 sm:-right-4 sm:h-10 sm:w-10"
        >
          <X className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />
        </button>

        {currentPhoto.document ? (
          <PdfDocumentViewer
            key={`${currentPhoto.rawUrl}-${activeIndex}`}
            document={currentPhoto.document}
            title={currentPhoto.alt}
          />
        ) : isCurrentFailed ? (
          <div className="flex h-40 w-60 items-center justify-center rounded-[4px] bg-[#f4f1ea] px-4 text-center text-xs font-medium text-[#5c6f7f]">
            Photo unavailable
          </div>
        ) : (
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
            onLoad={() => {
              if (phaseRef.current === 'fading-in') {
                finishFadeIn()
              }
            }}
            onFinalError={() => {
              setFailedUrls((prev) =>
                prev.includes(currentPhoto.rawUrl)
                  ? prev
                  : [...prev, currentPhoto.rawUrl],
              )
              if (phaseRef.current === 'fading-in') {
                finishFadeIn()
              }
            }}
            className="block h-auto w-auto max-h-[calc(100dvh-136px)] max-w-[calc(100vw-56px)] rounded-[4px] select-none sm:max-h-[calc(100dvh-156px)] sm:max-w-[calc(100vw-112px)] sm:rounded-[5px]"
          />
        )}
      </div>

      {/* Multi-Photo Indicators & Attribution Below Frame */}
      {(isMulti || currentPhoto.attribution) && (
        <div className="mt-3.5 flex max-w-[calc(100vw-40px)] flex-col items-center gap-1.5 sm:mt-4">
          {isMulti && (
            <div
              data-lightbox-controls="true"
              className="flex items-center gap-2.5 rounded-full bg-black/45 px-3 py-1.5 backdrop-blur-xs"
            >
              <div
                className="flex items-center gap-1.5"
                role="tablist"
                aria-label="Photo selector"
              >
                {photos.map((photo, idx) => {
                  const isCurrent = idx === activeIndex
                  return (
                    <button
                      key={`lb-dot-${photo.rawUrl}-${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Photo ${idx + 1} of ${photos.length}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        navigateTo(idx)
                      }}
                      className="flex h-9 min-w-7 cursor-pointer items-center justify-center rounded-full px-1 focus:outline-none pointer-fine:h-auto pointer-fine:min-w-0 pointer-fine:p-0.5"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all duration-200 ${
                          isCurrent
                            ? 'w-4 bg-white'
                            : 'w-1.5 bg-white/40 hover:bg-white/70'
                        }`}
                      />
                    </button>
                  )
                })}
              </div>
              <span className="font-mono-code text-[0.6875rem] font-semibold text-white/90">
                {activeIndex + 1} / {photos.length}
              </span>
            </div>
          )}

          {currentPhoto.attribution && (
            <p className="max-w-full truncate rounded-md bg-black/40 px-2.5 py-0.5 text-[0.6875rem] font-medium text-white/85 backdrop-blur-xs">
              {currentPhoto.attribution}
            </p>
          )}
        </div>
      )}
    </div>,
    document.body,
  )
}
