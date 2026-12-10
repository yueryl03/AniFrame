import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { CameraSession, idleTelemetry, type DisplaySettings } from './CameraSession'
import { cameraError, type CameraChoice, type Facing } from './CameraService'
import { SolidColorEffect } from '../effects/SolidColorEffect'
import { RainbowEffect } from '../effects/RainbowEffect'
import { NeuralStyleEffect } from '../effects/NeuralStyleEffect'
import { CameraFilter } from '../effects/CameraFilter'
import type { FillMode } from '../effects/EffectProcessor'

function createProcessor(mode: FillMode) {
  if (mode === 'solid') return new SolidColorEffect()
  if (mode === 'rainbow') return new RainbowEffect()
  if (mode === 'cyberpunk' || mode === 'pixel') return new CameraFilter(mode)
  return new NeuralStyleEffect(mode)
}

export function useCamera(canvas: RefObject<HTMLCanvasElement | null>, effect: Omit<DisplaySettings, 'mirrored'>, mode: FillMode = 'solid') {
  const session = useRef<CameraSession | null>(null)
  useEffect(() => { session.current?.setEffect(createProcessor(mode)) }, [mode])
  const [state, setState] = useState<'off' | 'preparing' | 'starting' | 'live'>('off')
  const [error, setError] = useState('')
  const [telemetry, setTelemetry] = useState(idleTelemetry)
  const [facing, setFacing] = useState<Facing>('user')
  const [mirrored, setMirrored] = useState(true)
  const [singleCamera, setSingleCamera] = useState(false)
  const opts = useRef<DisplaySettings>({ ...effect, mirrored })
  useEffect(() => { opts.current = { ...effect, mirrored } }, [effect, mirrored])
  const preferred = useRef<CameraChoice>({ facing: 'user' })

  const stop = useCallback(() => {
    const current = session.current
    session.current = null
    current?.close()
    setState('off')
    setTelemetry(idleTelemetry)
    setError('')
    setSingleCamera(false)
  }, [])

  useEffect(() => {
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      const current = session.current
      session.current = null
      current?.close()
    }
  }, [stop])

  async function start(choice = preferred.current) {
    stop()
    if (!canvas.current) return
    setState('preparing')
    setTelemetry({ ...idleTelemetry, tracking: 'loading' })
    try {
      const next = new CameraSession(canvas.current, createProcessor(mode), () => opts.current, {
        openingCamera() {
          setState('starting')
          setTelemetry(idleTelemetry)
        },
        started(camera, styleStatus) {
          setState('live')
          setFacing(camera.facing)
          setMirrored(camera.facing === 'user')
          opts.current.mirrored = camera.facing === 'user'
          preferred.current = { facing: camera.facing, deviceId: camera.deviceId || undefined }
          setSingleCamera(camera.devices.length === 1)
          setTelemetry({ ...idleTelemetry, tracking: 'searching', styleStatus })
        },
        report: setTelemetry,
        trackingError() { setError('Hand tracking stopped. Stop and restart the camera to retry.') },
        failed(message) { stop(); setError(message) },
      })
      session.current = next
      try { await next.start(choice) }
      catch (error) {
        if (session.current === next) { stop(); setError(cameraError(error)) }
      }
    } catch (error) {
      stop()
      setError(cameraError(error))
    }
  }

  function switchCamera() {
    const nextFacing = facing === 'user' ? 'environment' : 'user'
    const camera = session.current?.camera
    let deviceId: string | undefined
    if (camera && camera.devices.length > 1) {
      const index = camera.devices.findIndex(d => d.deviceId === camera.deviceId)
      deviceId = camera.devices[(index + 1) % camera.devices.length].deviceId
    }
    preferred.current = { facing: nextFacing, deviceId }
    setFacing(nextFacing)
    setMirrored(nextFacing === 'user')
    if (state === 'live') void start(preferred.current)
    else setError('')
  }

  return { state, error, telemetry, facing, mirrored, singleCamera, start, stop, switchCamera, setMirrored }
}

export type CameraControls = ReturnType<typeof useCamera>
