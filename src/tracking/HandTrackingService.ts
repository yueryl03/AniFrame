import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { HandSearch } from './HandSearch'

export class HandTrackingService {
  private readonly search = new HandSearch()
  private constructor(private readonly model: HandLandmarker) {}
  private infer = (frame: HTMLCanvasElement, timestamp: number) => this.model.detectForVideo(frame, timestamp)

  static async create() {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const base = import.meta.env.BASE_URL
    const vision = await FilesetResolver.forVisionTasks(base + 'vision/wasm')
    const create = (delegate: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(vision, {
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.45,
      minHandPresenceConfidence: 0.45,
      minTrackingConfidence: 0.5,
      baseOptions: { delegate, modelAssetPath: base + 'models/hand_landmarker.task' },
    })
    const model = await create('GPU').catch(() => create('CPU'))
    return new HandTrackingService(model)
  }

  detect(original: HTMLCanvasElement, timestamp: number) {
    return this.detectFrame(original, timestamp).landmarks
  }

  detectFrame(original: HTMLCanvasElement, timestamp: number) {
    return this.search.detect(original, timestamp, this.infer)
  }

  close() {
    this.search.close()
    this.model.close()
  }
}
