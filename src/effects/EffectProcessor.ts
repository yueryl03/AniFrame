import type { ROI } from '../tracking/types'

export type StyleMode = 'mosaic' | 'candy' | 'anime'
export type FilterMode = 'cyberpunk' | 'pixel'
export type FillMode = 'solid' | 'rainbow' | FilterMode | StyleMode

export interface EffectSettings {
  colour: string
  opacity: number
}

/** Source pixels are read-only and valid until the next frame.
 * The destination uses unmirrored source-pixel units and is clipped to the
 * polygon in roi.vertices. The visible bounding box is available for sampling.
 */
export interface EffectProcessor {
  readonly status?: string
  reset?(): void
  dispose?(): void
  apply(original: HTMLCanvasElement, roi: Readonly<ROI>, destination: CanvasRenderingContext2D, settings: Readonly<EffectSettings>, timestamp?: number): void
}
