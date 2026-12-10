import { env, InferenceSession, Tensor } from 'onnxruntime-web/webgpu'
import { animeRGB, animeRGBA, opaqueRGBA, planarRGB, type StyleRequest, type StyleReply, type StyleBackend } from './styleFrames'
import { loadAnimeModel } from './animeModel'

let session: InferenceSession
let modelURL: string
let animeWeights: Uint8Array | undefined
let backend: StyleBackend
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<StyleRequest>) => void) | null
  postMessage(message: StyleReply, transfers?: Transferable[]): void
}

async function open(backend: StyleBackend) {
  const options: InferenceSession.SessionOptions = {
    executionProviders: backend === 'WebGPU' ? ['webgpu', 'wasm'] : ['wasm'],
    logSeverityLevel: 3,
  }
  return animeWeights ? InferenceSession.create(animeWeights, options) : InferenceSession.create(modelURL, options)
}

worker.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      env.wasm.numThreads = 1
      env.wasm.wasmPaths = new URL('vision/ort/', data.base).href
      env.logLevel = 'error'
      modelURL = new URL('models/' + data.mode + '.onnx', data.base).href
      if (data.mode === 'anime') {
        try { animeWeights = await loadAnimeModel(data.base) }
        catch (error) {
          worker.postMessage({ type: 'error', download: true, message: String(error) })
          return
        }
      }
      backend = 'WASM'
      const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
      if (await gpu?.requestAdapter().catch(() => null)) {
        backend = 'WebGPU'
        try { session = await open(backend) }
        catch { backend = 'WASM' }
      }
      if (backend === 'WASM') session = await open(backend)
      worker.postMessage({ type: 'ready', backend })
      return
    }
    const start = performance.now()
    const bytes = new Uint8ClampedArray(data.pixels)
    const tensor = animeWeights
      ? new Tensor('float32', animeRGB(bytes), [1, data.height, data.width, 3])
      : new Tensor('float32', planarRGB(bytes), [1, 3, data.height, data.width])
    try {
      let outputs: InferenceSession.ReturnType
      try { outputs = await session.run({ [session.inputNames[0]]: tensor }) }
      catch (error) {
        if (backend !== 'WebGPU') throw error
        await session.release()
        backend = 'WASM'
        session = await open(backend)
        // GPU kernel support varies by browser. Resume at the CPU input size.
        worker.postMessage({ type: 'ready', backend })
        return
      }
      const output = outputs[session.outputNames[0]]
      try {
        const rgb = output.data as Float32Array
        const pixels = (animeWeights ? animeRGBA(rgb) : opaqueRGBA(rgb)).buffer
        const height = output.dims[animeWeights ? 1 : 2], width = output.dims[animeWeights ? 2 : 3]
        worker.postMessage({ type: 'result', width, height, pixels, duration: performance.now() - start }, [pixels])
      } finally { output.dispose() }
    } finally { tensor.dispose() }
  } catch (error) {
    worker.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
