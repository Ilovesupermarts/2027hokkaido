import { ArrowDown, ChevronDown } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { INTRO_PHOTOS, useIntroContent } from '../data/introContent'
import type { InkScrollBridge } from '../theme/inkScrollBridge'

interface IntroShowcaseProps {
  scrollBridge: InkScrollBridge
  onEnterItinerary: () => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function formatIndex(idx: number): string {
  return String(idx + 1).padStart(2, '0')
}

export function IntroShowcase({
  scrollBridge,
  onEnterItinerary,
}: IntroShowcaseProps) {
  const { title, subtext, descriptionParagraphs } = useIntroContent()
  const photos = INTRO_PHOTOS

  const sectionRef = useRef<HTMLElement>(null)
  const photoWrapperRefs = useRef<(HTMLDivElement | null)[]>([])
  const photoImgRefs = useRef<(HTMLImageElement | null)[]>([])
  const wipeSeamRefs = useRef<(HTMLDivElement | null)[]>([])
  const titleGroupRef = useRef<HTMLDivElement>(null)
  const titleHeadingRef = useRef<HTMLHeadingElement>(null)
  const dividerRef = useRef<HTMLDivElement>(null)
  const subtextContainerRef = useRef<HTMLParagraphElement>(null)
  const subtextSegmentRefs = useRef<(HTMLSpanElement | null)[]>([])
  const narrativeCardRef = useRef<HTMLDivElement>(null)
  const descriptionWordRefs = useRef<(HTMLSpanElement | null)[]>([])
  const scrollCueRef = useRef<HTMLDivElement>(null)
  const enterCtaRef = useRef<HTMLDivElement>(null)
  const progressBarFillRef = useRef<HTMLDivElement>(null)

  const [activePhotoIdx, setActivePhotoIdx] = useState(0)
  const activePhotoIdxRef = useRef(0)

  const titleWords = useMemo(
    () => title.split(/\s+/).filter(Boolean),
    [title],
  )

  const subtextSegments = useMemo(() => {
    // Split on comma or ampersand while keeping exact original text & punctuation intact
    const parts = subtext.match(/[^,&]+(?:[,&]\s*)?/g)
    const cleaned = (parts && parts.length > 0 ? parts : [subtext])
      .map((part) => part.trim())
      .filter(Boolean)
    return cleaned.length > 0 ? cleaned : [subtext]
  }, [subtext])

  const descriptionWordEntries = useMemo(() => {
    const paragraphs = descriptionParagraphs.map((paragraph) =>
      paragraph.split(/\s+/).filter(Boolean),
    )
    const offsets = paragraphs.reduce<number[]>((acc, _words, idx) => {
      const prev = idx === 0 ? 0 : acc[idx - 1] + paragraphs[idx - 1].length
      acc.push(prev)
      return acc
    }, [])
    const totalWords =
      paragraphs.length === 0
        ? 0
        : offsets[paragraphs.length - 1] +
          paragraphs[paragraphs.length - 1].length
    const structured = paragraphs.map((words, pIdx) =>
      words.map((word, wIdx) => ({
        word,
        globalIndex: offsets[pIdx] + wIdx,
      })),
    )
    return { structured, totalWords }
  }, [descriptionParagraphs])

  // Track height scales cleanly with number of uploaded photos in Image/
  const totalTrackVh = Math.max(260, photos.length * 165)

  const scrollToPhoto = useCallback(
    (index: number) => {
      const section = sectionRef.current
      if (!section || photos.length === 0) return
      const sectionTop = section.offsetTop
      const scrollable = Math.max(1, section.offsetHeight - window.innerHeight)
      const targetProgress =
        index === 0
          ? 0
          : clamp((index + 0.32) / photos.length, 0, 0.96)
      window.scrollTo({
        top: sectionTop + targetProgress * scrollable,
        behavior: 'smooth',
      })
    },
    [photos.length],
  )

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let targetProgress = 0
    let smoothProgress = 0
    let rafId = 0
    let lastScrollY = window.scrollY

    const computeTargetProgress = () => {
      const section = sectionRef.current
      if (!section) return 0
      const rect = section.getBoundingClientRect()
      const scrollable = Math.max(1, section.offsetHeight - window.innerHeight)
      return clamp(-rect.top / scrollable, 0, 1)
    }

    const applyFrame = (p: number) => {
      const count = Math.max(1, photos.length)

      // 1. Update full-bleed photos with parallax pan, zoom & upward curtain-wipe reveal
      let dominantIdx = 0
      for (let i = 0; i < photos.length; i++) {
        const wrapper = photoWrapperRefs.current[i]
        const img = photoImgRefs.current[i]
        const seam = wipeSeamRefs.current[i]
        if (!wrapper || !img) continue

        if (i === 0) {
          const localEnd = 1 / count
          const localP = clamp(p / Math.max(0.01, localEnd), 0, 1)
          const nextStart = count > 1 ? Math.max(0.05, (1 - 0.16) / count) : 2
          const nextEnd = count > 1 ? Math.min(0.95, (1 + 0.18) / count) : 3
          const nextReveal = count > 1 ? smoothstep(nextStart, nextEnd, p) : 0

          if (prefersReducedMotion) {
            img.style.objectPosition = '50% 42%'
            img.style.transform = 'none'
            img.style.filter = 'none'
          } else {
            const posY = 14 + localP * 64
            const scale = 1.03 + localP * 0.085 - nextReveal * 0.025
            const liftY = -nextReveal * 22
            img.style.objectPosition = `50% ${posY.toFixed(2)}%`
            img.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
            img.style.filter = `brightness(${(1 - nextReveal * 0.28).toFixed(3)})`
          }
          wrapper.style.clipPath = 'none'
        } else {
          const revealStart = Math.max(0.05, (i - 0.16) / count)
          const revealEnd = Math.min(0.95, (i + 0.18) / count)
          const reveal = smoothstep(revealStart, revealEnd, p)

          if (reveal > 0.45) {
            dominantIdx = i
          }

          const hasNext = i < count - 1
          const nextStart = hasNext
            ? Math.max(0.05, (i + 1 - 0.16) / count)
            : 2
          const nextEnd = hasNext
            ? Math.min(0.95, (i + 1 + 0.18) / count)
            : 3
          const nextReveal = hasNext ? smoothstep(nextStart, nextEnd, p) : 0

          const stageEnd = (i + 1) / count
          const localP = clamp(
            (p - revealStart) / Math.max(0.01, stageEnd - revealStart),
            0,
            1,
          )

          if (prefersReducedMotion) {
            wrapper.style.clipPath = 'none'
            wrapper.style.opacity = reveal.toFixed(3)
            img.style.objectPosition = '50% 44%'
            img.style.transform = 'none'
            img.style.filter = 'none'
          } else {
            wrapper.style.opacity = '1'
            const topInset = (1 - reveal) * 100
            wrapper.style.clipPath =
              reveal >= 0.999
                ? 'none'
                : `inset(${topInset.toFixed(3)}% 0 0 0)`

            const posY = 12 + localP * 68
            const scale =
              1.12 - reveal * 0.08 + localP * 0.075 - nextReveal * 0.02
            const liftY = (1 - reveal) * 28 - nextReveal * 20
            img.style.objectPosition = `50% ${posY.toFixed(2)}%`
            img.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
            img.style.filter = `brightness(${(1 - nextReveal * 0.28).toFixed(3)})`

            if (seam) {
              const seamOpacity = Math.sin(reveal * Math.PI) * 0.85
              seam.style.top = `${topInset.toFixed(3)}%`
              seam.style.opacity = seamOpacity.toFixed(3)
            }
          }
        }
      }

      if (dominantIdx !== activePhotoIdxRef.current) {
        activePhotoIdxRef.current = dominantIdx
        setActivePhotoIdx(dominantIdx)
      }

      // 2. Top-positioned Title & Sub-text dynamic scroll choreography
      const exitFade = smoothstep(0.9, 1.0, p)

      if (titleGroupRef.current) {
        if (prefersReducedMotion) {
          titleGroupRef.current.style.transform = 'none'
          titleGroupRef.current.style.opacity = '1'
        } else {
          const compactPhase = smoothstep(0.14, 0.72, p)
          const driftY = -compactPhase * 14 - exitFade * 18
          const scale = 1 - compactPhase * 0.08
          titleGroupRef.current.style.transform = `translate3d(0, ${driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
          titleGroupRef.current.style.opacity = (1 - exitFade * 0.35).toFixed(3)
        }
      }

      if (titleHeadingRef.current && !prefersReducedMotion) {
        const isNarrow = window.innerWidth < 640
        const tracking = isNarrow ? 0.045 + p * 0.035 : 0.08 + p * 0.065
        titleHeadingRef.current.style.letterSpacing = `${tracking.toFixed(4)}em`
      }

      if (dividerRef.current) {
        const lineScale = prefersReducedMotion
          ? 1
          : 0.36 + smoothstep(0, 0.55, p) * 0.64
        dividerRef.current.style.transform = `scaleX(${lineScale.toFixed(4)})`
      }

      if (subtextContainerRef.current && !prefersReducedMotion) {
        const subDrift = -smoothstep(0.05, 0.65, p) * 6
        subtextContainerRef.current.style.transform = `translate3d(0, ${subDrift.toFixed(2)}px, 0)`
      }

      const segCount = Math.max(1, subtextSegments.length)
      for (let s = 0; s < subtextSegments.length; s++) {
        const segEl = subtextSegmentRefs.current[s]
        if (!segEl) continue
        if (prefersReducedMotion) {
          segEl.style.opacity = '1'
          segEl.style.transform = 'none'
          continue
        }
        // Subtle wave spotlight across subtext phrases during early scroll
        const waveCenter = (s / segCount) * 0.42
        const dist = Math.abs(p - waveCenter)
        const glow = clamp(1 - dist * 2.4, 0, 1)
        const microY = (1 - glow) * (p > 0.02 ? 2.5 : 0)
        const opacity = 0.84 + glow * 0.16
        segEl.style.opacity = opacity.toFixed(3)
        segEl.style.transform = `translate3d(0, ${microY.toFixed(2)}px, 0)`
      }

      // 3. Smaller editorial narrative card: rises smoothly on scroll + word-by-word illumination
      if (narrativeCardRef.current) {
        if (prefersReducedMotion) {
          narrativeCardRef.current.style.opacity = '1'
          narrativeCardRef.current.style.transform = 'none'
        } else {
          const entry = smoothstep(0.04, 0.22, p)
          const cardExit = smoothstep(0.92, 1.0, p)
          const opacity = entry * (1 - cardExit * 0.32)
          const translateY = (1 - entry) * 34 - cardExit * 14
          narrativeCardRef.current.style.opacity = opacity.toFixed(3)
          narrativeCardRef.current.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`
          narrativeCardRef.current.style.pointerEvents =
            entry > 0.25 ? 'auto' : 'none'
        }
      }

      const totalWords = descriptionWordEntries.totalWords
      if (totalWords > 0) {
        const readStart = 0.14
        const readEnd = 0.78
        const readSpan = readEnd - readStart
        for (let w = 0; w < totalWords; w++) {
          const wordEl = descriptionWordRefs.current[w]
          if (!wordEl) continue
          if (prefersReducedMotion) {
            wordEl.style.opacity = '1'
            wordEl.style.transform = 'none'
            continue
          }
          const wordPoint = readStart + (w / Math.max(1, totalWords - 1)) * readSpan
          const lit = smoothstep(wordPoint - 0.075, wordPoint + 0.035, p)
          const wordOpacity = 0.28 + lit * 0.72
          const wordY = (1 - lit) * 5
          wordEl.style.opacity = wordOpacity.toFixed(3)
          wordEl.style.transform = `translate3d(0, ${wordY.toFixed(2)}px, 0)`
        }
      }

      // 4. Bottom scroll cue (fades out smoothly once scrolling starts)
      if (scrollCueRef.current) {
        const cueOpacity = 1 - smoothstep(0.01, 0.11, p)
        scrollCueRef.current.style.opacity = cueOpacity.toFixed(3)
        scrollCueRef.current.style.transform = `translate3d(0, ${((1 - cueOpacity) * 10).toFixed(1)}px, 0)`
        scrollCueRef.current.style.pointerEvents =
          cueOpacity > 0.1 ? 'auto' : 'none'
      }

      // 5. Finale "Explore Itinerary" CTA button (glides in smoothly near the end)
      if (enterCtaRef.current) {
        const ctaReveal = prefersReducedMotion ? 1 : smoothstep(0.74, 0.88, p)
        enterCtaRef.current.style.opacity = ctaReveal.toFixed(3)
        enterCtaRef.current.style.transform = `translate3d(0, ${((1 - ctaReveal) * 14).toFixed(2)}px, 0)`
        enterCtaRef.current.style.pointerEvents =
          ctaReveal > 0.3 ? 'auto' : 'none'
      }

      // 6. Vertical scroll rail progress fill
      if (progressBarFillRef.current) {
        progressBarFillRef.current.style.transform = `scaleY(${clamp(p, 0.02, 1).toFixed(4)})`
      }
    }

    const tick = () => {
      if (prefersReducedMotion) {
        smoothProgress = targetProgress
        applyFrame(smoothProgress)
        rafId = 0
        return
      }

      const diff = targetProgress - smoothProgress
      if (Math.abs(diff) < 0.00035) {
        smoothProgress = targetProgress
        applyFrame(smoothProgress)
        rafId = 0
        return
      }

      smoothProgress += diff * 0.14
      applyFrame(smoothProgress)
      rafId = window.requestAnimationFrame(tick)
    }

    const scheduleTick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const onScroll = () => {
      targetProgress = computeTargetProgress()
      const currentY = window.scrollY
      const deltaY = currentY - lastScrollY
      lastScrollY = currentY
      const section = sectionRef.current
      if (section && currentY < section.offsetHeight + 120) {
        scrollBridge.notifyScroll(
          currentY,
          Math.max(1, section.offsetHeight),
          window.innerHeight,
        )
        if (Math.abs(deltaY) > 40) {
          scrollBridge.nudgeSwirl(deltaY > 0 ? 0.16 : -0.16)
        }
      }
      scheduleTick()
    }

    const onResize = () => {
      targetProgress = computeTargetProgress()
      scheduleTick()
    }

    // Initial render frame
    targetProgress = computeTargetProgress()
    smoothProgress = targetProgress
    applyFrame(smoothProgress)

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      if (rafId) {
        window.cancelAnimationFrame(rafId)
      }
    }
  }, [
    photos.length,
    subtextSegments,
    descriptionWordEntries,
    scrollBridge,
  ])

  if (photos.length === 0) {
    return null
  }

  return (
    <section
      ref={sectionRef}
      id="intro-showcase"
      aria-label="Hokkaido Summer Intro Showcase"
      className="relative z-20 w-full bg-[#0b1b2e]"
      style={{ height: `${totalTrackVh}vh` }}
    >
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#0b1b2e]">
        {/* Full-bleed full-width & full-height photo stack */}
        <div className="absolute inset-0 h-full w-full">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              ref={(el) => {
                photoWrapperRefs.current[index] = el
              }}
              className="absolute inset-0 h-full w-full overflow-hidden will-change-[clip-path,opacity]"
              style={{
                zIndex: index + 1,
                clipPath: index === 0 ? 'none' : 'inset(100% 0 0 0)',
              }}
            >
              <img
                ref={(el) => {
                  photoImgRefs.current[index] = el
                }}
                src={photo.src}
                alt={`Hokkaido summer scenic illustration ${index + 1}`}
                loading={index === 0 ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={index === 0 ? 'high' : 'auto'}
                className="h-full w-full object-cover object-center select-none will-change-transform"
              />
              {index > 0 && (
                <div
                  ref={(el) => {
                    wipeSeamRefs.current[index] = el
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-white/70 to-transparent opacity-0"
                  style={{
                    boxShadow: '0 0 18px 2px rgba(255, 253, 249, 0.45)',
                  }}
                />
              )}
            </div>
          ))}
        </div>

        {/* Top & bottom atmospheric scrims for effortless typography contrast without muting center artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[44vh]"
          style={{
            background:
              'linear-gradient(180deg, rgba(9, 23, 40, 0.78) 0%, rgba(9, 23, 40, 0.46) 46%, rgba(9, 23, 40, 0) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[48vh]"
          style={{
            background:
              'linear-gradient(0deg, rgba(9, 23, 40, 0.84) 0%, rgba(9, 23, 40, 0.48) 48%, rgba(9, 23, 40, 0) 100%)',
          }}
        />

        {/* Top-right Skip to Itinerary button */}
        <div className="absolute top-3.5 right-3.5 z-40 sm:top-5 sm:right-6">
          <button
            id="intro-skip-btn"
            type="button"
            onClick={onEnterItinerary}
            className="group inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0b1b2e]/50 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#FFFDF9]/95 shadow-lg backdrop-blur-md transition-all hover:border-white/50 hover:bg-[#0b1b2e]/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:px-4 sm:py-2 sm:text-xs"
          >
            <span>Itinerary</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
          </button>
        </div>

        {/* Top-positioned Title & Sub-text Overlay */}
        <div
          ref={titleGroupRef}
          className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col items-center px-5 pt-14 text-center will-change-transform sm:px-10 sm:pt-12 lg:pt-14"
        >
          <h1
            ref={titleHeadingRef}
            id="intro-main-title"
            className="intro-title-shadow font-display max-w-5xl text-[clamp(1.45rem,4.4vw,3.75rem)] leading-[1.08] font-extrabold tracking-[0.08em] text-[#FFFDF9] uppercase"
          >
            {titleWords.map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className="intro-word-enter mr-[0.26em] inline-block last:mr-0"
                style={{
                  animationDelay: `${idx * 90}ms`,
                }}
              >
                {word}
              </span>
            ))}
          </h1>

          {/* Scroll-expanding luminous hairline rule */}
          <div
            ref={dividerRef}
            aria-hidden="true"
            className="mt-3.5 h-[1.5px] w-40 origin-center rounded-full bg-gradient-to-r from-transparent via-[#FFFDF9]/85 to-transparent sm:mt-4 sm:w-56"
            style={{ transform: 'scaleX(0.36)' }}
          />

          {/* Sub-text read from public/intro-subtext.txt */}
          <p
            ref={subtextContainerRef}
            id="intro-subtext"
            className="intro-subtext-shadow font-editorial mt-3 max-w-3xl text-[clamp(0.95rem,1.95vw,1.45rem)] leading-[1.42] font-semibold text-[#FFFDF9]/95 will-change-transform sm:mt-4"
          >
            {subtextSegments.map((segment, idx) => (
              <span
                key={`${segment}-${idx}`}
                ref={(el) => {
                  subtextSegmentRefs.current[idx] = el
                }}
                className="intro-word-enter mr-[0.32em] inline-block whitespace-normal will-change-[opacity,transform] last:mr-0"
                style={{
                  animationDelay: `${260 + idx * 85}ms`,
                }}
              >
                {segment}
              </span>
            ))}
          </p>
        </div>

        {/* Right-edge minimal Photo Progress Rail */}
        {photos.length > 1 && (
          <nav
            aria-label="Intro photo navigation"
            className="absolute top-1/2 right-3 z-40 hidden -translate-y-1/2 flex-col items-center gap-2.5 sm:flex sm:right-6"
          >
            <span className="font-mono-code text-[10px] font-semibold tracking-widest text-white/80 drop-shadow">
              {formatIndex(activePhotoIdx)}
            </span>

            <div className="relative h-24 w-[2px] overflow-hidden rounded-full bg-white/25">
              <div
                ref={progressBarFillRef}
                className="absolute inset-x-0 top-0 h-full origin-top rounded-full bg-[#FFFDF9]"
                style={{ transform: 'scaleY(0.02)' }}
              />
            </div>

            <div className="flex flex-col items-center gap-2">
              {photos.map((photo, idx) => {
                const isActive = idx === activePhotoIdx
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => scrollToPhoto(idx)}
                    aria-label={`Jump to intro photo ${idx + 1} of ${photos.length}`}
                    aria-current={isActive ? 'true' : undefined}
                    className={`rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isActive
                        ? 'h-5 w-2 bg-[#FFFDF9] shadow-[0_0_10px_rgba(255,253,249,0.7)]'
                        : 'h-2 w-2 bg-white/45 hover:bg-white/80'
                    }`}
                  />
                )
              })}
            </div>

            <span className="font-mono-code text-[10px] font-medium tracking-widest text-white/55">
              {formatIndex(photos.length - 1)}
            </span>
          </nav>
        )}

        {/* Smaller Editorial Narrative Paragraph — scroll-revealed with word-by-word illumination */}
        {descriptionWordEntries.totalWords > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-7 z-30 flex flex-col items-center px-4 sm:bottom-10 sm:px-8">
            <div
              ref={narrativeCardRef}
              id="intro-description-card"
              className="w-full max-w-2xl rounded-2xl border border-white/20 bg-[#0b1b2e]/52 px-4 py-3.5 text-center shadow-[0_18px_48px_-12px_rgba(5,14,26,0.65)] backdrop-blur-md will-change-[opacity,transform] sm:px-7 sm:py-5"
              style={{
                opacity: 0,
                transform: 'translate3d(0, 34px, 0)',
              }}
            >
              <div className="space-y-2.5">
                {descriptionWordEntries.structured.map((words, pIdx) => (
                  <p
                    key={pIdx}
                    className="text-[12.5px] leading-[1.62] font-normal tracking-[0.005em] text-[#FFFDF9] sm:text-[14.5px] sm:leading-[1.72]"
                  >
                    {words.map(({ word, globalIndex }) => (
                      <span
                        key={globalIndex}
                        ref={(el) => {
                          descriptionWordRefs.current[globalIndex] = el
                        }}
                        className="mr-[0.3em] inline-block will-change-[opacity,transform] last:mr-0"
                        style={{ opacity: 0.28 }}
                      >
                        {word}
                      </span>
                    ))}
                  </p>
                ))}
              </div>
            </div>

            {/* Finale CTA button that glides in smoothly once the intro story completes */}
            <div
              ref={enterCtaRef}
              className="mt-3.5 will-change-[opacity,transform] sm:mt-4"
              style={{
                opacity: 0,
                transform: 'translate3d(0, 14px, 0)',
                pointerEvents: 'none',
              }}
            >
              <button
                id="intro-enter-itinerary-btn"
                type="button"
                onClick={onEnterItinerary}
                className="group inline-flex items-center gap-2 rounded-full border border-white/35 bg-[#FFFDF9]/94 px-5 py-2.5 text-xs font-bold tracking-wide text-[#12354E] shadow-[0_12px_32px_-8px_rgba(6,16,30,0.65)] transition-all hover:-translate-y-0.5 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-6 sm:py-2.5 sm:text-sm"
              >
                <span>Explore Day-by-Day Itinerary</span>
                <ArrowDown className="h-4 w-4 transition-transform duration-200 group-hover:translate-y-0.5" />
              </button>
            </div>
          </div>
        )}

        {/* Initial Scroll Cue (bottom center, fades smoothly away on first scroll) */}
        <div
          ref={scrollCueRef}
          className="absolute inset-x-0 bottom-5 z-30 flex flex-col items-center gap-2 will-change-[opacity,transform] sm:bottom-7"
        >
          <span className="font-mono-code text-[10px] font-semibold tracking-[0.22em] text-[#FFFDF9]/90 uppercase drop-shadow sm:text-[11px]">
            Scroll to explore
          </span>
          <div
            aria-hidden="true"
            className="relative h-8 w-[1.5px] overflow-hidden rounded-full bg-white/30"
          >
            <span className="intro-scroll-pulse absolute inset-x-0 top-0 h-4 rounded-full bg-[#FFFDF9]" />
          </div>
        </div>
      </div>
    </section>
  )
}
