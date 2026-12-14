/**
 * Admin-only booking PDF text reader (ONLY import lazily via dynamic `import()`
 * so pdf.js never ships in the initial main-app or admin bundles).
 *
 * Extracts column-aware visual reading lines from uploaded (or encrypted Google
 * Drive) PDFs and runs `bookingPdfParser` to detect room types and total cost
 * across 1 or more PDFs.
 */
import type { StopPhoto } from '../types/itinerary'
import {
  combineParsedHotelPdfs,
  parseHotelBookingPdfLines,
  type CombinedPdfBookingResult,
  type ParsedSinglePdfBooking,
  type PdfTextCell,
  type PdfTextLine,
} from './bookingPdfParser'
import { extractGoogleDriveFileId } from './googleDrive'
import { getDocument } from './pdfjs'
import { loadPdfBytes } from './pdfSource'

interface PositionedTextSpan {
  x: number
  y: number
  width: number
  fontSize: number
  str: string
}

interface TextLineBucket {
  y: number
  spans: PositionedTextSpan[]
}

const MAX_READ_PAGES = 15
const LINE_Y_TOLERANCE = 5

function groupTextItemsIntoLayoutLines(
  items: readonly unknown[],
): PdfTextLine[] {
  const buckets: TextLineBucket[] = []

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as {
      str?: unknown
      transform?: unknown
      width?: unknown
      height?: unknown
    }
    if (typeof item.str !== 'string') continue
    const text = item.str
    if (!text.trim()) continue
    const tr = Array.isArray(item.transform) ? item.transform : null
    const x = tr && typeof tr[4] === 'number' ? tr[4] : 0
    const y = tr && typeof tr[5] === 'number' ? tr[5] : 0
    const width = typeof item.width === 'number' ? item.width : 0
    const scaleY = tr && typeof tr[3] === 'number' ? Math.abs(tr[3]) : 0
    const height = typeof item.height === 'number' ? Math.abs(item.height) : 0
    const fontSize = Math.max(8, height || scaleY || 11)

    let bucket = buckets.find((b) => Math.abs(b.y - y) <= LINE_Y_TOLERANCE)
    if (!bucket) {
      bucket = { y, spans: [] }
      buckets.push(bucket)
    }
    bucket.spans.push({ x, y, width, fontSize, str: text })
  }

  // PDF Y increases upward, so sort lines top-to-bottom (descending Y)
  buckets.sort((a, b) => b.y - a.y)

  const lines: PdfTextLine[] = []
  for (const bucket of buckets) {
    bucket.spans.sort((a, b) => a.x - b.x)
    const cells: PdfTextCell[] = []
    let currentText = ''
    let cellStartX = 0
    let prevEndX = -Infinity
    let prevFontSize = 11

    const flushCell = () => {
      const trimmed = currentText.trim()
      if (trimmed) {
        cells.push({
          text: trimmed,
          x: cellStartX,
          endX: Math.max(cellStartX, prevEndX),
        })
      }
      currentText = ''
    }

    for (const span of bucket.spans) {
      const spanEndX = span.x + Math.max(0, span.width)
      if (currentText.length === 0) {
        cellStartX = span.x
        currentText = span.str
        prevEndX = spanEndX
        prevFontSize = span.fontSize
        continue
      }

      const gap = span.x - prevEndX
      const avgFont = (prevFontSize + span.fontSize) / 2
      const columnGapThreshold = Math.max(12, avgFont * 1.15)

      if (gap >= columnGapThreshold) {
        flushCell()
        cellStartX = span.x
        currentText = span.str
      } else {
        const needsSpace =
          gap > Math.max(1.5, avgFont * 0.14) &&
          !currentText.endsWith(' ') &&
          !span.str.startsWith(' ')
        if (needsSpace) currentText += ' '
        currentText += span.str
      }
      prevEndX = Math.max(prevEndX, spanEndX)
      prevFontSize = span.fontSize
    }

    flushCell()

    if (cells.length > 0) {
      lines.push({
        text: cells.map((c) => c.text).join(' '),
        cells,
      })
    }
  }

  return lines
}

export async function extractLayoutLinesFromPdfBytes(
  bytes: ArrayBuffer | Uint8Array,
  maxPages = MAX_READ_PAGES,
): Promise<PdfTextLine[]> {
  const copy =
    bytes instanceof Uint8Array
      ? new Uint8Array(bytes)
      : new Uint8Array(bytes.slice(0))
  const loadingTask = getDocument({ data: copy })
  let pdf: Awaited<typeof loadingTask.promise>
  try {
    pdf = await loadingTask.promise
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'PasswordException') {
      throw new Error(
        'This PDF is password-protected, so room details could not be read automatically.',
      )
    }
    throw new Error('Could not read text from this PDF file.')
  }

  try {
    const pageLimit = Math.min(pdf.numPages, Math.max(1, maxPages))
    const allLines: PdfTextLine[] = []
    for (let pageNum = 1; pageNum <= pageLimit; pageNum += 1) {
      const page = await pdf.getPage(pageNum)
      const content = await page.getTextContent()
      allLines.push(...groupTextItemsIntoLayoutLines(content.items))
      page.cleanup()
    }
    return allLines
  } finally {
    void loadingTask.destroy()
  }
}

async function resolvePdfAttachmentBytes(
  attachment: StopPhoto,
  localFilesByUrl?: ReadonlyMap<string, Blob>,
): Promise<ArrayBuffer> {
  const localBlob = localFilesByUrl?.get(attachment.url)
  if (localBlob) {
    return localBlob.arrayBuffer()
  }

  const fileId = extractGoogleDriveFileId(attachment.url)
  if (fileId) {
    return loadPdfBytes(fileId)
  }

  if (/^data:application\/pdf/i.test(attachment.url.trim())) {
    const res = await fetch(attachment.url)
    return res.arrayBuffer()
  }

  throw new Error(
    `Could not load "${attachment.fileName || 'booking PDF'}" to read room details.`,
  )
}

/**
 * Reads every PDF attachment on an accommodation, extracts room types and costs
 * from each PDF (detecting multiple rooms inside a single PDF or across
 * multiple PDFs), and returns the combined rooms list + summed total cost.
 */
export async function readHotelBookingFromPdfAttachments(
  attachments: readonly StopPhoto[],
  options: {
    hotelName?: string
    localFilesByUrl?: ReadonlyMap<string, Blob>
    onProgress?: (message: string) => void
  } = {},
): Promise<CombinedPdfBookingResult> {
  const pdfAttachments = attachments.filter((shot) => shot.kind === 'pdf')
  if (pdfAttachments.length === 0) {
    return {
      rooms: [],
      cost: null,
      costCurrency: null,
      totalAmount: null,
      pdfCount: 0,
      readablePdfCount: 0,
    }
  }

  const parsedList: ParsedSinglePdfBooking[] = []
  for (let i = 0; i < pdfAttachments.length; i += 1) {
    const shot = pdfAttachments[i]
    options.onProgress?.(
      pdfAttachments.length > 1
        ? `Reading PDF ${i + 1} of ${pdfAttachments.length}...`
        : 'Reading room details & cost from PDF...',
    )
    const bytes = await resolvePdfAttachmentBytes(
      shot,
      options.localFilesByUrl,
    )
    const lines = await extractLayoutLinesFromPdfBytes(bytes)
    parsedList.push(
      parseHotelBookingPdfLines(lines, { hotelName: options.hotelName }),
    )
  }

  return combineParsedHotelPdfs(parsedList)
}
