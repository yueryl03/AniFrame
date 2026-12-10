import { readFile } from 'node:fs/promises'
import { env, InferenceSession, Tensor } from 'onnxruntime-web'
import { expect, it } from 'vitest'
import { opaqueRGBA } from '../src/effects/styleFrames'

it('runs both bundled networks on a changing, non-square image using the WASM backend', async () => {
  env.wasm.numThreads = 1
  const width = 48, height = 32
  const styles: Uint8ClampedArray[] = []
  for (const name of ['mosaic', 'candy']) {
    const model = await readFile(new URL('../public/models/' + name + '.onnx', import.meta.url))
    const session = await InferenceSession.create(model, { executionProviders: ['wasm'], logSeverityLevel: 3 })
    try {
      const frames: Uint8ClampedArray[] = []
      for (const shift of [0, 41]) {
        const input = Float32Array.from({ length: width * height * 3 }, (_, i) => (i * 7 + shift) % 255)
        const tensor = new Tensor('float32', input, [1, 3, height, width])
        try {
          const outputs = await session.run({ [session.inputNames[0]]: tensor })
          const image = outputs[session.outputNames[0]]
          try {
            expect(image.dims).toEqual([1, 3, height, width])
            const pixels = opaqueRGBA(image.data as Float32Array)
            expect(new Set(pixels).size).toBeGreaterThan(60)
            frames.push(pixels)
          } finally { image.dispose() }
        } finally { tensor.dispose() }
      }
      expect(frames[0].some((value, i) => Math.abs(frames[1][i] - value) > 20)).toBe(true)
      styles.push(frames[0])
    } finally { await session.release() }
  }
  expect(styles[0].some((value, i) => Math.abs(styles[1][i] - value) > 40)).toBe(true)
}, 20000)
