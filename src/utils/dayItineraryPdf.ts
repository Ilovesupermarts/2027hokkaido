import { getStopPurpose } from '../data/purposes'
import type {
  AccommodationInfo,
  ItineraryBundle,
  ItineraryDay,
  ItineraryStop,
  TransitLeg,
  TransitMode,
} from '../types/itinerary'
import {
  accommodationToVirtualStop,
  getAccommodationLocationLabel,
  resolveDayAccommodations,
} from './accommodations'
import { formatDayDisplayDate, formatSetOffTime } from './dates'
import { resolveStopVisitDayStatus } from './openingHours'
import {
  findNearbyOptionalVisitsForDay,
  getOptionalVisitLocationLabel,
  optionalVisitToVirtualStop,
  type NearbyOptionalVisitMatch,
} from './optionalVisits'
import {
  buildGoogleMapsPlaceUrl,
  formatDistanceKm,
  getStopLocationLabel,
} from './routing'
import {
  buildPdfFromJpegPages,
  type PdfLinkAnnotation,
  type PdfRasterPage,
} from './simplePdfWriter'

// Standard A4 portrait in PDF points (210mm x 297mm)
const PAGE_W = 595.28
const PAGE_H = 841.89
// High-DPI canvas scale (~180 DPI) for crisp English + Japanese text without bloated file size
const RENDER_SCALE = 2.5
const MARGIN_X = 34
const MARGIN_TOP = 28
const CONTENT_W = PAGE_W - MARGIN_X * 2
const FOOTER_Y = PAGE_H - 28
const CONTENT_BOTTOM = PAGE_H - 44

const FONT_SANS =
  '"Inter", "Noto Sans JP", "Noto Sans CJK JP", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
const FONT_DISPLAY =
  '"Plus Jakarta Sans", "Inter", "Noto Sans JP", "Noto Sans CJK JP", system-ui, -apple-system, sans-serif'

const COLORS = {
  navy: '#1B365D',
  teal: '#1E7A6E',
  tealSoft: '#EDF7F5',
  tealText: '#155E55',
  violet: '#6D28D9',
  violetBorder: '#DDD6FE',
  violetSoft: '#F5F3FF',
  violetText: '#5B21B6',
  ink: '#0F172A',
  body: '#334155',
  muted: '#64748B',
  border: '#DCE2EC',
  subtleBg: '#F8FAFC',
  pillBg: '#F1F5F9',
  skySoft: '#F0F9FF',
  skyText: '#0369A1',
  greenSoft: '#DCFCE7',
  greenText: '#166534',
  redSoft: '#FEE2E2',
  redText: '#991B1B',
  amberSoft: '#FEF3C7',
  amberText: '#92400E',
  linkBlue: '#1D4ED8',
  white: '#FFFFFF',
} as const

const TRANSIT_MODE_LABELS: Record<TransitMode, string> = {
  drive: 'Car',
  train: 'Train',
  walk: 'Walk',
  bus: 'Bus',
  ropeway: 'Ropeway',
  flight: 'Flight',
}

export interface GeneratedDayPdfResult {
  pdfBytes: Uint8Array
  filename: string
  pageCount: number
  stopCount: number
  nearbyOptionalVisits: NearbyOptionalVisitMatch[]
}

interface PageSurface {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  links: PdfLinkAnnotation[]
}

/**
 * Strips rich-text HTML tags/entities and condenses verbose multi-paragraph stop
 * guides into a concise, scannable plain-text summary suitable for a simplified
 * printable day itinerary.
 */
export function stripHtmlToSimplifiedSummary(
  raw: string | undefined,
  maxChars = 220,
): string {
  if (!raw) return ''

  let text = raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(?:p|div|li|h[1-6]|blockquote)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')

  // Split into non-empty paragraphs and drop verbose guide headings if an intro exists
  const paragraphs = text
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  if (paragraphs.length === 0) return ''

  const kept: string[] = []
  for (const para of paragraphs) {
    if (
      kept.length > 0 &&
      /^(?:highlights?\b|what to do\b|visitor info\b|practical tips?\b|opening hours\b)/i.test(
        para,
      )
    ) {
      break
    }
    kept.push(para)
    if (kept.join(' ').length >= maxChars) break
  }

  text = kept.join(' ').replace(/\s+/g, ' ').trim()
  if (text.length <= maxChars) return text

  const slice = text.slice(0, maxChars)
  // Prefer ending cleanly at a sentence or word boundary
  const lastPeriod = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('。'),
  )
  if (lastPeriod >= Math.floor(maxChars * 0.55)) {
    return slice.slice(0, lastPeriod + 1).trim()
  }
  const lastSpace = slice.lastIndexOf(' ')
  if (lastSpace >= Math.floor(maxChars * 0.65)) {
    return `${slice.slice(0, lastSpace).trimEnd()}…`
  }
  return `${slice.trimEnd()}…`
}

export function buildDayItineraryPdfFilename(day: ItineraryDay): string {
  const slug = (str: string) =>
    str
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')

  const datePart = slug(day.shortDate || day.date)
  const regionPart = slug(day.region || day.title)
  const parts = [`Day-${day.dayNumber}`, datePart, regionPart, 'Itinerary'].filter(
    Boolean,
  )
  return `${parts.join('-')}.pdf`
}

