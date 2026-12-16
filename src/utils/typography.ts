import { sanitizeRichTextHtml } from './sanitizeHtml'

const WORD_JOINER = '\u2060'
const NBSP = '\u00A0'

const CJK_CHAR_RE =
  /[\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/
const ZERO_WIDTH_RE = /[\u2060\u200B\uFEFF]/g

const BLOCK_TAGS = new Set([
  'p',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
])

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])

export type OrphanPreventionMode = 'title' | 'body'

export interface FormatNoOrphansOptions {
  mode?: OrphanPreventionMode
}

/**
 * Estimates visual character width where full-width CJK glyphs count as ~1.8
 * Latin characters and zero-width joiners count as 0.
 */
function visualLength(text: string): number {
  const clean = text.replace(ZERO_WIDTH_RE, '')
  let width = 0
  for (const ch of clean) {
    width += CJK_CHAR_RE.test(ch) ? 1.8 : 1
  }
  return Math.ceil(width)
}

function isUrlLike(token: string): boolean {
  const stripped = token.replace(ZERO_WIDTH_RE, '')
  if (/^(https?:\/\/|www\.|mailto:)/i.test(stripped)) return true
  if (/@[a-z0-9.-]+\.[a-z]{2,}/i.test(stripped)) return true
  // Avoid gluing long slash-delimited URL paths
  if ((stripped.match(/\//g)?.length ?? 0) >= 2 && stripped.length > 16) {
    return true
  }
  return false
}

/**
 * Protects intra-word hyphens (e.g. "Shikisai-no-oka", "4-seater", "15-minute")
 * and compact en-dash ranges (e.g. "18–26", "14°C–21°C") from breaking mid-word
 * using Unicode Word Joiner (U+2060), preserving native font hyphen glyphs.
 */
function protectHyphenatedTokens(text: string): string {
  return text.replace(/\S+[-–]\S+/g, (rawToken) => {
    const token = rawToken.replace(/\u2060/g, '')
    if (isUrlLike(token)) return rawToken

    // For normal-length hyphenated compounds, keep the entire token unbroken.
    if (visualLength(token) <= 24) {
      return token.replace(
        /(?<![\s\u2060\-–])([-–])(?![\s\u2060\-–])/g,
        `${WORD_JOINER}$1${WORD_JOINER}`,
      )
    }

    // For unusually long hyphenated tokens, protect short segments (<= 5 chars)
    // so short prefixes/suffixes like "-oka" or "-in" can never be orphaned.
    const parts = token.split(/([-–])/)
    if (parts.length < 3) return token
    let out = parts[0]
    for (let i = 1; i < parts.length - 1; i += 2) {
      const dash = parts[i]
      const prevSeg = parts[i - 1]
      const nextSeg = parts[i + 1]
      const shouldBind =
        visualLength(prevSeg) <= 5 || visualLength(nextSeg) <= 5
      out += shouldBind
        ? `${WORD_JOINER}${dash}${WORD_JOINER}${nextSeg}`
        : `${dash}${nextSeg}`
    }
    return out
  })
}

/**
 * Prevents single CJK characters from being orphaned at the start or end of a
 * CJK run (e.g. "(カンパーナ六花亭)" -> never orphans "亭)").
 */
function protectCjkEdges(text: string): string {
  return text.replace(
    /([\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3005\u30FC]{2,})([)）」】』》〉。、！？.,!?:;]*)/g,
    (_match, run: string, trailingPunct: string) => {
      const chars = Array.from(run)
      if (chars.length <= 3) {
        return chars.join(WORD_JOINER) + trailingPunct
      }
      // Bind first 2 and last 2 characters of longer CJK runs so neither end
      // can leave a single orphaned glyph while keeping mid-run wrapping smooth.
      const start = `${chars[0]}${WORD_JOINER}${chars[1]}`
      const middle = chars.slice(2, -2).join('')
      const end = `${chars[chars.length - 2]}${WORD_JOINER}${chars[chars.length - 1]}`
      return `${start}${middle}${end}${trailingPunct}`
    },
  )
}

/**
 * Applies inline orphan-prevention rules (hyphens, dashes, units, hanging
 * single-letter words, and CJK edges) without binding the final two words.
 */
function applyInlineOrphanRules(text: string): string {
  if (!text) return ''

  // Strip any pre-existing word joiners so formatting is idempotent
  let result = text.replace(/\u2060/g, '')

  // 1. Protect hyphenated compounds and compact en-dash ranges
  result = protectHyphenatedTokens(result)

  // 2. Prevent unspaced em-dash from starting a new line (allow break after —)
  result = result.replace(/(?<=[^\s\u2060])—(?=[^\s])/g, `${WORD_JOINER}—`)

  // 3. Keep spaced dashes and middle dots attached to the preceding word
  result = result.replace(/(?<=\S) ([—–·]) (?=\S)/g, `${NBSP}$1 `)

  // 4. Keep compact number + unit/time/date pairs together (e.g. "15 min", "07:45 AM", "18 Jun")
  result = result.replace(
    /\b(\d+(?:[.:–\u2060-]+\d+)?\+?)\s+(AM|PM|am|pm|min|mins|hr|hrs|km|m|N|Day|Days|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g,
    `$1${NBSP}$2`,
  )

  // 5. Keep short prefixes/designators attached to their following name/number
  result = result.replace(
    /\b(Mt\.|St\.|Dr\.|No\.|JR|Day|Terminal|Platform)\s+([A-Za-z0-9]{1,10})\b/g,
    `$1${NBSP}$2`,
  )

  // 6. Keep standalone ampersand attached to a short/medium following word (e.g. "Furano & Biei")
  result = result.replace(
    /(^| )& ([^\s]+)/gu,
    (match, lead: string, nextWord: string) =>
      !isUrlLike(nextWord) && visualLength(nextWord) <= 12
        ? `${lead}&${NBSP}${nextWord}`
        : match,
  )

  // 7. Prevent hanging single-letter words ("a", "I") at the end of a line
  result = result.replace(
    /(^|[\s(["“‘])([aAI]) (\S+)/g,
    (match, lead: string, single: string, nextWord: string) => {
      if (isUrlLike(nextWord) || visualLength(nextWord) > 14) {
        return match
      }
      return `${lead}${single}${NBSP}${nextWord}`
    },
  )

  // 8. Prevent single orphaned CJK characters at run boundaries
  result = protectCjkEdges(result)

  return result
}

function getMaxJoinWidth(mode: OrphanPreventionMode): number {
  return mode === 'title' ? 20 : 22
}

const TINY_ORPHAN_MAX_WIDTH = 26
const SKIP_TAGS = new Set(['code', 'pre', 'kbd', 'script', 'style'])

function canBindTrailingWords(
  prevToken: string,
  lastToken: string,
  mode: OrphanPreventionMode,
): boolean {
  if (!prevToken || !lastToken) return false
  if (isUrlLike(prevToken) || isUrlLike(lastToken)) return false
  const lastLen = visualLength(lastToken)
  const combined = visualLength(prevToken) + 1 + lastLen
  const maxWidth = getMaxJoinWidth(mode)
  return (
    combined <= maxWidth || (lastLen <= 4 && combined <= TINY_ORPHAN_MAX_WIDTH)
  )
}

/**
 * Joins the trailing words of a single line with NBSP when safe, preventing
 * single short words or trailing characters from sitting alone on the last line.
 */
function protectTrailingLineOrphan(
  line: string,
  mode: OrphanPreventionMode,
): string {
  const match = line.match(/^([\s\S]*?)(\s*)$/)
  if (!match) return line
  const core = match[1]
  const trailingWs = match[2]
  if (!core) return line

  const tokens = core.split(' ')
  if (tokens.length < 2) return line

  const last = tokens[tokens.length - 1]
  const prev = tokens[tokens.length - 2]

  if (!canBindTrailingWords(prev, last, mode)) {
    return line
  }

  let joinedTail = `${prev}${NBSP}${last}`
  tokens.splice(tokens.length - 2, 2, joinedTail)

  // If the joined tail is still very short (e.g. "of 2", "a stick."), pull one
  // more word when it stays comfortably within the max width.
  if (tokens.length >= 2 && visualLength(joinedTail) <= 8) {
    const prevPrev = tokens[tokens.length - 2]
    if (
      prevPrev &&
      !prevPrev.includes(NBSP) &&
      !isUrlLike(prevPrev) &&
      visualLength(prevPrev) + 1 + visualLength(joinedTail) <=
        getMaxJoinWidth(mode)
    ) {
      joinedTail = `${prevPrev}${NBSP}${joinedTail}`
      tokens.splice(tokens.length - 2, 2, joinedTail)
    }
  }

  return tokens.join(' ') + trailingWs
}

/**
 * Formats display text to prevent orphaned characters, split hyphenated words
 * (such as "Shikisai-no-" / "oka"), and awkward trailing single-word orphans.
 * Intended strictly for render-time display so underlying editable data stays clean.
 */
export function formatNoOrphans(
  text: string | undefined | null,
  options: FormatNoOrphansOptions = {},
): string {
  if (!text) return ''
  const mode: OrphanPreventionMode = options.mode ?? 'body'

  return text
    .split('\n')
    .map((line) => protectTrailingLineOrphan(applyInlineOrphanRules(line), mode))
    .join('\n')
}

function isInsideUrlLink(textNode: Text): boolean {
  let cur: Node | null = textNode.parentNode
  while (cur) {
    if (
      cur.nodeType === Node.ELEMENT_NODE &&
      (cur as Element).tagName.toLowerCase() === 'a'
    ) {
      const content = (cur.textContent ?? '').trim()
      return isUrlLike(content)
    }
    cur = cur.parentNode
  }
  return false
}

function replaceCharInMappedText(
  charMap: { node: Text; offset: number }[],
  globalIdx: number,
  replacement: string,
): void {
  const target = charMap[globalIdx]
  if (!target || isInsideUrlLink(target.node)) return
  const val = target.node.nodeValue ?? ''
  if (val[target.offset] === ' ') {
    target.node.nodeValue =
      val.slice(0, target.offset) + replacement + val.slice(target.offset + 1)
  }
}

function flushInlineSegment(
  textNodes: Text[],
  mode: OrphanPreventionMode,
): void {
  if (textNodes.length === 0) return

  // Apply inline orphan rules to every non-URL text node in this segment
  for (const node of textNodes) {
    if (isInsideUrlLink(node)) continue
    node.nodeValue = applyInlineOrphanRules(node.nodeValue ?? '')
  }

  // Map every character across inline tags (e.g. "to <em>Haneda</em>.") back to its Text node
  let combined = ''
  const charMap: { node: Text; offset: number }[] = []
  for (const node of textNodes) {
    const val = node.nodeValue ?? ''
    for (let i = 0; i < val.length; i++) {
      combined += val[i]
      charMap.push({ node, offset: i })
    }
  }

  const trimmedEnd = combined.replace(/\s+$/, '')
  const trimmedStart = trimmedEnd.replace(/^\s+/, '')
  if (!trimmedStart) return

  const leadingOffset = trimmedEnd.length - trimmedStart.length
  const tokens = trimmedStart.split(' ')
  if (tokens.length < 2) return

  const last = tokens[tokens.length - 1]
  const prev = tokens[tokens.length - 2]
  if (!canBindTrailingWords(prev, last, mode)) return

  const lastSpaceLocalIdx = trimmedStart.lastIndexOf(' ')
  if (lastSpaceLocalIdx <= 0) return

  replaceCharInMappedText(charMap, leadingOffset + lastSpaceLocalIdx, NBSP)

  const joinedTail = `${prev}${NBSP}${last}`
  if (tokens.length >= 3 && visualLength(joinedTail) <= 8) {
    const prevPrev = tokens[tokens.length - 3]
    if (
      prevPrev &&
      !prevPrev.includes(NBSP) &&
      !isUrlLike(prevPrev) &&
      visualLength(prevPrev) + 1 + visualLength(joinedTail) <=
        getMaxJoinWidth(mode)
    ) {
      const prevSpaceLocalIdx = trimmedStart.lastIndexOf(
        ' ',
        lastSpaceLocalIdx - 1,
      )
      if (prevSpaceLocalIdx > 0) {
        replaceCharInMappedText(charMap, leadingOffset + prevSpaceLocalIdx, NBSP)
      }
    }
  }
}

function processBlockContainer(
  container: Element,
  mode: OrphanPreventionMode,
): void {
  const segment: Text[] = []

  const collectInline = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      segment.push(node as Text)
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return

    const el = node as Element
    const tag = el.tagName.toLowerCase()

    if (SKIP_TAGS.has(tag)) {
      flushInlineSegment(segment, mode)
      segment.length = 0
      return
    }

    if (tag === 'br') {
      flushInlineSegment(segment, mode)
      segment.length = 0
      return
    }

    if (BLOCK_TAGS.has(tag)) {
      flushInlineSegment(segment, mode)
      segment.length = 0
      if (tag !== 'hr') {
        const childMode: OrphanPreventionMode = HEADING_TAGS.has(tag)
          ? 'title'
          : 'body'
        processBlockContainer(el, childMode)
      }
      return
    }

    for (const child of Array.from(el.childNodes)) {
      collectInline(child)
    }
  }

  for (const child of Array.from(container.childNodes)) {
    collectInline(child)
  }
  flushInlineSegment(segment, mode)
}

/**
 * Sanitizes rich-text HTML and applies render-time orphan prevention across all
 * headings, paragraphs, list items, blockquotes, and plain-text blocks.
 */
export function formatRichTextForDisplay(
  rawHtml: string | undefined | null,
): string {
  const clean = sanitizeRichTextHtml(rawHtml)
  if (!clean) return ''

  if (typeof DOMParser === 'undefined') {
    return formatNoOrphans(clean, { mode: 'body' })
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(clean, 'text/html')
  processBlockContainer(doc.body, 'body')
  return doc.body.innerHTML
}
