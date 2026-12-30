/**
 * Prepares a photo for a round Home circle, whatever its size or shape:
 * trims plain white or see-through margins around the subject, crops the
 * rest to a centred square and scales it to 512×512. That way the food
 * fills the circle instead of floating small in the middle or overflowing.
 */
export async function toSquareCirclePhoto(file: File, size = 512): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const probe = document.createElement('canvas')
  probe.width = bitmap.width
  probe.height = bitmap.height
  const pctx = probe.getContext('2d', { willReadFrequently: true })
  if (!pctx) return file
  pctx.drawImage(bitmap, 0, 0)
  const { data, width, height } = pctx.getImageData(0, 0, bitmap.width, bitmap.height)

  // A pixel is "margin" when it is nearly transparent or nearly white.
  const isMargin = (x: number, y: number) => {
    const i = (y * width + x) * 4
    const a = data[i + 3]
    if (a < 16) return true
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

  // Nothing found (an all-white picture): keep the whole image.
  if (right - left < 8 || bottom - top < 8) {
    top = 0
    left = 0
    right = width - 1
    bottom = height - 1
  }

  const boxW = right - left + 1
  const boxH = bottom - top + 1
  const side = Math.min(boxW, boxH)
  const sx = left + Math.floor((boxW - side) / 2)
  const sy = top + Math.floor((boxH - side) / 2)

  const out = document.createElement('canvas')
  out.width = size
  out.height = size
  const ctx = out.getContext('2d')
  if (!ctx) return file
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) return file
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '-circle.jpg', { type: 'image/jpeg' })
}
