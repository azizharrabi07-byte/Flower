import { useMemo, useRef, useEffect, useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { heightAt } from '../world/terrain'
import { windUniforms } from '../shaders/wind'
import { live } from '../store'
import { tod, reel } from '../night/tod'
import { DUR, lilyGrowthAt, petalKinematics } from '../night/timeline'
import {
  createLilyTextures,
  createLilyPetalGeometry,
  createLilyLeafGeometry,
  createLilyStemGeometry,
  createStamenFilamentGeometry,
} from './lilyGeometry'

export interface OrientalLilyProps {
  position: [number, number, number]
  faceYaw: number
  alwaysOpen?: boolean
  scale?: number
  castShadow?: boolean
}

const LEAF_NODES = [
  { y: 0.18, yaw: 0.3, len: 0.22, pitch: -0.45 },
  { y: 0.27, yaw: 2.4, len: 0.25, pitch: -0.38 },
  { y: 0.36, yaw: 4.5, len: 0.24, pitch: -0.34 },
  { y: 0.46, yaw: 1.1, len: 0.23, pitch: -0.28 },
  { y: 0.56, yaw: 3.3, len: 0.21, pitch: -0.22 },
  { y: 0.66, yaw: 5.4, len: 0.19, pitch: -0.18 },
  { y: 0.75, yaw: 1.9, len: 0.16, pitch: -0.14 },
]

// Reusable scratch colors so render loop allocates zero objects
const _petalEmissive = new THREE.Color('#ffffff')
const _antherEmissive = new THREE.Color('#ffa818')
const _stemEmissive = new THREE.Color('#5da844')

export default function OrientalLily({
  position,
  faceYaw,
  alwaysOpen = false,
  scale = 1.08,
  castShadow = true,
}: OrientalLilyProps) {
  const rootRef = useRef<THREE.Group>(null)
  const stemGroupRef = useRef<THREE.Group>(null)
  const headGroupRef = useRef<THREE.Group>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const outerPetalsRef = useRef<THREE.Mesh[]>([])
  const innerPetalsRef = useRef<THREE.Mesh[]>([])
  const leafRefs = useRef<THREE.Mesh[]>([])
  const stamenRefs = useRef<THREE.Group[]>([])

  const assets = useMemo(() => {
    const tex = createLilyTextures()
    const outerPetalGeo = createLilyPetalGeometry(false)
    const innerPetalGeo = createLilyPetalGeometry(true)
    const leafGeo = createLilyLeafGeometry(1, 0.19)
    const stem = createLilyStemGeometry()
    const filament = createStamenFilamentGeometry()
    const antherGeo = new THREE.CapsuleGeometry(0.0085, 0.03, 4, 8)
    antherGeo.rotateZ(Math.PI / 2)
    const receptacleGeo = new THREE.SphereGeometry(0.021, 10, 8)
    receptacleGeo.scale(1, 1.4, 1)
    const pistilGeo = new THREE.CylinderGeometry(0.0026, 0.0046, 0.24, 6)
    pistilGeo.translate(0, 0.12, 0)
    const stigmaGeo = new THREE.SphereGeometry(0.01, 8, 6)
    stigmaGeo.scale(1.15, 0.75, 1.15)

    // Petal material: MeshStandardMaterial calibrated so NightGrade keeps white margins
    // pearl-luminous (< 0.85 Bloom threshold) while preserving blush-pink center & veins
    const petalMat = new THREE.MeshStandardMaterial({
      map: tex.petalMap,
      bumpMap: tex.petalBump,
      bumpScale: 0.011,
      roughness: 0.44,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: _petalEmissive,
      emissiveMap: tex.petalMap,
      emissiveIntensity: 0.08,
    })

    const stemMat = new THREE.MeshStandardMaterial({
      color: '#468436',
      roughness: 0.58,
      metalness: 0.0,
      emissive: _stemEmissive,
      emissiveIntensity: 0.08,
    })

    const leafMat = new THREE.MeshStandardMaterial({
      map: tex.leafMap,
      roughness: 0.46,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: _stemEmissive,
      emissiveMap: tex.leafMap,
      emissiveIntensity: 0.08,
    })

    const filamentMat = new THREE.MeshStandardMaterial({
      color: '#dff0b0',
      roughness: 0.42,
      emissive: '#cce492',
      emissiveIntensity: 0.15,
    })

    const antherMat = new THREE.MeshStandardMaterial({
      color: '#f29e18',
      roughness: 0.48,
      metalness: 0.08,
      emissive: _antherEmissive,
      emissiveIntensity: 0.35,
    })

    const stigmaMat = new THREE.MeshStandardMaterial({
      color: '#cce39c',
      roughness: 0.4,
      emissive: '#b9db7e',
      emissiveIntensity: 0.25,
    })

    return {
      tex,
      outerPetalGeo,
      innerPetalGeo,
      leafGeo,
      stem,
      filament,
      antherGeo,
      receptacleGeo,
      pistilGeo,
      stigmaGeo,
      petalMat,
      stemMat,
      leafMat,
      filamentMat,
      antherMat,
      stigmaMat,
    }
  }, [])

  useLayoutEffect(() => {
    for (const m of [...outerPetalsRef.current, ...innerPetalsRef.current]) {
      if (m) m.updateMorphTargets()
    }
  }, [assets])

  useEffect(() => {
    return () => {
      assets.tex.petalMap.dispose()
      assets.tex.petalBump.dispose()
      assets.tex.leafMap.dispose()
      assets.outerPetalGeo.dispose()
      assets.innerPetalGeo.dispose()
      assets.leafGeo.dispose()
      assets.stem.geometry.dispose()
      assets.filament.geometry.dispose()
      assets.antherGeo.dispose()
      assets.receptacleGeo.dispose()
      assets.pistilGeo.dispose()
      assets.stigmaGeo.dispose()
      assets.petalMat.dispose()
      assets.stemMat.dispose()
      assets.leafMat.dispose()
      assets.filamentMat.dispose()
      assets.antherMat.dispose()
      assets.stigmaMat.dispose()
    }
  }, [assets])

  useFrame(() => {
    const t = alwaysOpen ? DUR : Math.min(Math.max(reel.t, 0), DUR)
    const g = lilyGrowthAt(t)
    const night = alwaysOpen ? 0.25 : tod.uNight.value
    const wt = live.time || windUniforms.uTime.value

    // Stage 1 -> 2 -> 5: Natural stem growth & calm night-breeze sway
    if (stemGroupRef.current) {
      const girth = 0.88 + 0.12 * g.stem
      stemGroupRef.current.scale.set(girth, g.stem, girth)
      stemGroupRef.current.rotation.z = Math.sin(wt * 0.95 + 0.7) * 0.024
      stemGroupRef.current.rotation.x = Math.cos(wt * 0.78 + 1.2) * 0.018
    }

    // Stage 2: Flower head turns slowly toward the viewer, swells organically, and nods gracefully
    if (headGroupRef.current) {
      const headScale = 0.9 + 0.09 * g.budSwell + 0.07 * g.bloomOpen
      headGroupRef.current.scale.setScalar(headScale)
      headGroupRef.current.rotation.x = 0.42 + 0.48 * g.headTurn + 0.06 * g.bloomOpen
      headGroupRef.current.rotation.y = -0.24 * (1 - g.headTurn)
    }

    // Stage 3 -> 4: Progressive, asymmetrical staggered opening of all 6 petals
    const open = g.bloomOpen
    outerPetalsRef.current.forEach((m, i) => {
      if (!m || !m.morphTargetInfluences) return
      const k = petalKinematics(open, i, false)
      const mw = k.localOpen <= 0.5 ? k.localOpen * 2 : (1 - k.localOpen) * 2
      const fw = k.localOpen <= 0.5 ? 0 : (k.localOpen - 0.5) * 2
      m.morphTargetInfluences[0] = mw
      m.morphTargetInfluences[1] = fw
      m.rotation.y = k.yawJitter
      m.rotation.z = k.roll + Math.sin(wt * 1.15 + i * 2.1) * 0.014 * k.localOpen
    })

    innerPetalsRef.current.forEach((m, i) => {
      if (!m || !m.morphTargetInfluences) return
      const k = petalKinematics(open, i, true)
      const mw = k.localOpen <= 0.5 ? k.localOpen * 2 : (1 - k.localOpen) * 2
      const fw = k.localOpen <= 0.5 ? 0 : (k.localOpen - 0.5) * 2
      m.morphTargetInfluences[0] = mw
      m.morphTargetInfluences[1] = fw
      m.rotation.y = k.yawJitter
      m.rotation.z = k.roll + Math.cos(wt * 1.1 + i * 1.9) * 0.014 * k.localOpen
    })

    // Stage 2: Spiraled leaves unfurl sequentially from bottom to top
    leafRefs.current.forEach((m, i) => {
      if (!m) return
      const node = LEAF_NODES[i]
      const localLeaf = Math.min(1, Math.max(0, (g.leafUnfurl - i * 0.065) / 0.55))
      const easeLeaf = localLeaf * localLeaf * (3 - 2 * localLeaf)
      const s = (0.56 + 0.44 * easeLeaf) * node.len
      m.scale.set(s, s, s)
      m.rotation.x = node.pitch + (1 - easeLeaf) * 0.46 + Math.sin(wt * 1.3 + i) * 0.025
    })

    // Stage 3 -> 4: Golden stamens emerge and fan outward with slight individual stagger
    stamenRefs.current.forEach((st, i) => {
      if (!st) return
      const stDelay = 0.2 + i * 0.045
      const localSt = Math.min(1, Math.max(0, (open - stDelay) / (1 - stDelay)))
      const easeSt = localSt * localSt * (3 - 2 * localSt)
      st.rotation.x = 0.04 + 0.42 * easeSt
      st.scale.setScalar(0.54 + 0.46 * easeSt)
      st.rotation.z = Math.sin(wt * 1.6 + i * 1.3) * 0.018 * easeSt
    })

    // Stage 5: Balanced moonlight & natural floral luminosity without neon clipping
    assets.petalMat.emissiveIntensity = 0.04 + night * (0.98 + 0.2 * open)
    assets.antherMat.emissiveIntensity = 0.32 + night * (2.3 + 0.85 * open)
    assets.filamentMat.emissiveIntensity = 0.08 + night * 0.9
    assets.stigmaMat.emissiveIntensity = 0.1 + night * 0.8
    assets.stemMat.emissiveIntensity = 0.04 + night * 1.2
    assets.leafMat.emissiveIntensity = 0.04 + night * 1.3

    if (lightRef.current) {
      lightRef.current.intensity = (0.06 + night * 0.28) * (0.35 + 0.65 * open)
    }
  })

  const groundY = useMemo(() => heightAt(position[0], position[2]), [position])

  return (
    <group
      ref={rootRef}
      position={[position[0], groundY, position[2]]}
      rotation={[0, faceYaw, 0]}
      scale={scale}
      name="oriental-lily"
    >
      <group ref={stemGroupRef}>
        {/* Natural green S-curved stem */}
        <mesh
          geometry={assets.stem.geometry}
          material={assets.stemMat}
          castShadow={castShadow}
          receiveShadow={castShadow}
        />

        {/* Spiraled lanceolate leaves */}
        {LEAF_NODES.map((node, i) => (
          <group key={i} position={[0, node.y, 0]} rotation={[0, node.yaw, 0]}>
            <mesh
              ref={(el) => {
                if (el) leafRefs.current[i] = el
              }}
              geometry={assets.leafGeo}
              material={assets.leafMat}
              rotation={[node.pitch, 0, 0]}
              scale={node.len}
              castShadow={castShadow}
              receiveShadow={castShadow}
            />
          </group>
        ))}

        {/* Flower head sitting at the tip of the stem, tilted gently toward the camera */}
        <group
          ref={headGroupRef}
          position={[assets.stem.topPoint.x, assets.stem.topPoint.y, assets.stem.topPoint.z]}
          rotation={[0.9, 0, 0]}
        >
          {/* Soft nocturnal petal light modeling sculptural curves without clipping */}
          <pointLight
            ref={lightRef}
            position={[0, 0.36, 0.52]}
            color="#ffe3ee"
            intensity={0.2}
            distance={2.4}
            decay={1}
          />

          {/* Emerald receptacle / ovary base */}
          <mesh
            geometry={assets.receptacleGeo}
            material={assets.stemMat}
            position={[0, -0.012, 0]}
          />

          {/* 3 Outer Sepals (0°, 120°, 240°) */}
          {[0, 1, 2].map((i) => (
            <group key={`outer-${i}`} rotation={[0, (i * Math.PI * 2) / 3, 0]}>
              <mesh
                ref={(el) => {
                  if (el) {
                    outerPetalsRef.current[i] = el
                    if (!el.morphTargetInfluences) el.morphTargetInfluences = [0, 0]
                  }
                }}
                geometry={assets.outerPetalGeo}
                material={assets.petalMat}
                morphTargetInfluences={[0, 0]}
              />
            </group>
          ))}

          {/* 3 Inner Petals (60°, 180°, 300°) */}
          {[0, 1, 2].map((i) => (
            <group key={`inner-${i}`} rotation={[0, ((i + 0.5) * Math.PI * 2) / 3, 0]}>
              <mesh
                ref={(el) => {
                  if (el) {
                    innerPetalsRef.current[i] = el
                    if (!el.morphTargetInfluences) el.morphTargetInfluences = [0, 0]
                  }
                }}
                geometry={assets.innerPetalGeo}
                material={assets.petalMat}
                morphTargetInfluences={[0, 0]}
              />
            </group>
          ))}

          {/* Central Pistil & Trilobed Stigma */}
          <mesh geometry={assets.pistilGeo} material={assets.stigmaMat} />
          <mesh
            geometry={assets.stigmaGeo}
            material={assets.stigmaMat}
            position={[0, 0.232, 0]}
          />

          {/* 6 Golden Stamens (Filaments + Pollen Anthers) */}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <group key={`stamen-${i}`} rotation={[0, (i * Math.PI * 2) / 6 + 0.25, 0]}>
              <group
                ref={(el) => {
                  if (el) stamenRefs.current[i] = el
                }}
              >
                <mesh geometry={assets.filament.geometry} material={assets.filamentMat} />
                <mesh
                  geometry={assets.antherGeo}
                  material={assets.antherMat}
                  position={[assets.filament.tip.x, assets.filament.tip.y, assets.filament.tip.z]}
                  rotation={[0.35, 0.2, 0.15]}
                />
              </group>
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}
