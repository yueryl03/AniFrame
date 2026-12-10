import type { ROI } from '../tracking/types'
import type { StyleMode } from './EffectProcessor'

export type StyleBackend = 'WebGPU' | 'WASM'
export type StyleRequest =
  | { type: 'load'; mode: StyleMode; base: string }
  | { type: 'frame'; width: number; height: number; pixels: ArrayBuffer }
export type StyleReply =
  | { type: 'ready'; backend: StyleBackend }
  | { type: 'result'; width: number; height: number; pixels: ArrayBuffer; duration: number }
  | { type: 'error'; message: string; download?: boolean }

export function cropForStyle(roi: ROI, width: number, height: number) {
  // A small margin supplies context to the convolution and covers normal hand jitter.
  const x = Math.max(0, Math.floor((roi.x - roi.width * .06) * width))
  const y = Math.max(0, Math.floor((roi.y - roi.height * .06) * height))
  const right = Math.min(width, Math.ceil((roi.x + roi.width * 1.06) * width))
  const bottom = Math.min(height, Math.ceil((roi.y + roi.height * 1.06) * height))
  return { x, y, width: right - x, height: bottom - y }
}

export function inferenceSize(width: number, height: number, longEdge: number) {
  const scale = Math.min(1, longEdge / Math.max(width, height))
  // Two strided convolutions need multiples of four. Bucketing to eight
  // also reuses GPU kernels as the gesture changes size.
  const dimension = (value: number) => Math.max(16, Math.round(value * scale / 8) * 8)
  return { width: dimension(width), height: dimension(height) }
}

export function planarRGB(bytes: Uint8ClampedArray) {
  const size = bytes.length / 4
  const tensor = new Float32Array(size * 3)
  for (let i = 0; i < size; i++) {
    tensor[i] = bytes[i * 4]
    tensor[size + i] = bytes[i * 4 + 1]
    tensor[2 * size + i] = bytes[i * 4 + 2]
  }
  return tensor
}

export function opaqueRGBA(tensor: Float32Array) {
  const size = tensor.length / 3
  const bytes = new Uint8ClampedArray(size * 4)
  for (let i = 0; i < size; i++) {
    bytes[i * 4] = tensor[i]
    bytes[i * 4 + 1] = tensor[size + i]
    bytes[i * 4 + 2] = tensor[2 * size + i]
    bytes[i * 4 + 3] = 255
  }
  return bytes
}

// The official AnimeGAN graph uses NHWC RGB in [-1, 1] for input and output.
export function animeRGB(bytes: Uint8ClampedArray) {
  const tensor = new Float32Array(bytes.length / 4 * 3)
  for (let src = 0, dst = 0; src < bytes.length; src += 4, dst += 3) {
    for (let c = 0; c < 3; c++) tensor[dst + c] = bytes[src + c] / 127.5 - 1
  }
  return tensor
}

export function animeRGBA(tensor: Float32Array) {
  const bytes = new Uint8ClampedArray(tensor.length / 3 * 4)
  for (let src = 0, dst = 0; src < tensor.length; src += 3, dst += 4) {
    for (let c = 0; c < 3; c++) bytes[dst + c] = (tensor[src + c] + 1) * 127.5
    bytes[dst + 3] = 255
  }
  return bytes
}
