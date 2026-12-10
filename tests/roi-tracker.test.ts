import { describe, expect, it } from 'vitest'
import { ROITracker } from '../src/tracking/ROITracker'

const roi = { x: .1, y: .2, width: .4, height: .5 }
function held() {
  const tracker = new ROITracker()
  for (const time of [0, 55, 110]) tracker.update(roi, time)
  return tracker
}

describe('ROI temporal stability', () => {
  it('requires a sustained pose across at least three frames', () => {
    const tracker = new ROITracker()
    expect(tracker.update(roi, 0)).toBeNull()
    expect(tracker.update(roi, 130)).toBeNull()
    expect(tracker.update(roi, 165)).toEqual(roi)
  })
  it('filters a fleeting pose', () => {
    const tracker = new ROITracker()
    for (const t of [0, 10, 20]) expect(tracker.update(roi, t)).toBeNull()
    expect(tracker.update(null, 30)).toBeNull()
    expect(tracker.update(roi, 150)).toBeNull()
  })
  it('smooths position and size while preserving source coordinates', () => {
    const next = { x: .3, y: .1, width: .5, height: .3 }
    const actual = held().update(next, 145)!
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(actual[key]).toBeGreaterThan(Math.min(roi[key], next[key]))
      expect(actual[key]).toBeLessThan(Math.max(roi[key], next[key]))
    }
  })
  it('clears immediately on release and reacquires independently', () => {
    const tracker = held()
    expect(tracker.update(null, 150)).toBeNull()
    const moved = { ...roi, x: .44 }
    expect(tracker.update(moved, 180)).toBeNull()
    tracker.update(moved, 235)
    expect(tracker.update(moved, 290)).toEqual(moved)
  })
  it('starts a fresh hold after a long frame gap', () => expect(held().update(roi, 1000)).toBeNull())
})
