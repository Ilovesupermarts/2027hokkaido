import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ItineraryStop } from '../types/itinerary'
import { getStopPhotos, resolveStopImageUrl } from '../utils/stopImages'
import type { LightboxPhoto } from './PhotoLightbox'
import { StopPhotoImg } from './StopPhotoImg'

type StopPhotoSource = Pick<
  ItineraryStop,
  | 'title'
  | 'headerPhotos'
  | 'headerImage'
  | 'headerImageAlt'
  | 'headerImageAttribution'
>

interface StopHeaderPhotoProps {
  stop: StopPhotoSource
  accentColor: string
  onOpenPhotoLightbox?: (
    photos: LightboxPhoto[],
    index: number,
    title?: string,
  ) => void
}

export function StopHeaderPhoto({
  stop,
  accentColor,
  onOpenPhotoLightbox,
}: StopHeaderPhotoProps) {
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollRafRef = useRef<number | null>(null)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  const didDragRef = useRef(false)

  const resolvedPhotos = getStopPhotos(stop)
    .map((photo) => {
      const resolvedSrc = resolveStopImageUrl(photo.url)
      if (!resolvedSrc || failedUrls.includes(photo.url)) return null
      return {
        rawUrl: photo.url,
        alt: photo.alt?.trim() || stop.title,
        attribution: photo.attribution?.trim() || '',
      }
    })
    .filter(
      (item): item is { rawUrl: string; alt: string; attribution: string } =>
        item !== null,
    )

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current)
      }
    }
  }, [])

  if (resolvedPhotos.length === 0) return null

  const clampedIndex = Math.min(activeIndex, resolvedPhotos.length - 1)
  const isMulti = resolvedPhotos.length > 1

  const markFailed = (rawUrl: string) => {
    setFailedUrls((prev) => (prev.includes(rawUrl) ? prev : [...prev, rawUrl]))
  }

  const scrollToPhoto = (nextIndex: number) => {
    const bounded = Math.max(0, Math.min(resolvedPhotos.length - 1, nextIndex))
    setActiveIndex(bounded)
    const el = trackRef.current
    if (!el) return
    el.scrollTo({
      left: bounded * el.clientWidth,
      behavior: 'smooth',
    })
  }

  const handleTrackScroll = () => {
    if (scrollRafRef.current !== null) return
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null
      const el = trackRef.current
      if (!el || el.clientWidth <= 0) return
      const next = Math.round(el.scrollLeft / el.clientWidth)
      const bounded = Math.max(0, Math.min(resolvedPhotos.length - 1, next))
      setActiveIndex(bounded)
    })
  }

  if (!isMulti) {
    const only = resolvedPhotos[0]
    return (
      <figure className="relative mt-2.5 overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/[0.04]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onOpenPhotoLightbox?.(resolvedPhotos, 0, stop.title)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation()
            }
          }}
          aria-label={`View full size photo of ${only.alt}`}
          className="block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wada-primary)]"
        >
          <StopPhotoImg
            rawUrl={only.rawUrl}
            alt={only.alt}
            loading="lazy"
            decoding="async"
            onFinalError={() => markFailed(only.rawUrl)}
            className="aspect-[16/9] max-h-56 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
          />
        </button>
        {only.attribution && (
          <figcaption className="pointer-events-none absolute right-2 bottom-2 max-w-[85%] truncate rounded-md bg-black/50 px-2 py-0.5 text-[0.625rem] font-medium text-white/90 backdrop-blur-xs">
            {only.attribution}
          </figcaption>
        )}
      </figure>
    )
  }

  const canPrev = clampedIndex > 0
  const canNext = clampedIndex < resolvedPhotos.length - 1

  return (
    <div
      className="mt-2.5"
      data-no-day-swipe="true"
      aria-roledescription="carousel"
      aria-label={`${stop.title} photos`}
    >
      <div className="relative overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/[0.04]">
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          onPointerDown={(e) => {
            dragStartRef.current = { x: e.clientX, y: e.clientY }
            didDragRef.current = false
          }}
          onPointerMove={(e) => {
            const start = dragStartRef.current
            if (
              start &&
              (Math.abs(e.clientX - start.x) > 8 ||
                Math.abs(e.clientY - start.y) > 8)
            ) {
              didDragRef.current = true
            }
          }}
          onTouchStart={(e) => {
            const touch = e.touches[0]
            if (touch) {
              dragStartRef.current = { x: touch.clientX, y: touch.clientY }
              didDragRef.current = false
            }
          }}
          onTouchMove={(e) => {
            const start = dragStartRef.current
            const touch = e.touches[0]
            if (
              start &&
              touch &&
              (Math.abs(touch.clientX - start.x) > 8 ||
                Math.abs(touch.clientY - start.y) > 8)
            ) {
              didDragRef.current = true
            }
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth"
        >
          {resolvedPhotos.map((photo, idx) => (
            <figure
              key={`${photo.rawUrl}-${idx}`}
              className="relative w-full shrink-0 snap-center snap-always"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  if (didDragRef.current) {
                    didDragRef.current = false
                    return
                  }
                  onOpenPhotoLightbox?.(resolvedPhotos, idx, stop.title)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation()
                  }
                }}
                aria-label={`View full size photo ${idx + 1} of ${resolvedPhotos.length}: ${photo.alt}`}
                className="block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wada-primary)]"
              >
                <StopPhotoImg
                  rawUrl={photo.rawUrl}
                  alt={`${photo.alt} (${idx + 1} of ${resolvedPhotos.length})`}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onFinalError={() => markFailed(photo.rawUrl)}
                  className="aspect-[16/9] max-h-56 w-full select-none object-cover"
                />
              </button>
              {photo.attribution && (
                <figcaption className="pointer-events-none absolute right-2 bottom-2 max-w-[80%] truncate rounded-md bg-black/50 px-2 py-0.5 text-[0.625rem] font-medium text-white/90 backdrop-blur-xs">
                  {photo.attribution}
                </figcaption>
              )}
            </figure>
          ))}
        </div>

        {/* Subtle Left / Right Swipe Arrows */}
        {canPrev && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              scrollToPhoto(clampedIndex - 1)
            }}
            aria-label="Previous photo"
            className="absolute top-1/2 left-2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/32 text-white/90 shadow-xs backdrop-blur-xs transition-all hover:bg-black/55 active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {canNext && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              scrollToPhoto(clampedIndex + 1)
            }}
            aria-label="Next photo"
            className="absolute top-1/2 right-2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/32 text-white/90 shadow-xs backdrop-blur-xs transition-all hover:bg-black/55 active:scale-95"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Dot Counter Below Photo */}
      <div
        className="mt-2 flex items-center justify-center gap-1.5"
        role="tablist"
        aria-label="Photo selector"
        onClick={(e) => e.stopPropagation()}
      >
        {resolvedPhotos.map((photo, idx) => {
          const isCurrent = idx === clampedIndex
          return (
            <button
              key={`dot-${photo.rawUrl}-${idx}`}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Photo ${idx + 1} of ${resolvedPhotos.length}`}
              onClick={(e) => {
                e.stopPropagation()
                scrollToPhoto(idx)
              }}
              className="flex items-center justify-center rounded-full p-0.5 transition-all focus:outline-none"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-200 ${
                  isCurrent
                    ? 'w-4'
                    : 'w-1.5 bg-[var(--wada-ink)]/25 hover:bg-[var(--wada-ink)]/45'
                }`}
                style={isCurrent ? { backgroundColor: accentColor } : undefined}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
