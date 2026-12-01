import {
  BedDouble,
  Check,
  CheckSquare,
  Copy,
  Luggage,
  MapPin,
  MessageCircle,
  PhoneCall,
  Plane,
  Plus,
  RotateCcw,
  ShieldAlert,
  Snowflake,
  Square,
  TrainFront,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BOOKING_META } from '../data/categories'
import type { ItineraryBundle, PackingItem } from '../types/itinerary'

const PACKING_STORAGE_KEY = 'hokkaido2027_packing_v1'

interface StoredPackingState {
  checkedIds: string[]
  customItems: PackingItem[]
}

function loadPackingState(defaultPackingList: PackingItem[]): StoredPackingState {
  try {
    const raw = window.localStorage.getItem(PACKING_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StoredPackingState
      if (Array.isArray(parsed.checkedIds) && Array.isArray(parsed.customItems)) {
        return parsed
      }
    }
  } catch {
    // fallback to defaults
  }
  return {
    checkedIds: defaultPackingList
      .filter((i) => i.defaultChecked)
      .map((i) => i.id),
    customItems: [],
  }
}

interface TripInfoHubProps {
  bundle: ItineraryBundle
  circuitRoute: string
  onJumpToStop: (stopId: string) => void
}

const PACKING_CATEGORIES: PackingItem['category'][] = [
  'Clothing & Layers',
  'Snow Footwear',
  'Kids Essentials',
  'Documents & Tech',
  'Onsen & Comfort',
]

const ONSEN_RULES = [
  {
    step: '01',
    title: 'Wash before soaking',
    desc: 'Sit on the small stool at the shower stations and rinse thoroughly with soap before entering any hot-spring pool.',
  },
  {
    step: '02',
    title: 'Keep towels out of the water',
    desc: 'Place your small modesty towel folded neatly on your head or on the dry rock edge — never dip it into the bath.',
  },
  {
    step: '03',
    title: 'Swimsuits only in family pools',
    desc: 'Traditional Japanese onsens are enjoyed nude (gender-separated). Dai-ichi Takimotokan also offers a heated swimsuit-friendly kids pool!',
  },
  {
    step: '04',
    title: 'Hydrate & take it slow',
    desc: 'Hokkaido mineral waters run 40–42°C. Have kids soak 5–10 minutes at a time and drink cold water afterward.',
  },
]

