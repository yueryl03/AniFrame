import { describe, expect, it } from 'vitest'
import { GestureRecognizer } from '../src/tracking/GestureRecognizer'
import { ROITracker } from '../src/tracking/ROITracker'
import { calculateHourglass, calculateROI } from '../src/tracking/polygon'
import type { Point } from '../src/tracking/types'

// Index points up, thumb points right, and the other three fingers curl down.
// Coordinates before projection are in square sensor pixels.
const pose = [
  [0, 65], [12, 43], [23, 27], [43, 25], [68, 22],
  [4, 3], [5, -23], [6, -43], [7, -66],
  [-12, 4], [-14, -12], [-15, 0], [-12, 13],
  [-26, 10], [-29, -5], [-29, 8], [-24, 20],
  [-39, 18], [-41, 7], [-42, 17], [-37, 29],
]

function corner(x: number, y: number, direction: number, width = 1000, height = 700) {
  return pose.map(([dx, dy]) => ({ x: (x + dx * direction) / width, y: (y + dy * direction) / height }))
}

const recognizer = new GestureRecognizer()
const aspect = 1000 / 700
const left = () => corner(245, 465, 1)
const right = () => corner(735, 225, -1)
const read = (a = left(), b = right()) => recognizer.recognize([a, b], aspect)

// Bend the outer two bones towards the palm in depth; the tip still extends
// beyond the middle knuckle in the image.
function partlyBend(hand: Point[], bases: number[]) {
  const joints = hand.map(p => ({ ...p, z: 0 }))
  for (const base of bases) {
    const pip = joints[base + 1]
    for (const n of [1, 2]) {
      joints[base + 1 + n] = { x: pip.x, y: pip.y - n * 5 / 700, z: -n * 13 / 1000 }
    }
  }
  return joints
}

