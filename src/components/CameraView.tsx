import { useEffect, useRef, useState, type RefObject } from 'react'
import { Activity, AlertCircle, Camera, FlipHorizontal2, LoaderCircle, Maximize, Minimize, Scan, Square, SwitchCamera, X } from 'lucide-react'
import type { CameraControls } from '../camera/useCamera'
import { PixelCamera } from './PixelCamera'

const standby = {
  off: { title: 'Camera on standby', detail: 'Start your camera to enter the viewfinder.', badge: 'STANDBY' },
  preparing: { title: 'Loading models', detail: 'Your camera will open when the models are ready.', badge: 'LOADING' },
  starting: { title: 'Opening camera', detail: 'Allow camera access if prompted.', badge: 'CONNECTING' },
}

export function CameraView({ canvas, camera }: { canvas: RefObject<HTMLCanvasElement | null>; camera: CameraControls }) {
  const panel = useRef<HTMLElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const live = camera.state === 'live'
  const starting = camera.state === 'preparing' || camera.state === 'starting'
  const screen = camera.state === 'live' ? null : standby[camera.state]
  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === panel.current)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  useEffect(() => {
    if (!expanded) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', escape)
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', escape) }
  }, [expanded])
  async function toggleFullscreen() {
    if (expanded) { setExpanded(false); return }
    if (document.fullscreenElement) { await document.exitFullscreen(); return }
    try {
      if (!panel.current?.requestFullscreen) { setExpanded(true); return }
      await panel.current.requestFullscreen()
    } catch { setExpanded(true) }
  }
  const full = fullscreen || expanded
  return <section ref={panel} className={'panel viewfinder' + (expanded ? ' expanded' : '')} aria-label="Camera viewfinder">
    <div className="panel-header between">
      <h2><Scan className="section-icon" />Viewfinder</h2>
      <span className="fps mono"><Activity size={14}/>{camera.telemetry.fps} FPS</span>
    </div>
    <div className={'preview ' + (live ? 'is-live' : 'standby')}>
      <canvas ref={canvas} className={'live-canvas' + (live ? '' : ' concealed')} aria-label="Live camera image with gesture-selected effect" />
      {screen && <div className="standby-message" role="status">
        {starting ? <LoaderCircle className="standby-camera motion-safe:animate-spin" aria-hidden="true"/> : <PixelCamera className="standby-camera" detail/>}
        <h3>{screen.title}</h3>
        <p>{screen.detail}</p>
      </div>}
      <div className="frame-corners" aria-hidden="true"><i/><i/><i/><i/></div>
      <div className={'preview-status mono' + (live ? ' streaming' : '')}><span className="dot"/>{screen?.badge ?? 'LIVE'}</div>
      <button className="fullscreen-button" onClick={() => void toggleFullscreen()} title={full ? 'Exit fullscreen' : 'Fullscreen'} aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}>{full ? <Minimize size={17}/> : <Maximize size={17}/>}</button>
    </div>
    <div className="camera-actions">
      <button className="primary-button" onClick={() => camera.state === 'off' ? void camera.start() : camera.stop()}>
        {live ? <Square size={15}/> : starting ? <X size={16}/> : <Camera size={17}/>}
        {live ? 'Stop camera' : starting ? 'Cancel' : 'Start camera'}
      </button>
      <button className="secondary-button switch" disabled={starting || camera.singleCamera} title={camera.singleCamera ? 'Only one camera is available' : 'Switch camera'} onClick={camera.switchCamera}><SwitchCamera size={17}/><span>Switch camera</span></button>
      <span className="facing-label" title="Selected camera">{camera.facing === 'user' ? 'Front-facing' : 'Rear-facing'}</span>
      {live && <button aria-label="Mirror camera" title="Mirror camera" aria-pressed={camera.mirrored} className={'icon-button mirror' + (camera.mirrored ? ' selected' : '')} onClick={() => camera.setMirrored(!camera.mirrored)}><FlipHorizontal2 size={16}/></button>}
    </div>
    {camera.error && <div className="camera-error" role="alert"><AlertCircle size={16}/>{camera.error}</div>}
  </section>
}
