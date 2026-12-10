import { describe, expect, it, vi } from 'vitest'
import { RainbowEffect } from '../src/effects/RainbowEffect'
import { calculateROI } from '../src/tracking/polygon'

const roi = calculateROI([{ x: .25, y: .25 }, { x: .75, y: .25 }, { x: .75, y: .75 }])!
const source = { width: 640, height: 480 } as HTMLCanvasElement

function paint(time: number, opacity = .5) {
  const gradient = { addColorStop: vi.fn() }
  const ctx = { fillStyle: '', globalAlpha: 1, fillRect: vi.fn(), createLinearGradient: vi.fn(() => gradient) }
  new RainbowEffect().apply(source, roi, ctx as unknown as CanvasRenderingContext2D, { colour: '#AE79EE', opacity }, time)
  return { ctx, stops: gradient.addColorStop.mock.calls }
}

describe('animated rainbow fill', () => {
  it('moves through a seamless cycle even for a stationary region', () => {
    const start = paint(0).stops
    expect(paint(1500).stops).not.toEqual(start)
    expect(paint(6000).stops).toEqual(start)
    expect(new Set(start.map(stop => stop[1])).size).toBeGreaterThan(2)
  })
  it('uses the region bounds and respects opacity', () => {
    const { ctx } = paint(0, .45)
    expect(ctx.createLinearGradient).toHaveBeenCalledWith(160, 360, 480, 120)
    expect(ctx.fillRect).toHaveBeenCalledWith(160, 120, 320, 240)
    expect(ctx.globalAlpha).toBe(.45)
    expect(paint(0, 0).ctx.globalAlpha).toBe(0)
  })
})
