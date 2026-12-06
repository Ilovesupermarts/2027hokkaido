import type { ItineraryStop, StopPhoto } from '../types/itinerary'

/**
 * Maximum number of header photos allowed per itinerary stop.
 */
export const MAX_STOP_PHOTOS = 8

/**
 * Utilities for resolving, normalizing, and compressing stop header images.
 */
export function resolveStopImageUrl(raw?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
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
  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const normalizedPath = trimmed.replace(/^\/+/, '')
  return `${normalizedBase}${normalizedPath}`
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
