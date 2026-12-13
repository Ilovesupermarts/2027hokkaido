import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  GitBranch,
  Info,
  Loader2,
  Lock,
  MapPinned,
  Mountain,
  Palette,
  RefreshCw,
  RotateCcw,
  Ticket,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_ITINERARY_BUNDLE } from '../data/itinerary'
import {
  bundlesHaveSameContent,
  clearLocalBackupBundle,
  clearLocalItineraryOverride,
  cloneBundle,
  deriveShortDateRange,
  loadBaseRemoteUpdatedAt,
  loadItineraryBundle,
  loadLocalBackupBundle,
  saveBaseRemoteUpdatedAt,
  saveLocalBackupBundle,
  trySaveLocalItineraryBundle,
} from '../data/store'
import { resolveActivePalette } from '../theme/haishokuTheme'
import type { ItineraryBundle } from '../types/itinerary'
import {
  fetchLatestFromGithub,
  GithubConflictError,
  loadGithubConfig,
  publishItineraryToGithub,
  type GithubPublishConfig,
  type GithubPublishResult,
} from '../utils/githubPublish'
import { countRichTextWords } from '../utils/sanitizeHtml'
import {
  hasPlaintextBookingSecrets,
  isSealedBundle,
  openBookingSecrets,
} from '../utils/bookingSecrets'
import { registerBundleEncryptedAttachments } from '../utils/encryptedFiles'
import {
  getActiveFamilyKey,
  restoreRememberedFamilyKey,
  setCurrentFamilyLock,
  subscribeFamilyLockChange,
} from '../utils/familyLock'
import { setPdfViewerApiKey } from '../utils/pdfSource'
import { countBundlePhotos } from '../utils/stopImages'
import {
  AdminSectionDropdown,
  type AdminSectionNavItem,
} from './components/AdminSectionDropdown'
import { BookingsSection } from './sections/BookingsSection'
import { DaysStopsSection } from './sections/DaysStopsSection'
import { OptionalVisitsSection } from './sections/OptionalVisitsSection'
import { OverviewSection } from './sections/OverviewSection'
import { PublishSettingsSection } from './sections/PublishSettingsSection'
import { QuickInfoSection } from './sections/QuickInfoSection'
import { ThemeSection } from './sections/ThemeSection'

type AdminSection =
  | 'overview'
  | 'quick-info'
  | 'bookings'
  | 'days'
  | 'optional-visits'
  | 'theme'
  | 'publish'

interface StatusBanner {
  tone: 'success' | 'info' | 'error'
  title: string
  detail: string
  publishResult?: GithubPublishResult
  showConnectGithub?: boolean
}

