import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SUN, FOG } from '../world/Landscape'
import { tod, todAt, reel, sm, MOON, DUR, CODE, SCENE_H } from './tod'
import { sampleDronePose, dronePhaseAt, lilyGrowthAt } from './timeline'
import { updateEditor } from './CodeEditor'
import { useValley } from '../store'
import { isSoftwareGl, afterDraw } from '../utils/webgl'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/great-vibes/400.css'

const SUN_DAY = SUN.clone()
const SUN_SET = new THREE.Vector3(-0.56, -0.05, -0.83).normalize()
const FOG_DAY = FOG.color.clone()
const FOG_DUSK = new THREE.Color('#e0957f')
const FOG_NIGHT = new THREE.Color('#7a7f96')
export { DUR }

/** Sets the sun, fog and time-of-day uniforms for a given moment. */
export function applyTime(t, scene) {
  const ct = Math.min(Math.max(t, 0), DUR)
  const { dusk, night, bloom } = todAt(ct)
  tod.uDusk.value = dusk
  tod.uNight.value = night
  tod.uBloomT.value = bloom
  SUN.copy(SUN_DAY).lerp(SUN_SET, sm(14.5, 20.5, ct)).lerp(MOON, night).normalize()
  FOG.color.copy(FOG_DAY).lerp(FOG_DUSK, dusk).lerp(FOG_NIGHT, night)
  if (scene?.fog) scene.fog.color.copy(FOG.color)
}

/** Dual Catmull-Rom spline camera pose across all 5 phases (0..30s). */
export function camPose(t, pos, look, fwd = new THREE.Vector3()) {
  return sampleDronePose(t, pos, look, fwd)
}

/** Delta-time story driver: clamps frame deltas (<=50ms), pauses when hidden, keeps ambient life breathing after 30s. */
export function ReelDriver() {
  const { advance, scene, camera, gl } = useThree()
  const entered = useValley((s) => s.entered)
  const replaySeq = useValley((s) => s.replaySeq)

  useEffect(() => {
    resetOverlayCache()
    const fw = camPose(DUR, new THREE.Vector3(), new THREE.Vector3())
    const yaw = 0.2
    const fx = fw.x * Math.cos(yaw) - fw.z * Math.sin(yaw)
    const fz = fw.x * Math.sin(yaw) + fw.z * Math.cos(yaw)

    const params = new URLSearchParams(window.location.search)
    const loopReel = params.has('reel') && !params.has('autostart')
    const initialT = params.has('t') ? Math.max(0, Number(params.get('t')) || 0) : 0
    let endedMarked = initialT >= 28.0
    let elapsed = initialT

    const renderStats = { frames: 0, totalMs: 0, maxMs: 0, over33: 0, lastFrameMs: 0 }
    window.__perfStats = () => {
      const info = gl.info
      return {
        frames: renderStats.frames,
        avgFrameMs: renderStats.frames ? +(renderStats.totalMs / renderStats.frames).toFixed(2) : 0,
        avgFps: renderStats.totalMs ? +((renderStats.frames * 1000) / renderStats.totalMs).toFixed(1) : 0,
        maxSpikeMs: +renderStats.maxMs.toFixed(2),
        spikesOver33ms: renderStats.over33,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      }
    }

    window.setTime = (t) => {
      elapsed = t
      const ct = Math.min(Math.max(t, 0), DUR)
      const el = 0.05 + (CODE ? 0.3 : 0.44) * sm(19.0, 25.5, ct)
      MOON.set(fx * Math.cos(el), Math.sin(el), fz * Math.cos(el)).normalize()
      reel.t = t
      window.__dronePhase = dronePhaseAt(ct)
      applyTime(ct, scene)
      advance(t)
      if (!endedMarked && t >= 28.0) {
        endedMarked = true
        useValley.getState().set({ storyEnded: true })
      }
    }
    window.__moon = MOON
    window.__cam = camera
    window.reelReady = true

    if (!entered) {
      window.setTime(0)
      return () => {
        delete window.setTime
        delete window.__dronePhase
      }
    }

    let raf = 0
    let timeoutId = 0
    let cancelled = false
    let frozen = params.has('render')
    let lastNow = performance.now()

    window.freezeAt = (t) => {
      frozen = true
      cancelAnimationFrame(raf)
      clearTimeout(timeoutId)
      window.setTime?.(t)
    }

    const scheduleNext = () => {
      if (cancelled || frozen || document.hidden) return
      if (isSoftwareGl) {
        timeoutId = afterDraw(gl.getContext(), () => {
          if (!cancelled && !frozen && !document.hidden) {
            raf = requestAnimationFrame(step)
          }
        })
      } else {
        raf = requestAnimationFrame(step)
      }
    }

    const step = (now = performance.now()) => {
      if (cancelled || frozen) return
      const rawDtMs = now - lastNow
      lastNow = now
      const dt = Math.min(Math.max(rawDtMs / 1000, 0), 0.05)

      if (rawDtMs > 0 && rawDtMs < 1000) {
        renderStats.frames++
        renderStats.totalMs += rawDtMs
        renderStats.lastFrameMs = rawDtMs
        if (rawDtMs > renderStats.maxMs) renderStats.maxMs = rawDtMs
        if (rawDtMs > 33.4) renderStats.over33++
      }

      elapsed += dt
      const t = loopReel ? elapsed % DUR : elapsed
      window.setTime(t)
      scheduleNext()
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf)
        clearTimeout(timeoutId)
      } else if (!cancelled && !frozen) {
        lastNow = performance.now()
        cancelAnimationFrame(raf)
        clearTimeout(timeoutId)
        raf = requestAnimationFrame(step)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    if (frozen) {
      window.setTime(initialT)
    } else {
      if (initialT > 0) window.setTime(initialT)
      raf = requestAnimationFrame(step)
    }

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      delete window.setTime
      delete window.freezeAt
      delete window.__perfStats
      delete window.__dronePhase
    }
  }, [advance, scene, camera, gl, entered, replaySeq])

  return null
}

