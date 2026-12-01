import {
  AlertCircle,
  BedDouble,
  CalendarRange,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  GitBranch,
  Loader2,
  Luggage,
  MapPinned,
  Mountain,
  Plane,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_ITINERARY_BUNDLE } from '../data/itinerary'
import {
  clearLocalItineraryOverride,
  cloneBundle,
  deriveShortDateRange,
  loadItineraryBundle,
  saveLocalItineraryBundle,
} from '../data/store'
import type { ItineraryBundle } from '../types/itinerary'
import {
  loadGithubConfig,
  publishItineraryToGithub,
  type GithubPublishConfig,
  type GithubPublishResult,
} from '../utils/githubPublish'
import { AccommodationsSection } from './sections/AccommodationsSection'
import { BudgetSection } from './sections/BudgetSection'
import { DaysStopsSection } from './sections/DaysStopsSection'
import { LogisticsSection } from './sections/LogisticsSection'
import { OverviewDatesSection } from './sections/OverviewDatesSection'
import { PackingPhrasesSection } from './sections/PackingPhrasesSection'
import { PublishSettingsSection } from './sections/PublishSettingsSection'

type AdminSection =
  | 'overview'
  | 'days'
  | 'logistics'
  | 'accommodations'
  | 'budget'
  | 'packing'
  | 'publish'

interface StatusBanner {
  tone: 'success' | 'info' | 'error'
  title: string
  detail: string
  publishResult?: GithubPublishResult
  showConnectGithub?: boolean
}

