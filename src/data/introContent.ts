import { useEffect, useState } from 'react'

export interface IntroPhoto {
  id: string
  filename: string
  src: string
}

export interface IntroTextContent {
  title: string
  subtext: string
  descriptionParagraphs: string[]
}

export const FIRST_INTRO_IMAGE_FILENAME = '1796258169157.jpg'

export const DEFAULT_INTRO_TITLE = '7D6N HOKKAIDO\nSUMMER SPLENDOUR'

export const DEFAULT_INTRO_SUBTEXT =
  'Bullet Train Adventure, Sweet Cherry Harvest, Rolling Flower Hills & Gourmet Delights'

export const DEFAULT_INTRO_DESCRIPTION =
  'Experience the magic of Hokkaido in early summer, when the air is crisp and cool, the flower hills burst into vibrant colour, and the island’s famous fruits and seafood are at their sweetest. Thoughtfully crafted for unhurried enjoyment, this one-way private road journey takes you seamlessly from the historic port of Hakodate to the storybook flower fields of Furano and Biei—complete with a relaxing 2-night stay in Furano, flat scenic walks, effortless sightseeing rides, and unforgettable local feasts at every stop.'

const imageModules = import.meta.glob(
  '/Image/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}',
  {
    eager: true,
    import: 'default',
  },
) as Record<string, string>

function extractFilename(filePath: string): string {
  const parts = filePath.split('/')
  return parts[parts.length - 1] ?? filePath
}

export const INTRO_PHOTOS: IntroPhoto[] = Object.entries(imageModules)
  .map(([filePath, src]) => {
    const filename = extractFilename(filePath)
    return {
      id: filename,
      filename,
      src,
    }
  })
  .sort((a, b) => {
    const aFirst =
      a.filename.toLowerCase() === FIRST_INTRO_IMAGE_FILENAME.toLowerCase()
    const bFirst =
      b.filename.toLowerCase() === FIRST_INTRO_IMAGE_FILENAME.toLowerCase()
    if (aFirst && !bFirst) return -1
    if (bFirst && !aFirst) return 1
    return a.filename.localeCompare(b.filename, undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  })

function stripBomAndNormalize(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
}

export function parseIntroTitle(raw: string): string {
  const cleaned = stripBomAndNormalize(raw)
  if (!cleaned) return DEFAULT_INTRO_TITLE
  const lines = cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.length > 0 ? lines.join('\n') : DEFAULT_INTRO_TITLE
}

export function parseIntroSubtext(raw: string): {
  subtext: string
  descriptionParagraphs: string[]
} {
  const cleaned = stripBomAndNormalize(raw)
  if (!cleaned) {
    return {
      subtext: DEFAULT_INTRO_SUBTEXT,
      descriptionParagraphs: [DEFAULT_INTRO_DESCRIPTION],
    }
  }

  // Prefer blank-line separated blocks; fall back to single-line separation
  const blocks = cleaned
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean)

  if (blocks.length >= 2) {
    return {
      subtext: blocks[0],
      descriptionParagraphs: blocks.slice(1),
    }
  }

  const lines = cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length >= 2) {
    return {
      subtext: lines[0],
      descriptionParagraphs: [lines.slice(1).join(' ')],
    }
  }

  return {
    subtext: lines[0] || DEFAULT_INTRO_SUBTEXT,
    descriptionParagraphs: [],
  }
}

const DEFAULT_CONTENT: IntroTextContent = {
  title: DEFAULT_INTRO_TITLE,
  subtext: DEFAULT_INTRO_SUBTEXT,
  descriptionParagraphs: [DEFAULT_INTRO_DESCRIPTION],
}

export function useIntroContent(): IntroTextContent {
  const [content, setContent] = useState<IntroTextContent>(DEFAULT_CONTENT)

  useEffect(() => {
    const controller = new AbortController()
    const base = import.meta.env.BASE_URL || '/'
    const titleUrl = `${base}intro-title.txt`
    const subtextUrl = `${base}intro-subtext.txt`

    const loadExternalText = async () => {
      const [titleResult, subtextResult] = await Promise.allSettled([
        fetch(titleUrl, { cache: 'no-cache', signal: controller.signal }).then(
          async (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            return res.text()
          },
        ),
        fetch(subtextUrl, {
          cache: 'no-cache',
          signal: controller.signal,
        }).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          return res.text()
        }),
      ])

      if (controller.signal.aborted) return

      const nextTitle =
        titleResult.status === 'fulfilled'
          ? parseIntroTitle(titleResult.value)
          : DEFAULT_INTRO_TITLE

      const parsedSub =
        subtextResult.status === 'fulfilled'
          ? parseIntroSubtext(subtextResult.value)
          : {
              subtext: DEFAULT_INTRO_SUBTEXT,
              descriptionParagraphs: [DEFAULT_INTRO_DESCRIPTION],
            }

      setContent({
        title: nextTitle,
        subtext: parsedSub.subtext,
        descriptionParagraphs: parsedSub.descriptionParagraphs,
      })
    }

    void loadExternalText()

    return () => {
      controller.abort()
    }
  }, [])

  return content
}
