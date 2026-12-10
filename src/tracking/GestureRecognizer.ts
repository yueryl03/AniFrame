import type { Hand, Point, ROI } from './types'

const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const length = (v: Point) => Math.hypot(v.x, v.y)
const distance = (a: Point, b: Point) => length(subtract(a, b))

function cosine(a: Point, b: Point) {
  const scale = length(a) * length(b)
  return scale > 1e-9 ? (a.x * b.x + a.y * b.y) / scale : 0
}

export function calculateROI(tips: readonly Point[]): ROI | null {
  if (tips.length !== 4 || tips.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null
  const x = Math.max(0, Math.min(...tips.map(p => p.x)))
  const y = Math.max(0, Math.min(...tips.map(p => p.y)))
  const width = Math.min(1, Math.max(...tips.map(p => p.x))) - x
  const height = Math.min(1, Math.max(...tips.map(p => p.y))) - y
  if (width < 0.09 || height < 0.085 || width * height < 0.016) return null
  return { x, y, width, height }
}

function fingerDirection(hand: Hand, base: number, joint: number, tip: number) {
  return cosine(subtract(hand[joint], hand[base]), subtract(hand[tip], hand[joint]))
}

function readCorner(landmarks: Hand, aspect: number) {
  if (landmarks.length !== 21 || landmarks.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null
  // Angles and distances must use equal units on a wide or portrait sensor.
  const h = landmarks.map(p => ({ x: p.x * aspect, y: p.y }))
  const palm = Math.max(distance(h[0], h[9]), distance(h[5], h[17]))
  const thumb = subtract(h[4], h[2])
  const index = subtract(h[8], h[5])
  if (palm < 0.025 || length(thumb) < palm * 0.45 || length(index) < palm * 0.75) return null
  if (fingerDirection(h, 2, 3, 4) < 0.3 || fingerDirection(h, 5, 6, 8) < 0.72) return null
  if (Math.abs(cosine(thumb, index)) > 0.58 || distance(h[4], h[8]) < palm * 0.9) return null

  const tucked = [9, 13, 17].filter(base =>
    fingerDirection(h, base, base + 1, base + 3) < 0.35 ||
    distance(h[base + 3], h[0]) < distance(h[base + 1], h[0]) * 1.04
  )
  if (tucked.length < 2) return null

  const horizontal = Math.abs(thumb.x) / length(thumb) > Math.abs(index.x) / length(index) ? thumb : index
  const vertical = horizontal === thumb ? index : thumb
  if (Math.abs(horizontal.x) < length(horizontal) * 0.77 || Math.abs(vertical.y) < length(vertical) * 0.77) return null
  return { x: h[5].x, y: h[5].y, horizontal, vertical, palm }
}

export class GestureRecognizer {
  recognize(hands: readonly Hand[], aspect: number): ROI | null {
    if (hands.length !== 2 || !Number.isFinite(aspect) || aspect <= 0) return null
    const a = readCorner(hands[0], aspect)
    const b = readCorner(hands[1], aspect)
    if (!a || !b) return null

    const dx = b.x - a.x
    if (Math.abs(dx) < Math.max(a.palm, b.palm) * 1.1) return null
    // Horizontal fingers must face each other. Opposing vertical fingers
    // must also point into the frame when the hands form diagonal corners.
    if (a.horizontal.x * dx <= 0 || b.horizontal.x * dx >= 0) return null
    if (a.vertical.y * b.vertical.y < 0 && a.vertical.y * (b.y - a.y) <= 0) return null

    return calculateROI([hands[0][4], hands[0][8], hands[1][4], hands[1][8]])
  }
}
