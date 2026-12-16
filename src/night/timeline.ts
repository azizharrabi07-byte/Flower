import * as THREE from 'three'
import { heightAt } from '../world/terrain'

// Pure V2 30-second timeline, 5-phase Catmull-Rom drone flight, time-of-day curves,
// and 5-stage asymmetrical Oriental Lily bloom kinematics.

export const DUR = 30
export const EXPLORE_END_T = 23.2

export type DronePhaseId = 1 | 2 | 3 | 4 | 5
export type DronePhaseSlug =
  | 'grand-reveal'
  | 'upper-garden'
  | 'middle-garden'
  | 'lower-garden'
  | 'final-transition'

export interface DronePhaseInfo {
  id: DronePhaseId
  slug: DronePhaseSlug
  label: string
}

export function sm(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** C2-continuous quintic smootherstep (zero velocity & zero acceleration at endpoints). */
export function qsm(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export function dronePhaseAt(t: number): DronePhaseInfo {
  if (t < 5) return { id: 1, slug: 'grand-reveal', label: 'The Grand Reveal' }
  if (t < 10) return { id: 2, slug: 'upper-garden', label: 'The Upper Garden' }
  if (t < 15) return { id: 3, slug: 'middle-garden', label: 'The Middle Garden' }
  if (t < 20) return { id: 4, slug: 'lower-garden', label: 'The Lower Garden' }
  return { id: 5, slug: 'final-transition', label: 'Final Transition' }
}

export function todAt(t: number) {
  return {
    dusk: sm(15.5, 19.2, t) * (1 - sm(20.0, 23.2, t)),
    night: sm(19.2, 23.6, t),
    bloom: Math.max(0, t - 21.8),
  }
}

// Waypoints [x, altitudeAboveTerrain, z] spanning ~74m across all 5 cinematic phases
const POS_KNOTS: [number, number, number][] = [
  [16.0, 17.5, 44.0], // Phase 1 start: high wide aerial establish
  [8.6, 11.2, 34.5],  // Phase 1 descent
  [1.8, 5.8, 25.0],   // Phase 2 start: upper valley entry
  [-5.8, 3.3, 17.5],  // Phase 2 pan across upper garden
  [-5.2, 2.35, 11.0], // Phase 3 start: sweeping into middle valley
  [2.2, 1.72, 4.5],   // Phase 3 mid-valley cross-sweep
  [5.4, 1.38, -1.5],  // Phase 4 start: descending into foreground canopy
  [3.6, 1.12, -7.2],  // Phase 4 intimate lower flower glide
  [2.4, 0.96, -11.2], // Phase 5 arrival toward lily glade
  [2.15, 0.86, -14.2], // Final calm resting eye position
]

const LOOK_KNOTS: [number, number, number][] = [
  [-1.5, 1.2, -16.0], // Wide panorama view down the entire valley
  [-2.8, 1.0, 2.0],
  [-3.2, 0.9, 9.0],
  [-0.8, 0.85, 8.5],  // Gentle sideways pan revealing upper flower arrangements
  [-2.0, 0.9, 1.0],
  [3.5, 0.9, -6.5],
  [2.2, 0.78, -9.8],
  [1.8, 0.76, -14.2],
  [2.75, 0.78, -17.6],
  [3.42, 0.76, -20.06], // Aligns cleanly along final forward vector
]

function toWorldCurve(knots: [number, number, number][]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    knots.map(([x, alt, z]) => new THREE.Vector3(x, heightAt(x, z) + alt, z)),
    false,
    'centripetal',
    0.5,
  )
}

export const DRONE_POS_CURVE = toWorldCurve(POS_KNOTS)
export const DRONE_LOOK_CURVE = toWorldCurve(LOOK_KNOTS)

/**
 * Maps elapsed story time t in [0..30s] to normalized spline progress u in [0..1]
 * with graceful aerial pacing in Phase 1-3, intimate deceleration in Phase 4, and
 * a C2-smooth cushion stop by EXPLORE_END_T (23.2s).
 */
export function droneSplineProgress(t: number): number {
  const s = Math.max(0, Math.min(t / EXPLORE_END_T, 1))
  if (s >= 1) return 1
  if (s <= 0) return 0
  // Smooth aerial flow high above the valley, decelerating naturally as altitude drops
  const mono = 0.65 * (1 - Math.pow(1 - s, 1.45)) + 0.35 * qsm(0, 1, s)
  return Math.max(0, Math.min(1, mono))
}

const _p = new THREE.Vector3()
const _l = new THREE.Vector3()

/**
 * Evaluates deterministic drone camera position, look target, and flat forward vector at time t.
 * Dual centripetal Catmull-Rom splines provide zero sharp turns, zero shaking, and smooth transitions.
 */
export function sampleDronePose(
  t: number,
  posOut = new THREE.Vector3(),
  lookOut = new THREE.Vector3(),
  fwdOut = new THREE.Vector3(),
) {
  const ct = Math.max(0, Math.min(t, DUR))
  const u = droneSplineProgress(ct)

  DRONE_POS_CURVE.getPointAt(u, _p)
  DRONE_LOOK_CURVE.getPointAt(u, _l)

  // During Phase 5 (21.6s -> 26.8s), smoothly lift gaze +0.48m at 6m distance so the starry
  // "Lilly" sky crowns the upper frame while the 3D Oriental Lily fills the lower foreground.
  const finaleLift = 0.48 * qsm(21.6, 26.8, ct)
  _l.y += finaleLift

  posOut.copy(_p)
  lookOut.copy(_l)

  fwdOut.copy(_l).sub(_p).setY(0)
  if (fwdOut.lengthSq() < 1e-6) {
    fwdOut.set(0.21, 0, -0.977)
  } else {
    fwdOut.normalize()
  }
  return fwdOut
}

export interface LilyGrowthState {
  stem: number
  leafUnfurl: number
  budSwell: number
  headTurn: number
  bloomOpen: number
  glow: number
  quoteOpacity: number
}

/** Five-stage botanical Oriental Lily timeline across the 30s composition. */
export function lilyGrowthAt(t: number): LilyGrowthState {
  return {
    // Stage 1 -> Stage 2: recognizable green stem & closed bud are already present, then lengthen naturally
    stem: 0.78 + 0.22 * sm(19.0, 23.0, t),
    leafUnfurl: sm(19.5, 23.6, t),
    budSwell: sm(20.4, 23.8, t),
    // Stage 2: flower head turns gracefully toward the camera and nods slightly
    headTurn: sm(19.6, 23.4, t),
    // Stage 3 -> Stage 4: slow, organic asymmetrical opening of all 6 petals + stamens
    bloomOpen: sm(22.4, 27.6, t),
    glow: sm(20.5, 24.8, t),
    // Stage 5: delicate fade-in of the dedicated quote after full bloom & "Lilly" settle
    quoteOpacity: sm(27.0, 29.0, t),
  }
}

export interface PetalKinematics {
  localOpen: number // 0 (closed bud) -> 1 (full Oriental reflex bloom)
  pitch: number     // rotational opening around receptacle hinge
  recurve: number   // tip reflex curl
  roll: number      // organic asymmetrical roll along petal axis
  yawJitter: number // natural individual petal spread imperfection
}

// Non-uniform staggered petal opening delays across all 6 petals:
// Outer sepals [0..2] peel away asymmetrically first, followed by inner petals [0..2].
const OUTER_DELAYS = [0.0, 0.065, 0.12]
const INNER_DELAYS = [0.175, 0.235, 0.295]
const SLOT_YAW_OFFSETS = [0.038, -0.032, 0.024, -0.036, 0.029, -0.022]
const SLOT_ROLL_BIASES = [0.06, -0.05, 0.045, -0.055, 0.04, -0.048]

export function petalKinematics(open: number, slotIndex: number, isInner: boolean): PetalKinematics {
  const halfIndex = ((slotIndex % 3) + 3) % 3
  const delay = isInner ? INNER_DELAYS[halfIndex] : OUTER_DELAYS[halfIndex]
  const raw = Math.min(1, Math.max(0, (open - delay) / (1 - delay)))
  // Smooth organic ease with slight lingering tip peel
  const localOpen = raw * raw * (3 - 2 * raw)

  const targetPitch = isInner ? 1.04 : 1.18
  const pitch = 0.1 + (targetPitch - 0.1) * localOpen
  const recurve = Math.max(0, (localOpen - 0.28) / 0.72)

  // Asymmetrical mid-bloom variation softens gently as bloom settles
  const slot = (isInner ? 3 : 0) + halfIndex
  const midBell = Math.sin(localOpen * Math.PI)
  const roll = SLOT_ROLL_BIASES[slot] * (0.45 * localOpen + 0.7 * midBell)
  const yawJitter = SLOT_YAW_OFFSETS[slot] * localOpen

  return { localOpen, pitch, recurve, roll, yawJitter }
}

export function computeLilyPlacement(
  eye: { x: number; y: number; z: number },
  fwd: { x: number; y: number; z: number },
  distance = 2.45,
) {
  return {
    x: eye.x + fwd.x * distance,
    z: eye.z + fwd.z * distance,
  }
}
