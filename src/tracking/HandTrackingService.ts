import type { HandLandmarker } from '@mediapipe/tasks-vision'

export class HandTrackingService {
  private constructor(private readonly model: HandLandmarker) {}

  static async create() {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const base = import.meta.env.BASE_URL
    const vision = await FilesetResolver.forVisionTasks(base + 'vision/wasm')
    const create = (delegate: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(vision, {
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
      baseOptions: { delegate, modelAssetPath: base + 'models/hand_landmarker.task' },
    })
    const model = await create('GPU').catch(() => create('CPU'))
    return new HandTrackingService(model)
  }

  detect(original: HTMLCanvasElement, timestamp: number) {
    return this.model.detectForVideo(original, timestamp).landmarks
  }

  close() {
    this.model.close()
  }
}