export function ReelCamera() {
  const { camera } = useThree()
  const v = useMemo(() => ({ p: new THREE.Vector3(), l: new THREE.Vector3() }), [])
  useFrame(() => {
    camPose(reel.t, v.p, v.l)
    camera.position.copy(v.p)
    camera.lookAt(v.l)
  })
  return null
}

/** Titles & personalized final quote for the cinematic journey (DOM, over the canvas). */
export function ReelOverlay() {
  const sh = '0 2px 22px rgba(60,20,0,.45), 0 1px 3px rgba(0,0,0,.25)'
  return (
    <div id="reel-ov" style={{ position: 'fixed', left: 0, right: 0, top: 0, height: CODE ? SCENE_H : '100%', overflow: 'hidden', pointerEvents: 'none', color: '#fff', textAlign: 'center', zIndex: 5 }}>
      <div id="r-clock" style={{ position: 'absolute', top: 'clamp(52px, 7vh, 72px)', left: 0, right: 0, font: '600 14px Manrope, sans-serif', letterSpacing: 5, opacity: 0, textShadow: '0 1px 8px rgba(0,0,0,.4)' }} />
      <div id="r-shade" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 340, background: 'linear-gradient(rgba(45,18,4,.36), rgba(45,18,4,.14) 55%, transparent)', opacity: 0 }} />
      <div id="r-title" style={{ position: 'absolute', top: 'clamp(76px, 12vh, 132px)', left: 24, right: 24, textShadow: sh, opacity: 0 }}>
        <div style={{ font: '600 14px Manrope, sans-serif', letterSpacing: 6, opacity: 0.9, marginBottom: 12 }}>POV</div>
        <div style={{ font: '600 clamp(34px, 4.6vw, 50px)/1.05 "Cormorant Garamond", Georgia, serif' }}>she loves flowers…</div>
        <div style={{ font: 'italic 500 clamp(22px, 2.8vw, 30px)/1.18 "Cormorant Garamond", Georgia, serif', marginTop: 10 }}>so I coded her a garden<br />that never wilts</div>
      </div>

      {/* Edge-less atmospheric bottom scrim so the italic quote reads effortlessly without any box */}
      <div
        id="r-quote-shade"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 'clamp(140px, 22vh, 210px)',
          background: 'linear-gradient(to top, rgba(5, 8, 24, 0.72) 0%, rgba(5, 8, 24, 0.32) 55%, transparent 100%)',
          opacity: 0,
        }}
      />

      {/* Personalized final message beneath the blooming 3D Oriental Lily */}
      <div
        id="r-quote"
        data-testid="final-message"
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 'clamp(30px, 5.2vh, 58px)',
          transform: 'translateX(-50%) translateY(8px)',
          width: 'min(680px, 88vw)',
          font: 'italic 500 clamp(17px, 2.15vw, 25px)/1.42 "Cormorant Garamond", Georgia, serif',
          letterSpacing: '0.015em',
          color: 'rgba(255, 245, 249, 0.98)',
          textShadow: '0 2px 18px rgba(4, 7, 22, 0.96), 0 1px 4px rgba(0, 0, 0, 0.85)',
          textWrap: 'balance',
          opacity: 0,
        }}
      >
        maybe there are other lilies in this world, but i can only see one — and it is mine.
      </div>

      <div
        id="r-wm"
        style={{
          position: 'absolute',
          bottom: CODE ? 22 : 'clamp(8px, 1.8vh, 16px)',
          left: 0,
          right: 0,
          font: '500 12px Manrope, sans-serif',
          letterSpacing: 1.2,
          color: 'rgba(255,255,255,.5)',
          textShadow: '0 1px 6px rgba(0,0,0,.45)',
        }}
      >
        @arpita_techai
      </div>
    </div>
  )
}

