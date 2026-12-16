import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, DepthOfField } from '@react-three/postprocessing'
import { Suspense, useEffect, useRef } from 'react'
import { Terrain, Grass, SpriteFlowers, LeafSprites, SpriteScale, Sky, Clouds, SUN, FOG } from './world/Landscape'
import { Pollen, DriftingPetals, LightRays } from './world/Atmosphere'
import Flowers from './flowers/Flowers'
import PhotoFlowers from './garden/PhotoFlowers'
import Butterflies from './creatures/Butterflies'
import Rabbits from './creatures/Rabbits'
import CameraDirector from './camera/CameraDirector'
import { windUniforms } from './shaders/wind'
import { live, useValley } from './store'
import { reel, tod } from './night/tod'
import { NightGrade } from './night/NightGrade'
import Fireflies from './night/Fireflies'
import NightFlowers from './night/NightFlowers'
import FireflyHearts from './night/FireflyHearts'
import DayNightFlowers from './night/DayNightFlowers'
import RealGrass from './night/RealGrass'
import { ReelDriver, ReelCamera, updateOverlay } from './night/Reel'
import OrientalLily from './lily/OrientalLily'
import { LILY_POS, LILY_FACE_YAW } from './night/lilyAnchor'
import { isSoftwareGl, afterDraw } from './utils/webgl'
import { QUALITY_PRESETS } from './utils/deviceQuality'
import * as THREE from 'three'

const DAY_SUN = new THREE.Vector3(-0.5, 0.2, -0.84).normalize()
const DAY_FOG = new THREE.Color('#e9c59a')

function Clock({ isStory }) {
  useFrame((_, dt) => {
    live.time = isStory ? 40 + reel.t : live.time + Math.min(dt, 0.05)
    windUniforms.uTime.value = live.time
    if (isStory) updateOverlay(reel.t)
  }, -10)
  return null
}

function ExploreStateReset() {
  const { scene, advance, gl } = useThree()
  useEffect(() => {
    tod.uDusk.value = 0
    tod.uNight.value = 0
    tod.uBloomT.value = 0
    SUN.copy(DAY_SUN)
    FOG.color.copy(DAY_FOG)
    if (scene?.fog) scene.fog.color.copy(DAY_FOG)

    if (!isSoftwareGl) return
    let cancelled = false
    let timeoutId = 0
    let raf = 0
    const step = () => {
      if (cancelled || document.hidden) return
      advance(performance.now())
      timeoutId = afterDraw(gl.getContext(), step)
    }
    const onVisibility = () => {
      if (!document.hidden && !cancelled) {
        cancelAnimationFrame(raf)
        clearTimeout(timeoutId)
        raf = requestAnimationFrame(step)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    raf = requestAnimationFrame(step)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [scene, advance, gl])
  return null
}

const SUNSET_C = new THREE.Color('#ff7a4a'), MOON_C = new THREE.Color('#bcd0ff')
/** warm sun whose shadow frustum follows the camera when directional shadows are active */
function Sun({ mapSize, castShadow }) {
  const light = useRef()
  useFrame(({ camera }) => {
    const l = light.current
    if (!l) return
    l.target.position.set(camera.position.x, camera.position.y - 1, camera.position.z - 6)
    l.position.copy(l.target.position).addScaledVector(SUN, 40)
    l.target.updateMatrixWorld()
    const n = tod.uNight.value, d = tod.uDusk.value
    l.intensity = 2.3 * (1 - 0.35 * d) * (1 - 0.25 * n)
    l.color.set('#ffb877').lerp(SUNSET_C, d).lerp(MOON_C, n)
  })
  const size = typeof mapSize === 'number' ? mapSize : 512
  return (
    <directionalLight
      ref={light}
      intensity={2.3}
      color="#ffb877"
      castShadow={castShadow}
      shadow-mapSize={[size, size]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-camera-left={-14}
      shadow-camera-right={14}
      shadow-camera-top={14}
      shadow-camera-bottom={-14}
      shadow-camera-near={1}
      shadow-camera-far={90}
    />
  )
}

const FX = new URLSearchParams(window.location.search).get('fx') !== '0' // ?fx=0 turns off post effects (debugging)

export default function World({ quality = 'high' }) {
  const mode = useValley((s) => s.mode)
  const isStory = mode === 'story'
  const q = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high
  const castShadow = Boolean(q.shadows) && !isSoftwareGl

  return (
    <>
      <Clock isStory={isStory} />
      <SpriteScale />
      <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />
      <hemisphereLight args={['#ffd9b4', '#4f6a2a', 1.05]} />
      <Sun mapSize={q.shadows} castShadow={castShadow} />
      <Sky />
      <Clouds />
      <Terrain segments={q.terrainSegs} />
      <Grass count={q.grass} />
      {isStory && !location.search.includes('nog') && <RealGrass blades={q.realGrass} />}
      <LeafSprites count={q.leaves} maxPointPx={Math.round(q.maxSpritePx * 0.85)} />
      <SpriteFlowers count={q.sprites} maxPointPx={q.maxSpritePx} />
      <Flowers density={q.flowers3d} />
      <Suspense fallback={null}>
        <PhotoFlowers
          quality={quality}
          flowerCount={q.photoFlowers}
          leafCount={q.photoLeaves}
          anisotropy={q.anisotropy}
        />
      </Suspense>
      {!isStory && <Rabbits />}
      {!location.search.includes('nob') && <Butterflies count={q.butterflies} castShadow={castShadow} />}
      <Pollen count={q.pollen} />
      <DriftingPetals count={q.driftingPetals} />
      <LightRays />

      {/* Centerpiece procedural 3D Oriental Lily beneath Lilly's name */}
      <OrientalLily position={LILY_POS} faceYaw={LILY_FACE_YAW} alwaysOpen={!isStory} castShadow={castShadow} />

      {isStory ? <><ReelDriver /><ReelCamera /></> : <><ExploreStateReset /><CameraDirector /></>}
      {isStory && (
        <Suspense fallback={null}>
          <DayNightFlowers count={q.dayNightFlowers} anisotropy={q.anisotropy} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <NightFlowers count={q.nightFlowers} anisotropy={q.anisotropy} />
      </Suspense>
      <Fireflies count={q.fireflies} />
      {isStory && <FireflyHearts text="Lilly" ghosts={q.fireflyGhosts} />}

      {FX && (
        <EffectComposer
          key={q.postprocessing}
          multisampling={q.postprocessing === 'cinematic' && !isSoftwareGl ? 2 : 0}
        >
          {q.postprocessing === 'cinematic' && !isSoftwareGl ? (
            <DepthOfField worldFocusDistance={4.5} worldFocusRange={9} bokehScale={1.8} />
          ) : (
            <></>
          )}
          <NightGrade />
          {q.postprocessing !== 'grade_only' ? (
            <Bloom
              mipmapBlur
              luminanceThreshold={0.92}
              luminanceSmoothing={0.3}
              intensity={q.postprocessing === 'soft_bloom' ? 0.22 : 0.24}
              radius={0.55}
            />
          ) : (
            <></>
          )}
          <Vignette
            eskil={false}
            offset={0.35}
            darkness={q.postprocessing === 'grade_only' ? 0.38 : 0.42}
          />
        </EffectComposer>
      )}
    </>
  )
}
