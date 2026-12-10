import type { HandLandmarkerResult, NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { ROI } from './types'

type Detection = Pick<HandLandmarkerResult, 'landmarks' | 'worldLandmarks' | 'handedness'>
type Window = Pick<ROI, 'x' | 'y' | 'width' | 'height'>
type Infer = (input: HTMLCanvasElement, timestamp: number) => Detection

function searchWindow(width: number, height: number, second: boolean): Window {
  const horizontal = width >= height
  const long = Math.max(width, height), short = Math.min(width, height)
  const span = Math.round(Math.min(long * .7, Math.max(short, long * .55)))
  const offset = second ? long - span : 0
  return horizontal ? { x: offset, y: 0, width: span, height } : { x: 0, y: offset, width, height: span }
}

function samePalm(a: NormalizedLandmark[], b: NormalizedLandmark[], aspect: number) {
  const dist = (p: NormalizedLandmark, q: NormalizedLandmark) => Math.hypot((p.x - q.x) * aspect, p.y - q.y)
  const size = Math.max(dist(a[0], a[9]), dist(a[5], a[17]), dist(b[0], b[9]), dist(b[5], b[17]))
  const meanDistance = [0, 5, 9, 13, 17].reduce((sum, i) => sum + dist(a[i], b[i]), 0) / 5
  return meanDistance < 0.7 * size
}

/** One inference per new frame. Search overlapping windows only when full-frame
 * tracking misses a hand. Map every crop observation back into source space.
 */
export class HandSearch {
  private crop = document.createElement('canvas')
  private context = this.crop.getContext('2d', { alpha: false })
  private scanning = false
  private second = false
  private nextScan = 0
  private lastPair = 0
  private width = 0
  private height = 0
  private previous: { result: Detection; time: number } | null = null

  detect(frame: HTMLCanvasElement, now: number, infer: Infer): Detection {
    const { width, height } = frame
    if (width !== this.width || height !== this.height) {
      this.width = width
      this.height = height
      this.scanning = false
      this.nextScan = now + 300
      this.previous = null
    }
    if (!this.scanning || !this.context) {
      const result = infer(frame, now)
      if (result.landmarks.length === 2) this.nextScan = now + 300
      else if (now >= this.nextScan) {
        this.scanning = true
        // Re-observe the known hand first so entering local search does not
        // flash an empty overlay when only one hand is in view.
        const known = result.landmarks[0]
        const axis = width >= height ? 'x' : 'y'
        this.second = !!known && (known[0][axis] + known[9][axis]) / 2 > .5
        this.lastPair = now
        this.previous = null
      }
      return result
    }

    const win = searchWindow(width, height, this.second)
    this.second = !this.second
    if (this.crop.width !== win.width) this.crop.width = win.width
    if (this.crop.height !== win.height) this.crop.height = win.height
    this.context.drawImage(frame, win.x, win.y, win.width, win.height, 0, 0, win.width, win.height)
    const observed = infer(this.crop, now)
    const latest: Detection = {
      landmarks: observed.landmarks.map(hand => hand.map(p => ({
        ...p, x: (win.x + p.x * win.width) / width, y: (win.y + p.y * win.height) / height,
        z: p.z * win.width / width,
      }))),
      worldLandmarks: observed.worldLandmarks,
      handedness: observed.handedness,
    }
    const pair = { landmarks: [...latest.landmarks], worldLandmarks: [...latest.worldLandmarks], handedness: [...latest.handedness] }
    // Use only the immediately preceding complementary window. Never feed
    // a merged pair back into the cache or keep hands from before a pause.
    if (this.previous && now > this.previous.time && now - this.previous.time <= 150) {
      const other = this.previous.result
      for (let i = 0; i < other.landmarks.length && pair.landmarks.length < 2; i++) {
        const hand = other.landmarks[i]
        if (pair.landmarks.some(h => samePalm(h, hand, width / height))) continue
        pair.landmarks.push(hand)
        pair.worldLandmarks.push(other.worldLandmarks[i] ?? [])
        pair.handedness.push(other.handedness[i] ?? [])
      }
    }
    this.previous = { result: latest, time: now }
    if (pair.landmarks.length === 2) this.lastPair = now
    else if (now - this.lastPair > 500) {
      this.scanning = false
      this.previous = null
      this.nextScan = now + 650
    }
    return pair
  }

  close() {
    this.previous = null
    this.crop.width = this.crop.height = 1
  }
}
