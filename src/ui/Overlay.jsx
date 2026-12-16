import { useValley } from '../store'

export default function Overlay() {
  const { started, scrolled, focus, set } = useValley()

  return (
    <div className="ui">
      <header className="bar">
        <span className="brand">Where flowers dream<small>Step into a world that blooms with life</small></span>
      </header>

      <div className={`scroll-hint ${started && scrolled < 0.02 && !focus ? 'on' : ''}`}>
        <span className="track"><span className="dot" /></span>
        <span>Scroll to wander · tap a flower</span>
      </div>

      <div className="journey" aria-hidden="true"><span style={{ transform: `scaleY(${scrolled})` }} /></div>

      <div className={`focus-card ${focus ? 'on' : ''}`}>
        {focus && (
          <>
            <strong>{focus.name}</strong>
            <em>{focus.latin}</em>
            <button type="button" className="pill" onClick={() => set({ focus: null })}>Return to the path</button>
          </>
        )}
      </div>
    </div>
  )
}
