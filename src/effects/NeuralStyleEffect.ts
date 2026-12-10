import type { ROI } from '../tracking/types'
import type { EffectProcessor, EffectSettings, StyleMode } from './EffectProcessor'
import { cropForStyle, inferenceSize, type StyleBackend, type StyleReply, type StyleRequest } from './styleFrames'

interface Snapshot {
  crop: ReturnType<typeof cropForStyle>
  shape: ROI['shape']
  timestamp: number
}

export class NeuralStyleEffect implements EffectProcessor {
  status = 'Frame a region to load the model'
  private worker?: Worker
  private loading?: Promise<void>
  private rejectLoad?: (reason: Error) => void
  private backend?: StyleBackend
  private failed = false
  private busy = false
  private pending?: Snapshot
  private latest?: Snapshot
  private readonly input = document.createElement('canvas')
  private readonly read = this.input.getContext('2d', { willReadFrequently: true })!
  private readonly result = document.createElement('canvas')
  private readonly paint = this.result.getContext('2d')!
  private longEdge = 128
  private sentAt = 0
  private slowFrames = 0
  private intervalStart = 0
  private lastDisplay = 0
  private rate = 0
  private displayed = 0
  private fresh = false

  constructor(private mode: StyleMode) {}

  prepare(): Promise<void> {
    if (this.loading) return this.loading
    this.status = 'Loading model…'
    this.loading = new Promise<void>((resolve, reject) => {
      this.rejectLoad = reject
      try {
        this.worker = new Worker(new URL('./style.worker.ts', import.meta.url), { type: 'module' })
        this.worker.onerror = this.worker.onmessageerror = () => this.fail()
        this.worker.onmessage = (event: MessageEvent<StyleReply>) => {
          this.receive(event.data)
          if (event.data.type === 'ready' && this.rejectLoad) {
            this.rejectLoad = undefined
            resolve()
          }
        }
        const base = new URL(import.meta.env.BASE_URL, document.baseURI).href
        this.worker.postMessage({ type: 'load', mode: this.mode, base } satisfies StyleRequest)
      } catch { this.fail() }
    })
    return this.loading
  }

  private receive(reply: StyleReply) {
    this.busy = false
    if (reply.type === 'error') {
      console.warn('AniFrame style inference failed', reply.message)
      this.fail(reply.download ? 'Anime download failed. Connect and reselect Anime to retry.' : undefined)
      return
    }
    if (reply.type === 'ready') {
      this.backend = reply.backend
      this.longEdge = reply.backend === 'WebGPU' ? 224 : 128
      this.status = 'Model ready · ' + this.backend
      this.pending = undefined
      return
    }
    const gpu = this.backend === 'WebGPU'
    const latency = Math.max(reply.duration, performance.now() - this.sentAt)
    const minEdge = gpu ? 128 : 80
    this.slowFrames = latency > (gpu ? 36 : 65) ? this.slowFrames + 1 : 0
    if (this.slowFrames >= 3 && this.longEdge > minEdge) {
      this.longEdge = Math.max(minEdge, this.longEdge - 32)
      this.slowFrames = 0
    }
    if (!this.pending) return
    if (this.result.width !== reply.width) this.result.width = reply.width
    if (this.result.height !== reply.height) this.result.height = reply.height
    this.paint.putImageData(new ImageData(new Uint8ClampedArray(reply.pixels), reply.width, reply.height), 0, 0)
    this.latest = this.pending
    this.pending = undefined
    this.fresh = true
  }

  apply(original: HTMLCanvasElement, roi: ROI, ctx: CanvasRenderingContext2D, settings: Readonly<EffectSettings>, now = performance.now()) {
    if (this.failed) return
    if (!settings.opacity) { this.reset(); return }
    try {
      if (!this.worker) void this.prepare().catch(() => { /* fail() sets the visible status */ })
      if (!this.backend) return
      const box = cropForStyle(roi, original.width, original.height)
      const last = this.latest
      if (last && now - last.timestamp < 450 && last.shape === roi.shape) {
        const { x, y, width, height } = last.crop
        const overlap = Math.max(0, Math.min(x + width, box.x + box.width) - Math.max(x, box.x))
          * Math.max(0, Math.min(y + height, box.y + box.height) - Math.max(y, box.y))
        if (overlap >= .65 * Math.max(width * height, box.width * box.height)) {
          ctx.globalAlpha = settings.opacity
          ctx.drawImage(this.result, x, y, width, height)
          if (this.fresh) {
            this.fresh = false
            this.recordDisplay(now)
          }
        }
      }
      if (this.busy) return
      const size = inferenceSize(box.width, box.height, this.longEdge)
      if (this.input.width !== size.width) this.input.width = size.width
      if (this.input.height !== size.height) this.input.height = size.height
      this.read.drawImage(original, box.x, box.y, box.width, box.height, 0, 0, size.width, size.height)
      const pixels = this.read.getImageData(0, 0, size.width, size.height).data.buffer as ArrayBuffer
      this.pending = { crop: box, shape: roi.shape, timestamp: now }
      this.busy = true
      this.sentAt = performance.now()
      this.worker!.postMessage({ type: 'frame', ...size, pixels } satisfies StyleRequest, [pixels])
    } catch { this.fail() }
  }

  private recordDisplay(now: number) {
    if (!this.intervalStart || now - this.lastDisplay > 1000) {
      this.intervalStart = now
      this.displayed = this.rate = 0
    } else {
      this.displayed++
    }
    if (now - this.intervalStart >= 1000) {
      this.rate = Math.round(this.displayed * 1000 / (now - this.intervalStart))
      this.intervalStart = now
      this.displayed = 0
    }
    this.lastDisplay = now
    this.status = (this.rate ? this.rate + ' style FPS' : 'Styling') + ' · ' + this.backend
  }

  reset() {
    this.latest = this.pending = undefined
    this.fresh = false
    if (this.backend && !this.failed) this.status = 'Model ready · ' + this.backend
  }

  private fail(message = 'Model unavailable. Switch effects to retry.') {
    this.rejectLoad?.(new Error(message))
    this.rejectLoad = undefined
    this.dispose()
    this.failed = true
    this.status = message
  }

  dispose() {
    this.rejectLoad?.(new DOMException('Style loading was cancelled.', 'AbortError'))
    this.rejectLoad = undefined
    this.loading = undefined
    if (this.worker) {
      this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null
      this.worker.terminate()
      this.worker = undefined
    }
    this.backend = undefined
    this.reset()
    this.input.width = this.result.width = 1
    this.input.height = this.result.height = 1
  }
}
