import { AlertTriangle, Loader2, Lock, RotateCcw } from 'lucide-react'

/**
 * Plain-English "couldn't open this private file" box with a big Try again
 * button (used in the full-screen viewer and PDF pages).
 */
export function LockedFileError({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      data-testid="locked-file-error"
      className="flex w-full max-w-md flex-col items-center gap-3 rounded-xl bg-[#fdf3e7] px-4 py-5 text-center text-[0.9375rem] leading-snug font-medium text-[#5b3a12]"
    >
      <AlertTriangle className="h-6 w-6 shrink-0 text-[#b45309]" aria-hidden="true" />
      <p>{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#12354e] px-5 py-2 text-[0.9375rem] font-bold text-white active:scale-[0.98]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Try again</span>
        </button>
      )}
    </div>
  )
}

/** Compact version for thumbnails (inside a tappable tile, so no nested button). */
export function LockedFileTileError({ message }: { message: string }) {
  return (
    <span
      data-testid="locked-file-tile-error"
      className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-1.5 bg-[#fdf3e7] px-3 text-center text-[0.75rem] leading-snug font-semibold text-[#5b3a12]"
    >
      <AlertTriangle className="h-5 w-5 shrink-0 text-[#b45309]" aria-hidden="true" />
      <span className="line-clamp-4">{message}</span>
      <span className="text-[0.6875rem] font-bold underline">Tap to try again</span>
    </span>
  )
}

/** Thumbnail placeholder while a private file is downloaded and unlocked. */
export function LockedFileTileLoading() {
  return (
    <span
      data-testid="locked-file-tile-loading"
      className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-1.5 bg-black/5 px-3 text-center text-[0.75rem] font-semibold text-[var(--wada-ink-soft,#334155)]"
    >
      <span className="relative inline-flex">
        <Lock className="h-5 w-5 opacity-70" aria-hidden="true" />
        <Loader2 className="absolute -right-3 -bottom-2 h-4 w-4 animate-spin" aria-hidden="true" />
      </span>
      <span>Opening private file…</span>
    </span>
  )
}
