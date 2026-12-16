import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import World from './World'
import Overlay from './ui/Overlay'
import StartScreen from './ui/StartScreen'
import GardenControls from './ui/GardenControls'
import { CODE, SCENE_H } from './night/tod'
import { CodeEditor } from './night/CodeEditor'
import { ReelOverlay } from './night/Reel'
import { useValley } from './store'
import { isSoftwareGl } from './utils/webgl'
import { QUALITY_PRESETS, type QualityLevel } from './utils/deviceQuality'

function hasWebGL(): boolean {
  if (typeof document === 'undefined') return true
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

export default function App() {
  const entered = useValley((s) => s.entered)
  const mode = useValley((s) => s.mode)
  const quality = useValley((s) => s.quality) as QualityLevel
  const storyEnded = useValley((s) => s.storyEnded)
  const [webglOk] = useState(() => hasWebGL())
  const isStory = mode === 'story'
  const q = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high

  useEffect(() => {
    document.body.dataset.state = !entered ? 'start' : isStory ? (storyEnded ? 'finale' : 'story') : 'explore'
  }, [entered, isStory, storyEnded])

  const maxDpr = isSoftwareGl ? 1 : q.maxDpr
  const enableShadows = !isSoftwareGl && Boolean(q.shadows)

  if (!webglOk) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#0d0e24', color: '#f5efff', fontFamily: 'Georgia, serif', textAlign: 'center' }}>
        <div>
          <h1 style={{ margin: '0 0 10px', fontSize: 28 }}>Lilly’s Garden</h1>
          <p style={{ margin: 0, opacity: 0.85, lineHeight: 1.5 }}>
            This viewer does not support 3D WebGL graphics. Please open <strong>index.html</strong> using Chrome, Safari, Firefox, or Edge.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        data-testid="garden-viewport"
        style={
          CODE
            ? { position: 'fixed', left: 0, top: 0, width: '100%', height: SCENE_H }
            : { position: 'fixed', inset: 0 }
        }
      >
        <Canvas
          frameloop={isStory || isSoftwareGl ? 'never' : 'always'}
          shadows={enableShadows}
          dpr={[1, maxDpr]}
          gl={{
            preserveDrawingBuffer: isStory,
            antialias: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          camera={{ fov: CODE ? 48 : 55, near: 0.05, far: 2000, position: [26, 46, 118] }}
        >
          <Suspense fallback={null}>
            <World quality={quality} />
          </Suspense>
        </Canvas>
      </div>

      {CODE && (
        <>
          <style>{'html,body,#root{background:#000 !important}'}</style>
          <CodeEditor />
        </>
      )}

      {entered && (isStory ? <ReelOverlay /> : <Overlay />)}
      <StartScreen />
      <GardenControls />
    </>
  )
}
