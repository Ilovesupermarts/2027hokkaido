/**
 * Admin-only booking PDF text reader (ONLY import lazily via dynamic `import()`
 * so pdf.js never ships in the initial main-app or admin bundles).
 *
 * Extracts visual reading lines from uploaded (or encrypted Google Drive) PDFs
 * and runs `bookingPdfParser` to detect room types and total cost across 1 or
 * more PDFs.
 */
import type { StopPhoto } from '../types/itinerary'
import {
  combineParsedHotelPdfs,
  parseHotelBookingPdfLines,
  type CombinedPdfBookingResult,
  type ParsedSinglePdfBooking,
} from './bookingPdfParser'
import { extractGoogleDriveFileId } from './googleDrive'
import { getDocument } from './pdfjs'
import { loadPdfBytes } from './pdfSource'

interface PositionedTextSpan {
  x: number
  y: number
  width: number
  str: string
}

interface TextLineBucket {
  y: number
  spans: PositionedTextSpan[]
}

const MAX_READ_PAGES = 15
const LINE_Y_TOLERANCE = 3

function groupTextItemsIntoLines(
  items: readonly unknown[],
): string[] {
  const buckets: TextLineBucket[] = []

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as {
      str?: unknown
      transform?: unknown
      width?: unknown
    }
    if (typeof item.str !== 'string') continue
    const text = item.str
    if (!text.trim()) continue
    const tr = Array.isArray(item.transform) ? item.transform : null
    const x = tr && typeof tr[4] === 'number' ? tr[4] : 0
    const y = tr && typeof tr[5] === 'number' ? tr[5] : 0
    const width = typeof item.width === 'number' ? item.width : 0

    let bucket = buckets.find((b) => Math.abs(b.y - y) <= LINE_Y_TOLERANCE)
    if (!bucket) {
      bucket = { y, spans: [] }
      buckets.push(bucket)
    }
    bucket.spans.push({ x, y, width, str: text })
  }

  // PDF Y increases upward, so sort lines top-to-bottom (descending Y)
  buckets.sort((a, b) => b.y - a.y)

  const lines: string[] = []
  for (const bucket of buckets) {
    bucket.spans.sort((a, b) => a.x - b.x)
    let line = ''
    let prevEnd = -Infinity
    for (const span of bucket.spans) {
      const gap = span.x - prevEnd
      if (line.length > 0) {
        const needsSpace =
          gap > 2 && !line.endsWith(' ') && !span.str.startsWith(' ')
        if (needsSpace) line += ' '
      }
      line += span.str
      prevEnd = span.x + Math.max(0, span.width)
    }
    const trimmed = line.trim()
    if (trimmed) lines.push(trimmed)
  }

  return lines
}

export async function extractTextLinesFromPdfBytes(
  bytes: ArrayBuffer | Uint8Array,
  maxPages = MAX_READ_PAGES,
): Promise<string[]> {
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
    const allLines: string[] = []
    for (let pageNum = 1; pageNum <= pageLimit; pageNum += 1) {
      const page = await pdf.getPage(pageNum)
      const content = await page.getTextContent()
      allLines.push(...groupTextItemsIntoLines(content.items))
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
    const lines = await extractTextLinesFromPdfBytes(bytes)
    parsedList.push(parseHotelBookingPdfLines(lines))
  }

  return combineParsedHotelPdfs(parsedList)
}
