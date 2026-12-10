import type { ROI } from '../tracking/types'
import type { EffectProcessor, EffectSettings } from './EffectProcessor'

export class RainbowEffect implements EffectProcessor {
  apply(original: HTMLCanvasElement, roi: Readonly<ROI>, ctx: CanvasRenderingContext2D, settings: Readonly<EffectSettings>, timestamp = performance.now()) {
    const x = roi.x * original.width, y = roi.y * original.height
    const width = roi.width * original.width, height = roi.height * original.height
    const gradient = ctx.createLinearGradient(x, y + height, x + width, y)
    const phase = 280 - (timestamp % 6000) * 360 / 6000
    for (let stop = 0; stop <= 8; stop++) {
      gradient.addColorStop(stop / 8, `hsl(${phase + stop * 45} 88% 67%)`)
    }
    ctx.fillStyle = gradient
    ctx.globalAlpha = Math.max(0, Math.min(1, settings.opacity))
    ctx.fillRect(x, y, width, height)
  }
}
