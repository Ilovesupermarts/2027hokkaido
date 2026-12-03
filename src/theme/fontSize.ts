export type ReaderFontSize = 'normal' | 'large' | 'xlarge'

export interface ReaderFontSizeOption {
  id: ReaderFontSize
  label: string
  buttonLabel: string
  mobileButtonLabel: string
  percent: number
  glyphPx: number
  previewPx: number
}

export const READER_FONT_SIZE_OPTIONS: readonly ReaderFontSizeOption[] = [
  {
    id: 'normal',
    label: 'Normal',
    buttonLabel: 'Text Size',
    mobileButtonLabel: 'Text',
    percent: 100,
    glyphPx: 16,
    previewPx: 14,
  },
  {
    id: 'large',
    label: 'Large',
    buttonLabel: 'Large Text',
    mobileButtonLabel: 'Large',
    percent: 118,
    glyphPx: 20,
    previewPx: 16.5,
  },
  {
    id: 'xlarge',
    label: 'Extra Large',
    buttonLabel: 'XL Text',
    mobileButtonLabel: 'XL',
    percent: 135,
    glyphPx: 24,
    previewPx: 19,
  },
] as const

const STORAGE_KEY = 'hokkaido-reader-font-size'

function isReaderFontSize(value: unknown): value is ReaderFontSize {
  return value === 'normal' || value === 'large' || value === 'xlarge'
}

export function getReaderFontSizeOption(
  size: ReaderFontSize,
): ReaderFontSizeOption {
  return (
    READER_FONT_SIZE_OPTIONS.find((opt) => opt.id === size) ??
    READER_FONT_SIZE_OPTIONS[0]
  )
}

export function loadReaderFontSize(): ReaderFontSize {
  if (typeof window === 'undefined') return 'normal'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return isReaderFontSize(saved) ? saved : 'normal'
  } catch {
    return 'normal'
  }
}

export function saveReaderFontSize(size: ReaderFontSize): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, size)
  } catch {
    // Ignore storage failures in restricted browsing modes
  }
}

export function applyReaderFontSizeToDocument(size: ReaderFontSize): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (size === 'normal') {
    delete root.dataset.fontSize
  } else {
    root.dataset.fontSize = size
  }
}
