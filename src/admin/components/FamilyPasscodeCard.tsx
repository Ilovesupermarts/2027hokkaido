import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import type { ItineraryBundle } from '../../types/itinerary'
import {
  applyAttachmentReplacements,
  lockAllBookingFiles,
  relockAllBookingFiles,
  revokeOldBookingFiles,
} from '../../utils/bookingFileLocking'
import {
  countUnencryptedBookingAttachments,
  hasPlaintextBookingSecrets,
  isSealedBundle,
  listBookingAttachments,
} from '../../utils/bookingSecrets'
import {
  createFamilyLock,
  forgetFamilyKeyOnThisDevice,
  getActiveFamilyKey,
  MIN_PASSCODE_LENGTH,
  normalizePasscode,
  rememberFamilyKey,
  rewrapFamilyLock,
  subscribeFamilyLockChange,
  unlockFamilyLock,
  WrongPasscodeError,
} from '../../utils/familyLock'
import { hasGoogleDriveConfig } from '../../utils/googleDrive'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface FamilyPasscodeCardProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  /** Publishes the current draft (shown after a re-lock / migration). */
  onPublishNow?: () => void
}

type Notice = { tone: 'success' | 'error' | 'info'; text: ReactNode } | null

const BTN_PRIMARY =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#142947] disabled:cursor-not-allowed disabled:opacity-60'
const BTN_SECONDARY =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-4 py-2 text-sm font-semibold text-[#1B365D] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'

function validateNewPasscode(passcode: string, confirm: string): string | null {
  const clean = normalizePasscode(passcode)
  if (clean.length < MIN_PASSCODE_LENGTH) {
    return `Please use at least ${MIN_PASSCODE_LENGTH} letters — 3 or 4 ordinary words work best.`
  }
  if (clean !== normalizePasscode(confirm)) {
    return "The two passcodes don't match. Please type the same passcode twice."
  }
  return null
}

function PasscodeInput({
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  label: string
  value: string
  onChange: (next: string) => void
  autoComplete: string
  placeholder?: string
}) {
  const id = useId()
  const [show, setShow] = useState(false)
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLS}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          className={`${INPUT_CLS} min-h-[44px] pr-[4.75rem] text-sm`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-pressed={show}
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
          className="absolute top-1/2 right-1 inline-flex h-10 min-w-[4.25rem] -translate-y-1/2 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#475569] hover:bg-slate-100"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          <span>{show ? 'Hide' : 'Show'}</span>
        </button>
      </div>
    </div>
  )
}

