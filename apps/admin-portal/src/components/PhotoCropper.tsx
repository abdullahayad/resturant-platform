import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { findContentBox, renderFrame } from '@/lib/squareImage'

const VIEW = 280 // on-screen circle size, px
const MIN_ZOOM = 0.3
const MAX_ZOOM = 5

interface PhotoCropperProps {
  source: Blob
  name: string
  /** circle: Home cuisine circles (default); square: mood cards. */
  shape?: 'circle' | 'square'
  onCancel: () => void
  onDone: (file: File) => void
}

/**
 * Lets the admin frame a photo inside the round Home circle: zoom with the
 * slider, the − / + buttons or the mouse wheel, and drag to move it.
 * Opens on a frame that already skips white or empty margins.
 */
export function PhotoCropper({ source, name, shape = 'circle', onCancel, onDone }: PhotoCropperProps) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // Image top-left inside the circle and how big one image pixel is drawn.
  const [frame, setFrame] = useState({ x: 0, y: 0, scale: 1 })
  const [baseScale, setBaseScale] = useState(1)
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    const objectUrl = URL.createObjectURL(source)
    setUrl(objectUrl)
    createImageBitmap(source)
      .then((bmp) => {
        if (cancelled) return
        const cover = VIEW / Math.min(bmp.width, bmp.height)
        const box = findContentBox(bmp)
        const scale = VIEW / box.side
        setBaseScale(cover)
        setFrame({ x: -box.x * scale, y: -box.y * scale, scale })
        setBitmap(bmp)
      })
      .catch(() => setError('This file could not be opened as a picture.'))
    return () => {
      cancelled = true
      URL.revokeObjectURL(objectUrl)
    }
  }, [source])

  const zoom = frame.scale / baseScale
  // Zoom around the centre of the circle so the middle stays in place.
  const setZoom = (next: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))
    setFrame((f) => {
      const s2 = z * baseScale
      const c = VIEW / 2
      return { scale: s2, x: c - ((c - f.x) * s2) / f.scale, y: c - ((c - f.y) * s2) / f.scale }
    })
  }

  const reset = () => {
    if (!bitmap) return
    setFrame({ scale: baseScale, x: (VIEW - bitmap.width * baseScale) / 2, y: (VIEW - bitmap.height * baseScale) / 2 })
  }

  const save = async () => {
    if (!bitmap) return
    setSaving(true)
    try {
      onDone(await renderFrame(bitmap, { viewport: VIEW, offsetX: frame.x, offsetY: frame.y, scale: frame.scale }, name))
    } catch {
      setError('Could not prepare the photo.')
      setSaving(false)
    }
  }

  // Portal to <body>: inside the form a parent can shift a "fixed" box, which
  // pushed the window below the screen. Here it always opens centred.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4" onClick={onCancel}>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-semibold">{shape === 'circle' ? 'Fit the photo in the circle' : 'Fit the photo in the square'}</h3>
        <p className="mt-1 text-xs text-muted-foreground">Zoom with the slider or mouse wheel, drag to move.</p>

        <div className="mt-4 flex justify-center">
          <div
            className={`relative cursor-grab touch-none select-none overflow-hidden bg-white ring-2 ring-primary active:cursor-grabbing ${shape === 'circle' ? 'rounded-full' : 'rounded-2xl'}`}
            style={{ width: VIEW, height: VIEW }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { px: e.clientX, py: e.clientY, x: frame.x, y: frame.y }
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d) return
              setFrame((f) => ({ ...f, x: d.x + e.clientX - d.px, y: d.y + e.clientY - d.py }))
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onWheel={(e) => setZoom(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          >
            {bitmap && url && (
              <img
                src={url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute left-0 top-0 max-w-none"
                style={{
                  width: bitmap.width * frame.scale,
                  height: bitmap.height * frame.scale,
                  transform: `translate(${frame.x}px, ${frame.y}px)`,
                }}
              />
            )}
            {!bitmap && !error && (
              <div className="flex h-full items-center justify-center text-sm text-neutral-500">Loading…</div>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setZoom(zoom / 1.15)}
            className="h-8 w-8 rounded-full border border-border text-lg leading-none hover:border-primary"
            aria-label="Zoom out"
          >
            −
          </button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-primary"
            aria-label="Zoom"
          />
          <button
            type="button"
            onClick={() => setZoom(zoom * 1.15)}
            className="h-8 w-8 rounded-full border border-border text-lg leading-none hover:border-primary"
            aria-label="Zoom in"
          >
            +
          </button>
        </div>

        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

        <div className="mt-5 flex items-center justify-between gap-2">
          <button type="button" onClick={reset} disabled={!bitmap} className="text-sm text-muted-foreground hover:text-foreground">
            {shape === 'circle' ? 'Fill circle' : 'Fill square'}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="rounded-lg border border-border px-4 py-2 text-sm">
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!bitmap || saving}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Use photo'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
