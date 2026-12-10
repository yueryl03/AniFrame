import type { EffectProcessor, EffectSettings } from '../effects/EffectProcessor'
import type { Hand, ROI } from '../tracking/types'

const connections = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]]

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas rendering is unavailable in this browser.')
  return ctx
}

export class MaskRenderer {
  readonly original = document.createElement('canvas')
  private readonly source = context(this.original)
  private readonly output: CanvasRenderingContext2D

  constructor(private canvas: HTMLCanvasElement, private effect: EffectProcessor) {
    this.output = context(canvas)
  }

  capture(video: HTMLVideoElement) {
    if (this.original.width !== video.videoWidth || this.original.height !== video.videoHeight) {
      this.original.width = this.canvas.width = video.videoWidth
      this.original.height = this.canvas.height = video.videoHeight
    }
    this.source.drawImage(video, 0, 0)
  }

  render(roi: ROI | null, hands: readonly Hand[], mirrored: boolean, debug: boolean, settings: EffectSettings) {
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
      ctx.rect(roi.x * width, roi.y * height, roi.width * width, roi.height * height)
      ctx.clip()
      this.effect.apply(this.original, roi, ctx, settings)
      ctx.restore()
    }
    if (debug) {
      const unit = Math.max(1, width / 640)
      ctx.lineWidth = 1.25 * unit
      for (const hand of hands) {
        ctx.strokeStyle = '#d9c1fc'
        ctx.beginPath()
        for (const [a, b] of connections) {
          ctx.moveTo(hand[a].x * width, hand[a].y * height)
          ctx.lineTo(hand[b].x * width, hand[b].y * height)
        }
        ctx.stroke()
        hand.forEach((p, i) => {
          const tip = i === 4 || i === 8
          ctx.fillStyle = tip ? '#70e8b3' : '#fff'
          ctx.beginPath()
          ctx.arc(p.x * width, p.y * height, (tip ? 3.7 : 2) * unit, 0, Math.PI * 2)
          ctx.fill()
        })
      }
    }
    ctx.restore()
  }

  clear() {
    this.original.width = this.canvas.width = 1
    this.original.height = this.canvas.height = 1
  }
}
