import type { ROI } from '../tracking/types'

export interface EffectSettings {
  colour: string
  opacity: number
}

/** Source pixels are read-only and valid until the next frame.
 * The destination uses unmirrored source-pixel units and is clipped to the ROI.
 */
export interface EffectProcessor {
  apply(original: HTMLCanvasElement, roi: Readonly<ROI>, destination: CanvasRenderingContext2D, settings: Readonly<EffectSettings>): void
}
