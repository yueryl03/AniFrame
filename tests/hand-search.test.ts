import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { HandSearch } from '../src/tracking/HandSearch'

type Detection = Pick<HandLandmarkerResult, 'landmarks' | 'worldLandmarks' | 'handedness'>
const empty: Detection = { landmarks: [], worldLandmarks: [], handedness: [] }

function observation(x: number, y: number): Detection {
  const hand = Array.from({ length: 21 }, (_, i) => ({ x, y: y - .007 * i, z: -.1, visibility: 1 }))
  const label = x < .5 ? 'Left' : 'Right'
  return { landmarks: [hand], worldLandmarks: [hand.map(p => ({ ...p, x: p.x / 10 }))],
    handedness: [[{ categoryName: label, displayName: label, index: 0, score: .98 }]] }
}

function setup(width = 960, height = 480) {
  const drawImage = vi.fn()
  const crop = { width: 0, height: 0, getContext: () => ({ drawImage }) }
  vi.stubGlobal('document', { createElement: () => crop })
  const frame = { width, height } as HTMLCanvasElement
  const search = new HandSearch()
  const infer = vi.fn((_frame: HTMLCanvasElement, _timestamp: number): Detection => empty)
  const detect = (time: number) => search.detect(frame, time, infer)
  detect(0)
  return { detect, infer, drawImage, frame }
}

afterEach(() => vi.unstubAllGlobals())

describe('local hand reacquisition', () => {
  it('searches on successive frames and maps both observations back into the original image', () => {
    const { detect, infer, drawImage, frame } = setup()
    detect(310)
    const left = observation(.4, .55), right = observation(.6, .55)
    infer.mockReturnValueOnce(left).mockReturnValueOnce(right)
    detect(350)
    const result = detect(390)
    expect(infer).toHaveBeenCalledTimes(4)
    expect(drawImage).toHaveBeenCalledWith(frame, 432, 0, 528, 480, 0, 0, 528, 480)
    expect(result.landmarks).toHaveLength(2)
    expect(result.landmarks[0][0].x).toBeCloseTo((432 + .6 * 528) / 960)
    expect(result.landmarks[1][0].x).toBeCloseTo(.4 * 528 / 960)
    expect(result.landmarks[0][0].z).toBeCloseTo(-.1 * 528 / 960)
    expect(result.worldLandmarks).toEqual([right.worldLandmarks[0], left.worldLandmarks[0]])
    expect(result.handedness).toEqual([right.handedness[0], left.handedness[0]])
  })
  it('deduplicates the same hand seen in the overlap and expires missed observations', () => {
    const { detect, infer } = setup()
    detect(310)
    infer.mockReturnValueOnce(observation(480 / 528, .5)).mockReturnValueOnce(observation(48 / 528, .5))
    detect(345)
    expect(detect(380).landmarks).toHaveLength(1)
    expect(detect(415).landmarks).toHaveLength(1)
    expect(detect(450).landmarks).toHaveLength(0)
  })
  it('discards old observations after a pause or sensor rotation', () => {
    const { detect, infer, frame } = setup()
    detect(310)
    infer.mockReturnValueOnce(observation(.4, .5))
    detect(340)
    expect(detect(550).landmarks).toHaveLength(0)
    infer.mockReturnValueOnce(observation(.4, .5))
    detect(580)
    frame.width = 480
    frame.height = 960
    expect(detect(615).landmarks).toHaveLength(0)
    expect(infer).toHaveBeenLastCalledWith(frame, 615)
  })
  it('keeps full-frame detections while both hands remain visible', () => {
    const { detect, infer, drawImage } = setup()
    const a = observation(.3, .5), b = observation(.7, .5)
    infer.mockReturnValue({ landmarks: [...a.landmarks, ...b.landmarks], worldLandmarks: [...a.worldLandmarks, ...b.worldLandmarks], handedness: [...a.handedness, ...b.handedness] })
    for (const t of [100, 400, 720, 1050]) expect(detect(t).landmarks).toHaveLength(2)
    expect(drawImage).not.toHaveBeenCalled()
  })
  it('starts with the known hand and maps vertical windows on a portrait sensor', () => {
    const { detect, infer, drawImage, frame } = setup(480, 960)
    infer.mockReturnValueOnce(observation(.5, .82)).mockReturnValueOnce(observation(.5, .6))
    detect(310)
    const result = detect(340)
    expect(drawImage).toHaveBeenCalledWith(frame, 0, 432, 480, 528, 0, 0, 480, 528)
    expect(result.landmarks[0][0].y).toBeCloseTo((432 + .6 * 528) / 960)
    expect(result.landmarks[0][0].z).toBeCloseTo(-.1)
  })
})
