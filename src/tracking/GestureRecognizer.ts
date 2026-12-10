import type { Hand, Point, ROI } from './types'
import { calculateHourglass, calculateROI, fingertipBounds } from './polygon'

export { calculateROI }

interface Joint extends Point { z: number }
interface HandSide { categoryName: string; score: number }
interface Palm { joints: Joint[]; centre: Point; palm: number; facingSide?: string }
const palmBase = [0, 5, 9, 13, 17]
const delta = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const boneLength = (a: Joint, b: Joint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

function cosine(a: Point, b: Point) {
  const scale = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)
  return scale > 1e-9 ? (a.x * b.x + a.y * b.y) / scale : 0
}

function finger(h: readonly Joint[], base: number) {
  const [a, b, c, tip] = h.slice(base, base + 4)
  const proximal = boneLength(a, b), distal = boneLength(b, tip)
  const length = proximal + boneLength(b, c) + boneLength(c, tip)
  const reach = boneLength(a, tip)
  // Dot product of the first phalanx and the direction from PIP to tip.
  // At 60° of flexion a finger can still have a long projected reach.
  const alignment = (b.x - a.x) * (tip.x - b.x) + (b.y - a.y) * (tip.y - b.y) + (b.z - a.z) * (tip.z - b.z)
  return { reach, straightness: length > 0 ? reach / length : 0, bent: alignment < 0.5 * proximal * distal }
}

function palmLength(hand: readonly Joint[]) {
  return [5, 9, 13, 17].reduce((sum, i) => sum + boneLength(hand[0], hand[i]), 0) / 4
}

function palmFacesCamera(h: Joint[], metric: readonly Joint[], palm: number, side: HandSide) {
  if (!(side.score >= 0.55)) return false
  const across = delta(h[5], h[17])
  // An open thumb extends towards or beyond the index edge of the palm.
  if (dot(delta(h[4], h[17]), across) < 0.70 * dot(across, across)) return false
  const i = delta(h[5], h[0]), p = delta(h[17], h[0])
  const area = i.x * p.y - i.y * p.x
  // MediaPipe's Right palm has negative winding in source image coordinates.
  // Use handedness, not position on screen; preview mirroring happens later.
  const sign = side.categoryName === 'Right' ? -1 : side.categoryName === 'Left' ? 1 : 0
  if (sign * area < 0.20 * palm * palm) return false
  const [wrist, index, little] = [metric[0], metric[5], metric[17]]
  const a = delta(index, wrist), b = delta(little, wrist)
  const az = index.z - wrist.z, bz = little.z - wrist.z
  const nx = a.y * bz - az * b.y, ny = az * b.x - a.x * bz, nz = a.x * b.y - a.y * b.x
  return Math.abs(nz) > 0.5 * Math.hypot(nx, ny, nz)
}

function finitePoint(p: Point | undefined): p is Point {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y)
}

function completeHand(hand: Hand) {
  if (hand.length !== 21) return false
  for (const p of hand) {
    if (!finitePoint(p) || !Number.isFinite(p.z ?? 0)) return false
  }
  return true
}

function readPalm(landmarks: Hand, aspect: number, world?: readonly Joint[], side?: HandSide): Palm | null {
  if (!completeHand(landmarks)) return null
  const h = landmarks.map(p => ({ x: p.x * aspect, y: p.y, z: (p.z ?? 0) * aspect }))
  const palm = palmLength(h)
  if (palm < 0.016) return null
  const centre = {
    x: palmBase.reduce((sum, i) => sum + h[i].x, 0) / palmBase.length,
    y: palmBase.reduce((sum, i) => sum + h[i].y, 0) / palmBase.length,
  }

  // World coordinates measure articulation without perspective foreshortening.
  // Only image coordinates are suitable for positioning the overlay.
  const metric = world && completeHand(world) && palmLength(world) > 1e-5 ? world : h
  const thumb = finger(metric, 1)
  const fingers = [5, 9, 13, 17].map(base => {
    const shape = finger(metric, base)
    const curled = shape.straightness < 0.76 ||
      boneLength(metric[0], metric[base + 3]) < 1.06 * boneLength(metric[0], metric[base + 1])
    return { ...shape, curled, tucked: curled || shape.bent }
  })
  const extended = fingers.filter(f => !f.tucked && f.straightness >= 0.84).length
  const facingSide = side && extended >= 3 && fingers.every(f => !f.curled) &&
    thumb.straightness >= 0.80 && thumb.reach >= 0.45 * palmLength(metric) && palmFacesCamera(h, metric, palm, side)
    ? side.categoryName : undefined
  return { joints: h, centre, palm, facingSide }
}

