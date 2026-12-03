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

  const titleLineEntries = useMemo(() => {
    const rawLines = title
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const lines = rawLines.length > 0 ? rawLines : [title]
    const splitLines = lines.map((line) => line.split(/\s+/).filter(Boolean))
    const offsets = splitLines.reduce<number[]>((acc, _words, idx) => {
      const prev = idx === 0 ? 0 : acc[idx - 1] + splitLines[idx - 1].length
      acc.push(prev)
      return acc
    }, [])
    return splitLines.map((words, lIdx) => ({
      key: `${lines[lIdx]}-${lIdx}`,
      words: words.map((word, wIdx) => ({
        word,
        wordIndex: offsets[lIdx] + wIdx,
      })),
    }))
  }, [title])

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
          : clamp((index + 0.35) / photos.length, 0, 0.96)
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
    let isSectionInView = true
    let lastScrollY = window.scrollY
    const startTime = performance.now()

    const computeTargetProgress = () => {
      const section = sectionRef.current
      if (!section) return 0
      const rect = section.getBoundingClientRect()
      const scrollable = Math.max(1, section.offsetHeight - window.innerHeight)
      return clamp(-rect.top / scrollable, 0, 1)
    }

    const applyFrame = (p: number, elapsedSec: number) => {
      const count = Math.max(1, photos.length)
      const slot = 1 / count
      const fadeHalf = Math.min(0.13, slot * 0.28)

      // 1. Dynamic full-bleed photos with silky crossfade (fade out / fade in) & multi-axis kinetic motion
      let dominantIdx = 0
      let highestOpacity = -1

      for (let i = 0; i < photos.length; i++) {
        const wrapper = photoWrapperRefs.current[i]
        const img = photoImgRefs.current[i]
        if (!wrapper || !img) continue

        const enterCenter = i * slot
        const exitCenter = (i + 1) * slot

        const enterStart = Math.max(0, enterCenter - fadeHalf)
        const enterEnd = Math.min(1, enterCenter + fadeHalf)
        const exitStart = Math.max(0, exitCenter - fadeHalf)
        const exitEnd = Math.min(1, exitCenter + fadeHalf)

        const fadeIn = i === 0 ? 1 : smoothstep(enterStart, enterEnd, p)
        // Slight overlap bias so outgoing photo stays luminous while incoming fades in (zero black dip)
        const fadeOut =
          i === count - 1
            ? 1
            : 1 - smoothstep(exitStart + fadeHalf * 0.42, exitEnd, p)

        const opacity = clamp(fadeIn * fadeOut, 0, 1)

        if (opacity > highestOpacity) {
          highestOpacity = opacity
          dominantIdx = i
        }

        wrapper.style.opacity = opacity.toFixed(4)
        wrapper.style.visibility = opacity <= 0.002 ? 'hidden' : 'visible'

        if (prefersReducedMotion) {
          img.style.objectPosition = '50% 44%'
          img.style.transform = 'scale(1.04)'
          img.style.filter = 'none'
          continue
        }

        const stageStart = i === 0 ? 0 : enterStart
        const stageEnd = i === count - 1 ? 1 : exitEnd
        const localP = clamp(
          (p - stageStart) / Math.max(0.01, stageEnd - stageStart),
          0,
          1,
        )

        // Real-time ambient Ken Burns drift layered smoothly over scroll-driven kinetic sweep
        const phase = i * 2.15
        const ambientScale = Math.sin(elapsedSec * 0.42 + phase) * 0.024
        const ambientX = Math.sin(elapsedSec * 0.34 + phase) * 1.45
        const ambientY = Math.cos(elapsedSec * 0.29 + phase * 0.7) * 1.25
        const ambientRot = Math.sin(elapsedSec * 0.24 + phase) * 0.35

        // Alternate dramatic diagonal sweep & zoom choreography per photo
        const isEven = i % 2 === 0
        const scrollScale = isEven
          ? 1.14 + localP * 0.19
          : 1.3 - smoothstep(0, 0.38, localP) * 0.15 + smoothstep(0.38, 1, localP) * 0.13
        const scrollX = isEven
          ? 2.5 - localP * 5.2
          : -2.6 + localP * 5.2
        const scrollY = isEven
          ? 2.2 - localP * 4.8
          : 1.8 - localP * 4.4
        const scrollRot = isEven
          ? -0.6 + localP * 1.45
          : 0.85 - localP * 1.45

        // Keep scale >= 1.13 and translations strictly bounded so image edges never show
        const finalScale = Math.max(1.13, scrollScale + ambientScale)
        const finalX = clamp(scrollX + ambientX, -4.4, 4.4)
        const finalY = clamp(scrollY + ambientY, -4.2, 4.2)
        const finalRot = clamp(scrollRot + ambientRot, -1.35, 1.35)

        // On wide screens, also glide vertically down the tall 9:16 artwork
        const posY = 14 + localP * 64

        // Soft focus-bloom during crossfade dissolve
        const blurPx = (1 - fadeIn) * 3.5 + (1 - fadeOut) * 3.5
        const brightness = 1 + (1 - fadeIn) * 0.08 + (1 - fadeOut) * 0.06

        img.style.objectPosition = `50% ${posY.toFixed(2)}%`
        img.style.transform = `translate3d(${finalX.toFixed(2)}%, ${finalY.toFixed(2)}%, 0) scale(${finalScale.toFixed(4)}) rotate(${finalRot.toFixed(3)}deg)`
        img.style.filter =
          blurPx > 0.08
            ? `blur(${blurPx.toFixed(2)}px) brightness(${brightness.toFixed(3)})`
            : 'none'
      }

      if (dominantIdx !== activePhotoIdxRef.current) {
        activePhotoIdxRef.current = dominantIdx
        setActivePhotoIdx(dominantIdx)
      }

      // 2. Top-positioned 2-line Title & expanded Sub-text dynamic scroll choreography
      const exitFade = smoothstep(0.9, 1.0, p)

      if (titleGroupRef.current) {
        if (prefersReducedMotion) {
          titleGroupRef.current.style.transform = 'none'
          titleGroupRef.current.style.opacity = '1'
        } else {
          const compactPhase = smoothstep(0.14, 0.72, p)
          const driftY = -compactPhase * 12 - exitFade * 18
          const scale = 1 - compactPhase * 0.07
          titleGroupRef.current.style.transform = `translate3d(0, ${driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
          titleGroupRef.current.style.opacity = (1 - exitFade * 0.35).toFixed(3)
        }
      }

      if (titleHeadingRef.current && !prefersReducedMotion) {
        const isNarrow = window.innerWidth < 640
        const tracking = isNarrow ? 0.045 + p * 0.032 : 0.08 + p * 0.06
        titleHeadingRef.current.style.letterSpacing = `${tracking.toFixed(4)}em`
      }

      if (dividerRef.current) {
        if (prefersReducedMotion) {
          dividerRef.current.style.opacity = '1'
          dividerRef.current.style.transform = 'scaleX(1)'
        } else {
          const lineReveal = smoothstep(0.01, 0.16, p)
          const lineScale = 0.15 + lineReveal * 0.85
          dividerRef.current.style.opacity = lineReveal.toFixed(3)
          dividerRef.current.style.transform = `scaleX(${lineScale.toFixed(4)})`
        }
      }

      if (subtextContainerRef.current && !prefersReducedMotion) {
        const subDrift = -smoothstep(0.12, 0.72, p) * 6
        subtextContainerRef.current.style.transform = `translate3d(0, ${subDrift.toFixed(2)}px, 0)`
      }

      // Staggered scroll-driven fade-in for the sub-text phrases as user scrolls
      const segCount = Math.max(1, subtextSegments.length)
      for (let s = 0; s < subtextSegments.length; s++) {
        const segEl = subtextSegmentRefs.current[s]
        if (!segEl) continue
        if (prefersReducedMotion) {
          segEl.style.opacity = '1'
          segEl.style.transform = 'none'
          segEl.style.filter = 'none'
          continue
        }
        const segStart = 0.015 + (s / segCount) * 0.12
        const segEnd = segStart + 0.115
        const reveal = smoothstep(segStart, segEnd, p)
        const riseY = (1 - reveal) * 20
        const blurPx = (1 - reveal) * 4
        segEl.style.opacity = reveal.toFixed(3)
        segEl.style.transform = `translate3d(0, ${riseY.toFixed(2)}px, 0)`
        segEl.style.filter = blurPx > 0.08 ? `blur(${blurPx.toFixed(2)}px)` : 'none'
      }

      // 3. Smaller editorial narrative card: rises smoothly after sub-text fades in + word-by-word illumination
      if (narrativeCardRef.current) {
        if (prefersReducedMotion) {
          narrativeCardRef.current.style.opacity = '1'
          narrativeCardRef.current.style.transform = 'none'
        } else {
          const entry = smoothstep(0.16, 0.32, p)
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
        const readStart = 0.24
        const readEnd = 0.8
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

    const tick = (now: number) => {
      if (prefersReducedMotion) {
        smoothProgress = targetProgress
        applyFrame(smoothProgress, 0)
        rafId = 0
        return
      }

      smoothProgress += (targetProgress - smoothProgress) * 0.14
      if (Math.abs(targetProgress - smoothProgress) < 0.0002) {
        smoothProgress = targetProgress
      }

      applyFrame(smoothProgress, (now - startTime) * 0.001)

      // Keep smooth ambient motion alive while intro is in viewport; pause when scrolled into itinerary
      if (isSectionInView) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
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

    let visibilityObserver: IntersectionObserver | null = null
    if (sectionRef.current && typeof IntersectionObserver !== 'undefined') {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((entry) => entry.isIntersecting)
          isSectionInView = visible
          if (visible) {
            targetProgress = computeTargetProgress()
            scheduleTick()
          }
        },
        { threshold: 0 },
      )
      visibilityObserver.observe(sectionRef.current)
    }

    // Initial render frame & start live ambient loop
    targetProgress = computeTargetProgress()
    smoothProgress = targetProgress
    applyFrame(smoothProgress, 0)
    if (!prefersReducedMotion) {
      scheduleTick()
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })

    return () => {
      visibilityObserver?.disconnect()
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
      className="relative z-20 w-full overflow-clip bg-transparent"
      style={{ height: `${totalTrackVh}lvh` }}
    >
      {/* Sticky frame sized to visible viewport (100dvh) for crisp UI alignment */}
      <div className="sticky top-0 h-[100dvh] w-full">
        {/*
          Full-bleed photo backdrop sized to Large Viewport Height (100lvh + 24px bleed)
          so mobile browser toolbar hiding/showing on scroll up or down NEVER exposes a black bar.
        */}
        <div className="pointer-events-none absolute -top-3 inset-x-0 h-[calc(100lvh+24px)] min-h-[calc(100dvh+24px)] overflow-hidden">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              ref={(el) => {
                photoWrapperRefs.current[index] = el
              }}
              className="absolute inset-0 h-full w-full overflow-hidden will-change-[opacity]"
              style={{
                zIndex: index + 1,
                opacity: index === 0 ? 1 : 0,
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
            </div>
          ))}

          {/* Top & bottom atmospheric scrims for effortless typography contrast without muting center artwork */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[52vh]"
            style={{
              background:
                'linear-gradient(180deg, rgba(9, 23, 40, 0.78) 0%, rgba(9, 23, 40, 0.52) 48%, rgba(9, 23, 40, 0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[48vh]"
            style={{
              background:
                'linear-gradient(0deg, rgba(9, 23, 40, 0.84) 0%, rgba(9, 23, 40, 0.46) 48%, rgba(9, 23, 40, 0) 100%)',
            }}
          />
        </div>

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

        {/* Top-positioned 2-Line Title & Prominent Sub-text Overlay */}
        <div
          ref={titleGroupRef}
          className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col items-center px-4 pt-13 text-center will-change-transform sm:px-10 sm:pt-12 lg:pt-14"
        >
          <h1
            ref={titleHeadingRef}
            id="intro-main-title"
            className="intro-title-shadow font-display max-w-5xl text-[clamp(1.5rem,6.3vw,3.75rem)] leading-[1.08] font-extrabold tracking-[0.045em] text-[#FFFDF9] uppercase sm:tracking-[0.08em]"
          >
            {titleLineEntries.map((line) => (
              <span key={line.key} className="block">
                {line.words.map(({ word, wordIndex }) => (
                  <span
                    key={`${word}-${wordIndex}`}
                    className="intro-word-enter mr-[0.26em] inline-block last:mr-0"
                    style={{
                      animationDelay: `${wordIndex * 90}ms`,
                    }}
                  >
                    {word}
                  </span>
                ))}
              </span>
            ))}
          </h1>

          {/* Scroll-expanding luminous hairline rule */}
          <div
            ref={dividerRef}
            aria-hidden="true"
            className="mt-3.5 h-[1.5px] w-44 origin-center rounded-full bg-gradient-to-r from-transparent via-[#FFFDF9]/90 to-transparent will-change-[opacity,transform] sm:mt-4 sm:w-64"
            style={{ opacity: 0, transform: 'scaleX(0.15)' }}
          />

          {/* Generous Sub-text fading in smoothly on scroll (read from public/intro-subtext.txt) */}
          <p
            ref={subtextContainerRef}
            id="intro-subtext"
            className="intro-subtext-shadow font-editorial mt-4 max-w-4xl px-1 text-[clamp(1.38rem,5.5vw,2.25rem)] leading-[1.34] font-semibold text-[#FFFDF9] will-change-transform sm:mt-5 sm:leading-[1.36]"
          >
            {subtextSegments.map((segment, idx) => (
              <span
                key={`${segment}-${idx}`}
                ref={(el) => {
                  subtextSegmentRefs.current[idx] = el
                }}
                className="mr-[0.3em] inline-block whitespace-normal will-change-[opacity,transform,filter] last:mr-0"
                style={{
                  opacity: 0,
                  transform: 'translate3d(0, 20px, 0)',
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
