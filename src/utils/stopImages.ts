import type {
  AccommodationInfo,
  ItineraryBundle,
  ItineraryStop,
  OptionalVisit,
  StopPhoto,
} from '../types/itinerary'
import {
  buildGoogleDriveFallbackUrl,
  extractGoogleDriveFileId,
  extractGoogleDriveImageWidth,
} from './googleDrive'

/**
 * Maximum number of header photos allowed per itinerary stop or accommodation.
 */
export const MAX_STOP_PHOTOS = 8

/**
 * Maximum number of booking confirmation screenshots allowed per booking.
 */
export const MAX_BOOKING_SCREENSHOTS = 6

/**
 * Maximum number of rendered pages kept per booking PDF attachment.
 */
export const MAX_PDF_PAGES = 15

const DEFAULT_REPO_OWNER = 'Ilovesupermarts'
const DEFAULT_REPO_NAME = '2027hokkaido'
const DEFAULT_REPO_BRANCH = 'main'
const GITHUB_CFG_STORAGE_KEY = 'hokkaido2027_github_publish_cfg_v1'

const localStopPhotoPreviewCache = new Map<string, string>()

function normalizeRelativePhotoPath(raw: string): string {
  return raw.trim().replace(/^\/+/, '')
}

function getConfiguredRepoInfo(): {
  owner: string
  repo: string
  branch: string
} {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(GITHUB_CFG_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          owner?: string
          repo?: string
          branch?: string
        }
        return {
          owner: parsed.owner?.trim() || DEFAULT_REPO_OWNER,
          repo: parsed.repo?.trim() || DEFAULT_REPO_NAME,
          branch: parsed.branch?.trim() || DEFAULT_REPO_BRANCH,
        }
      }
    }
  } catch {
    // ignore storage read errors
  }
  return {
    owner: DEFAULT_REPO_OWNER,
    repo: DEFAULT_REPO_NAME,
    branch: DEFAULT_REPO_BRANCH,
  }
}

/**
 * Caches a newly uploaded photo's local data URL against its repo-relative path
 * or Google Drive URL so Admin Studio renders it instantly without waiting for
 * CDN/Pages propagation.
 */
export function registerStopPhotoPreview(
  relativePathOrUrl: string,
  dataUrl: string,
): void {
  const trimmed = relativePathOrUrl.trim()
  const key = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : normalizeRelativePhotoPath(trimmed)
  if (key && dataUrl.trim()) {
    localStopPhotoPreviewCache.set(key, dataUrl.trim())
  }
}

/**
 * Utilities for resolving, normalizing, and compressing stop header images.
 */
export function resolveStopImageUrl(raw?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  const cachedDirect = localStopPhotoPreviewCache.get(trimmed)
  if (cachedDirect) {
    return cachedDirect
  }
  if (
    /^(?:https?:\/\/|data:image\/(?:jpeg|jpg|png|webp|avif);base64,|blob:)/i.test(
      trimmed,
    )
  ) {
    return trimmed
  }
  // Reject javascript: or other unsafe schemes
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null
  }
  const normalizedPath = normalizeRelativePhotoPath(trimmed)
  const cachedPreview = localStopPhotoPreviewCache.get(normalizedPath)
  if (cachedPreview) {
    return cachedPreview
  }
  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  return `${normalizedBase}${normalizedPath}`
}

/**
 * Returns an automatic fallback URL for:
 * - Google Drive unlisted images (falls back to lh3.googleusercontent.com/d/<ID>=w1600)
 * - Repo-relative stop-photos/* assets (falls back to raw.githubusercontent.com)
 */
