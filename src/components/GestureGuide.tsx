import { useEffect, useRef } from 'react'
import { BookOpen, X } from 'lucide-react'

export function GestureGuide({ close }: { close(): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="guide-dialog" aria-labelledby="guide-title" onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
    <div className="guide-inner">
      <div className="row between"><div className="row gap-3"><BookOpen size={20} /><h2 id="guide-title">Gesture guide</h2></div><button className="icon-button" onClick={close} aria-label="Close gesture guide"><X size={19}/></button></div>
      <div className="guide-diagram" aria-hidden="true">
        <svg viewBox="0 0 300 110" fill="none">
          <g fill="#ae79ee" fillOpacity=".2" fillRule="evenodd" stroke="#cfb3f8" strokeWidth="2">
            <path d="M10 80 24 30 76 30 90 80Z"/><path d="M110 80 150 28 190 80Z"/>
            <path d="M212 80 286 30 216 30 282 80Z"/>
          </g>
          <g fill="#e8d7ff">{[[10,80],[24,30],[76,30],[90,80],[110,80],[150,28],[190,80],[212,80],[286,30],[216,30],[282,80]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="3.5"/>)}</g>
        </svg>
      </div>
      <ol className="guide-steps">
        <li><strong>Open your hands into a frame</strong><p>Spread each thumb away from the index finger and curl the ring and little fingers. You can also point with your middle finger, or hold it alongside the index. Keep both wrists in view.</p></li>
        <li><strong>Shape the region</strong><p>Angle your hands towards each other. Spread the four tips to form a quadrilateral, or bring your index fingertips together with thumbs apart for a triangle.</p></li>
        <li><strong>Twist for an hourglass</strong><p>Hold your hands side by side with both thumbs pointing inward. Turn one wrist so one index points up and the other down. Turn it back to open the frame again.</p></li>
        <li><strong>Hold, move and release</strong><p>Hold briefly to apply the selected effect. Tilt or move your hands to reshape the edges. Relax either hand to clear the effect.</p></li>
      </ol>
      <button className="primary-button full" onClick={close}>Got it</button>
    </div>
  </dialog>
}
