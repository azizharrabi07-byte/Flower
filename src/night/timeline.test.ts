import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {
  DUR,
  EXPLORE_END_T,
  sm,
  qsm,
  dronePhaseAt,
  todAt,
  droneSplineProgress,
  sampleDronePose,
  lilyGrowthAt,
  petalKinematics,
  computeLilyPlacement,
} from './timeline'
import { detectQualityTier, QUALITY_PRESETS } from '../utils/deviceQuality'

test('smoothstep and quintic smoothstep clamp and ease smoothly', () => {
  assert.equal(sm(5, 10, 0), 0)
  assert.equal(sm(5, 10, 5), 0)
  assert.equal(sm(5, 10, 7.5), 0.5)
  assert.equal(sm(5, 10, 10), 1)
  assert.equal(sm(5, 10, 15), 1)

  assert.equal(qsm(4, 12, 0), 0)
  assert.equal(qsm(4, 12, 8), 0.5)
  assert.equal(qsm(4, 12, 14), 1)
  assert.ok(qsm(0, 10, 0.05) < 2e-6)
  assert.ok(1 - qsm(0, 10, 9.95) < 2e-6)
  assert.ok(qsm(0, 10, 0.05) < sm(0, 10, 0.05) * 0.1)
})

test('dronePhaseAt and todAt cover all 5 phases across the 30s timeline', () => {
  assert.equal(DUR, 30)
  assert.equal(dronePhaseAt(1).id, 1)
  assert.equal(dronePhaseAt(7).id, 2)
  assert.equal(dronePhaseAt(12).id, 3)
  assert.equal(dronePhaseAt(17).id, 4)
  assert.equal(dronePhaseAt(25).id, 5)

  assert.deepEqual(todAt(0), { dusk: 0, night: 0, bloom: 0 })
  assert.deepEqual(todAt(14), { dusk: 0, night: 0, bloom: 0 })
  assert.ok(todAt(19.2).dusk > 0.9)
  assert.equal(todAt(24).night, 1)
  assert.equal(todAt(24).dusk, 0)
  assert.ok(Math.abs(todAt(DUR).bloom - 8.2) < 1e-9)
})

test('sampleDronePose glides continuously from high aerial reveal down to finale with zero jumps', () => {
  const startPos = new THREE.Vector3()
  const startLook = new THREE.Vector3()
  sampleDronePose(0, startPos, startLook)
  assert.ok(startPos.y > 15, `expected high aerial establishing altitude, got ${startPos.y}`)
  assert.ok(startPos.distanceTo(startLook) > 45, 'expected wide valley look distance in Phase 1')

  const prevPos = startPos.clone()
  const prevFwd = sampleDronePose(0, new THREE.Vector3(), new THREE.Vector3())
  let prevU = droneSplineProgress(0)
  let maxStepDist = 0
  let maxYawDelta = 0
  const dt = 0.05

  const curPos = new THREE.Vector3()
  const curLook = new THREE.Vector3()
  for (let t = dt; t <= DUR; t += dt) {
    const u = droneSplineProgress(t)
    assert.ok(u >= prevU - 1e-12, `spline progress reversed at t=${t}`)
    prevU = u

    const curFwd = sampleDronePose(t, curPos, curLook)
    const stepDist = curPos.distanceTo(prevPos)
    const yawDelta = Math.acos(Math.max(-1, Math.min(1, curFwd.dot(prevFwd))))
    maxStepDist = Math.max(maxStepDist, stepDist)
    maxYawDelta = Math.max(maxYawDelta, yawDelta)

    prevPos.copy(curPos)
    prevFwd.copy(curFwd)
  }

  assert.ok(maxStepDist < 0.45, `camera speed step must remain smooth, got ${maxStepDist}`)
  assert.ok(maxYawDelta < 0.03, `camera angular turn per 50ms must stay gentle, got ${maxYawDelta}`)

  const settlePos = new THREE.Vector3()
  const settleLook = new THREE.Vector3()
  sampleDronePose(EXPLORE_END_T, settlePos, settleLook)
  const endPos = new THREE.Vector3()
  const endLook = new THREE.Vector3()
  sampleDronePose(DUR, endPos, endLook)
  assert.ok(settlePos.distanceTo(endPos) < 1e-6, 'camera position stays calmly anchored during finale')
  assert.ok(endLook.y > settleLook.y + 0.25, 'gaze rises gently toward starry sky in Phase 5')
})