function formatTransitSummary(leg: TransitLeg): string {
  const modeLabel = TRANSIT_MODE_LABELS[leg.mode] ?? 'Transit'
  const formattedSetOff = formatSetOffTime(leg.setOffTime)
  const lead = formattedSetOff
    ? `Set off ${formattedSetOff} ${leg.mode === 'walk' ? 'on Foot' : `by ${modeLabel}`}`
    : modeLabel
  const parts: string[] = [lead]
  if (leg.duration?.trim()) parts.push(leg.duration.trim())
  if (typeof leg.distanceKm === 'number' && Number.isFinite(leg.distanceKm) && leg.distanceKm > 0) {
    parts.push(formatDistanceKm(leg.distanceKm))
  }
  if (!formattedSetOff && parts.length === 1 && leg.label?.trim()) {
    return leg.label.trim()
  }
  return parts.join(' · ')
}

function setFont(
  ctx: CanvasRenderingContext2D,
  weight: 400 | 500 | 600 | 700 | 800,
  sizePt: number,
  display = false,
): void {
  ctx.font = `${weight} ${sizePt}px ${display ? FONT_DISPLAY : FONT_SANS}`
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 0.8,
): void {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }
}

/**
 * Word-wraps text cleanly while gracefully breaking long tokens and CJK strings
 * (which lack ASCII spaces) so text never overflows its container.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
  maxLines?: number,
): string[] {
  const cleaned = rawText.replace(/\s+/g, ' ').trim()
  if (!cleaned) return []

  const lines: string[] = []
  let current = ''

  const pushLine = (line: string) => {
    lines.push(line.trimEnd())
  }

  // Tokenize keeping words + CJK runs breakable
  const words = cleaned.split(' ')
  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    const word = words[wIdx]
    const candidate = current ? `${current} ${word}` : word

    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
      continue
    }

    if (current) {
      pushLine(current)
      current = ''
    }

    // If a single token (e.g. Japanese text or URL) fits on its own line, place it
    if (ctx.measureText(word).width <= maxWidth) {
      current = word
      continue
    }

    // Break long token character by character
    let chunk = ''
    for (const ch of Array.from(word)) {
      const nextChunk = chunk + ch
      if (chunk && ctx.measureText(nextChunk).width > maxWidth) {
        pushLine(chunk)
        chunk = ch
      } else {
        chunk = nextChunk
      }
    }
    current = chunk
  }

  if (current) pushLine(current)

  if (maxLines && lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines)
    let last = trimmed[maxLines - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1)
    }
    trimmed[maxLines - 1] = `${last.trimEnd()}…`
    return trimmed
  }

  return lines
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  opts: {
    bg: string
    color: string
    border?: string
    fontSize?: number
    weight?: 500 | 600 | 700
    padX?: number
    height?: number
  },
): number {
  const fontSize = opts.fontSize ?? 7.5
  const weight = opts.weight ?? 600
  const padX = opts.padX ?? 6.5
  const height = opts.height ?? 15.5

  setFont(ctx, weight, fontSize)
  const textW = ctx.measureText(text).width
  const width = textW + padX * 2

  fillRoundedRect(ctx, x, y, width, height, height / 2, opts.bg, opts.border, 0.7)
  ctx.fillStyle = opts.color
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + padX, y + height / 2 + 0.3)
  ctx.textBaseline = 'alphabetic'
  return width
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  fill: string,
): void {
  ctx.beginPath()
  ctx.moveTo(cx, cy - radius)
  ctx.lineTo(cx + radius, cy)
  ctx.lineTo(cx, cy + radius)
  ctx.lineTo(cx - radius, cy)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function createPageSurface(): PageSurface {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(PAGE_W * RENDER_SCALE)
  canvas.height = Math.round(PAGE_H * RENDER_SCALE)
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for PDF generation.')
  }
  ctx.scale(RENDER_SCALE, RENDER_SCALE)
  ctx.fillStyle = COLORS.white
  ctx.fillRect(0, 0, PAGE_W, PAGE_H)
  return { canvas, ctx, links: [] }
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
  )
  if (blob) {
    return new Uint8Array(await blob.arrayBuffer())
  }
  // Fallback via data URL if toBlob returns null
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
  const base64 = dataUrl.split(',')[1] ?? ''
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return bytes
}

interface AccommodationLine {
  roleLabel: string
  hotel: AccommodationInfo
  address: string
  mapsUrl: string
}

/**
 * Generates a simplified, printable, senior-friendly A4 PDF for a single itinerary
 * day, automatically detecting and appending optional visits in the vicinity of
 * that day's stops, accommodations, or local route.
 */
