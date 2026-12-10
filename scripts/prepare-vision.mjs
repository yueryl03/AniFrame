import { cp, mkdir } from 'node:fs/promises'

// Serve the runtime paired with the installed JS package from our own origin.
const target = new URL('../public/vision/wasm/', import.meta.url)
await mkdir(target, { recursive: true })
await cp(new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url), target, { recursive: true })

const ortTarget = new URL('../public/vision/ort/', import.meta.url)
await mkdir(ortTarget, { recursive: true })
for (const ext of ['mjs', 'wasm']) {
  const file = 'ort-wasm-simd-threaded.jsep.' + ext
  await cp(new URL('../node_modules/onnxruntime-web/dist/' + file, import.meta.url), new URL(file, ortTarget))
}
