import { useEffect, useRef } from 'react'
import { useValley } from '../store'
import { setAmbience } from '../audio/ambience'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  phase: number
  speed: number
  pink: boolean
}

export default function StartScreen() {
  const entered = useValley((s) => s.entered)
  const set = useValley((s) => s.set)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (entered) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let dpr = 1
    let raf = 0

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    // Deterministic gentle particles (warm firefly gold & soft lily blush)
    let seed = 4096
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    const particles: Particle[] = Array.from({ length: 54 }, (_, i) => ({
      x: rand() * width,
      y: rand() * height,
      vx: (rand() - 0.5) * 0.22,
      vy: -0.08 - rand() * 0.22,
      r: 1.2 + rand() * 2.4,
      phase: rand() * Math.PI * 2,
      speed: 0.7 + rand() * 1.4,
      pink: i % 3 === 0,
    }))

    const draw = (now: number) => {
      const t = now * 0.001
      ctx.clearRect(0, 0, width, height)

      for (const p of particles) {
        if (!reducedMotion) {
          p.x += p.vx + Math.sin(t * 0.4 + p.phase) * 0.12
          p.y += p.vy
          if (p.y < -20) {
            p.y = height + 20
            p.x = (p.x + width * 0.37) % width
          }
          if (p.x < -20) p.x = width + 20
          if (p.x > width + 20) p.x = -20
        }

        const pulse = reducedMotion ? 0.6 : 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * p.speed + p.phase), 2)
        const glowR = p.r * 5.2
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
        if (p.pink) {
          grad.addColorStop(0, `rgba(255, 214, 232, ${(0.85 * pulse).toFixed(3)})`)
          grad.addColorStop(0.35, `rgba(248, 160, 200, ${(0.34 * pulse).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(248, 160, 200, 0)')
        } else {
          grad.addColorStop(0, `rgba(255, 240, 196, ${(0.85 * pulse).toFixed(3)})`)
          grad.addColorStop(0.35, `rgba(255, 210, 120, ${(0.32 * pulse).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(255, 210, 120, 0)')
        }
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2)
        ctx.fill()
      }

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw)
      }
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [entered])

  const handleEnter = () => {
    setAmbience(true)
    set({ entered: true, mode: 'story', sound: true, storyEnded: false })
  }

  return (
    <div
      className={`start-screen ${entered ? 'is-hidden' : ''}`}
      aria-hidden={entered}
      data-testid="start-screen"
    >
      <canvas ref={canvasRef} className="start-particles" aria-hidden="true" />
      <div className="start-nebula" aria-hidden="true" />

      <main className="start-content">
        <p className="start-kicker">for Lilly</p>
        <h1 className="start-title">Lilly&rsquo;s Garden</h1>
        <p className="start-sub">a quiet valley in golden light, moonlight, and fireflies</p>

        <button
          type="button"
          className="enter-btn"
          onClick={handleEnter}
          disabled={entered}
        >
          Enter Lilly&rsquo;s Garden
        </button>
      </main>
    </div>
  )
}