export function TripInfoHub({
  bundle,
  circuitRoute,
  onJumpToStop,
}: TripInfoHubProps) {
  const {
    tripMetadata,
    days,
    flights,
    accommodations,
    transitGuide,
    packingList,
    phrases,
    budgetBreakdown,
  } = bundle

  const [packingState, setPackingState] = useState<StoredPackingState>(() =>
    loadPackingState(packingList),
  )
  const [newItemLabel, setNewItemLabel] = useState('')
  const [newItemCategory, setNewItemCategory] =
    useState<PackingItem['category']>('Kids Essentials')
  const [currency, setCurrency] = useState<'JPY' | 'USD'>('JPY')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PACKING_STORAGE_KEY,
        JSON.stringify(packingState),
      )
    } catch {
      // ignore storage errors
    }
  }, [packingState])

  const allPackingItems = useMemo(
    () => [...packingList, ...packingState.customItems],
    [packingList, packingState.customItems],
  )

  const checkedSet = useMemo(
    () => new Set(packingState.checkedIds),
    [packingState.checkedIds],
  )

  const packingDoneCount = allPackingItems.filter((item) =>
    checkedSet.has(item.id),
  ).length
  const packingProgressPct =
    allPackingItems.length > 0
      ? Math.round((packingDoneCount / allPackingItems.length) * 100)
      : 0

  const togglePackingItem = (id: string) => {
    setPackingState((prev) => {
      const exists = prev.checkedIds.includes(id)
      return {
        ...prev,
        checkedIds: exists
          ? prev.checkedIds.filter((item) => item !== id)
          : [...prev.checkedIds, id],
      }
    })
  }

  const handleAddPackingItem = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newItemLabel.trim()
    if (!trimmed) return
    const item: PackingItem = {
      id: `custom-${Date.now()}`,
      category: newItemCategory,
      label: trimmed,
      detail: 'Custom family item',
    }
    setPackingState((prev) => ({
      ...prev,
      customItems: [...prev.customItems, item],
    }))
    setNewItemLabel('')
  }

  const removeCustomItem = (id: string) => {
    setPackingState((prev) => ({
      checkedIds: prev.checkedIds.filter((item) => item !== id),
      customItems: prev.customItems.filter((item) => item.id !== id),
    }))
  }

  const resetPackingList = () => {
    setPackingState({
      checkedIds: packingList.filter((i) => i.defaultChecked).map((i) => i.id),
      customItems: [],
    })
  }

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedKey(key)
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev))
    }, 1800)
  }

  const totalBudgetJpy = useMemo(
    () => budgetBreakdown.reduce((sum, cat) => sum + cat.estimatedJpy, 0),
    [budgetBreakdown],
  )

  const totalNights = Math.max(0, days.length - 1)

  const formatMoney = (jpy: number) => {
    if (currency === 'JPY') {
      return `¥${jpy.toLocaleString('en-US')}`
    }
    const rate = tripMetadata.jpyPerUsd > 0 ? tripMetadata.jpyPerUsd : 150
    const usd = Math.round(jpy / rate)
    return `$${usd.toLocaleString('en-US')}`
  }

  const bannerUrl = `${import.meta.env.BASE_URL}hokkaido-banner.jpg`

  return (
    <main className="thin-scrollbar flex-1 overflow-y-auto bg-[#F6F7F9]">
      <div className="mx-auto max-w-6xl space-y-6 px-3 py-4 sm:space-y-8 sm:px-6 sm:py-8">
        {/* Editorial Hero Card */}
        <section className="overflow-hidden rounded-2xl border border-[#E5E9F0] bg-white shadow-xs sm:rounded-3xl">
          <div className="relative h-44 w-full overflow-hidden bg-[#1B365D] sm:h-64">
            <img
              src={bannerUrl}
              alt="Snowy Otaru canal and Mount Yotei winter woodblock illustration"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F1E36]/92 via-[#0F1E36]/40 to-transparent" />
            <div className="absolute right-0 bottom-0 left-0 p-4 text-white sm:p-7">
              <span className="inline-block rounded-md bg-white/15 px-2 py-0.5 font-mono-code text-[10px] font-semibold tracking-wide text-white/95 backdrop-blur-sm sm:px-2.5 sm:py-1 sm:text-[11px]">
                TRIP INFO HUB · {tripMetadata.dateRange.toUpperCase()}
              </span>
              <h2 className="mt-1.5 text-xl font-extrabold tracking-tight sm:mt-2 sm:text-3xl">
                {tripMetadata.title} Family Travel Dossier
              </h2>
              <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-white/85 sm:text-sm">
                Flights, station-linked hotels, JR Hokkaido rail strategy,
                interactive winter packing checklist, budget estimate, and
                essential Japanese phrases.
              </p>
            </div>
          </div>

          {/* Key Trip Facts Strip */}
          <div className="grid grid-cols-1 divide-y divide-[#F1F5F9] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center gap-3 p-4 sm:px-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D]/8 text-[#1B365D]">
                <Users className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                  Travelers
                </div>
                <div className="text-sm font-bold text-[#111827]">
                  {tripMetadata.travelers}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 sm:px-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3B6E8C]/10 text-[#254E7A]">
                <Snowflake className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                  Climate & Gear
                </div>
                <div className="text-sm font-bold text-[#111827]">
                  {tripMetadata.season}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 sm:px-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C85A32]/10 text-[#C85A32]">
                <TrainFront className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                  Circuit Route
                </div>
                <div className="text-sm font-bold text-[#111827]">
                  {circuitRoute || 'Custom Route'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Flights & Emergency Contacts Row */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Flights */}
          <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs lg:col-span-2">
            <div className="flex items-center gap-2">
              <Plane className="h-5 w-5 text-[#1B365D]" />
              <h3 className="text-base font-bold text-[#111827]">
                Flights & Shinkansen Return
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Fly into New Chitose (CTS) to start in Sapporo, then ride the
              Shinkansen Hayabusa south from Hakodate under the Tsugaru Strait
              straight into Tokyo Station.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {flights.map((flight) => (
                <div
                  key={flight.id}
                  className="rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#1B365D] px-2 py-0.5 font-mono-code text-[10px] font-semibold text-white uppercase">
                      {flight.direction}
                    </span>
                    <span className="font-mono-code text-xs font-semibold text-[#475569]">
                      {flight.date}
                    </span>
                  </div>
                  <div className="mt-2.5 font-display text-lg font-extrabold text-[#111827]">
                    {flight.airports}
                  </div>
                  <div className="text-xs font-medium text-[#475569]">
                    {flight.route}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#E5E9F0] pt-2.5 font-mono-code text-xs text-[#1E293B]">
                    <span>
                      {flight.departureTime} → {flight.arrivalTime}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {flight.duration}
                    </span>
                  </div>
                  <div className="mt-1 font-mono-code text-[11px] text-[#64748B]">
                    {flight.flightCode}
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
                    {flight.notes}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Emergency & Quick Contacts */}
          <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#C85A32]" />
              <h3 className="text-base font-bold text-[#111827]">
                Emergency & Support
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Keep these saved on both parents’ phones for winter travel peace
              of mind.
            </p>
            <div className="mt-4 space-y-2.5">
              {tripMetadata.emergencyContacts.map((contact, idx) => (
                <div
                  key={`${contact.label}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827]">
                      {contact.label}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {contact.note}
                    </div>
                  </div>
                  <a
                    href={`tel:${contact.number.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-mono-code text-xs font-bold text-[#1B365D] shadow-2xs ring-1 ring-[#DCE2EC] transition-colors hover:bg-[#1B365D] hover:text-white"
                  >
                    <PhoneCall className="h-3 w-3" />
                    {contact.number}
                  </a>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Accommodations Directory */}
        <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BedDouble className="h-5 w-5 text-[#1E7A6E]" />
              <h3 className="text-base font-bold text-[#111827]">
                Accommodations Directory (
                {totalNights > 0
                  ? `${totalNights} ${totalNights === 1 ? 'Night' : 'Nights'}`
                  : `${accommodations.length} Stays`}
                )
              </h3>
            </div>
            <span className="text-xs text-[#64748B]">
              Tap “Show on Map” to jump straight to any hotel pin
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {accommodations.map((hotel) => {
              const badge = BOOKING_META[hotel.status]
              const isCopied = copiedKey === hotel.id
              return (
                <div
                  key={hotel.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-code text-xs font-semibold text-[#1E7A6E]">
                        {hotel.dates} · {hotel.nights}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-[15px] font-bold text-[#111827]">
                      {hotel.name}
                    </h4>
                    <div className="font-jp text-xs text-[#64748B]">
                      {hotel.japaneseName} · {hotel.city}
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#374151]">
                      <span className="font-semibold text-[#1B365D]">
                        Family highlight:{' '}
                      </span>
                      {hotel.familyPerk}
                    </p>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E9F0] pt-3">
                    <div className="font-mono-code text-[11px] text-[#64748B]">
                      In {hotel.checkIn} · Out {hotel.checkOut}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            hotel.id,
                            `${hotel.japaneseName} — ${hotel.address}`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition-colors hover:text-[#111827]"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy JP</span>
                          </>
                        )}
                      </button>
                      {hotel.stopId && (
                        <button
                          type="button"
                          onClick={() => onJumpToStop(hotel.stopId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1B365D] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#142947]"
                        >
                          <MapPin className="h-3 w-3" />
                          <span>Show on Map</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* JR Rail & Winter Logistics */}
        <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <TrainFront className="h-5 w-5 text-[#1B365D]" />
            <h3 className="text-base font-bold text-[#111827]">
              Rail, Transit & Luggage Playbook
            </h3>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {transitGuide.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
              >
                <span className="inline-block rounded-md bg-[#1B365D]/10 px-2 py-0.5 text-[10px] font-bold text-[#1B365D]">
                  {item.badge}
                </span>
                <h4 className="mt-2 text-sm font-bold text-[#111827]">
                  {item.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                  {item.description}
                </p>
                <ul className="mt-3 space-y-1.5 border-t border-[#E5E9F0] pt-2.5">
                  {item.tips.map((tip, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#334155]"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C85A32]" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Packing Checklist + Budget Estimator */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Interactive Packing Checklist */}
          <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Luggage className="h-5 w-5 text-[#B47616]" />
                <h3 className="text-base font-bold text-[#111827]">
                  Winter Family Packing Checklist
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-code text-xs font-semibold text-[#1E7A6E]">
                  {packingDoneCount}/{allPackingItems.length} ({packingProgressPct}%)
                </span>
                <button
                  type="button"
                  onClick={resetPackingList}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E9F0] px-2 py-1 text-[11px] font-medium text-[#64748B] hover:bg-slate-50 hover:text-[#111827]"
                  title="Reset packing checklist"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#1E7A6E] transition-all duration-300"
                style={{ width: `${packingProgressPct}%` }}
              />
            </div>

            {/* Add Custom Item Form */}
            <form
              onSubmit={handleAddPackingItem}
              className="mt-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                id="add-packing-input"
                type="text"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="Add custom family item (e.g., kids' snow pants)..."
                className="flex-1 rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1B365D] focus:bg-white focus:outline-none"
              />
              <select
                aria-label="Packing category"
                value={newItemCategory}
                onChange={(e) =>
                  setNewItemCategory(e.target.value as PackingItem['category'])
                }
                className="rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-2.5 py-2 text-xs font-medium text-[#334155] focus:border-[#1B365D] focus:outline-none"
              >
                {PACKING_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                id="add-packing-submit-btn"
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1B365D] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>

            {/* Grouped Checklist */}
            <div className="mt-5 space-y-4">
              {PACKING_CATEGORIES.map((cat) => {
                const items = allPackingItems.filter((i) => i.category === cat)
                if (items.length === 0) return null
                return (
                  <div key={cat}>
                    <h4 className="mb-2 text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                      {cat}
                    </h4>
                    <div className="space-y-1.5">
                      {items.map((item) => {
                        const isChecked = checkedSet.has(item.id)
                        const isCustom = item.id.startsWith('custom-')
                        return (
                          <div
                            key={item.id}
                            className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-emerald-200/70 bg-emerald-50/40'
                                : 'border-[#E5E9F0] bg-[#FAFBFD] hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => togglePackingItem(item.id)}
                              className="flex flex-1 items-start gap-2.5 text-left"
                            >
                              {isChecked ? (
                                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#1E7A6E]" />
                              ) : (
                                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                              )}
                              <div>
                                <div
                                  className={`text-xs font-semibold ${
                                    isChecked
                                      ? 'text-slate-500 line-through'
                                      : 'text-[#111827]'
                                  }`}
                                >
                                  {item.label}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#64748B]">
                                  {item.detail}
                                </div>
                              </div>
                            </button>
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => removeCustomItem(item.id)}
                                className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                aria-label={`Delete ${item.label}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Right Column: Budget Estimator + Onsen Etiquette */}
          <div className="space-y-6 lg:col-span-2">
            {/* Budget Estimator */}
            <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-[#1B365D]" />
                  <h3 className="text-base font-bold text-[#111827]">
                    Estimated Family Budget
                  </h3>
                </div>
                <div className="flex rounded-lg border border-[#E5E9F0] bg-[#F1F5F9] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCurrency('JPY')}
                    className={`rounded-md px-2 py-1 font-mono-code text-[11px] font-bold transition-colors ${
                      currency === 'JPY'
                        ? 'bg-white text-[#1B365D] shadow-2xs'
                        : 'text-[#64748B]'
                    }`}
                  >
                    JPY ¥
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`rounded-md px-2 py-1 font-mono-code text-[11px] font-bold transition-colors ${
                      currency === 'USD'
                        ? 'bg-white text-[#1B365D] shadow-2xs'
                        : 'text-[#64748B]'
                    }`}
                  >
                    USD $
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-[#1B365D] p-4 text-white">
                <div className="text-[11px] font-medium text-white/75">
                  On-the-ground estimate (excluding international airfare)
                </div>
                <div className="mt-1 font-display text-2xl font-extrabold tracking-tight">
                  {formatMoney(totalBudgetJpy)}
                </div>
                <div className="mt-1 text-[11px] text-white/80">
                  {tripMetadata.currencyNote}
                </div>
              </div>

              <div className="mt-4 space-y-3.5">
                {budgetBreakdown.map((cat) => {
                  const pct =
                    totalBudgetJpy > 0
                      ? Math.round((cat.estimatedJpy / totalBudgetJpy) * 100)
                      : 0
                  return (
                    <div key={cat.id}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-[#1E293B]">
                          {cat.label}
                        </span>
                        <span className="font-mono-code text-xs font-bold text-[#1B365D]">
                          {formatMoney(cat.estimatedJpy)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#3B6E8C]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {cat.notes}
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Family Onsen Etiquette */}
            <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs">
              <h3 className="text-base font-bold text-[#111827]">
                Quick Family Onsen Etiquette
              </h3>
              <div className="mt-3.5 space-y-3">
                {ONSEN_RULES.map((rule) => (
                  <div key={rule.step} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#1E7A6E]/10 font-mono-code text-[11px] font-bold text-[#1E7A6E]">
                      {rule.step}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#111827]">
                        {rule.title}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569]">
                        {rule.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* Useful Japanese Phrases */}
        <section className="rounded-2xl border border-[#E5E9F0] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-[#C85A32]" />
              <h3 className="text-base font-bold text-[#111827]">
                Handy Japanese Phrases for Families
              </h3>
            </div>
            <span className="text-xs text-[#64748B]">
              Click any card to copy the Japanese text
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {phrases.map((phrase) => {
              const isCopied = copiedKey === phrase.id
              return (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => copyText(phrase.id, phrase.japanese)}
                  className="group flex flex-col justify-between rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4 text-left transition-all hover:border-[#1B365D]/40 hover:bg-white"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                        {phrase.context}
                      </span>
                      <span className="text-[11px] font-semibold text-[#1B365D] opacity-80 group-hover:opacity-100">
                        {isCopied ? 'Copied!' : 'Copy'}
                      </span>
                    </div>
                    <div className="mt-2 font-jp text-sm font-bold text-[#111827]">
                      {phrase.japanese}
                    </div>
                    <div className="mt-1 font-mono-code text-[11px] text-[#1E7A6E]">
                      {phrase.romaji}
                    </div>
                  </div>
                  <div className="mt-2.5 border-t border-[#E5E9F0] pt-2 text-xs text-[#475569]">
                    {phrase.english}
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </main>
  )
}
