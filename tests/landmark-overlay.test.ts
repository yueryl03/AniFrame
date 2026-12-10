import { describe, expect, it, vi } from 'vitest'
import { drawHandLandmarks } from '../src/rendering/HandLandmarks'

function surface() {
  return {
    canvas: { width: 1280, height: 720, clientWidth: 640, clientHeight: 480 },
    save: vi.fn(), restore: vi.fn(), scale: vi.fn(), beginPath: vi.fn(),
    moveTo: vi.fn(), lineTo: vi.fn(), fill: vi.fn(), stroke: vi.fn(),
    fillText: vi.fn(), fillRect: vi.fn(), arc: vi.fn(),
  }
}
const hand = Array.from({ length: 21 }, (_, i) => ({ x: .18 + (i % 4) * .035, y: .23 + Math.floor(i / 4) * .045 }))

describe('numbered hand overlay', () => {
  it('draws 21 IDs per hand even without an active region', () => {
    const ctx = surface()
    drawHandLandmarks(ctx as unknown as CanvasRenderingContext2D, [hand, hand.map(p => ({ ...p, x: p.x + .4 }))], false)
    const ids = ctx.fillText.mock.calls.map(([id]) => id)
    expect(ids).toHaveLength(42)
    for (let i = 0; i < 21; i++) expect(ids.filter(id => id === String(i).padStart(2, '0'))).toHaveLength(2)
  })
  it('mirrors joint positions and keeps label placement within the letterboxed image', () => {
    const ctx = surface()
    drawHandLandmarks(ctx as unknown as CanvasRenderingContext2D, [hand], true)
    expect(ctx.scale).toHaveBeenCalledWith(2, 2)
    expect(ctx.arc.mock.calls[0][0]).toBeCloseTo((1 - hand[0].x) * 640)
    expect(ctx.arc.mock.calls[0][1]).toBeCloseTo(hand[0].y * 360)
    for (const [, x, y] of ctx.fillText.mock.calls) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(640)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(360)
    }
  })
})
