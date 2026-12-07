/**
 * Strips invisible orphan-prevention characters (word joiners, zero-width spaces)
 * and converts non-breaking spaces back to standard spaces so pasted locations
 * work cleanly in Google Maps, transit apps, and search fields.
 */
export function cleanTextForClipboard(text: string): string {
  return text
    .replace(/[\u2060\u200B\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .trim()
}

/**
 * Copies text to the clipboard with a reliable fallback for mobile browsers
 * and non-HTTPS contexts where navigator.clipboard may be unavailable.
 */
export async function copyToClipboard(rawText: string): Promise<boolean> {
  const text = cleanTextForClipboard(rawText)
  if (!text) return false

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy textarea selection fallback
    }
  }

  if (typeof document === 'undefined') return false

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '0'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)

    const selection = document.getSelection()
    const previousRange =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null

    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    const copied = document.execCommand('copy')

    document.body.removeChild(textarea)
    if (previousRange && selection) {
      selection.removeAllRanges()
      selection.addRange(previousRange)
    }
    return copied
  } catch {
    return false
  }
}
