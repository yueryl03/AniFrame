import type { Hand, Landmark, Point, ROI } from './types'
import { calculateHourglass, calculateROI } from './polygon'

interface ObservedHands {
  landmarks: readonly Hand[]
  worldLandmarks?: readonly Hand[]
}

const maxUncertainMs = 100
const maxMissingMs = 150

function jointsStayClose(before: Hand, after: Hand, aspect: number) {
  if (before.length !== 21 || after.length !== 21) return false
  const distance = (a: Landmark, b: Landmark) =>
    Math.hypot((a.x - b.x) * aspect, a.y - b.y, ((a.z ?? 0) - (b.z ?? 0)) * aspect)
  const palmSize = (distance(before[0], before[9]) + distance(before[5], before[17])) / 2
  return palmSize > 0 && before.every((p, i) => distance(p, after[i]) <= 0.20 * palmSize)
}

function samePose(before: ObservedHands, after: ObservedHands, aspect: number) {
  if (before.landmarks.length !== 2 || after.landmarks.length !== 2) return false
  const matches = (i: number, j: number) => {
    if (!jointsStayClose(before.landmarks[i], after.landmarks[j], aspect)) return false
    const a = before.worldLandmarks?.[i], b = after.worldLandmarks?.[j]
    if (!a?.length && !b?.length) return true
    return !!a && !!b && jointsStayClose(a, b, 1)
  }
  return (matches(0, 0) && matches(1, 1)) || (matches(0, 1) && matches(1, 0))
}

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
  private interruption: 'uncertain' | 'missing' | null = null
  private lastObserved?: ObservedHands
  private lastAspect = 1
  get holding() { return this.samples > 0 && this.interruption !== 'missing' }
  private get confirmed() {
    return this.samples >= 3 && this.previousTime !== null && this.previousTime - this.firstSeen >= 110
  }

  update(candidate: ROI | null, now: number, aspect = 1, observed?: ObservedHands): ROI | null {
    if (aspect !== this.lastAspect) this.reset()
    this.lastAspect = aspect
    const last = this.previousTime
    if (!candidate) {
      // A near-identical skeleton can cross a pose threshold for a frame.
      // Only a confirmed sample can advance the hold or renew this deadline.
      if (last !== null && now > last && now - last <= maxUncertainMs &&
          this.lastObserved && observed && samePose(this.lastObserved, observed, aspect)) {
        this.interruption = 'uncertain'
        return this.confirmed ? this.region : null
      }
      this.lastObserved = undefined
      if (observed && observed.landmarks.length < 2 && this.confirmed && last !== null && now >= last && now - last <= maxMissingMs) {
        this.interruption = 'missing'
      } else this.reset()
      return null
    }
    if (this.interruption && this.region && last !== null) {
      const old = this.region
      const overlaps = Math.min(old.x + old.width, candidate.x + candidate.width) - Math.max(old.x, candidate.x) > 0.5 * old.width &&
        Math.min(old.y + old.height, candidate.y + candidate.height) - Math.max(old.y, candidate.y) > 0.5 * old.height
      const maxGap = this.interruption === 'uncertain' ? maxUncertainMs : maxMissingMs
      if (now - last > maxGap || old.shape !== candidate.shape || !overlaps) this.reset()
      this.interruption = null
    }
    if (this.previousTime === null || now - this.previousTime > 450 || now <= this.previousTime) {
      this.reset()
      this.firstSeen = now
    }
    const elapsed = now - (this.previousTime ?? now)
    this.lastObserved = observed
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
    return this.confirmed ? this.region : null
  }

  reset() {
    this.interruption = null
    this.lastObserved = undefined
    this.previousTime = null
    this.samples = 0
    this.region = null
  }
}
