import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Info,
  PenLine,
  Plus,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QuickInfoRichText } from '../../components/QuickInfoRichText'
import { resolveActivePalette } from '../../theme/haishokuTheme'
import type { ItineraryBundle, QuickInfoCard } from '../../types/itinerary'
import { countQuickInfoCopyItems } from '../../utils/quickInfo'
import {
  countRichTextWords,
  extractPlainTextFromHtml,
  isRichTextEmpty,
} from '../../utils/sanitizeHtml'
import { formatNoOrphans } from '../../utils/typography'
import { RichTextEditor } from '../components/RichTextEditor'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface QuickInfoSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

function createQuickInfoCard(): QuickInfoCard {
  return {
    id: `qi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    content: '',
  }
}

export function QuickInfoSection({ bundle, onChange }: QuickInfoSectionProps) {
  const cards = useMemo(() => bundle.quickInfo ?? [], [bundle.quickInfo])
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>()
    cards.slice(0, 2).forEach((c) => initial.add(c.id))
    return initial
  })
  const pendingFocusIdRef = useRef<string | null>(null)
  const [copiedToast, setCopiedToast] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const { activePalette } = useMemo(
    () => resolveActivePalette(bundle),
    [bundle],
  )

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const focusId = pendingFocusIdRef.current
    if (!focusId) return
    const input = document.getElementById(
      `quick-info-title-${focusId}`,
    ) as HTMLInputElement | null
    if (input) {
      input.focus()
      input.scrollIntoView({ behavior: 'smooth', block: 'center' })
      pendingFocusIdRef.current = null
    }
  }, [cards.length])

  const handleCopiedPreview = useCallback((copiedText: string) => {
    setCopiedToast(copiedText)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setCopiedToast(null)
      toastTimerRef.current = null
    }, 2000)
  }, [])

  const updateCards = useCallback(
    (updater: (prevCards: QuickInfoCard[]) => QuickInfoCard[]) => {
      onChange((prev) => ({
        ...prev,
        quickInfo: updater(prev.quickInfo ?? []),
      }))
    },
    [onChange],
  )

  const handleAddCard = () => {
    const nextCard = createQuickInfoCard()
    pendingFocusIdRef.current = nextCard.id
    updateCards((prev) => [...prev, nextCard])
    setExpandedIds((prev) => {
      const next = new Set(prev)
      next.add(nextCard.id)
      return next
    })
    setMode('edit')
  }

  const handleUpdateCard = useCallback(
    (cardId: string, patch: Partial<QuickInfoCard>) => {
      updateCards((prev) =>
        prev.map((card) =>
          card.id === cardId ? { ...card, ...patch } : card,
        ),
      )
    },
    [updateCards],
  )

  const handleMoveCard = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta
    if (targetIndex < 0 || targetIndex >= cards.length) return
    updateCards((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIndex, 0, moved)
      return next
    })
  }

  const handleDeleteCard = (card: QuickInfoCard) => {
    const hasContent =
      card.title.trim().length > 0 || !isRichTextEmpty(card.content)
    if (hasContent) {
      const label = card.title.trim() || 'this Quick Info card'
      if (!window.confirm(`Delete "${label}"?`)) return
    }
    updateCards((prev) => prev.filter((c) => c.id !== card.id))
    setExpandedIds((prev) => {
      if (!prev.has(card.id)) return prev
      const next = new Set(prev)
      next.delete(card.id)
      return next
    })
  }

  const toggleExpand = (cardId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(cardId)) {
        next.delete(cardId)
      } else {
        next.add(cardId)
      }
      return next
    })
  }

  const previewAccents = [
    activePalette.tokens.secondaryDeep,
    activePalette.tokens.primaryDeep,
    activePalette.tokens.botanicalDeep,
    activePalette.tokens.tertiaryDeep,
    activePalette.tokens.accent5,
  ]

  return (
    <div className="space-y-5">
      {/* Section Header Card */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
              <Info className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#111827]">
                  Quick Info Cards
                </h2>
                <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#475569]">
                  {cards.length} {cards.length === 1 ? 'card' : 'cards'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Appears on the main site under <strong>Quick Info</strong> as
                quick-reference cards (e.g. Haneda Bus, luggage forwarding,
                station exits, and hotel addresses).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Edit / Preview Toggle */}
            <div className="inline-flex rounded-xl border border-[#DCE2EC] bg-[#F8FAFC] p-0.5">
              <button
                id="quick-info-mode-edit-btn"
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
                id="quick-info-mode-preview-btn"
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

            <button
              id="quick-info-add-card-btn"
              type="button"
              onClick={handleAddCard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#142947] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Card</span>
            </button>
          </div>
        </div>

        {/* One-Tap Copy Syntax Guide */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#DCE8EB] bg-[#F4FAFB] px-3.5 py-2.5 text-[11.5px] text-[#334155]">
          <span className="inline-flex items-center gap-1 font-bold text-[#0F766E]">
            <Copy className="h-3.5 w-3.5 shrink-0" />
            <span>One-Tap Copy Syntax:</span>
          </span>
          <span>
            Wrap any location or address in backticks like{' '}
            <code className="rounded-md border border-[#99D5CE] bg-white px-1.5 py-0.5 font-mono-code text-[11px] font-semibold text-[#0F766E]">
              `Haneda Airport Terminal 3`
            </code>
            , highlight text and click <strong>Copy Tag</strong>, or use a{' '}
            <strong>Quote block</strong>. Viewers can tap to copy instantly.
          </span>
        </div>
      </section>

      {/* Edit Mode */}
      {mode === 'edit' ? (
        cards.length === 0 ? (
          <section className={CARD_CLS}>
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F4F5] text-[#0F766E]">
                <Info className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-[#111827]">
                No Quick Info cards yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
                Create handy cards for different parts of your trip — such as{' '}
                <strong>Haneda Bus</strong>, Shinkansen platforms, car rental
                pickup, or Japanese addresses you want to copy with a single tap.
              </p>
              <button
                type="button"
                onClick={handleAddCard}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#142947] active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Your First Quick Info Card</span>
              </button>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            {cards.map((card, index) => {
              const isExpanded = expandedIds.has(card.id)
              const wordCount = countRichTextWords(card.content)
              const copyTagCount = countQuickInfoCopyItems(card.content)
              const previewText = extractPlainTextFromHtml(card.content)
              const titleDisplay = card.title.trim() || `Untitled Card #${index + 1}`

              return (
                <section
                  key={card.id}
                  className="overflow-hidden rounded-2xl border border-[#E5E9F0] bg-white shadow-2xs"
                >
                  {/* Card Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] bg-[#FAFBFD] px-4 py-3 sm:px-5">
                    <button
                      type="button"
                      onClick={() => toggleExpand(card.id)}
                      aria-expanded={isExpanded}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1B365D] font-mono-code text-[11px] font-bold text-white">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[#111827]">
                            {titleDisplay}
                          </span>
                          <span className="rounded-md bg-[#EEF2F6] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#475569]">
                            {wordCount}w
                          </span>
                          {copyTagCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#B5E2DC] bg-[#EAF7F5] px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-[#0F766E]">
                              <Copy className="h-2.5 w-2.5" />
                              <span>
                                {copyTagCount} copy{' '}
                                {copyTagCount === 1 ? 'tag' : 'tags'}
                              </span>
                            </span>
                          )}
                        </div>
                        {!isExpanded && previewText && (
                          <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                            {previewText}
                          </p>
                        )}
                      </div>
                    </button>

                    {/* Card Controls */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveCard(index, -1)}
                        disabled={index === 0}
                        title="Move card up"
                        aria-label={`Move ${titleDisplay} up`}
                        className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-white hover:text-[#111827] disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveCard(index, 1)}
                        disabled={index === cards.length - 1}
                        title="Move card down"
                        aria-label={`Move ${titleDisplay} down`}
                        className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-white hover:text-[#111827] disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleExpand(card.id)}
                        title={isExpanded ? 'Collapse card' : 'Expand card'}
                        aria-label={
                          isExpanded
                            ? `Collapse ${titleDisplay}`
                            : `Expand ${titleDisplay}`
                        }
                        className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-white hover:text-[#111827]"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCard(card)}
                        title="Delete card"
                        aria-label={`Delete ${titleDisplay}`}
                        className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Card Editor */}
                  {isExpanded && (
                    <div className="space-y-4 p-4 sm:p-5">
                      <div>
                        <label
                          htmlFor={`quick-info-title-${card.id}`}
                          className={LABEL_CLS}
                        >
                          Card Title
                        </label>
                        <input
                          id={`quick-info-title-${card.id}`}
                          type="text"
                          value={card.title}
                          onChange={(e) =>
                            handleUpdateCard(card.id, { title: e.target.value })
                          }
                          placeholder="e.g. Haneda Bus"
                          className={INPUT_CLS}
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className={LABEL_CLS}>Card Details</span>
                          <span className="mb-1.5 text-[11px] text-[#64748B]">
                            Use{' '}
                            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px] text-[#0F766E]">
                              `Location Name`
                            </code>{' '}
                            or <strong>Copy Tag</strong> for 1-tap copy
                          </span>
                        </div>
                        <RichTextEditor
                          id={`quick-info-editor-${card.id}`}
                          value={card.content}
                          onChange={(nextHtml) =>
                            handleUpdateCard(card.id, { content: nextHtml })
                          }
                          enableCopyQuote
                          minHeightClass="min-h-[180px] sm:min-h-[220px]"
                          ariaLabel={`${titleDisplay} content editor`}
                          placeholder="Add bus stop numbers, fare tips, addresses... Wrap location names in `backticks` or click Copy Tag to make them one-tap copyable."
                        />
                      </div>
                    </div>
                  )}
                </section>
              )
            })}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={handleAddCard}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#F8FAFC]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Another Quick Info Card</span>
              </button>
            </div>
          </div>
        )
      ) : (
        /* Live Preview Mode */
        <section className={CARD_CLS}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#111827]">
                Live Preview (Interactive One-Tap Copy)
              </h3>
              <p className="text-xs text-[#64748B]">
                Tap any copy tag or quote block below to test how it behaves on
                the main site.
              </p>
            </div>
            {copiedToast && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white shadow-xs"
                style={{ backgroundColor: activePalette.tokens.botanical }}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                <span className="max-w-[260px] truncate">
                  Copied “{copiedToast}”
                </span>
              </span>
            )}
          </div>

          {cards.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-8 text-center text-xs text-[#64748B] italic">
              No Quick Info cards yet. Switch back to Edit and click Add Card.
            </p>
          ) : (
            <div className="space-y-4">
              {cards.map((card, idx) => {
                const accent = previewAccents[idx % previewAccents.length]
                const heading = card.title.trim() || `Quick Info ${idx + 1}`
                const empty = isRichTextEmpty(card.content)
                return (
                  <article
                    key={card.id}
                    className="relative overflow-hidden rounded-2xl border p-5"
                    style={{
                      backgroundColor: activePalette.tokens.paper,
                      borderColor: activePalette.tokens.border,
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-[3px]"
                      style={{ backgroundColor: accent }}
                      aria-hidden="true"
                    />
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: accent }}
                        aria-hidden="true"
                      />
                      <h4
                        className="font-editorial text-base font-bold text-balance sm:text-lg"
                        style={{ color: activePalette.tokens.ink }}
                      >
                        {formatNoOrphans(heading, { mode: 'title' })}
                      </h4>
                    </div>
                    <div
                      className="my-3 border-t"
                      style={{ borderColor: activePalette.tokens.border }}
                      aria-hidden="true"
                    />
                    {empty ? (
                      <p className="text-xs text-[#64748B] italic">
                        No details added yet.
                      </p>
                    ) : (
                      <QuickInfoRichText
                        html={card.content}
                        activePalette={activePalette}
                        onCopied={handleCopiedPreview}
                      />
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