export async function generateDayItineraryPdf(
  day: ItineraryDay,
  bundle: ItineraryBundle,
): Promise<GeneratedDayPdfResult> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {
      // Proceed with fallback fonts if font loading fails offline
    }
  }

  const tripTitle = bundle.tripMetadata?.title?.trim() || 'Hokkaido 2027'
  const dayDateDisplay = formatDayDisplayDate(day)
  const dayAccommodations = resolveDayAccommodations(
    day,
    bundle.accommodations,
    bundle.days,
  )
  const nearbyOptionalVisits = findNearbyOptionalVisitsForDay(
    day,
    bundle.optionalVisits ?? [],
    bundle.accommodations,
    bundle.days,
  )

  const pages: PageSurface[] = []
  let current = createPageSurface()
  pages.push(current)
  let y = MARGIN_TOP

  const drawContinuationHeader = () => {
    const ctx = current.ctx
    // Slim top accent bar
    const grad = ctx.createLinearGradient(0, 0, PAGE_W, 0)
    grad.addColorStop(0, COLORS.navy)
    grad.addColorStop(1, COLORS.teal)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, PAGE_W, 3)

    y = 22
    setFont(ctx, 700, 8.5, true)
    ctx.fillStyle = COLORS.teal
    ctx.fillText(`DAY ${day.dayNumber}`, MARGIN_X, y)

    const dayLabelW = ctx.measureText(`DAY ${day.dayNumber}`).width
    setFont(ctx, 500, 8.5)
    ctx.fillStyle = COLORS.muted
    ctx.fillText(
      `  ·  ${dayDateDisplay}  ·  ${day.region} (continued)`,
      MARGIN_X + dayLabelW,
      y,
    )

    y += 7
    ctx.strokeStyle = COLORS.border
    ctx.lineWidth = 0.75
    ctx.beginPath()
    ctx.moveTo(MARGIN_X, y)
    ctx.lineTo(PAGE_W - MARGIN_X, y)
    ctx.stroke()
    y += 14
  }

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > CONTENT_BOTTOM) {
      current = createPageSurface()
      pages.push(current)
      drawContinuationHeader()
    }
  }

  // ---- Page 1 Top Header ----
  {
    const ctx = current.ctx
    const grad = ctx.createLinearGradient(0, 0, PAGE_W, 0)
    grad.addColorStop(0, COLORS.navy)
    grad.addColorStop(1, COLORS.teal)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, PAGE_W, 5)

    // Eyebrow row
    y = 24
    setFont(ctx, 700, 8, true)
    ctx.fillStyle = COLORS.muted
    ctx.fillText(tripTitle.toUpperCase(), MARGIN_X, y)

    const rightTag = 'SIMPLIFIED DAY ITINERARY'
    const rightTagW = ctx.measureText(rightTag).width
    ctx.fillText(rightTag, PAGE_W - MARGIN_X - rightTagW, y)

    y += 10

    // Day badge + Date/Region + Title
    const badgeW = 54
    const badgeH = 38
    fillRoundedRect(ctx, MARGIN_X, y, badgeW, badgeH, 8, COLORS.teal)
    setFont(ctx, 700, 7.5, true)
    ctx.fillStyle = 'rgba(255,255,255,0.82)'
    ctx.textAlign = 'center'
    ctx.fillText('DAY', MARGIN_X + badgeW / 2, y + 13)
    setFont(ctx, 800, 16, true)
    ctx.fillStyle = COLORS.white
    ctx.fillText(String(day.dayNumber), MARGIN_X + badgeW / 2, y + 30.5)
    ctx.textAlign = 'left'

    const textX = MARGIN_X + badgeW + 12
    const titleMaxW = CONTENT_W - badgeW - 12

    setFont(ctx, 700, 9.5)
    ctx.fillStyle = COLORS.teal
    const dateRegionText = [dayDateDisplay, day.region].filter(Boolean).join('  ·  ')
    ctx.fillText(dateRegionText, textX, y + 11)

    setFont(ctx, 800, 14.5, true)
    ctx.fillStyle = COLORS.ink
    const titleLines = wrapTextLines(
      ctx,
      day.title?.trim() || `Day ${day.dayNumber} Itinerary`,
      titleMaxW,
      2,
    )
    let titleY = y + 27
    for (const line of titleLines) {
      ctx.fillText(line, textX, titleY)
      titleY += 17.5
    }

    y = Math.max(y + badgeH, titleY - 4) + 10

    // Meta pills row (Stop count, Nearby optional stops, Weather hint)
    let pillX = MARGIN_X
    const stopsPillText = `${day.stops.length} Planned ${day.stops.length === 1 ? 'Stop' : 'Stops'}`
    pillX +=
      drawPill(ctx, pillX, y, stopsPillText, {
        bg: COLORS.pillBg,
        color: COLORS.navy,
        border: COLORS.border,
        fontSize: 7.8,
        height: 17,
      }) + 6

    const optPillText =
      nearbyOptionalVisits.length > 0
        ? `${nearbyOptionalVisits.length} Nearby Optional ${nearbyOptionalVisits.length === 1 ? 'Stop' : 'Stops'}`
        : '0 Nearby Optional Stops'
    pillX +=
      drawPill(ctx, pillX, y, optPillText, {
        bg: nearbyOptionalVisits.length > 0 ? COLORS.violetSoft : COLORS.pillBg,
        color: nearbyOptionalVisits.length > 0 ? COLORS.violetText : COLORS.muted,
        border:
          nearbyOptionalVisits.length > 0 ? COLORS.violetBorder : COLORS.border,
        fontSize: 7.8,
        height: 17,
      }) + 6

    if (day.weatherHint?.trim()) {
      const weatherText = `Weather: ${day.weatherHint.trim()}`
      setFont(ctx, 600, 7.8)
      const neededW = ctx.measureText(weatherText).width + 14
      if (pillX + neededW > PAGE_W - MARGIN_X) {
        y += 21
        pillX = MARGIN_X
      }
      drawPill(ctx, pillX, y, weatherText, {
        bg: COLORS.skySoft,
        color: COLORS.skyText,
        border: '#BAE6FD',
        fontSize: 7.8,
        height: 17,
      })
    }

    y += 25
  }

  // ---- Accommodation Summary Strip (public hotel name & location only) ----
  const accLines: AccommodationLine[] = []
  const startAcc = dayAccommodations.startAccommodation
  const endAcc = dayAccommodations.endAccommodation
  const headerAcc = dayAccommodations.headerAccommodation

  const makeAccLine = (roleLabel: string, hotel: AccommodationInfo): AccommodationLine => ({
    roleLabel,
    hotel,
    address: getAccommodationLocationLabel(hotel),
    mapsUrl: buildGoogleMapsPlaceUrl(
      accommodationToVirtualStop(hotel, day.id, bundle.days),
    ),
  })

  if (startAcc && endAcc && startAcc.id === endAcc.id) {
    accLines.push(makeAccLine('Accommodation', endAcc))
  } else {
    if (startAcc) {
      accLines.push(
        makeAccLine(
          dayAccommodations.isStartCheckout ? 'Morning Check-out' : 'Starting From',
          startAcc,
        ),
      )
    }
    if (endAcc) {
      accLines.push(
        makeAccLine(
          dayAccommodations.isEndCheckin ? "Tonight's Stay (Check-in)" : "Tonight's Stay",
          endAcc,
        ),
      )
    }
    if (accLines.length === 0 && headerAcc) {
      accLines.push(
        makeAccLine(
          dayAccommodations.isCheckoutOnlyDay ? 'Morning Check-out' : 'Accommodation',
          headerAcc,
        ),
      )
    }
  }

  if (accLines.length > 0) {
    const innerPadX = 12
    const innerPadY = 9
    const lineGap = 6
    const textMaxW = CONTENT_W - innerPadX * 2 - 6

    const measuredAcc = accLines.map((item) => {
      setFont(current.ctx, 700, 9.2)
      const nameLines = wrapTextLines(
        current.ctx,
        `${item.roleLabel}: ${item.hotel.name}`,
        textMaxW,
        2,
      )
      setFont(current.ctx, 400, 8)
      const addrLines = item.address
        ? wrapTextLines(current.ctx, item.address, textMaxW - 58, 2)
        : []
      const height =
        nameLines.length * 12.5 + (addrLines.length > 0 ? addrLines.length * 10.5 + 2 : 0)
      return { item, nameLines, addrLines, height }
    })

    const boxH =
      innerPadY * 2 +
      measuredAcc.reduce((sum, m) => sum + m.height, 0) +
      Math.max(0, measuredAcc.length - 1) * lineGap

    ensureSpace(boxH + 10)
    const ctx = current.ctx

    fillRoundedRect(
      ctx,
      MARGIN_X,
      y,
      CONTENT_W,
      boxH,
      8,
      COLORS.subtleBg,
      COLORS.border,
      0.8,
    )
    // Deep Navy left accent bar
    fillRoundedRect(ctx, MARGIN_X, y, 3.5, boxH, 2, COLORS.navy)

    let rowY = y + innerPadY + 9
    for (const m of measuredAcc) {
      setFont(ctx, 700, 9.2)
      ctx.fillStyle = COLORS.navy
      for (const line of m.nameLines) {
        ctx.fillText(line, MARGIN_X + innerPadX + 3, rowY)
        rowY += 12.5
      }
      if (m.addrLines.length > 0) {
        const addrStartY = rowY - 1.5
        setFont(ctx, 400, 8)
        ctx.fillStyle = COLORS.muted
        for (const line of m.addrLines) {
          ctx.fillText(line, MARGIN_X + innerPadX + 3, rowY)
          rowY += 10.5
        }
        // Subtle Google Maps link tag on the right of the first address line
        setFont(ctx, 600, 7.4)
        const mapLabel = 'Google Maps ↗'
        const mapW = ctx.measureText(mapLabel).width
        const mapX = PAGE_W - MARGIN_X - innerPadX - mapW
        ctx.fillStyle = COLORS.linkBlue
        ctx.fillText(mapLabel, mapX, addrStartY + 1.5)
        current.links.push({
          x: mapX - 2,
          y: addrStartY - 8,
          width: mapW + 4,
          height: 12,
          url: m.item.mapsUrl,
        })
      }
      rowY += lineGap
    }

    y += boxH + 12
  }

  // ---- Day Flights (if any) ----
  if (day.flights && day.flights.length > 0) {
    for (const flight of day.flights) {
      const flightText = [
        [flight.airline, flight.flightNumber].filter(Boolean).join(' ') || 'Flight',
        `${flight.origin} → ${flight.destination}`,
        flight.departureTime || flight.arrivalTime
          ? `${flight.departureTime || ''}${flight.arrivalTime ? ` – ${flight.arrivalTime}` : ''}`
          : '',
        flight.duration ? `(${flight.duration})` : '',
      ]
        .filter(Boolean)
        .join('  ·  ')

      setFont(current.ctx, 600, 8.5)
      const lines = wrapTextLines(current.ctx, `Flight: ${flightText}`, CONTENT_W - 24, 2)
      const boxH = 14 + lines.length * 12
      ensureSpace(boxH + 8)

      const ctx = current.ctx
      fillRoundedRect(ctx, MARGIN_X, y, CONTENT_W, boxH, 7, COLORS.skySoft, '#BAE6FD', 0.8)
      setFont(ctx, 600, 8.5)
      ctx.fillStyle = COLORS.skyText
      let fy = y + 16
      for (const line of lines) {
        ctx.fillText(line, MARGIN_X + 12, fy)
        fy += 12
      }
      y += boxH + 8
    }
    y += 4
  }

  // ---- Section Helper ----
  const drawSectionHeader = (
    title: string,
    accentColor: string,
    subtitle?: string,
    isDiamond = false,
  ) => {
    const ctx = current.ctx
    let textX = MARGIN_X
    if (isDiamond) {
      drawDiamond(ctx, MARGIN_X + 5, y + 6, 4.5, accentColor)
      textX = MARGIN_X + 14
    } else {
      fillRoundedRect(ctx, MARGIN_X, y + 2, 3.5, 10, 1.5, accentColor)
      textX = MARGIN_X + 9
    }

    setFont(ctx, 800, 9.5, true)
    ctx.fillStyle = accentColor
    ctx.fillText(title, textX, y + 10)

    const titleW = ctx.measureText(title).width
    ctx.strokeStyle = isDiamond ? COLORS.violetBorder : COLORS.border
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(textX + titleW + 8, y + 6.5)
    ctx.lineTo(PAGE_W - MARGIN_X, y + 6.5)
    ctx.stroke()

    y += 16
    if (subtitle) {
      setFont(ctx, 400, 8)
      ctx.fillStyle = COLORS.muted
      ctx.fillText(subtitle, MARGIN_X, y + 4)
      y += 12
    }
    y += 4
  }

  const drawTransitConnector = (label: string) => {
    const connectorH = 22
    ensureSpace(connectorH)
    const ctx = current.ctx

    // Subtle vertical connector line on left (aligned with stop number circles)
    const lineX = MARGIN_X + 18
    ctx.strokeStyle = '#CBD5E1'
    ctx.lineWidth = 1.1
    ctx.setLineDash([2.5, 2.5])
    ctx.beginPath()
    ctx.moveTo(lineX, y)
    ctx.lineTo(lineX, y + connectorH)
    ctx.stroke()
    ctx.setLineDash([])

    drawPill(ctx, lineX + 12, y + 3, `↓  ${label}`, {
      bg: COLORS.subtleBg,
      color: COLORS.body,
      border: COLORS.border,
      fontSize: 7.5,
      weight: 600,
      padX: 7,
      height: 15.5,
    })

    y += connectorH
  }

  // ---- Helper: Measure & Draw Planned Stop Card ----
  const measureStopCard = (stop: ItineraryStop, index: number) => {
    const ctx = current.ctx
    const padX = 11
    const padY = 9
    const bodyX = MARGIN_X + 36
    const bodyW = PAGE_W - MARGIN_X - padX - bodyX

    const purposeOpt = getStopPurpose(stop.purpose)
    const purposeLabel = purposeOpt?.label ?? ''
    const showTimeLabel =
      stop.showTime === true && stop.time?.trim()
        ? [stop.time.trim(), stop.duration?.trim()].filter(Boolean).join(' · ')
        : ''

    // Reserve badge width on top-right when title fits cleanly beside it
    let topBadgesW = 0
    if (purposeLabel) {
      setFont(ctx, 600, 7.2)
      topBadgesW += ctx.measureText(purposeLabel).width + 13
    }
    if (showTimeLabel) {
      setFont(ctx, 600, 7.2)
      topBadgesW += ctx.measureText(showTimeLabel).width + 13 + (topBadgesW > 0 ? 5 : 0)
    }

    const titleAvailW =
      topBadgesW > 0 && bodyW - topBadgesW > 180 ? bodyW - topBadgesW - 8 : bodyW
    setFont(ctx, 700, 10.6, true)
    const titleLines = wrapTextLines(ctx, stop.title || `Stop #${index + 1}`, titleAvailW, 2)
    const badgesOnOwnRow = topBadgesW > 0 && titleAvailW === bodyW

    const locationLabel = getStopLocationLabel(stop)
    setFont(ctx, 400, 8.2)
    const locationLines = locationLabel
      ? wrapTextLines(ctx, locationLabel, bodyW - 64, 2)
      : []

    const visitStatus = resolveStopVisitDayStatus(stop, day)
    const hoursSummary = stop.operatingHours?.hoursSummary?.trim() || ''
    const seasonalWarning =
      !visitStatus && stop.operatingHours?.seasonalWarning?.trim()
        ? stop.operatingHours.seasonalWarning.trim()
        : ''
    const hoursText = hoursSummary || seasonalWarning
    const statusBadgeText =
      visitStatus?.status === 'open'
        ? 'Open'
        : visitStatus?.status === 'closed'
          ? 'Closed'
          : seasonalWarning
            ? 'Check hours'
            : ''
    setFont(ctx, 400, 7.9)
    const hoursLines = hoursText
      ? wrapTextLines(
          ctx,
          hoursText,
          bodyW - (statusBadgeText ? 54 : 0),
          2,
        )
      : []

    const simplifiedNote = stripHtmlToSimplifiedSummary(stop.summary, 220)
    setFont(ctx, 400, 8.3)
    const noteLines = simplifiedNote
      ? wrapTextLines(ctx, simplifiedNote, bodyW, 3)
      : []

    let h = padY * 2
    h += titleLines.length * 13.8
    if (badgesOnOwnRow) h += 17
    if (locationLines.length > 0) h += 3 + locationLines.length * 11
    if (statusBadgeText || hoursLines.length > 0) {
      h += 4 + Math.max(14, hoursLines.length * 10.5)
    }
    if (noteLines.length > 0) h += 5 + noteLines.length * 11.2

    return {
      height: Math.max(h, 42),
      padX,
      padY,
      bodyX,
      bodyW,
      titleLines,
      purposeLabel,
      showTimeLabel,
      badgesOnOwnRow,
      locationLines,
      mapsUrl: buildGoogleMapsPlaceUrl(stop),
      statusBadgeText,
      visitStatus,
      hoursLines,
      noteLines,
    }
  }

  const drawStopCard = (
    index: number,
    layout: ReturnType<typeof measureStopCard>,
  ) => {
    const ctx = current.ctx
    const cardY = y

    fillRoundedRect(
      ctx,
      MARGIN_X,
      cardY,
      CONTENT_W,
      layout.height,
      8,
      COLORS.white,
      COLORS.border,
      0.85,
    )
    // Left vertical accent stripe
    fillRoundedRect(ctx, MARGIN_X, cardY, 3.2, layout.height, 2, COLORS.navy)

    // Numbered circle badge
    const circleCx = MARGIN_X + 18.5
    const circleCy = cardY + layout.padY + 9
    ctx.beginPath()
    ctx.arc(circleCx, circleCy, 9.5, 0, Math.PI * 2)
    ctx.fillStyle = COLORS.navy
    ctx.fill()
    setFont(ctx, 700, 8.8, true)
    ctx.fillStyle = COLORS.white
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(index + 1), circleCx, circleCy + 0.4)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    let cursorY = cardY + layout.padY + 10.5

    // Title
    setFont(ctx, 700, 10.6, true)
    ctx.fillStyle = COLORS.ink
    for (const line of layout.titleLines) {
      ctx.fillText(line, layout.bodyX, cursorY)
      cursorY += 13.8
    }

    // Purpose + optional Time badges
    if (layout.purposeLabel || layout.showTimeLabel) {
      if (layout.badgesOnOwnRow) {
        let bx = layout.bodyX
        const by = cursorY - 1
        if (layout.purposeLabel) {
          bx +=
            drawPill(ctx, bx, by, layout.purposeLabel, {
              bg: COLORS.tealSoft,
              color: COLORS.tealText,
              fontSize: 7.2,
              height: 14.5,
            }) + 5
        }
        if (layout.showTimeLabel) {
          drawPill(ctx, bx, by, layout.showTimeLabel, {
            bg: COLORS.pillBg,
            color: COLORS.navy,
            fontSize: 7.2,
            height: 14.5,
          })
        }
        cursorY += 17
      } else {
        // Right-aligned on top row
        let rightEdge = PAGE_W - MARGIN_X - layout.padX
        const badgeY = cardY + layout.padY + 0.5
        if (layout.showTimeLabel) {
          setFont(ctx, 600, 7.2)
          const w = ctx.measureText(layout.showTimeLabel).width + 13
          rightEdge -= w
          drawPill(ctx, rightEdge, badgeY, layout.showTimeLabel, {
            bg: COLORS.pillBg,
            color: COLORS.navy,
            fontSize: 7.2,
            height: 14.5,
          })
          rightEdge -= 5
        }
        if (layout.purposeLabel) {
          setFont(ctx, 600, 7.2)
          const w = ctx.measureText(layout.purposeLabel).width + 13
          rightEdge -= w
          drawPill(ctx, rightEdge, badgeY, layout.purposeLabel, {
            bg: COLORS.tealSoft,
            color: COLORS.tealText,
            fontSize: 7.2,
            height: 14.5,
          })
        }
      }
    }

    // Location + Google Maps clickable link
    if (layout.locationLines.length > 0) {
      cursorY += 2
      const locFirstY = cursorY
      setFont(ctx, 400, 8.2)
      ctx.fillStyle = COLORS.muted
      for (const line of layout.locationLines) {
        ctx.fillText(line, layout.bodyX, cursorY)
        cursorY += 11
      }

      setFont(ctx, 600, 7.4)
      const mapLabel = 'Google Maps ↗'
      const mapW = ctx.measureText(mapLabel).width
      const mapX = PAGE_W - MARGIN_X - layout.padX - mapW
      ctx.fillStyle = COLORS.linkBlue
      ctx.fillText(mapLabel, mapX, locFirstY)
      current.links.push({
        x: mapX - 2,
        y: locFirstY - 9,
        width: mapW + 4,
        height: 12,
        url: layout.mapsUrl,
      })
    }

    // Operating hours / visit-day status
    if (layout.statusBadgeText || layout.hoursLines.length > 0) {
      cursorY += 3
      let hx = layout.bodyX
      if (layout.statusBadgeText) {
        const badgeStyle =
          layout.visitStatus?.status === 'open'
            ? { bg: COLORS.greenSoft, color: COLORS.greenText }
            : layout.visitStatus?.status === 'closed'
              ? { bg: COLORS.redSoft, color: COLORS.redText }
              : { bg: COLORS.amberSoft, color: COLORS.amberText }

        const pw = drawPill(ctx, hx, cursorY - 9.5, layout.statusBadgeText, {
          bg: badgeStyle.bg,
          color: badgeStyle.color,
          fontSize: 7,
          weight: 700,
          padX: 5.5,
          height: 13.5,
        })
        hx += pw + 6
      }

      if (layout.hoursLines.length > 0) {
        setFont(ctx, 400, 7.9)
        ctx.fillStyle = COLORS.body
        let hy = cursorY
        layout.hoursLines.forEach((line, i) => {
          ctx.fillText(line, i === 0 ? hx : layout.bodyX, hy)
          hy += 10.5
        })
        cursorY += Math.max(14, layout.hoursLines.length * 10.5)
      } else {
        cursorY += 14
      }
    }

    // Simplified note
    if (layout.noteLines.length > 0) {
      cursorY += 4
      setFont(ctx, 400, 8.3)
      ctx.fillStyle = COLORS.body
      for (const line of layout.noteLines) {
        ctx.fillText(line, layout.bodyX, cursorY)
        cursorY += 11.2
      }
    }

    y = cardY + layout.height
  }

  // ---- Planned Itinerary Section ----
  {
    const firstStopHeight =
      day.stops.length > 0 ? measureStopCard(day.stops[0], 0).height : 32
    ensureSpace(24 + firstStopHeight)
    drawSectionHeader('PLANNED ITINERARY', COLORS.navy)

    if (day.stops.length === 0) {
      fillRoundedRect(
        current.ctx,
        MARGIN_X,
        y,
        CONTENT_W,
        34,
        8,
        COLORS.subtleBg,
        COLORS.border,
        0.8,
      )
      setFont(current.ctx, 500, 8.8)
      current.ctx.fillStyle = COLORS.muted
      current.ctx.fillText(
        'No planned stops added for this day yet.',
        MARGIN_X + 12,
        y + 20,
      )
      y += 42
    } else {
      if (startAcc && day.startAccommodationTransit) {
        drawTransitConnector(
          `From ${startAcc.name}: ${formatTransitSummary(day.startAccommodationTransit)}`,
        )
      }

      day.stops.forEach((stop, idx) => {
        const layout = measureStopCard(stop, idx)
        ensureSpace(layout.height + 4)
        drawStopCard(idx, layout)

        if (idx < day.stops.length - 1) {
          if (stop.transitToNext) {
            drawTransitConnector(formatTransitSummary(stop.transitToNext))
          } else {
            y += 7
          }
        }
      })

      if (endAcc && day.endAccommodationTransit) {
        drawTransitConnector(
          `To ${endAcc.name}: ${formatTransitSummary(day.endAccommodationTransit)}`,
        )
      }
    }
  }

  // ---- Optional Stops Nearby Section ----
  y += 16

  const measureOptionalCard = (match: NearbyOptionalVisitMatch) => {
    const ctx = current.ctx
    const padX = 11
    const padY = 9
    const bodyX = MARGIN_X + 26
    const bodyW = PAGE_W - MARGIN_X - padX - bodyX

    const { visit } = match
    const purposeOpt = getStopPurpose(visit.purpose)
    const purposeLabel = purposeOpt?.label ?? ''

    let purposeW = 0
    if (purposeLabel) {
      setFont(ctx, 600, 7.2)
      purposeW = ctx.measureText(purposeLabel).width + 13
    }

    const titleAvailW =
      purposeW > 0 && bodyW - purposeW > 180 ? bodyW - purposeW - 8 : bodyW
    setFont(ctx, 700, 10.2, true)
    const titleLines = wrapTextLines(ctx, visit.title, titleAvailW, 2)
    const purposeOnOwnRow = purposeW > 0 && titleAvailW === bodyW

    setFont(ctx, 600, 7.6)
    const proxLines = wrapTextLines(ctx, `Nearby: ${match.proximityLabel}`, bodyW - 14, 2)

    const locLabel = getOptionalVisitLocationLabel(visit)
    setFont(ctx, 400, 8.1)
    const locationLines = locLabel ? wrapTextLines(ctx, locLabel, bodyW - 64, 2) : []

    const noteText = stripHtmlToSimplifiedSummary(visit.summary, 180)
    setFont(ctx, 400, 8.2)
    const noteLines = noteText ? wrapTextLines(ctx, noteText, bodyW, 2) : []

    const proxBoxH = Math.max(16, proxLines.length * 10.5 + 5.5)

    let h = padY * 2
    h += titleLines.length * 13.2
    if (purposeOnOwnRow) h += 17
    h += 5 + proxBoxH
    if (locationLines.length > 0) h += 6 + locationLines.length * 10.8
    if (noteLines.length > 0) h += 5 + noteLines.length * 11

    return {
      height: Math.max(h, 48),
      padX,
      padY,
      bodyX,
      bodyW,
      titleLines,
      purposeLabel,
      purposeOnOwnRow,
      proxLines,
      proxBoxH,
      locationLines,
      mapsUrl: buildGoogleMapsPlaceUrl(optionalVisitToVirtualStop(visit)),
      noteLines,
    }
  }

  const drawOptionalCard = (
    layout: ReturnType<typeof measureOptionalCard>,
  ) => {
    const ctx = current.ctx
    const cardY = y

    fillRoundedRect(
      ctx,
      MARGIN_X,
      cardY,
      CONTENT_W,
      layout.height,
      8,
      '#FDFCFF',
      COLORS.violetBorder,
      0.85,
    )
    fillRoundedRect(ctx, MARGIN_X, cardY, 3.2, layout.height, 2, COLORS.violet)

    // Violet diamond pin indicator
    drawDiamond(ctx, MARGIN_X + 14.5, cardY + layout.padY + 6.5, 4.5, COLORS.violet)

    // Title
    let baselineY = cardY + layout.padY + 10
    setFont(ctx, 700, 10.2, true)
    ctx.fillStyle = COLORS.ink
    for (const line of layout.titleLines) {
      ctx.fillText(line, layout.bodyX, baselineY)
      baselineY += 13.2
    }

    // Top edge below title block
    let blockTopY = cardY + layout.padY + layout.titleLines.length * 13.2

    // Purpose badge
    if (layout.purposeLabel) {
      if (layout.purposeOnOwnRow) {
        drawPill(ctx, layout.bodyX, blockTopY + 1, layout.purposeLabel, {
          bg: COLORS.violetSoft,
          color: COLORS.violetText,
          fontSize: 7.2,
          height: 14.5,
        })
        blockTopY += 17
      } else {
        setFont(ctx, 600, 7.2)
        const pw = ctx.measureText(layout.purposeLabel).width + 13
        drawPill(
          ctx,
          PAGE_W - MARGIN_X - layout.padX - pw,
          cardY + layout.padY,
          layout.purposeLabel,
          {
            bg: COLORS.violetSoft,
            color: COLORS.violetText,
            fontSize: 7.2,
            height: 14.5,
          },
        )
      }
    }

    // Proximity callout pill / box
    const proxBoxTop = blockTopY + 4
    setFont(ctx, 600, 7.6)
    const maxProxLineW = layout.proxLines.reduce(
      (max, line) => Math.max(max, ctx.measureText(line).width),
      0,
    )
    const proxBoxW = Math.min(layout.bodyW, maxProxLineW + 14)
    fillRoundedRect(
      ctx,
      layout.bodyX,
      proxBoxTop,
      proxBoxW,
      layout.proxBoxH,
      5,
      COLORS.violetSoft,
      COLORS.violetBorder,
      0.6,
    )
    ctx.fillStyle = COLORS.violetText
    let py = proxBoxTop + 10.5
    for (const line of layout.proxLines) {
      ctx.fillText(line, layout.bodyX + 7, py)
      py += 10.5
    }
    blockTopY = proxBoxTop + layout.proxBoxH

    // Location + clickable Google Maps link
    if (layout.locationLines.length > 0) {
      let locY = blockTopY + 12.5
      const locFirstY = locY
      setFont(ctx, 400, 8.1)
      ctx.fillStyle = COLORS.muted
      for (const line of layout.locationLines) {
        ctx.fillText(line, layout.bodyX, locY)
        locY += 10.8
      }

      setFont(ctx, 600, 7.4)
      const mapLabel = 'Google Maps ↗'
      const mapW = ctx.measureText(mapLabel).width
      const mapX = PAGE_W - MARGIN_X - layout.padX - mapW
      ctx.fillStyle = COLORS.linkBlue
      ctx.fillText(mapLabel, mapX, locFirstY)
      current.links.push({
        x: mapX - 2,
        y: locFirstY - 9,
        width: mapW + 4,
        height: 12,
        url: layout.mapsUrl,
      })

      blockTopY += 6 + layout.locationLines.length * 10.8
    }

    // Simplified Note
    if (layout.noteLines.length > 0) {
      let noteY = blockTopY + 11.5
      setFont(ctx, 400, 8.2)
      ctx.fillStyle = COLORS.body
      for (const line of layout.noteLines) {
        ctx.fillText(line, layout.bodyX, noteY)
        noteY += 11
      }
    }

    y = cardY + layout.height
  }

  {
    const firstOptH =
      nearbyOptionalVisits.length > 0
        ? measureOptionalCard(nearbyOptionalVisits[0]).height
        : 38
    // Keep section header together with its first item
    ensureSpace(36 + firstOptH)

    drawSectionHeader(
      `OPTIONAL STOPS NEARBY (${nearbyOptionalVisits.length})`,
      COLORS.violet,
      `Automatically detected near Day ${day.dayNumber}'s planned stops, accommodation, or local route.`,
      true,
    )

    if (nearbyOptionalVisits.length === 0) {
      fillRoundedRect(
        current.ctx,
        MARGIN_X,
        y,
        CONTENT_W,
        36,
        8,
        COLORS.subtleBg,
        COLORS.border,
        0.8,
      )
      setFont(current.ctx, 500, 8.5)
      current.ctx.fillStyle = COLORS.muted
      current.ctx.fillText(
        "No optional stops from your Optional Visits list were detected near today's itinerary.",
        MARGIN_X + 12,
        y + 21,
      )
      y += 42
    } else {
      nearbyOptionalVisits.forEach((match, idx) => {
        const layout = measureOptionalCard(match)
        ensureSpace(layout.height + 6)
        drawOptionalCard(layout)
        if (idx < nearbyOptionalVisits.length - 1) {
          y += 7
        }
      })
    }
  }

  // ---- Stamp Page Footers on Every Page ----
  const totalPages = pages.length
  pages.forEach((surface, idx) => {
    const ctx = surface.ctx
    ctx.strokeStyle = COLORS.border
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(MARGIN_X, FOOTER_Y - 10)
    ctx.lineTo(PAGE_W - MARGIN_X, FOOTER_Y - 10)
    ctx.stroke()

    setFont(ctx, 500, 7.6)
    ctx.fillStyle = COLORS.muted
    const leftFooter = `${tripTitle}  ·  Day ${day.dayNumber} (${day.shortDate || day.date})  ·  ${day.region}`
    ctx.fillText(leftFooter, MARGIN_X, FOOTER_Y + 2)

    const rightFooter = `Page ${idx + 1} of ${totalPages}`
    const rightW = ctx.measureText(rightFooter).width
    ctx.fillText(rightFooter, PAGE_W - MARGIN_X - rightW, FOOTER_Y + 2)
  })

  // ---- Encode Each Canvas Page to JPEG & Pack PDF ----
  const rasterPages: PdfRasterPage[] = []
  for (const surface of pages) {
    const jpegBytes = await canvasToJpegBytes(surface.canvas)
    rasterPages.push({
      jpegBytes,
      widthPx: surface.canvas.width,
      heightPx: surface.canvas.height,
      pageWidthPt: PAGE_W,
      pageHeightPt: PAGE_H,
      links: surface.links,
    })
  }

  const pdfTitle = `Day ${day.dayNumber} (${day.shortDate}) — ${day.region} | ${tripTitle}`
  const pdfBytes = buildPdfFromJpegPages(rasterPages, {
    title: pdfTitle,
    creator: `${tripTitle} Admin Studio`,
  })

  return {
    pdfBytes,
    filename: buildDayItineraryPdfFilename(day),
    pageCount: totalPages,
    stopCount: day.stops.length,
    nearbyOptionalVisits,
  }
}

/**
 * Generates and immediately triggers a browser download of the simplified day
 * itinerary PDF file.
 */
export async function downloadDayItineraryPdf(
  day: ItineraryDay,
  bundle: ItineraryBundle,
): Promise<GeneratedDayPdfResult> {
  const result = await generateDayItineraryPdf(day, bundle)
  const pdfCopy = new Uint8Array(result.pdfBytes.byteLength)
  pdfCopy.set(result.pdfBytes)
  const blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = result.filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  return result
}