describe('two-hand framing', () => {
  it('accepts a thumb-index corner when the ring and little fingers curl partway in depth', () => {
    expect(read(partlyBend(left(), [13, 17]))?.shape).toBe('quad')
  })
  it('fits a four-sided outline to the extended fingertips', () => {
    const a = left(), b = right()
    const result = read(a, b)!
    expect(result.vertices).toHaveLength(4)
    for (const tip of [a[4], a[8], b[4], b[8]]) {
      const nearest = Math.min(...result.vertices.map(p => Math.hypot(p.x - tip.x, p.y - tip.y)))
      expect(nearest).toBeLessThan(.012)
    }
  })
  it('is independent of detection order', () => expect(read(right(), left())).toEqual(read()))
  it('supports mirrored coordinates', () => {
    const mirror = (h: Point[]) => h.map(p => ({ x: 1 - p.x, y: p.y }))
    const result = read(mirror(left()), mirror(right()))!
    const raw = read()!
    expect(result.x).toBeCloseTo(1 - raw.x - raw.width)
    expect(result.width).toBeCloseTo(raw.width)
  })
  it.each([[1280, 720], [720, 1280], [1080, 1080]])('uses physical angles on a %i × %i frame', (w, h) => {
    expect(recognizer.recognize([corner(w * .25, h * .7, 1, w, h), corner(w * .75, h * .3, -1, w, h)], w / h)).not.toBeNull()
  })
  it('requires both hands and both finite tip positions on each hand', () => {
    expect(recognizer.recognize([], aspect)).toBeNull()
    expect(recognizer.recognize([left()], aspect)).toBeNull()
    expect(read(left().slice(0, 8))).toBeNull()
    for (const id of [4, 8]) {
      for (const coord of ['x', 'y'] as const) {
        for (const index of [0, 1]) {
          const hands = [left(), right()]
          hands[index][id][coord] = index === 0 ? NaN : Infinity
          expect(recognizer.recognize(hands, aspect)).toBeNull()
        }
      }
    }
  })
  it('anchors to a bent index and a folded thumb', () => {
    const a = left(), b = right()
    a[8] = { ...a[5] }
    b[4] = { ...b[2] }
    expect(read(a, b)).toEqual(calculateROI([a[4], a[8], b[4], b[8]]))
  })
  it('frames pinches and fingers pointing outwards', () => {
    const a = left()
    a[4] = { ...a[8] }
    expect(read(a)?.shape).toBe('triangle')
    expect(read(corner(245, 465, -1), corner(735, 225, 1))).not.toBeNull()
    expect(read(corner(245, 225, 1), corner(735, 465, -1))).not.toBeNull()
  })
  it('can use just the two tips per hand when all other joints are missing or invalid', () => {
    const tipsOnly = (hand: Point[]) => {
      const sparse = new Array<Point>(21)
      sparse[4] = hand[4]
      sparse[8] = hand[8]
      return sparse
    }
    const a = tipsOnly(left()), b = tipsOnly(right())
    a[2] = { x: NaN, y: .4 }
    expect(read(a, b)).toEqual(calculateROI([a[4], a[8], b[4], b[8]]))
  })
  it.each([
    [[.3, .3], [.3, .3], [.3, .3], [.3, .3]],
    [[0, 1], [0, 1], [0, 1], [0, 1]],
    [[.2, .4], [.3, .4], [.7, .4], [.9, .4]],
    [[.5, .1], [.5, .3], [.5, .6], [.5, .8]],
    [[.2, .2], [.4, .4], [.6, .6], [.8, .8]],
    [[.98, .01], [1.01, 0], [1.02, -.01], [1, .01]],
  ])('keeps a visible rectangle around coincident, collinear or tiny tips', (...coords) => {
    const [a, b] = [left(), right()]
    const tips = coords.map(([x, y]) => ({ x, y }))
    const [thumbA, indexA, thumbB, indexB] = tips
    a[4] = thumbA
    a[8] = indexA
    b[4] = thumbB
    b[8] = indexB
    const roi = read(a, b)!
    expect(roi.shape).toBe('quad')
    expect(roi.width).toBeGreaterThanOrEqual(.07)
    expect(roi.height).toBeGreaterThanOrEqual(.07)
    expect(roi.x).toBeGreaterThanOrEqual(0)
    expect(roi.y).toBeGreaterThanOrEqual(0)
    expect(roi.x + roi.width).toBeLessThanOrEqual(1)
    expect(roi.y + roi.height).toBeLessThanOrEqual(1)
    for (const tip of tips) {
      const x = Math.min(1, Math.max(0, tip.x))
      expect(x).toBeGreaterThanOrEqual(roi.x - 1e-9)
      expect(x).toBeLessThanOrEqual(roi.x + roi.width + 1e-9)
      const y = Math.min(1, Math.max(0, tip.y))
      expect(y).toBeGreaterThanOrEqual(roi.y - 1e-9)
      expect(y).toBeLessThanOrEqual(roi.y + roi.height + 1e-9)
    }
  })
})

