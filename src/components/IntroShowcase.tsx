import { ArrowDown, ChevronDown } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { INTRO_PHOTOS, useIntroContent } from '../data/introContent'
import type { InkScrollBridge } from '../theme/inkScrollBridge'
import { formatNoOrphans } from '../utils/typography'

interface IntroShowcaseProps {
  scrollBridge: InkScrollBridge
  onEnterItinerary: () => void
  onIntroCoverChange?: (isCovering: boolean) => void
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
  onIntroCoverChange,
}: IntroShowcaseProps) {
  const { title, subtext, descriptionParagraphs } = useIntroContent()
  const photos = INTRO_PHOTOS

  const sectionRef = useRef<HTMLElement>(null)
  const photoStageRef = useRef<HTMLDivElement>(null)
  const uiStageRef = useRef<HTMLDivElement>(null)
  const photoWrapperRefs = useRef<(HTMLDivElement | null)[]>([])
  const photoImgRefs = useRef<(HTMLImageElement | null)[]>([])
  const titleGroupRef = useRef<HTMLDivElement>(null)
  const dividerRef = useRef<HTMLDivElement>(null)
  const subtextSegmentRefs = useRef<(HTMLSpanElement | null)[]>([])
  const narrativeCardRef = useRef<HTMLDivElement>(null)
  const descriptionWordRefs = useRef<(HTMLSpanElement | null)[]>([])
  const scrollCueRef = useRef<HTMLDivElement>(null)
  const enterCtaRef = useRef<HTMLDivElement>(null)
  const skipBtnRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLElement>(null)
  const progressBarFillRef = useRef<HTMLDivElement>(null)

  const [activePhotoIdx, setActivePhotoIdx] = useState(0)
  const activePhotoIdxRef = useRef(0)
  const coveringRef = useRef(true)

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

  // Track height scales smoothly with the number of uploaded photos in Image/
  const totalTrackVh = Math.max(240, photos.length * 140)

  // Eagerly decode all intro images on mount so crossfades never stutter on first appearance
  useEffect(() => {
    for (const img of photoImgRefs.current) {
      if (img && typeof img.decode === 'function') {
        img.decode().catch(() => {
          // ignore decode interruptions
        })
      }
    }
  }, [photos.length])

  const scrollToPhoto = useCallback(
    (index: number) => {
      const section = sectionRef.current
      if (!section || photos.length === 0) return
      const sectionTop = section.offsetTop
      const travel = Math.max(1, section.offsetHeight - window.innerHeight)
      const targetP =
        index === 0 ? 0 : clamp((index + 0.35) / photos.length, 0, 0.85)
      window.scrollTo({
        top: sectionTop + targetP * travel,
        behavior: 'smooth',
      })
    },
    [photos.length],
  )

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // Cache viewport height against mobile browser URL-bar hide/show jitter;
    // only refresh when viewport width changes (orientation change / desktop resize).
    let stableViewportW = window.innerWidth
    let stableViewportH = window.innerHeight

    let targetProgress = 0
    let smoothProgress = 0
    let targetOverlap = 0
    let smoothOverlap = 0
    let rafId = 0
    let lastFrameTime = performance.now()
    let lastScrollY = window.scrollY
    const startTime = performance.now()

    const measureTargets = () => {
      const section = sectionRef.current
      if (!section) {
        targetProgress = 1
        targetOverlap = 1
        return
      }
      const scrollY = Math.max(0, window.scrollY - section.offsetTop)
      const travel = Math.max(1, section.offsetHeight - stableViewportH)
      targetProgress = clamp(scrollY / travel, 0, 1)
      targetOverlap = clamp(
        (scrollY - travel) / Math.max(1, stableViewportH),
        0,
        1,
      )
    }

    const applyFrame = (p: number, overlap: number, elapsedSec: number) => {
      const count = Math.max(1, photos.length)
      const slot = 1 / count
      const fadeHalf = Math.min(0.11, slot * 0.24)

      // Notify parent whether the opaque intro photos fully cover the background WebGL shader
      const isCovering = overlap < 0.04
      if (isCovering !== coveringRef.current) {
        coveringRef.current = isCovering
        onIntroCoverChange?.(isCovering)
      }

      // Smoothly dissolve the fixed photo stage right into the Sanzo Wada ink canvas as #itinerary rises
      const stageOpacity = 1 - smoothstep(0.0, 0.72, overlap)
      const isStageActive = stageOpacity > 0.004

      if (photoStageRef.current) {
        photoStageRef.current.style.opacity = stageOpacity.toFixed(4)
        photoStageRef.current.style.visibility = isStageActive
          ? 'visible'
          : 'hidden'
      }

      // Fade UI controls cleanly before #itinerary enters
      const uiHidden = overlap > 0.35
      if (uiStageRef.current) {
        uiStageRef.current.style.visibility = uiHidden ? 'hidden' : 'visible'
      }

      if (!isStageActive) {
        return
      }

      // 1. Pure GPU-composited full-bleed photos: continuous single-direction glide + luminous crossfade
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
        const fadeOut =
          i === count - 1
            ? 1
            : 1 - smoothstep(exitStart + fadeHalf * 0.35, exitEnd, p)

        const opacity = clamp(fadeIn * fadeOut, 0, 1)

        if (opacity > highestOpacity) {
          highestOpacity = opacity
          dominantIdx = i
        }

        wrapper.style.opacity = opacity.toFixed(4)

        if (prefersReducedMotion) {
          img.style.transform = 'scale(1.03)'
          continue
        }

        const stageStart = i === 0 ? 0 : enterStart
        const stageEnd = i === count - 1 ? 1 : exitEnd
        const localP = clamp(
          (p - stageStart) / Math.max(0.01, stageEnd - stageStart),
          0,
          1,
        )

        // Subtle tranquil ambient breath (never jerky)
        const phase = i * 1.9
        const ambientScale = Math.sin(elapsedSec * 0.28 + phase) * 0.012
        const ambientX = Math.sin(elapsedSec * 0.22 + phase) * 0.55
        const ambientY = Math.cos(elapsedSec * 0.2 + phase) * 0.45

        // Continuous monotonic camera arc per photo (no abrupt direction reversals)
        const isEven = i % 2 === 0
        const scrollScale = isEven
          ? 1.07 + localP * 0.13
          : 1.18 - localP * 0.11
        const scrollX = isEven
          ? 1.5 - localP * 3.0
          : -1.5 + localP * 3.0
        const scrollY = isEven
          ? 1.0 - localP * 2.2
          : -1.0 + localP * 2.0

        const finalScale = Math.max(1.06, scrollScale + ambientScale)
        const finalX = clamp(scrollX + ambientX, -2.8, 2.8)
        const finalY = clamp(scrollY + ambientY, -2.5, 2.5)

        img.style.transform = `translate3d(${finalX.toFixed(2)}%, ${finalY.toFixed(2)}%, 0) scale(${finalScale.toFixed(4)})`
      }

      if (dominantIdx !== activePhotoIdxRef.current) {
        activePhotoIdxRef.current = dominantIdx
        setActivePhotoIdx(dominantIdx)
      }

      // 2. Clean complete fade-out of intro typography BEFORE the main itinerary arrives
      const textExitFade = prefersReducedMotion ? 0 : smoothstep(0.78, 0.92, p)
      const textMasterOpacity = 1 - textExitFade

      if (titleGroupRef.current) {
        if (prefersReducedMotion) {
          titleGroupRef.current.style.transform = 'none'
          titleGroupRef.current.style.opacity = (1 - smoothstep(0.0, 0.25, overlap)).toFixed(3)
        } else {
          const liftY = -textExitFade * 16
          titleGroupRef.current.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0)`
          titleGroupRef.current.style.opacity = textMasterOpacity.toFixed(4)
        }
      }

      if (dividerRef.current) {
        if (prefersReducedMotion) {
          dividerRef.current.style.opacity = '1'
          dividerRef.current.style.transform = 'scaleX(1)'
        } else {
          const lineReveal = smoothstep(0.015, 0.15, p)
          const lineScale = 0.18 + lineReveal * 0.82
          dividerRef.current.style.opacity = lineReveal.toFixed(4)
          dividerRef.current.style.transform = `scaleX(${lineScale.toFixed(4)})`
        }
      }

      // Staggered pure-GPU scroll fade-in for the sub-text phrases (zero blur stutter)
      const segCount = Math.max(1, subtextSegments.length)
      for (let s = 0; s < subtextSegments.length; s++) {
        const segEl = subtextSegmentRefs.current[s]
        if (!segEl) continue
        if (prefersReducedMotion) {
          segEl.style.opacity = '1'
          segEl.style.transform = 'none'
          continue
        }
        const segStart = 0.02 + (s / segCount) * 0.11
        const segEnd = segStart + 0.11
        const reveal = smoothstep(segStart, segEnd, p)
        const riseY = (1 - reveal) * 14
        segEl.style.opacity = reveal.toFixed(4)
        segEl.style.transform = `translate3d(0, ${riseY.toFixed(2)}px, 0)`
      }

      // 3. Smaller editorial narrative card: rises smoothly, illuminates word-by-word, then fades cleanly to 0
      if (narrativeCardRef.current) {
        if (prefersReducedMotion) {
          const rmOpacity = 1 - smoothstep(0.0, 0.25, overlap)
          narrativeCardRef.current.style.opacity = rmOpacity.toFixed(3)
          narrativeCardRef.current.style.transform = 'none'
        } else {
          const entry = smoothstep(0.16, 0.3, p)
          const cardOpacity = entry * textMasterOpacity
          const translateY = (1 - entry) * 24 - textExitFade * 14
          narrativeCardRef.current.style.opacity = cardOpacity.toFixed(4)
          narrativeCardRef.current.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`
          narrativeCardRef.current.style.pointerEvents =
            cardOpacity > 0.25 ? 'auto' : 'none'
        }
      }

      const totalWords = descriptionWordEntries.totalWords
      if (totalWords > 0) {
        const readStart = 0.22
        const readEnd = 0.72
        const readSpan = readEnd - readStart
        for (let w = 0; w < totalWords; w++) {
          const wordEl = descriptionWordRefs.current[w]
          if (!wordEl) continue
          if (prefersReducedMotion) {
            wordEl.style.opacity = '1'
            continue
          }
          const wordPoint = readStart + (w / Math.max(1, totalWords - 1)) * readSpan
          const lit = smoothstep(wordPoint - 0.07, wordPoint + 0.035, p)
          const wordOpacity = 0.34 + lit * 0.66
          wordEl.style.opacity = wordOpacity.toFixed(3)
        }
      }

      // 4. Bottom scroll cue (fades smoothly away on first scroll)
      if (scrollCueRef.current) {
        const cueOpacity = 1 - smoothstep(0.01, 0.1, p)
        scrollCueRef.current.style.opacity = cueOpacity.toFixed(4)
        scrollCueRef.current.style.transform = `translate3d(0, ${((1 - cueOpacity) * 10).toFixed(1)}px, 0)`
        scrollCueRef.current.style.pointerEvents =
          cueOpacity > 0.1 ? 'auto' : 'none'
      }

      // 5. Finale "Explore Itinerary" button + Skip pill + Progress rail fade cleanly to 0 as #itinerary enters
      const controlsExit = 1 - smoothstep(0.0, 0.22, overlap)

      if (enterCtaRef.current) {
        const ctaIn = prefersReducedMotion ? 1 : smoothstep(0.72, 0.84, p)
        const ctaOpacity = ctaIn * controlsExit
        enterCtaRef.current.style.opacity = ctaOpacity.toFixed(4)
        enterCtaRef.current.style.transform = `translate3d(0, ${((1 - ctaIn) * 12).toFixed(2)}px, 0)`
        enterCtaRef.current.style.pointerEvents =
          ctaOpacity > 0.3 ? 'auto' : 'none'
      }

      if (skipBtnRef.current) {
        skipBtnRef.current.style.opacity = controlsExit.toFixed(4)
        skipBtnRef.current.style.pointerEvents =
          controlsExit > 0.3 ? 'auto' : 'none'
      }

      if (railRef.current) {
        railRef.current.style.opacity = controlsExit.toFixed(4)
        railRef.current.style.pointerEvents =
          controlsExit > 0.3 ? 'auto' : 'none'
      }

      if (progressBarFillRef.current) {
        progressBarFillRef.current.style.transform = `scaleY(${clamp(p, 0.02, 1).toFixed(4)})`
      }
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) * 0.001))
      lastFrameTime = now

      if (prefersReducedMotion) {
        smoothProgress = targetProgress
        smoothOverlap = targetOverlap
        applyFrame(smoothProgress, smoothOverlap, 0)
        rafId = 0
        return
      }

      // Frame-rate-independent exponential smoothing (identical smoothness on 60Hz, 90Hz, 120Hz)
      const alpha = 1 - Math.exp(-dt * 10)
      smoothProgress += (targetProgress - smoothProgress) * alpha
      smoothOverlap += (targetOverlap - smoothOverlap) * alpha

      if (Math.abs(targetProgress - smoothProgress) < 0.0002) {
        smoothProgress = targetProgress
      }
      if (Math.abs(targetOverlap - smoothOverlap) < 0.0002) {
        smoothOverlap = targetOverlap
      }

      applyFrame(smoothProgress, smoothOverlap, (now - startTime) * 0.001)

      const settledHidden = smoothOverlap >= 0.99 && targetOverlap >= 0.99
      if (!settledHidden) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const scheduleTick = () => {
      if (!rafId) {
        lastFrameTime = performance.now()
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const onScroll = () => {
      measureTargets()
      const currentY = window.scrollY
      const deltaY = currentY - lastScrollY
      lastScrollY = currentY
      const section = sectionRef.current
      if (section && currentY < section.offsetHeight + 120) {
        scrollBridge.notifyScroll(
          currentY,
          Math.max(1, section.offsetHeight),
          stableViewportH,
        )
        if (Math.abs(deltaY) > 40) {
          scrollBridge.nudgeSwirl(deltaY > 0 ? 0.14 : -0.14)
        }
      }
      scheduleTick()
    }

    const onResize = () => {
      // Only update cached height when width changes (prevents Chrome URL bar jump on mobile)
      if (Math.abs(window.innerWidth - stableViewportW) > 1) {
        stableViewportW = window.innerWidth
        stableViewportH = window.innerHeight
      }
      measureTargets()
      scheduleTick()
    }

    // Initial render
    measureTargets()
    smoothProgress = targetProgress
    smoothOverlap = targetOverlap
    applyFrame(smoothProgress, smoothOverlap, 0)
    if (!prefersReducedMotion && smoothOverlap < 0.99) {
      scheduleTick()
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      if (rafId) {
        window.cancelAnimationFrame(rafId)
      }
      onIntroCoverChange?.(false)
    }
  }, [
    photos.length,
    subtextSegments,
    descriptionWordEntries,
    scrollBridge,
    onIntroCoverChange,
  ])

  if (photos.length === 0) {
    return null
  }

  return (
    <section
      ref={sectionRef}
      id="intro-showcase"
      aria-label="Hokkaido Summer Intro Showcase"
      className="relative z-10 w-full bg-transparent"
      style={{ height: `${totalTrackVh}lvh` }}
    >
      {/*
        Fixed full-bleed GPU-composited photo stage sized to 100lvh so scrolling up/down
        or mobile browser toolbar hiding/showing NEVER creates black bars or abrupt jumps.
      */}
      <div
        ref={photoStageRef}
        className="pointer-events-none fixed inset-x-0 top-0 z-10 h-[100lvh] min-h-[100dvh] w-full overflow-hidden will-change-[opacity]"
      >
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
              loading="eager"
              decoding="async"
              fetchPriority={index === 0 ? 'high' : 'auto'}
              className="h-full w-full object-cover object-center select-none will-change-transform"
              style={{
                transform: index === 0 ? 'scale(1.07)' : 'scale(1.18)',
              }}
            />
          </div>
        ))}

        {/* Soft atmospheric top & bottom readability scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[52vh]"
          style={{
            background:
              'linear-gradient(180deg, rgba(9, 23, 40, 0.78) 0%, rgba(9, 23, 40, 0.50) 48%, rgba(9, 23, 40, 0) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[46vh]"
          style={{
            background:
              'linear-gradient(0deg, rgba(9, 23, 40, 0.80) 0%, rgba(9, 23, 40, 0.42) 48%, rgba(9, 23, 40, 0) 100%)',
          }}
        />
      </div>

      {/* Fixed typography & controls overlay framed cleanly to visible 100dvh */}
      <div
        ref={uiStageRef}
        className="pointer-events-none fixed inset-0 z-20 h-[100dvh] w-full"
      >
        {/* Top-right Skip to Itinerary button */}
        <div
          ref={skipBtnRef}
          className="pointer-events-auto absolute top-3.5 right-3.5 z-40 will-change-[opacity] sm:top-5 sm:right-6"
        >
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

        {/* Top-positioned 2-Line Title & Scroll-Revealed Sub-text */}
        <div
          ref={titleGroupRef}
          className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col items-center px-4 pt-13 text-center will-change-[opacity,transform] sm:px-10 sm:pt-12 lg:pt-14"
        >
          <h1
            id="intro-main-title"
            className="intro-title-shadow font-display max-w-5xl text-[clamp(24px,6.3vw,60px)] leading-[1.08] font-extrabold tracking-[0.06em] text-balance text-[#FFFDF9] uppercase sm:tracking-[0.1em]"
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
                    {formatNoOrphans(word, { mode: 'title' })}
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
            style={{ opacity: 0, transform: 'scaleX(0.18)' }}
          />

          {/* Generous Sub-text fading in smoothly on scroll (read from public/intro-subtext.txt) */}
          <p
            id="intro-subtext"
            className="intro-subtext-shadow font-editorial mt-4 max-w-4xl px-1 text-[clamp(22px,5.5vw,36px)] leading-[1.34] font-semibold text-balance text-[#FFFDF9] sm:mt-5 sm:leading-[1.36]"
          >
            {subtextSegments.map((segment, idx) => (
              <span
                key={`${segment}-${idx}`}
                ref={(el) => {
                  subtextSegmentRefs.current[idx] = el
                }}
                className="mr-[0.3em] inline-block whitespace-normal will-change-[opacity,transform] last:mr-0"
                style={{
                  opacity: 0,
                  transform: 'translate3d(0, 14px, 0)',
                }}
              >
                {formatNoOrphans(segment, { mode: 'title' })}
              </span>
            ))}
          </p>
        </div>

        {/* Right-edge minimal Photo Progress Rail */}
        {photos.length > 1 && (
          <nav
            ref={railRef}
            aria-label="Intro photo navigation"
            className="pointer-events-auto absolute top-1/2 right-3 z-40 hidden -translate-y-1/2 flex-col items-center gap-2.5 will-change-[opacity] sm:flex sm:right-6"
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

        {/* Smaller Editorial Narrative Card — glides in, illuminates word-by-word, then fades completely to 0 */}
        {descriptionWordEntries.totalWords > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-7 z-30 flex flex-col items-center px-4 sm:bottom-10 sm:px-8">
            <div
              ref={narrativeCardRef}
              id="intro-description-card"
              className="w-full max-w-2xl rounded-2xl border border-white/20 bg-[#0b1b2e]/58 px-4 py-3.5 text-center shadow-[0_18px_48px_-12px_rgba(5,14,26,0.65)] backdrop-blur-md will-change-[opacity,transform] sm:px-7 sm:py-5"
              style={{
                opacity: 0,
                transform: 'translate3d(0, 24px, 0)',
              }}
            >
              <div className="space-y-2.5">
                {descriptionWordEntries.structured.map((words, pIdx) => {
                  const canGroupLastTwo =
                    words.length >= 2 &&
                    words[words.length - 2].word.length +
                      words[words.length - 1].word.length +
                      1 <=
                      22
                  const leadingWords = canGroupLastTwo
                    ? words.slice(0, -2)
                    : words
                  const trailingPair = canGroupLastTwo ? words.slice(-2) : []

                  return (
                    <p
                      key={pIdx}
                      className="text-[0.78125rem] leading-[1.62] font-normal tracking-[0.005em] text-pretty text-[#FFFDF9] sm:text-[0.90625rem] sm:leading-[1.72]"
                    >
                      {leadingWords.map(({ word, globalIndex }) => (
                        <span
                          key={globalIndex}
                          ref={(el) => {
                            descriptionWordRefs.current[globalIndex] = el
                          }}
                          className="mr-[0.3em] inline-block last:mr-0"
                          style={{ opacity: 0.34 }}
                        >
                          {formatNoOrphans(word, { mode: 'body' })}
                        </span>
                      ))}
                      {trailingPair.length === 2 && (
                        <span className="inline-block whitespace-nowrap">
                          {trailingPair.map(({ word, globalIndex }, tIdx) => (
                            <span
                              key={globalIndex}
                              ref={(el) => {
                                descriptionWordRefs.current[globalIndex] = el
                              }}
                              className={
                                tIdx === 0
                                  ? 'mr-[0.3em] inline-block'
                                  : 'inline-block'
                              }
                              style={{ opacity: 0.34 }}
                            >
                              {formatNoOrphans(word, { mode: 'body' })}
                            </span>
                          ))}
                        </span>
                      )}
                    </p>
                  )
                })}
              </div>
            </div>

            {/* Finale CTA button */}
            <div
              ref={enterCtaRef}
              className="mt-3.5 will-change-[opacity,transform] sm:mt-4"
              style={{
                opacity: 0,
                transform: 'translate3d(0, 12px, 0)',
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

        {/* Initial Scroll Cue (bottom center, fades away smoothly on first scroll) */}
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
