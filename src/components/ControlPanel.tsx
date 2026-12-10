import type { CSSProperties } from 'react'
import { Check, ChevronDown, Pipette, ScanLine, SlidersHorizontal } from 'lucide-react'
import type { FillMode } from '../effects/EffectProcessor'

const previewAlt = {
  anime: 'Alpine scenery softened and outlined by AnimeGANv2',
  cyberpunk: 'An alpine scene with cyan and magenta neon lighting',
  pixel: 'An alpine scene on a 24-colour pixel grid',
  mosaic: 'Alpine scene with colourful mosaic outlines',
  candy: 'Alpine scene painted in bright candy colours',
}

const colours = [
  ['Lavender', '#AE79EE'], ['Periwinkle', '#8397F2'], ['Sky', '#64BDEA'],
  ['Mint', '#77D4AC'], ['Apricot', '#F1BA77'], ['Rose', '#ED92AD'],
]

function EffectTile({ colour, opacity, mode, setMode }: Pick<Props, 'colour' | 'opacity' | 'mode' | 'setMode'>) {
  const paint = mode === 'rainbow' ? 'url(#spectrum-tile)' : colour
  return <div className="effect-tile">
    <svg viewBox="0 0 75 65" className={'layer-glyph' + (mode === 'rainbow' ? ' rainbow-motion' : '')} aria-hidden="true">
      <defs><linearGradient id="spectrum-tile" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop stopColor="#cf91fa"/><stop offset=".32" stopColor="#85c9ff"/><stop offset=".56" stopColor="#91efbb"/><stop offset=".78" stopColor="#ffe08d"/><stop offset="1" stopColor="#fc94be"/>
      </linearGradient></defs>
      <g strokeLinejoin="round" strokeWidth="1.2" stroke={paint} fill={paint}>
        <path d="m6 44 31-17 31 17-31 17z" fillOpacity=".13" strokeOpacity=".42"/>
        <path d="m6 35 31-17 31 17-31 17z" fillOpacity=".26" strokeOpacity=".76"/>
        <path d="m6 25 31-17 31 17-31 17z" fillOpacity={0.12 + opacity * 0.8}/>
        <path d="m6 25 31 17 31-17" fill="none" stroke="#e6d8fb" strokeOpacity=".7"/>
      </g>
    </svg>
    <div className="processor-picker"><label htmlFor="processor" className="mono tile-label">EFFECT PROCESSOR</label>
      <div><select id="processor" value={mode} onChange={e => setMode(e.target.value as FillMode)}>
        <optgroup label="Colour fills"><option value="solid">Solid colour</option><option value="rainbow">Animated rainbow</option></optgroup>
        <optgroup label="Live filters"><option value="cyberpunk">Cyberpunk</option><option value="pixel">Pixel art</option></optgroup>
        <optgroup label="Neural styles"><option value="anime">Anime (non-commercial)</option><option value="mosaic">Mosaic</option><option value="candy">Candy</option></optgroup>
      </select><ChevronDown size={16} aria-hidden="true"/></div>
    </div>
  </div>
}

interface Props {
  mode: FillMode
  setMode(value: FillMode): void
  colour: string
  opacity: number
  debug: boolean
  styleStatus: string
  setColour(value: string): void
  setOpacity(value: number): void
  setDebug(value: boolean): void
}

export function ControlPanel({ colour, opacity, debug, mode, setMode, setColour, setOpacity, setDebug, styleStatus }: Props) {
  const rainbow = mode === 'rainbow'
  return <aside className="panel effect-panel">
    <div className="panel-header"><h2><SlidersHorizontal className="section-icon"/>Effect controls</h2></div>
    <div className="effect-body">
      <EffectTile colour={colour} opacity={opacity} mode={mode} setMode={setMode}/>
      {mode !== 'solid' && mode !== 'rainbow' ? <div className="style-preview">
        <img src={import.meta.env.BASE_URL + 'assets/' + mode + '-preview.webp'} alt={previewAlt[mode]}/>
        <p className="mono">{mode === 'cyberpunk' ? 'Cyan & magenta edge lighting' : mode === 'pixel' ? '24-colour dithered pixel grid' : styleStatus}</p>
        {mode === 'anime' && <p>AnimeGANv2 by Xin Chen · 8.6 MB on first use. Non-commercial use only without separate permission. <a href="https://github.com/TachibanaYoshino/AnimeGANv2#license" target="_blank" rel="noreferrer">Author’s terms</a></p>}
        {(mode === 'anime' || mode === 'mosaic' || mode === 'candy') && <p><a href={import.meta.env.BASE_URL + 'models/STYLE-NOTICES.txt'} target="_blank" rel="noreferrer">Model licenses and credits</a></p>}
      </div> : <div className="colour-control">
        <label className="control-label" htmlFor="fill-colour">Fill colour</label>
        <div className="colour-input">
          <input id="fill-colour" aria-label="Custom fill colour" type="color" value={colour} onChange={e => setColour(e.target.value.toUpperCase())}/>
          <span className={'current-swatch' + (rainbow ? ' spectrum rainbow-motion' : '')} style={{ backgroundColor: colour }}/>
          <span className="hex-value mono">{rainbow ? 'Animated rainbow' : colour}</span><Pipette size={15}/>
        </div>
        <div className="swatches" aria-label="Preset colours">{colours.map(([name, value]) =>
          <button key={name} title={name} aria-label={name + ' fill'} aria-pressed={!rainbow && colour === value} style={{ '--swatch': value } as CSSProperties} className="swatch" onClick={() => setColour(value)}>{!rainbow && colour === value && <Check size={13} strokeWidth={3}/>}</button>
        )}
          <button className="rainbow-preset" title="Animated rainbow" aria-label="Animated rainbow fill" aria-pressed={rainbow} onClick={() => setMode(rainbow ? 'solid' : 'rainbow')}>
            <span className={'spectrum' + (rainbow ? ' rainbow-motion' : '')} aria-hidden="true"/><span>Rainbow</span>
          </button>
        </div>
      </div>}
      <div className="opacity-control">
        <div className="row between"><label className="control-label" htmlFor="opacity">Opacity</label><output className="opacity-value mono" htmlFor="opacity">{Math.round(opacity * 100)}%</output></div>
        <input id="opacity" type="range" min="0" max="100" value={Math.round(opacity * 100)} aria-valuetext={Math.round(opacity * 100) + '%'} style={{ '--fill': (opacity * 100) + '%' } as CSSProperties} onChange={e => setOpacity(Number(e.target.value) / 100)}/>
        <div className="range-ends mono"><span>0%</span><span>100%</span></div>
      </div>
      <div className="debug-control">
        <div className="row between"><label className="control-label row gap-2" htmlFor="debug"><ScanLine size={15}/>Hand landmarks</label>
          <button type="button" id="debug" role="switch" aria-label="Hand landmarks" aria-describedby="landmark-help" aria-checked={debug} className="toggle" onClick={() => setDebug(!debug)}><span/></button>
        </div><p id="landmark-help">Show joints 00–20 and finger connections.</p>
      </div>
    </div>
  </aside>
}
