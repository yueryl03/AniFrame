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
          <rect x="75" y="22" width="150" height="66" fill="#ae79ee" fillOpacity=".16" stroke="#ae79ee" strokeDasharray="3 4"/>
          <g stroke="#cfb3f8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"><path d="M75 68V22h49"/><path d="M225 42v46h-49"/></g>
          <g fill="#e8d7ff"><circle cx="75" cy="68" r="5"/><circle cx="124" cy="22" r="5"/><circle cx="225" cy="42" r="5"/><circle cx="176" cy="88" r="5"/></g>
        </svg>
      </div>
      <ol className="guide-steps">
        <li><strong>Make two L shapes</strong><p>Face your palms towards the camera. Extend each thumb and index finger and curl the other fingers.</p></li>
        <li><strong>Frame your subject</strong><p>Place your hands at opposite corners of an imaginary rectangle. Point your fingers inward along its edges.</p></li>
        <li><strong>Hold, move and release</strong><p>Hold briefly to apply the colour. Move your hands to resize the region, then relax either hand to clear it.</p></li>
      </ol>
      <button className="primary-button full" onClick={close}>Got it</button>
    </div>
  </dialog>
}
