import type { Hand, Point, ROI } from './types'
import { calculateHourglass, calculateROI } from './polygon'

export { calculateROI }

interface Joint extends Point { z: number }
const delta = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const boneLength = (a: Joint, b: Joint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

function cosine(a: Point, b: Point) {
  const scale = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)
  return scale > 1e-9 ? (a.x * b.x + a.y * b.y) / scale : 0
}

function finger(h: readonly Joint[], base: number) {
  const [a, b, c, tip] = h.slice(base, base + 4)
  const length = boneLength(a, b) + boneLength(b, c) + boneLength(c, tip)
  const reach = boneLength(a, tip)
  return { reach, straightness: length > 0 ? reach / length : 0 }
}

function palmLength(hand: readonly Joint[]) {
  return [5, 9, 13, 17].reduce((sum, i) => sum + boneLength(hand[0], hand[i]), 0) / 4
}

// Fit the final segment using the direction of both preceding bones. Preserve
// the observed tip on bent fingers; limit the correction on a straight finger.
function tipEstimate(h: readonly Joint[], tip: number, palm: number) {
  const [base, proximal, distal, end] = h.slice(tip - 3, tip + 1)
  const middle = delta(distal, proximal), first = delta(proximal, base)
  const direction = delta(distal, base)
  const segment = 0.85 * distance(distal, proximal) / (Math.hypot(direction.x, direction.y) || 1)
  const predicted = { x: distal.x + segment * direction.x, y: distal.y + segment * direction.y }
  const correction = delta(predicted, end)
  const weight = Math.min(0.28 * Math.max(0, cosine(middle, first)), palm * 0.10 / (distance(predicted, end) || 1))
  return { x: end.x + correction.x * weight, y: end.y + correction.y * weight }
}

function blend(a: Point, b: Point, weight: number): Point {
  return { x: a.x + (b.x - a.x) * weight, y: a.y + (b.y - a.y) * weight }
}

function readHand(landmarks: Hand, aspect: number, world?: readonly Joint[]) {
  if (landmarks.length !== 21 || landmarks.some(p =>
    !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z ?? 0))) return null
  const h = landmarks.map(p => ({ x: p.x * aspect, y: p.y, z: (p.z ?? 0) * aspect }))
  const palm = palmLength(h)
  if (palm < 0.016) return null

  // World coordinates measure articulation without perspective foreshortening.
  // Only image coordinates are suitable for positioning the overlay.
  const metric = world?.length === 21 && world.every(p =>
    Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) && palmLength(world) > 1e-5 ? world : h
  const scale = palmLength(metric)
  const thumb = finger(metric, 1), index = finger(metric, 5), middle = finger(metric, 9)
  if (thumb.straightness < 0.65 || thumb.reach < 0.45 * scale) return null
  const isCurled = (base: number) => finger(metric, base).straightness < 0.76 ||
    boneLength(metric[0], metric[base + 3]) < 1.06 * boneLength(metric[0], metric[base + 1])
  const tuckedOutside = Number(isCurled(13)) + Number(isCurled(17))
  const indexReady = index.straightness >= 0.75 && index.reach >= 0.60 * scale && distance(h[8], h[5]) > 0.28 * palm
  const middleReady = middle.straightness >= 0.77 && middle.reach >= 0.66 * scale &&
    distance(h[12], h[9]) > 0.28 * palm && !isCurled(9)
  if (!indexReady && !middleReady) return null
  // The fallback requires curled ring and little fingers. Two open palms
  // cannot frame, even when the relaxed thumb is well separated.
  if (tuckedOutside + Number(indexReady && isCurled(9)) < 2) return null

  const thumbTip = tipEstimate(h, 4, palm)
  let pointerBase: Point = indexReady ? h[5] : h[9]
  let pointer = tipEstimate(h, indexReady ? 8 : 12, palm)
  if (indexReady && middleReady) {
    const middleTip = tipEstimate(h, 12, palm)
    if (distance(pointer, middleTip) < 0.72 * palm &&
        cosine(delta(pointer, h[5]), delta(middleTip, h[9])) > 0.83) {
      pointer = blend(pointer, middleTip, 0.38)
      pointerBase = blend(h[5], h[9], 0.38)
    }
  }
  const tips = [thumbTip, pointer]
  const rays = [delta(thumbTip, h[2]), delta(pointer, pointerBase)]
  if (distance(thumbTip, pointer) < 0.60 * palm || Math.abs(cosine(rays[0], rays[1])) > 0.90) return null
  const palmJoints = [h[0], h[5], h[9], h[13], h[17]]
  const centre = {
    x: palmJoints.reduce((sum, p) => sum + p.x, 0) / palmJoints.length,
    y: palmJoints.reduce((sum, p) => sum + p.y, 0) / palmJoints.length,
  }
  return { tips, rays, centre, palm }
}

