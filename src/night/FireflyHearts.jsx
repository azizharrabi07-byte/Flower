import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { rng, heightAt } from '../world/terrain'
import { tod, reel, DUR, CODE } from './tod'
import { camPose } from './Reel'

const MAX_TEXT_CAP = 5200
const HEART_PTS = 56
// 3 subtle, balanced hearts gently framing "Lilly" in the upper sky: [right, up, depth (m), size (m), order]
const HEARTS = [
  [-1.62, 3.24, 7.1, 0.21, 0],
  [1.62, 3.34, 7.3, 0.21, 1],
  [0.05, 4.14, 8.2, 0.17, 2],
]

/** At night the fireflies gather: a few gentle glowing hearts float up, then "Lilly" is written in warm cursive light */
export default function FireflyHearts({ text = 'Lilly', ghosts = 3, maxText = 4800 }) {
  const { size, viewport } = useThree()
  const isPortrait = size.width / Math.max(1, size.height) < 0.85
  const ghostCount = Math.max(1, Math.min(4, ghosts))
  const textLimit = Math.min(MAX_TEXT_CAP, maxText)

  const { points, geo, mat } = useMemo(() => {
    const N = (textLimit + HEARTS.length * HEART_PTS) * ghostCount
    const g = new THREE.BufferGeometry()
    for (const [name, itemSize] of [
      ['position', 3],
      ['aCenter', 3],
      ['aOff', 3],
      ['aS', 4],
      ['aTime', 3],
    ]) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(N * itemSize), itemSize))
    }
    g.setDrawRange(0, 0)
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uT: { value: 0 },
        uNight: tod.uNight,
        uPx: { value: Math.min(viewport.dpr || window.devicePixelRatio || 1, 1.75) },
        uR: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        uniform float uT, uNight, uPx; uniform vec3 uR;
        attribute vec3 aCenter, aOff, aTime; attribute vec4 aS;   // aS: seeds xyz, w = 0 words / 1 heart ;  aTime: gather start, rise start, ghost index
        varying float vA; varying float vHeart;
        vec3 at(float t){
          vec3 s = aS.xyz;
          vec3 wander = position + vec3(
            sin(t * (0.2 + s.x * 0.25) + aS.y * 40.0) * 0.45,
            sin(t * (0.3 + s.z * 0.3) + s.x * 20.0) * 0.18,
            cos(t * (0.22 + s.y * 0.22) + s.z * 30.0) * 0.45
          );
          float g = smoothstep(0.0, 1.0, (t - aTime.x) / (1.8 + s.y * 0.6));
          float pulse = 1.0 + 0.03 * sin(t * 2.2 + aS.w * aTime.y) * aS.w;
          float rise = min(max(0.0, t - aTime.y), 3.0) * 0.11 + sin(t * 0.65 + s.x * 12.0) * 0.08 * step(aTime.y, t);
          vec3 tgt = aCenter + aOff * pulse + vec3(0.0, 1.0, 0.0) * rise * aS.w
                   + vec3(sin(t * 1.4 + s.x * 50.0), sin(t * 1.2 + s.y * 50.0), 0.0) * 0.007;
          float a = s.z * 6.2832 + g * 3.4;
          vec3 curl = (uR * cos(a) + vec3(0.0, 1.0, 0.0) * sin(a)) * sin(g * 3.1416) * (0.4 + s.x * 0.45);
          return mix(wander, tgt, g) + curl;
        }
        void main(){
          float k = aTime.z;
          float t = uT - k * 0.04;
          vec4 mv = viewMatrix * vec4(at(t), 1.0);
          float g = smoothstep(0.0, 1.0, (uT - aTime.x) / 1.8);
          float flying = sin(g * 3.1416);
          float breathe = 0.5 + 0.5 * sin(uT * (0.85 + aS.x * 0.85) + aS.z * 60.0);
          float blink = mix(0.25 + 0.75 * breathe * breathe, 0.86 + 0.14 * sin(uT * 2.2 + aS.x * 30.0), g);
          float wake = smoothstep(0.3 + aS.y * 0.4, 0.55 + aS.y * 0.4, uNight);
          vA = wake * (0.14 + 0.86 * blink) * (k < 0.5 ? 1.0 : flying * pow(1.0 - k / ${ghostCount}.0, 2.0) * 0.55) * smoothstep(1.8, 3.6, -mv.z);
          vHeart = aS.w;
          gl_PointSize = min((k < 0.5 ? 2.9 + aS.w * 0.5 : 2.0) * uPx * 6.4 / max(1.0, -mv.z) * (1.0 + 0.25 * (1.0 - g)), 10.0 * uPx);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA, vHeart;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.0, d); core *= core;
          vec3 col = mix(vec3(1.0, 0.86, 0.54), vec3(0.98, 0.62, 0.74), vHeart);
          gl_FragColor = vec4(col * core * vA * 4.8, 1.0);
        }`,
    })
    const o = new THREE.Points(g, m)
    o.frustumCulled = false
    return { points: o, geo: g, mat: m }
  }, [ghostCount, textLimit, viewport.dpr])

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  useEffect(() => {
    let dead = false
    ;(async () => {
      try {
        await document.fonts.load('220px "Great Vibes"')
      } catch {
        // Fallback still renders if font loading rejects
      }
      if (dead) return
      const E = new THREE.Vector3()
      const L = new THREE.Vector3()
      const F = camPose(DUR, E, L)
      const R = new THREE.Vector3(-F.z, 0, F.x)
      const U = new THREE.Vector3(0, 1, 0)
      mat.uniforms.uR.value.copy(R)
      const C = E.clone()
        .addScaledVector(F, 7.2)
        .addScaledVector(U, CODE ? 2.0 : isPortrait ? 2.72 : 2.58)

      const cv = document.createElement('canvas')
      cv.width = 1400
      cv.height = 420
      const cx = cv.getContext('2d')
      cx.font = '220px "Great Vibes", "Cormorant Garamond", cursive, serif'
      cx.textAlign = 'center'
      cx.textBaseline = 'alphabetic'
      cx.fillStyle = '#fff'
      cx.fillText(text, 700, 275)
      const w = Math.max(120, cx.measureText(text).width)
      const targetWorldWidth = isPortrait ? 2.05 : 2.65
      const scale = targetWorldWidth / w
      const img = cx.getImageData(0, 0, cv.width, cv.height).data
      const Rn = rng(2024)
      const pts = []
      const step = isPortrait ? 2 : 3
      for (let y = 0; y < cv.height; y += step) {
        for (let x = 0; x < cv.width; x += step) {
          if (img[(y * cv.width + x) * 4 + 3] > 140) {
            pts.push([x + (Rn() - 0.5) * 1.6, y + (Rn() - 0.5) * 1.6])
          }
        }
      }
      while (pts.length > textLimit) pts.splice(Math.floor(Rn() * pts.length), 1)
      const items = []
      for (const [x, y] of pts) {
        const off = new THREE.Vector3()
          .addScaledVector(R, (x - 700) * scale)
          .addScaledVector(U, -(y - 215) * scale)
        items.push([C, off, 0, 23.6 + ((x - 700 + w / 2) / w) * 2.2 + Rn() * 0.35, 9999])
      }
      const xSpread = isPortrait ? 0.72 : 1.0
      for (const [r, u, d, sz, ord] of HEARTS) {
        const hc = E.clone()
          .addScaledVector(F, d)
          .addScaledVector(R, r * xSpread)
          .addScaledVector(U, CODE ? u * 0.78 : u)
        const t0 = 22.0 + ord * 0.5
        for (let i = 0; i < HEART_PTS; i++) {
          const a = (i / HEART_PTS) * Math.PI * 2
          const hx = 16 * Math.sin(a) ** 3
          const hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)
          const off = new THREE.Vector3()
            .addScaledVector(R, (hx / 17) * sz)
            .addScaledVector(U, (hy / 17) * sz)
          items.push([hc, off, 1, t0 + Rn() * 0.45, t0 + 2.2])
        }
      }
      const A = (n) => geo.attributes[n].array
      const P = A('position')
      const Cn = A('aCenter')
      const O = A('aOff')
      const S = A('aS')
      const T = A('aTime')
      let v = 0
      for (const [c, off, kind, gs, rs] of items) {
        const sx = Rn()
        const sy = Rn()
        const sz = Rn()
        const st = E.clone()
          .addScaledVector(F, 2.8 + Rn() * 10)
          .addScaledVector(R, (Rn() - 0.5) * 11)
        st.y = heightAt(st.x, st.z) + 0.25 + Math.pow(Rn(), 1.6) * 1.6
        for (let k = 0; k < ghostCount; k++, v++) {
          P.set([st.x, st.y, st.z], v * 3)
          Cn.set([c.x, c.y, c.z], v * 3)
          O.set([off.x, off.y, off.z], v * 3)
          S.set([sx, sy, sz, kind], v * 4)
          T.set([gs, rs, k], v * 3)
        }
      }
      for (const n of ['position', 'aCenter', 'aOff', 'aS', 'aTime']) {
        geo.attributes[n].needsUpdate = true
      }
      geo.setDrawRange(0, v)
      window.__heartsReady = true
    })()
    return () => {
      dead = true
    }
  }, [geo, mat, text, isPortrait, ghostCount, textLimit])

  useFrame(() => {
    mat.uniforms.uT.value = reel.t
  })
  return <primitive object={points} />
}
