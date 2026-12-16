import * as THREE from 'three'
import { heightAt } from '../world/terrain'
import { DUR, sampleDronePose, computeLilyPlacement } from './timeline'

export function getFinalCameraForward(): {
  eye: THREE.Vector3
  fwd: THREE.Vector3
} {
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const fwd = sampleDronePose(DUR, eye, look, new THREE.Vector3())
  return { eye, fwd }
}

const { eye, fwd } = getFinalCameraForward()
const placed = computeLilyPlacement(eye, fwd, 2.6)

export const FINAL_EYE = { x: eye.x, z: eye.z }

export const LILY_POS: [number, number, number] = [
  placed.x,
  heightAt(placed.x, placed.z),
  placed.z,
]

// Face the flower gently toward the final camera position
export const LILY_FACE_YAW = Math.atan2(-fwd.x, -fwd.z)

export function isNearLily(x: number, z: number, radius = 0.85): boolean {
  const dx = x - LILY_POS[0]
  const dz = z - LILY_POS[2]
  return dx * dx + dz * dz < radius * radius
}

/**
 * Checks whether (x, z) lies around the Oriental Lily or inside the sightline
 * corridor between the final camera position and the lily, preventing foreground
 * flower cards and leaves from blocking the green stem and blossom.
 */
export function isInLilyClearing(
  x: number,
  z: number,
  lilyRadius = 1.2,
  corridorRadius = 1.25,
): boolean {
  if (isNearLily(x, z, lilyRadius)) return true

  const vx = LILY_POS[0] - FINAL_EYE.x
  const vz = LILY_POS[2] - FINAL_EYE.z
  const lenSq = vx * vx + vz * vz
  if (lenSq < 1e-6) return false

  const t = ((x - FINAL_EYE.x) * vx + (z - FINAL_EYE.z) * vz) / lenSq
  if (t < -0.15 || t > 1.25) return false

  const px = FINAL_EYE.x + vx * t
  const pz = FINAL_EYE.z + vz * t
  const dx = x - px
  const dz = z - pz
  return dx * dx + dz * dz < corridorRadius * corridorRadius
}

/** Places a displaced flower safely to the left/right flanks beside or behind the lily, never in front. */
export function scatterBesideLily(r1: number, r2: number, r3: number): { x: number; z: number } {
  const side = r1 < 0.5 ? -1 : 1
  const rx = -fwd.z
  const rz = fwd.x
  const lateral = side * (1.55 + r2 * 1.0)
  const depth = 0.35 + r3 * 1.5 // beside or behind the lily plane, never blocking the stem
  return {
    x: LILY_POS[0] + rx * lateral + fwd.x * depth,
    z: LILY_POS[2] + rz * lateral + fwd.z * depth,
  }
}
