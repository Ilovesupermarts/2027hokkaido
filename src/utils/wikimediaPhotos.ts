/**
 * Wikimedia Commons photo search helper (free, CORS-enabled, paginated).
 * Lets Admin Studio browse dozens of real landmark photos for any stop
 * without an API key and with genuine "Load More" pagination.
 */

export interface WikimediaPhoto {
  pageId: number
  title: string
  thumbUrl: string
  fullUrl: string
  width: number
  height: number
  authorName?: string
  isLandscape: boolean
}

export interface WikimediaPhotosResult {
  query: string
  photos: WikimediaPhoto[]
  nextOffset: number | null
  error?: string
}

function stripHtmlTags(raw?: string): string {
  if (!raw) return ''
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export async function searchWikimediaPhotos(
  query: string,
  options: {
    offset?: number
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<WikimediaPhotosResult> {
  const cleanQuery = query.trim()
  if (cleanQuery.length < 2) {
    return {
      query: cleanQuery,
      photos: [],
      nextOffset: null,
      error: 'Enter a place name to search Wikimedia Commons photos.',
    }
  }

  const limit = options.limit ?? 12
  const offset = options.offset ?? 0

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: cleanQuery,
    gsrnamespace: '6',
    gsrlimit: String(limit),
    gsroffset: String(offset),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1200',
    format: 'json',
    origin: '*',
  })

  try {
    const res = await fetch(
      `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
      {
        method: 'GET',
        signal: options.signal,
      },
    )

    if (!res.ok) {
      return {
        query: cleanQuery,
        photos: [],
        nextOffset: null,
        error: `Wikimedia Commons returned HTTP ${res.status}.`,
      }
    }

    const data = (await res.json()) as {
      continue?: { gsroffset?: number }
      query?: {
        pages?: Record<
          string,
          {
            pageid?: number
            title?: string
            index?: number
            imageinfo?: {
              url?: string
              thumburl?: string
              width?: number
              height?: number
              mime?: string
              extmetadata?: {
                Artist?: { value?: string }
              }
            }[]
          }
        >
      }
    }

    const pages = Object.values(data.query?.pages ?? []).sort(
      (a, b) => (a.index ?? 999) - (b.index ?? 999),
    )

    const photos: WikimediaPhoto[] = []
    for (const p of pages) {
      const info = p.imageinfo?.[0]
      if (!info) continue
      const mime = (info.mime ?? '').toLowerCase()
      if (
        mime !== 'image/jpeg' &&
        mime !== 'image/png' &&
        mime !== 'image/webp'
      ) {
        continue
      }
      const width = info.width ?? 0
      const height = info.height ?? 0
      if (width < 400 || height < 250) continue

      const thumbUrl = info.thumburl?.trim() || info.url?.trim() || ''
      const fullUrl = info.url?.trim() || thumbUrl
      if (!thumbUrl) continue

      const rawAuthor = stripHtmlTags(info.extmetadata?.Artist?.value)
      const authorName =
        rawAuthor && rawAuthor.length <= 48 ? rawAuthor : undefined

      photos.push({
        pageId: p.pageid ?? photos.length,
        title: (p.title ?? '').replace(/^File:/i, '').trim(),
        thumbUrl,
        fullUrl,
        width,
        height,
        authorName,
        isLandscape: width >= height,
      })
    }

    const nextOffset =
      typeof data.continue?.gsroffset === 'number'
        ? data.continue.gsroffset
        : null

    return {
      query: cleanQuery,
      photos,
      nextOffset,
      ...(photos.length === 0 && offset === 0
        ? {
            error: `No photos found on Wikimedia Commons for "${cleanQuery}". Try a shorter or Japanese name.`,
          }
        : {}),
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { query: cleanQuery, photos: [], nextOffset: null }
    }
    return {
      query: cleanQuery,
      photos: [],
      nextOffset: null,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to search Wikimedia Commons.',
    }
  }
}
