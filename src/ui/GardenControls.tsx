import { useState, type MouseEvent } from 'react'
import { useValley } from '../store'
import { setAmbience } from '../audio/ambience'

const IS_STANDALONE = import.meta.env.VITE_STANDALONE === 'true'

const NEXT_QUALITY: Record<string, 'low' | 'medium' | 'high'> = {
  high: 'medium',
  medium: 'low',
  low: 'high',
}

export default function GardenControls() {
  const entered = useValley((s) => s.entered)
  const mode = useValley((s) => s.mode)
  const quality = useValley((s) => s.quality)
  const sound = useValley((s) => s.sound)
  const replaySeq = useValley((s) => s.replaySeq)
  const set = useValley((s) => s.set)
  const [zipBusy, setZipBusy] = useState(false)
  const [zipStatus, setZipStatus] = useState<'idle' | 'saved' | 'error'>('idle')

  const handleDownloadZip = async (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    if (zipBusy) return
    setZipBusy(true)
    setZipStatus('idle')
    try {
      const res = await fetch('/Lilly-Garden.zip', { credentials: 'same-origin', cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = await res.arrayBuffer()
      const bytes = new Uint8Array(buf)
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        throw new Error('Invalid ZIP payload')
      }
      const blob = new Blob([buf], { type: 'application/zip' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'Lilly-Garden.zip'
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.setTimeout(() => URL.revokeObjectURL(url), 10000)
      setZipStatus('saved')
      window.setTimeout(() => setZipStatus('idle'), 2800)
    } catch {
      setZipStatus('error')
      window.setTimeout(() => setZipStatus('idle'), 3500)
    } finally {
      setZipBusy(false)
    }
  }

  const toggleSound = () => {
    const next = !sound
    setAmbience(next)
    set({ sound: next })
  }

  const cycleQuality = () => {
    set({ quality: NEXT_QUALITY[quality] || 'high' })
  }

  const handleReplay = () => {
    set({ mode: 'story', storyEnded: false, replaySeq: replaySeq + 1 })
  }

  const toggleMode = () => {
    if (mode === 'story') {
      set({ mode: 'explore', focus: null })
    } else {
      set({ mode: 'story', storyEnded: false, replaySeq: replaySeq + 1 })
    }
  }

  return (
    <div className="garden-controls" aria-label="Garden controls">
      {!IS_STANDALONE && (
        <a
          href="/Lilly-Garden.zip"
          download="Lilly-Garden.zip"
          onClick={handleDownloadZip}
          className="ctrl-btn ctrl-download"
          data-testid="download-zip-btn"
          aria-label="Download Lilly-Garden.zip"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" fill="none" />
          </svg>
          <span>{zipBusy ? 'PREPARING ZIP…' : zipStatus === 'saved' ? 'ZIP READY' : zipStatus === 'error' ? 'RETRY ZIP' : 'DOWNLOAD ZIP'}</span>
        </a>
      )}

      {entered && (
        <div className="ctrl-group">
          {mode === 'story' && (
            <button
              type="button"
              className="ctrl-btn"
              onClick={handleReplay}
              title="Replay cinematic journey"
            >
              Replay
            </button>
          )}
          <button
            type="button"
            className="ctrl-btn"
            onClick={toggleMode}
            title={mode === 'story' ? 'Walk freely in the garden' : 'Return to the cinematic story'}
          >
            {mode === 'story' ? 'Explore' : 'Story'}
          </button>
          <button
            type="button"
            className="ctrl-btn"
            onClick={cycleQuality}
            title="Switch visual quality preset"
          >
            {quality === 'high' ? 'High' : quality === 'medium' ? 'Med' : 'Low'}
          </button>
          <button
            type="button"
            className="ctrl-btn"
            onClick={toggleSound}
            aria-pressed={sound}
            title={sound ? 'Mute garden ambience' : 'Play garden ambience'}
          >
            {sound ? 'Sound on' : 'Sound off'}
          </button>
        </div>
      )}
    </div>
  )
}
