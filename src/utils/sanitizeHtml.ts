const ALLOWED_TAGS = new Set([
  'p',
  'div',
  'br',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'hr',
  'a',
  'span',
])

const DROP_ENTIRELY_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'svg',
  'math',
  'meta',
  'link',
  'head',
  'title',
  'noscript',
])

const ALIGNABLE_TAGS = new Set([
  'p',
  'div',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'li',
  'ul',
  'ol',
])

const ALIGN_MAP: Record<string, string> = {
  left: 'left',
  start: 'left',
  center: 'center',
  right: 'right',
  end: 'right',
  justify: 'justify',
}

const TAG_NORMALIZATION: Record<string, string> = {
  b: 'strong',
  i: 'em',
  strike: 's',
  del: 's',
  h1: 'h2',
  h5: 'h4',
  h6: 'h4',
}

function isSafeHref(href: string): boolean {
  const trimmed = href.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed, 'https://example.com')
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    )
  } catch {
    return false
  }
}

function extractSafeTextAlign(el: Element): string | null {
  const styleAlign = (el as HTMLElement).style?.textAlign?.trim().toLowerCase()
  if (styleAlign && ALIGN_MAP[styleAlign]) {
    return ALIGN_MAP[styleAlign]
  }
  const attrAlign = el.getAttribute('align')?.trim().toLowerCase()
  if (attrAlign && ALIGN_MAP[attrAlign]) {
    return ALIGN_MAP[attrAlign]
  }
  return null
}

function sanitizeNode(node: Node, outDoc: Document): Node | DocumentFragment | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return outDoc.createTextNode((node.textContent ?? '').replace(/\u2060/g, ''))
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null
  }

  const el = node as Element
  const rawTag = el.tagName.toLowerCase()

  if (DROP_ENTIRELY_TAGS.has(rawTag)) {
    return null
  }

  const normalizedTag = TAG_NORMALIZATION[rawTag] ?? rawTag

  if (!ALLOWED_TAGS.has(normalizedTag)) {
    // Unwrap unrecognized non-dangerous elements so pasted text is preserved
    const frag = outDoc.createDocumentFragment()
    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child, outDoc)
      if (cleanChild) frag.appendChild(cleanChild)
    }
    return frag
  }

  // Handle void elements
  if (normalizedTag === 'br' || normalizedTag === 'hr') {
    return outDoc.createElement(normalizedTag)
  }

  // Unwrap plain <span> elements (unless they carry nothing useful)
  if (normalizedTag === 'span') {
    const style = (el as HTMLElement).style
    const isBold =
      style?.fontWeight === 'bold' ||
      style?.fontWeight === '700' ||
      Number(style?.fontWeight) >= 600
    const isItalic = style?.fontStyle === 'italic'
    const isUnderline = style?.textDecoration?.includes('underline')
    const isStrike = style?.textDecoration?.includes('line-through')

    const frag = outDoc.createDocumentFragment()
    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child, outDoc)
      if (cleanChild) frag.appendChild(cleanChild)
    }

    let wrapped: Node | DocumentFragment = frag
    const wrapWith = (tagName: string) => {
      const wrapper = outDoc.createElement(tagName)
      wrapper.appendChild(wrapped)
      wrapped = wrapper
    }
    if (isStrike) wrapWith('s')
    if (isUnderline) wrapWith('u')
    if (isItalic) wrapWith('em')
    if (isBold) wrapWith('strong')
    return wrapped
  }

  const cleanEl = outDoc.createElement(normalizedTag)

  if (normalizedTag === 'a') {
    const href = el.getAttribute('href')?.trim() ?? ''
    if (isSafeHref(href)) {
      cleanEl.setAttribute('href', href)
      cleanEl.setAttribute('target', '_blank')
      cleanEl.setAttribute('rel', 'noopener noreferrer')
    } else {
      const frag = outDoc.createDocumentFragment()
      for (const child of Array.from(el.childNodes)) {
        const cleanChild = sanitizeNode(child, outDoc)
        if (cleanChild) frag.appendChild(cleanChild)
      }
      return frag
    }
  }

  if (ALIGNABLE_TAGS.has(normalizedTag)) {
    const align = extractSafeTextAlign(el)
    if (align) {
      cleanEl.setAttribute('style', `text-align: ${align}`)
    }
  }

  for (const child of Array.from(el.childNodes)) {
    const cleanChild = sanitizeNode(child, outDoc)
    if (cleanChild) cleanEl.appendChild(cleanChild)
  }

  // Hoist block lists (<ul>/<ol>) that browsers sometimes nest inside <p>, preserving text-align
  if (normalizedTag === 'p') {
    const hasNestedList = Array.from(cleanEl.children).some(
      (c) => c.tagName.toLowerCase() === 'ul' || c.tagName.toLowerCase() === 'ol',
    )
    if (hasNestedList) {
      const parentAlign = cleanEl.getAttribute('style')
      const frag = outDoc.createDocumentFragment()
      let currentP: HTMLElement | null = null

      const flushP = () => {
        if (!currentP) return
        const hasContent =
          (currentP.textContent ?? '').trim().length > 0 ||
          currentP.querySelector('br') !== null
        if (hasContent) {
          frag.appendChild(currentP)
        }
        currentP = null
      }

      for (const child of Array.from(cleanEl.childNodes)) {
        const tag =
          child.nodeType === Node.ELEMENT_NODE
            ? (child as Element).tagName.toLowerCase()
            : ''
        if (tag === 'ul' || tag === 'ol') {
          flushP()
          if (parentAlign && !(child as Element).getAttribute('style')) {
            ;(child as Element).setAttribute('style', parentAlign)
          }
          frag.appendChild(child)
        } else {
          if (!currentP) {
            currentP = outDoc.createElement('p')
            if (parentAlign) currentP.setAttribute('style', parentAlign)
          }
          currentP.appendChild(child)
        }
      }
      flushP()
      return frag
    }

    // Prune completely empty <p></p> artifacts (keep <p><br></p> for intentional blank lines)
    if (
      cleanEl.childNodes.length === 0 ||
      ((cleanEl.textContent ?? '').trim().length === 0 &&
        cleanEl.querySelector('br') === null)
    ) {
      return null
    }
  }

  if (normalizedTag === 'code') {
    if ((cleanEl.textContent ?? '').trim().length === 0) {
      return null
    }
  }

  return cleanEl
}

