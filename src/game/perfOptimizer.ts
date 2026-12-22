export type PerfTier = 'high' | 'balanced' | 'performance' | 'eco';

export interface PerfConfig {
  tier: PerfTier;
  pixelRatioCap: number;
  shadowMapInterval: number;
  broadcastIntervalSec: number;
  hudIntervalSec: number;
  ambientParticlesEnabled: boolean;
}

export const PERF_CONFIGS: Record<PerfTier, PerfConfig> = {
  high: {
    tier: 'high',
    pixelRatioCap: 2.0,
    shadowMapInterval: 20,
    broadcastIntervalSec: 0.05,
    hudIntervalSec: 0.28,
    ambientParticlesEnabled: true,
  },
  balanced: {
    tier: 'balanced',
    pixelRatioCap: 2.0,
    shadowMapInterval: 26,
    broadcastIntervalSec: 0.066,
    hudIntervalSec: 0.34,
    ambientParticlesEnabled: true,
  },
  performance: {
    tier: 'performance',
    pixelRatioCap: 1.5,
    shadowMapInterval: 32,
    broadcastIntervalSec: 0.085,
    hudIntervalSec: 0.42,
    ambientParticlesEnabled: true,
  },
  eco: {
    tier: 'eco',
    pixelRatioCap: 1.25,
    shadowMapInterval: 40,
    broadcastIntervalSec: 0.12,
    hudIntervalSec: 0.50,
    ambientParticlesEnabled: false,
  },
};

const TIER_ORDER: PerfTier[] = ['high', 'balanced', 'performance', 'eco'];

export interface PerfGovernor {
  tier: PerfTier;
  emaFrameMs: number;
  sampleCount: number;
  stableGoodSamples: number;
  stableSlowSamples: number;
  lastChangeElapsed: number;
}

/**
 * Picks an initial per-player quality tier based on device hints so
 * desktop and mobile GPUs render crisp native resolution without blur.
 */
export function selectInitialPerfTier(opts: {
  isSoftwareGl?: boolean;
  isTouchDevice?: boolean;
  hardwareConcurrency?: number;
}): PerfTier {
  if (opts.isSoftwareGl) return 'performance';
  const cores = opts.hardwareConcurrency ?? 8;
  if (opts.isTouchDevice) {
    return cores <= 4 ? 'performance' : 'balanced';
  }
  return 'high';
}

export function createPerfGovernor(initialTier: PerfTier = 'high'): PerfGovernor {
  return {
    tier: initialTier,
    emaFrameMs: 16.7,
    sampleCount: 0,
    stableGoodSamples: 0,
    stableSlowSamples: 0,
    lastChangeElapsed: 0,
  };
}

/**
 * Feeds one raw frame duration (in ms) and adapts non-resolution budgets
 * (shadows, particles, broadcast/HUD intervals) without causing blurry DPR drops.
 * Returns `true` if the tier changed.
 */
export function recordPerfSample(
  gov: PerfGovernor,
  rawFrameMs: number,
  elapsedSec: number
): boolean {
  if (!Number.isFinite(rawFrameMs) || rawFrameMs <= 0) return false;
  const clampedMs = Math.min(rawFrameMs, 100);
  gov.sampleCount += 1;
  const alpha = gov.sampleCount <= 16 ? 0.2 : 0.08;
  gov.emaFrameMs = gov.emaFrameMs + (clampedMs - gov.emaFrameMs) * alpha;

  if (gov.sampleCount < 35 || elapsedSec - gov.lastChangeElapsed < 3.0) {
    return false;
  }

  const idx = TIER_ORDER.indexOf(gov.tier);

  if (gov.emaFrameMs > 20.5 && idx < TIER_ORDER.length - 1) {
    gov.stableSlowSamples += 1;
    gov.stableGoodSamples = 0;
    if (gov.stableSlowSamples >= 24) {
      gov.tier = TIER_ORDER[idx + 1];
      gov.stableSlowSamples = 0;
      gov.lastChangeElapsed = elapsedSec;
      return true;
    }
    return false;
  }

  if (gov.emaFrameMs < 15.0 && idx > 0) {
    gov.stableGoodSamples += 1;
    gov.stableSlowSamples = 0;
    if (gov.stableGoodSamples >= 75) {
      gov.tier = TIER_ORDER[idx - 1];
      gov.stableGoodSamples = 0;
      gov.lastChangeElapsed = elapsedSec;
      return true;
    }
    return false;
  }

  gov.stableSlowSamples = Math.max(0, gov.stableSlowSamples - 1);
  gov.stableGoodSamples = Math.max(0, gov.stableGoodSamples - 1);
  return false;
}

export function getPerfConfig(tier: PerfTier): PerfConfig {
  return PERF_CONFIGS[tier];
}

/**
 * Only render the secondary offscreen podrace broadcast camera when the player
 * can actually see arena jumbotrons or personal seat podium monitors.
 */
export function shouldRenderPodraceBroadcast(opts: {
  zone: string;
  isSeated: boolean;
  spectatorCamMode: 'stand' | 'trackside' | 'follow';
  playerZ: number;
}): boolean {
  if (opts.zone !== 'mos_espa') return false;
  if (opts.isSeated) {
    return opts.spectatorCamMode === 'stand';
  }
  // Inside the enclosed ground-floor lobby under the stands, no screen is visible.
  return opts.playerZ <= 42.5;
}

/**
 * Seated spectators looking directly at personal monitors get full 60fps broadcast
 * refresh on real GPUs, while walking around the plaza uses the adaptive tier cadence.
 */
export function getEffectiveBroadcastIntervalSec(
  perfCfg: PerfConfig,
  opts: { isSeated: boolean; spectatorCamMode: 'stand' | 'trackside' | 'follow'; isSoftwareGl?: boolean }
): number {
  if (opts.isSoftwareGl) return Math.max(perfCfg.broadcastIntervalSec, 0.1);
  if (opts.isSeated && opts.spectatorCamMode === 'stand') {
    return Math.min(perfCfg.broadcastIntervalSec, 0.033);
  }
  return perfCfg.broadcastIntervalSec;
}

/**
 * Golden rule matching Three.js camera forward (-sin(camYaw), -cos(camYaw))
 * with character body forward (+sin(playerYaw), +cos(playerYaw)).
 */
export function cameraYawForBodyYaw(bodyYaw: number): number {
  return bodyYaw + Math.PI;
}