function openPalmFrame(a: Palm, b: Palm, aspect: number) {
  if (!a.facingSide || !b.facingSide || a.facingSide === b.facingSide) return null
  const gap = distance(a.centre, b.centre)
  if (gap < 1.1 * Math.max(a.palm, b.palm)) return null
  const along = { x: (b.centre.x - a.centre.x) / gap, y: (b.centre.y - a.centre.y) / gap }
  const across = { x: -along.y, y: along.x }
  // Use the inner palm edges for the gap and each hand's full silhouette for
  // its side length. These axes rotate with the pair, including in portrait.
  const edge = (hand: Palm, inward: number) => {
    const inset = Math.max(...palmBase.map(i => inward * dot(delta(hand.joints[i], hand.centre), along)))
    const heights = hand.joints.map(p => dot(delta(p, hand.centre), across))
    const corners = [Math.min(...heights), Math.max(...heights)].map(t => ({
      x: (hand.centre.x + inward * inset * along.x + t * across.x) / aspect,
      y: hand.centre.y + inward * inset * along.y + t * across.y,
    }))
    return { inset, corners }
  }
  const first = edge(a, 1), second = edge(b, -1)
  if (first.inset + second.inset >= gap) return null
  return calculateROI([...first.corners, ...second.corners])
}

function isTwisted(a: Palm, b: Palm, previouslyTwisted: boolean) {
  const towardsB = delta(b.centre, a.centre), towardsA = delta(a.centre, b.centre)
  const thumbA = delta(a.joints[4], a.joints[2]), thumbB = delta(b.joints[4], b.joints[2])
  const indexA = delta(a.joints[8], a.joints[5]), indexB = delta(b.joints[8], b.joints[5])
  const thumbsIn = Math.min(cosine(thumbA, towardsB), cosine(thumbB, towardsA))
  const indexTilt = Math.max(Math.abs(cosine(indexA, towardsB)), Math.abs(cosine(indexB, towardsA)))
  return thumbsIn > (previouslyTwisted ? 0.64 : 0.76) && indexTilt < (previouslyTwisted ? 0.50 : 0.35) &&
    cosine(indexA, indexB) < (previouslyTwisted ? -0.55 : -0.72)
}

export class GestureRecognizer {
  private joinedTips = false
  private twisted = false

  recognize(hands: readonly Hand[], aspect: number, worldHands?: readonly (readonly Joint[])[],
    handedness?: readonly (readonly HandSide[])[]): ROI | null {
    const previouslyJoined = this.joinedTips
    const previouslyTwisted = this.twisted
    this.joinedTips = false
    this.twisted = false
    if (hands.length !== 2 || !Number.isFinite(aspect) || aspect <= 0) return null
    const [first, second] = hands
    const tips = [first[4], first[8], second[4], second[8]]
    if (!tips.every(finitePoint)) return null

    // Full skeletons can refine the shape. The four tips alone select a region.
    const a = readPalm(first, aspect, worldHands?.[0], handedness?.[0]?.[0])
    const b = readPalm(second, aspect, worldHands?.[1], handedness?.[1]?.[0])
    if (a && b) {
      const open = openPalmFrame(a, b, aspect)
      if (open) return open

      const pairs = [0, 1].flatMap(i => [2, 3].map(j => ({
        i, j, gap: Math.hypot((tips[i].x - tips[j].x) * aspect, tips[i].y - tips[j].y),
      })))
      const closest = pairs.reduce((best, pair) => pair.gap < best.gap ? pair : best)
      if (closest.gap <= (previouslyJoined ? 0.47 : 0.32) * Math.min(a.palm, b.palm)) {
        const { i, j } = closest
        const shared = { x: (tips[i].x + tips[j].x) / 2, y: (tips[i].y + tips[j].y) / 2 }
        const otherTips = tips.filter((_, index) => index !== i && index !== j)
        const triangle = calculateROI([shared, ...otherTips])
        if (triangle) {
          this.joinedTips = true
          return triangle
        }
      }
      if (isTwisted(a, b, previouslyTwisted)) {
        const crossed = calculateHourglass([first[4], second[4], first[8], second[8]])
        if (crossed) {
          this.twisted = true
          return crossed
        }
      }
    }
    return calculateROI(tips) ?? fingertipBounds(tips)
  }
}