function facesFrame(rays: Point[], direction: Point) {
  const scores = rays.map(ray => cosine(ray, direction))
  return Math.max(...scores) > 0.2 && Math.min(...scores) > -0.28
}

export class GestureRecognizer {
  private joinedTips = false
  private twisted = false

  recognize(hands: readonly Hand[], aspect: number, worldHands?: readonly (readonly Joint[])[]): ROI | null {
    const previouslyJoined = this.joinedTips
    const previouslyTwisted = this.twisted
    this.joinedTips = false
    this.twisted = false
    if (hands.length !== 2 || !Number.isFinite(aspect) || aspect <= 0) return null
    const a = readHand(hands[0], aspect, worldHands?.[0]), b = readHand(hands[1], aspect, worldHands?.[1])
    if (!a || !b) return null
    const palm = Math.min(a.palm, b.palm)
    if (distance(a.centre, b.centre) < 0.8 * palm) return null

    // Only tips from different hands may form a shared corner. Hysteresis
    // keeps small measurement changes from toggling the number of vertices.
    const pairs = a.tips.flatMap((p, i) => b.tips.map((q, j) => ({ i, j, gap: distance(p, q) })))
    const closest = pairs.reduce((best, pair) => pair.gap < best.gap ? pair : best)
    const joinDistance = (previouslyJoined ? 0.47 : 0.32) * palm
    let points: Point[]
    if (closest.gap <= joinDistance) {
      const p = a.tips[closest.i], q = b.tips[closest.j]
      points = [{ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, a.tips[1 - closest.i], b.tips[1 - closest.j]]
    } else {
      const towardsB = delta(b.centre, a.centre), towardsA = delta(a.centre, b.centre)
      if (!facesFrame(a.rays, towardsB) || !facesFrame(b.rays, towardsA)) return null
      // Rolling one hand about the thumb axis leaves both thumbs pointing
      // inward, but the index fingers now point across that axis in opposition.
      const thumbsIn = Math.min(cosine(a.rays[0], towardsB), cosine(b.rays[0], towardsA))
      const indexTilt = Math.max(Math.abs(cosine(a.rays[1], towardsB)), Math.abs(cosine(b.rays[1], towardsA)))
      if (thumbsIn > (previouslyTwisted ? 0.64 : 0.76) && indexTilt < (previouslyTwisted ? 0.50 : 0.35) &&
          cosine(a.rays[1], b.rays[1]) < (previouslyTwisted ? -0.55 : -0.72)) {
        const diagonals = [a.tips[0], b.tips[0], a.tips[1], b.tips[1]]
        const crossed = calculateHourglass(diagonals.map(p => ({ x: p.x / aspect, y: p.y })))
        if (crossed) {
          this.twisted = true
          return crossed
        }
      }
      points = [...a.tips, ...b.tips]
    }
    const roi = calculateROI(points.map(p => ({ x: p.x / aspect, y: p.y })))
    this.joinedTips = roi !== null && closest.gap <= joinDistance
    return roi
  }
}
