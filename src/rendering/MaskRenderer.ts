import type { EffectProcessor, EffectSettings } from '../effects/EffectProcessor'
import type { Hand, ROI } from '../tracking/types'
import { drawHandLandmarks } from './HandLandmarks'

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas rendering is unavailable in this browser.')
  return ctx
}

export class MaskRenderer {
  readonly original = document.createElement('canvas')
  private readonly source = context(this.original)
  private readonly output: CanvasRenderingContext2D

  constructor(private canvas: HTMLCanvasElement, public effect: EffectProcessor) {
    this.output = context(canvas)
  }

  capture(video: HTMLVideoElement) {
    if (this.original.width !== video.videoWidth || this.original.height !== video.videoHeight) {
      this.original.width = this.canvas.width = video.videoWidth
      this.original.height = this.canvas.height = video.videoHeight
    }
    this.source.drawImage(video, 0, 0)
  }

  render(roi: ROI | null, hands: readonly Hand[], mirrored: boolean, debug: boolean, settings: EffectSettings, timestamp = performance.now()) {
    const ctx = this.output
    const { width, height } = this.original
    ctx.save()
    if (mirrored) {
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(this.original, 0, 0)
    if (roi) {
      ctx.save()
      const outline = new Path2D()
      const [first, ...rest] = roi.vertices
      outline.moveTo(first.x * width, first.y * height)
      for (const p of rest) outline.lineTo(p.x * width, p.y * height)
      outline.closePath()
      ctx.clip(outline, 'evenodd')
      ctx.save()
      this.effect.apply(this.original, roi, ctx, settings, timestamp)
      ctx.restore()
      // Show the selection even while a neural effect is preparing its first result.
      ctx.strokeStyle = '#dfc4ff'
      ctx.globalAlpha = settings.opacity
      ctx.lineWidth = Math.max(2, Math.min(width, height) / 180)
      ctx.lineJoin = 'round'
      ctx.stroke(outline)
      ctx.restore()
    } else this.effect.reset?.()
    ctx.restore()
    if (debug) drawHandLandmarks(ctx, hands, mirrored)
  }

  clear() {
    this.effect.dispose?.()
    this.original.width = this.canvas.width = 1
    this.original.height = this.canvas.height = 1
  }
}
