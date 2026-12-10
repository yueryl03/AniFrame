import { cp, mkdir } from 'node:fs/promises'

// Serve the runtime paired with the installed JS package from our own origin.
const target = new URL('../public/vision/wasm/', import.meta.url)
await mkdir(target, { recursive: true })
await cp(new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url), target, { recursive: true })
