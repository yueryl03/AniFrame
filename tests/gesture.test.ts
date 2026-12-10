import { describe, expect, it } from 'vitest'
import { calculateROI, GestureRecognizer } from '../src/tracking/GestureRecognizer'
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

describe('two-hand framing', () => {
  it('uses the thumb and index tips of two inward-facing corners', () => {
    const a = left(), b = right()
    expect(read(a, b)).toEqual(calculateROI([a[4], a[8], b[4], b[8]]))
    expect(read(a, b)).not.toBeNull()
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
  it('rejects missing or incomplete hands', () => {
    expect(recognizer.recognize([], aspect)).toBeNull()
    expect(recognizer.recognize([left()], aspect)).toBeNull()
    expect(read(left().slice(1))).toBeNull()
  })
  it('rejects two open palms', () => {
    function open(hand: Point[]) {
      for (const base of [9, 13, 17]) {
        const p = hand[base], j = hand[base + 1]
        hand[base + 3] = { x: p.x + 3 * (j.x - p.x), y: p.y + 3 * (j.y - p.y) }
      }
      return hand
    }
    expect(read(open(left()), open(right()))).toBeNull()
  })
  it('rejects a bent index finger', () => {
    const hand = left()
    hand[8] = { ...hand[5] }
    expect(read(hand)).toBeNull()
  })
  it('rejects a folded thumb', () => {
    const hand = right()
    hand[4] = { ...hand[2] }
    expect(read(left(), hand)).toBeNull()
  })
  it('rejects a narrow pinch', () => {
    const hand = left()
    hand[4] = { ...hand[8] }
    expect(read(hand)).toBeNull()
  })
  it('rejects fingers that point away from the intended frame', () => {
    expect(read(corner(245, 465, -1), corner(735, 225, 1))).toBeNull()
    expect(read(corner(245, 225, 1), corner(735, 465, -1))).toBeNull()
  })
  it('rejects collapsed and non-finite landmarks', () => {
    expect(read(Array.from({ length: 21 }, () => ({ x: .4, y: .5 })))).toBeNull()
    const hand = left()
    hand[2].x = NaN
    expect(read(hand)).toBeNull()
  })
})

describe('four-tip ROI', () => {
  const box = (x: number, y: number, w: number, h: number) => [
    { x, y }, { x: x + w, y }, { x, y: y + h }, { x: x + w, y: y + h },
  ]
  it('bounds all four tips independently of order', () => {
    const tips = box(.125, .25, .5, .375)
    expect(calculateROI([tips[2], tips[1], tips[0], tips[3]])).toEqual({ x: .125, y: .25, width: .5, height: .375 })
  })
  it('clips to the source frame', () => {
    expect(calculateROI(box(-.25, -.125, 1.5, 1.5))).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })
  it.each([[.04, .7], [.9, .04], [.1, .1]])('rejects undersized regions (%f × %f)', (w, h) => {
    expect(calculateROI(box(.1, .1, w, h))).toBeNull()
  })
  it('rejects a region outside the visible image', () => expect(calculateROI(box(-.6, .2, .4, .5))).toBeNull())
  it('requires four finite tips', () => {
    expect(calculateROI(box(.1, .2, .3, .4).slice(1))).toBeNull()
    expect(calculateROI(box(Infinity, .2, .3, .4))).toBeNull()
  })
})