export function AdminApp() {
  const initialLoaded = useMemo(() => loadItineraryBundle(), [])

  const [draft, setDraft] = useState<ItineraryBundle>(() =>
    cloneBundle(initialLoaded.bundle),
  )
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(initialLoaded.bundle),
  )
  const [activeSection, setActiveSection] = useState<AdminSection>('overview')
  const [githubConfig, setGithubConfig] = useState<GithubPublishConfig>(() =>
    loadGithubConfig(),
  )
  const [isUpdating, setIsUpdating] = useState(false)
  const [banner, setBanner] = useState<StatusBanner | null>(null)
  const [lastPublishResult, setLastPublishResult] =
    useState<GithubPublishResult | null>(null)

  const currentSnapshot = useMemo(() => JSON.stringify(draft), [draft])
  const isDirty = currentSnapshot !== savedSnapshot
  const hasGithubToken = githubConfig.token.trim().length > 0
  const shortDateRange = useMemo(() => deriveShortDateRange(draft), [draft])
  const totalStops = useMemo(
    () => draft.days.reduce((sum, d) => sum + d.stops.length, 0),
    [draft.days],
  )

  // Warn if leaving with unapplied edits
  useEffect(() => {
    if (!isDirty) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  const handleDraftChange = useCallback(
    (updater: (prev: ItineraryBundle) => ItineraryBundle) => {
      setDraft((prev) => updater(prev))
    },
    [],
  )

  const handleUpdateMainSite = async () => {
    setIsUpdating(true)
    setBanner(null)

    try {
      const stamped = saveLocalItineraryBundle(draft)
      setDraft(stamped)
      setSavedSnapshot(JSON.stringify(stamped))

      if (hasGithubToken) {
        try {
          const result = await publishItineraryToGithub(stamped, githubConfig)
          setLastPublishResult(result)
          setBanner({
            tone: 'success',
            title: 'Main site updated & published to GitHub Pages!',
            detail: `Instant preview is active now, and commit ${result.commitSha.slice(0, 7)} was pushed to ${githubConfig.owner}/${githubConfig.repo} (${githubConfig.branch}). GitHub Actions will finish deploying to all devices in ~1 minute.`,
            publishResult: result,
          })
        } catch (err) {
          setBanner({
            tone: 'error',
            title: 'Updated locally, but GitHub publish failed',
            detail:
              err instanceof Error
                ? err.message
                : 'Could not push to GitHub. Check your token in Publish & Sync.',
            showConnectGithub: true,
          })
        }
      } else {
        setBanner({
          tone: 'success',
          title: 'Main site updated with your new details!',
          detail:
            'Your changes are live right now on the main site in this browser. To also publish permanently to GitHub Pages for all devices, add a GitHub token in Publish & Sync.',
          showConnectGithub: true,
        })
      }
    } catch (err) {
      setBanner({
        tone: 'error',
        title: 'Could not save itinerary changes',
        detail:
          err instanceof Error
            ? err.message
            : 'Browser storage may be unavailable or full.',
      })
    } finally {
      setIsUpdating(false)
    }
  }

  const handleImportBundle = (next: ItineraryBundle, message: string) => {
    setDraft(cloneBundle(next))
    setBanner({
      tone: 'info',
      title: 'Itinerary loaded into editor',
      detail: message,
    })
  }

  const handleResetToPublished = () => {
    clearLocalItineraryOverride()
    const fresh = cloneBundle(DEFAULT_ITINERARY_BUNDLE)
    setDraft(fresh)
    setSavedSnapshot(JSON.stringify(fresh))
    setBanner({
      tone: 'info',
      title: 'Reset to deployed site data',
      detail:
        'Local browser overrides were cleared and the editor now matches the currently deployed build.',
    })
  }

  const mainSiteUrl = import.meta.env.BASE_URL || './'

  const navItems: {
    id: AdminSection
    label: string
    badge?: string
    icon: typeof CalendarRange
  }[] = [
    {
      id: 'overview',
      label: 'Overview & Dates',
      icon: CalendarRange,
    },
    {
      id: 'days',
      label: 'Days & Stops',
      badge: `${draft.days.length}d · ${totalStops}`,
      icon: MapPinned,
    },
    {
      id: 'logistics',
      label: 'Flights & Transit',
      badge: `${draft.flights.length}`,
      icon: Plane,
    },
    {
      id: 'accommodations',
      label: 'Accommodations',
      badge: `${draft.accommodations.length}`,
      icon: BedDouble,
    },
    {
      id: 'budget',
      label: 'Budget',
      badge: `${draft.budgetBreakdown.length}`,
      icon: Wallet,
    },
    {
      id: 'packing',
      label: 'Packing & Phrases',
      badge: `${draft.packingList.length + draft.phrases.length}`,
      icon: Luggage,
    },
    {
      id: 'publish',
      label: 'Publish & Sync',
      badge: hasGithubToken ? 'GitHub' : 'Local',
      icon: GitBranch,
    },
  ]

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F6F7F9]">
      {/* Sticky Top Command Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E5E9F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white shadow-xs">
              <Mountain className="h-4.5 w-4.5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-extrabold tracking-tight text-[#111827] sm:text-lg">
                  {draft.tripMetadata.title} — Admin Studio
                </h1>
                {shortDateRange && (
                  <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#334155]">
                    {shortDateRange}
                  </span>
                )}
                {isDirty ? (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    Unsaved edits
                  </span>
                ) : (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Synced
                  </span>
                )}
              </div>
              <p className="hidden text-xs text-[#64748B] sm:block">
                Edit dates, stops, map coordinates, hotels, flights & budget —
                then click Update Main Site.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              id="admin-view-main-site-link"
              href={mainSiteUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-slate-50"
            >
              <span>View Main Site</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              id="admin-update-main-site-btn"
              type="button"
              onClick={handleUpdateMainSite}
              disabled={isUpdating}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 sm:px-5 sm:text-sm ${
                isDirty
                  ? 'bg-[#C85A32] hover:bg-[#B04B26]'
                  : 'bg-[#1E7A6E] hover:bg-[#176158]'
              }`}
            >
              {isUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : hasGithubToken ? (
                <CloudUpload className="h-4 w-4" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>
                {isUpdating
                  ? hasGithubToken
                    ? 'Publishing...'
                    : 'Updating...'
                  : hasGithubToken
                    ? 'Update Main Site & Publish'
                    : 'Update Main Site'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:flex-row lg:py-7">
        {/* Sidebar Navigation (horizontal tabs on mobile, sticky left rail on desktop) */}
        <aside className="shrink-0 lg:w-64">
          <div className="lg:sticky lg:top-24 lg:space-y-4">
            <nav
              aria-label="Admin editor sections"
              className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border lg:border-[#E5E9F0] lg:bg-white lg:p-2 lg:shadow-2xs"
            >
              {navItems.map((item) => {
                const Icon = item.icon
                const active = activeSection === item.id
                return (
                  <button
                    key={item.id}
                    id={`admin-nav-${item.id}`}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all lg:w-full ${
                      active
                        ? 'bg-[#1B365D] text-white shadow-xs'
                        : 'border border-[#E5E9F0] bg-white text-[#334155] hover:bg-[#F8FAFC] hover:text-[#111827] lg:border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono-code text-[10px] font-semibold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>

            {/* Quick Summary Card (Desktop) */}
            <div className="hidden rounded-2xl border border-[#E5E9F0] bg-white p-4 shadow-2xs lg:block">
              <div className="text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                Publish Target
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs font-bold text-[#111827]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasGithubToken ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span>
                  {hasGithubToken
                    ? `${githubConfig.owner}/${githubConfig.repo}`
                    : 'Browser Preview Only'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                {hasGithubToken
                  ? `Commits directly to ${githubConfig.branch} and triggers GitHub Pages deploy.`
                  : 'Changes update this browser immediately. Add a GitHub token to publish for everyone.'}
              </p>
              {!hasGithubToken && (
                <button
                  type="button"
                  onClick={() => setActiveSection('publish')}
                  className="mt-2.5 text-[11px] font-bold text-[#1B365D] hover:underline"
                >
                  Configure GitHub Publish →
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Active Editor Workspace */}
        <main className="min-w-0 flex-1 space-y-5 pb-16">
          {/* Status Banner */}
          {banner && (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 rounded-2xl border p-4 shadow-2xs ${
                banner.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50/85 text-emerald-950'
                  : banner.tone === 'error'
                    ? 'border-red-200 bg-red-50/90 text-red-950'
                    : 'border-sky-200 bg-sky-50/85 text-sky-950'
              }`}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {banner.tone === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-red-600" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold sm:text-sm">
                    {banner.title}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                    {banner.detail}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                    <a
                      href={mainSiteUrl}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1B365D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#142947]"
                    >
                      <span>Open Main Site</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {banner.publishResult && (
                      <>
                        <a
                          href={banner.publishResult.commitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 font-mono-code text-[11px] font-semibold text-[#1B365D] hover:bg-emerald-50"
                        >
                          <span>View Commit</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                          href={banner.publishResult.actionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1E7A6E] hover:bg-emerald-50"
                        >
                          <span>Deploy Status</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </>
                    )}
                    {banner.showConnectGithub && activeSection !== 'publish' && (
                      <button
                        type="button"
                        onClick={() => setActiveSection('publish')}
                        className="rounded-lg border border-current/20 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white"
                      >
                        Open Publish & Sync Settings
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewDatesSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'days' && (
            <DaysStopsSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'logistics' && (
            <LogisticsSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'accommodations' && (
            <AccommodationsSection
              bundle={draft}
              onChange={handleDraftChange}
            />
          )}

          {activeSection === 'budget' && (
            <BudgetSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'packing' && (
            <PackingPhrasesSection
              bundle={draft}
              onChange={handleDraftChange}
            />
          )}

          {activeSection === 'publish' && (
            <PublishSettingsSection
              bundle={draft}
              githubConfig={githubConfig}
              onGithubConfigChange={setGithubConfig}
              onImportBundle={handleImportBundle}
              onResetToPublished={handleResetToPublished}
              lastPublishResult={lastPublishResult}
            />
          )}
        </main>
      </div>
    </div>
  )
}
