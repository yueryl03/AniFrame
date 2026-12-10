import type { CSSProperties } from 'react'
import { Check, Pipette, ScanLine, SlidersHorizontal } from 'lucide-react'

const colours = [
  ['Lavender', '#AE79EE'], ['Periwinkle', '#8397F2'], ['Sky', '#64BDEA'],
  ['Mint', '#77D4AC'], ['Apricot', '#F1BA77'], ['Rose', '#ED92AD'],
]

function EffectTile({ colour, opacity }: { colour: string; opacity: number }) {
  return <div className="effect-tile">
    <svg viewBox="0 0 75 65" className="layer-glyph" aria-hidden="true">
      <g strokeLinejoin="round" strokeWidth="1.2" stroke={colour} fill={colour}>
        <path d="m6 44 31-17 31 17-31 17z" fillOpacity=".13" strokeOpacity=".42"/>
        <path d="m6 35 31-17 31 17-31 17z" fillOpacity=".26" strokeOpacity=".76"/>
        <path d="m6 25 31-17 31 17-31 17z" fillOpacity={0.12 + opacity * 0.8}/>
        <path d="m6 25 31 17 31-17" fill="none" stroke="#e6d8fb" strokeOpacity=".7"/>
      </g>
    </svg>
    <div><span className="mono tile-label">EFFECT PROCESSOR</span><strong>Solid colour</strong></div>
  </div>
}

interface Props {
  colour: string
  opacity: number
  debug: boolean
  setColour(value: string): void
  setOpacity(value: number): void
  setDebug(value: boolean): void
}

export function ControlPanel({ colour, opacity, debug, setColour, setOpacity, setDebug }: Props) {
  return <aside className="panel effect-panel">
    <div className="panel-header"><h2><SlidersHorizontal className="section-icon"/>Effect controls</h2></div>
    <div className="effect-body">
      <EffectTile colour={colour} opacity={opacity}/>
      <div className="colour-control">
        <label className="control-label" htmlFor="fill-colour">Fill colour</label>
        <div className="colour-input">
          <input id="fill-colour" aria-label="Custom fill colour" type="color" value={colour} onChange={e => setColour(e.target.value.toUpperCase())}/>
          <span className="current-swatch" style={{ backgroundColor: colour }}/>
          <span className="hex-value mono">{colour}</span><Pipette size={15}/>
        </div>
        <div className="swatches" aria-label="Preset colours">{colours.map(([name, value]) =>
          <button key={name} title={name} aria-label={name + ' fill'} aria-pressed={colour === value} style={{ '--swatch': value } as CSSProperties} className="swatch" onClick={() => setColour(value)}>{colour === value && <Check size={13} strokeWidth={3}/>}</button>
        )}</div>
      </div>
      <div className="opacity-control">
        <div className="row between"><label className="control-label" htmlFor="opacity">Opacity</label><output className="opacity-value mono" htmlFor="opacity">{Math.round(opacity * 100)}%</output></div>
        <input id="opacity" type="range" min="0" max="100" value={Math.round(opacity * 100)} aria-valuetext={Math.round(opacity * 100) + '%'} style={{ '--fill': (opacity * 100) + '%' } as CSSProperties} onChange={e => setOpacity(Number(e.target.value) / 100)}/>
        <div className="range-ends mono"><span>0%</span><span>100%</span></div>
      </div>
      <div className="debug-control">
        <div className="row between"><label className="control-label row gap-2" htmlFor="debug"><ScanLine size={15}/>Debug mode</label>
          <button type="button" id="debug" role="switch" aria-label="Debug mode" aria-checked={debug} className="toggle" onClick={() => setDebug(!debug)}><span/></button>
        </div><p>Show hand landmarks and connections.</p>
      </div>
    </div>
  </aside>
}
