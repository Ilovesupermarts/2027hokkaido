import { useState, type ImgHTMLAttributes } from 'react'
import {
  getStopImageFallbackUrl,
  resolveStopImageUrl,
} from '../utils/stopImages'

interface StopPhotoImgProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  rawUrl?: string
  onFinalError?: () => void
}

/**
 * Renders a stop header photo with `referrerPolicy="no-referrer"` and automatic
 * fallback to `raw.githubusercontent.com` when a freshly published GitHub Pages
 * asset is still propagating (~45–60s after commit).
 */
export function StopPhotoImg({
  rawUrl,
  onFinalError,
  alt = '',
  ...rest
}: StopPhotoImgProps) {
  const primarySrc = resolveStopImageUrl(rawUrl)
  const fallbackSrc = getStopImageFallbackUrl(rawUrl)
  const [fallbackForPrimary, setFallbackForPrimary] = useState<string | null>(
    null,
  )
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (!primarySrc) return null

  const useFallback = Boolean(
    fallbackSrc &&
      fallbackSrc !== primarySrc &&
      fallbackForPrimary === primarySrc,
  )
  const activeSrc = useFallback ? fallbackSrc! : primarySrc

  if (failedSrc === activeSrc) return null

  return (
    <img
      {...rest}
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!useFallback && fallbackSrc && fallbackSrc !== primarySrc) {
          setFallbackForPrimary(primarySrc)
        } else {
          setFailedSrc(activeSrc)
          onFinalError?.()
        }
      }}
    />
  )
}
