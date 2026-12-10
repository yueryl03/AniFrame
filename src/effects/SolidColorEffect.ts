import type { ROI } from '../tracking/types'
import type { EffectProcessor, EffectSettings } from './EffectProcessor'

export class SolidColorEffect implements EffectProcessor {
  apply(original: HTMLCanvasElement, roi: Readonly<ROI>, ctx: CanvasRenderingContext2D, settings: Readonly<EffectSettings>) {
    ctx.fillStyle = settings.colour
    ctx.globalAlpha = Math.max(0, Math.min(1, settings.opacity))
    ctx.fillRect(roi.x * original.width, roi.y * original.height, roi.width * original.width, roi.height * original.height)
  }
}
