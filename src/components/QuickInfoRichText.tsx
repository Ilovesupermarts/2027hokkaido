import { Check, Copy } from 'lucide-react'
import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import { cleanTextForClipboard, copyToClipboard } from '../utils/clipboard'
import { prepareQuickInfoHtml } from '../utils/quickInfo'

interface QuickInfoRichTextProps {
  html: string | undefined | null
  activePalette: SeasonalPalette
  onCopied?: (copiedText: string) => void
  className?: string
}

interface CopyChipProps {
  text: string
  activePalette: SeasonalPalette
  onCopied?: (copiedText: string) => void
}

function CopyChip({ text, activePalette, onCopied }: CopyChipProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)
  const { tokens } = activePalette

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopy = useCallback(
    async (e: MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      const ok = await copyToClipboard(text)
      if (!ok) return
      setCopied(true)
      onCopied?.(text)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, 1700)
    },
    [onCopied, text],
  )

  return (
    <button
      type="button"
      onClick={(e) => void handleCopy(e)}
      title={copied ? 'Copied to clipboard' : `Tap to copy "${text}"`}
      aria-label={copied ? `Copied ${text}` : `Copy ${text}`}
      className="quick-copy-chip mx-0.5 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-0.5 text-left align-baseline text-[0.875em] leading-snug font-semibold transition-all select-none hover:brightness-95 active:scale-[0.97]"
      style={
        copied
          ? {
              backgroundColor: tokens.botanical,
              borderColor: tokens.botanical,
              color: '#FFFFFF',
            }
          : {
              backgroundColor: tokens.secondarySoft,
              borderColor: `${tokens.secondary}45`,
              color: tokens.secondaryDeep,
            }
      }
    >
      <span className="break-words">{text}</span>
      {copied ? (
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-white/20 px-1 py-0.2 text-[0.72em] font-bold tracking-tight">
          <Check className="h-3 w-3" strokeWidth={2.6} />
          <span>Copied</span>
        </span>
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={2.2} />
      )}
    </button>
  )
}

interface CopyableBlockquoteProps {
  copyText: string
  activePalette: SeasonalPalette
  onCopied?: (copiedText: string) => void
  style?: CSSProperties
  children: ReactNode
}

function CopyableBlockquote({
  copyText,
  activePalette,
  onCopied,
  style,
  children,
}: CopyableBlockquoteProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)
  const { tokens } = activePalette

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const triggerCopy = useCallback(async () => {
    if (!copyText) return
    const ok = await copyToClipboard(copyText)
    if (!ok) return
    setCopied(true)
    onCopied?.(copyText)
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false)
      timerRef.current = null
    }, 1700)
  }, [copyText, onCopied])

  const handleQuoteClick = (e: MouseEvent<HTMLQuoteElement>) => {
    const target = e.target as HTMLElement | null
    if (target?.closest('a, button')) return
    const sel = window.getSelection()
    if (sel && sel.toString().trim().length > 0) return
    void triggerCopy()
  }

  return (
    <blockquote
      style={style}
      onClick={handleQuoteClick}
      className="quick-copy-blockquote group relative cursor-pointer pr-16 transition-colors"
      title={copied ? 'Copied to clipboard' : 'Tap to copy quote'}
    >
      <div className="min-w-0">{children}</div>
      {copyText && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            void triggerCopy()
          }}
          aria-label={copied ? 'Copied quote' : `Copy quote: ${copyText}`}
          className="absolute top-2 right-2 inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[0.6875rem] font-bold not-italic transition-all active:scale-95"
          style={
            copied
              ? {
                  backgroundColor: tokens.botanical,
                  borderColor: tokens.botanical,
                  color: '#FFFFFF',
                }
              : {
                  backgroundColor: 'rgba(255, 253, 249, 0.92)',
                  borderColor: `${tokens.secondary}40`,
                  color: tokens.secondaryDeep,
                }
          }
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 shrink-0" strokeWidth={2.5} />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3 shrink-0" strokeWidth={2.2} />
              <span>Copy</span>
            </>
          )}
        </button>
      )}
    </blockquote>
  )
}

const VALID_TEXT_ALIGN = new Set<CSSProperties['textAlign']>([
  'left',
  'center',
  'right',
  'justify',
])

const STANDARD_ELEMENTS = new Set([
  'p',
  'div',
  'h2',
  'h3',
  'h4',
  'strong',
  'em',
  'u',
  's',
  'ul',
  'ol',
  'li',
])

function extractTextAlignStyle(el: Element): CSSProperties | undefined {
  const align = (el as HTMLElement).style?.textAlign?.trim().toLowerCase()
  if (align && VALID_TEXT_ALIGN.has(align as CSSProperties['textAlign'])) {
    return { textAlign: align as CSSProperties['textAlign'] }
  }
  return undefined
}

function renderDomNode(
  node: Node,
  key: string,
  activePalette: SeasonalPalette,
  onCopied?: (copiedText: string) => void,
): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.nodeValue ?? ''
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null
  }

  const el = node as Element
  const tag = el.tagName.toLowerCase()

  if (tag === 'br') {
    return <br key={key} />
  }

  if (tag === 'hr') {
    return <hr key={key} />
  }

  if (tag === 'code') {
    const cleanText = cleanTextForClipboard(el.textContent ?? '')
    if (!cleanText) return null
    return (
      <CopyChip
        key={key}
        text={cleanText}
        activePalette={activePalette}
        onCopied={onCopied}
      />
    )
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    renderDomNode(child, `${key}-${idx}`, activePalette, onCopied),
  )

  if (tag === 'blockquote') {
    const copyText = cleanTextForClipboard(el.textContent ?? '')
    return (
      <CopyableBlockquote
        key={key}
        copyText={copyText}
        activePalette={activePalette}
        onCopied={onCopied}
        style={extractTextAlignStyle(el)}
      >
        {children}
      </CopyableBlockquote>
    )
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') ?? ''
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </a>
    )
  }

  if (STANDARD_ELEMENTS.has(tag)) {
    const style = extractTextAlignStyle(el)
    return createElement(tag, { key, style }, ...children)
  }

  return <Fragment key={key}>{children}</Fragment>
}

export function QuickInfoRichText({
  html,
  activePalette,
  onCopied,
  className = '',
}: QuickInfoRichTextProps) {
  const preparedHtml = useMemo(() => prepareQuickInfoHtml(html), [html])

  const renderedNodes = useMemo(() => {
    if (!preparedHtml) return null
    if (typeof DOMParser === 'undefined') {
      return <p>{cleanTextForClipboard(preparedHtml)}</p>
    }
    const parser = new DOMParser()
    const doc = parser.parseFromString(preparedHtml, 'text/html')
    return Array.from(doc.body.childNodes).map((child, idx) =>
      renderDomNode(child, `qi-${idx}`, activePalette, onCopied),
    )
  }, [preparedHtml, activePalette, onCopied])

  if (!renderedNodes) return null

  return (
    <div className={`overview-richtext quick-info-richtext ${className}`.trim()}>
      {renderedNodes}
    </div>
  )
}
