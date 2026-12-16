// Automatic device/GPU quality detection and calibrated mobile-first rendering budgets.
// V2 restores 100% of the original garden's flower varieties, instance counts, and vegetation
// density across all presets; quality presets scale ONLY rendering resolution, shadows, and post-FX.

export type QualityLevel = 'low' | 'medium' | 'high'

export interface QualityPreset {
  maxDpr: number
  shadows: number | false
  terrainSegs: number
  grass: number
  realGrass: number
  sprites: number
  maxSpritePx: number
  leaves: number
  photoFlowers: number
  photoLeaves: number
  dayNightFlowers: number
  nightFlowers: number
  fireflies: number
  fireflyGhosts: number
  pollen: number
  driftingPetals: number
  butterflies: number
  flowers3d: number
  anisotropy: number
  postprocessing: 'grade_only' | 'soft_bloom' | 'cinematic'
}

const ORIGINAL_COUNTS = {
  grass: 140000,
  realGrass: 200000,
  sprites: 380000,
  leaves: 240000,
  photoFlowers: 24000,
  photoLeaves: 13000,
  dayNightFlowers: 982,
  nightFlowers: 520,
  fireflies: 1400,
  pollen: 1600,
  driftingPetals: 160,
  butterflies: 24,
  flowers3d: 0.5,
} as const

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    ...ORIGINAL_COUNTS,
    maxDpr: 1.0,
    shadows: false,
    terrainSegs: 120,
    maxSpritePx: 96,
    fireflyGhosts: 2,
    anisotropy: 2,
    postprocessing: 'grade_only',
  },
  medium: {
    ...ORIGINAL_COUNTS,
    maxDpr: 1.35,
    shadows: 512,
    terrainSegs: 160,
    maxSpritePx: 128,
    fireflyGhosts: 3,
    anisotropy: 4,
    postprocessing: 'soft_bloom',
  },
  high: {
    ...ORIGINAL_COUNTS,
    maxDpr: 1.75,
    shadows: 1024,
    terrainSegs: 200,
    maxSpritePx: 160,
    fireflyGhosts: 4,
    anisotropy: 8,
    postprocessing: 'cinematic',
  },
}

export interface DeviceSignals {
  override?: string | null
  userAgent?: string
  gpuRenderer?: string
  coarsePointer?: boolean
  maxTouchPoints?: number
  minScreenPx?: number
  hardwareConcurrency?: number
  deviceMemoryGb?: number
}

const ENTRY_GPU_RE =
  /(Adreno.*(3\d\d|4\d\d|5\d\d|61\d|62\d|63\d)\b|Mali-G(5\d|6\d|7[0-6])\b|Mali-T|PowerVR)/i
const MOBILE_UA_RE = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i

export function detectQualityTier(signals: DeviceSignals): QualityLevel {
  if (
    signals.override === 'low' ||
    signals.override === 'medium' ||
    signals.override === 'high'
  ) {
    return signals.override
  }

  const ua = signals.userAgent || ''
  const gpu = signals.gpuRenderer || ''
  const isMobile =
    MOBILE_UA_RE.test(ua) ||
    Boolean(signals.coarsePointer) ||
    ((signals.maxTouchPoints ?? 0) > 0 && (signals.minScreenPx ?? 1080) <= 920)

  if (ENTRY_GPU_RE.test(gpu)) {
    return 'low'
  }

  if (isMobile) {
    const lowCores = (signals.hardwareConcurrency ?? 8) <= 4
    const lowMem = (signals.deviceMemoryGb ?? 6) <= 3
    return lowCores || lowMem ? 'low' : 'medium'
  }

  if ((signals.hardwareConcurrency ?? 8) <= 2 || (signals.deviceMemoryGb ?? 8) <= 2) {
    return 'low'
  }

  return 'high'
}

export function detectBrowserQuality(override?: string | null, gpuRenderer?: string): QualityLevel {
  if (typeof window === 'undefined') return 'high'
  const nav = navigator as Navigator & { deviceMemory?: number }
  return detectQualityTier({
    override,
    userAgent: navigator.userAgent,
    gpuRenderer,
    coarsePointer: window.matchMedia?.('(pointer: coarse)').matches,
    maxTouchPoints: navigator.maxTouchPoints || 0,
    minScreenPx: Math.min(window.innerWidth || 1080, window.innerHeight || 1080),
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemoryGb: nav.deviceMemory,
  })
}
