import * as THREE from 'three'

export interface LilyTextures {
  petalMap: THREE.CanvasTexture
  petalBump: THREE.CanvasTexture
  leafMap: THREE.CanvasTexture
}

/**
 * Generates high-resolution procedural textures for the Oriental Lily:
 * - Creamy white outer margins with soft blush-pink midrib band
 * - Pale lime-green nectar furrow at the base
 * - Subtle botanical veins and crimson-rose throat papillae/freckles
 */
export function createLilyTextures(): LilyTextures {
  const size = 512

  // 1. Petal Color Map (SRGB)
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = size
  colorCanvas.height = size
  const ctx = colorCanvas.getContext('2d')!

  // Base creamy pearl white
  ctx.fillStyle = '#fff8fb'
  ctx.fillRect(0, 0, size, size)

  // Rich blush-pink longitudinal midrib band fading smoothly to creamy white margins
  // Canvas y=0 is top (v=1 tip), y=size is bottom (v=0 base)
  const blushGrad = ctx.createLinearGradient(0, size, 0, 0)
  blushGrad.addColorStop(0.0, 'rgba(196, 224, 134, 0.96)') // lime-cream nectar throat at base
  blushGrad.addColorStop(0.16, 'rgba(248, 168, 198, 0.94)')
  blushGrad.addColorStop(0.48, 'rgba(232, 92, 146, 0.96)')
  blushGrad.addColorStop(0.80, 'rgba(246, 174, 206, 0.78)')
  blushGrad.addColorStop(1.0, 'rgba(255, 244, 250, 0.96)')

  // Horizontal mask so the margins stay pearl white while the center glows blush-pink
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = size
  maskCanvas.height = size
  const mctx = maskCanvas.getContext('2d')!
  mctx.fillStyle = blushGrad
  mctx.fillRect(0, 0, size, size)

  // Fade pink smoothly toward left/right white margins
  mctx.globalCompositeOperation = 'destination-in'
  const sideGrad = mctx.createLinearGradient(0, 0, size, 0)
  sideGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)')
  sideGrad.addColorStop(0.16, 'rgba(255,255,255,0.28)')
  sideGrad.addColorStop(0.34, 'rgba(255,255,255,0.92)')
  sideGrad.addColorStop(0.5, 'rgba(255,255,255,1.0)')
  sideGrad.addColorStop(0.66, 'rgba(255,255,255,0.92)')
  sideGrad.addColorStop(0.84, 'rgba(255,255,255,0.28)')
  sideGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)')
  mctx.fillStyle = sideGrad
  mctx.fillRect(0, 0, size, size)

  ctx.drawImage(maskCanvas, 0, 0)

  // Subtle central midrib highlight & soft lime throat groove
  const groove = ctx.createLinearGradient(0, size, 0, size * 0.55)
  groove.addColorStop(0, 'rgba(164, 206, 94, 0.85)')
  groove.addColorStop(0.45, 'rgba(242, 180, 206, 0.42)')
  groove.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = groove
  ctx.fillRect(size * 0.46, size * 0.55, size * 0.08, size * 0.45)

  // Bump canvas for subtle botanical veins & papillae
  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = size
  bumpCanvas.height = size
  const bctx = bumpCanvas.getContext('2d')!
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, size, size)

  // Draw graceful longitudinal veins branching gently from the midrib
  const veinCount = 18
  for (let i = -veinCount; i <= veinCount; i++) {
    const t = i / veinCount
    const xStart = size * (0.5 + t * 0.07)
    const xMid = size * (0.5 + t * 0.44)
    const xEnd = size * (0.5 + t * 0.14)

    ctx.beginPath()
    ctx.moveTo(xStart, size * 0.98)
    ctx.bezierCurveTo(xMid, size * 0.62, xMid * 0.9 + size * 0.05, size * 0.25, xEnd, size * 0.03)
    ctx.strokeStyle =
      Math.abs(t) < 0.22
        ? 'rgba(196, 62, 114, 0.34)'
        : 'rgba(218, 134, 172, 0.26)'
    ctx.lineWidth = Math.abs(t) < 0.06 ? 2.8 : 1.5
    ctx.stroke()

    bctx.beginPath()
    bctx.moveTo(xStart, size * 0.98)
    bctx.bezierCurveTo(xMid, size * 0.62, xMid * 0.9 + size * 0.05, size * 0.25, xEnd, size * 0.03)
    bctx.strokeStyle = Math.abs(t) < 0.06 ? 'rgba(235,235,235,0.72)' : 'rgba(190,190,190,0.5)'
    bctx.lineWidth = Math.abs(t) < 0.06 ? 3.2 : 1.6
    bctx.stroke()
  }

  // Deterministic pseudo-random papillae speckles near the inner throat (signature of Oriental Lilies)
  let seed = 1973
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let i = 0; i < 76; i++) {
    const along = 0.14 + Math.pow(rand(), 0.85) * 0.44 // lower-middle throat
    const across = (rand() - 0.5) * 0.42 * Math.sin(along * Math.PI)
    const cx = size * (0.5 + across)
    const cy = size * (1.0 - along)
    const r = 1.6 + rand() * 2.5

    ctx.beginPath()
    ctx.ellipse(cx, cy, r * 0.85, r * 1.5, across * 0.4, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(148, 22, 70, ${0.58 + rand() * 0.34})`
    ctx.fill()

    bctx.beginPath()
    bctx.ellipse(cx, cy, r * 0.9, r * 1.5, across * 0.4, 0, Math.PI * 2)
    bctx.fillStyle = 'rgba(248, 248, 248, 0.78)'
    bctx.fill()
  }

  // 2. Botanical Leaf Texture
  const leafCanvas = document.createElement('canvas')
  leafCanvas.width = 256
  leafCanvas.height = 256
  const lctx = leafCanvas.getContext('2d')!
  const lg = lctx.createLinearGradient(0, 256, 0, 0)
  lg.addColorStop(0, '#366e28')
  lg.addColorStop(0.5, '#4c8c38')
  lg.addColorStop(1, '#66ad4a')
  lctx.fillStyle = lg
  lctx.fillRect(0, 0, 256, 256)

  // Parallel veins characteristic of lily leaves
  for (let i = -8; i <= 8; i++) {
    const x = 128 + i * 12
    lctx.beginPath()
    lctx.moveTo(128 + i * 3, 256)
    lctx.quadraticCurveTo(x, 128, 128 + i * 2, 0)
    lctx.strokeStyle = i === 0 ? 'rgba(156, 214, 108, 0.55)' : 'rgba(28, 64, 20, 0.3)'
    lctx.lineWidth = i === 0 ? 3.2 : 1.3
    lctx.stroke()
  }

  const petalMap = new THREE.CanvasTexture(colorCanvas)
  petalMap.colorSpace = THREE.SRGBColorSpace
  petalMap.anisotropy = 4

  const petalBump = new THREE.CanvasTexture(bumpCanvas)
  petalBump.anisotropy = 4

  const leafMap = new THREE.CanvasTexture(leafCanvas)
  leafMap.colorSpace = THREE.SRGBColorSpace
  leafMap.anisotropy = 4

  return { petalMap, petalBump, leafMap }
}

/**
 * Evaluates a single sculpted petal vertex in local petal space:
 * +Y is outward/up along flower axis when closed, +Z is outward radial direction.
 * Includes 3 poses for smooth morph targets:
 *   stage = 0: tightly closed vertical bud
 *   stage = 1: half-open chalice
 *   stage = 2: full star bloom with signature Oriental Lily recurved tip & ruffled margin
 */
function samplePetalPoint(
  u: number, // 0 (base) -> 1 (tip)
  v: number, // 0 (left edge) -> 1 (right edge)
  isInner: boolean,
  stage: 0 | 1 | 2,
  out: THREE.Vector3,
) {
  const s = v * 2 - 1 // -1..1 across width
  const length = isInner ? 0.35 : 0.365
  const maxHalfWidth = isInner ? 0.095 : 0.078

  // Oriental lily lanceolate-ovate profile: slender claw at base, lush belly at u=0.45, pointed tip
  const profile =
    Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.78) *
    (0.24 + 0.76 * Math.sin(u * Math.PI * 0.88 + 0.14))
  const width = maxHalfWidth * profile * (1 - 0.18 * Math.pow(u, 4))

  // Midrib keel & transverse cupping
  const midribDepth = (1 - Math.abs(s)) * 0.015 * Math.sin(u * Math.PI)
  const edgeRuffle =
    stage === 0
      ? 0
      : Math.sin(u * 18.0 + (isInner ? 1.2 : 0.0)) * 0.0065 * Math.pow(Math.abs(s), 1.6) * Math.sin(u * Math.PI)

  // Spine curve along length (r = radial out, h = axial height)
  let radial = 0
  let axial = 0
  let cup = 0

  if (stage === 0) {
    // Closed bud: outer sepals cup cleanly outside inner petals with tapered apex
    const radialBase = isInner ? 0.011 : 0.022
    const bow = Math.sin(u * Math.PI) * (isInner ? 0.036 : 0.048)
    radial = radialBase + bow - Math.pow(u, 2.3) * (isInner ? 0.019 : 0.021)
    axial = u * length * (isInner ? 0.92 : 0.95)
    cup = (1 - s * s) * (isInner ? 0.016 : 0.019) * Math.sin(u * Math.PI)
  } else if (stage === 1) {
    // Half-open chalice: arching gracefully outward ~45 deg
    const arch = u * 0.62
    radial = 0.018 + Math.sin(arch) * length * 0.92 + Math.pow(u, 2.5) * 0.03
    axial = Math.cos(arch) * length * 0.88 - Math.pow(u, 2.4) * 0.03
    cup = (s * s - 0.5) * 0.014 * Math.sin(u * Math.PI)
  } else {
    // Full Oriental Lily bloom: spreads wide and curls gracefully backward at the tip
    const angle = 0.42 + u * 1.38 + Math.pow(u, 2.6) * 0.45
    // Integrate tangent angle approximately for smooth reflexed arc
    radial = 0.018 + length * (0.86 * Math.sin(Math.min(angle, 1.85)) * Math.pow(u, 0.85))
    axial = length * (0.36 * u - 0.56 * Math.pow(u, 2.35))
    cup = (s * s - 0.35) * 0.012 * Math.sin(u * Math.PI)
  }

  const x = s * width
  const y = axial - midribDepth * 0.35 + edgeRuffle
  const z = radial + cup + midribDepth * (stage === 0 ? 0.6 : -0.45)

  out.set(x, y, z)
}

/**
 * Builds a single petal BufferGeometry with two morph targets (chalice + full recurved bloom)
 * starting from the closed bud base pose.
 */
export function createLilyPetalGeometry(isInner: boolean): THREE.BufferGeometry {
  const nu = 18
  const nv = 10
  const vertCount = (nu + 1) * (nv + 1)

  const basePos = new Float32Array(vertCount * 3)
  const midPos = new Float32Array(vertCount * 3)
  const openPos = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)
  const indices: number[] = []

  const tmp = new THREE.Vector3()
  let idx = 0
  for (let i = 0; i <= nu; i++) {
    const u = i / nu
    for (let j = 0; j <= nv; j++) {
      const v = j / nv
      uvs[idx * 2] = v
      uvs[idx * 2 + 1] = u

      samplePetalPoint(u, v, isInner, 0, tmp)
      basePos[idx * 3] = tmp.x
      basePos[idx * 3 + 1] = tmp.y
      basePos[idx * 3 + 2] = tmp.z

      samplePetalPoint(u, v, isInner, 1, tmp)
      midPos[idx * 3] = tmp.x
      midPos[idx * 3 + 1] = tmp.y
      midPos[idx * 3 + 2] = tmp.z

      samplePetalPoint(u, v, isInner, 2, tmp)
      openPos[idx * 3] = tmp.x
      openPos[idx * 3 + 1] = tmp.y
      openPos[idx * 3 + 2] = tmp.z

      idx++
    }
  }

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j
      const b = a + nv + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(basePos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()

  const midGeo = new THREE.BufferGeometry()
  midGeo.setAttribute('position', new THREE.BufferAttribute(midPos, 3))
  midGeo.setIndex(indices)
  midGeo.computeVertexNormals()

  const openGeo = new THREE.BufferGeometry()
  openGeo.setAttribute('position', new THREE.BufferAttribute(openPos, 3))
  openGeo.setIndex(indices)
  openGeo.computeVertexNormals()

  geo.morphAttributes.position = [
    new THREE.BufferAttribute(midPos, 3),
    new THREE.BufferAttribute(openPos, 3),
  ]
  geo.morphAttributes.normal = [
    midGeo.getAttribute('normal') as THREE.BufferAttribute,
    openGeo.getAttribute('normal') as THREE.BufferAttribute,
  ]

  midGeo.dispose()
  openGeo.dispose()
  return geo
}

/**
 * Builds a single lanceolate lily leaf geometry anchored at (0,0,0),
 * extending along +Z and arching naturally downward toward the tip.
 */
export function createLilyLeafGeometry(length = 0.24, width = 0.044): THREE.BufferGeometry {
  const nu = 10
  const nv = 6
  const vertCount = (nu + 1) * (nv + 1)
  const pos = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)
  const indices: number[] = []

  let k = 0
  for (let i = 0; i <= nu; i++) {
    const u = i / nu
    const w = width * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85)
    const z = u * length
    const archY = Math.sin(u * Math.PI * 0.65) * length * 0.18 - Math.pow(u, 2.2) * length * 0.26
    for (let j = 0; j <= nv; j++) {
      const v = j / nv
      const s = v * 2 - 1
      const x = s * w
      const foldY = Math.abs(s) * w * 0.36
      pos[k * 3] = x
      pos[k * 3 + 1] = archY + foldY
      pos[k * 3 + 2] = z
      uvs[k * 2] = v
      uvs[k * 2 + 1] = u
      k++
    }
  }

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j
      const b = a + nv + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Builds the natural S-curved green stem rising to the flower pedicel.
 */
export function createLilyStemGeometry(): {
  geometry: THREE.BufferGeometry
  topPoint: THREE.Vector3
  topTangent: THREE.Vector3
} {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(-0.018, 0.26, 0.01),
    new THREE.Vector3(0.016, 0.56, -0.015),
    new THREE.Vector3(0.0, 0.84, 0.02),
    new THREE.Vector3(0.0, 0.94, 0.08),
  ])

  const segs = 28
  const radial = 8
  const geometry = new THREE.TubeGeometry(curve, segs, 0.013, radial, false)

  // Taper stem gently from root (1.2x) to upper pedicel (0.72x)
  const pos = geometry.attributes.position
  const center = new THREE.Vector3()
  const vtx = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    curve.getPointAt(u, center)
    const taper = 1.25 - 0.52 * u
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j
      if (idx >= pos.count) continue
      vtx.fromBufferAttribute(pos, idx)
      vtx.sub(center).multiplyScalar(taper).add(center)
      pos.setXYZ(idx, vtx.x, vtx.y, vtx.z)
    }
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()

  return {
    geometry,
    topPoint: curve.getPointAt(1),
    topTangent: curve.getTangentAt(1).normalize(),
  }
}

/**
 * Builds one graceful arching stamen filament curve.
 */
export function createStamenFilamentGeometry(): {
  geometry: THREE.BufferGeometry
  tip: THREE.Vector3
} {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.09, 0.012),
    new THREE.Vector3(0, 0.175, 0.048),
    new THREE.Vector3(0, 0.225, 0.088),
  ])
  const geometry = new THREE.TubeGeometry(curve, 12, 0.0033, 5, false)
  return { geometry, tip: curve.getPointAt(1) }
}