export function getStopImageFallbackUrl(raw?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  const driveFileId = extractGoogleDriveFileId(trimmed)
  if (driveFileId) {
    const fallback = buildGoogleDriveFallbackUrl(
      driveFileId,
      extractGoogleDriveImageWidth(trimmed) ?? undefined,
    )
    return fallback !== trimmed ? fallback : null
  }
  if (
    /^(?:https?:\/\/|data:|blob:|[a-z][a-z0-9+.-]*:)/i.test(trimmed)
  ) {
    return null
  }
  const normalizedPath = normalizeRelativePhotoPath(trimmed)
  if (!normalizedPath) return null
  const { owner, repo, branch } = getConfiguredRepoInfo()
  const encodedPath = normalizedPath
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/public/${encodedPath}`
}

export function isDataImageUri(raw?: string): boolean {
  return Boolean(
    raw && /^data:image\/(?:jpeg|jpg|png|webp|avif);base64,/i.test(raw.trim()),
  )
}

/**
 * Cleans, deduplicates, and caps a list of StopPhoto entries at MAX_STOP_PHOTOS (8).
 */
export function normalizeStopPhotos(
  photos: StopPhoto[] | undefined | null,
  fallbackAlt?: string,
): StopPhoto[] {
  if (!Array.isArray(photos) || photos.length === 0) return []
  const seen = new Set<string>()
  const cleaned: StopPhoto[] = []

  for (const item of photos) {
    const url = item?.url?.trim()
    if (!url || seen.has(url)) continue
    if (!resolveStopImageUrl(url)) continue
    seen.add(url)
    const alt = item.alt?.trim() || fallbackAlt?.trim() || undefined
    const attribution = item.attribution?.trim() || undefined
    cleaned.push({
      url,
      ...(alt ? { alt } : {}),
      ...(attribution ? { attribution } : {}),
    })
    if (cleaned.length >= MAX_STOP_PHOTOS) break
  }

  return cleaned
}

/**
 * Returns the normalized list of up to 8 header photos for a stop,
 * falling back seamlessly to the legacy single `headerImage` field.
 */
export function getStopPhotos(
  stop: Pick<
    ItineraryStop,
    | 'headerPhotos'
    | 'headerImage'
    | 'headerImageAlt'
    | 'headerImageAttribution'
    | 'title'
  >,
): StopPhoto[] {
  if (Array.isArray(stop.headerPhotos) && stop.headerPhotos.length > 0) {
    const normalized = normalizeStopPhotos(stop.headerPhotos, stop.title)
    if (normalized.length > 0) return normalized
  }
  const legacyUrl = stop.headerImage?.trim()
  if (legacyUrl && resolveStopImageUrl(legacyUrl)) {
    return [
      {
        url: legacyUrl,
        ...(stop.headerImageAlt?.trim()
          ? { alt: stop.headerImageAlt.trim() }
          : stop.title?.trim()
            ? { alt: stop.title.trim() }
            : {}),
        ...(stop.headerImageAttribution?.trim()
          ? { attribution: stop.headerImageAttribution.trim() }
          : {}),
      },
    ]
  }
  return []
}

/**
 * Returns the normalized list of up to 8 header photos for an accommodation.
 */
export function getAccommodationPhotos(
  acc: Pick<
    AccommodationInfo,
    | 'headerPhotos'
    | 'headerImage'
    | 'headerImageAlt'
    | 'headerImageAttribution'
    | 'name'
  >,
): StopPhoto[] {
  return getStopPhotos({
    headerPhotos: acc.headerPhotos,
    headerImage: acc.headerImage,
    headerImageAlt: acc.headerImageAlt,
    headerImageAttribution: acc.headerImageAttribution,
    title: acc.name,
  })
}

/**
 * Returns the normalized list of up to 8 header photos for an optional visit.
 */
export function getOptionalVisitPhotos(
  visit: Pick<
    OptionalVisit,
    | 'headerPhotos'
    | 'headerImage'
    | 'headerImageAlt'
    | 'headerImageAttribution'
    | 'title'
  >,
): StopPhoto[] {
  return getStopPhotos(visit)
}

/**
 * Returns the normalized list of up to 6 booking confirmation screenshots.
 */
export function getBookingScreenshots(
  screenshots: StopPhoto[] | undefined | null,
  fallbackAlt?: string,
): StopPhoto[] {
  if (!Array.isArray(screenshots) || screenshots.length === 0) return []
  const seen = new Set<string>()
  const cleaned: StopPhoto[] = []

  for (const item of screenshots) {
    const url = item?.url?.trim()
    if (!url || seen.has(url)) continue
    if (!resolveStopImageUrl(url)) continue
    seen.add(url)
    const alt = item.alt?.trim() || fallbackAlt?.trim() || undefined
    const attribution = item.attribution?.trim() || undefined
    const isPdf = item.kind === 'pdf'
    const pdfPages = isPdf
      ? (Array.isArray(item.pdfPages) ? item.pdfPages : [])
          .map((p) => (typeof p === 'string' ? p.trim() : ''))
          .filter((p) => Boolean(p && resolveStopImageUrl(p)))
          .slice(0, MAX_PDF_PAGES)
      : []
    const fileName = isPdf ? item.fileName?.trim() || undefined : undefined
    const encrypted = item.encrypted === true
    const mimeType = encrypted ? item.mimeType?.trim() || undefined : undefined
    cleaned.push({
      url,
      ...(alt ? { alt } : {}),
      ...(attribution ? { attribution } : {}),
      ...(isPdf ? { kind: 'pdf' as const } : {}),
      ...(pdfPages.length > 0 ? { pdfPages } : {}),
      ...(fileName ? { fileName } : {}),
      ...(encrypted ? { encrypted: true } : {}),
      ...(mimeType ? { mimeType } : {}),
    })
    if (cleaned.length >= MAX_BOOKING_SCREENSHOTS) break
  }

  return cleaned
}

export function isPdfBookingAttachment(shot: StopPhoto): boolean {
  return shot.kind === 'pdf'
}

/**
 * True when a booking attachment (screenshot, or any rendered PDF page) is still a
 * local-only `data:image/...` URI that has not been uploaded to Google Drive yet.
 */
export function isLocalOnlyBookingAttachment(shot: StopPhoto): boolean {
  return (
    isDataImageUri(shot.url) ||
    (shot.pdfPages ?? []).some((page) => isDataImageUri(page))
  )
}

/**
 * True when a booking attachment is NOT locked with the family passcode key
 * (a plaintext Drive file anyone with the link could open, or a local data URI).
 */
export function isUnencryptedBookingAttachment(shot: StopPhoto): boolean {
  return shot.encrypted !== true || isLocalOnlyBookingAttachment(shot)
}

/**
 * Counts all photos and booking screenshots across stops, accommodations,
 * car rentals, and shinkansen bookings in a bundle.
 */
export function countBundlePhotos(bundle: ItineraryBundle): number {
  const stopPhotos = bundle.days.reduce(
    (sum, d) =>
      sum + d.stops.reduce((s, stop) => s + getStopPhotos(stop).length, 0),
    0,
  )
  const accPhotos = (bundle.accommodations ?? []).reduce(
    (sum, acc) =>
      sum +
      getAccommodationPhotos(acc).length +
      getBookingScreenshots(acc.bookingScreenshots, acc.name).length,
    0,
  )
  const carScreenshots = (bundle.carRentals ?? []).reduce(
    (sum, car) =>
      sum + getBookingScreenshots(car.screenshots, car.company).length,
    0,
  )
  const shinkansenScreenshots = (bundle.shinkansenBookings ?? []).reduce(
    (sum, train) =>
      sum + getBookingScreenshots(train.screenshots, train.trainName).length,
    0,
  )
  const optionalVisitPhotos = (bundle.optionalVisits ?? []).reduce(
    (sum, visit) => sum + getOptionalVisitPhotos(visit).length,
    0,
  )
  return (
    stopPhotos +
    accPhotos +
    carScreenshots +
    shinkansenScreenshots +
    optionalVisitPhotos
  )
}

/**
 * Builds the synced header photo fields (`headerPhotos` + legacy `headerImage*` cover mirror)
 * to spread onto an `ItineraryStop`.
 */
export function buildStopPhotoFields(
  photos: StopPhoto[],
  fallbackAlt?: string,
): Pick<
  ItineraryStop,
  'headerPhotos' | 'headerImage' | 'headerImageAlt' | 'headerImageAttribution'
> {
  const normalized = normalizeStopPhotos(photos, fallbackAlt)
  const cover = normalized[0]
  if (!cover) {
    return {
      headerPhotos: undefined,
      headerImage: undefined,
      headerImageAlt: undefined,
      headerImageAttribution: undefined,
    }
  }
  return {
    headerPhotos: normalized,
    headerImage: cover.url,
    headerImageAlt: cover.alt || fallbackAlt?.trim() || undefined,
    headerImageAttribution: cover.attribution,
  }
}

export function sanitizeStopPhotoFilename(
  stopId: string,
  title?: string,
  photoIndex?: number,
): string {
  const baseId = stopId
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const slugTitle = (title ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  const suffix =
    typeof photoIndex === 'number' && photoIndex > 0
      ? `-${photoIndex + 1}`
      : ''
  const stem = [baseId || 'stop', slugTitle].filter(Boolean).join('-')
  return `${stem}${suffix}.jpg`
}

export function buildStopPhotoRelativePath(
  stopId: string,
  title?: string,
  photoIndex?: number,
): string {
  return `stop-photos/${sanitizeStopPhotoFilename(stopId, title, photoIndex)}`
}

export function buildBookingScreenshotRelativePath(
  bookingId: string,
  label?: string,
  photoIndex?: number,
): string {
  return `booking-screenshots/${sanitizeStopPhotoFilename(bookingId, label, photoIndex)}`
}

export function extractDataUrlBase64(dataUrl: string): {
  mime: string
  base64: string
} | null {
  const match = dataUrl
    .trim()
    .match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i)
  if (!match) return null
  return {
    mime: match[1].toLowerCase(),
    base64: match[2].replace(/\s+/g, ''),
  }
}

function drawImageToJpegDataUrl(
  img: HTMLImageElement,
  maxWidth: number,
  quality: number,
): string | null {
  const naturalW = img.naturalWidth || img.width
  const naturalH = img.naturalHeight || img.height
  if (!naturalW || !naturalH) return null

  const scale = naturalW > maxWidth ? maxWidth / naturalW : 1
  const targetW = Math.max(1, Math.round(naturalW * scale))
  const targetH = Math.max(1, Math.round(naturalH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = '#f4f1ea'
  ctx.fillRect(0, 0, targetW, targetH)
  ctx.drawImage(img, 0, 0, targetW, targetH)

  try {
    return canvas.toDataURL('image/jpeg', quality)
  } catch {
    return null
  }
}

/**
 * Fetches an external image URL (such as lh3.googleusercontent.com from Google Places)
 * with CORS enabled and compresses it into a compact JPEG data URL so it previews
 * immediately and can be committed cleanly to public/stop-photos/ on GitHub Publish.
 * Returns null if CORS prevents canvas export.
 */
export async function compressImageUrlToJpegDataUrl(
  imageUrl: string,
  options: { maxWidth?: number; quality?: number } = {},
): Promise<string | null> {
  const maxWidth = options.maxWidth ?? 960
  const quality = options.quality ?? 0.8

  return new Promise<string | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.decoding = 'async'
    img.onload = () => {
      resolve(drawImageToJpegDataUrl(img, maxWidth, quality))
    }
    img.onerror = () => resolve(null)
    img.src = imageUrl
  })
}

/**
 * Reads a user-selected local image File and compresses it into a compact JPEG data URL.
 */
export async function compressFileToJpegDataUrl(
  file: File,
  options: { maxWidth?: number; quality?: number } = {},
): Promise<string> {
  const maxWidth = options.maxWidth ?? 1200
  const quality = options.quality ?? 0.82

  const objectUrl = URL.createObjectURL(file)
  try {
    const result = await new Promise<string | null>((resolve) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => {
        resolve(drawImageToJpegDataUrl(img, maxWidth, quality))
      }
      img.onerror = () => resolve(null)
      img.src = objectUrl
    })
    if (!result) {
      throw new Error('Could not decode the selected image file.')
    }
    return result
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
