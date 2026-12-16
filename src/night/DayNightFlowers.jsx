import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { rng, heightAt, PATH } from '../world/terrain'
import { windUniforms, windGLSL } from '../shaders/wind'
import { FOG } from '../world/Landscape'
import { tod } from './tod'
import ATLAS from './daynight-atlas.json'
import daynightAtlasUrl from '../assets/night/daynight-atlas.webp'
import { isInLilyClearing, scatterBesideLily } from './lilyAnchor'

// [atlas name, share, size range (m), lift above ground (m)]
const KINDS = [
  ['rose', 0.16, [0.34, 0.5], 0.28], ['peony', 0.12, [0.36, 0.52], 0.24], ['tulip', 0.12, [0.3, 0.44], 0.26],
  ['ranunculus', 0.1, [0.3, 0.44], 0.24], ['marigold', 0.1, [0.3, 0.44], 0.22], ['lotus', 0.08, [0.36, 0.5], 0.22],
  ['lavender', 0.12, [0.45, 0.65], 0.12], ['mogra', 0.1, [0.32, 0.46], 0.2], ['leaves', 0.1, [0.5, 0.75], 0.0],
]

const HERO_US = [0.16, 0.27, 0.36]

/** Real-looking flowers by day; as the sun goes down each one turns into its gently glowing night twin */
const HERO = 14
export default function DayNightFlowers({ count = 982, anisotropy = 4, from = 0.04, to = 0.48 }) {
  const totalCount = Math.max(HERO * HERO_US.length + 10, count)
  const tex = useLoader(THREE.TextureLoader, daynightAtlasUrl)
  const { mesh, geo, mat } = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = anisotropy
    const R = rng(4242)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const iPos = new Float32Array(totalCount * 4)
    const iA = new Float32Array(totalCount * 4)
    const iB = new Float32Array(totalCount * 4)
    const iK = new Float32Array(totalCount * 4)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const heroCentres = HERO_US.map((u) => {
      const p = PATH.getPointAt(u)
      const t = PATH.getTangentAt(u)
      return { x: p.x - t.z * 1.8, z: p.z + t.x * 1.8 }
    })
    const tot = KINDS.reduce((s, k) => s + k[1], 0)
    const rect = (r) => [r.u0, 1 - r.v1, r.u1 - r.u0, r.v1 - r.v0]
    for (let i = 0; i < totalCount; i++) {
      let pick = R() * tot
      let k = 0
      while (pick > KINDS[k][1]) pick -= KINDS[k++][1]
      const [name, , [s0, s1], lift] = KINDS[k]
      const at = ATLAS[name]
      let x
      let z
      let big = 1
      if (i < HERO * HERO_US.length) {
        const C = heroCentres[Math.floor(i / HERO)]
        const an = R() * Math.PI * 2
        const rr = Math.sqrt(R()) * 0.9
        x = C.x + Math.cos(an) * rr
        z = C.z + Math.sin(an) * rr
        big = 1.18
        if (isInLilyClearing(x, z, 1.2, 1.25)) {
          const p = scatterBesideLily(R(), R(), R())
          x = p.x
          z = p.z
        }
      } else {
        const u = from + R() * (to - from)
        PATH.getPointAt(u, a)
        PATH.getTangentAt(u, b)
        const side = (R() < 0.5 ? -1 : 1) * (0.55 + Math.pow(R(), 1.7) * 8.5)
        x = a.x - b.z * side + (R() - 0.5) * 0.5
        z = a.z + b.x * side + (R() - 0.5) * 0.5
        if (isInLilyClearing(x, z, 1.2, 1.25)) {
          const p = scatterBesideLily(R(), R(), R())
          x = p.x
          z = p.z
        }
      }
      iPos.set([x, heightAt(x, z) + lift * (0.6 + R() * 0.8), z, (s0 + R() * (s1 - s0)) * big], i * 4)
      iA.set(rect(at.day), i * 4)
      iB.set(rect(at.night), i * 4)
      iK.set([at.aspect, R(), name === 'leaves' ? 0.55 : 1, R() < 0.5 ? -1 : 1], i * 4)
    }
    for (const [n, arr] of [['iPos', iPos], ['iA', iA], ['iB', iB], ['iK', iK]]) {
      g.setAttribute(n, new THREE.InstancedBufferAttribute(arr, 4))
    }
    g.instanceCount = totalCount
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      uniforms: { ...windUniforms, uMap: { value: tex }, uNight: tod.uNight, uDusk: tod.uDusk, uFog: { value: FOG.color } },
      vertexShader: /* glsl */ `${windGLSL}
        uniform float uNight;
        attribute vec4 iPos, iA, iB, iK;
        varying vec2 vA, vB; varying float vT, vGlow, vDepth;
        void main(){
          vec4 rc = projectionMatrix * viewMatrix * vec4(iPos.xyz, 1.0);
          float rw = rc.w;
          if (rw < -1.5 || rw > 120.0 || abs(rc.x) > abs(rw) * 1.25 + 1.5 || abs(rc.y) > abs(rw) * 1.35 + 1.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vT = 0.0; vGlow = 0.0; vDepth = 230.0; vA = vec2(0.0); vB = vec2(0.0);
            return;
          }
          vT = smoothstep(0.0, 1.0, (uNight - 0.15 - iK.y * 0.45) / 0.3);
          vGlow = iK.z;
          float s = iPos.w;
          vec3 root = iPos.xyz;
          vec3 toCam = cameraPosition - root; toCam.y = 0.0; toCam = normalize(toCam);
          vec3 right = vec3(toCam.z, 0.0, -toCam.x);
          float x = position.x * iK.w;
          vec3 p = root + right * x * s * iK.x + vec3(0.0, position.y * s, 0.0);
          p.xz += windAt(root.xz, position.y, 0.1, uTime);
          vA = vec2(iA.x + uv.x * iA.z, iA.y + uv.y * iA.w);
          vB = vec2(iB.x + uv.x * iB.z, iB.y + uv.y * iB.w);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uNight, uDusk; uniform vec3 uFog;
        varying vec2 vA, vB; varying float vT, vGlow, vDepth;
        void main(){
          vec4 d = texture2D(uMap, vA), n = texture2D(uMap, vB);
          vec4 c = mix(d, n, vT);
          if (c.a < 0.35) discard;
          vec3 day = d.rgb * vec3(1.04, 0.97, 0.88) * mix(1.0, 0.78, uDusk);
          vec3 night = n.rgb * (1.0 + uNight * 1.38 * vGlow);
          vec3 col = mix(day, night, vT);
          col = mix(col, uFog, smoothstep(18.0, 230.0, vDepth) * (1.0 - uNight * 0.6));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
    const o = new THREE.Mesh(g, m)
    o.frustumCulled = false
    return { mesh: o, geo: g, mat: m }
  }, [tex, totalCount, anisotropy, from, to])

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  return <primitive object={mesh} />
}
