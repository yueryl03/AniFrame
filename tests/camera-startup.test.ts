import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraService } from '../src/camera/CameraService'
import { CameraSession } from '../src/camera/CameraSession'
import { HandTrackingService } from '../src/tracking/HandTrackingService'
import type { EffectProcessor } from '../src/effects/EffectProcessor'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function setup(effect: EffectProcessor = { apply: vi.fn() }) {
  const tracker = deferred<HandTrackingService>()
  const model = { close: vi.fn() } as unknown as HandTrackingService
  vi.spyOn(HandTrackingService, 'create').mockReturnValue(tracker.promise)
  const open = vi.spyOn(CameraService.prototype, 'start').mockResolvedValue()
  const events = { started: vi.fn(), openingCamera: vi.fn(), report: vi.fn(), failed: vi.fn(), trackingError: vi.fn() }
  const session = new CameraSession(document.createElement('canvas'), effect,
    () => ({ debug: false, mirrored: false, colour: '#AE79EE', opacity: 1 }), events)
  const starting = session.start({ facing: 'user' })
  return { tracker, model, open, events, session, starting }
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({}), pause: vi.fn() }) })
  vi.stubGlobal('requestAnimationFrame', vi.fn())
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('model preparation before capture', () => {
  it('waits for both the tracker and the selected effect before opening the camera', async () => {
    const style = deferred<void>()
    const prepare = vi.fn(() => style.promise)
    const { open, events, tracker, model, starting } = setup({ apply: vi.fn(), prepare })
    expect(open).not.toHaveBeenCalled()
    tracker.resolve(model)
    await tracker.promise
    expect(prepare).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
    expect(events.openingCamera).not.toHaveBeenCalled()
    style.resolve()
    await starting
    expect(open).toHaveBeenCalledOnce()
    expect(events.started).toHaveBeenCalledOnce()
  })

  it('releases a tracker that finishes after cancellation without opening the camera', async () => {
    const { tracker, model, session, starting, open } = setup()
    session.close()
    tracker.resolve(model)
    await starting
    expect(model.close).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
  })

  it('disposes a loading effect and keeps the camera off after cancelling it', async () => {
    const style = deferred<void>()
    const dispose = vi.fn(() => style.reject(new Error('Cancelled')))
    const { tracker, model, session, starting, open } = setup({ apply: vi.fn(), prepare: () => style.promise, dispose })
    tracker.resolve(model)
    await tracker.promise
    session.close()
    await starting
    expect(dispose).toHaveBeenCalledOnce()
    expect(model.close).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
  })

  it('leaves capture off when the tracker or the selected style fails', async () => {
    const first = setup()
    first.tracker.reject(new Error('missing model'))
    await expect(first.starting).rejects.toThrow('hand tracker')
    expect(first.open).not.toHaveBeenCalled()
    first.session.close()
    const second = setup({ apply: vi.fn(), prepare: () => Promise.reject(new Error('Style unavailable')) })
    second.tracker.resolve(second.model)
    await expect(second.starting).rejects.toThrow('Style unavailable')
    expect(second.open).not.toHaveBeenCalled()
    second.session.close()
    expect(second.model.close).toHaveBeenCalledOnce()
  })

  it('waits for the replacement effect if the user switches during loading', async () => {
    const old = deferred<void>(), next = deferred<void>()
    const { tracker, model, session, starting, open } = setup({
      apply: vi.fn(), prepare: () => old.promise, dispose: () => old.reject(new Error('Replaced')),
    })
    tracker.resolve(model)
    await tracker.promise
    const prepare = vi.fn(() => next.promise)
    session.setEffect({ apply: vi.fn(), prepare })
    await old.promise.catch(() => {})
    expect(prepare).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
    next.resolve()
    await starting
    expect(open).toHaveBeenCalledOnce()
  })
})
