import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadAnimeModel } from '../src/effects/animeModel'
import { cyberpunk, pixelArt } from '../src/effects/filterPixels'
import { animeRGB, animeRGBA } from '../src/effects/styleFrames'

afterEach(() => vi.unstubAllGlobals())

describe('camera styles', () => {
  it('holds the pixel palette and dither pattern in source space as a crop moves', () => {
    const width = 62, height = 5
    const full = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i * 31) % 256)
    const left = 11, top = 2
    const row = full.slice((width * top + left) * 4, (width * top + left + 20) * 4)
    pixelArt(full, width, 0, 0)
    pixelArt(row, 20, left, top)
    expect(row).toEqual(full.slice((width * top + left) * 4, (width * top + left + 20) * 4))
    const palette = new Set<number>()
    for (let i = 0; i < full.length; i += 4) palette.add((full[i] << 16) + (full[i + 1] << 8) + full[i + 2])
    expect(palette.size).toBeLessThanOrEqual(24)
    expect(palette.size).toBeGreaterThan(4)
  })
  it('adds directional rim light at a boundary and preserves flat areas and alpha', () => {
    const pixels = Uint8ClampedArray.from([40,40,40,255, 40,40,40,255, 220,220,220,255, 220,220,220,255])
    cyberpunk(pixels, 4, new Uint8Array(10))
    expect(pixels[4]).toBeGreaterThan(pixels[0])
    expect(pixels[10]).toBeGreaterThan(pixels[14])
    expect([pixels[3], pixels[7], pixels[11], pixels[15]]).toEqual([255,255,255,255])
  })
  it('normalises interleaved anime RGB and round-trips colour channels', () => {
    const source = new Uint8ClampedArray([0,64,255,127, 89,192,12,0])
    const tensor = animeRGB(source)
    expect(tensor[0]).toBe(-1)
    expect(tensor[2]).toBe(1)
    expect([...animeRGBA(tensor)]).toEqual([0,64,255,255, 89,192,12,255])
  })
  it('rejects damaged anime weights before writing to the browser cache', async () => {
    const put = vi.fn()
    vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, put }) })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))))
    await expect(loadAnimeModel('https://example.org/')).rejects.toThrow('checksum')
    expect(put).not.toHaveBeenCalled()
  })
})
