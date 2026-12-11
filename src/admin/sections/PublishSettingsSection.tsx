import {
  Check,
  CheckCircle2,
  CloudDownload,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  GitBranch,
  HardDrive,
  KeyRound,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { isValidItineraryBundle } from '../../data/store'
import type { ItineraryBundle } from '../../types/itinerary'
import { copyToClipboard } from '../../utils/clipboard'
import {
  clearGithubToken,
  fetchLatestFromGithub,
  saveGithubConfig,
  testGithubConnection,
  type GithubPublishConfig,
  type GithubPublishResult,
} from '../../utils/githubPublish'
import {
  buildGoogleDriveFolderUrl,
  clearGoogleDriveConfig,
  extractGoogleDriveFileId,
  loadGoogleDriveConfig,
  saveGoogleDriveConfig,
  testGoogleDriveConnection,
  type GoogleDriveConfig,
} from '../../utils/googleDrive'
import {
  clearGoogleMapsApiKey,
  hasGoogleMapsApiKey,
  loadGoogleMapsApiKey,
  saveGoogleMapsApiKey,
  testGoogleMapsApiKey,
  type GoogleMapsKeyTestResult,
} from '../../utils/googleMaps'
import { testPdfViewerApiKey } from '../../utils/pdfSource'
import { countBundlePhotos, getBookingScreenshots } from '../../utils/stopImages'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'
import { FamilyPasscodeCard } from '../components/FamilyPasscodeCard'

interface PublishSettingsSectionProps {
  onPublishNow?: () => void
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  githubConfig: GithubPublishConfig
  onGithubConfigChange: (next: GithubPublishConfig) => void
  onImportBundle: (
    next: ItineraryBundle,
    message: string,
    options?: { isRemotePull?: boolean },
  ) => void
  onResetToPublished: () => void
  lastPublishResult: GithubPublishResult | null
}

export function PublishSettingsSection({
  onPublishNow,
  bundle,
  onChange,
  githubConfig,
  onGithubConfigChange,
  onImportBundle,
  onResetToPublished,
  lastPublishResult,
}: PublishSettingsSectionProps) {
  const [showToken, setShowToken] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    canPush: boolean
    unverifiedWrite?: boolean
    message: string
  } | null>(null)
  const [pulling, setPulling] = useState(false)
  const [pullError, setPullError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [gmapsKey, setGmapsKey] = useState(() => loadGoogleMapsApiKey())
  const [showGmapsKey, setShowGmapsKey] = useState(false)
  const [testingGmaps, setTestingGmaps] = useState(false)
  const [gmapsTestResult, setGmapsTestResult] =
    useState<GoogleMapsKeyTestResult | null>(null)
  const [gdriveConfig, setGdriveConfig] = useState<GoogleDriveConfig>(() =>
    loadGoogleDriveConfig(),
  )
  const [testingGdrive, setTestingGdrive] = useState(false)
  const [gdriveTestResult, setGdriveTestResult] = useState<{
    ok: boolean
    folderUrl?: string
    message: string
  } | null>(null)
  const [copiedOrigin, setCopiedOrigin] = useState<string | null>(null)
  const [testingPdfKey, setTestingPdfKey] = useState(false)
  const [pdfKeyTestResult, setPdfKeyTestResult] = useState<{
    ok: boolean
    message: string
  } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleGmapsKeyChange = (next: string) => {
    setGmapsKey(next)
    saveGoogleMapsApiKey(next)
    setGmapsTestResult(null)
  }

  const handleTestGmapsKey = async () => {
    setTestingGmaps(true)
    setGmapsTestResult(null)
    try {
      const res = await testGoogleMapsApiKey(gmapsKey)
      setGmapsTestResult(res)
    } catch (err) {
      setGmapsTestResult({
        placesOk: false,
        routesOk: false,
        message:
          err instanceof Error
            ? err.message
            : 'Failed to reach Google Maps APIs.',
      })
    } finally {
      setTestingGmaps(false)
    }
  }

  const gmapsActive = hasGoogleMapsApiKey()

  const handleGdriveConfigChange = (patch: Partial<GoogleDriveConfig>) => {
    setGdriveConfig((prev) => {
      const folderNameChanged =
        patch.folderName !== undefined && patch.folderName !== prev.folderName
      const next: GoogleDriveConfig = {
        ...prev,
        ...patch,
        folderId: folderNameChanged ? undefined : (patch.folderId ?? prev.folderId),
      }
      saveGoogleDriveConfig(next)
      return next
    })
    setGdriveTestResult(null)
  }

  const handleTestGdrive = async () => {
    setTestingGdrive(true)
    setGdriveTestResult(null)
    try {
      const res = await testGoogleDriveConnection(gdriveConfig)
      setGdriveTestResult(res)
      if (res.ok) {
        setGdriveConfig(loadGoogleDriveConfig())
      }
    } catch (err) {
      setGdriveTestResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Could not connect to Google Drive.',
      })
    } finally {
      setTestingGdrive(false)
    }
  }

  const pdfViewerApiKey = bundle.pdfViewerApiKey ?? ''

  const handlePdfViewerKeyChange = (next: string) => {
    const trimmed = next.trim()
    onChange((prev) => {
      const updated = { ...prev }
      if (trimmed) {
        updated.pdfViewerApiKey = trimmed
      } else {
        delete updated.pdfViewerApiKey
      }
      return updated
    })
    setPdfKeyTestResult(null)
  }

  const handleTestPdfViewerKey = async () => {
    setTestingPdfKey(true)
    setPdfKeyTestResult(null)
    // Test against a real booking PDF when one exists
    const allAttachments = [
      ...bundle.accommodations.flatMap((a) =>
        getBookingScreenshots(a.bookingScreenshots, a.name),
      ),
      ...(bundle.carRentals ?? []).flatMap((c) =>
        getBookingScreenshots(c.screenshots, c.company),
      ),
      ...(bundle.shinkansenBookings ?? []).flatMap((t) =>
        getBookingScreenshots(t.screenshots, t.trainName),
      ),
    ]
    const samplePdf = allAttachments.find((s) => s.kind === 'pdf')
    const sampleId = samplePdf
      ? (extractGoogleDriveFileId(samplePdf.url) ?? undefined)
      : undefined
    try {
      setPdfKeyTestResult(await testPdfViewerApiKey(pdfViewerApiKey, sampleId))
    } finally {
      setTestingPdfKey(false)
    }
  }

  const handleCopyOrigin = async (origin: string) => {
    const ok = await copyToClipboard(origin)
    if (!ok) return
    setCopiedOrigin(origin)
    window.setTimeout(() => {
      setCopiedOrigin((cur) => (cur === origin ? null : cur))
    }, 1800)
  }

  const gdriveActive = gdriveConfig.clientId.trim().length > 0
  const pagesOrigin = `https://${githubConfig.owner.toLowerCase()}.github.io`
  const currentBrowserOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : ''

  const updateCfg = <K extends keyof GithubPublishConfig>(
    key: K,
    value: GithubPublishConfig[K],
  ) => {
    const next = { ...githubConfig, [key]: value }
    onGithubConfigChange(next)
    saveGithubConfig(next)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testGithubConnection(githubConfig)
      setTestResult(res)
    } catch (err) {
      setTestResult({
        ok: false,
        canPush: false,
        message:
          err instanceof Error ? err.message : 'Failed to reach GitHub API.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handlePullLatest = async () => {
    setPulling(true)
    setPullError(null)
    try {
      const remote = await fetchLatestFromGithub(githubConfig)
      onImportBundle(
        remote,
        `Pulled latest itinerary from ${githubConfig.owner}/${githubConfig.repo} (${githubConfig.branch}).`,
        { isRemotePull: true },
      )
    } catch (err) {
      setPullError(
        err instanceof Error
          ? err.message
          : 'Could not pull itinerary from GitHub.',
      )
    } finally {
      setPulling(false)
    }
  }

  const handleExportJson = () => {
    const blob = new Blob([`${JSON.stringify(bundle, null, 2)}\n`], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `hokkaido-itinerary-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const summarizeForConfirm = (target: ItineraryBundle): string => {
    const stops = target.days.reduce((sum, d) => sum + d.stops.length, 0)
    const photos = countBundlePhotos(target)
    const ms = target.updatedAt ? Date.parse(target.updatedAt) : Number.NaN
    const savedAt = Number.isNaN(ms)
      ? 'unknown date'
      : new Date(ms).toLocaleString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
    return `${target.days.length}d · ${stops} stops · ${photos} photo${photos === 1 ? '' : 's'} (saved ${savedAt})`
  }

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportError(null)
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result ?? ''))
        if (!isValidItineraryBundle(parsed)) {
          setImportError(
            'This JSON file does not match the Hokkaido itinerary format.',
          )
          return
        }
        const ok = window.confirm(
          `Replace the current editor itinerary with "${file.name}"?\n\n` +
            `• File to import: ${summarizeForConfirm(parsed)}\n` +
            `• Current editor: ${summarizeForConfirm(bundle)}\n\n` +
            `Your current editor itinerary will be kept in the recovery banner so you can undo if needed.`,
        )
        if (!ok) return
        onImportBundle(
          parsed,
          `Imported "${file.name}". Your previous itinerary was saved in the recovery banner above just in case. Click "Update Main Site" to apply.`,
        )
      } catch {
        setImportError('Could not parse JSON file. Please check its syntax.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="space-y-6">
      {/* Family passcode: client-side encryption of booking details & files */}
      <FamilyPasscodeCard
        bundle={bundle}
        onChange={onChange}
        onPublishNow={onPublishNow}
      />

      {/* GitHub Pages Live Publishing */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
              <GitBranch className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                GitHub Pages Direct Publish
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Connect a GitHub Fine-Grained Personal Access Token once. When
                you click <strong>Update Main Site</strong>, your browser
                updates instantly and commits straight to <code>main</code> so
                GitHub Actions rebuilds the live site for everyone.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePullLatest}
            disabled={pulling}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-slate-100 disabled:opacity-60"
          >
            {pulling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CloudDownload className="h-3.5 w-3.5" />
            )}
            <span>Pull Latest from GitHub</span>
          </button>
        </div>

        {pullError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {pullError}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="gh-owner" className={LABEL_CLS}>
              GitHub Owner
            </label>
            <input
              id="gh-owner"
              type="text"
              value={githubConfig.owner}
              onChange={(e) => updateCfg('owner', e.target.value)}
              className={`${INPUT_CLS} font-mono-code`}
            />
          </div>

          <div>
            <label htmlFor="gh-repo" className={LABEL_CLS}>
              Repository
            </label>
            <input
              id="gh-repo"
              type="text"
              value={githubConfig.repo}
              onChange={(e) => updateCfg('repo', e.target.value)}
              className={`${INPUT_CLS} font-mono-code`}
            />
          </div>

          <div>
            <label htmlFor="gh-branch" className={LABEL_CLS}>
              Branch
            </label>
            <input
              id="gh-branch"
              type="text"
              value={githubConfig.branch}
              onChange={(e) => updateCfg('branch', e.target.value)}
              className={`${INPUT_CLS} font-mono-code`}
            />
          </div>

          <div>
            <label htmlFor="gh-path" className={LABEL_CLS}>
              Data File Path
            </label>
            <input
              id="gh-path"
              type="text"
              value={githubConfig.filePath}
              onChange={(e) => updateCfg('filePath', e.target.value)}
              className={`${INPUT_CLS} font-mono-code`}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="gh-token" className={LABEL_CLS}>
              GitHub Personal Access Token (stored only in this browser)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="gh-token"
                  type={showToken ? 'text' : 'password'}
                  value={githubConfig.token}
                  onChange={(e) => updateCfg('token', e.target.value)}
                  placeholder="github_pat_... (Fine-grained token with Contents: Read and write)"
                  autoComplete="off"
                  className={`${INPUT_CLS} pr-10 pl-8.5 font-mono-code`}
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#111827]"
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <button
                id="gh-test-connection-btn"
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142947] disabled:opacity-60"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>Test Connection</span>
              </button>

              {githubConfig.token && (
                <button
                  type="button"
                  onClick={() => {
                    onGithubConfigChange(clearGithubToken(githubConfig))
                    setTestResult(null)
                  }}
                  className="rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:bg-red-50 hover:text-red-700"
                >
                  Clear Token
                </button>
              )}
            </div>

            <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
              <input
                type="checkbox"
                checked={githubConfig.rememberToken}
                onChange={(e) => updateCfg('rememberToken', e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1B365D]"
              />
              <span>Remember token in this browser’s localStorage</span>
            </label>
          </div>
        </div>

        {testResult && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              testResult.ok && testResult.canPush && !testResult.unverifiedWrite
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                : testResult.ok
                  ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                  : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {testResult.ok &&
            testResult.canPush &&
            !testResult.unverifiedWrite ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : testResult.ok ? (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        {lastPublishResult && !lastPublishResult.noChanges && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-900">
            <div className="font-bold">Last Published Commit</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <a
                href={lastPublishResult.commitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono-code font-semibold text-[#1B365D] underline"
              >
                <span>
                  Commit {lastPublishResult.commitSha.slice(0, 7) || 'link'}
                </span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={lastPublishResult.actionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#1E7A6E] underline"
              >
                <span>View GitHub Pages Deploy</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}

        {/* Quick Setup Guide */}
        <div className="mt-5 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4">
          <h3 className="text-xs font-bold text-[#111827]">
            How to create a scoped GitHub token (takes 30 seconds)
          </h3>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#475569]">
            <li>
              Open{' '}
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                GitHub → Account Settings → Fine-grained tokens ↗
              </a>
              .
            </li>
            <li>
              Under <strong>Repository access</strong>, select{' '}
              <em>Only select repositories</em> → choose{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                {githubConfig.owner}/{githubConfig.repo}
              </code>
              .
            </li>
            <li>
              Under <strong>Permissions → Repositories</strong>, click{' '}
              <strong>+ Add permissions</strong>, search for{' '}
              <strong>Contents</strong>, check it, set its access to{' '}
              <strong>Read and write</strong>, generate the token, and paste it
              above.
            </li>
          </ol>
        </div>
      </section>

      {/* Google Maps Engine (Places API New + Routes API) */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E7A6E] text-white">
              <MapPin className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#111827]">
                  Google Maps Engine (Optional)
                </h2>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    gmapsActive
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-slate-100 text-[#64748B]'
                  }`}
                >
                  {gmapsActive ? 'Google Maps Active' : 'Free Engine'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Connect your Google Maps Platform API key to search the full
                Google Maps database (every local shop, branch &amp; roadside
                station in English or Japanese), crawl &amp; select official{' '}
                <strong>Google Maps stop photos</strong>, and compute live
                Google Maps <strong>Train / Car / Walk</strong> transit timings.
                Without a key, the built-in free search, photo upload/URLs, and
                pasting Google Maps URLs or{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px]">
                  lat, lng
                </code>{' '}
                still work automatically.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="gmaps-api-key" className={LABEL_CLS}>
            Google Maps Platform API Key (stored only in this browser)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="gmaps-api-key"
                type={showGmapsKey ? 'text' : 'password'}
                value={gmapsKey}
                onChange={(e) => handleGmapsKeyChange(e.target.value)}
                placeholder="AIzaSy... (Places API (New) + Routes API)"
                autoComplete="off"
                className={`${INPUT_CLS} pr-10 pl-8.5 font-mono-code`}
              />
              <button
                type="button"
                onClick={() => setShowGmapsKey((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#111827]"
                aria-label={
                  showGmapsKey
                    ? 'Hide Google Maps API key'
                    : 'Show Google Maps API key'
                }
              >
                {showGmapsKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <button
              id="gmaps-test-key-btn"
              type="button"
              onClick={handleTestGmapsKey}
              disabled={testingGmaps}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#176157] disabled:opacity-60"
            >
              {testingGmaps ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Test Key</span>
            </button>

            {gmapsKey && (
              <button
                type="button"
                onClick={() => {
                  clearGoogleMapsApiKey()
                  setGmapsKey('')
                  setGmapsTestResult(null)
                }}
                className="rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:bg-red-50 hover:text-red-700"
              >
                Clear Key
              </button>
            )}
          </div>
        </div>

        {gmapsTestResult && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              gmapsTestResult.placesOk && gmapsTestResult.routesOk
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                : gmapsTestResult.placesOk || gmapsTestResult.routesOk
                  ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                  : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {gmapsTestResult.placesOk && gmapsTestResult.routesOk ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            )}
            <span>{gmapsTestResult.message}</span>
          </div>
        )}

        {/* Quick Setup Guide */}
        <div className="mt-5 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4">
          <h3 className="text-xs font-bold text-[#111827]">
            How to set up a free-tier Google Maps API key (2 minutes)
          </h3>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#475569]">
            <li>
              In{' '}
              <a
                href="https://console.cloud.google.com/billing"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                Google Cloud Console → Billing ↗
              </a>
              , make sure your project is linked to an active billing account
              (required by Google even for free-tier usage).
            </li>
            <li>
              Open{' '}
              <a
                href="https://console.cloud.google.com/apis/library"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                APIs &amp; Services → Library ↗
              </a>{' '}
              and enable both <strong>Places API (New)</strong> and{' '}
              <strong>Routes API</strong>.
            </li>
            <li>
              Go to <strong>Credentials → Create Credentials → API key</strong>.
            </li>
            <li>
              Under <strong>Application restrictions → Websites</strong>, add
              both{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                https://{githubConfig.owner.toLowerCase()}.github.io
              </code>{' '}
              and{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                https://{githubConfig.owner.toLowerCase()}.github.io/*
              </code>
              , restrict APIs to <em>Places API (New)</em> &amp;{' '}
              <em>Routes API</em>, and click <strong>Save</strong>.
            </li>
            <li>
              Paste the key above and click <strong>Test Key</strong>. (Personal
              trip planning stays well within Google’s monthly free usage
              credit.)
            </li>
          </ol>
        </div>
      </section>

      {/* Google Drive (Unlisted Booking Screenshots) */}
      <section id="publish-google-drive-section" className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Google Drive (Booking Screenshots)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Upload Accommodation, Car Rental, and Shinkansen booking
                screenshots straight into your own Google Drive as{' '}
                <strong>Unlisted (&ldquo;Anyone with the link&rdquo;)</strong>{' '}
                so they are never committed to GitHub or publicly searchable,
                while still rendering inline inside the main app&apos;s
                full-screen lightbox.
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              gdriveActive
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
            }`}
          >
            {gdriveActive ? 'Google Drive Configured' : 'Not Configured'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="gdrive-client-id" className={LABEL_CLS}>
              Google OAuth Client ID (Stored Locally in This Browser)
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="gdrive-client-id"
                type="text"
                value={gdriveConfig.clientId}
                onChange={(e) =>
                  handleGdriveConfigChange({ clientId: e.target.value })
                }
                placeholder="123456789-abcdefg.apps.googleusercontent.com"
                autoComplete="off"
                className={`${INPUT_CLS} pl-8.5 font-mono-code`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="gdrive-folder-name" className={LABEL_CLS}>
              Google Drive Folder Name
            </label>
            <div className="relative">
              <FolderOpen className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="gdrive-folder-name"
                type="text"
                value={gdriveConfig.folderName}
                onChange={(e) =>
                  handleGdriveConfigChange({ folderName: e.target.value })
                }
                placeholder="Hokkaido 2027 — Booking Screenshots"
                className={`${INPUT_CLS} pl-8.5`}
              />
            </div>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            id="gdrive-connect-test-btn"
            type="button"
            onClick={() => void handleTestGdrive()}
            disabled={testingGdrive || !gdriveActive}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#176157] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {testingGdrive ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            <span>
              {testingGdrive
                ? 'Connecting...'
                : 'Connect & Test Google Drive'}
            </span>
          </button>

          {gdriveConfig.folderId && (
            <a
              href={buildGoogleDriveFolderUrl(gdriveConfig.folderId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B365D] hover:bg-slate-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Open Drive Folder</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {gdriveActive && (
            <button
              type="button"
              onClick={() => {
                setGdriveConfig(clearGoogleDriveConfig())
                setGdriveTestResult(null)
              }}
              className="cursor-pointer rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:bg-red-50 hover:text-red-700"
            >
              Clear Settings
            </button>
          )}
        </div>

        {gdriveTestResult && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              gdriveTestResult.ok
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {gdriveTestResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <p>{gdriveTestResult.message}</p>
              {gdriveTestResult.folderUrl && (
                <a
                  href={gdriveTestResult.folderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline"
                >
                  <span>Open your Google Drive screenshots folder</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Drive viewer key (published) — needed for locked booking files & native PDFs */}
        <div
          id="publish-drive-viewer-key"
          className="mt-5 scroll-mt-24 rounded-xl border border-[#DCE2EC] bg-white p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#b3261e]" />
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-[#111827]">
                  Drive Viewer Key — needed for locked booking files
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#64748B]">
                  Lets family phones download the <strong>locked</strong>{' '}
                  booking files from your Google Drive and unlock them with
                  the family passcode (it also opens PDFs as real PDFs with
                  selectable text). Google Drive only allows this through its
                  API, so this browser API key is{' '}
                  <strong>published with your itinerary</strong>. That&apos;s
                  normal for browser keys: restrict it to the Google Drive API
                  and your site (steps below). On its own it only fetches
                  scrambled data — the family passcode is still needed to see
                  anything.
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                pdfViewerApiKey
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {pdfViewerApiKey
                ? 'Viewer key set'
                : bundle.familyLock
                  ? 'Missing — family can’t see files'
                  : 'Not set'}
            </span>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="pdf-viewer-api-key"
                type="text"
                value={pdfViewerApiKey}
                onChange={(e) => handlePdfViewerKeyChange(e.target.value)}
                placeholder="AIza... (Google Drive API only, website-restricted)"
                autoComplete="off"
                spellCheck={false}
                aria-label="Drive viewer key — Google API key for loading booking files (published)"
                className={`${INPUT_CLS} pl-8.5 font-mono-code`}
              />
            </div>
            <button
              type="button"
              onClick={() => void handleTestPdfViewerKey()}
              disabled={testingPdfKey || !pdfViewerApiKey}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#176157] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {testingPdfKey ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>{testingPdfKey ? 'Testing...' : 'Test Key'}</span>
            </button>
          </div>

          {pdfKeyTestResult && (
            <div
              className={`mt-2.5 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium ${
                pdfKeyTestResult.ok
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {pdfKeyTestResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
              )}
              <p>{pdfKeyTestResult.message}</p>
            </div>
          )}

          <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-[#475569]">
            <li>
              In the same Google Cloud project (Google Drive API already
              enabled), open{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                APIs &amp; Services → Credentials ↗
              </a>{' '}
              → <strong>Create credentials</strong> →{' '}
              <strong>API key</strong>. Use a new key, not your Google Maps
              key.
            </li>
            <li>
              Under <strong>Application restrictions</strong> choose{' '}
              <strong>Websites</strong> and add{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                {pagesOrigin}/*
              </code>
              {currentBrowserOrigin && currentBrowserOrigin !== pagesOrigin && (
                <>
                  {' '}
                  (plus{' '}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                    {currentBrowserOrigin}/*
                  </code>{' '}
                  to test here)
                </>
              )}
              .
            </li>
            <li>
              Under <strong>API restrictions</strong> choose{' '}
              <strong>Restrict key</strong> → <strong>Google Drive API</strong>{' '}
              only, then save.
            </li>
            <li>
              Paste the key above, tap <strong>Test Key</strong>, then{' '}
              <strong>Update Main Site &amp; Publish</strong>.
            </li>
          </ol>
        </div>

        {/* Quick Setup Guide */}
        <div className="mt-5 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4">
          <h3 className="text-xs font-bold text-[#111827]">
            How to connect your Google Drive (100% free · 3 minutes · reuses
            your Google Cloud project)
          </h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-[#475569]">
            <li>
              In{' '}
              <a
                href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                Google Cloud Console → Google Drive API ↗
              </a>
              , click <strong>Enable</strong> (no billing required).
            </li>
            <li>
              Open{' '}
              <a
                href="https://console.cloud.google.com/auth/audience"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                Google Auth Platform → Audience ↗
              </a>
              , make sure User Type is <strong>External</strong>, and add your
              Google email under <strong>Test users</strong> (so only you can
              upload).
            </li>
            <li>
              Go to{' '}
              <a
                href="https://console.cloud.google.com/auth/clients"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1B365D] underline"
              >
                Google Auth Platform → Clients ↗
              </a>{' '}
              → <strong>Create Client</strong> → choose{' '}
              <strong>Web application</strong>.
            </li>
            <li>
              Under <strong>Authorized JavaScript origins</strong>, click{' '}
              <strong>+ Add URI</strong> and add:
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyOrigin(pagesOrigin)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#111827] hover:bg-slate-50"
                >
                  <span>{pagesOrigin}</span>
                  {copiedOrigin === pagesOrigin ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#64748B]" />
                  )}
                </button>
                {currentBrowserOrigin &&
                  currentBrowserOrigin !== pagesOrigin && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyOrigin(currentBrowserOrigin)
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#111827] hover:bg-slate-50"
                    >
                      <span>{currentBrowserOrigin}</span>
                      {copiedOrigin === currentBrowserOrigin ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-[#64748B]" />
                      )}
                    </button>
                  )}
              </div>
            </li>
            <li>
              Click <strong>Create</strong>, copy the{' '}
              <strong>Client ID</strong> (ending in{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                .apps.googleusercontent.com
              </code>
              ), paste it above, and click{' '}
              <strong>Connect &amp; Test Google Drive</strong>. Uses the minimal{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono-code text-[10px]">
                drive.file
              </code>{' '}
              scope — this app can only access the screenshots it uploads and
              cannot see any other files in your Drive.
            </li>
          </ol>
        </div>
      </section>

      {/* Backup, Import & Reset */}
      <section className={CARD_CLS}>
        <h2 className="text-base font-bold text-[#111827]">
          Backup, Import & Reset
        </h2>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Download a JSON snapshot of your full itinerary, restore from a
          previous backup, or discard unpublished local preview edits.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileImport}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              const ok = window.confirm(
                'Reset all local unpublished edits back to the currently deployed site data?',
              )
              if (ok) onResetToPublished()
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/60 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100/70"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Deployed Data</span>
          </button>
        </div>

        {importError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
            {importError}
          </div>
        )}
      </section>
    </div>
  )
}
