import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  isRichTextEmpty,
  sanitizeRichTextElement,
  sanitizeRichTextHtml,
} from '../../utils/sanitizeHtml'

interface RichTextEditorProps {
  id?: string
  value: string
  onChange: (nextHtml: string) => void
  placeholder?: string
  ariaLabel?: string
  minHeightClass?: string
  enableCopyQuote?: boolean
}

interface FormatState {
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  alignLeft: boolean
  alignCenter: boolean
  alignRight: boolean
  alignJustify: boolean
  unorderedList: boolean
  orderedList: boolean
  blockTag: string
  inLink: boolean
  inCopyQuote: boolean
}

const INITIAL_FORMAT_STATE: FormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  alignLeft: false,
  alignCenter: false,
  alignRight: false,
  alignJustify: false,
  unorderedList: false,
  orderedList: false,
  blockTag: 'p',
  inLink: false,
  inCopyQuote: false,
}

function queryState(cmd: string): boolean {
  try {
    return document.queryCommandState(cmd)
  } catch {
    return false
  }
}

function findEnclosingBlockTag(
  node: Node | null,
  root: HTMLElement | null,
): string {
  let cur: Node | null = node
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE) {
      const tag = (cur as Element).tagName.toLowerCase()
      if (tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'blockquote' || tag === 'p') {
        return tag
      }
    }
    cur = cur.parentNode
  }
  return 'p'
}

function findEnclosingAnchor(
  node: Node | null,
  root: HTMLElement | null,
): HTMLAnchorElement | null {
  let cur: Node | null = node
  while (cur && cur !== root) {
    if (
      cur.nodeType === Node.ELEMENT_NODE &&
      (cur as Element).tagName.toLowerCase() === 'a'
    ) {
      return cur as HTMLAnchorElement
    }
    cur = cur.parentNode
  }
  return null
}

