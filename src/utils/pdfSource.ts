/**
 * Loads the original bytes of a booking PDF stored in Google Drive so the main app
 * can render it natively (real, selectable text) with pdf.js.
 *
 * Google Drive's download links don't send CORS headers, so a static GitHub Pages
 * site can only fetch an "Anyone with the link" file through the Drive API with a
 * browser API key. That key is published with the itinerary (`pdfViewerApiKey`) and
 * should be restricted in Google Cloud to the Drive API and this site's referrer.
 * Without a key (or if the fetch fails) the viewer falls back to the pre-rendered
 * page images, then to Google Drive's embedded viewer.
 */

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files'

let viewerApiKey = ''
const localPdfFiles = new Map<string, Blob>()
const fetchedPdfBytes = new Map<string, Promise<ArrayBuffer>>()

export function setPdfViewerApiKey(key?: string | null): void {
  viewerApiKey = key?.trim() ?? ''
}

export function getPdfViewerApiKey(): string {
  return viewerApiKey
}

/**
 * Remembers a just-uploaded PDF in memory (Admin Studio) so it opens natively at
 * once, even before a viewer API key is configured.
 */
export function registerLocalPdfFile(fileId: string, file: Blob): void {
  if (fileId.trim()) localPdfFiles.set(fileId.trim(), file)
}

export function canLoadNativePdf(fileId?: string): boolean {
  const id = fileId?.trim()
  return Boolean(id && (localPdfFiles.has(id) || viewerApiKey))
}

async function parseDriveApiError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } }
    if (data?.error?.message) return data.error.message
  } catch {
    // ignore
  }
  return `HTTP ${res.status}`
}

function looksLikePdf(buffer: ArrayBuffer): boolean {
  const head = new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength))
  // "%PDF" may be preceded by a few junk bytes in some generators
  for (let i = 0; i + 3 < head.length; i += 1) {
    if (
      head[i] === 0x25 &&
      head[i + 1] === 0x50 &&
      head[i + 2] === 0x44 &&
      head[i + 3] === 0x46
    ) {
      return true
    }
  }
  return false
}

async function fetchDrivePdfBytes(
  fileId: string,
  apiKey: string,
): Promise<ArrayBuffer> {
  const res = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`,
  )
  if (!res.ok) {
    throw new Error(
      `Could not load the PDF from Google Drive (${await parseDriveApiError(res)}).`,
    )
  }
  const buffer = await res.arrayBuffer()
  if (!looksLikePdf(buffer)) {
    throw new Error('The Google Drive file is not a PDF.')
  }
  return buffer
}

/**
 * Returns a fresh copy of the PDF bytes (pdf.js transfers/detaches the buffer it is
 * given, so every caller gets its own copy of the cached download).
 */
export async function loadPdfBytes(fileId: string): Promise<ArrayBuffer> {
  const id = fileId.trim()
  const local = localPdfFiles.get(id)
  if (local) return local.arrayBuffer()
  if (!viewerApiKey) {
    throw new Error('No Google API key is configured for in-app PDF viewing.')
  }
  const cacheKey = `${id}|${viewerApiKey}`
  let pending = fetchedPdfBytes.get(cacheKey)
  if (!pending) {
    pending = fetchDrivePdfBytes(id, viewerApiKey)
    fetchedPdfBytes.set(cacheKey, pending)
    pending.catch(() => fetchedPdfBytes.delete(cacheKey))
  }
  const buffer = await pending
  return buffer.slice(0)
}

/**
 * Checks a Drive viewer API key. With a sample PDF file ID it reads that file's
 * metadata; otherwise it probes a dummy ID, where "File not found" proves the key
 * is valid and the Drive API is enabled.
 */
export async function testPdfViewerApiKey(
  apiKey: string,
  sampleFileId?: string,
): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim()
  if (!key) return { ok: false, message: 'Enter an API key first.' }
  const probeId = sampleFileId?.trim() || 'hokkaido2027-key-check'
  try {
    const res = await fetch(
      `${DRIVE_FILES_API}/${encodeURIComponent(probeId)}?fields=id,name,mimeType&supportsAllDrives=true&key=${encodeURIComponent(key)}`,
    )
    if (res.ok) {
      const meta = (await res.json()) as { name?: string }
      return {
        ok: true,
        message: `Key works! In-app PDF viewing can read "${meta.name ?? 'your PDF'}" from Google Drive.`,
      }
    }
    const message = await parseDriveApiError(res)
    if (res.status === 404 && !sampleFileId) {
      return {
        ok: true,
        message:
          'Key works with the Google Drive API. Upload a booking PDF to see it in the native viewer.',
      }
    }
    return { ok: false, message: `Google Drive API: ${message}` }
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : 'Could not reach the Google Drive API.',
    }
  }
}