describe('two open palms facing the camera', () => {
  const r = [{ categoryName: 'Right', score: .95 }], l = [{ categoryName: 'Left', score: .95 }]
  function open(x: number, direction: number, y = 350, width = 1000, height = 700) {
    const joints = [...pose.slice(0, 9),
      [-12, 4], [-14, -26], [-16, -49], [-18, -73],
      [-26, 10], [-29, -15], [-32, -36], [-35, -55],
      [-39, 18], [-43, 0], [-47, -14], [-50, -30]]
    return joints.map(([dx, dy]) => ({ x: (x + dx * direction) / width, y: (y + dy) / height }))
  }
  const a = () => open(220, 1), b = () => open(780, -1)
  const frame = (first = a(), second = b(), sides = [r, l]) =>
    recognizer.recognize([first, second], aspect, undefined, sides)
  it('supports both a relaxed little finger and two folded fingers', () => {
    expect(frame(partlyBend(a(), [17]), b())?.shape).toBe('quad')
    const folded = a()
    for (const base of [13, 17]) folded[base + 3] = { ...folded[base] }
    expect(frame(folded, b())).toEqual(calculateROI([folded[4], folded[8], b()[4], b()[8]]))
  })
  it('places a quad between the palms from the highest fingertip to the wrist', () => {
    const result = frame()!
    expect(result.shape).toBe('quad')
    expect(result.x).toBeCloseTo(a()[5].x)
    expect(result.x + result.width).toBeCloseTo(b()[5].x)
    expect(result.y).toBeCloseTo(a()[12].y)
    expect(result.y + result.height).toBeCloseTo(a()[0].y)
  })
  it('tracks hand spacing and translation independently of detection order', () => {
    const result = frame()!, narrower = frame(open(320, 1), open(680, -1))!
    expect(narrower.width).toBeCloseTo(result.width - .2)
    expect(frame(open(320, 1, 420), open(880, -1, 420))!.y).toBeCloseTo(result.y + .1)
    expect(frame(b(), a(), [l, r])).toEqual(result)
  })
  it('accepts crossed arms and a vertically arranged pair in portrait', () => {
    expect(frame(open(780, 1), open(220, -1))?.shape).toBe('quad')
    const hands = [open(320, 1, 280, 700, 1000), open(320, -1, 740, 700, 1000)]
    expect(recognizer.recognize(hands, .7, undefined, [r, l])?.shape).toBe('quad')
  })
  it('falls back to fingertip geometry for hand backs, duplicate labels and low confidence', () => {
    expect(frame(a(), b(), [l, r])).not.toBeNull()
    expect(frame(a(), b(), [r, r])).not.toBeNull()
    expect(frame(open(220, 1), open(780, 1), [r, r])).not.toBeNull()
    expect(frame(a(), b(), [[{ ...r[0], score: .51 }], l])).not.toBeNull()
    expect(frame(a(), b(), [[], l])).not.toBeNull()
    expect(read(a(), b())).not.toBeNull()
  })
  it('frames on the first sample and stays visible across hand reordering and label changes', () => {
    const tracker = new ROITracker(), detector = new GestureRecognizer()
    const palms = [a(), b()], weak = [{ ...r[0], score: .51 }]
    function sample(now: number, sides: typeof r[], hands = palms) {
      return tracker.update(detector.recognize(hands, aspect, undefined, sides), now, aspect)
    }
    expect(sample(0, [weak, l])?.shape).toBe('quad')
    expect(sample(30, [r, l])?.shape).toBe('quad')
    expect(sample(60, [l, weak], [palms[1], palms[0]])?.shape).toBe('quad')
    expect(sample(90, [l], [palms[1]])).toBeNull()
    expect(sample(120, [weak, l])?.shape).toBe('quad')
  })
  it('still frames edge-on palms and steep 3D tilt', () => {
    const side = a().map(p => ({ x: .22 + (p.x - .22) * .12, y: p.y }))
    expect(frame(side, b())).not.toBeNull()
    const world = [a(), b()].map((hand, n) => hand.map(p => ({
      x: p.x * aspect, y: p.y, z: n === 0 ? 3 * (p.x - .22) * aspect : 0,
    })))
    expect(recognizer.recognize([a(), b()], aspect, world, [r, l])).not.toBeNull()
  })
  it('frames overlapping hands, a folded thumb, a fist and mixed poses', () => {
    expect(frame(open(500, 1), open(505, -1))).not.toBeNull()
    expect(recognizer.recognize([a()], aspect, undefined, [r])).toBeNull()
    const thumbIn = a()
    thumbIn[4] = { ...thumbIn[13] }
    expect(frame(thumbIn, b())).not.toBeNull()
    const fist = a()
    for (const base of [1, 5, 9, 13, 17]) fist[base + 3] = { ...fist[base] }
    expect(frame(fist, b())).not.toBeNull()
    expect(frame(a(), right())).not.toBeNull()
  })
})

function sideBySide(gap: number) {
  const a = corner(500 - 68 - gap / 2, 360, 1)
  return [a, a.map(p => ({ x: 1 - p.x, y: p.y }))]
}

