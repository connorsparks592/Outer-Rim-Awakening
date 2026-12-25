import * as THREE from 'three';
import type { DayNightState } from './dayNight';

export type LightingZoneId =
  | 'cantina'
  | 'spaceport'
  | 'jundland'
  | 'mos_espa'
  | 'casino'
  | 'jabbas_palace'
  | 'player_house';

export type LightingQualityTier = 'high' | 'medium' | 'low';

export interface Xbox360LightingRig {
  rimLight: THREE.DirectionalLight;
  applyOutdoorRig: (
    dayNight: DayNightState,
    hemiLight: THREE.HemisphereLight,
    fillLight: THREE.DirectionalLight,
    keySun: THREE.DirectionalLight,
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    elapsed: number,
    enabled: boolean,
    mobileLight: boolean
  ) => void;
  applyIndoorRig: (
    zoneId: LightingZoneId,
    hemiLight: THREE.HemisphereLight,
    fillLight: THREE.DirectionalLight,
    keySun: THREE.DirectionalLight,
    renderer: THREE.WebGLRenderer,
    elapsed: number,
    enabled: boolean
  ) => void;
  renderFrame: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    enabled: boolean
  ) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  syncShadowSettings: (
    renderer: THREE.WebGLRenderer,
    keySun: THREE.DirectionalLight,
    enabled: boolean,
    isTouchDevice: boolean,
    qualityTier?: LightingQualityTier
  ) => number;
  isPostEnabled: () => boolean;
  dispose: () => void;
}

// Module-scoped scratch helpers (zero per-frame heap allocations)
const _camForward = new THREE.Vector3();
const _rimDir = new THREE.Vector3();
const _tmpSky = new THREE.Color();
const _tmpGround = new THREE.Color();
const _tmpFill = new THREE.Color();
const _tmpSun = new THREE.Color();
const _tmpRim = new THREE.Color();

// Grounded Natural Golden Hour palette — warm sunlit ochre/apricot, cool pale slate zenith, deep rust sand bounce
const _zenithSlate = new THREE.Color(0x88a7c7);
const _rustBounce = new THREE.Color(0x8a3d20);
const _nightGround = new THREE.Color(0x28211d);
const _coolFill = new THREE.Color(0x8da9c4);
const _warmApricot = new THREE.Color(0xffd29c);
const _goldenAmber = new THREE.Color(0xffa95f);
const _moonRim = new THREE.Color(0x7ca2d4);

/**
 * Natural Golden Hour lighting rig:
 * - Zero radial god rays and zero bloom halos for grounded, cinematic desert realism.
 * - Clean forward ACESFilmic rendering keeps emissives crisp and runs blazingly fast on phones.
 * - Balanced three-point sky/rust-sand hemisphere bounce + gentle cool opposite fill.
 */
