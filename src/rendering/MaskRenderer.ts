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
      ctx.beginPath()
      const [first, ...rest] = roi.vertices
      ctx.moveTo(first.x * width, first.y * height)
      for (const p of rest) ctx.lineTo(p.x * width, p.y * height)
      ctx.closePath()
      ctx.clip('evenodd')
      this.effect.apply(this.original, roi, ctx, settings, timestamp)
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