let prevClockText = ''
let prevClockOp = ''
let prevTitleOp = ''
let prevQuoteOp = ''

export function resetOverlayCache() {
  prevClockText = ''
  prevClockOp = ''
  prevTitleOp = ''
  prevQuoteOp = ''
}

export function updateOverlay(t) {
  const ct = Math.min(Math.max(t, 0), DUR)
  updateEditor(ct)

  const clock = document.getElementById('r-clock')
  if (!clock) return

  const mins = 17 * 60 + 40 + Math.round(sm(0, DUR, ct) * 230)
  const clockText = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}  ${ct < 19.2 ? '☀' : '☾'}`
  if (clockText !== prevClockText) {
    prevClockText = clockText
    clock.textContent = clockText
  }

  const clockOp = (sm(5.2, 6.2, ct) * 0.85 * (1 - sm(22.4, 23.8, ct))).toFixed(3)
  if (clockOp !== prevClockOp) {
    prevClockOp = clockOp
    clock.style.opacity = clockOp
  }

  const titleOp = (sm(0.1, 0.55, ct) * (1 - sm(4.6, 5.6, ct))).toFixed(3)
  if (titleOp !== prevTitleOp) {
    prevTitleOp = titleOp
    const title = document.getElementById('r-title')
    const shade = document.getElementById('r-shade')
    if (title) title.style.opacity = titleOp
    if (shade) shade.style.opacity = titleOp
  }

  const qOpNum = lilyGrowthAt(ct).quoteOpacity
  const qOp = qOpNum.toFixed(3)
  if (qOp !== prevQuoteOp) {
    prevQuoteOp = qOp
    const quote = document.getElementById('r-quote')
    const quoteShade = document.getElementById('r-quote-shade')
    if (quoteShade) quoteShade.style.opacity = qOp
    if (quote) {
      quote.style.opacity = qOp
      quote.style.transform = `translateX(-50%) translateY(${((1 - qOpNum) * 10).toFixed(2)}px)`
    }
  }
}
