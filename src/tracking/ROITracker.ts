import type { Point, ROI } from './types'
import { calculateHourglass, calculateROI } from './polygon'

// Hulls have consistent winding, but their first vertex can change when the
// hands rotate. Match cyclic shifts before interpolating corresponding corners.
function matchCorners(previous: readonly Point[], candidate: ROI, aspect: number) {
  const next = candidate.vertices
  // For a crossed outline, keep the anatomical diagonal pairs intact when
  // MediaPipe changes the order of the hands.
  const arrangements = candidate.shape === 'hourglass'
    ? [next, [next[1], next[0], next[3], next[2]]]
    : next.map((_, shift) => next.map((_, i) => next[(i + shift) % next.length]))
  let best = next, bestCost = Infinity
  for (const corners of arrangements) {
    const cost = previous.reduce((sum, p, i) => {
      const q = corners[i]
      return sum + ((p.x - q.x) * aspect) ** 2 + (p.y - q.y) ** 2
    }, 0)
    if (cost < bestCost) { bestCost = cost; best = corners }
  }
  return best
}

export class ROITracker {
  private firstSeen = 0
  private previousTime: number | null = null
  private samples = 0
  private region: ROI | null = null
  private interrupted = false

  update(candidate: ROI | null, now: number, aspect = 1, missingHand = false): ROI | null {
    if (!candidate) {
      const last = this.previousTime
      this.interrupted = missingHand && last !== null && now >= last && now - last <= 150 &&
        this.samples >= 3 && last - this.firstSeen >= 110
      if (!this.interrupted) this.reset()
      return null
    }
    if (this.interrupted && this.region && this.previousTime !== null) {
      const old = this.region
      const overlaps = Math.min(old.x + old.width, candidate.x + candidate.width) - Math.max(old.x, candidate.x) > 0.5 * old.width &&
        Math.min(old.y + old.height, candidate.y + candidate.height) - Math.max(old.y, candidate.y) > 0.5 * old.height
      if (now - this.previousTime > 150 || old.shape !== candidate.shape || !overlaps) this.reset()
      this.interrupted = false
    }
    if (this.previousTime === null || now - this.previousTime > 450 || now <= this.previousTime) {
      this.reset()
      this.firstSeen = now
    }
    const elapsed = now - (this.previousTime ?? now)
    this.previousTime = now
    this.samples++
    if (this.region && this.region.shape === candidate.shape) {
      const weight = 1 - Math.exp(-elapsed / 65)
      const matched = matchCorners(this.region.vertices, candidate, aspect)
      const smoothed = this.region.vertices.map((p, i) => ({
        x: p.x + (matched[i].x - p.x) * weight,
        y: p.y + (matched[i].y - p.y) * weight,
      }))
      const rebuild = candidate.shape === 'hourglass' ? calculateHourglass : calculateROI
      this.region = rebuild(smoothed) ?? candidate
    } else {
      this.region = candidate
    }
    return this.samples >= 3 && now - this.firstSeen >= 110 ? this.region : null
  }

  reset() {
    this.interrupted = false
    this.previousTime = null
    this.samples = 0
    this.region = null
  }
}
