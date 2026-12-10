import type { ROI } from '../tracking/types'
import type { EffectProcessor, EffectSettings, FilterMode } from './EffectProcessor'
import { cyberpunk, pixelArt } from './filterPixels'

export class CameraFilter implements EffectProcessor {
  private readonly surface = document.createElement('canvas')
  private readonly read = this.surface.getContext('2d', { willReadFrequently: true })!
  private luminance = new Uint8Array(0)

  constructor(private mode: FilterMode) {}

  apply(original: HTMLCanvasElement, roi: ROI, ctx: CanvasRenderingContext2D, settings: Readonly<EffectSettings>) {
    if (!settings.opacity) return
    const { width, height } = original
    const pixelated = this.mode === 'pixel'
    const step = pixelated ? Math.max(2, Math.round(Math.min(width, height) / 90))
      : Math.max(1, Math.ceil(Math.max(width, height) / 720))
    const cols = Math.ceil(width / step), rows = Math.ceil(height / step)
    // Anchor cells to the source image. A one-cell margin supplies neighbouring
    // samples for edge lighting and interpolation at the polygon boundary.
    const left = Math.max(0, Math.floor(roi.x * cols) - 1)
    const top = Math.max(0, Math.floor(roi.y * rows) - 1)
    const w = Math.min(cols, Math.ceil((roi.x + roi.width) * cols) + 1) - left
    const h = Math.min(rows, Math.ceil((roi.y + roi.height) * rows) + 1) - top
    if (w <= 0 || h <= 0) return
    if (this.surface.width !== w) this.surface.width = w
    if (this.surface.height !== h) this.surface.height = h
    const cellW = width / cols, cellH = height / rows
    const x = left * cellW, y = top * cellH
    this.read.drawImage(original, x, y, w * cellW, h * cellH, 0, 0, w, h)
    const image = this.read.getImageData(0, 0, w, h)
    if (pixelated) {
      pixelArt(image.data, w, left, top)
    } else {
      if (this.luminance.length < w * h) this.luminance = new Uint8Array(w * h)
      cyberpunk(image.data, w, this.luminance)
    }
    this.read.putImageData(image, 0, 0)
    ctx.globalAlpha = settings.opacity
    ctx.imageSmoothingEnabled = !pixelated
    ctx.drawImage(this.surface, x, y, w * cellW, h * cellH)
  }

  dispose() {
    this.surface.width = this.surface.height = 1
    this.luminance = new Uint8Array(0)
  }
}
