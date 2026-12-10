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
  private previousTime: number | null = null
  private lastAspect = 1
  private region: ROI | null = null

  update(candidate: ROI | null, now: number, aspect = 1): ROI | null {
    if (!candidate) {
      this.reset()
      return null
    }
    const elapsed = this.previousTime === null ? 0 : now - this.previousTime
    if (this.region?.shape === candidate.shape && aspect === this.lastAspect && elapsed > 0 && elapsed <= 450) {
      const weight = 1 - Math.exp(-elapsed / 65)
      const matched = matchCorners(this.region.vertices, candidate, aspect)
      const smoothed = this.region.vertices.map((p, i) => ({
        x: p.x + (matched[i].x - p.x) * weight,
        y: p.y + (matched[i].y - p.y) * weight,
      }))
      const rebuild = candidate.shape === 'hourglass' ? calculateHourglass : calculateROI
      const region = rebuild(smoothed)
      this.region = region?.shape === candidate.shape ? region : candidate
    } else {
      this.region = candidate
    }
    this.lastAspect = aspect
    this.previousTime = now
    return this.region
  }

  reset() {
    this.previousTime = null
    this.region = null
  }
}