test('lilyGrowthAt preserves visible bud early and blooms progressively in Phase 5', () => {
  const bud = lilyGrowthAt(19.5)
  assert.ok(bud.stem >= 0.78 && bud.stem < 0.85, 'bud stage should stand on a visible natural stem')
  assert.equal(bud.bloomOpen, 0)
  assert.equal(bud.quoteOpacity, 0)

  const mid = lilyGrowthAt(25.0)
  assert.equal(mid.stem, 1)
  assert.ok(mid.bloomOpen > 0.35 && mid.bloomOpen < 0.65)
  assert.equal(mid.quoteOpacity, 0)

  const finale = lilyGrowthAt(DUR)
  assert.equal(finale.stem, 1)
  assert.equal(finale.bloomOpen, 1)
  assert.equal(finale.headTurn, 1)
  assert.equal(finale.glow, 1)
  assert.equal(finale.quoteOpacity, 1)
})

test('petalKinematics gives all 6 petals staggered asymmetrical opening', () => {
  const outer0 = petalKinematics(0.25, 0, false)
  const outer1 = petalKinematics(0.25, 1, false)
  const outer2 = petalKinematics(0.25, 2, false)
  const inner0 = petalKinematics(0.25, 0, true)
  const inner2 = petalKinematics(0.25, 2, true)

  assert.ok(outer0.localOpen > outer1.localOpen && outer1.localOpen > outer2.localOpen)
  assert.ok(outer2.localOpen > inner0.localOpen)
  assert.ok(inner0.localOpen > inner2.localOpen)
  assert.notEqual(outer0.roll, outer1.roll)

  const openOuter = petalKinematics(1, 0, false)
  assert.ok(openOuter.pitch > 1.1)
  assert.equal(openOuter.recurve, 1)
})

test('computeLilyPlacement projects directly along camera forward vector', () => {
  const pos = computeLilyPlacement({ x: 10, y: 2, z: -20 }, { x: 0.6, y: 0, z: -0.8 }, 2.45)
  assert.ok(Math.abs(pos.x - 11.47) < 1e-9)
  assert.ok(Math.abs(pos.z - -21.96) < 1e-9)
})

test('QUALITY_PRESETS restore 100% of original flower counts on every tier while scaling rendering cost', () => {
  for (const tier of ['low', 'medium', 'high'] as const) {
    assert.equal(QUALITY_PRESETS[tier].photoFlowers, 24000)
    assert.equal(QUALITY_PRESETS[tier].photoLeaves, 13000)
    assert.equal(QUALITY_PRESETS[tier].sprites, 380000)
    assert.equal(QUALITY_PRESETS[tier].leaves, 240000)
    assert.equal(QUALITY_PRESETS[tier].grass, 140000)
    assert.equal(QUALITY_PRESETS[tier].realGrass, 200000)
    assert.equal(QUALITY_PRESETS[tier].dayNightFlowers, 982)
    assert.equal(QUALITY_PRESETS[tier].nightFlowers, 520)
    assert.equal(QUALITY_PRESETS[tier].fireflies, 1400)
    assert.equal(QUALITY_PRESETS[tier].butterflies, 24)
  }

  assert.equal(QUALITY_PRESETS.low.shadows, false)
  assert.equal(QUALITY_PRESETS.low.postprocessing, 'grade_only')
  assert.equal(QUALITY_PRESETS.medium.postprocessing, 'soft_bloom')
  assert.equal(QUALITY_PRESETS.high.postprocessing, 'cinematic')

  assert.equal(
    detectQualityTier({
      userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36',
      gpuRenderer: 'Adreno (TM) 610',
      coarsePointer: true,
    }),
    'low',
  )
  assert.equal(
    detectQualityTier({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36',
      gpuRenderer: 'Mali-G715',
      coarsePointer: true,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
    }),
    'medium',
  )
})
