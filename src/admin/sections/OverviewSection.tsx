import { BookOpen, Eye, PenLine, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { resolveActivePalette } from '../../theme/haishokuTheme'
import type { ItineraryBundle } from '../../types/itinerary'
import { countRichTextWords, isRichTextEmpty } from '../../utils/sanitizeHtml'
import {
  formatNoOrphans,
  formatRichTextForDisplay,
} from '../../utils/typography'
import { RichTextEditor } from '../components/RichTextEditor'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface OverviewSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

export function OverviewSection({ bundle, onChange }: OverviewSectionProps) {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const content = bundle.overviewContent ?? ''
  const title = bundle.overviewTitle ?? ''
  const { activePalette } = useMemo(
    () => resolveActivePalette(bundle),
    [bundle],
  )

  const sanitizedPreview = useMemo(
    () => formatRichTextForDisplay(content),
    [content],
  )
  const wordCount = useMemo(() => countRichTextWords(content), [content])
  const empty = useMemo(() => isRichTextEmpty(content), [content])

  const handleTitleChange = (nextTitle: string) => {
    onChange((prev) => ({
      ...prev,
      overviewTitle: nextTitle,
    }))
  }

  const handleContentChange = (nextHtml: string) => {
    onChange((prev) => ({
      ...prev,
      overviewContent: nextHtml,
    }))
  }

  const handleClear = () => {
    const ok = window.confirm('Clear all overview content?')
    if (!ok) return
    onChange((prev) => ({
      ...prev,
      overviewContent: '',
    }))
  }

  const previewHeading = title.trim() || `${bundle.tripMetadata.title} Overview`

  return (
    <div className="space-y-6">
      <section className={CARD_CLS}>
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#111827]">
                  Overview Content
                </h2>
                <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#475569]">
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Appears first in the main site dropdown as{' '}
                <strong>Overview</strong>. Format your trip summary, highlights,
                and notes below.
              </p>
            </div>
          </div>

          {/* Edit / Preview Toggle */}
          <div className="inline-flex rounded-xl border border-[#DCE2EC] bg-[#F8FAFC] p-0.5">
            <button
              id="overview-mode-edit-btn"
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'edit'
                  ? 'bg-[#1B365D] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
            <button
              id="overview-mode-preview-btn"
              type="button"
              onClick={() => setMode('preview')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'preview'
                  ? 'bg-[#1B365D] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
          </div>
        </div>

        {/* Heading Input */}
        <div className="mt-4">
          <label htmlFor="overview-title-input" className={LABEL_CLS}>
            Overview Heading (Optional)
          </label>
          <input
            id="overview-title-input"
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder={`${bundle.tripMetadata.title} Overview`}
            className={INPUT_CLS}
          />
        </div>

        {/* Editor or Preview */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className={LABEL_CLS}>
              {mode === 'edit' ? 'Overview Body' : 'Live Preview'}
            </span>
            {mode === 'edit' && !empty && (
              <button
                type="button"
                onClick={handleClear}
                className="mb-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {mode === 'edit' ? (
            <RichTextEditor
              value={content}
              onChange={handleContentChange}
              placeholder="Write your Hokkaido trip overview, highlights, packing reminders, or links..."
            />
          ) : (
            <div
              className="rounded-2xl border p-5 sm:p-6"
              style={{
                backgroundColor: activePalette.tokens.paper,
                borderColor: activePalette.tokens.border,
              }}
            >
              <div
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-code text-[10.5px] font-bold tracking-wide text-white"
                style={{ backgroundColor: activePalette.tokens.primaryDeep }}
              >
                <BookOpen className="h-3 w-3" />
                <span>OVERVIEW</span>
              </div>
              <h3
                className="font-editorial mt-2 text-lg font-bold text-balance sm:text-xl"
                style={{ color: activePalette.tokens.ink }}
              >
                {formatNoOrphans(previewHeading, { mode: 'title' })}
              </h3>
              <div
                className="my-3.5 border-t"
                style={{ borderColor: activePalette.tokens.border }}
                aria-hidden="true"
              />
              {empty ? (
                <p className="text-xs text-[#64748B] italic">
                  No overview content yet. Switch back to Edit to start writing.
                </p>
              ) : (
                <div
                  className="overview-richtext"
                  dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
                />
              )}
            </div>
          )}
        </div>

        {mode === 'edit' && (
          <p className="mt-3 text-[11px] text-[#64748B]">
            Tip: Use the toolbar above for headings, bold, italic, underline,
            alignment, bulleted or numbered lists, quotes, dividers, and links
            (shortcuts: <kbd className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px]">Ctrl/⌘+B</kbd>,{' '}
            <kbd className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px]">Ctrl/⌘+I</kbd>,{' '}
            <kbd className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px]">Ctrl/⌘+U</kbd>).
          </p>
        )}
      </section>
    </div>
  )
}
