import { afterEach, describe, expect, it, vi } from 'vitest'
import { NeuralStyleEffect } from '../src/effects/NeuralStyleEffect'
import { cropForStyle, inferenceSize, opaqueRGBA, planarRGB, type StyleReply } from '../src/effects/styleFrames'
import type { ROI } from '../src/tracking/types'

const roi: ROI = { x: .1, y: .2, width: .3, height: .4, shape: 'triangle', vertices: [{ x: .1, y: .6 }, { x: .25, y: .2 }, { x: .4, y: .6 }] }
const original = { width: 800, height: 600 } as HTMLCanvasElement
const settings = { colour: '#AE79EE', opacity: .65 }

function harness() {
  const ctx = { drawImage: vi.fn(), putImageData: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray(16) }) }
  const post = vi.fn()
  const terminate = vi.fn()
  let worker: FakeWorker
  class FakeWorker {
    onmessage?: ({ data }: { data: StyleReply }) => void
    postMessage = post
    terminate = terminate
    constructor() { worker = this }
  }
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('document', { baseURI: 'https://example.org/', createElement: () => ({ getContext: () => ctx }) })
  vi.stubGlobal('ImageData', class {})
  const dest = { drawImage: vi.fn(), globalAlpha: 1 }
  const effect = new NeuralStyleEffect('candy')
  const apply = (now: number, region = roi) => effect.apply(original, region, dest as unknown as CanvasRenderingContext2D, settings, now)
  const reply = (data: StyleReply) => worker.onmessage?.({ data })
  apply(10)
  reply({ type: 'ready', backend: 'WASM' })
  apply(30)
  const finish = () => reply({ type: 'result', width: 2, height: 2, pixels: new ArrayBuffer(16), duration: 30 })
  return { effect, dest, post, terminate, apply, finish }
}
afterEach(() => vi.unstubAllGlobals())

describe('neural style frames', () => {
  it('converts unscaled RGB between canvas RGBA and model planes and clamps output', () => {
    const pixels = new Uint8ClampedArray([1, 2, 3, 120, 11, 12, 13, 0])
    expect([...planarRGB(pixels)]).toEqual([1, 11, 2, 12, 3, 13])
    expect([...opaqueRGBA(new Float32Array([-4, 11, 2, 300, 3, 13]))]).toEqual([0, 2, 3, 255, 11, 255, 13, 255])
  })
  it('limits the sample to the source image and bounds variable model dimensions', () => {
    expect(cropForStyle({ ...roi, x: 0, y: .75, width: 1, height: .25 }, 320, 160)).toEqual({ x: 0, y: 117, width: 320, height: 43 })
    expect(inferenceSize(480, 240, 128)).toEqual({ width: 128, height: 64 })
    expect(inferenceSize(240, 480, 128)).toEqual({ width: 64, height: 128 })
    expect(inferenceSize(5, 9, 128)).toEqual({ width: 16, height: 16 })
  })
  it('queues just one inference and blends the returned image at its captured location', () => {
    const { effect, dest, post, terminate, apply, finish } = harness()
    apply(45)
    expect(post.mock.calls.map(([m]) => m.type)).toEqual(['load', 'frame'])
    expect(dest.drawImage).not.toHaveBeenCalled()
    finish()
    apply(75)
    const crop = cropForStyle(roi, original.width, original.height)
    expect(dest.drawImage).toHaveBeenCalledWith(expect.anything(), crop.x, crop.y, crop.width, crop.height)
    expect(dest.globalAlpha).toBe(.65)
    effect.dispose()
    expect(terminate).toHaveBeenCalledOnce()
  })
  it('discards a pending result after release and rejects old, displaced or differently shaped snapshots', () => {
    const { effect, dest, apply, finish } = harness()
    effect.reset()
    finish()
    apply(100)
    expect(dest.drawImage).not.toHaveBeenCalled()
    finish()
    apply(120, { ...roi, shape: 'hourglass' })
    apply(160, { ...roi, x: .7 })
    apply(600)
    expect(dest.drawImage).not.toHaveBeenCalled()
  })
})
