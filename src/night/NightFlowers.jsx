import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { rng, heightAt, PATH } from '../world/terrain'
import { windUniforms, windGLSL } from '../shaders/wind'
import { tod } from './tod'
import ATLAS from './night-atlas.json'
import nightAtlasUrl from '../assets/night/night-atlas.webp'
import { isInLilyClearing, scatterBesideLily } from './lilyAnchor'

// kinds: [closed image, open image, size (m), glow at night, share]
const KINDS = [
  ['moon_bud', 'moon_open_a', 0.3, 1.45, 0.16],
  ['moon_bud', 'moon_open_b', 0.3, 1.45, 0.14],
  ['brahma_bud', 'brahma_open', 0.36, 1.35, 0.15],
  ['biolum', 'biolum', 0.36, 2.35, 0.17],
  ['raat_ki_rani', 'raat_ki_rani', 0.42, 1.25, 0.2],
  ['leaves', 'leaves', 0.42, 0.0, 0.18],
]

/** The night garden: moonflowers and Brahma Kamal open from buds after sunset with soft natural radiance */
export default function NightFlowers({ count = 520, anisotropy = 4, from = 0.14, to = 0.50 }) {
  const tex = useLoader(THREE.TextureLoader, nightAtlasUrl)
  const { mesh, geo, mat } = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = anisotropy
    const R = rng(91)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const iPos = new Float32Array(count * 4)
    const iA = new Float32Array(count * 4)
    const iB = new Float32Array(count * 4)
    const iK = new Float32Array(count * 4)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const cum = []
    let acc = 0
    for (const k of KINDS) {
      acc += k[4]
      cum.push(acc)
    }
    const rect = (n) => {
      const r = ATLAS[n]
      return [r.u0, 1 - r.v1, r.u1 - r.u0, r.v1 - r.v0]
    }
    for (let i = 0; i < count; i++) {
      const pick = R() * acc
      let k = 0
      while (cum[k] < pick) k++
      const [closed, open, size, glow] = KINDS[k]
      const u = from + R() * (to - from)
      PATH.getPointAt(u, a)
      PATH.getTangentAt(u, b)
      const side = (R() < 0.5 ? -1 : 1) * (0.55 + Math.pow(R(), 1.7) * 7.5)
      let x = a.x - b.z * side + (R() - 0.5) * 0.4
      let z = a.z + b.x * side + (R() - 0.5) * 0.4
      if (isInLilyClearing(x, z, 1.2, 1.25)) {
        const p = scatterBesideLily(R(), R(), R())
        x = p.x
        z = p.z
      }
      const leaves = closed === 'leaves'
      const h = leaves ? 0.05 + R() * 0.3 : 0.28 + R() * 0.62
      const s = size * (0.75 + R() * 0.5)
      iPos.set([x, heightAt(x, z) + h, z, s], i * 4)
      iA.set(rect(closed), i * 4)
      iB.set(rect(open), i * 4)
      iK.set([glow, R(), ATLAS[closed].aspect, ATLAS[open].aspect], i * 4)
    }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 4))
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4))
    g.setAttribute('iK', new THREE.InstancedBufferAttribute(iK, 4))
    g.instanceCount = count
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { ...windUniforms, uMap: { value: tex }, uNight: tod.uNight, uDusk: tod.uDusk, uBloomT: tod.uBloomT },
      vertexShader: /* glsl */ `${windGLSL}
        uniform float uNight, uBloomT;
        attribute vec4 iPos, iA, iB, iK;
        varying vec2 vA, vB; varying float vOpen, vGlow, vLight;
        void main(){
          vec4 rc = projectionMatrix * viewMatrix * vec4(iPos.xyz, 1.0);
          float rw = rc.w;
          if (rw < -1.5 || rw > 95.0 || abs(rc.x) > abs(rw) * 1.25 + 1.5 || abs(rc.y) > abs(rw) * 1.35 + 1.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vA = vec2(0.0); vB = vec2(0.0); vOpen = 0.0; vGlow = 0.0; vLight = 1.0;
            return;
          }
          float o = smoothstep(0.0, 1.6, uBloomT - iK.y * 2.2);
          vOpen = o; vGlow = iK.x;
          float asp = mix(iK.z, iK.w, o);
          float s = iPos.w * mix(0.8, 1.0, o);
          vec3 root = iPos.xyz;
          vec3 toCam = cameraPosition - root; toCam.y = 0.0; toCam = normalize(toCam);
          vec3 right = vec3(toCam.z, 0.0, -toCam.x);
          vec3 p = root + right * position.x * s * asp + vec3(0.0, position.y * s - s * 0.5, 0.0);
          p.xz += windAt(root.xz, position.y, 0.12, uTime);
          vA = vec2(iA.x + uv.x * iA.z, iA.y + uv.y * iA.w);
          vB = vec2(iB.x + uv.x * iB.z, iB.y + uv.y * iB.w);
          vLight = 1.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uNight, uDusk;
        varying vec2 vA, vB; varying float vOpen, vGlow, vLight;
        void main(){
          vec4 ca = texture2D(uMap, vA), cb = texture2D(uMap, vB);
          vec4 c = mix(ca, cb, vOpen);
          if (c.a < 0.03) discard;
          vec3 col = c.rgb * mix(1.0, 0.8, uDusk);
          col *= 1.0 + uNight * vGlow * (0.35 + 0.65 * vOpen);
          gl_FragColor = vec4(col, c.a);
        }`,
    })
    const o = new THREE.Mesh(g, m)
    o.frustumCulled = false
    return { mesh: o, geo: g, mat: m }
  }, [tex, count, anisotropy, from, to])

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  return <primitive object={mesh} />
}
