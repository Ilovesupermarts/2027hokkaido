import { Plus, Trash2, Wallet } from 'lucide-react'
import type { BudgetCategory, ItineraryBundle } from '../../types/itinerary'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface BudgetSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

export function BudgetSection({ bundle, onChange }: BudgetSectionProps) {
  const { budgetBreakdown, tripMetadata } = bundle
  const rate = tripMetadata.jpyPerUsd > 0 ? tripMetadata.jpyPerUsd : 150
  const totalJpy = budgetBreakdown.reduce((sum, c) => sum + c.estimatedJpy, 0)
  const totalUsd = Math.round(totalJpy / rate)

  const updateCat = (
    id: string,
    updater: (cat: BudgetCategory) => BudgetCategory,
  ) => {
    onChange((prev) => ({
      ...prev,
      budgetBreakdown: prev.budgetBreakdown.map((c) =>
        c.id === id ? updater(c) : c,
      ),
    }))
  }

  const addCat = () => {
    const item: BudgetCategory = {
      id: `b-${Date.now()}`,
      label: 'New Expense Category',
      estimatedJpy: 20000,
      notes: '',
    }
    onChange((prev) => ({
      ...prev,
      budgetBreakdown: [...prev.budgetBreakdown, item],
    }))
  }

  const removeCat = (id: string) => {
    onChange((prev) => ({
      ...prev,
      budgetBreakdown: prev.budgetBreakdown.filter((c) => c.id !== id),
    }))
  }

  return (
    <div className="space-y-5">
      {/* Live Total Summary */}
      <section className="rounded-2xl bg-[#1B365D] p-5 text-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-white/75 uppercase">
              Total Estimated Family Budget
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <span className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                ¥{totalJpy.toLocaleString('en-US')}
              </span>
              <span className="font-mono-code text-sm font-semibold text-sky-200">
                ≈ ${totalUsd.toLocaleString('en-US')} USD
              </span>
            </div>
            <p className="mt-1 text-xs text-white/75">
              Calculated at ¥{rate} per $1 USD (editable in Overview & Dates).
            </p>
          </div>
          <button
            type="button"
            onClick={addCat}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#1B365D] transition-colors hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Category</span>
          </button>
        </div>
      </section>

      {/* Category Rows */}
      <section className={CARD_CLS}>
        <div className="flex items-center gap-2 border-b border-[#F1F5F9] pb-3.5">
          <Wallet className="h-4.5 w-4.5 text-[#1B365D]" />
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              Budget Breakdown ({budgetBreakdown.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Adjust JPY estimates and notes for each trip expense category.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3.5">
          {budgetBreakdown.map((cat) => {
            const pct =
              totalJpy > 0 ? Math.round((cat.estimatedJpy / totalJpy) * 100) : 0
            const usd = Math.round(cat.estimatedJpy / rate)
            return (
              <div
                key={cat.id}
                className="rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
              >
                <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className={LABEL_CLS}>Category Label</label>
                    <input
                      type="text"
                      value={cat.label}
                      onChange={(e) =>
                        updateCat(cat.id, (c) => ({
                          ...c,
                          label: e.target.value,
                        }))
                      }
                      className={INPUT_CLS}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className={LABEL_CLS}>Estimated JPY (¥)</label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={cat.estimatedJpy}
                      onChange={(e) =>
                        updateCat(cat.id, (c) => ({
                          ...c,
                          estimatedJpy: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className={`${INPUT_CLS} font-mono-code font-semibold`}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <div className="rounded-xl border border-[#E5E9F0] bg-white px-3 py-2 font-mono-code text-xs text-[#334155]">
                      ≈ ${usd.toLocaleString('en-US')} USD ·{' '}
                      <strong className="text-[#1B365D]">{pct}%</strong>
                    </div>
                  </div>

                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeCat(cat.id)}
                      className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${cat.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="sm:col-span-12">
                    <label className={LABEL_CLS}>Notes</label>
                    <input
                      type="text"
                      value={cat.notes}
                      onChange={(e) =>
                        updateCat(cat.id, (c) => ({
                          ...c,
                          notes: e.target.value,
                        }))
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
