import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { rng, heightAt, PATH } from '../world/terrain'
import { windUniforms } from '../shaders/wind'
import { tod } from './tod'

/** Fireflies: soft warm lights that drift calmly over the flowers with gentle breathing glow */
export default function Fireflies({ count = 1400, from = 0.08, to = 0.52 }) {
  const { viewport } = useThree()
  const { pts, geo, mat } = useMemo(() => {
    const R = rng(77)
    const p = new Float32Array(count * 3)
    const s = new Float32Array(count * 4)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      const u = from + R() * (to - from)
      PATH.getPointAt(u, a)
      PATH.getTangentAt(u, b)
      const side = (R() < 0.5 ? -1 : 1) * (0.55 + Math.pow(R(), 1.6) * 10)
      const x = a.x - b.z * side
      const z = a.z + b.x * side
      p.set([x, heightAt(x, z) + 0.18 + Math.pow(R(), 1.5) * 2.0, z], i * 3)
      s.set([R(), R(), R(), R()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('aS', new THREE.BufferAttribute(s, 4))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: windUniforms.uTime,
        uNight: tod.uNight,
        uPx: { value: Math.min(viewport.dpr || window.devicePixelRatio || 1, 1.75) },
      },
      vertexShader: /* glsl */ `uniform float uTime, uNight, uPx; attribute vec4 aS; varying float vA;
        void main(){
          float t = uTime;
          vec3 p = position + vec3(
            sin(t * (0.16 + aS.x * 0.22) + aS.y * 40.0) * 0.48,
            sin(t * (0.24 + aS.z * 0.24) + aS.x * 20.0) * 0.18,
            cos(t * (0.18 + aS.y * 0.18) + aS.z * 30.0) * 0.48
          );
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vec4 clip = projectionMatrix * mv;
          if (d < 0.5 || d > 44.0 || abs(clip.x) > clip.w * 1.15) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vA = 0.0;
            return;
          }
          float breathe = 0.5 + 0.5 * sin(t * (0.6 + aS.w * 0.75) + aS.x * 60.0);
          float blink = 0.25 + 0.75 * breathe * breathe;
          float wake = smoothstep(0.35 + aS.y * 0.45, 0.6 + aS.y * 0.4, uNight);
          // Fade softly when close to the lens so bright orbs never pop in front of the camera
          vA = wake * blink * smoothstep(38.0, 7.0, d) * smoothstep(2.0, 4.4, d);
          gl_PointSize = min((1.8 + aS.z * 2.1) * uPx * 17.0 / max(1.0, d), 10.5 * uPx);
          gl_Position = clip;
        }`,
      fragmentShader: /* glsl */ `varying float vA; void main(){
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.0, d); core *= core;
          gl_FragColor = vec4(vec3(1.0, 0.85, 0.48) * core * vA * 5.2, 1.0);
        }`,
    })
    const o = new THREE.Points(g, m)
    o.frustumCulled = false
    return { pts: o, geo: g, mat: m }
  }, [count, from, to, viewport.dpr])

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  return <primitive object={pts} />
}
