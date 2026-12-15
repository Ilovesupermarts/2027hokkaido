/**
 * Lightweight, zero-dependency PDF 1.4 writer that packs rendered JPEG pages
 * (with optional clickable URI link annotations) into a standards-compliant
 * downloadable PDF binary.
 */

export interface PdfLinkAnnotation {
  /** Top-left X coordinate in PDF points (1 pt = 1/72 inch). */
  x: number
  /** Top-left Y coordinate in PDF points (converted to PDF bottom-left internally). */
  y: number
  width: number
  height: number
  url: string
}

export interface PdfRasterPage {
  jpegBytes: Uint8Array
  widthPx: number
  heightPx: number
  pageWidthPt: number
  pageHeightPt: number
  links?: PdfLinkAnnotation[]
}

export interface BuildPdfOptions {
  title?: string
  creator?: string
}

const textEncoder = new TextEncoder()

function asciiBytes(text: string): Uint8Array {
  return textEncoder.encode(text)
}

function escapePdfAsciiString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[\r\n]/g, ' ')
}

/**
 * Encodes a Unicode string as a PDF UTF-16BE hex string (<FEFF...>) so non-ASCII
 * titles (e.g. Japanese place names or arrows) display cleanly in PDF viewers.
 */
function encodePdfUnicodeHexString(value: string): string {
  let hex = 'FEFF'
  for (let i = 0; i < value.length; i++) {
    hex += value.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')
  }
  return `<${hex}>`
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0
  for (const chunk of chunks) total += chunk.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

export function buildPdfFromJpegPages(
  pages: PdfRasterPage[],
  options: BuildPdfOptions = {},
): Uint8Array {
  if (pages.length === 0) {
    throw new Error('Cannot build a PDF with zero pages.')
  }

  // Reserve object 1 (Catalog) and object 2 (Pages); allocate page/image/stream/annot objects sequentially.
  const objects = new Map<number, Uint8Array>()
  let nextObjId = 3
  const pageObjIds: number[] = []

  for (const page of pages) {
    const imgObjId = nextObjId++
    const contentObjId = nextObjId++
    const annotObjIds: number[] = []

    const validLinks = (page.links ?? []).filter(
      (link) =>
        Boolean(link.url?.trim()) &&
        Number.isFinite(link.x) &&
        Number.isFinite(link.y) &&
        link.width > 0 &&
        link.height > 0,
    )

    for (const link of validLinks) {
      const annotId = nextObjId++
      annotObjIds.push(annotId)
      const llx = link.x
      const lly = page.pageHeightPt - (link.y + link.height)
      const urx = link.x + link.width
      const ury = page.pageHeightPt - link.y
      const uriSafe = escapePdfAsciiString(
        link.url
          .trim()
          .replace(/[^\x21-\x7E]/g, (ch) => encodeURIComponent(ch)),
      )
      objects.set(
        annotId,
        asciiBytes(
          `<< /Type /Annot /Subtype /Link /Rect [${llx.toFixed(2)} ${lly.toFixed(2)} ${urx.toFixed(2)} ${ury.toFixed(2)}] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${uriSafe}) >> >>`,
        ),
      )
    }

    const pageObjId = nextObjId++
    pageObjIds.push(pageObjId)

    const imgHeader = asciiBytes(
      `<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`,
    )
    const imgFooter = asciiBytes('\nendstream')
    objects.set(imgObjId, concatChunks([imgHeader, page.jpegBytes, imgFooter]))

    const contentStream = `q\n${page.pageWidthPt.toFixed(2)} 0 0 ${page.pageHeightPt.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`
    const contentStreamBytes = asciiBytes(contentStream)
    objects.set(
      contentObjId,
      concatChunks([
        asciiBytes(`<< /Length ${contentStreamBytes.length} >>\nstream\n`),
        contentStreamBytes,
        asciiBytes('endstream'),
      ]),
    )

    const annotsClause =
      annotObjIds.length > 0
        ? ` /Annots [${annotObjIds.map((id) => `${id} 0 R`).join(' ')}]`
        : ''

    objects.set(
      pageObjId,
      asciiBytes(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.pageWidthPt.toFixed(2)} ${page.pageHeightPt.toFixed(2)}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R${annotsClause} >>`,
      ),
    )
  }

  const infoObjId = nextObjId++
  const titleHex = encodePdfUnicodeHexString(options.title ?? 'Day Itinerary')
  const creatorSafe = escapePdfAsciiString(
    options.creator ?? 'Hokkaido 2027 Admin Studio',
  )
  objects.set(
    infoObjId,
    asciiBytes(`<< /Title ${titleHex} /Creator (${creatorSafe}) >>`),
  )

  objects.set(1, asciiBytes('<< /Type /Catalog /Pages 2 0 R >>'))
  objects.set(
    2,
    asciiBytes(
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`,
    ),
  )

  const totalObjCount = nextObjId // includes object 0
  const chunks: Uint8Array[] = []
  let byteOffset = 0

  const push = (bytes: Uint8Array) => {
    chunks.push(bytes)
    byteOffset += bytes.length
  }

  // Standard PDF 1.4 header + binary marker comment
  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]))
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  const offsets: number[] = new Array(totalObjCount).fill(0)
  for (let id = 1; id < totalObjCount; id++) {
    const body = objects.get(id)
    if (!body) continue
    offsets[id] = byteOffset
    push(asciiBytes(`${id} 0 obj\n`))
    push(body)
    push(asciiBytes('\nendobj\n'))
  }

  const xrefOffset = byteOffset
  const xrefLines: string[] = [
    'xref\n',
    `0 ${totalObjCount}\n`,
    '0000000000 65535 f \n',
  ]
  for (let id = 1; id < totalObjCount; id++) {
    xrefLines.push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`)
  }
  push(asciiBytes(xrefLines.join('')))

  push(
    asciiBytes(
      `trailer\n<< /Size ${totalObjCount} /Root 1 0 R /Info ${infoObjId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
    ),
  )

  return concatChunks(chunks)
}
