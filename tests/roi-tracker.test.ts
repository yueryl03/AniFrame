import { describe, expect, it } from 'vitest'
import { ROITracker } from '../src/tracking/ROITracker'

import { calculateHourglass, calculateROI } from '../src/tracking/polygon'

function box(x: number, y: number, width: number, height: number) {
  return calculateROI([{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }])!
}

const roi = box(.1, .2, .4, .5)
function held() {
  const tracker = new ROITracker()
  for (const time of [0, 55, 110]) tracker.update(roi, time)
  return tracker
}

describe('ROI temporal stability', () => {
  const hands = [.25, .75].map(x => Array.from({ length: 21 }, (_, i) => ({ x, y: .6 - i * .004, z: 0 })))
  const seen = { landmarks: hands, worldLandmarks: hands }
  function heldPose() {
    const tracker = new ROITracker()
    for (const t of [0, 55, 110]) tracker.update(roi, t, 1, seen)
    return tracker
  }
  it('bounds uncertain frames by time since a confirmed pose, even if both hands stay visible', () => {
    const tracker = heldPose()
    for (const t of [135, 165, 210]) expect(tracker.update(null, t, 1, seen)).toEqual(roi)
    expect(tracker.update(null, 215, 1, seen)).toBeNull()
    expect(tracker.update(roi, 235, 1, seen)).toBeNull()
  })
  it('never activates from a single good frame followed by uncertain samples', () => {
    const tracker = new ROITracker()
    expect(tracker.update(roi, 0, 1, seen)).toBeNull()
    for (const t of [40, 80, 120, 160]) expect(tracker.update(null, t, 1, seen)).toBeNull()
  })
  it('releases immediately on depth changes, incomplete joints, missing hands or image rotation', () => {
    const changed = hands.map(hand => hand.map(p => ({ ...p })))
    changed[0][8].z = .10
    expect(heldPose().update(null, 140, 1, { ...seen, worldLandmarks: changed })).toBeNull()
    expect(heldPose().update(null, 140, 1, { landmarks: [hands[0].slice(1), hands[1]] })).toBeNull()
    expect(heldPose().update(null, 140, 1, { landmarks: [hands[0]] })).toBeNull()
    expect(heldPose().update(null, 140, .7, seen)).toBeNull()
  })
  it('starts a new hold when a different frame follows an ambiguous sample', () => {
    const tracker = heldPose()
    expect(tracker.update(null, 150, 1, seen)).toEqual(roi)
    expect(tracker.update(box(.68, .65, .2, .2), 175, 1, seen)).toBeNull()
  })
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
    const next = box(.3, .1, .5, .3)
    const actual = held().update(next, 145)!
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(actual[key]).toBeGreaterThan(Math.min(roi[key], next[key]))
      expect(actual[key]).toBeLessThan(Math.max(roi[key], next[key]))
    }
  })
  it('smooths each moving corner and matches cyclic order', () => {
    const [a,b,c,d] = roi.vertices
    const movedB = { x: b.x - .1, y: b.y + .05 }
    const moved = calculateROI([movedB,c,d,a])!
    const next = held().update({ ...moved, vertices: [c,d,a,movedB] }, 145)!
    expect(next.vertices).toContainEqual(a)
    expect(next.vertices).toContainEqual(d)
    expect(next.vertices[1].x).toBeGreaterThan(movedB.x)
    expect(next.vertices[1].x).toBeLessThan(b.x)
  })
  it('switches directly between valid three- and four-corner frames', () => {
    const tracker = held()
    const triangle = calculateROI(roi.vertices.slice(0, 3))!
    expect(tracker.update(triangle, 140)).toEqual(triangle)
    expect(tracker.update(roi, 175)).toEqual(roi)
  })
  it('keeps both lobes while smoothing, swapping hand order and untwisting', () => {
    const tracker = held()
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
    const tracker = held()
    expect(tracker.update(null, 150)).toBeNull()
    const moved = box(.44, .2, .4, .5)
    expect(tracker.update(moved, 180)).toBeNull()
    tracker.update(moved, 235)
    expect(tracker.update(moved, 290)).toEqual(moved)
  })
  it('starts a fresh hold after a long frame gap', () => expect(held().update(roi, 1000)).toBeNull())
  it('hides an active mask during tracking loss and reacquires a nearby frame promptly', () => {
    const tracker = held()
    expect(tracker.update(null, 145, 1, { landmarks: [] })).toBeNull()
    expect(tracker.update(roi, 195)).toEqual(roi)
  })
  it('requires a new hold after prolonged loss or reacquisition at a different location', () => {
    const late = held(), distant = held()
    late.update(null, 140, 1, { landmarks: [] })
    expect(late.update(roi, 300)).toBeNull()
    distant.update(null, 140, 1, { landmarks: [] })
    expect(distant.update(box(.58, .3, .25, .3), 170)).toBeNull()
  })
})