/**
 * Sanitizes a live DOM element's children directly (avoids HTML5 re-parse quirks
 * such as browsers nesting <ol>/<ul> inside <p> inside contentEditable).
 */
export function sanitizeRichTextElement(root: HTMLElement): string {
  const outDoc = document.implementation.createHTMLDocument('')
  const container = outDoc.createElement('div')

  for (const child of Array.from(root.childNodes)) {
    const cleanChild = sanitizeNode(child, outDoc)
    if (cleanChild) container.appendChild(cleanChild)
  }

  return container.innerHTML.trim()
}

function convertPlainTextNewlines(raw: string): string {
  if (!raw.includes('\n') || /<[a-z][^>]*>/i.test(raw)) {
    return raw
  }
  const escaped = raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return escaped
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/**
 * Sanitizes rich-text HTML using a strict tag and attribute allowlist.
 * Safe for rendering inside OverviewPanel, TimelinePanel, and map popups,
 * and for cleaning pasted HTML in Admin Studio.
 */
export function sanitizeRichTextHtml(rawHtml: string | undefined | null): string {
  if (!rawHtml || !rawHtml.trim()) return ''
  const prepared = convertPlainTextNewlines(rawHtml)
  if (typeof DOMParser === 'undefined') {
    return prepared.replace(/<script[\s\S]*?<\/script>/gi, '')
  }

  const parser = new DOMParser()
  const parsed = parser.parseFromString(prepared, 'text/html')
  return sanitizeRichTextElement(parsed.body)
}

/**
 * Extracts plain text from rich-text HTML.
 */
export function extractPlainTextFromHtml(html: string | undefined | null): string {
  if (!html || !html.trim()) return ''
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  return (doc.body.textContent ?? '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim()
}

export function isRichTextEmpty(html: string | undefined | null): boolean {
  return extractPlainTextFromHtml(html).length === 0
}

export function countRichTextWords(html: string | undefined | null): number {
  const plain = extractPlainTextFromHtml(html)
  if (!plain) return 0
  // Count space-separated tokens (also handles CJK runs reasonably)
  return plain.split(/\s+/).filter(Boolean).length
}
