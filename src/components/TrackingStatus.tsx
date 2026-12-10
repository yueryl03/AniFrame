import { Focus, Hand, Radio, Scan } from 'lucide-react'
import type { Telemetry, Tracking } from '../camera/CameraSession'

const descriptions: Record<Tracking, string> = {
  idle: 'Waiting for camera', loading: 'Preparing models', searching: 'Waiting for gesture',
  holding: 'Hold your frame', framed: 'Frame detected', unavailable: 'Tracker unavailable',
}
export function TrackingStatus({ data }: { data: Telemetry }) {
  const active = data.tracking === 'framed'
  const gesture = data.tracking === 'searching'
    ? ['No hands in view', 'Show your other hand', 'Show both palms or form two Ls'][Math.min(data.hands, 2)]
    : descriptions[data.tracking]
  return <section className="panel tracking-panel" aria-label="Tracking status">
    <div className="tracking-cell tracking-title"><span className="radar-icon"><Radio size={22}/></span><div><h2>Tracking status</h2><div className={'tracking-state' + (active ? ' active' : '')}><i className="dot"/>{data.tracking === 'idle' ? 'Idle' : data.tracking === 'loading' ? 'Starting' : data.tracking === 'unavailable' ? 'Unavailable' : 'Running'}</div></div></div>
    <div className="tracking-cell"><span className="metric-label"><Hand size={13}/>Hands detected</span><div className="metric-value mono">{data.hands}<span className="quiet"> / 2</span></div></div>
    <div className="tracking-cell"><span className="metric-label"><Scan size={13}/>Framing gesture</span><div role="status" className={'metric-value' + (active ? ' active' : '')}>{gesture}</div></div>
    <div className="tracking-cell"><span className="metric-label"><Focus size={13}/>Selected region</span><div className="metric-value mono">{data.region}{active && ' px'}</div></div>
  </section>
}
