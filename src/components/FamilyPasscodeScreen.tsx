import { Eye, EyeOff, Loader2, Lock, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { UnlockResult } from '../hooks/useFamilyBookingLock'

interface FamilyPasscodeFormProps {
  organiserName: string
  onUnlock: (passcode: string) => Promise<UnlockResult>
  onSuccess?: (result: UnlockResult) => void
  autoFocus?: boolean
  headingId?: string
}

/**
 * Big, senior-friendly "Enter family passcode" form: large text, one big input
 * with a Show/Hide toggle, one big button, and a plain-English error.
 */
export function FamilyPasscodeForm({
  organiserName,
  onUnlock,
  onSuccess,
  autoFocus = false,
  headingId,
}: FamilyPasscodeFormProps) {
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [passcode, setPasscode] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true })
  }, [autoFocus])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!passcode.trim()) {
      setError('Please type the family passcode first.')
      inputRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await onUnlock(passcode)
      if (result.ok) {
        setPasscode('')
        onSuccess?.(result)
      } else {
        setError(
          result.message ??
            `That passcode didn't work — check with ${organiserName}.`,
        )
        inputRef.current?.select()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="w-full">
      <div className="flex flex-col items-center text-center">
        <div
          className="flex h-16 w-16 items-center justify-center rounded-full text-white shadow-md"
          style={{ background: 'var(--wada-ink)' }}
          aria-hidden="true"
        >
          <Lock className="h-8 w-8" />
        </div>
        <h2
          id={headingId}
          className="mt-4 font-display text-[1.625rem] leading-tight font-bold text-[var(--wada-ink)]"
        >
          Enter family passcode
        </h2>
        <p className="mt-2 max-w-md text-[1.0625rem] leading-relaxed text-[var(--wada-ink-soft)]">
          Booking details are private. Type the family passcode once — this
          phone or tablet will remember it.
        </p>
      </div>

      <label
        htmlFor={inputId}
        className="mt-5 block text-[1.0625rem] font-bold text-[var(--wada-ink)]"
      >
        Family passcode
      </label>
      <div className="relative mt-1.5">
        <input
          ref={inputRef}
          id={inputId}
          name="family-passcode"
          type={show ? 'text' : 'password'}
          value={passcode}
          onChange={(e) => {
            setPasscode(e.target.value)
            if (error) setError(null)
          }}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          aria-invalid={error ? true : undefined}
          disabled={busy}
          className={`h-14 w-full rounded-2xl border-2 bg-white px-4 pr-[6.5rem] text-[1.25rem] text-[var(--wada-ink)] shadow-inner outline-none transition-colors placeholder:text-[var(--wada-ink-muted)] focus:border-[var(--wada-ink)] disabled:opacity-70 ${
            error ? 'border-[#b3261e]' : 'border-[var(--wada-border-strong)]'
          }`}
          placeholder="e.g. blue sky ramen"
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-pressed={show}
          aria-controls={inputId}
          className="absolute top-1/2 right-1.5 inline-flex h-11 min-w-[5.5rem] -translate-y-1/2 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--wada-surface-subtle)] px-3 text-[0.9375rem] font-bold text-[var(--wada-ink)] active:scale-[0.98]"
        >
          {show ? (
            <EyeOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
          <span>{show ? 'Hide' : 'Show'}</span>
        </button>
      </div>
      <p
        id={hintId}
        className="mt-1.5 text-[0.9375rem] text-[var(--wada-ink-muted)]"
      >
        Capital letters and extra spaces don&apos;t matter.
      </p>

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-3 rounded-xl border-2 border-[#b3261e]/40 bg-[#fdecea] px-4 py-3 text-[1.0625rem] leading-snug font-semibold text-[#8c1d18]"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-4 inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-[1.1875rem] font-bold text-white shadow-md transition-transform active:scale-[0.99] disabled:cursor-wait disabled:opacity-80"
        style={{ background: 'var(--wada-ink)' }}
      >
        {busy ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <span>Checking…</span>
          </>
        ) : (
          <span>Unlock bookings</span>
        )}
      </button>
    </form>
  )
}

/** Inline screen used in place of the Bookings tab while it is locked. */
export function FamilyPasscodeCard(
  props: Omit<FamilyPasscodeFormProps, 'headingId'>,
) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      data-testid="family-passcode-screen"
      className="washi-card mx-auto w-full max-w-lg rounded-3xl border p-5 sm:p-7"
    >
      <FamilyPasscodeForm {...props} headingId={headingId} />
    </section>
  )
}

interface FamilyPasscodeDialogProps
  extends Omit<FamilyPasscodeFormProps, 'headingId' | 'autoFocus'> {
  onClose: () => void
}

/** Modal version, opened from a locked "Booking Files" button in the timeline. */
export function FamilyPasscodeDialog({
  onClose,
  ...formProps
}: FamilyPasscodeDialogProps) {
  const headingId = useId()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        data-testid="family-passcode-dialog"
        className="relative max-h-[100dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--wada-paper)] px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-7"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--wada-ink)] hover:bg-black/5"
        >
          <X className="h-6 w-6" />
        </button>
        <FamilyPasscodeForm {...formProps} headingId={headingId} autoFocus />
      </div>
    </div>,
    document.body,
  )
}
