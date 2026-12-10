import type { Point, ROI } from './types'

function turn(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function hullEdge(points: readonly Point[]) {
  const edge: Point[] = []
  for (const p of points) {
    while (edge.length >= 2 && turn(edge[edge.length - 2], edge[edge.length - 1], p) <= 1e-10) edge.pop()
    edge.push(p)
  }
  return edge.slice(0, -1)
}

// Clip edges at their actual intersections. Clamping individual vertices would
// change the slope of a trapezoid crossing the edge of the camera image.
function clip(points: readonly Point[], axis: 'x' | 'y', boundary: 0 | 1) {
  const output: Point[] = []
  let previous = points[points.length - 1]
  for (const current of points) {
    const inside = boundary === 0 ? current[axis] >= 0 : current[axis] <= 1
    const wasInside = boundary === 0 ? previous[axis] >= 0 : previous[axis] <= 1
    if (inside !== wasInside) {
      const t = (boundary - previous[axis]) / (current[axis] - previous[axis])
      output.push({
        x: previous.x + t * (current.x - previous.x),
        y: previous.y + t * (current.y - previous.y),
        [axis]: boundary,
      })
    }
    if (inside) output.push(current)
    previous = current
  }
  return output
}

function measureRegion(vertices: Point[], faces: Point[][], shape: ROI['shape']): ROI | null {
  const visible = faces.map(face => {
    for (const axis of ['x', 'y'] as const) face = clip(clip(face, axis, 0), axis, 1)
    return face
  })
  const points = visible.flat()
  if (points.length < 3) return null
  const x = Math.min(...points.map(p => p.x))
  const y = Math.min(...points.map(p => p.y))
  const width = Math.max(...points.map(p => p.x)) - x
  const height = Math.max(...points.map(p => p.y)) - y
  const area = visible.reduce((total, face) => {
    const twiceArea = face.reduce((sum, p, i) => {
      const next = face[(i + 1) % face.length]
      return sum + p.x * next.y - p.y * next.x
    }, 0)
    return total + Math.abs(twiceArea) / 2
  }, 0)
  if (width < 0.045 || height < 0.045 || area < 0.0035) return null
  return { x, y, width, height, vertices, shape }
}

export function calculateROI(points: readonly Point[]): ROI | null {
  if (points.length < 3 || points.length > 4 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const vertices = [...hullEdge(sorted), ...hullEdge(sorted.reverse())]
  if (vertices.length < 3) return null
  return measureRegion(vertices, [vertices], vertices.length === 3 ? 'triangle' : 'quad')
}

/** Visible fallback when four detected tips make a line, a point or a sliver. */
export function fingertipBounds(tips: readonly Point[]): ROI {
  const span = (axis: 'x' | 'y') => {
    const values = tips.map(p => Math.min(1, Math.max(0, p[axis])))
    const min = Math.min(...values), max = Math.max(...values)
    const size = Math.max(0.07, max - min)
    const start = Math.min(1 - size, Math.max(0, (min + max - size) / 2))
    return { start, size }
  }
  const { start: x, size: width } = span('x')
  const { start: y, size: height } = span('y')
  const right = x + width, bottom = y + height
  return { shape: 'quad', x, y, width, height,
    vertices: [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }] }
}

/** Ordered endpoints of the thumb-to-thumb and index-to-index diagonals. */
export function calculateHourglass(points: readonly Point[]): ROI | null {
  if (points.length !== 4 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null
  const [a, b, c, d] = points
  const across = turn(a, b, c) - turn(a, b, d)
  if (Math.abs(across) < 1e-9) return null
  const t = -turn(c, d, a) / across
  const u = turn(a, b, c) / across
  // Both diagonals must actually cross, well away from their ends.
  if (Math.min(t, u) <= 0.08 || Math.max(t, u) >= 0.92) return null
  const waist = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  return measureRegion([a, b, c, d], [[waist, b, c], [waist, d, a]], 'hourglass')
}
