import { Check, Crop, Maximize2, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export interface CropQueueItem {
  file: File
  objectUrl: string
}

interface ImageCropModalProps {
  /** Queue of selected image files to crop sequentially */
  files: File[]
  title?: string
  confirmLabel?: string
  maxWidth?: number
  quality?: number
  defaultAspect?: AspectPresetId
  onComplete: (croppedDataUrls: string[]) => void
  onCancel: () => void
}

type AspectPresetId = 'free' | '16:9' | '4:3' | '1:1'

interface CropRect {
  /** Normalized [0..1] coordinates relative to the image */
  x: number
  y: number
  w: number
  h: number
}

type DragHandle =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'

const ASPECT_PRESETS: {
  id: AspectPresetId
  label: string
  ratio: number | null
}[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
]

const MIN_CROP_FRAC = 0.08
const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 }

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function buildAspectCrop(
  imgW: number,
  imgH: number,
  targetRatio: number,
): CropRect {
  if (!imgW || !imgH) return FULL_CROP
  const imgRatio = imgW / imgH
  if (imgRatio > targetRatio) {
    // Image is wider than target ratio -> full height, centered width
    const w = clamp(targetRatio / imgRatio, MIN_CROP_FRAC, 1)
    return { x: (1 - w) / 2, y: 0, w, h: 1 }
  }
  // Image is taller than target ratio -> full width, centered height
  const h = clamp(imgRatio / targetRatio, MIN_CROP_FRAC, 1)
  return { x: 0, y: (1 - h) / 2, w: 1, h }
}

function exportCroppedJpegDataUrl(
  img: HTMLImageElement,
  crop: CropRect,
  maxWidth: number,
  quality: number,
): string {
  const natW = img.naturalWidth || img.width
  const natH = img.naturalHeight || img.height
  if (!natW || !natH) {
    throw new Error('Image has not finished loading yet.')
  }

  const sx = Math.round(crop.x * natW)
  const sy = Math.round(crop.y * natH)
  const sw = Math.max(1, Math.round(crop.w * natW))
  const sh = Math.max(1, Math.round(crop.h * natH))

  const scale = sw > maxWidth ? maxWidth / sw : 1
  const outW = Math.max(1, Math.round(sw * scale))
  const outH = Math.max(1, Math.round(sh * scale))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Could not initialize image canvas.')
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, outW, outH)
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH)

  return canvas.toDataURL('image/jpeg', quality)
}