function downloadBundleJson(bundle: ItineraryBundle, prefix: string): void {
  const blob = new Blob([`${JSON.stringify(bundle, null, 2)}\n`], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function summarizeBundleStats(bundle: ItineraryBundle): string {
  const stops = bundle.days.reduce((sum, d) => sum + d.stops.length, 0)
  const optionalCount = (bundle.optionalVisits ?? []).length
  const photos = countBundlePhotos(bundle)
  const optionalPart = optionalCount > 0 ? ` · ${optionalCount} optional` : ''
  return `${bundle.days.length}d · ${stops} stops${optionalPart} · ${photos} photo${photos === 1 ? '' : 's'}`
}

function formatBundleTimestamp(iso: string | undefined): string {
  if (!iso) return 'unknown date'
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return 'unknown date'
  return new Date(ms).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AdminApp() {
  const initialLoaded = useMemo(() => loadItineraryBundle(), [])

  const [draft, setDraft] = useState<ItineraryBundle>(() =>
    cloneBundle(initialLoaded.bundle),
  )
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(initialLoaded.bundle),
  )

  // Lets Admin Studio's lightbox preview booking PDFs natively too
  // Set during render (idempotent) so it is ready before any child starts a download
  setPdfViewerApiKey(draft.pdfViewerApiKey)

  // ---- Family passcode: unlock this draft's private booking details ----
  const [familyKeyVersion, setFamilyKeyVersion] = useState(0)
  useEffect(
    () => subscribeFamilyLockChange(() => setFamilyKeyVersion((v) => v + 1)),
    [],
  )
  useEffect(() => {
    setCurrentFamilyLock(draft.familyLock)
    if (draft.familyLock) void restoreRememberedFamilyKey(draft.familyLock)
  }, [draft.familyLock])
  useEffect(() => {
    registerBundleEncryptedAttachments(draft)
  }, [draft])

  const draftRef = useRef(draft)
  const savedSnapshotRef = useRef(savedSnapshot)
  useEffect(() => {
    draftRef.current = draft
    savedSnapshotRef.current = savedSnapshot
  })

  // A sealed draft (e.g. just pulled/published) is opened for editing as soon as
  // this device has the family key. Opening isn't an edit, so a clean draft stays clean.
  useEffect(() => {
    if (!isSealedBundle(draft)) return
    const key = getActiveFamilyKey(draft.familyLock)
    if (!key) return
    let cancelled = false
    const sealedDraft = draft
    openBookingSecrets(sealedDraft, key)
      .then((opened) => {
        if (cancelled || draftRef.current !== sealedDraft) return
        const wasClean = JSON.stringify(sealedDraft) === savedSnapshotRef.current
        setDraft(opened)
        if (wasClean) setSavedSnapshot(JSON.stringify(opened))
      })
      .catch(() => {
        // Key doesn't match this envelope: stay locked
      })
    return () => {
      cancelled = true
    }
  }, [draft, familyKeyVersion])

  const bookingsLockedOnDevice =
    isSealedBundle(draft) && !getActiveFamilyKey(draft.familyLock)
  const bookingsNeedPasscode =
    !draft.familyLock && hasPlaintextBookingSecrets(draft)
  const [baseRemoteUpdatedAt, setBaseRemoteUpdatedAt] = useState<string>(() =>
    loadBaseRemoteUpdatedAt(),
  )
  const [recoveredBackup, setRecoveredBackup] =
    useState<ItineraryBundle | null>(() => {
      const backup = loadLocalBackupBundle()
      if (!backup) return null
      return bundlesHaveSameContent(backup, initialLoaded.bundle)
        ? null
        : backup
    })
  const [remoteUpdateAvailable, setRemoteUpdateAvailable] =
    useState<ItineraryBundle | null>(null)
  const [publishConflict, setPublishConflict] =
    useState<GithubConflictError | null>(null)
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
  const overviewWordCount = useMemo(
    () => countRichTextWords(draft.overviewContent),
    [draft.overviewContent],
  )

  useEffect(() => {
    if (!isDirty) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  // Non-blocking check on startup: alert user if another device already pushed a newer itinerary to GitHub
  useEffect(() => {
    let cancelled = false
    const checkRemote = async () => {
      if (!githubConfig.owner.trim() || !githubConfig.repo.trim()) return
      try {
        const remote = await fetchLatestFromGithub(githubConfig)
        if (cancelled) return
        const remoteMs = Date.parse(remote.updatedAt)
        const baseMs = Date.parse(baseRemoteUpdatedAt)
        if (
          !Number.isNaN(remoteMs) &&
          !Number.isNaN(baseMs) &&
          remoteMs > baseMs &&
          !bundlesHaveSameContent(remote, draft)
        ) {
          setRemoteUpdateAvailable(remote)
        }
      } catch {
        // Silent background check — never block offline editing
      }
    }
    void checkRemote()
    return () => {
      cancelled = true
    }
    // Only check once on initial mount or repo change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [githubConfig.owner, githubConfig.repo, githubConfig.branch])

  const handleDraftChange = useCallback(
    (updater: (prev: ItineraryBundle) => ItineraryBundle) => {
      setDraft((prev) => updater(prev))
    },
    [],
  )

  const handleUpdateMainSite = async (forceOverwrite = false) => {
    setIsUpdating(true)
    setBanner(null)
    setPublishConflict(null)

    try {
      const matchesBundled = bundlesHaveSameContent(
        draft,
        DEFAULT_ITINERARY_BUNDLE,
      )

      let stamped: ItineraryBundle
      let savedLocallyBeforePublish = false

      if (matchesBundled) {
        stamped = cloneBundle(draft)
        savedLocallyBeforePublish = true
      } else {
        const localRes = trySaveLocalItineraryBundle(draft)
        stamped = localRes.bundle
        savedLocallyBeforePublish = localRes.savedLocally
        if (localRes.savedLocally) {
          setDraft(stamped)
          setSavedSnapshot(JSON.stringify(stamped))
        }
      }

      if (hasGithubToken) {
        try {
          const result = await publishItineraryToGithub(stamped, githubConfig, {
            baseRemoteUpdatedAt,
            forceOverwrite,
          })

          if (result.noChanges) {
            setBanner({
              tone: 'info',
              title: 'Already up to date on GitHub',
              detail:
                'This draft already matches the live itinerary on GitHub, so no empty commit was pushed and nothing was overwritten.',
            })
            return
          }

          let finalBundle = result.publishedBundle ?? stamped
          // Keep editing the unlocked version of what was just published
          const familyKey = getActiveFamilyKey(finalBundle.familyLock)
          if (familyKey && isSealedBundle(finalBundle)) {
            try {
              finalBundle = await openBookingSecrets(finalBundle, familyKey)
            } catch {
              // stay sealed; the auto-open effect will retry
            }
          }
          const postPublishLocal = trySaveLocalItineraryBundle(
            finalBundle,
            finalBundle.updatedAt,
          )
          setDraft(postPublishLocal.bundle)
          setSavedSnapshot(JSON.stringify(postPublishLocal.bundle))

          const publishedStamp =
            finalBundle.updatedAt || new Date().toISOString()
          saveBaseRemoteUpdatedAt(publishedStamp)
          setBaseRemoteUpdatedAt(publishedStamp)
          setRemoteUpdateAvailable(null)
          setLastPublishResult(result)
          const photoNote =
            result.uploadedPhotosCount && result.uploadedPhotosCount > 0
              ? ` Uploaded ${result.uploadedPhotosCount} image${result.uploadedPhotosCount === 1 ? '' : 's'} to GitHub.`
              : ''
          const lockNote = result.bookingsNotLocked
            ? ' ⚠️ Booking details are NOT locked yet — set up a Family Passcode in Publish & Sync so confirmation numbers and booking files stay private.'
            : finalBundle.familyLock
              ? ' 🔒 Booking details were published locked with the family passcode.'
              : ''
          setBanner({
            tone: 'success',
            title: 'Main site updated & published to GitHub Pages!',
            detail: `Instant preview is active now, and commit ${result.commitSha.slice(0, 7)} was pushed to ${githubConfig.owner}/${githubConfig.repo} (${githubConfig.branch}).${photoNote} GitHub Actions will finish deploying to all devices in ~1 minute.${lockNote}`,
            publishResult: result,
          })
        } catch (err) {
          if (err instanceof GithubConflictError) {
            setPublishConflict(err)
            return
          }
          setBanner({
            tone: 'error',
            title: savedLocallyBeforePublish
              ? 'Updated locally, but GitHub publish failed'
              : 'GitHub publish failed',
            detail:
              err instanceof Error
                ? err.message
                : 'Could not push to GitHub. Check your token in Publish & Sync.',
            showConnectGithub: true,
          })
        }
      } else if (!savedLocallyBeforePublish) {
        setBanner({
          tone: 'error',
          title: 'Browser storage full — too many unsynced photos',
          detail:
            'Your browser’s ~5 MB local storage is full from pending photos. Connect a GitHub token in Publish & Sync so photos upload directly to GitHub instead of browser storage, or remove a few photos and save in smaller batches.',
          showConnectGithub: true,
        })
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

  const handleImportBundle = (
    next: ItineraryBundle,
    message: string,
    options?: { isRemotePull?: boolean },
  ) => {
    // Preserve current unpublished draft in backup before replacing editor state
    const previousDraft = cloneBundle(draft)
    const contentChanged = !bundlesHaveSameContent(previousDraft, next)
    const cloned = cloneBundle(next)
    setDraft(cloned)
    setPublishConflict(null)
    if (options?.isRemotePull) {
      const saved = trySaveLocalItineraryBundle(cloned, cloned.updatedAt)
      setSavedSnapshot(JSON.stringify(saved.bundle))
      saveBaseRemoteUpdatedAt(cloned.updatedAt)
      setBaseRemoteUpdatedAt(cloned.updatedAt)
      setRemoteUpdateAvailable(null)
    }
    if (contentChanged) {
      saveLocalBackupBundle(previousDraft)
      setRecoveredBackup(previousDraft)
    }
    setBanner({
      tone: 'info',
      title: 'Itinerary loaded into editor',
      detail: message,
    })
  }

  const handleRestoreRecoveredBackup = () => {
    if (!recoveredBackup) return
    const backupSummary = `${summarizeBundleStats(recoveredBackup)} (saved ${formatBundleTimestamp(recoveredBackup.updatedAt)})`
    const currentSummary = `${summarizeBundleStats(draft)} (saved ${formatBundleTimestamp(draft.updatedAt)})`
    const confirmed = window.confirm(
      `Replace the current editor itinerary with this saved local draft?\n\n` +
        `• Restore draft: ${backupSummary}\n` +
        `• Current editor: ${currentSummary}\n\n` +
        `Your current editor itinerary will be saved as the new backup so you can switch back if needed.`,
    )
    if (!confirmed) return

    const previousDraft = cloneBundle(draft)
    const restoredResult = trySaveLocalItineraryBundle(recoveredBackup)
    setDraft(restoredResult.bundle)
    setSavedSnapshot(JSON.stringify(restoredResult.bundle))
    if (!bundlesHaveSameContent(previousDraft, restoredResult.bundle)) {
      saveLocalBackupBundle(previousDraft)
      setRecoveredBackup(previousDraft)
    } else {
      clearLocalBackupBundle()
      setRecoveredBackup(null)
    }
    setBanner({
      tone: 'success',
      title: 'Restored your preserved local draft!',
      detail:
        'Your previous editor itinerary was kept in the recovery banner above in case you want to switch back. Review your edits and click Update Main Site & Publish when ready.',
    })
  }

  const handleDiscardRecoveredBackup = () => {
    if (
      !window.confirm(
        'Permanently discard the preserved local backup? Consider downloading a JSON copy first.',
      )
    ) {
      return
    }
    clearLocalBackupBundle()
    setRecoveredBackup(null)
  }

  const handlePullFromRemoteBanner = (remote: ItineraryBundle) => {
    handleImportBundle(
      remote,
      `Loaded latest itinerary from GitHub (${summarizeBundleStats(remote)}). Your previous local draft was saved to browser backup just in case.`,
      { isRemotePull: true },
    )
  }

  const handleResetToPublished = () => {
    const previousDraft = cloneBundle(draft)
    const contentChanged = !bundlesHaveSameContent(
      previousDraft,
      DEFAULT_ITINERARY_BUNDLE,
    )
    clearLocalItineraryOverride()
    const fresh = cloneBundle(DEFAULT_ITINERARY_BUNDLE)
    setDraft(fresh)
    setSavedSnapshot(JSON.stringify(fresh))
    saveBaseRemoteUpdatedAt(fresh.updatedAt)
    setBaseRemoteUpdatedAt(fresh.updatedAt)
    setPublishConflict(null)
    if (contentChanged) {
      saveLocalBackupBundle(previousDraft)
      setRecoveredBackup(previousDraft)
    }
    setBanner({
      tone: 'info',
      title: 'Reset to deployed site data',
      detail:
        'Local browser overrides were cleared and the editor now matches the currently deployed build.',
    })
  }

  const mainSiteUrl = import.meta.env.BASE_URL || './'
  const { seasonMode, activePalette } = useMemo(
    () => resolveActivePalette(draft),
    [draft],
  )
  const themeBadge =
    seasonMode === 'auto'
      ? `Auto · ${activePalette.seasonKanji}`
      : `${activePalette.seasonKanji} ${activePalette.seasonLabel}`

  const totalBookingsCount =
    draft.accommodations.length +
    (draft.carRentals ?? []).length +
    (draft.shinkansenBookings ?? []).length

  const navItems: AdminSectionNavItem<AdminSection>[] = [
    {
      id: 'overview',
      label: 'Overview',
      badge: overviewWordCount > 0 ? `${overviewWordCount}w` : 'Empty',
      icon: BookOpen,
    },
    {
      id: 'quick-info',
      label: 'Quick Info',
      badge: `${(draft.quickInfo ?? []).length}`,
      icon: Info,
    },
    {
      id: 'bookings',
      label: 'Bookings',
      badge: `${totalBookingsCount}`,
      icon: Ticket,
    },
    {
      id: 'days',
      label: 'Days & Stops',
      badge: `${draft.days.length}d · ${totalStops}`,
      icon: MapPinned,
    },
    {
      id: 'optional-visits',
      label: 'Optional Visits',
      badge: `${(draft.optionalVisits ?? []).length}`,
      icon: Bookmark,
    },
    {
      id: 'theme',
      label: 'Theme Color',
      badge: themeBadge,
      icon: Palette,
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
                Edit overview, quick info, bookings, days, stops, optional visits &amp; theme color — then click Update Main Site.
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
              onClick={() => void handleUpdateMainSite(false)}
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
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:gap-6 lg:py-7">
        {/* Sidebar Navigation (Dropdown on compact viewports, sticky sidebar on lg+) */}
        <aside className="relative z-30 shrink-0 lg:z-auto lg:w-64">
          <div className="lg:sticky lg:top-24 lg:space-y-4">
            {/* Compact Viewport Custom Section Dropdown (< lg) */}
            <nav aria-label="Admin editor sections" className="lg:hidden">
              <AdminSectionDropdown
                items={navItems}
                activeId={activeSection}
                onSelect={setActiveSection}
              />
            </nav>

            {/* Desktop & Landscape Tablet Vertical Sidebar (lg+) */}
            <nav
              aria-label="Admin editor sections"
              className="hidden lg:flex lg:flex-col lg:gap-1.5 lg:rounded-2xl lg:border lg:border-[#E5E9F0] lg:bg-white lg:p-2 lg:shadow-2xs"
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
                    className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-all ${
                      active
                        ? 'bg-[#1B365D] text-white shadow-xs'
                        : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#111827]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono-code text-[10px] font-semibold ${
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
          {(bookingsLockedOnDevice || bookingsNeedPasscode) &&
            activeSection !== 'publish' && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-amber-950 shadow-2xs"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                  <p className="text-xs leading-relaxed sm:text-sm">
                    {bookingsLockedOnDevice ? (
                      <>
                        <strong>Booking details are locked on this device.</strong>{' '}
                        Enter the family passcode to see or edit confirmation
                        numbers, notes and booking files.
                      </>
                    ) : (
                      <>
                        <strong>Your booking details aren&apos;t protected yet.</strong>{' '}
                        Anyone with the website link can read confirmation numbers
                        and open booking files. Set up a family passcode to lock them.
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('publish')}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-900"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {bookingsLockedOnDevice ? 'Enter Passcode' : 'Set Family Passcode'}
                  </span>
                </button>
              </div>
            )}

          {/* Cross-Device Publish Conflict Safeguard Banner */}
          {publishConflict && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-amber-950 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold sm:text-sm">
                      Publish paused — GitHub has a newer itinerary from another
                      device
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900">
                      To prevent overwriting newer work, we blocked this push.
                      GitHub currently has{' '}
                      <strong>
                        {summarizeBundleStats(publishConflict.remoteBundle)}
                      </strong>{' '}
                      (updated{' '}
                      {new Date(publishConflict.remoteUpdatedAt).toLocaleString()}
                      ), while this browser’s draft has{' '}
                      <strong>{summarizeBundleStats(draft)}</strong>. Your local
                      draft is safely preserved in this browser.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handlePullFromRemoteBanner(
                            publishConflict.remoteBundle,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#142947]"
                      >
                        <CloudDownload className="h-3.5 w-3.5" />
                        <span>Pull Latest from GitHub</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBundleJson(draft, 'hokkaido-local-draft')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100/60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download Local Draft JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Replace the newer itinerary on GitHub (${summarizeBundleStats(publishConflict.remoteBundle)}) with this browser's draft (${summarizeBundleStats(draft)})?`,
                            )
                          ) {
                            void handleUpdateMainSite(true)
                          }
                        }}
                        disabled={isUpdating}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                        <span>Overwrite GitHub Anyway</span>
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPublishConflict(null)}
                  className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
                  aria-label="Dismiss conflict notice"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Preserved Unpublished Local Draft Recovery Banner */}
          {recoveredBackup && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-200 bg-amber-50/85 p-4 text-amber-950 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <RotateCcw className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold sm:text-sm">
                      Previous local draft preserved on this device
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                      Backup saved{' '}
                      <strong>
                        {formatBundleTimestamp(recoveredBackup.updatedAt)}
                      </strong>{' '}
                      (<strong>{summarizeBundleStats(recoveredBackup)}</strong>)
                      vs. current editor (
                      <strong>{summarizeBundleStats(draft)}</strong>, saved{' '}
                      {formatBundleTimestamp(draft.updatedAt)}). Restoring
                      replaces the current editor and keeps it here so you can
                      undo.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRestoreRecoveredBackup}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#142947]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restore My Local Draft</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBundleJson(
                            recoveredBackup,
                            'hokkaido-preserved-backup',
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100/60"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download Backup JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDiscardRecoveredBackup}
                        className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        Discard Backup
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Newer Remote Version Available Banner */}
          {remoteUpdateAvailable && !publishConflict && (
            <div
              role="status"
              className="rounded-2xl border border-sky-200 bg-sky-50/90 p-4 text-sky-950 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <CloudDownload className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sky-600" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold sm:text-sm">
                      Newer itinerary available on GitHub
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-sky-900">
                      Another device published a newer itinerary (
                      <strong>
                        {summarizeBundleStats(remoteUpdateAvailable)}
                      </strong>
                      ). Pull it before editing so you don’t work off an older
                      copy.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handlePullFromRemoteBanner(remoteUpdateAvailable)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#142947]"
                      >
                        <CloudDownload className="h-3 w-3" />
                        <span>Pull Latest from GitHub</span>
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRemoteUpdateAvailable(null)}
                  className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
                  aria-label="Dismiss update notice"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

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
            <OverviewSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'quick-info' && (
            <QuickInfoSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'bookings' && (
            <BookingsSection
              bundle={draft}
              onChange={handleDraftChange}
              onOpenPublish={() => setActiveSection('publish')}
            />
          )}

          {activeSection === 'days' && (
            <DaysStopsSection
              bundle={draft}
              onChange={handleDraftChange}
              onOpenAccommodations={() => setActiveSection('bookings')}
              onOpenPublish={() => setActiveSection('publish')}
            />
          )}

          {activeSection === 'optional-visits' && (
            <OptionalVisitsSection
              bundle={draft}
              onChange={handleDraftChange}
              onOpenPublish={() => setActiveSection('publish')}
            />
          )}

          {activeSection === 'theme' && (
            <ThemeSection bundle={draft} onChange={handleDraftChange} />
          )}

          {activeSection === 'publish' && (
            <PublishSettingsSection
              onPublishNow={() => void handleUpdateMainSite()}
              bundle={draft}
              onChange={handleDraftChange}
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
