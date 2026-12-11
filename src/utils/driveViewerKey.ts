/**
 * The published "Drive viewer key" (`ItineraryBundle.pdfViewerApiKey`): a browser
 * Google API key restricted to the Google Drive API + this site's referrer. The
 * main app needs it to download locked booking files (and native PDFs) from
 * Google Drive, because Drive's plain download links don't allow CORS.
 */

let viewerApiKey = ''

export function setDriveViewerApiKey(key?: string | null): void {
  viewerApiKey = key?.trim() ?? ''
}

export function getDriveViewerApiKey(): string {
  return viewerApiKey
}

export const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files'

export async function parseDriveApiError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } }
    if (data?.error?.message) return data.error.message
  } catch {
    // ignore
  }
  return `HTTP ${res.status}`
}