export function ImageCropModal({
  files,
  title = 'Crop Image',
  confirmLabel = 'Crop & Use',
  maxWidth = 1600,
  quality = 0.88,
  defaultAspect = 'free',
  onComplete,
  onCancel,
}: ImageCropModalProps) {
  const [currentIdx, setCurrentIdx] = useState(0)
  const [results, setResults] = useState<string[]>([])
  const [aspectId, setAspectId] = useState<AspectPresetId>(defaultAspect)
  const [crop, setCrop] = useState<CropRect>(FULL_CROP)
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  })
  const [exportError, setExportError] = useState<string | null>(null)

  const imgRef = useRef<HTMLImageElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    pointerId: number
    handle: DragHandle
    startClientX: number
    startClientY: number
    startCrop: CropRect
    stageW: number
    stageH: number
  } | null>(null)

  const currentFile = files[currentIdx] ?? null
  const totalCount = files.length
  const activeAspectRatio =
    ASPECT_PRESETS.find((p) => p.id === aspectId)?.ratio ?? null

  const objectUrl = useMemo(
    () => (currentFile ? URL.createObjectURL(currentFile) : ''),
    [currentFile],
  )

  useEffect(() => {
    if (!objectUrl) return
    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [objectUrl])

  // Escape key closes modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  const handleImageLoad = () => {
    const img = imgRef.current
    if (!img) return
    const w = img.naturalWidth || img.width
    const h = img.naturalHeight || img.height
    setNaturalSize({ w, h })
    const presetRatio =
      ASPECT_PRESETS.find((p) => p.id === defaultAspect)?.ratio ?? null
    if (presetRatio && w > 0 && h > 0) {
      setCrop(buildAspectCrop(w, h, presetRatio))
    } else {
      setCrop(FULL_CROP)
    }
  }

  const handleSelectAspect = (presetId: AspectPresetId) => {
    setAspectId(presetId)
    const ratio = ASPECT_PRESETS.find((p) => p.id === presetId)?.ratio ?? null
    if (!ratio) return
    if (naturalSize.w > 0 && naturalSize.h > 0) {
      setCrop(buildAspectCrop(naturalSize.w, naturalSize.h, ratio))
    }
  }

  const handleResetCrop = () => {
    setAspectId('free')
    setCrop(FULL_CROP)
  }

  const startDrag = useCallback(
    (handle: DragHandle, e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault()
      e.stopPropagation()
      const stage = stageRef.current
      if (!stage) return
      const rect = stage.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return

      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // ignore if pointer capture unavailable
      }

      dragRef.current = {
        pointerId: e.pointerId,
        handle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startCrop: crop,
        stageW: rect.width,
        stageH: rect.height,
      }
    },
    [crop],
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      e.preventDefault()

      const dx = (e.clientX - drag.startClientX) / drag.stageW
      const dy = (e.clientY - drag.startClientY) / drag.stageH
      const s = drag.startCrop

      if (drag.handle === 'move') {
        const nextX = clamp(s.x + dx, 0, 1 - s.w)
        const nextY = clamp(s.y + dy, 0, 1 - s.h)
        setCrop({ x: nextX, y: nextY, w: s.w, h: s.h })
        return
      }

      let left = s.x
      let top = s.y
      let right = s.x + s.w
      let bottom = s.y + s.h

      if (drag.handle.includes('w')) {
        left = clamp(s.x + dx, 0, right - MIN_CROP_FRAC)
      }
      if (drag.handle.includes('e')) {
        right = clamp(s.x + s.w + dx, left + MIN_CROP_FRAC, 1)
      }
      if (drag.handle.includes('n')) {
        top = clamp(s.y + dy, 0, bottom - MIN_CROP_FRAC)
      }
      if (drag.handle.includes('s')) {
        bottom = clamp(s.y + s.h + dy, top + MIN_CROP_FRAC, 1)
      }

      let w = right - left
      let h = bottom - top

      // Enforce aspect ratio when a fixed preset is active
      if (activeAspectRatio && drag.stageW > 0 && drag.stageH > 0) {
        const stageRatio = drag.stageW / drag.stageH
        // (w * stageW) / (h * stageH) = activeAspectRatio => w / h = activeAspectRatio / stageRatio
        const normRatio = activeAspectRatio / stageRatio

        if (drag.handle === 'n' || drag.handle === 's') {
          w = h * normRatio
          if (w > 1) {
            w = 1
            h = w / normRatio
          }
          const cx = s.x + s.w / 2
          left = clamp(cx - w / 2, 0, 1 - w)
          if (drag.handle === 'n') top = bottom - h
          else bottom = top + h
        } else if (drag.handle === 'e' || drag.handle === 'w') {
          h = w / normRatio
          if (h > 1) {
            h = 1
            w = h * normRatio
          }
          const cy = s.y + s.h / 2
          top = clamp(cy - h / 2, 0, 1 - h)
          if (drag.handle === 'w') left = right - w
          else right = left + w
        } else {
          // Corner handle: derive height from width and clamp to bounds
          const desiredH = w / normRatio
          if (drag.handle.includes('n')) {
            const maxH = bottom
            h = clamp(desiredH, MIN_CROP_FRAC, maxH)
            w = h * normRatio
            if (drag.handle.includes('w')) {
              if (w > right) {
                w = right
                h = w / normRatio
              }
              left = right - w
            } else {
              if (left + w > 1) {
                w = 1 - left
                h = w / normRatio
              }
            }
            top = bottom - h
          } else {
            const maxH = 1 - top
            h = clamp(desiredH, MIN_CROP_FRAC, maxH)
            w = h * normRatio
            if (drag.handle.includes('w')) {
              if (w > right) {
                w = right
                h = w / normRatio
              }
              left = right - w
            } else {
              if (left + w > 1) {
                w = 1 - left
                h = w / normRatio
              }
            }
          }
        }
      }

      setCrop({
        x: clamp(left, 0, 1 - MIN_CROP_FRAC),
        y: clamp(top, 0, 1 - MIN_CROP_FRAC),
        w: clamp(w, MIN_CROP_FRAC, 1 - clamp(left, 0, 1 - MIN_CROP_FRAC)),
        h: clamp(h, MIN_CROP_FRAC, 1 - clamp(top, 0, 1 - MIN_CROP_FRAC)),
      })
    },
    [activeAspectRatio],
  )

  const endDrag = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null
    }
  }, [])

  const commitCrop = (useFull: boolean) => {
    const img = imgRef.current
    if (!img || !naturalSize.w || !naturalSize.h) {
      setExportError('Please wait a moment for the image to load.')
      return
    }
    try {
      const dataUrl = exportCroppedJpegDataUrl(
        img,
        useFull ? FULL_CROP : crop,
        maxWidth,
        quality,
      )
      const nextResults = [...results, dataUrl]
      if (currentIdx + 1 < totalCount) {
        setResults(nextResults)
        setNaturalSize({ w: 0, h: 0 })
        setCrop(FULL_CROP)
        setAspectId(defaultAspect)
        setExportError(null)
        setCurrentIdx(currentIdx + 1)
      } else {
        onComplete(nextResults)
      }
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Could not crop this image.',
      )
    }
  }

  if (!currentFile || typeof document === 'undefined') return null

  const outPixelW = Math.max(1, Math.round(crop.w * naturalSize.w))
  const outPixelH = Math.max(1, Math.round(crop.h * naturalSize.h))
  const isCropped =
    crop.x > 0.005 || crop.y > 0.005 || crop.w < 0.995 || crop.h < 0.995

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-crop-modal-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0F172A]/80 p-2.5 backdrop-blur-xs sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#DCE2EC] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#F1F5F9] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
              <Crop className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="image-crop-modal-title"
                  className="truncate text-sm font-bold text-[#111827] sm:text-base"
                >
                  {title}
                </h3>
                {totalCount > 1 && (
                  <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[11px] font-bold text-[#334155]">
                    {currentIdx + 1} / {totalCount}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[#64748B]">
                Drag corners or edges to trim out extra margins or private info,
                then tap <strong>{confirmLabel}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel crop"
            className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Aspect Preset Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] bg-[#FAFBFD] px-4 py-2 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#64748B]">
              Ratio:
            </span>
            {ASPECT_PRESETS.map((preset) => {
              const active = aspectId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectAspect(preset.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'bg-[#1B365D] text-white shadow-2xs'
                      : 'border border-[#DCE2EC] bg-white text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            {naturalSize.w > 0 && (
              <span className="font-mono-code text-[10.5px] font-semibold text-[#64748B]">
                {outPixelW} × {outPixelH}px
              </span>
            )}
            {isCropped && (
              <button
                type="button"
                onClick={handleResetCrop}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2 py-1 text-[11px] font-semibold text-[#334155] hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Crop Stage */}
        <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-[#0F172A] p-4 select-none sm:p-6">
          {objectUrl && (
            <div
              ref={stageRef}
              className="relative inline-block max-h-[56dvh] max-w-full touch-none select-none"
            >
              <img
                ref={imgRef}
                src={objectUrl}
                alt="Image to crop"
                draggable={false}
                onLoad={handleImageLoad}
                className="block max-h-[56dvh] max-w-full object-contain select-none"
              />

              {/* Darkened Outside Mask (4 bands around the crop rectangle) */}
              {naturalSize.w > 0 && (
                <>
                  <div
                    className="pointer-events-none absolute top-0 right-0 left-0 bg-black/58"
                    style={{ height: `${crop.y * 100}%` }}
                  />
                  <div
                    className="pointer-events-none absolute right-0 bottom-0 left-0 bg-black/58"
                    style={{ height: `${(1 - crop.y - crop.h) * 100}%` }}
                  />
                  <div
                    className="pointer-events-none absolute left-0 bg-black/58"
                    style={{
                      top: `${crop.y * 100}%`,
                      height: `${crop.h * 100}%`,
                      width: `${crop.x * 100}%`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute right-0 bg-black/58"
                    style={{
                      top: `${crop.y * 100}%`,
                      height: `${crop.h * 100}%`,
                      width: `${(1 - crop.x - crop.w) * 100}%`,
                    }}
                  />

                  {/* Draggable Crop Selection Box */}
                  <div
                    data-testid="crop-selection-box"
                    onPointerDown={(e) => startDrag('move', e)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.w * 100}%`,
                      height: `${crop.h * 100}%`,
                    }}
                    className="absolute cursor-move touch-none border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
                  >
                    {/* Rule-of-thirds guides */}
                    <div className="pointer-events-none absolute inset-0">
                      <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
                      <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
                      <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
                      <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
                    </div>

                    {/* 4 Corner Handles (generous touch hit targets) */}
                    {(
                      [
                        {
                          handle: 'nw' as const,
                          pos: '-top-3 -left-3 cursor-nwse-resize',
                          bar: 'border-t-[3px] border-l-[3px] rounded-tl-sm top-2.5 left-2.5',
                        },
                        {
                          handle: 'ne' as const,
                          pos: '-top-3 -right-3 cursor-nesw-resize',
                          bar: 'border-t-[3px] border-r-[3px] rounded-tr-sm top-2.5 right-2.5',
                        },
                        {
                          handle: 'sw' as const,
                          pos: '-bottom-3 -left-3 cursor-nesw-resize',
                          bar: 'border-b-[3px] border-l-[3px] rounded-bl-sm bottom-2.5 left-2.5',
                        },
                        {
                          handle: 'se' as const,
                          pos: '-bottom-3 -right-3 cursor-nwse-resize',
                          bar: 'border-b-[3px] border-r-[3px] rounded-br-sm bottom-2.5 right-2.5',
                        },
                      ] as const
                    ).map((c) => (
                      <div
                        key={c.handle}
                        data-crop-handle={c.handle}
                        onPointerDown={(e) => startDrag(c.handle, e)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        className={`absolute z-20 h-9 w-9 touch-none ${c.pos}`}
                      >
                        <span
                          className={`pointer-events-none absolute h-4 w-4 border-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${c.bar}`}
                        />
                      </div>
                    ))}

                    {/* 4 Edge Handles */}
                    <div
                      data-crop-handle="n"
                      onPointerDown={(e) => startDrag('n', e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="absolute -top-2.5 left-1/2 z-10 flex h-6 w-12 -translate-x-1/2 cursor-ns-resize touch-none items-center justify-center"
                    >
                      <span className="h-1 w-7 rounded-full bg-white shadow-sm" />
                    </div>
                    <div
                      data-crop-handle="s"
                      onPointerDown={(e) => startDrag('s', e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="absolute -bottom-2.5 left-1/2 z-10 flex h-6 w-12 -translate-x-1/2 cursor-ns-resize touch-none items-center justify-center"
                    >
                      <span className="h-1 w-7 rounded-full bg-white shadow-sm" />
                    </div>
                    <div
                      data-crop-handle="w"
                      onPointerDown={(e) => startDrag('w', e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="absolute top-1/2 -left-2.5 z-10 flex h-12 w-6 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center"
                    >
                      <span className="h-7 w-1 rounded-full bg-white shadow-sm" />
                    </div>
                    <div
                      data-crop-handle="e"
                      onPointerDown={(e) => startDrag('e', e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="absolute top-1/2 -right-2.5 z-10 flex h-12 w-6 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center"
                    >
                      <span className="h-7 w-1 rounded-full bg-white shadow-sm" />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {exportError && (
          <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
            {exportError}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] bg-white px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:bg-slate-50"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="crop-modal-use-full-btn"
              type="button"
              disabled={!naturalSize.w}
              onClick={() => commitCrop(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3.5 py-2 text-xs font-semibold text-[#1B365D] hover:bg-slate-100 disabled:opacity-50"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Use Full Image</span>
            </button>

            <button
              id="crop-modal-confirm-btn"
              type="button"
              disabled={!naturalSize.w}
              onClick={() => commitCrop(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158] active:scale-[0.98] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>
                {currentIdx + 1 < totalCount ? 'Crop & Next' : confirmLabel}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
