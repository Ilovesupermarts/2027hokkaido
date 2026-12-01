import { Luggage, MessageCircle, Plus, Trash2 } from 'lucide-react'
import type {
  ItineraryBundle,
  PackingItem,
  PhraseItem,
} from '../../types/itinerary'
import { CARD_CLS, INPUT_CLS, LABEL_CLS, SELECT_CLS } from '../ui'

interface PackingPhrasesSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

const PACKING_CATEGORIES: PackingItem['category'][] = [
  'Clothing & Layers',
  'Snow Footwear',
  'Kids Essentials',
  'Documents & Tech',
  'Onsen & Comfort',
]

export function PackingPhrasesSection({
  bundle,
  onChange,
}: PackingPhrasesSectionProps) {
  const { packingList, phrases } = bundle

  const updatePackItem = (
    id: string,
    updater: (item: PackingItem) => PackingItem,
  ) => {
    onChange((prev) => ({
      ...prev,
      packingList: prev.packingList.map((i) => (i.id === id ? updater(i) : i)),
    }))
  }

  const addPackItem = () => {
    const item: PackingItem = {
      id: `pack-${Date.now()}`,
      category: 'Kids Essentials',
      label: 'New packing item',
      detail: '',
    }
    onChange((prev) => ({
      ...prev,
      packingList: [...prev.packingList, item],
    }))
  }

  const removePackItem = (id: string) => {
    onChange((prev) => ({
      ...prev,
      packingList: prev.packingList.filter((i) => i.id !== id),
    }))
  }

  const updatePhrase = (
    id: string,
    updater: (item: PhraseItem) => PhraseItem,
  ) => {
    onChange((prev) => ({
      ...prev,
      phrases: prev.phrases.map((p) => (p.id === id ? updater(p) : p)),
    }))
  }

  const addPhrase = () => {
    const item: PhraseItem = {
      id: `ph-${Date.now()}`,
      context: 'General',
      japanese: '',
      romaji: '',
      english: '',
    }
    onChange((prev) => ({
      ...prev,
      phrases: [...prev.phrases, item],
    }))
  }

  const removePhrase = (id: string) => {
    onChange((prev) => ({
      ...prev,
      phrases: prev.phrases.filter((p) => p.id !== id),
    }))
  }

  return (
    <div className="space-y-6">
      {/* Default Packing Checklist */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div className="flex items-center gap-2">
            <Luggage className="h-4.5 w-4.5 text-[#B47616]" />
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Default Winter Packing Checklist ({packingList.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Master packing items shown to all family members in the Trip
                Info Hub.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addPackItem}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Packing Item</span>
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {packingList.map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-1 items-end gap-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-3.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <label className={LABEL_CLS}>Category</label>
                <select
                  value={item.category}
                  onChange={(e) =>
                    updatePackItem(item.id, (i) => ({
                      ...i,
                      category: e.target.value as PackingItem['category'],
                    }))
                  }
                  className={SELECT_CLS}
                >
                  {PACKING_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className={LABEL_CLS}>Item Label</label>
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) =>
                    updatePackItem(item.id, (i) => ({
                      ...i,
                      label: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-4">
                <label className={LABEL_CLS}>Helpful Detail</label>
                <input
                  type="text"
                  value={item.detail}
                  onChange={(e) =>
                    updatePackItem(item.id, (i) => ({
                      ...i,
                      detail: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex items-center justify-end gap-1 sm:col-span-1">
                <button
                  type="button"
                  onClick={() => removePackItem(item.id)}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                  aria-label={`Remove ${item.label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Useful Japanese Phrases */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4.5 w-4.5 text-[#C85A32]" />
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Handy Japanese Phrases ({phrases.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Tap-to-copy phrases for restaurants, taxis, hotels, and transit.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addPhrase}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Phrase</span>
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {phrases.map((phrase) => (
            <div
              key={phrase.id}
              className="grid grid-cols-1 items-end gap-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-3.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Context</label>
                <input
                  type="text"
                  value={phrase.context}
                  onChange={(e) =>
                    updatePhrase(phrase.id, (p) => ({
                      ...p,
                      context: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-3">
                <label className={LABEL_CLS}>Japanese</label>
                <input
                  type="text"
                  value={phrase.japanese}
                  onChange={(e) =>
                    updatePhrase(phrase.id, (p) => ({
                      ...p,
                      japanese: e.target.value,
                    }))
                  }
                  className={`${INPUT_CLS} font-jp`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className={LABEL_CLS}>Romaji</label>
                <input
                  type="text"
                  value={phrase.romaji}
                  onChange={(e) =>
                    updatePhrase(phrase.id, (p) => ({
                      ...p,
                      romaji: e.target.value,
                    }))
                  }
                  className={`${INPUT_CLS} font-mono-code`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className={LABEL_CLS}>English</label>
                <input
                  type="text"
                  value={phrase.english}
                  onChange={(e) =>
                    updatePhrase(phrase.id, (p) => ({
                      ...p,
                      english: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => removePhrase(phrase.id)}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove phrase"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
