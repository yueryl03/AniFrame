export type Facing = 'user' | 'environment'

export interface CameraChoice {
  facing: Facing
  deviceId?: string
}

export function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return 'Camera access is blocked. Allow camera access in your browser settings and try again.'
      case 'OverconstrainedError':
      case 'NotFoundError':
        return 'No camera found. Connect a camera or choose another camera and try again.'
      case 'NotReadableError':
      case 'AbortError':
        return 'The camera is unavailable. Close other apps using it and try again.'
    }
  }
  return error instanceof Error ? error.message : 'The camera could not start. Please try again.'
}

export class CameraService {
  readonly video = document.createElement('video')
  devices: MediaDeviceInfo[] = []
  deviceId = ''
  facing: Facing = 'user'
  private stream: MediaStream | null = null
  private stopped = false

  constructor() {
    this.video.muted = true
    this.video.playsInline = true
  }

  async start(choice: CameraChoice, onDisconnect: () => void) {
    if (!window.isSecureContext) throw new Error('Open AniFrame on HTTPS or localhost to use the camera.')
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable in this browser.')
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        ...(choice.deviceId ? { deviceId: { exact: choice.deviceId } } : { facingMode: { ideal: choice.facing } }),
        width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
      },
      audio: false,
    })
    if (this.stopped) {
      stream.getTracks().forEach(track => track.stop())
      return
    }
    this.stream = stream
    const track = stream.getVideoTracks()[0]
    if (!track) throw new Error('The selected device has no video track.')
    track.onended = onDisconnect
    const settings = track.getSettings()
    this.deviceId = settings.deviceId ?? ''
    this.facing = settings.facingMode === 'environment' || /rear|back|environment/i.test(track.label) ? 'environment'
      : settings.facingMode === 'user' || /front|facetime/i.test(track.label) ? 'user' : choice.facing
    this.video.srcObject = stream
    await this.video.play()
    this.devices = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput')
  }

  stop() {
    this.stopped = true
    this.stream?.getTracks().forEach(track => {
      track.onended = null
      track.stop()
    })
    this.stream = null
    this.video.pause()
    this.video.srcObject = null
  }
}