function NoticeBox({ notice }: { notice: Notice }) {
  if (!notice) return null
  const cls =
    notice.tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : notice.tone === 'error'
        ? 'border-red-200 bg-red-50 text-red-800'
        : 'border-sky-200 bg-sky-50 text-sky-900'
  return (
    <div
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed sm:text-sm ${cls}`}
    >
      {notice.text}
    </div>
  )
}

const PASSCODE_ADVICE = (
  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#334155] sm:text-sm">
    <li>
      Pick <strong>3 or 4 ordinary words</strong> that are easy to say over the
      phone, e.g. <em>purple ferry miso lantern</em>. Capital letters and extra
      spaces don&apos;t matter.
    </li>
    <li>
      <strong>Write it down in your phone&apos;s notes app or password manager
      now.</strong> If it&apos;s forgotten it <strong>cannot be recovered</strong> —
      not by you, Google or GitHub — and locked booking files would have to be
      uploaded again.
    </li>
    <li>Share it with family by message or in person, never on the website.</li>
  </ul>
)

/**
 * Publish & Sync → "Family Passcode": set up, unlock on this device, change the
 * passcode, lock existing files (migration) and full re-lock (key rotation).
 */
export function FamilyPasscodeCard({
  bundle,
  onChange,
  onPublishNow,
}: FamilyPasscodeCardProps) {
  const lock = bundle.familyLock
  const [, setKeyVersion] = useState(0)
  useEffect(
    () => subscribeFamilyLockChange(() => setKeyVersion((v) => v + 1)),
    [],
  )
  const dataKey = getActiveFamilyKey(lock)

  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [mode, setMode] = useState<'none' | 'change' | 'relock'>('none')

  // Form fields
  const [organiser, setOrganiser] = useState(lock?.organiserName ?? '')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [savedIt, setSavedIt] = useState(false)

  const resetForm = () => {
    setCurrent('')
    setNext('')
    setConfirm('')
    setSavedIt(false)
  }

  const unlockedFiles = countUnencryptedBookingAttachments(bundle)
  const lockedFiles = listBookingAttachments(bundle).filter(
    ({ shot }) => shot.encrypted,
  ).length
  const hasPrivateData = hasPlaintextBookingSecrets(bundle)
  const sealedHere = isSealedBundle(bundle) && !dataKey
  const driveReady = hasGoogleDriveConfig()

  // ---- Actions -----------------------------------------------------------

  const handleSetUp = async () => {
    const problem = validateNewPasscode(next, confirm)
    if (problem) return setNotice({ tone: 'error', text: problem })
    if (!savedIt) {
      return setNotice({
        tone: 'error',
        text: 'Please tick the box to confirm you have saved the passcode somewhere safe.',
      })
    }
    setBusy('setup')
    setNotice(null)
    try {
      const created = await createFamilyLock(next, organiser)
      await rememberFamilyKey(created.lock.keyId, created.dataKey)
      onChange((prev) => ({ ...prev, familyLock: created.lock }))
      resetForm()
      setNotice({
        tone: 'success',
        text: (
          <>
            Family passcode is set and this device is unlocked.{' '}
            {unlockedFiles > 0
              ? 'Next: tap “Lock existing booking files” below, then publish.'
              : 'Tap “Update Main Site & Publish” to lock your booking details on the live site.'}
          </>
        ),
      })
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not set the passcode.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleUnlockHere = async () => {
    if (!lock) return
    setBusy('unlock')
    setNotice(null)
    try {
      await unlockFamilyLock(lock, current)
      resetForm()
      setNotice({
        tone: 'success',
        text: 'Unlocked on this device. Booking details are now editable.',
      })
    } catch (err) {
      setNotice({
        tone: 'error',
        text:
          err instanceof WrongPasscodeError
            ? "That passcode didn't work. Check your notes app and try again."
            : err instanceof Error
              ? err.message
              : 'Could not unlock.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleChangePasscode = async () => {
    if (!lock) return
    const problem = validateNewPasscode(next, confirm)
    if (problem) return setNotice({ tone: 'error', text: problem })
    if (!savedIt) {
      return setNotice({
        tone: 'error',
        text: 'Please tick the box to confirm you have saved the new passcode somewhere safe.',
      })
    }
    setBusy('change')
    setNotice(null)
    try {
      const rewrapped = await rewrapFamilyLock(lock, current, next, organiser)
      onChange((prev) => ({ ...prev, familyLock: rewrapped }))
      resetForm()
      setMode('none')
      setNotice({
        tone: 'success',
        text: 'Passcode changed. Tap “Update Main Site & Publish” so new devices use the new passcode. Phones that already unlocked keep working.',
      })
    } catch (err) {
      setNotice({
        tone: 'error',
        text:
          err instanceof WrongPasscodeError
            ? "Your current passcode didn't work, so nothing was changed. (Forgot it? Use “Full re-lock” instead.)"
            : err instanceof Error
              ? err.message
              : 'Could not change the passcode.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleLockExistingFiles = async () => {
    if (!dataKey) return
    if (!driveReady) {
      return setNotice({
        tone: 'error',
        text: 'Connect Google Drive below first — it is needed to re-upload the files.',
      })
    }
    setBusy('migrate')
    setNotice(null)
    try {
      const run = await lockAllBookingFiles(bundle, dataKey, (done, total) =>
        setBusy(`migrate:${done}/${total}`),
      )
      onChange((prev) => applyAttachmentReplacements(prev, run.replacements))
      setBusy('migrate:revoke')
      const revoke = await revokeOldBookingFiles(run.oldFileIds)
      setNotice({
        tone: run.failures.length || revoke.failed.length ? 'error' : 'success',
        text: (
          <>
            Locked {run.processed} booking file{run.processed === 1 ? '' : 's'}
            {revoke.secured > 0
              ? ` and switched off ${revoke.secured} old public link${revoke.secured === 1 ? '' : 's'} in Google Drive`
              : ''}
            .{' '}
            {run.failures.length > 0 && (
              <>
                Couldn&apos;t lock: {run.failures.map((f) => `${f.label} (${f.message})`).join('; ')}.{' '}
              </>
            )}
            {revoke.failed.length > 0 && (
              <>
                Couldn&apos;t switch off {revoke.failed.length} old link
                {revoke.failed.length === 1 ? '' : 's'} automatically — open
                Google Drive, find the old file(s) and set sharing to
                “Restricted” or delete them ({revoke.failed.map((f) => f.fileId).join(', ')}).{' '}
              </>
            )}
            <strong>Now publish</strong> so the live site uses the locked copies.
          </>
        ),
      })
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not lock the files.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleFullRelock = async () => {
    if (!lock || !dataKey) return
    const problem = validateNewPasscode(next, confirm)
    if (problem) return setNotice({ tone: 'error', text: problem })
    if (!savedIt) {
      return setNotice({
        tone: 'error',
        text: 'Please tick the box to confirm you have saved the new passcode somewhere safe.',
      })
    }
    if (lockedFiles > 0 && !driveReady) {
      return setNotice({
        tone: 'error',
        text: 'Connect Google Drive below first — every locked file has to be re-uploaded.',
      })
    }
    if (
      !window.confirm(
        'Full re-lock?\n\nEvery phone and tablet (including lost ones) will be locked out and must type the NEW passcode. All booking files will be re-uploaded. Afterwards, publish straight away.',
      )
    ) {
      return
    }
    setBusy('relock')
    setNotice(null)
    try {
      const created = await createFamilyLock(next, organiser || lock.organiserName)
      const run = await relockAllBookingFiles(bundle, dataKey, created.dataKey, (done, total) =>
        setBusy(`relock:${done}/${total}`),
      )
      if (run.failures.length > 0) {
        setNotice({
          tone: 'error',
          text: `Nothing was changed: ${run.failures.length} file(s) could not be re-locked (${run.failures
            .map((f) => `${f.label}: ${f.message}`)
            .join('; ')}). Fix or remove them and try again.`,
        })
        return
      }
      await rememberFamilyKey(created.lock.keyId, created.dataKey)
      onChange((prev) => ({
        ...applyAttachmentReplacements(prev, run.replacements),
        familyLock: created.lock,
      }))
      setBusy('relock:revoke')
      const revoke = await revokeOldBookingFiles(run.oldFileIds)
      resetForm()
      setMode('none')
      setNotice({
        tone: revoke.failed.length ? 'error' : 'success',
        text: (
          <>
            Re-locked with a brand-new key
            {run.processed > 0 ? ` and re-uploaded ${run.processed} file${run.processed === 1 ? '' : 's'}` : ''}.{' '}
            {revoke.failed.length > 0 &&
              `${revoke.failed.length} old file(s) couldn't be removed automatically (they're scrambled, so they're still unreadable). `}
            <strong>Publish now</strong> — until you do, the live site can&apos;t
            show booking files.
          </>
        ),
      })
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Full re-lock failed.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleForgetHere = async () => {
    if (
      !window.confirm(
        'Forget the passcode on this device? You will need to type it again to edit booking details here.',
      )
    ) {
      return
    }
    await forgetFamilyKeyOnThisDevice()
    setNotice({ tone: 'info', text: 'This device no longer remembers the passcode.' })
  }

  const handleOrganiserSave = () => {
    if (!lock) return
    const name = organiser.trim()
    onChange((prev) => {
      if (!prev.familyLock) return prev
      const updated = { ...prev.familyLock }
      if (name) updated.organiserName = name
      else delete updated.organiserName
      return { ...prev, familyLock: updated }
    })
    setNotice({ tone: 'success', text: 'Saved. Publish to show the new name.' })
  }

  const progressLabel = (() => {
    if (!busy) return null
    const [kind, prog] = busy.split(':')
    if (prog === 'revoke') return 'Switching off old Drive links…'
    if (kind === 'migrate' && prog) return `Locking files… ${prog}`
    if (kind === 'relock' && prog) return `Re-locking files… ${prog}`
    if (kind === 'setup' || kind === 'change' || kind === 'relock')
      return 'Working… (this takes a few seconds)'
    if (kind === 'unlock') return 'Checking…'
    return 'Working…'
  })()

  const savedCheckbox = (
    <label className="mt-3 flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-950 ring-1 ring-amber-200 sm:text-sm">
      <input
        type="checkbox"
        checked={savedIt}
        onChange={(e) => setSavedIt(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#1B365D]"
      />
      <span>
        I&apos;ve saved this passcode in my notes app / password manager. I
        understand it can&apos;t be recovered if forgotten.
      </span>
    </label>
  )

  // ---- Render --------------------------------------------------------------

  return (
    <section id="publish-family-passcode-section" className={CARD_CLS}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
            <Lock className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#111827]">Family Passcode</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#64748B] sm:text-sm">
              Your website and its GitHub copy are public, so booking details
              are locked with a family passcode. Confirmation numbers, notes
              and booking files are scrambled on <em>this</em> device before
              they leave it — GitHub and Google Drive only ever see scrambled
              data. Hotel names, dates and maps stay visible to everyone.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
            !lock
              ? 'bg-amber-50 text-amber-800 ring-amber-200'
              : dataKey
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : 'bg-slate-50 text-slate-700 ring-slate-200'
          }`}
        >
          {!lock ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : dataKey ? (
            <ShieldCheck className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5" />
          )}
          {!lock ? 'Not set up' : dataKey ? 'On · this device unlocked' : 'On · locked on this device'}
        </span>
      </div>

      {/* ---------------- Not set up yet ---------------- */}
      {!lock && (
        <div className="mt-4">
          {hasPrivateData && (
            <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 sm:text-sm">
              <strong>Your bookings aren&apos;t protected yet.</strong> Anyone
              with the website link can read the confirmation numbers and open
              the booking files. Set a passcode to lock them.
            </div>
          )}
          <h3 className="text-sm font-bold text-[#111827]">Set a family passcode</h3>
          {PASSCODE_ADVICE}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="family-organiser" className={LABEL_CLS}>
                Who should family ask if it doesn&apos;t work? (optional)
              </label>
              <input
                id="family-organiser"
                type="text"
                value={organiser}
                onChange={(e) => setOrganiser(e.target.value)}
                placeholder="e.g. Uncle Ken"
                className={`${INPUT_CLS} min-h-[44px] text-sm`}
              />
            </div>
            <PasscodeInput label="New passcode" value={next} onChange={setNext} autoComplete="new-password" placeholder="3–4 ordinary words" />
            <PasscodeInput label="Type it again" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          </div>
          {savedCheckbox}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void handleSetUp()} disabled={Boolean(busy)} className={BTN_PRIMARY}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>{busy ? progressLabel : 'Set family passcode'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ---------------- Set up, but this device needs the passcode ---------------- */}
      {lock && !dataKey && (
        <div className="mt-4">
          <h3 className="text-sm font-bold text-[#111827]">Unlock on this device</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            {sealedHere
              ? 'Booking details are locked. Type the family passcode to see and edit them here. This device will remember it.'
              : 'Type the family passcode so this device can lock new booking files.'}
          </p>
          <div className="mt-3 max-w-md">
            <PasscodeInput label="Family passcode" value={current} onChange={setCurrent} autoComplete="current-password" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void handleUnlockHere()} disabled={Boolean(busy) || !current.trim()} className={BTN_PRIMARY}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockOpen className="h-4 w-4" />}
              <span>{busy ? progressLabel : 'Unlock'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ---------------- Set up and unlocked here ---------------- */}
      {lock && dataKey && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              {lockedFiles} locked file{lockedFiles === 1 ? '' : 's'}
            </span>
            {unlockedFiles > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-900 ring-1 ring-amber-200">
                <AlertTriangle className="h-4 w-4" />
                {unlockedFiles} file{unlockedFiles === 1 ? '' : 's'} not locked yet
              </span>
            )}
          </div>

          {!bundle.pdfViewerApiKey && lockedFiles + unlockedFiles > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 sm:text-sm">
              <strong>One more step for your family:</strong> add the{' '}
              <a href="#publish-drive-viewer-key" className="font-bold underline">
                Drive viewer key
              </a>{' '}
              below. Without it, family phones can unlock confirmation numbers
              but can&apos;t download the locked booking files.
            </div>
          )}

          {unlockedFiles > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
              <h3 className="text-sm font-bold text-amber-950">Lock existing booking files</h3>
              <p className="mt-1 text-xs leading-relaxed text-amber-950 sm:text-sm">
                {unlockedFiles} file{unlockedFiles === 1 ? ' was' : 's were'} uploaded before the passcode existed.
                This downloads {unlockedFiles === 1 ? 'it' : 'each one'} from your Google Drive, locks{' '}
                {unlockedFiles === 1 ? 'it' : 'them'} on this device, uploads the locked copy, and then
                switches off the old file&apos;s public link (and moves it to your Drive
                trash) so old links saved in GitHub&apos;s history stop working.
                Publishing is blocked until this is done.
              </p>
              <button type="button" onClick={() => void handleLockExistingFiles()} disabled={Boolean(busy)} className={`${BTN_PRIMARY} mt-3`}>
                {busy?.startsWith('migrate') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>{busy?.startsWith('migrate') ? progressLabel : 'Lock existing booking files'}</span>
              </button>
            </div>
          )}

          <div>
            <label htmlFor="family-organiser-edit" className={LABEL_CLS}>
              Name shown in “check with …” when a passcode is wrong
            </label>
            <div className="flex max-w-md gap-2">
              <input
                id="family-organiser-edit"
                type="text"
                value={organiser}
                onChange={(e) => setOrganiser(e.target.value)}
                placeholder="the trip organiser"
                className={`${INPUT_CLS} min-h-[44px] text-sm`}
              />
              <button type="button" onClick={handleOrganiserSave} disabled={Boolean(busy)} className={BTN_SECONDARY}>
                Save
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'change' ? 'none' : 'change')
                resetForm()
                setNotice(null)
              }}
              disabled={Boolean(busy)}
              className={BTN_SECONDARY}
              aria-expanded={mode === 'change'}
            >
              <KeyRound className="h-4 w-4" />
              <span>Change passcode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'relock' ? 'none' : 'relock')
                resetForm()
                setNotice(null)
              }}
              disabled={Boolean(busy)}
              className={BTN_SECONDARY}
              aria-expanded={mode === 'relock'}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Full re-lock (lost phone)</span>
            </button>
            <button type="button" onClick={() => void handleForgetHere()} disabled={Boolean(busy)} className={BTN_SECONDARY}>
              <Lock className="h-4 w-4" />
              <span>Forget passcode on this device</span>
            </button>
          </div>

          {mode === 'change' && (
            <div className="rounded-xl border border-[#E5E9F0] bg-[#F8FAFC] p-3.5">
              <h3 className="text-sm font-bold text-[#111827]">Change passcode</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
                <strong>Quick and gentle:</strong> new phones will need the new
                passcode, but phones and tablets that already unlocked{' '}
                <strong>keep working</strong> without typing anything. Files
                don&apos;t need re-uploading. Use this if you simply want a
                nicer passcode.
              </p>
              {PASSCODE_ADVICE}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <PasscodeInput label="Current passcode" value={current} onChange={setCurrent} autoComplete="current-password" />
                <PasscodeInput label="New passcode" value={next} onChange={setNext} autoComplete="new-password" />
                <PasscodeInput label="Type new one again" value={confirm} onChange={setConfirm} autoComplete="new-password" />
              </div>
              {savedCheckbox}
              <button type="button" onClick={() => void handleChangePasscode()} disabled={Boolean(busy)} className={`${BTN_PRIMARY} mt-3`}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                <span>{busy ? progressLabel : 'Change passcode'}</span>
              </button>
            </div>
          )}

          {mode === 'relock' && (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5">
              <h3 className="text-sm font-bold text-red-900">Full re-lock (for a lost or stolen phone)</h3>
              <p className="mt-1 text-xs leading-relaxed text-red-950 sm:text-sm">
                <strong>Thorough:</strong> makes a brand-new lock. <strong>Every</strong>{' '}
                phone and tablet — including a lost one — is locked out until
                someone types the new passcode. All {lockedFiles} booking
                file{lockedFiles === 1 ? '' : 's'} are re-locked and re-uploaded
                (takes a minute), and the old copies are removed from Drive.
                You must publish straight afterwards. You don&apos;t need the old
                passcode.
              </p>
              {PASSCODE_ADVICE}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PasscodeInput label="New passcode" value={next} onChange={setNext} autoComplete="new-password" />
                <PasscodeInput label="Type it again" value={confirm} onChange={setConfirm} autoComplete="new-password" />
              </div>
              {savedCheckbox}
              <button type="button" onClick={() => void handleFullRelock()} disabled={Boolean(busy)} className={`${BTN_PRIMARY} mt-3 bg-red-800 hover:bg-red-900`}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                <span>{busy ? progressLabel : 'Re-lock everything'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      <NoticeBox notice={notice} />
      {notice?.tone === 'success' && onPublishNow && lock && (
        <button type="button" onClick={onPublishNow} className={`${BTN_PRIMARY} mt-2`}>
          <ShieldCheck className="h-4 w-4" />
          <span>Update Main Site &amp; Publish now</span>
        </button>
      )}
    </section>
  )
}
