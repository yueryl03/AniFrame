import { useMemo, useRef, useState } from 'react'
import { BookOpen, LockKeyhole } from 'lucide-react'
import { CameraView } from './components/CameraView'
import { ControlPanel } from './components/ControlPanel'
import { GestureGuide } from './components/GestureGuide'
import { PixelCamera } from './components/PixelCamera'
import { TrackingStatus } from './components/TrackingStatus'
import { useCamera } from './camera/useCamera'

export default function App() {
  const [colour, setColour] = useState('#AE79EE')
  const [opacity, setOpacity] = useState(1)
  const [debug, setDebug] = useState(false)
  const [guide, setGuide] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const settings = useMemo(() => ({ colour, opacity, debug }), [colour, opacity, debug])
  const camera = useCamera(canvas, settings)
  return <>
    <header className="app-header"><div className="shell header-content">
      <div className="brand"><PixelCamera className="logo-mark"/><span>AniFrame</span><span className="phase mono">PHASE 01</span></div>
      <button className="guide-button" onClick={() => setGuide(true)}><BookOpen size={16}/>Gesture guide</button>
    </div></header>
    <main className="shell studio">
      <div className="workspace-intro"><div><h1>Camera studio</h1><p>Frame a region with your hands to apply a live colour effect.</p></div>
        <span className="local-status mono"><i className="dot"/>Local processing</span>
      </div>
      <div className="workspace-grid">
        <CameraView canvas={canvas} camera={camera}/>
        <ControlPanel {...settings} setColour={setColour} setOpacity={setOpacity} setDebug={setDebug}/>
      </div>
      <TrackingStatus data={camera.telemetry}/>
      <footer><span><LockKeyhole size={13}/>Camera frames stay on your device.</span><span className="mono">AniFrame <b>/</b> v0.1.0</span></footer>
    </main>
    {guide && <GestureGuide close={() => setGuide(false)}/>}
  </>
}
