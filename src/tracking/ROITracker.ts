import type { ROI } from './types'

export class ROITracker {
  private firstSeen = 0
  private previousTime: number | null = null
  private samples = 0
  private region: ROI | null = null

  update(candidate: ROI | null, now: number): ROI | null {
    if (!candidate) {
      this.reset()
      return null
    }
    if (this.previousTime === null || now - this.previousTime > 450 || now <= this.previousTime) {
      this.reset()
      this.firstSeen = now
    }
    const elapsed = now - (this.previousTime ?? now)
    this.previousTime = now
    this.samples++
    if (!this.region) {
      this.region = { ...candidate }
    } else {
      const weight = 1 - Math.exp(-elapsed / 65)
      for (const key of ['x', 'y', 'width', 'height'] as const) {
        this.region[key] += (candidate[key] - this.region[key]) * weight
      }
    }
    return this.samples >= 3 && now - this.firstSeen >= 110 ? { ...this.region } : null
  }

  reset() {
    this.previousTime = null
    this.samples = 0
    this.region = null
  }
}
