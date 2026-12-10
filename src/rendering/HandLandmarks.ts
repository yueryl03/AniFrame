import type { Hand, Point } from '../tracking/types'

const chains = [
  [0, 5, 9, 13, 17, 0], [0, 1, 2, 3, 4], [5, 6, 7, 8],
  [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20],
]
const colours = ['#b4e1ec', '#ffc681', '#65f5de', '#86c3ff', '#cca3ff', '#ffa9d7']
const labelOrder = [4, 8, 12, 16, 20, 0, 3, 7, 11, 15, 19, 2, 6, 10, 14, 18, 1, 5, 9, 13, 17]
const chipWidth = 19, chipHeight = 13

interface Box extends Point { w: number; h: number }
function overlap(a: Box, b: Box) {
  return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
}

// Prefer a label just outside its joint, then look farther afield for curled
// fingers. Include both hands in the same layout to keep overlapping IDs legible.
function placeLabel(p: Point, centre: Point, width: number, height: number, occupied: Box[]) {
  const outward = Math.atan2(p.y - centre.y, p.x - centre.x)
  let bestCost = Infinity
  let best: Box = { x: 0, y: 0, w: chipWidth, h: chipHeight }
  for (const radius of [17, 29, 44, 60, 78]) {
    for (const offset of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const angle = outward + offset * Math.PI / 4
      const box = {
        x: Math.max(1, Math.min(width - chipWidth - 1, p.x + radius * Math.cos(angle) - chipWidth / 2)),
        y: Math.max(1, Math.min(height - chipHeight - 1, p.y + radius * Math.sin(angle) - chipHeight / 2)),
        w: chipWidth, h: chipHeight,
      }
      let cost = 0
      for (const other of occupied) {
        cost += overlap(box, other)
        if (cost >= bestCost) break
      }
      if (cost === 0) return box
      if (cost < bestCost) { bestCost = cost; best = box }
    }
  }
  return best
}

export function drawHandLandmarks(ctx: CanvasRenderingContext2D, hands: readonly Hand[], mirrored: boolean) {
  if (!hands.length) return
  const { width, height, clientWidth, clientHeight } = ctx.canvas
  // Work in displayed CSS pixels so labels stay upright and readable through
  // letterboxing, fullscreen, camera resolution changes and front-camera mirroring.
  const scale = clientWidth && clientHeight ? Math.min(clientWidth / width, clientHeight / height) : 1
  const w = width * scale, h = height * scale
  const projected = hands.filter(hand => hand.length === 21 && labelOrder.every(i => Number.isFinite(hand[i]?.x) && Number.isFinite(hand[i]?.y)))
    .map(hand => hand.map(p => ({ x: (mirrored ? 1 - p.x : p.x) * w, y: p.y * h })))
    .sort((a, b) => a[0].x - b[0].x)
  const occupied: Box[] = projected.flatMap(hand => hand.map(p => ({ x: p.x - 4, y: p.y - 4, w: 8, h: 8 })))
  ctx.save()
  ctx.scale(1 / scale, 1 / scale)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.font = '600 10px ui-monospace, Menlo, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (const hand of projected) {
    chains.forEach((chain, digit) => {
      ctx.beginPath()
      ctx.moveTo(hand[chain[0]].x, hand[chain[0]].y)
      for (const index of chain.slice(1)) ctx.lineTo(hand[index].x, hand[index].y)
      if (digit === 0) {
        ctx.fillStyle = 'rgba(65, 226, 215, .11)'
        ctx.fill()
      }
      ctx.strokeStyle = 'rgba(3, 16, 26, .75)'
      ctx.lineWidth = 3.2
      ctx.stroke()
      ctx.strokeStyle = colours[digit]
      ctx.lineWidth = 1.3
      ctx.stroke()
    })
    hand.forEach((p, i) => {
      const colour = colours[Math.ceil(i / 4)]
      const tip = i > 0 && i % 4 === 0
      ctx.beginPath()
      ctx.arc(p.x, p.y, tip ? 4 : 2.7, 0, 2 * Math.PI)
      ctx.fillStyle = '#101b29'
      ctx.fill()
      ctx.strokeStyle = colour
      ctx.lineWidth = 1.5
      ctx.stroke()
      if (tip || i === 0) {
        ctx.fillStyle = colour
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2)
        for (const sign of [-1, 1]) {
          ctx.fillRect(p.x + sign * 7 - 1, p.y - .5, 2, 1)
          ctx.fillRect(p.x - .5, p.y + sign * 7 - 1, 1, 2)
        }
      }
    })
  }

  for (const hand of projected) {
    const centre = { x: (hand[0].x + hand[9].x) / 2, y: (hand[0].y + hand[9].y) / 2 }
    const labels = labelOrder.map(i => {
      const box = placeLabel(hand[i], centre, w, h, occupied)
      occupied.push({ x: box.x - 1, y: box.y - 1, w: box.w + 2, h: box.h + 2 })
      return { i, box }
    })
    for (const { i, box } of labels) {
      const p = hand[i]
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(Math.max(box.x, Math.min(p.x, box.x + box.w)), Math.max(box.y, Math.min(p.y, box.y + box.h)))
      ctx.strokeStyle = 'rgba(194, 234, 246, .64)'
      ctx.lineWidth = .7
      ctx.stroke()
    }
    for (const { i, box } of labels) {
      const colour = colours[Math.ceil(i / 4)]
      ctx.fillStyle = 'rgba(6, 18, 30, .88)'
      ctx.fillRect(box.x, box.y, box.w, box.h)
      ctx.fillStyle = colour
      ctx.fillRect(box.x, box.y + 2, 1.5, box.h - 4)
      ctx.fillText(String(i).padStart(2, '0'), box.x + box.w / 2 + .5, box.y + box.h / 2 + .2)
    }
  }
  ctx.restore()
}