describe('whole-hand pose and polygon selection', () => {
  function withMiddleExtended() {
    const hand = left()
    for (let n = 1; n <= 3; n++) {
      hand[9 + n] = { x: hand[9].x + hand[5 + n].x - hand[5].x, y: hand[9].y + hand[5 + n].y - hand[5].y }
    }
    return hand
  }
  it('anchors at the actual index tip when the middle finger extends or the index folds', () => {
    const a = withMiddleExtended(), b = right()
    const fingertipFrame = () => calculateROI([a[4], a[8], b[4], b[8]])
    expect(read(a, b)).toEqual(fingertipFrame())
    a[8] = { ...a[5] }
    expect(read(a, b)).toEqual(fingertipFrame())
  })
  it('follows a twist and untwist while preserving neutral frames and fingertip contact', () => {
    const detector = new GestureRecognizer()
    const [a, b] = sideBySide(155)
    const rolled = b.map(p => ({ x: p.x, y: 2 * (360 / 700) - p.y }))
    expect(detector.recognize([a,b], aspect)?.shape).toBe('quad')
    expect(detector.recognize([a,rolled], aspect)?.shape).toBe('hourglass')
    expect(detector.recognize([rolled,a], aspect)?.shape).toBe('hourglass')
    const mirror = (hand: Point[]) => hand.map(p => ({ x: 1 - p.x, y: p.y }))
    expect(detector.recognize([mirror(a), mirror(rolled)], aspect)?.shape).toBe('hourglass')
    expect(detector.recognize([a,b], aspect)?.shape).toBe('quad')
    expect(detector.recognize(sideBySide(2), aspect)?.shape).toBe('triangle')
    expect(detector.recognize([a], aspect)).toBeNull()
  })
  it('preserves the ordinary diagonal corner pose', () => expect(read()?.shape).toBe('quad'))
  it('accepts rotated framing without screen-axis alignment', () => {
    const rotate = (h: Point[]) => h.map(p => {
      const x = (p.x - .5) * aspect, y = p.y - .5, angle = Math.PI / 4
      return { x: .5 + (x * Math.cos(angle) - y * Math.sin(angle)) / aspect, y: .5 + x * Math.sin(angle) + y * Math.cos(angle) }
    })
    expect(read(rotate(left()), rotate(right()))?.vertices).toHaveLength(4)
  })
  it('keeps a fingertip frame with noisy auxiliary joints and absent world landmarks', () => {
    const a = left().map(p => ({ ...p, z: 0 })), b = right()
    a[7] = { x: a[7].x + .08, y: a[7].y + .05, z: -.09 }
    a[1] = { ...a[4] }
    expect(recognizer.recognize([a, b], aspect, [[], []])).toEqual(calculateROI([a[4], a[8], b[4], b[8]]))
  })
  it('accepts a trapezoid formed by two hands at the same height', () => {
    const roi = recognizer.recognize(sideBySide(75), aspect)!
    expect(roi.vertices).toHaveLength(4)
    const sorted = [...roi.vertices].sort((a, b) => a.y - b.y)
    expect(Math.abs(sorted[1].x - sorted[0].x)).toBeGreaterThan(Math.abs(sorted[3].x - sorted[2].x))
  })
  it('joins nearby thumbs and uses hysteresis when the hands separate', () => {
    const detector = new GestureRecognizer()
    expect(detector.recognize(sideBySide(4), aspect)?.vertices).toHaveLength(3)
    expect(detector.recognize(sideBySide(20), aspect)?.vertices).toHaveLength(3)
    expect(detector.recognize(sideBySide(48), aspect)?.vertices).toHaveLength(4)
    expect(detector.recognize(sideBySide(20), aspect)?.vertices).toHaveLength(4)
    expect(detector.recognize(sideBySide(4), aspect)?.vertices).toHaveLength(3)
    expect(detector.recognize([], aspect)).toBeNull()
    expect(detector.recognize(sideBySide(20), aspect)?.vertices).toHaveLength(4)
  })
  it('forms a triangle with touching index tips and separated thumbs', () => {
    const angle = Math.PI / 5
    const a = pose.map(([x,y]) => {
      const dx = pose[8][0] - x, dy = y - pose[8][1]
      return { x: .497 + (dx * Math.cos(angle) - dy * Math.sin(angle)) / 1000,
        y: .42 + (dx * Math.sin(angle) + dy * Math.cos(angle)) / 700 }
    })
    expect(read(a, a.map(p => ({ x: 1 - p.x, y: p.y })))?.vertices).toHaveLength(3)
  })
})

