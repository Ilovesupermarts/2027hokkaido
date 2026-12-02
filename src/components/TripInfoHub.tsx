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
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { ItineraryBundle, PackingItem } from '../types/itinerary'
import type { InkScrollBridge } from '../theme/inkScrollBridge'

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
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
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
  activePalette,
  scrollBridge,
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

  const { tokens, swatches, budgetColors } = activePalette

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
    <main
      onScroll={(e) => {
        const el = e.currentTarget
        scrollBridge.notifyScroll(el.scrollTop, el.scrollHeight, el.clientHeight)
      }}
      className="thin-scrollbar relative z-10 flex-1 overflow-y-auto bg-transparent"
    >
      <div className="mx-auto max-w-6xl space-y-6 px-3 py-4 sm:space-y-8 sm:px-6 sm:py-8">
        {/* Editorial Hero Card */}
        <section className="washi-card overflow-hidden rounded-2xl border sm:rounded-3xl">
          <div
            className="relative h-48 w-full overflow-hidden sm:h-68"
            style={{ backgroundColor: tokens.ink }}
          >
            <img
              src={bannerUrl}
              alt="Snowy Otaru canal and Mount Yotei winter woodblock illustration"
              className="h-full w-full object-cover object-center"
            />
            {/* Sanzo Wada duotone scrim */}
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(to top, ${tokens.heroFrom} 0%, ${tokens.heroVia} 55%, ${tokens.heroTint} 100%)`,
              }}
            />

            {/* Floating Season Plate Seal (top-right) */}
            <div className="absolute top-3 right-3 hidden items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3 py-1 text-white backdrop-blur-md sm:flex">
              <span className="flex items-center -space-x-1">
                {swatches.slice(0, 4).map((sw) => (
                  <span
                    key={sw.hex}
                    className="h-2.5 w-2.5 rounded-full border border-white/70"
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </span>
              <span className="font-mono-code text-[10px] font-semibold tracking-wider text-white/95 uppercase">
                {activePalette.seasonKanji} {activePalette.seasonLabel} ·{' '}
                {activePalette.title}
              </span>
            </div>

            <div className="absolute right-0 bottom-0 left-0 p-4 text-white sm:p-7">
              <span
                className="inline-block rounded-full border border-white/25 px-2.5 py-0.5 font-mono-code text-[10px] font-semibold tracking-wide text-white backdrop-blur-sm sm:px-3 sm:py-1 sm:text-[11px]"
                style={{ backgroundColor: `${tokens.primary}C8` }}
              >
                TRIP INFO HUB · {tripMetadata.dateRange.toUpperCase()}
              </span>
              <h2 className="font-editorial mt-1.5 text-xl font-bold tracking-tight sm:mt-2 sm:text-3xl">
                {tripMetadata.title} Family Travel Dossier
              </h2>
              <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-white/88 sm:text-sm">
                Flights, station-linked hotels, JR Hokkaido rail strategy,
                interactive seasonal packing checklist, budget estimate, and
                essential Japanese phrases.
              </p>
            </div>
          </div>

          {/* Authentic Haishoku Jiten proportional color-block bar */}
          <div className="flex h-1.5 w-full" aria-hidden="true">
            {swatches.map((sw) => (
              <div
                key={sw.hex}
                style={{ width: `${sw.proportion}%`, backgroundColor: sw.hex }}
              />
            ))}
          </div>

          {/* Key Trip Facts Strip */}
          <div className="grid grid-cols-1 divide-y divide-[var(--wada-border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center gap-3 p-4 sm:px-6">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `${tokens.ink}14`,
                  color: tokens.ink,
                }}
              >
                <Users className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[var(--wada-ink-muted)] uppercase">
                  Travelers
                </div>
                <div className="text-sm font-bold text-[var(--wada-ink)]">
                  {tripMetadata.travelers}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 sm:px-6">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: tokens.secondarySoft,
                  color: tokens.secondaryDeep,
                }}
              >
                <Snowflake className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[var(--wada-ink-muted)] uppercase">
                  Climate & Gear
                </div>
                <div className="text-sm font-bold text-[var(--wada-ink)]">
                  {tripMetadata.season}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-4 sm:px-6">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: tokens.primarySoft,
                  color: tokens.primary,
                }}
              >
                <TrainFront className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[var(--wada-ink-muted)] uppercase">
                  Circuit Route
                </div>
                <div className="text-sm font-bold text-[var(--wada-ink)]">
                  {circuitRoute || 'Custom Route'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Flights & Emergency Contacts Row */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Flights */}
          <section className="washi-card rounded-2xl border p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <Plane
                className="h-5 w-5"
                style={{ color: tokens.secondary }}
              />
              <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                Flights & Shinkansen Return
              </h3>
            </div>
            <p className="mt-1 text-xs text-[var(--wada-ink-muted)]">
              Fly into New Chitose (CTS) to start in Sapporo, then ride the
              Shinkansen Hayabusa south from Hakodate under the Tsugaru Strait
              straight into Tokyo Station.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {flights.map((flight, idx) => {
                const badgeColor =
                  idx % 2 === 0 ? tokens.secondary : tokens.primary
                return (
                  <div
                    key={flight.id}
                    className="washi-inset relative overflow-hidden rounded-xl border p-4"
                  >
                    <span
                      className="absolute inset-x-0 top-0 h-[3px]"
                      style={{ backgroundColor: badgeColor }}
                      aria-hidden="true"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-md px-2 py-0.5 font-mono-code text-[10px] font-bold text-white uppercase"
                        style={{ backgroundColor: badgeColor }}
                      >
                        {flight.direction}
                      </span>
                      <span className="font-mono-code text-xs font-semibold text-[var(--wada-ink-soft)]">
                        {flight.date}
                      </span>
                    </div>
                    <div className="mt-2.5 font-display text-lg font-extrabold text-[var(--wada-ink)]">
                      {flight.airports}
                    </div>
                    <div className="text-xs font-medium text-[var(--wada-ink-soft)]">
                      {flight.route}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[var(--wada-border)] pt-2.5 font-mono-code text-xs text-[var(--wada-ink)]">
                      <span>
                        {flight.departureTime} → {flight.arrivalTime}
                      </span>
                      <span className="text-[11px] text-[var(--wada-ink-muted)]">
                        {flight.duration}
                      </span>
                    </div>
                    <div className="mt-1 font-mono-code text-[11px] text-[var(--wada-ink-muted)]">
                      {flight.flightCode}
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                      {flight.notes}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Emergency & Quick Contacts */}
          <section className="washi-card rounded-2xl border p-5">
            <div className="flex items-center gap-2">
              <ShieldAlert
                className="h-5 w-5"
                style={{ color: tokens.primary }}
              />
              <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                Emergency & Support
              </h3>
            </div>
            <p className="mt-1 text-xs text-[var(--wada-ink-muted)]">
              Keep these saved on both parents’ phones for peace of mind while
              traveling.
            </p>
            <div className="mt-4 space-y-2.5">
              {tripMetadata.emergencyContacts.map((contact, idx) => (
                <div
                  key={`${contact.label}-${idx}`}
                  className="washi-inset flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--wada-ink)]">
                      {contact.label}
                    </div>
                    <div className="text-[11px] text-[var(--wada-ink-muted)]">
                      {contact.note}
                    </div>
                  </div>
                  <a
                    href={`tel:${contact.number.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono-code text-xs font-bold shadow-2xs transition-all hover:text-white"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.9)',
                      borderColor: `${tokens.primary}35`,
                      color: tokens.primaryDeep,
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = tokens.primary
                      e.currentTarget.style.color = '#ffffff'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor =
                        'rgba(255,255,255,0.9)'
                      e.currentTarget.style.color = tokens.primaryDeep
                    }}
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
        <section className="washi-card rounded-2xl border p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BedDouble
                className="h-5 w-5"
                style={{ color: tokens.botanical }}
              />
              <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                Accommodations Directory (
                {totalNights > 0
                  ? `${totalNights} ${totalNights === 1 ? 'Night' : 'Nights'}`
                  : `${accommodations.length} Stays`}
                )
              </h3>
            </div>
            <span className="text-xs text-[var(--wada-ink-muted)]">
              Tap “Show on Map” to jump straight to any hotel pin
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {accommodations.map((hotel, idx) => {
              const badge = BOOKING_META[hotel.status]
              const isCopied = copiedKey === hotel.id
              const stayAccent =
                activePalette.dayColors[(idx * 2) % activePalette.dayColors.length]
              return (
                <div
                  key={hotel.id}
                  className="washi-inset relative flex flex-col justify-between overflow-hidden rounded-xl border p-4"
                >
                  <span
                    className="absolute inset-y-0 left-0 w-[3.5px]"
                    style={{ backgroundColor: stayAccent }}
                    aria-hidden="true"
                  />
                  <div className="pl-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="font-mono-code text-xs font-bold"
                        style={{ color: stayAccent }}
                      >
                        {hotel.dates} · {hotel.nights}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-[15px] font-bold text-[var(--wada-ink)]">
                      {hotel.name}
                    </h4>
                    <div className="font-jp text-xs text-[var(--wada-ink-muted)]">
                      {hotel.japaneseName} · {hotel.city}
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                      <span
                        className="font-bold"
                        style={{ color: tokens.ink }}
                      >
                        Family highlight:{' '}
                      </span>
                      {hotel.familyPerk}
                    </p>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wada-border)] pt-3 pl-1">
                    <div className="font-mono-code text-[11px] text-[var(--wada-ink-muted)]">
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--wada-border)] bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-[var(--wada-ink-soft)] transition-colors hover:bg-white hover:text-[var(--wada-ink)]"
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="h-3 w-3"
                              style={{ color: tokens.botanical }}
                            />
                            <span style={{ color: tokens.botanicalDeep }}>
                              Copied
                            </span>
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
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition-transform hover:scale-[1.02]"
                          style={{ backgroundColor: stayAccent }}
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
        <section className="washi-card rounded-2xl border p-5">
          <div className="flex items-center gap-2">
            <TrainFront
              className="h-5 w-5"
              style={{ color: tokens.ink }}
            />
            <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
              Rail, Transit & Luggage Playbook
            </h3>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {transitGuide.map((item, idx) => {
              const cardPigment =
                [tokens.secondary, tokens.primary, tokens.botanical][idx % 3]
              const cardSoft =
                [
                  tokens.secondarySoft,
                  tokens.primarySoft,
                  tokens.botanicalSoft,
                ][idx % 3]
              return (
                <div
                  key={item.id}
                  className="washi-inset rounded-xl border p-4"
                >
                  <span
                    className="inline-block rounded-md px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: cardSoft,
                      color: cardPigment,
                    }}
                  >
                    {item.badge}
                  </span>
                  <h4 className="mt-2 text-sm font-bold text-[var(--wada-ink)]">
                    {item.title}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                    {item.description}
                  </p>
                  <ul className="mt-3 space-y-1.5 border-t border-[var(--wada-border)] pt-2.5">
                    {item.tips.map((tip, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--wada-ink-soft)]"
                      >
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: cardPigment }}
                        />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        </section>

        {/* Interactive Packing Checklist + Budget Estimator */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Interactive Packing Checklist */}
          <section className="washi-card rounded-2xl border p-5 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Luggage
                  className="h-5 w-5"
                  style={{ color: tokens.tertiary }}
                />
                <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                  Family Packing Checklist
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="font-mono-code text-xs font-bold"
                  style={{ color: tokens.botanicalDeep }}
                >
                  {packingDoneCount}/{allPackingItems.length} ({packingProgressPct}%)
                </span>
                <button
                  type="button"
                  onClick={resetPackingList}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--wada-border)] bg-white/75 px-2 py-1 text-[11px] font-medium text-[var(--wada-ink-muted)] hover:bg-white hover:text-[var(--wada-ink)]"
                  title="Reset packing checklist"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Seasonal Ink Gradient Progress Bar */}
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/8">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${packingProgressPct}%`,
                  background: `linear-gradient(90deg, ${tokens.secondary}, ${tokens.botanical}, ${tokens.tertiary})`,
                }}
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
                className="flex-1 rounded-xl border border-[var(--wada-border)] bg-white/85 px-3 py-2 text-xs text-[var(--wada-ink)] placeholder:text-[var(--wada-ink-muted)]/75 focus:border-[var(--wada-primary)] focus:bg-white focus:outline-none"
              />
              <select
                aria-label="Packing category"
                value={newItemCategory}
                onChange={(e) =>
                  setNewItemCategory(e.target.value as PackingItem['category'])
                }
                className="rounded-xl border border-[var(--wada-border)] bg-white/85 px-2.5 py-2 text-xs font-medium text-[var(--wada-ink)] focus:border-[var(--wada-primary)] focus:outline-none"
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
                className="inline-flex items-center justify-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: tokens.ink }}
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
                    <h4 className="mb-2 text-[11px] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                      {cat}
                    </h4>
                    <div className="space-y-1.5">
                      {items.map((item) => {
                        const isChecked = checkedSet.has(item.id)
                        const isCustom = item.id.startsWith('custom-')
                        return (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors"
                            style={
                              isChecked
                                ? {
                                    borderColor: `${tokens.botanical}45`,
                                    backgroundColor: tokens.botanicalSoft,
                                  }
                                : {
                                    borderColor: tokens.border,
                                    backgroundColor: 'rgba(255,255,255,0.62)',
                                  }
                            }
                          >
                            <button
                              type="button"
                              onClick={() => togglePackingItem(item.id)}
                              className="flex flex-1 items-start gap-2.5 text-left"
                            >
                              {isChecked ? (
                                <CheckSquare
                                  className="mt-0.5 h-4 w-4 shrink-0"
                                  style={{ color: tokens.botanical }}
                                />
                              ) : (
                                <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--wada-ink-muted)]/60" />
                              )}
                              <div>
                                <div
                                  className={`text-xs font-semibold ${
                                    isChecked
                                      ? 'text-[var(--wada-ink-muted)] line-through'
                                      : 'text-[var(--wada-ink)]'
                                  }`}
                                >
                                  {item.label}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[var(--wada-ink-muted)]">
                                  {item.detail}
                                </div>
                              </div>
                            </button>
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => removeCustomItem(item.id)}
                                className="rounded-md p-1 text-[var(--wada-ink-muted)] hover:bg-red-50 hover:text-red-600"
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
            <section className="washi-card rounded-2xl border p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet
                    className="h-5 w-5"
                    style={{ color: tokens.primary }}
                  />
                  <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                    Estimated Family Budget
                  </h3>
                </div>
                <div className="flex rounded-lg border border-[var(--wada-border)] bg-white/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => setCurrency('JPY')}
                    className={`rounded-md px-2 py-1 font-mono-code text-[11px] font-bold transition-colors ${
                      currency === 'JPY'
                        ? 'text-white shadow-2xs'
                        : 'text-[var(--wada-ink-muted)]'
                    }`}
                    style={
                      currency === 'JPY'
                        ? { backgroundColor: tokens.ink }
                        : undefined
                    }
                  >
                    JPY ¥
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`rounded-md px-2 py-1 font-mono-code text-[11px] font-bold transition-colors ${
                      currency === 'USD'
                        ? 'text-white shadow-2xs'
                        : 'text-[var(--wada-ink-muted)]'
                    }`}
                    style={
                      currency === 'USD'
                        ? { backgroundColor: tokens.ink }
                        : undefined
                    }
                  >
                    USD $
                  </button>
                </div>
              </div>

              {/* Editorial Color-Blocked Total Card */}
              <div
                className="relative mt-4 overflow-hidden rounded-xl p-4 text-white shadow-sm"
                style={{
                  background: `linear-gradient(135deg, ${tokens.ink} 0%, ${tokens.secondaryDeep} 100%)`,
                }}
              >
                <div className="text-[11px] font-medium text-white/80">
                  On-the-ground estimate (excluding international airfare)
                </div>
                <div className="font-editorial mt-1 text-2xl font-bold tracking-tight">
                  {formatMoney(totalBudgetJpy)}
                </div>
                <div className="mt-1 text-[11px] text-white/80">
                  {tripMetadata.currencyNote}
                </div>

                {/* Stacked Haishoku Multi-Pigment Proportion Bar */}
                {totalBudgetJpy > 0 && (
                  <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-white/15">
                    {budgetBreakdown.map((cat, idx) => {
                      const pct = (cat.estimatedJpy / totalBudgetJpy) * 100
                      const barColor = budgetColors[idx % budgetColors.length]
                      return (
                        <div
                          key={cat.id}
                          style={{
                            width: `${pct}%`,
                            backgroundColor: barColor,
                          }}
                          title={`${cat.label}: ${Math.round(pct)}%`}
                        />
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-3.5">
                {budgetBreakdown.map((cat, idx) => {
                  const pct =
                    totalBudgetJpy > 0
                      ? Math.round((cat.estimatedJpy / totalBudgetJpy) * 100)
                      : 0
                  const barColor = budgetColors[idx % budgetColors.length]
                  return (
                    <div key={cat.id}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wada-ink)]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: barColor }}
                          />
                          {cat.label}
                        </span>
                        <span
                          className="font-mono-code text-xs font-bold"
                          style={{ color: barColor }}
                        >
                          {formatMoney(cat.estimatedJpy)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/8">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--wada-ink-muted)]">
                        {cat.notes}
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Family Onsen Etiquette */}
            <section className="washi-card rounded-2xl border p-5">
              <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                Quick Family Onsen Etiquette
              </h3>
              <div className="mt-3.5 space-y-3">
                {ONSEN_RULES.map((rule, idx) => {
                  const stepPigment =
                    [
                      tokens.botanical,
                      tokens.secondary,
                      tokens.primary,
                      tokens.tertiary,
                    ][idx % 4]
                  return (
                    <div key={rule.step} className="flex items-start gap-3">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono-code text-[11px] font-bold text-white shadow-2xs"
                        style={{ backgroundColor: stepPigment }}
                      >
                        {rule.step}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[var(--wada-ink)]">
                          {rule.title}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--wada-ink-soft)]">
                          {rule.desc}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        </div>

        {/* Useful Japanese Phrases */}
        <section className="washi-card rounded-2xl border p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageCircle
                className="h-5 w-5"
                style={{ color: tokens.primary }}
              />
              <h3 className="font-editorial text-lg font-bold text-[var(--wada-ink)]">
                Handy Japanese Phrases for Families
              </h3>
            </div>
            <span className="text-xs text-[var(--wada-ink-muted)]">
              Click any card to copy the Japanese text
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {phrases.map((phrase, idx) => {
              const isCopied = copiedKey === phrase.id
              const phraseAccent =
                swatches[idx % swatches.length]?.hex ?? tokens.primary
              return (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => copyText(phrase.id, phrase.japanese)}
                  className="washi-inset group relative flex flex-col justify-between overflow-hidden rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:bg-white/95 hover:shadow-sm"
                >
                  <span
                    className="absolute inset-x-0 top-0 h-[2.5px] opacity-70 transition-opacity group-hover:opacity-100"
                    style={{ backgroundColor: phraseAccent }}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: `${phraseAccent}18`,
                          color: phraseAccent,
                        }}
                      >
                        {phrase.context}
                      </span>
                      <span
                        className="text-[11px] font-bold opacity-85 group-hover:opacity-100"
                        style={{
                          color: isCopied ? tokens.botanicalDeep : phraseAccent,
                        }}
                      >
                        {isCopied ? 'Copied!' : 'Copy'}
                      </span>
                    </div>
                    <div className="mt-2 font-jp text-sm font-bold text-[var(--wada-ink)]">
                      {phrase.japanese}
                    </div>
                    <div
                      className="mt-1 font-mono-code text-[11px] font-medium"
                      style={{ color: tokens.secondaryDeep }}
                    >
                      {phrase.romaji}
                    </div>
                  </div>
                  <div className="mt-2 border-t border-[var(--wada-border)] pt-2 text-xs text-[var(--wada-ink-soft)]">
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
