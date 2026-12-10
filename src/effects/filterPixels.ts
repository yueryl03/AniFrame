// A limited game-art palette with a warm and cool ramp at each brightness.
const palette = [
  0x181528, 0x302640, 0x393363, 0x284464, 0x24605c, 0x4c3c45,
  0x77505a, 0x874779, 0x5c568e, 0x426dab, 0x47959c, 0x518368,
  0x8c985f, 0xaa7959, 0xcb8a81, 0xcc6f9c, 0x9c8abd, 0x74a7cf,
  0x7fc3ac, 0xacc67c, 0xe1b27d, 0xf1c6b4, 0xd3bcdf, 0xefe8cd,
]
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
let colourCube: Uint32Array | undefined

function buildColourCube() {
  const cube = new Uint32Array(4096)
  for (let i = 0; i < cube.length; i++) {
    const red = (i >> 8) * 17, green = ((i >> 4) & 15) * 17, blue = (i & 15) * 17
    let best = Infinity
    for (const colour of palette) {
      const r = red - (colour >> 16), g = green - ((colour >> 8) & 255), b = blue - (colour & 255)
      const distance = 3 * r * r + 5 * g * g + 2 * b * b
      if (distance < best) { best = distance; cube[i] = colour }
    }
  }
  return cube
}

export function pixelArt(data: Uint8ClampedArray, width: number, left: number, top: number) {
  const cube = colourCube ??= buildColourCube()
  for (let p = 0; p < data.length; p += 4) {
    const i = p / 4, x = left + i % width, y = top + Math.floor(i / width)
    const d = (bayer[(y & 3) * 4 + (x & 3)] - 7.5) * 1.6
    const r = Math.max(0, Math.min(15, Math.round((data[p] + d) / 17)))
    const g = Math.max(0, Math.min(15, Math.round((data[p + 1] + d) / 17)))
    const b = Math.max(0, Math.min(15, Math.round((data[p + 2] + d) / 17)))
    const colour = cube[(r << 8) | (g << 4) | b]
    data[p] = colour >> 16
    data[p + 1] = (colour >> 8) & 255
    data[p + 2] = colour & 255
  }
}

export function cyberpunk(data: Uint8ClampedArray, width: number, luma: Uint8Array) {
  const count = data.length / 4
  for (let i = 0; i < count; i++) {
    const p = i * 4
    luma[i] = (54 * data[p] + 183 * data[p + 1] + 19 * data[p + 2]) >> 8
  }
  for (let i = 0; i < count; i++) {
    const p = i * 4, x = i % width
    const dx = luma[x === width - 1 ? i : i + 1] - luma[x === 0 ? i : i - 1]
    const dy = luma[i + width < count ? i + width : i] - luma[i >= width ? i - width : i]
    const edge = Math.min(1, Math.max(0, (Math.abs(dx) + Math.abs(dy) - 16) / 105))
    const light = luma[i] / 255
    const tone = light * (.45 + .55 * light)
    const warm = Math.max(0, Math.min(1, .34 + (data[p] - data[p + 2]) / 120))
    const highlight = Math.max(0, (light - .8) * 5)
    // Opposite sides of an edge catch different neon lights.
    const pinkRim = edge * (dx + dy < 0 ? .20 : 1)
    const cyanRim = edge * (dx + dy < 0 ? 1 : .20)
    data[p] = 12 + tone * (29 + 212 * warm) + 92 * highlight + 131 * pinkRim
    data[p + 1] = 5 + tone * (178 - 121 * warm) + 59 * highlight + 122 * cyanRim
    data[p + 2] = 31 + light * 177 + edge * 94
  }
}
