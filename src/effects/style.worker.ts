import { env, InferenceSession, Tensor } from 'onnxruntime-web/webgpu'
import { opaqueRGBA, planarRGB, type StyleRequest, type StyleReply, type StyleBackend } from './styleFrames'

let session: InferenceSession
let modelURL: string
let backend: StyleBackend
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<StyleRequest>) => void) | null
  postMessage(message: StyleReply, transfers?: Transferable[]): void
}

async function open(backend: StyleBackend) {
  return InferenceSession.create(modelURL, {
    executionProviders: backend === 'WebGPU' ? ['webgpu', 'wasm'] : ['wasm'],
    logSeverityLevel: 3,
  })
}

worker.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      env.wasm.numThreads = 1
      env.wasm.wasmPaths = new URL('vision/ort/', data.base).href
      env.logLevel = 'error'
      modelURL = new URL('models/' + data.mode + '.onnx', data.base).href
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
    const tensor = new Tensor('float32', planarRGB(new Uint8ClampedArray(data.pixels)), [1, 3, data.height, data.width])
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
        const pixels = opaqueRGBA(output.data as Float32Array).buffer
        worker.postMessage({ type: 'result', width: output.dims[3], height: output.dims[2], pixels, duration: performance.now() - start }, [pixels])
      } finally { output.dispose() }
    } finally { tensor.dispose() }
  } catch (error) {
    worker.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
