/**
 * Helpers for round Home-circle photos: find the subject inside plain
 * white or see-through margins (for a good starting frame), and render
 * the admin's chosen frame to a 512×512 JPEG.
 */

export interface ContentBox {
  x: number
  y: number
  side: number
}

/** The centred square around the subject, ignoring white/transparent margins. */
export function findContentBox(bitmap: ImageBitmap): ContentBox {
  const { width, height } = bitmap
  const whole = { x: (width - Math.min(width, height)) / 2, y: (height - Math.min(width, height)) / 2, side: Math.min(width, height) }
  const probe = document.createElement('canvas')
  probe.width = width
  probe.height = height
  const pctx = probe.getContext('2d', { willReadFrequently: true })
  if (!pctx) return whole
  pctx.drawImage(bitmap, 0, 0)
  const { data } = pctx.getImageData(0, 0, width, height)

  // A pixel is "margin" when it is nearly transparent or nearly white.
  const isMargin = (x: number, y: number) => {
    const i = (y * width + x) * 4
    if (data[i + 3] < 16) return true
    return data[i] > 242 && data[i + 1] > 242 && data[i + 2] > 242
  }
  const rowHasContent = (y: number) => {
    for (let x = 0; x < width; x += 2) if (!isMargin(x, y)) return true
    return false
  }
  const colHasContent = (x: number) => {
    for (let y = 0; y < height; y += 2) if (!isMargin(x, y)) return true
    return false
  }
  let top = 0
  while (top < height - 1 && !rowHasContent(top)) top++
  let bottom = height - 1
  while (bottom > top && !rowHasContent(bottom)) bottom--
  let left = 0
  while (left < width - 1 && !colHasContent(left)) left++
  let right = width - 1
  while (right > left && !colHasContent(right)) right--

  const boxW = right - left + 1
  const boxH = bottom - top + 1
  if (boxW < 8 || boxH < 8) return whole
  const side = Math.min(boxW, boxH)
  return { x: left + (boxW - side) / 2, y: top + (boxH - side) / 2, side }
}

/**
 * Draws the image as it appears in a square viewport of `viewport` px
 * (image top-left at `offsetX`,`offsetY`, drawn `scale` px per image px)
 * onto a white `size`×`size` JPEG.
 */
export async function renderFrame(
  bitmap: ImageBitmap,
  frame: { viewport: number; offsetX: number; offsetY: number; scale: number },
  name: string,
  size = 512,
): Promise<File> {
  const k = size / frame.viewport
  const out = document.createElement('canvas')
  out.width = size
  out.height = size
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('No canvas')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, frame.offsetX * k, frame.offsetY * k, bitmap.width * frame.scale * k, bitmap.height * frame.scale * k)
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) throw new Error('Could not encode the photo')
  return new File([blob], name.replace(/\.[^.]+$/, '') + '-circle.jpg', { type: 'image/jpeg' })
}
