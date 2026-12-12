import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { useDecryptedObjectUrl } from '../utils/encryptedFiles'
import {
  getStopImageFallbackUrl,
  resolveStopImageUrl,
} from '../utils/stopImages'

interface StopPhotoImgProps
  extends Omit<ComponentProps<'img'>, 'src' | 'onError'> {
  rawUrl?: string
  onFinalError?: (message?: string) => void
  /** Locked files only: shown while the file is downloaded & decrypted. */
  loadingFallback?: ReactNode
  /** Locked files only: shown (with a retry action) when the file can't be opened. */
  renderError?: (message: string, retry: () => void) => ReactNode
}

/**
 * Renders a stop header photo with `referrerPolicy="no-referrer"` and automatic
 * fallback to `raw.githubusercontent.com` when a freshly published GitHub Pages
 * asset is still propagating (~45–60s after commit).
 *
 * Locked (encrypted) booking files are downloaded, decrypted in the browser and
 * shown through a temporary `blob:` URL instead (see `utils/encryptedFiles.ts`).
 */
export function StopPhotoImg(props: StopPhotoImgProps) {
  const [retryToken, setRetryToken] = useState(0)
  const decrypted = useDecryptedObjectUrl(props.rawUrl, retryToken)
  if (decrypted.isEncrypted) {
    return (
      <DecryptedImg
        {...props}
        decrypted={decrypted}
        onRetry={() => setRetryToken((v) => v + 1)}
      />
    )
  }
  return <PlainStopPhotoImg {...props} />
}

function DecryptedImg({
  rawUrl: _rawUrl,
  onFinalError,
  alt = '',
  decrypted,
  loadingFallback,
  renderError,
  onRetry,
  ...rest
}: StopPhotoImgProps & {
  decrypted: ReturnType<typeof useDecryptedObjectUrl>
  onRetry: () => void
}) {
  const [decodeFailed, setDecodeFailed] = useState<string | null>(null)
  const onFinalErrorRef = useRef(onFinalError)
  useEffect(() => {
    onFinalErrorRef.current = onFinalError
  })
  useEffect(() => {
    if (decrypted.error) onFinalErrorRef.current?.(decrypted.error)
  }, [decrypted.error])
  if (decrypted.error) return renderError?.(decrypted.error, onRetry) ?? null
  if (!decrypted.objectUrl) return loadingFallback ?? null
  if (decodeFailed === decrypted.objectUrl) {
    const msg =
      "This booking file was unlocked but couldn't be displayed. It may need to be uploaded again."
    return renderError?.(msg, onRetry) ?? null
  }
  return (
    <img
      {...rest}
      src={decrypted.objectUrl}
      alt={alt}
      onError={() => {
        setDecodeFailed(decrypted.objectUrl)
        onFinalErrorRef.current?.(
          "This booking file was unlocked but couldn't be displayed.",
        )
      }}
    />
  )
}

function PlainStopPhotoImg({
  rawUrl,
  onFinalError,
  loadingFallback: _loadingFallback,
  renderError: _renderError,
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
