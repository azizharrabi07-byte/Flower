import { create } from 'zustand'
import { detectBrowserQuality } from './utils/deviceQuality'
import { gpuRendererString } from './utils/webgl'

const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
const initialQuality = detectBrowserQuality(params?.get('q'), gpuRendererString)
const autoStart = params?.get('autostart') === '1' || params?.has('reel') || params?.has('t')

// Tiny shared state for UI <-> 3D. Per-frame values live in refs/uniforms, never here.
export const useValley = create((set) => ({
  entered: autoStart,  // true after clicking "Enter Lilly's Garden"
  mode: 'story',       // 'story' (cinematic journey into Lilly ending) | 'explore' (interactive walk)
  quality: initialQuality,
  started: false,      // explore-mode intro flight finished
  scrolled: 0,         // 0..1 journey progress (coarse, for the UI)
  focus: null,         // { name, latin, position } while exploring a flower
  sound: false,
  storyEnded: false,   // true once t >= 28.0 so subtle ending actions appear
  replaySeq: 0,
  set: (p) => set(p),
}))

// per-frame shared values (no React re-renders)
export const live = {
  time: 0,
  pointer: { x: 0, y: -100, z: 0, active: 0 },
  flowerHeads: [],     // [{ x, y, z, type, scale }] — butterflies land on these, clicks pick them
  headSets: {},        // flowerHeads is the union of these (3D flowers + photo flowers)
}

export function setHeads(key, list) {
  live.headSets[key] = list
  live.flowerHeads = Object.values(live.headSets).flat()
}