function findEnclosingCode(
  node: Node | null,
  root: HTMLElement | null,
): HTMLElement | null {
  let cur: Node | null = node
  while (cur && cur !== root) {
    if (
      cur.nodeType === Node.ELEMENT_NODE &&
      (cur as Element).tagName.toLowerCase() === 'code'
    ) {
      return cur as HTMLElement
    }
    cur = cur.parentNode
  }
  return null
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function RichTextEditor({
  id = 'overview-richtext-editor',
  value,
  onChange,
  placeholder = 'Write your trip overview, highlights, and key travel notes...',
  ariaLabel = 'Overview content editor',
  minHeightClass = 'min-h-[280px] sm:min-h-[340px]',
  enableCopyQuote = false,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const lastEmittedRef = useRef<string | null>(null)
  const savedRangeRef = useRef<Range | null>(null)

  const [format, setFormat] = useState<FormatState>(INITIAL_FORMAT_STATE)
  const [isEmpty, setIsEmpty] = useState(() => isRichTextEmpty(value))
  const [linkBarOpen, setLinkBarOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const linkInputRef = useRef<HTMLInputElement>(null)
  const [copyQuoteBarOpen, setCopyQuoteBarOpen] = useState(false)
  const [copyQuoteText, setCopyQuoteText] = useState('')
  const copyQuoteInputRef = useRef<HTMLInputElement>(null)

  // Sync external value changes (initial load, reset, JSON import) without breaking cursor position
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (lastEmittedRef.current === value) return

    const clean = sanitizeRichTextHtml(value)
    el.innerHTML = clean
    lastEmittedRef.current = value
    setIsEmpty(isRichTextEmpty(clean))
  }, [value])

  // Prefer <p> elements on Enter
  useEffect(() => {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p')
    } catch {
      // ignore unsupported browsers
    }
  }, [])

  const syncFormatState = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return
    const anchorNode = sel.anchorNode
    if (!anchorNode || !el.contains(anchorNode)) return

    const blockTag = findEnclosingBlockTag(anchorNode, el)
    const inLink = findEnclosingAnchor(anchorNode, el) !== null
    const inCopyQuote = findEnclosingCode(anchorNode, el) !== null

    setFormat({
      bold: queryState('bold'),
      italic: queryState('italic'),
      underline: queryState('underline'),
      strike: queryState('strikeThrough'),
      alignLeft: queryState('justifyLeft'),
      alignCenter: queryState('justifyCenter'),
      alignRight: queryState('justifyRight'),
      alignJustify: queryState('justifyFull'),
      unorderedList: queryState('insertUnorderedList'),
      orderedList: queryState('insertOrderedList'),
      blockTag,
      inLink,
      inCopyQuote,
    })
  }, [])

  useEffect(() => {
    const onSelectionChange = () => syncFormatState()
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      document.removeEventListener('selectionchange', onSelectionChange)
    }
  }, [syncFormatState])

  const emitCurrentHtml = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const raw = el.innerHTML
    const empty = isRichTextEmpty(raw)
    setIsEmpty(empty)
    const clean = empty ? '' : sanitizeRichTextElement(el)
    lastEmittedRef.current = clean
    onChange(clean)
  }, [onChange])

  const runCommand = useCallback(
    (command: string, arg?: string) => {
      const el = editorRef.current
      if (!el) return
      el.focus()
      try {
        document.execCommand(command, false, arg)
      } catch {
        // ignore unsupported commands
      }
      emitCurrentHtml()
      syncFormatState()
    },
    [emitCurrentHtml, syncFormatState],
  )

  const toggleBlock = useCallback(
    (tag: 'h2' | 'h3' | 'blockquote' | 'p') => {
      const target =
        tag !== 'p' && format.blockTag === tag ? '<p>' : `<${tag}>`
      runCommand('formatBlock', target)
    },
    [format.blockTag, runCommand],
  )

  const unwrapCodeElement = useCallback(
    (codeEl: HTMLElement) => {
      const parent = codeEl.parentNode
      if (!parent) return
      const textNode = document.createTextNode(codeEl.textContent ?? '')
      parent.replaceChild(textNode, codeEl)
      const sel = window.getSelection()
      if (sel) {
        const range = document.createRange()
        range.setStart(textNode, textNode.length)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }
      emitCurrentHtml()
      syncFormatState()
    },
    [emitCurrentHtml, syncFormatState],
  )

  const handleClearFormatting = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    el.focus()
    const sel = window.getSelection()
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const existingCode = findEnclosingCode(sel.anchorNode, el)
      if (existingCode) {
        unwrapCodeElement(existingCode)
      }
    }
    try {
      document.execCommand('removeFormat')
      document.execCommand('unlink')
      document.execCommand('formatBlock', false, '<p>')
      document.execCommand('justifyLeft')
    } catch {
      // ignore
    }
    emitCurrentHtml()
    syncFormatState()
  }, [emitCurrentHtml, syncFormatState, unwrapCodeElement])

  const openLinkBar = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const sel = window.getSelection()
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange()
      const existing = findEnclosingAnchor(sel.anchorNode, el)
      setLinkUrl(existing?.getAttribute('href') ?? '')
    } else {
      savedRangeRef.current = null
      setLinkUrl('')
    }
    setCopyQuoteBarOpen(false)
    setLinkBarOpen(true)
    window.requestAnimationFrame(() => {
      linkInputRef.current?.focus()
    })
  }, [])

  const applyLink = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const normalized = normalizeUrlInput(linkUrl)
    setLinkBarOpen(false)

    el.focus()
    const sel = window.getSelection()
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges()
      sel.addRange(savedRangeRef.current)
    }

    if (!normalized) {
      runCommand('unlink')
      return
    }

    if (sel && sel.isCollapsed) {
      // If no text was selected, insert the URL text itself as a link
      const safeHref = normalized.replace(/"/g, '&quot;')
      const safeLabel = normalized
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      runCommand(
        'insertHTML',
        `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`,
      )
    } else {
      runCommand('createLink', normalized)
    }
  }, [linkUrl, runCommand])

  const handleCopyQuoteButton = useCallback(() => {
    const el = editorRef.current
    if (!el) return

    if (copyQuoteBarOpen) {
      setCopyQuoteBarOpen(false)
      return
    }

    const sel = window.getSelection()
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const existingCode = findEnclosingCode(sel.anchorNode, el)
      if (existingCode) {
        unwrapCodeElement(existingCode)
        return
      }

      if (!sel.isCollapsed) {
        const raw = sel.toString()
        const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/)
        const lead = match?.[1] ?? ''
        const core = (match?.[2] ?? '').replace(/\s*\n\s*/g, ' ').trim()
        const trail = match?.[3] ?? ''
        if (core) {
          runCommand(
            'insertHTML',
            `${escapeHtmlText(lead)}<code>${escapeHtmlText(core)}</code>${escapeHtmlText(trail || ' ')}`,
          )
          return
        }
      }

      savedRangeRef.current = sel.getRangeAt(0).cloneRange()
    } else {
      savedRangeRef.current = null
    }

    setLinkBarOpen(false)
    setCopyQuoteText('')
    setCopyQuoteBarOpen(true)
    window.requestAnimationFrame(() => {
      copyQuoteInputRef.current?.focus()
    })
  }, [copyQuoteBarOpen, runCommand, unwrapCodeElement])

  const applyCopyQuote = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const trimmed = copyQuoteText.replace(/\s*\n\s*/g, ' ').trim()
    setCopyQuoteBarOpen(false)
    setCopyQuoteText('')
    if (!trimmed) return

    el.focus()
    const sel = window.getSelection()
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges()
      sel.addRange(savedRangeRef.current)
    }

    runCommand('insertHTML', `<code>${escapeHtmlText(trimmed)}</code> `)
  }, [copyQuoteText, runCommand])

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault()
      const html = e.clipboardData.getData('text/html')
      const text = e.clipboardData.getData('text/plain')

      if (html) {
        const clean = sanitizeRichTextHtml(html)
        if (clean) {
          runCommand('insertHTML', clean)
          return
        }
      }
      if (text) {
        runCommand('insertText', text)
      }
    },
    [runCommand],
  )

  const handleToolbarMouseDown = (e: React.MouseEvent) => {
    // Keep text selection & focus inside the contentEditable box
    e.preventDefault()
  }

  const btnCls = (active: boolean) =>
    `inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
      active
        ? 'bg-[#1B365D] text-white shadow-2xs'
        : 'text-[#334155] hover:bg-[#EDF1F7] hover:text-[#111827]'
    }`

  const dividerCls = 'mx-1 h-5 w-px shrink-0 bg-[#E2E8F0]'

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DCE2EC] bg-white shadow-2xs transition-colors focus-within:border-[#1B365D] focus-within:ring-2 focus-within:ring-[#1B365D]/12">
      {/* Formatting Toolbar */}
      <div
        role="toolbar"
        aria-label="Text formatting toolbar"
        className="flex flex-wrap items-center gap-0.5 border-b border-[#E5E9F0] bg-[#F8FAFC] px-2.5 py-2"
      >
        {/* Text Style / Headings */}
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => toggleBlock('p')}
          className={btnCls(format.blockTag === 'p')}
          title="Normal paragraph"
          aria-label="Normal paragraph"
          aria-pressed={format.blockTag === 'p'}
        >
          <span className="font-sans text-[11px] font-bold">Text</span>
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => toggleBlock('h2')}
          className={btnCls(format.blockTag === 'h2')}
          title="Heading 2"
          aria-label="Heading 2"
          aria-pressed={format.blockTag === 'h2'}
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => toggleBlock('h3')}
          className={btnCls(format.blockTag === 'h3')}
          title="Heading 3"
          aria-label="Heading 3"
          aria-pressed={format.blockTag === 'h3'}
        >
          <Heading3 className="h-4 w-4" />
        </button>

        <div className={dividerCls} aria-hidden="true" />

        {/* Inline Emphasis */}
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('bold')}
          className={btnCls(format.bold)}
          title="Bold (Ctrl+B)"
          aria-label="Bold"
          aria-pressed={format.bold}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('italic')}
          className={btnCls(format.italic)}
          title="Italic (Ctrl+I)"
          aria-label="Italic"
          aria-pressed={format.italic}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('underline')}
          className={btnCls(format.underline)}
          title="Underline (Ctrl+U)"
          aria-label="Underline"
          aria-pressed={format.underline}
        >
          <Underline className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('strikeThrough')}
          className={btnCls(format.strike)}
          title="Strikethrough"
          aria-label="Strikethrough"
          aria-pressed={format.strike}
        >
          <Strikethrough className="h-4 w-4" />
        </button>

        <div className={dividerCls} aria-hidden="true" />

        {/* Alignment */}
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('justifyLeft')}
          className={btnCls(format.alignLeft)}
          title="Align left"
          aria-label="Align left"
          aria-pressed={format.alignLeft}
        >
          <AlignLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('justifyCenter')}
          className={btnCls(format.alignCenter)}
          title="Align center"
          aria-label="Align center"
          aria-pressed={format.alignCenter}
        >
          <AlignCenter className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('justifyRight')}
          className={btnCls(format.alignRight)}
          title="Align right"
          aria-label="Align right"
          aria-pressed={format.alignRight}
        >
          <AlignRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('justifyFull')}
          className={btnCls(format.alignJustify)}
          title="Justify"
          aria-label="Justify"
          aria-pressed={format.alignJustify}
        >
          <AlignJustify className="h-4 w-4" />
        </button>

        <div className={dividerCls} aria-hidden="true" />

        {/* Lists & Blocks */}
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('insertUnorderedList')}
          className={btnCls(format.unorderedList)}
          title="Bulleted list"
          aria-label="Bulleted list"
          aria-pressed={format.unorderedList}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('insertOrderedList')}
          className={btnCls(format.orderedList)}
          title="Numbered list"
          aria-label="Numbered list"
          aria-pressed={format.orderedList}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => toggleBlock('blockquote')}
          className={btnCls(format.blockTag === 'blockquote')}
          title={
            enableCopyQuote
              ? 'Quote block (tap-to-copy on main site)'
              : 'Quote block'
          }
          aria-label="Quote block"
          aria-pressed={format.blockTag === 'blockquote'}
        >
          <Quote className="h-4 w-4" />
        </button>
        {enableCopyQuote && (
          <button
            type="button"
            onMouseDown={handleToolbarMouseDown}
            onClick={handleCopyQuoteButton}
            className={btnCls(format.inCopyQuote || copyQuoteBarOpen)}
            title="Mark as tap-to-copy tag (or wrap text in `backticks`)"
            aria-label="Tap-to-copy tag"
            aria-pressed={format.inCopyQuote || copyQuoteBarOpen}
          >
            <Copy className="h-3.5 w-3.5" />
            <span className="font-sans text-[11px] font-bold">Copy Tag</span>
          </button>
        )}
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('insertHorizontalRule')}
          className={btnCls(false)}
          title="Insert divider line"
          aria-label="Insert divider line"
        >
          <Minus className="h-4 w-4" />
        </button>

        <div className={dividerCls} aria-hidden="true" />

        {/* Link, Undo/Redo, Clear */}
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={openLinkBar}
          className={btnCls(format.inLink || linkBarOpen)}
          title="Insert or edit link"
          aria-label="Insert or edit link"
          aria-pressed={format.inLink || linkBarOpen}
        >
          <Link2 className="h-4 w-4" />
        </button>
        {format.inLink && (
          <button
            type="button"
            onMouseDown={handleToolbarMouseDown}
            onClick={() => runCommand('unlink')}
            className={btnCls(false)}
            title="Remove link"
            aria-label="Remove link"
          >
            <Unlink className="h-4 w-4" />
          </button>
        )}

        <div className={dividerCls} aria-hidden="true" />

        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('undo')}
          className={btnCls(false)}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => runCommand('redo')}
          className={btnCls(false)}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={handleToolbarMouseDown}
          onClick={handleClearFormatting}
          className={btnCls(false)}
          title="Clear formatting"
          aria-label="Clear formatting"
        >
          <RemoveFormatting className="h-4 w-4" />
        </button>
      </div>

      {/* Inline Link Input Bar */}
      {linkBarOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E9F0] bg-[#F1F5F9] px-3 py-2">
          <input
            ref={linkInputRef}
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyLink()
              } else if (e.key === 'Escape') {
                setLinkBarOpen(false)
              }
            }}
            placeholder="https://example.com"
            className="min-w-[180px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1B365D] focus:outline-none"
          />
          <button
            type="button"
            onClick={applyLink}
            className="rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142947]"
          >
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => setLinkBarOpen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#111827]"
            aria-label="Cancel link"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Inline Tap-to-Copy Tag Input Bar */}
      {enableCopyQuote && copyQuoteBarOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E9F0] bg-[#F0F9FA] px-3 py-2">
          <Copy className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
          <input
            ref={copyQuoteInputRef}
            type="text"
            value={copyQuoteText}
            onChange={(e) => setCopyQuoteText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyCopyQuote()
              } else if (e.key === 'Escape') {
                setCopyQuoteBarOpen(false)
              }
            }}
            placeholder="Location name or text to tap & copy (e.g. Haneda Airport Terminal 3)"
            className="min-w-[200px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
          />
          <button
            type="button"
            onClick={applyCopyQuote}
            className="rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            Insert Copy Tag
          </button>
          <button
            type="button"
            onClick={() => setCopyQuoteBarOpen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#111827]"
            aria-label="Cancel copy tag"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Editable Rich Text Canvas */}
      <div
        id={id}
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        data-empty={isEmpty ? 'true' : 'false'}
        data-placeholder={placeholder}
        onInput={emitCurrentHtml}
        onKeyUp={syncFormatState}
        onMouseUp={syncFormatState}
        onFocus={syncFormatState}
        onPaste={handlePaste}
        className={`admin-richtext overview-richtext ${minHeightClass} cursor-text px-4 py-3.5 focus:outline-none sm:px-5 sm:py-4`}
      />
    </div>
  )
}
