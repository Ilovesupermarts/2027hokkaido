import { sanitizeRichTextHtml } from './sanitizeHtml'
import { formatRichTextForDisplay } from './typography'

const BACKTICK_QUOTE_RE = /`([^`\n]+)`/g

function expandBacktickQuotesInNode(node: Node, doc: Document): void {
  if (node.nodeType === Node.ELEMENT_NODE) {
    const tag = (node as Element).tagName.toLowerCase()
    if (tag === 'code' || tag === 'a') {
      return
    }
    for (const child of Array.from(node.childNodes)) {
      expandBacktickQuotesInNode(child, doc)
    }
    return
  }

  if (node.nodeType !== Node.TEXT_NODE) return

  const text = node.nodeValue ?? ''
  if (!text.includes('`')) return

  BACKTICK_QUOTE_RE.lastIndex = 0
  let match: RegExpExecArray | null
  let lastIndex = 0
  let hasReplacement = false
  const frag = doc.createDocumentFragment()

  while ((match = BACKTICK_QUOTE_RE.exec(text)) !== null) {
    const inner = match[1].trim()
    if (!inner) continue

    hasReplacement = true
    if (match.index > lastIndex) {
      frag.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)))
    }
    const codeEl = doc.createElement('code')
    codeEl.textContent = inner
    frag.appendChild(codeEl)
    lastIndex = match.index + match[0].length
  }

  if (!hasReplacement) return

  if (lastIndex < text.length) {
    frag.appendChild(doc.createTextNode(text.slice(lastIndex)))
  }

  node.parentNode?.replaceChild(frag, node)
}

/**
 * Expands inline backtick quote syntax (`Location Name`) inside sanitized HTML
 * into semantic <code> elements so both typed syntax and toolbar Copy Tags
 * share the exact same rendering and one-tap copy behavior.
 */
export function expandBacktickCopyQuotes(sanitizedHtml: string): string {
  if (!sanitizedHtml || !sanitizedHtml.includes('`')) return sanitizedHtml
  if (typeof DOMParser === 'undefined') return sanitizedHtml

  const parser = new DOMParser()
  const doc = parser.parseFromString(sanitizedHtml, 'text/html')
  expandBacktickQuotesInNode(doc.body, doc)
  return doc.body.innerHTML
}

/**
 * Sanitizes Quick Info rich text, expands inline `backtick` copy quotes into
 * <code> elements, and applies orphan-prevention typography to surrounding prose
 * while keeping copyable <code> spans completely unmodified.
 */
export function prepareQuickInfoHtml(
  rawHtml: string | undefined | null,
): string {
  const clean = sanitizeRichTextHtml(rawHtml)
  if (!clean) return ''
  const expanded = expandBacktickCopyQuotes(clean)
  return formatRichTextForDisplay(expanded)
}

/**
 * Counts one-tap copyable items in a Quick Info card (inline `backtick` / Copy Tag
 * chips plus non-empty Quote blocks).
 */
export function countQuickInfoCopyItems(
  rawHtml: string | undefined | null,
): number {
  const clean = sanitizeRichTextHtml(rawHtml)
  if (!clean || typeof DOMParser === 'undefined') return 0

  const expanded = expandBacktickCopyQuotes(clean)
  const parser = new DOMParser()
  const doc = parser.parseFromString(expanded, 'text/html')

  let count = 0
  for (const el of Array.from(doc.body.querySelectorAll('code'))) {
    if ((el.textContent ?? '').trim().length > 0) {
      count += 1
    }
  }
  for (const el of Array.from(doc.body.querySelectorAll('blockquote'))) {
    if ((el.textContent ?? '').trim().length > 0) {
      count += 1
    }
  }
  return count
}