export function createXbox360LightingRig(
  _renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  _camera: THREE.PerspectiveCamera,
  _initW: number,
  _initH: number,
  isSoftwareGl: boolean
): Xbox360LightingRig {
  // Subtle grazing separation light only (capped <= 0.14 so it never forms glowing halos)
  const rimLight = new THREE.DirectionalLight(0xffd29c, 0.12);
  rimLight.position.set(-18, 14, -22);
  rimLight.castShadow = false;
  scene.add(rimLight);
  scene.add(rimLight.target);

  function syncShadowSettings(
    r: THREE.WebGLRenderer,
    keySun: THREE.DirectionalLight,
    enabled: boolean,
    isTouchDevice: boolean,
    qualityTier?: LightingQualityTier
  ): number {
    if (!r.shadowMap.enabled) {
      return isSoftwareGl ? 512 : 1024;
    }
    const effectiveTier: LightingQualityTier = isSoftwareGl
      ? 'low'
      : qualityTier ?? (isTouchDevice ? 'medium' : 'high');

    const desiredType =
      enabled && effectiveTier !== 'low' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const desiredSize = isSoftwareGl
      ? 512
      : !enabled
      ? 1024
      : effectiveTier === 'high'
      ? 2048
      : effectiveTier === 'medium'
      ? 1024
      : 512;
    const desiredExtent = enabled ? (effectiveTier === 'low' ? 24 : 28) : 28;
    const desiredRadius = enabled ? (effectiveTier === 'high' ? 1.8 : 1.35) : 1.0;

    let changed = false;
    if (r.shadowMap.type !== desiredType) {
      r.shadowMap.type = desiredType;
      changed = true;
    }
    if (keySun.shadow.mapSize.x !== desiredSize || keySun.shadow.mapSize.y !== desiredSize) {
      keySun.shadow.mapSize.set(desiredSize, desiredSize);
      if (keySun.shadow.map) {
        keySun.shadow.map.dispose();
        keySun.shadow.map = null;
      }
      changed = true;
    }
    if (Math.abs(keySun.shadow.camera.right - desiredExtent) > 0.1) {
      keySun.shadow.camera.left = -desiredExtent;
      keySun.shadow.camera.right = desiredExtent;
      keySun.shadow.camera.top = desiredExtent;
      keySun.shadow.camera.bottom = -desiredExtent;
      keySun.shadow.camera.updateProjectionMatrix();
      changed = true;
    }
    keySun.shadow.radius = desiredRadius;
    keySun.shadow.bias = enabled ? -0.00022 : -0.00026;
    keySun.shadow.normalBias = enabled ? 0.032 : 0.04;
    if (changed) {
      r.shadowMap.needsUpdate = true;
    }
    return desiredSize;
  }

  function applyOutdoorRig(
    dayNight: DayNightState,
    hemiLight: THREE.HemisphereLight,
    fillLight: THREE.DirectionalLight,
    keySun: THREE.DirectionalLight,
    r: THREE.WebGLRenderer,
    cam: THREE.PerspectiveCamera,
    _elapsed: number,
    enabled: boolean,
    _mobileLight: boolean
  ) {
    if (!enabled) {
      // Classic forward lighting fallback
      hemiLight.color.copy(dayNight.hemiSkyColor);
      hemiLight.groundColor.copy(dayNight.hemiGroundColor);
      hemiLight.intensity = dayNight.hemiIntensity + 0.08;
      fillLight.color.copy(dayNight.fillColor);
      fillLight.intensity = dayNight.fillIntensity;
      keySun.color.copy(dayNight.sunColor);
      keySun.intensity = dayNight.sunIntensity * 0.92;
      rimLight.intensity = 0;
      r.toneMappingExposure = THREE.MathUtils.clamp(dayNight.exposure, 0.92, 1.08);
      return;
    }

    const n = dayNight.nightFactor;
    const isGoldenHour = Math.max(0, 1 - Math.abs(dayNight.sun1Dir.y - 0.18) / 0.36) * (1 - n);

    // 1. Natural sky-to-rust-canyon-sand hemisphere bounce (keeps shadows warm-earthy & slate, never black)
    _tmpSky.copy(dayNight.hemiSkyColor).lerp(_zenithSlate, 0.34 + n * 0.18);
    _tmpGround.copy(_rustBounce).lerp(_nightGround, n * 0.85);
    hemiLight.color.copy(_tmpSky);
    hemiLight.groundColor.copy(_tmpGround);
    hemiLight.intensity = THREE.MathUtils.lerp(0.96, 0.62, n) + isGoldenHour * 0.08;

    // 2. Gentle cool opposite horizon fill for legible sculpted rock & street props
    _tmpFill.copy(dayNight.fillColor).lerp(_coolFill, 0.42);
    fillLight.color.copy(_tmpFill);
    fillLight.intensity = THREE.MathUtils.lerp(0.42, 0.28, n);

    // 3. Restrained warm natural key sun (carves dune ripples cleanly without washing out sand)
    _tmpSun
      .copy(dayNight.sunColor)
      .lerp(isGoldenHour > 0.15 ? _goldenAmber : _warmApricot, 0.22 + isGoldenHour * 0.32);
    keySun.color.copy(_tmpSun);
    keySun.intensity = THREE.MathUtils.lerp(2.42, 0.98, n) + isGoldenHour * 0.16;

    // 4. Ultra-subtle edge separation only (no glowing golden rim halo)
    cam.getWorldDirection(_camForward);
    _rimDir.copy(dayNight.keyLightDir).negate();
    _rimDir.y = 0.5;
    _rimDir.normalize();
    rimLight.target.position.copy(cam.position).addScaledVector(_camForward, 8);
    rimLight.position.copy(rimLight.target.position).addScaledVector(_rimDir, 30);
    _tmpRim.copy(_warmApricot).lerp(_goldenAmber, isGoldenHour * 0.5).lerp(_moonRim, n);
    rimLight.color.copy(_tmpRim);
    rimLight.intensity = THREE.MathUtils.lerp(0.14, 0.08, n);

    // 5. Restrained natural filmic exposure (crisp highlights, deep rust canyon midtones)
    r.toneMappingExposure = THREE.MathUtils.clamp(0.98 + isGoldenHour * 0.05 + n * 0.04, 0.94, 1.07);
  }

  function applyIndoorRig(
    zoneId: LightingZoneId,
    hemiLight: THREE.HemisphereLight,
    fillLight: THREE.DirectionalLight,
    keySun: THREE.DirectionalLight,
    r: THREE.WebGLRenderer,
    _elapsed: number,
    enabled: boolean
  ) {
    if (!enabled) {
      if (zoneId === 'casino') {
        hemiLight.color.setHex(0xffe9c7);
        hemiLight.groundColor.setHex(0x26211c);
        hemiLight.intensity = 1.0;
        fillLight.color.setHex(0x6da8a6);
        fillLight.intensity = 0.4;
        keySun.color.setHex(0xffe4b5);
        keySun.intensity = 0.8;
      } else if (zoneId === 'jabbas_palace') {
        hemiLight.color.setHex(0xe2b487);
        hemiLight.groundColor.setHex(0x24160e);
        hemiLight.intensity = 0.82;
        fillLight.color.setHex(0x6b4c3b);
        fillLight.intensity = 0.34;
        keySun.color.setHex(0xfbbf77);
        keySun.intensity = 0.68;
      } else if (zoneId === 'player_house') {
        hemiLight.color.setHex(0xffe3be);
        hemiLight.groundColor.setHex(0x6c4223);
        hemiLight.intensity = 1.06;
        fillLight.color.setHex(0x88b4cc);
        fillLight.intensity = 0.42;
        keySun.color.setHex(0xffe0ad);
        keySun.intensity = 0.92;
      } else {
        hemiLight.color.setHex(0xf2d0aa);
        hemiLight.groundColor.setHex(0x6e3a1e);
        hemiLight.intensity = 0.94;
        fillLight.color.setHex(0x7ea8c4);
        fillLight.intensity = 0.36;
        keySun.color.setHex(0xffd79e);
        keySun.intensity = 0.86;
      }
      rimLight.intensity = 0;
      r.toneMappingExposure = zoneId === 'casino' ? 1.04 : zoneId === 'jabbas_palace' ? 0.98 : 1.02;
      return;
    }

    // Grounded lantern-warm interiors with crisp cool-slate shadows (no god rays or bloom wash)
    if (zoneId === 'casino') {
      hemiLight.color.setHex(0xf5d9b2);
      hemiLight.groundColor.setHex(0x232128);
      hemiLight.intensity = 0.88;
      fillLight.color.setHex(0x5c8c9c);
      fillLight.intensity = 0.36;
      keySun.color.setHex(0xffd49e);
      keySun.intensity = 1.04;
      rimLight.color.setHex(0xf7c98a);
      rimLight.intensity = 0.1;
      r.toneMappingExposure = 1.01;
    } else if (zoneId === 'jabbas_palace') {
      hemiLight.color.setHex(0xd69f6f);
      hemiLight.groundColor.setHex(0x1f1414);
      hemiLight.intensity = 0.72;
      fillLight.color.setHex(0x4c5a74);
      fillLight.intensity = 0.3;
      keySun.color.setHex(0xf5ab64);
      keySun.intensity = 0.96;
      rimLight.color.setHex(0xe89b52);
      rimLight.intensity = 0.12;
      r.toneMappingExposure = 0.98;
    } else if (zoneId === 'player_house') {
      hemiLight.color.setHex(0xfae0be);
      hemiLight.groundColor.setHex(0x4e3020);
      hemiLight.intensity = 0.98;
      fillLight.color.setHex(0x7398b2);
      fillLight.intensity = 0.38;
      keySun.color.setHex(0xffd8a4);
      keySun.intensity = 1.08;
      rimLight.color.setHex(0xffd7a0);
      rimLight.intensity = 0.08;
      r.toneMappingExposure = 1.02;
    } else {
      // Chalmun's Cantina: grounded amber lamps over dusty timber & slate recesses
      hemiLight.color.setHex(0xedc496);
      hemiLight.groundColor.setHex(0x3f271c);
      hemiLight.intensity = 0.84;
      fillLight.color.setHex(0x63829f);
      fillLight.intensity = 0.34;
      keySun.color.setHex(0xffcb8c);
      keySun.intensity = 1.02;
      rimLight.color.setHex(0xf5bc74);
      rimLight.intensity = 0.1;
      r.toneMappingExposure = 1.0;
    }
    rimLight.target.position.set(0, 1, 0);
    rimLight.position.set(-12, 11, -14);
  }

  function renderFrame(
    r: THREE.WebGLRenderer,
    sc: THREE.Scene,
    cam: THREE.PerspectiveCamera,
    _enabled: boolean
  ) {
    // Crisp direct forward render — zero bloom halo, zero sun-shaft pass, native mobile speed
    r.setRenderTarget(null);
    r.render(sc, cam);
  }

  function resize(_width: number, _height: number, _pixelRatio: number) {
    // No offscreen composer buffers to resize
  }

  function isPostEnabled() {
    return false;
  }

  function dispose() {
    scene.remove(rimLight);
    scene.remove(rimLight.target);
  }

  return {
    rimLight,
    applyOutdoorRig,
    applyIndoorRig,
    renderFrame,
    resize,
    syncShadowSettings,
    isPostEnabled,
    dispose,
  };
}
