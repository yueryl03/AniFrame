import { CameraService, cameraError, type CameraChoice } from './CameraService'
import { HandTrackingService } from '../tracking/HandTrackingService'
import { GestureRecognizer } from '../tracking/GestureRecognizer'
import { ROITracker } from '../tracking/ROITracker'
import { MaskRenderer } from '../rendering/MaskRenderer'
import type { EffectProcessor, EffectSettings } from '../effects/EffectProcessor'

export interface DisplaySettings extends EffectSettings {
  debug: boolean
  mirrored: boolean
}

export type Tracking = 'idle' | 'loading' | 'searching' | 'holding' | 'framed' | 'unavailable'

export interface Telemetry {
  fps: number
  hands: number
  tracking: Tracking
  region: string
  styleStatus?: string
}

export const idleTelemetry: Telemetry = { fps: 0, hands: 0, tracking: 'idle', region: '—' }
const regionNames = { triangle: 'Triangle', quad: 'Quad', hourglass: 'Hourglass' } as const

interface SessionEvents {
  openingCamera(): void
  started(camera: CameraService, styleStatus?: string): void
  report(data: Telemetry): void
  trackingError(): void
  failed(message: string): void
}

export class CameraSession {
  readonly camera = new CameraService()
  private tracking: HandTrackingService | null = null
  private trackingFailed = false
  private recognizer = new GestureRecognizer()
  private tracker = new ROITracker()
  private renderer: MaskRenderer
  private disposed = false
  private raf = 0
  private videoCallback: number | null = null
  private frameNumber = 0
  private processedFrame = -1
  private fpsSince = 0
  private frameCount = 0
  private fps = 0
  private lastReport = 0
  private lastTelemetry: Telemetry = idleTelemetry

  constructor(canvas: HTMLCanvasElement, processor: EffectProcessor, private options: () => DisplaySettings, private events: SessionEvents) {
    this.renderer = new MaskRenderer(canvas, processor)
  }

  setEffect(processor: EffectProcessor) {
    this.renderer.effect.dispose?.()
    this.renderer.effect = processor
  }

  async start(choice: CameraChoice) {
    if (this.disposed) return
    let model: HandTrackingService
    try { model = await HandTrackingService.create() }
    catch { throw new Error('Could not load the hand tracker. Check your connection and try again.') }
    if (this.disposed) {
      model.close()
      return
    }
    this.tracking = model
    // A different effect can be selected while its worker is loading.
    while (!this.disposed) {
      const effect = this.renderer.effect
      if (!effect.prepare) break
      try { await effect.prepare() }
      catch (error) {
        if (!this.disposed && this.renderer.effect === effect) throw error
      }
      if (this.renderer.effect === effect) break
    }
    if (this.disposed) return
    this.events.openingCamera()
    await this.camera.start(choice, () => this.events.failed('Camera disconnected. Reconnect it and start again.'))
    if (this.disposed) return
    this.events.started(this.camera, this.renderer.effect.status)
    this.fpsSince = performance.now()
    const video = this.camera.video
    if (typeof video.requestVideoFrameCallback === 'function') {
      const onVideoFrame: VideoFrameRequestCallback = (_now, frame) => {
        if (this.disposed) return
        this.frameNumber = frame.presentedFrames
        this.videoCallback = video.requestVideoFrameCallback(onVideoFrame)
      }
      this.videoCallback = video.requestVideoFrameCallback(onVideoFrame)
    }
    this.raf = requestAnimationFrame(this.tick)
  }

  private disableTracking() {
    this.tracking?.close()
    this.tracking = null
    this.tracker.reset()
    this.trackingFailed = true
    this.events.trackingError()
  }

  private tick = (now: number) => {
    if (this.disposed) return
    try {
      const video = this.camera.video
      const id = this.videoCallback !== null ? this.frameNumber : (video.getVideoPlaybackQuality?.().totalVideoFrames || video.currentTime)
      if (video.readyState >= 2 && video.videoWidth && id !== this.processedFrame && (this.videoCallback === null || id > 0)) {
        this.processedFrame = id
        this.renderer.capture(video)
        const settings = this.options()
        let detection: ReturnType<HandTrackingService['detectFrame']> | undefined
        if (this.tracking) {
          try { detection = this.tracking.detectFrame(this.renderer.original, now) }
          catch { this.disableTracking() }
        }
        const hands = detection?.landmarks ?? []
        const aspect = video.videoWidth / video.videoHeight
        const candidate = this.recognizer.recognize(hands, aspect, detection?.worldLandmarks, detection?.handedness)
        const roi = this.tracker.update(candidate, now, aspect, detection)
        this.renderer.render(roi, hands, settings.mirrored, settings.debug, settings, now)
        this.frameCount++
        if (now - this.fpsSince >= 1000) {
          this.fps = Math.round(this.frameCount * 1000 / (now - this.fpsSince))
          this.fpsSince = now
          this.frameCount = 0
        }
        // React gets changed telemetry at up to 8 Hz. Pixels always render at frame rate.
        if (now - this.lastReport >= 125) {
          this.lastReport = now
          const tracking: Tracking = this.trackingFailed ? 'unavailable' : roi ? 'framed' : this.tracker.holding ? 'holding' : 'searching'
          const info = { tracking, hands: hands.length, fps: this.fps, styleStatus: this.renderer.effect.status,
            region: roi ? regionNames[roi.shape] + ' · ' + Math.round(roi.width * video.videoWidth) + ' × ' + Math.round(roi.height * video.videoHeight) : '—' }
          const old = this.lastTelemetry
          if (info.tracking !== old.tracking || info.hands !== old.hands || info.fps !== old.fps || info.region !== old.region || info.styleStatus !== old.styleStatus) {
            this.lastTelemetry = info
            this.events.report(info)
          }
        }
      }
      this.raf = requestAnimationFrame(this.tick)
    } catch (error) {
      this.events.failed(cameraError(error))
    }
  }

  close() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    if (this.videoCallback !== null) this.camera.video.cancelVideoFrameCallback(this.videoCallback)
    this.camera.stop()
    this.tracking?.close()
    this.tracking = null
    this.renderer.clear()
  }
}
