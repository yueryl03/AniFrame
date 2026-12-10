import { describe, expect, it } from 'vitest'
import { ROITracker } from '../src/tracking/ROITracker'

import { calculateHourglass, calculateROI } from '../src/tracking/polygon'

function box(x: number, y: number, width: number, height: number) {
  return calculateROI([{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }])!
}

const roi = box(.1, .2, .4, .5)
function active() {
  const tracker = new ROITracker()
  tracker.update(roi, 110)
  return tracker
}

describe('ROI temporal stability', () => {
  it('returns the very first sample even when the gesture lasts just one frame', () => {
    const tracker = new ROITracker()
    expect(tracker.update(roi, 0)).toBe(roi)
    expect(tracker.update(null, 16)).toBeNull()
    expect(tracker.update(roi, 32)).toBe(roi)
  })
  it('smooths position and size while preserving source coordinates', () => {
    const next = box(.3, .1, .5, .3)
    const actual = active().update(next, 145)!
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(actual[key]).toBeGreaterThan(Math.min(roi[key], next[key]))
      expect(actual[key]).toBeLessThan(Math.max(roi[key], next[key]))
    }
  })
  it('smooths each moving corner and matches cyclic order', () => {
    const [a,b,c,d] = roi.vertices
    const movedB = { x: b.x - .1, y: b.y + .05 }
    const moved = calculateROI([movedB,c,d,a])!
    const next = active().update({ ...moved, vertices: [c,d,a,movedB] }, 145)!
    expect(next.vertices).toContainEqual(a)
    expect(next.vertices).toContainEqual(d)
    expect(next.vertices[1].x).toBeGreaterThan(movedB.x)
    expect(next.vertices[1].x).toBeLessThan(b.x)
  })
  it('switches directly between valid three- and four-corner frames', () => {
    const tracker = active()
    const triangle = calculateROI(roi.vertices.slice(0, 3))!
    expect(tracker.update(triangle, 140)).toEqual(triangle)
    expect(tracker.update(roi, 175)).toEqual(roi)
  })
  it('keeps both lobes while smoothing, swapping hand order and untwisting', () => {
    const tracker = active()
    const [a,b,c,d] = roi.vertices
    const crossed = calculateHourglass([a,c,b,d])!
    expect(tracker.update(crossed, 140)).toEqual(crossed)
    const shift = (p: typeof a) => ({ ...p, x: p.x + .05 })
    const swapped = calculateHourglass([c,a,d,b].map(shift))!
    const next = tracker.update(swapped, 170)!
    expect(next.shape).toBe('hourglass')
    expect(next.vertices[0].x).toBeGreaterThan(a.x)
    expect(next.vertices[0].x).toBeLessThan(a.x + .05)
    expect(next.width).toBeCloseTo(crossed.width)
    expect(tracker.update(roi, 205)).toEqual(roi)
    expect(tracker.update(null, 240)).toBeNull()
  })
  it('clears immediately on release and reacquires independently', () => {
    const tracker = active()
    expect(tracker.update(null, 150)).toBeNull()
    const moved = box(.44, .2, .4, .5)
    expect(tracker.update(moved, 180)).toBe(moved)
  })
  it('restarts at the new coordinates after a pause, rotation or timestamp reset', () => {
    const moved = box(.4, .3, .3, .2)
    expect(active().update(moved, 1000)).toBe(moved)
    expect(active().update(moved, 125, .7)).toBe(moved)
    expect(active().update(moved, 0)).toBe(moved)
  })
})