describe('polygon ROI', () => {
  const box = (x: number, y: number, w: number, h: number) => [
    { x, y }, { x: x + w, y }, { x, y: y + h }, { x: x + w, y: y + h },
  ]
  it('orders the hull independently of input order', () => {
    const tips = box(.125, .25, .5, .375)
    const roi = calculateROI([tips[2], tips[1], tips[0], tips[3]])
    expect(roi).toEqual({ shape: 'quad', x: .125, y: .25, width: .5, height: .375, vertices: [tips[0], tips[1], tips[3], tips[2]] })
  })
  it('clips the sampling bounds to the actual visible polygon', () => {
    const tri = [{ x: -.5, y: .25 }, { x: .5, y: .5 }, { x: -.5, y: .75 }]
    expect(calculateROI(tri)).toMatchObject({ x: 0, y: .375, width: .5, height: .25 })
  })
  it.each([[.04, .7], [.9, .04], [.06, .055]])('rejects undersized regions (%f × %f)', (w, h) => {
    expect(calculateROI(box(.1, .1, w, h))).toBeNull()
  })
  it('rejects a region outside the visible image', () => expect(calculateROI(box(-.6, .2, .4, .5))).toBeNull())
  it('rejects a sliver even when its bounding box is large', () => {
    expect(calculateROI([{ x: .1, y: .1 }, { x: .8, y: .8 }, { x: .5, y: .501 }])).toBeNull()
  })
  it('handles an interior or coincident fourth point without crossing edges', () => {
    const triangle = [{ x: .2, y: .1 }, { x: .7, y: .9 }, { x: .1, y: .8 }]
    expect(calculateROI([...triangle, triangle[0]])).toEqual(calculateROI(triangle))
    expect(calculateROI([...triangle, { x: .3, y: .6 }])).toEqual(calculateROI(triangle))
  })
  it('requires at least three finite points', () => {
    expect(calculateROI(box(.1, .2, .3, .4).slice(2))).toBeNull()
    expect(calculateROI(box(Infinity, .2, .3, .4))).toBeNull()
  })
})

describe('hourglass outline', () => {
  const a = { x: .2, y: .8 }, b = { x: .8, y: .2 }, c = { x: .2, y: .2 }, d = { x: .8, y: .8 }
  it('keeps crossing edges and measures both lobes even when their signed areas cancel', () => {
    const roi = calculateHourglass([a,b,c,d])!
    expect(roi.shape).toBe('hourglass')
    expect(roi.vertices).toEqual([a,b,c,d])
    expect(roi.width).toBeCloseTo(.6)
    expect(roi.height).toBeCloseTo(.6)
  })
  it('clips the lobes individually at the edge of the frame', () => {
    const shifted = [a,b,c,d].map(p => ({ x: p.x - .55, y: p.y }))
    const roi = calculateHourglass(shifted)!
    expect(roi.x).toBe(0)
    expect(roi.width).toBeCloseTo(.25)
  })
  it('rejects uncrossed diagonals, endpoint contact and tiny or invisible lobes', () => {
    expect(calculateHourglass([a,c,b,d])).toBeNull()
    expect(calculateHourglass([a,b,b,d])).toBeNull()
    expect(calculateHourglass([a,b,c,d].map(p => ({ x: p.x / 10, y: p.y / 10 })))).toBeNull()
    expect(calculateHourglass([a,b,c,d].map(p => ({ ...p, x: p.x + 1 })))).toBeNull()
  })
})
