import { useEffect, useRef, useState, type RefObject } from 'react'

export type SwipeDirection = 'next' | 'prev'

interface UseTimelineSwipeOptions {
  containerRef: RefObject<HTMLElement | null>
  enabled: boolean
  canGoPrev: boolean
  canGoNext: boolean
  onSwipe: (direction: SwipeDirection) => void
}

export interface TimelineSwipeState {
  dragOffsetX: number
  isDragging: boolean
  pendingDirection: SwipeDirection | null
  isReadyToCommit: boolean
}

const IDLE_STATE: TimelineSwipeState = {
  dragOffsetX: 0,
  isDragging: false,
  pendingDirection: null,
  isReadyToCommit: false,
}

const EDGE_GUARD_PX = 20
const AXIS_LOCK_DISTANCE_PX = 10
const HORIZONTAL_RATIO = 1.25
const COMMIT_DISTANCE_PX = 56
const FLICK_MIN_DISTANCE_PX = 28
const FLICK_VELOCITY_PX_PER_MS = 0.35
const MAX_DRAG_PX = 84
const MAX_BOUNDARY_DRAG_PX = 24
const HINT_DISTANCE_PX = 18

function hasHorizontallyScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement,
): boolean {
  let node = target instanceof HTMLElement ? target : null
  while (node && node !== boundary) {
    if (node.dataset.noDaySwipe === 'true') {
      return true
    }
    if (node.scrollWidth > node.clientWidth + 2) {
      const overflowX = window.getComputedStyle(node).overflowX
      if (overflowX === 'auto' || overflowX === 'scroll') {
        return true
      }
    }
    node = node.parentElement
  }
  return false
}

export function useTimelineSwipe({
  containerRef,
  enabled,
  canGoPrev,
  canGoNext,
  onSwipe,
}: UseTimelineSwipeOptions): TimelineSwipeState {
  const [swipeState, setSwipeState] = useState<TimelineSwipeState>(IDLE_STATE)

  const latestRef = useRef({
    enabled,
    canGoPrev,
    canGoNext,
    onSwipe,
  })

  useEffect(() => {
    latestRef.current = {
      enabled,
      canGoPrev,
      canGoNext,
      onSwipe,
    }
  }, [enabled, canGoPrev, canGoNext, onSwipe])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let activeGesture: {
      startX: number
      startY: number
      startTime: number
      axis: 'horizontal' | 'vertical' | null
      lastDx: number
    } | null = null

    const resetDrag = () => {
      activeGesture = null
      setSwipeState((prev) => (prev.isDragging ? IDLE_STATE : prev))
    }

    const onTouchStart = (e: globalThis.TouchEvent) => {
      const { enabled: isEnabled } = latestRef.current
      if (!isEnabled || e.touches.length !== 1) {
        resetDrag()
        return
      }

      const touch = e.touches[0]
      if (
        touch.clientX < EDGE_GUARD_PX ||
        touch.clientX > window.innerWidth - EDGE_GUARD_PX
      ) {
        activeGesture = null
        return
      }

      if (hasHorizontallyScrollableAncestor(e.target, el)) {
        activeGesture = null
        return
      }

      activeGesture = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        axis: null,
        lastDx: 0,
      }
    }

    const onTouchMove = (e: globalThis.TouchEvent) => {
      if (!activeGesture) return
      if (!latestRef.current.enabled || e.touches.length !== 1) {
        resetDrag()
        return
      }

      const touch = e.touches[0]
      const dx = touch.clientX - activeGesture.startX
      const dy = touch.clientY - activeGesture.startY

      if (activeGesture.axis === null) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_DISTANCE_PX) {
          return
        }
        if (Math.abs(dx) > Math.abs(dy) * HORIZONTAL_RATIO) {
          activeGesture.axis = 'horizontal'
        } else {
          activeGesture.axis = 'vertical'
          return
        }
      }

      if (activeGesture.axis !== 'horizontal') return

      if (e.cancelable) {
        e.preventDefault()
      }

      activeGesture.lastDx = dx
      const direction: SwipeDirection = dx < 0 ? 'next' : 'prev'
      const canMove =
        direction === 'next'
          ? latestRef.current.canGoNext
          : latestRef.current.canGoPrev

      const dragOffsetX = canMove
        ? Math.sign(dx) * Math.min(MAX_DRAG_PX, Math.abs(dx) * 0.45)
        : Math.sign(dx) * Math.min(MAX_BOUNDARY_DRAG_PX, Math.abs(dx) * 0.16)

      const absDx = Math.abs(dx)
      setSwipeState({
        dragOffsetX,
        isDragging: true,
        pendingDirection:
          canMove && absDx >= HINT_DISTANCE_PX ? direction : null,
        isReadyToCommit: canMove && absDx >= COMMIT_DISTANCE_PX,
      })
    }

    const onTouchEnd = (e: globalThis.TouchEvent) => {
      if (!activeGesture) return
      const gesture = activeGesture
      activeGesture = null

      if (gesture.axis !== 'horizontal') {
        setSwipeState((prev) => (prev.isDragging ? IDLE_STATE : prev))
        return
      }

      const endTouch = e.changedTouches[0]
      const dx = endTouch ? endTouch.clientX - gesture.startX : gesture.lastDx
      const elapsedMs = Math.max(1, performance.now() - gesture.startTime)
      const velocity = Math.abs(dx) / elapsedMs
      const direction: SwipeDirection = dx < 0 ? 'next' : 'prev'
      const canMove =
        direction === 'next'
          ? latestRef.current.canGoNext
          : latestRef.current.canGoPrev

      const shouldCommit =
        canMove &&
        (Math.abs(dx) >= COMMIT_DISTANCE_PX ||
          (Math.abs(dx) >= FLICK_MIN_DISTANCE_PX &&
            velocity >= FLICK_VELOCITY_PX_PER_MS))

      setSwipeState(IDLE_STATE)

      if (shouldCommit) {
        latestRef.current.onSwipe(direction)
      }
    }

    const onTouchCancel = () => {
      resetDrag()
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchCancel, { passive: true })

    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchCancel)
    }
  }, [containerRef])

  return enabled ? swipeState : IDLE_STATE
}
