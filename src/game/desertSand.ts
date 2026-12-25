import * as THREE from 'three';
import type { PerfTier } from './perfOptimizer';

export type SandQualityTier = 'high' | 'medium' | 'low';

export function resolveSandQualityTier(
  perfTier: PerfTier,
  isTouchDevice: boolean,
  isSoftwareGl: boolean
): SandQualityTier {
  if (isSoftwareGl || perfTier === 'eco') return 'low';
  if (isTouchDevice || perfTier === 'performance') return 'medium';
  return perfTier === 'balanced' ? 'medium' : 'high';
}

export interface RustSandMaterialHandle {
  material: THREE.MeshPhongMaterial;
  update: (
    elapsed: number,
    sunDir: THREE.Vector3,
    nightFactor: number,
    quality: SandQualityTier
  ) => void;
  dispose: () => void;
}

export interface RustSandOptions {
  /** Base tint applied before rust canyon macro blending (default 0xd46331). */
  baseColor?: number;
  /** How strongly vertex colors modulate the macro blend (default 0.85). */
  vertexColorStrength?: number;
  /** Ripple relief intensity multiplier (default 1.0). */
  rippleStrength?: number;
  /** Quartz micro-sparkle intensity multiplier (default 1.0). */
  sparkleStrength?: number;
  /** Initial quality tier. */
  initialQuality?: SandQualityTier;
}

/**
 * Generates procedural textures for wind wisps, footprints, repulsor tracks, and dust puffs.
 */
function createSandFxTextures() {
  // 1. Drifting wind-blown sand wisp ribbon (256x64 tapered alpha streak)
  const wispC = document.createElement('canvas');
  wispC.width = 256;
  wispC.height = 64;
  const wCtx = wispC.getContext('2d')!;
  wCtx.clearRect(0, 0, 256, 64);
  for (let i = 0; i < 6; i++) {
    const cx = 42 + i * 34 + (i % 2) * 8;
    const cy = 34 + Math.sin(i * 1.9) * 5;
    const rx = 56 + (i % 3) * 14;
    const ry = 18 + (i % 2) * 6;
    const g = wCtx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    g.addColorStop(0, 'rgba(232, 134, 78, 0.42)');
    g.addColorStop(0.5, 'rgba(204, 98, 48, 0.18)');
    g.addColorStop(1, 'rgba(180, 72, 32, 0.0)');
    wCtx.save();
    wCtx.translate(cx, cy);
    wCtx.scale(1, ry / rx);
    wCtx.fillStyle = g;
    wCtx.beginPath();
    wCtx.arc(0, 0, rx, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.restore();
  }
  const wispTex = new THREE.CanvasTexture(wispC);
  wispTex.wrapS = THREE.ClampToEdgeWrapping;
  wispTex.wrapT = THREE.ClampToEdgeWrapping;
  wispTex.needsUpdate = true;

  // 2. Boot footprint indent decal (128x128 recessed sole + raised sand rim)
  const fpC = document.createElement('canvas');
  fpC.width = 128;
  fpC.height = 128;
  const fCtx = fpC.getContext('2d')!;
  fCtx.clearRect(0, 0, 128, 128);
  // Subtle displaced rim highlight around heel & forefoot
  fCtx.fillStyle = 'rgba(218, 126, 70, 0.22)';
  fCtx.beginPath();
  fCtx.ellipse(64, 48, 28, 36, 0, 0, Math.PI * 2);
  fCtx.fill();
  // Darkened iron-oxide sole depression
  const heelG = fCtx.createRadialGradient(64, 88, 3, 64, 88, 22);
  heelG.addColorStop(0, 'rgba(72, 24, 10, 0.72)');
  heelG.addColorStop(0.75, 'rgba(84, 30, 12, 0.45)');
  heelG.addColorStop(1, 'rgba(84, 30, 12, 0.0)');
  fCtx.fillStyle = heelG;
  fCtx.beginPath();
  fCtx.ellipse(64, 88, 20, 18, 0, 0, Math.PI * 2);
  fCtx.fill();

  const toeG = fCtx.createRadialGradient(64, 42, 4, 64, 42, 28);
  toeG.addColorStop(0, 'rgba(68, 22, 9, 0.76)');
  toeG.addColorStop(0.72, 'rgba(82, 28, 11, 0.48)');
  toeG.addColorStop(1, 'rgba(82, 28, 11, 0.0)');
  fCtx.fillStyle = toeG;
  fCtx.beginPath();
  fCtx.ellipse(64, 42, 23, 28, 0, 0, Math.PI * 2);
  fCtx.fill();

  const fpTex = new THREE.CanvasTexture(fpC);
  fpTex.needsUpdate = true;

  // 3. Twin speeder repulsor/tread brushed wake decal (128x128)
  const trC = document.createElement('canvas');
  trC.width = 128;
  trC.height = 128;
  const tCtx = trC.getContext('2d')!;
  tCtx.clearRect(0, 0, 128, 128);
  const drawGroove = (cx: number, width: number, alpha: number) => {
    const g = tCtx.createLinearGradient(cx - width, 0, cx + width, 0);
    g.addColorStop(0, 'rgba(218, 122, 66, 0.0)');
    g.addColorStop(0.18, 'rgba(218, 122, 66, 0.16)');
    g.addColorStop(0.5, `rgba(74, 26, 11, ${alpha})`);
    g.addColorStop(0.82, 'rgba(218, 122, 66, 0.16)');
    g.addColorStop(1, 'rgba(218, 122, 66, 0.0)');
    tCtx.fillStyle = g;
    tCtx.fillRect(cx - width, 0, width * 2, 128);
  };
  drawGroove(34, 22, 0.48);
  drawGroove(94, 22, 0.48);
  // Subtle center repulsor sand sweep
  const midG = tCtx.createLinearGradient(44, 0, 84, 0);
  midG.addColorStop(0, 'rgba(92, 34, 14, 0.0)');
  midG.addColorStop(0.5, 'rgba(92, 34, 14, 0.18)');
  midG.addColorStop(1, 'rgba(92, 34, 14, 0.0)');
  tCtx.fillStyle = midG;
  tCtx.fillRect(44, 0, 40, 128);
  // Fade top & bottom softly so segments chain seamlessly without sharp seams
  tCtx.globalCompositeOperation = 'destination-in';
  const vFade = tCtx.createLinearGradient(0, 0, 0, 128);
  vFade.addColorStop(0, 'rgba(255,255,255,0)');
  vFade.addColorStop(0.22, 'rgba(255,255,255,1)');
  vFade.addColorStop(0.78, 'rgba(255,255,255,1)');
  vFade.addColorStop(1, 'rgba(255,255,255,0)');
  tCtx.fillStyle = vFade;
  tCtx.fillRect(0, 0, 128, 128);
  tCtx.globalCompositeOperation = 'source-over';
  const trackTex = new THREE.CanvasTexture(trC);
  trackTex.needsUpdate = true;

  // 4. Soft organic rust-sand dust puff sprite (128x128)
  const dpC = document.createElement('canvas');
  dpC.width = 128;
  dpC.height = 128;
  const dCtx = dpC.getContext('2d')!;
  dCtx.clearRect(0, 0, 128, 128);
  const lobes = [
    { x: 64, y: 64, r: 52, a: 0.42 },
    { x: 46, y: 58, r: 34, a: 0.3 },
    { x: 82, y: 66, r: 32, a: 0.28 },
    { x: 62, y: 46, r: 28, a: 0.24 },
  ];
  for (const l of lobes) {
    const g = dCtx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
    g.addColorStop(0, `rgba(224, 118, 62, ${l.a})`);
    g.addColorStop(0.55, `rgba(186, 78, 36, ${l.a * 0.45})`);
    g.addColorStop(1, 'rgba(148, 54, 24, 0.0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    dCtx.fill();
  }
  const dustPuffTex = new THREE.CanvasTexture(dpC);
  dustPuffTex.needsUpdate = true;

  return { wispTex, fpTex, trackTex, dustPuffTex };
}

/**
 * Extends Three.js MeshPhongMaterial via onBeforeCompile with:
 * - Deep red-orange rust canyon macro variation (breaks tiling cleanly)
 * - Slope-based exposed rust sandstone shading on steep ridges
 * - Dual-scale wind-carved ripples aligned to prevailing desert wind with distance moiré fade
 * - World-to-view ripple normal perturbation catching real-time sun, moon & point lights
 * - Subtle view-dependent quartz micro-sparkle glints (auto-scaled by quality tier)
 */
export function createRustCanyonSandMaterial(
  baseMap: THREE.Texture,
  options: RustSandOptions = {}
): RustSandMaterialHandle {
  const qualityNum =
    options.initialQuality === 'low' ? 0.0 : options.initialQuality === 'medium' ? 1.0 : 2.0;

  const uniforms = {
    uSandTime: { value: 0.0 },
    uSandSunDir: { value: new THREE.Vector3(-0.35, 0.48, -0.78).normalize() },
    uSandNightFactor: { value: 0.0 },
    uSandQuality: { value: qualityNum },
    uSandRippleStrength: { value: options.rippleStrength ?? 1.0 },
    uSandSparkleStrength: { value: options.sparkleStrength ?? 1.0 },
    uSandVertexStrength: { value: options.vertexColorStrength ?? 0.85 },
  };

  const material = new THREE.MeshPhongMaterial({
    map: baseMap,
    color: options.baseColor ?? 0xffffff,
    specular: new THREE.Color(0x462413),
    shininess: 12,
    vertexColors: true,
  });

  material.customProgramCacheKey = () => 'tatooine-rust-canyon-sand-v1';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSandTime = uniforms.uSandTime;
    shader.uniforms.uSandSunDir = uniforms.uSandSunDir;
    shader.uniforms.uSandNightFactor = uniforms.uSandNightFactor;
    shader.uniforms.uSandQuality = uniforms.uSandQuality;
    shader.uniforms.uSandRippleStrength = uniforms.uSandRippleStrength;
    shader.uniforms.uSandSparkleStrength = uniforms.uSandSparkleStrength;
    shader.uniforms.uSandVertexStrength = uniforms.uSandVertexStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vSandWorldPos;
        varying vec3 vSandWorldNormal;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 _sandWp = modelMatrix * vec4( transformed, 1.0 );
        vSandWorldPos = _sandWp.xyz;
        vSandWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uSandTime;
        uniform vec3 uSandSunDir;
        uniform float uSandNightFactor;
        uniform float uSandQuality;
        uniform float uSandRippleStrength;
        uniform float uSandSparkleStrength;
        uniform float uSandVertexStrength;
        varying vec3 vSandWorldPos;
        varying vec3 vSandWorldNormal;

        float sandHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float sandNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(sandHash21(i), sandHash21(i + vec2(1.0, 0.0)), u.x),
            mix(sandHash21(i + vec2(0.0, 1.0)), sandHash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Height + analytic horizontal gradient of wind-carved Tatooine sand ripples
        vec3 sandRippleField(vec2 p, float quality, float distFade) {
          // Primary prevailing wind vector (WSW -> ENE)
          vec2 windA = vec2(0.88, 0.47);
          vec2 perpA = vec2(-0.47, 0.88);
          float uA = dot(p, windA);
          float vA = dot(p, perpA);
          float warp = sin(vA * 0.24 + uA * 0.08) * 1.45 + sin(vA * 0.58 - uA * 0.14) * 0.45;
          float phaseA = uA * 2.15 + warp;
          // Asymmetric windward/slip-face dune ripple shape
          float hA = sin(phaseA) + 0.28 * sin(phaseA * 2.0 - 0.5);
          float dA = (cos(phaseA) + 0.56 * cos(phaseA * 2.0 - 0.5)) * 2.15;
          vec2 grad = windA * dA * 0.62;
          float h = hA * 0.62;

          // Secondary fine cross-ripple scale (disabled on low mobile tier)
          if (quality > 0.5) {
            vec2 windB = vec2(0.76, 0.65);
            vec2 perpB = vec2(-0.65, 0.76);
            float uB = dot(p, windB);
            float vB = dot(p, perpB);
            float warpB = sin(vB * 0.62 + uB * 0.18) * 0.8;
            float phaseB = uB * 4.8 + warpB;
            h += sin(phaseB) * 0.26;
            grad += windB * cos(phaseB) * 4.8 * 0.14;
          }

          return vec3(h * distFade, grad * distFade);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        // Preserve vertex colors blended softly into our deep red-orange rust canyon palette
        #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
          diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, uSandVertexStrength);
        #endif

        float _sandDist = length(cameraPosition - vSandWorldPos);
        float _sandRippleFade = (1.0 - smoothstep(18.0, 95.0, _sandDist));
        vec2 _sandXZ = vSandWorldPos.xz;

        // Multi-scale macro noise breaks up repeating sand tiles across huge dunes
        float _macroA = sandNoise(_sandXZ * 0.022);
        float _macroB = sandNoise(_sandXZ * 0.068 + vec2(17.3, 9.1));
        float _macroBlend = clamp(_macroA * 0.68 + _macroB * 0.32, 0.0, 1.0);

        // Deep red-orange rust canyon sand palette
        vec3 _troughRust = vec3(0.49, 0.18, 0.085);  // #7D2E16 iron-oxide shadow troughs
        vec3 _baseRust   = vec3(0.75, 0.29, 0.13);   // #BF4A21 deep red-orange canyon sand
        vec3 _crestOchre = vec3(0.87, 0.49, 0.24);   // #DE7D3D warm sunlit ochre crests
        vec3 _cliffRock  = vec3(0.44, 0.19, 0.105);  // exposed rust sandstone on steep slopes

        float _elevCrest = smoothstep(-0.2, 6.5, vSandWorldPos.y);
        float _flatness = smoothstep(0.66, 0.94, abs(vSandWorldNormal.y));

        vec3 _sandAlbedo = mix(_troughRust, _baseRust, smoothstep(0.18, 0.62, _macroBlend));
        _sandAlbedo = mix(_sandAlbedo, _crestOchre, smoothstep(0.55, 0.92, _macroBlend * 0.65 + _elevCrest * 0.45));

        // Subtle ripple valley/crest color contrast + wind-carved trough ambient occlusion
        vec3 _ripData = sandRippleField(_sandXZ, uSandQuality, _sandRippleFade);
        float _troughAO = mix(0.84, 1.08, clamp(_ripData.x * 0.55 + 0.5, 0.0, 1.0));
        _sandAlbedo *= _troughAO * (0.94 + _elevCrest * 0.1);

        // Darken steep canyon slopes / dune slip-faces into exposed rust rock
        _sandAlbedo = mix(_cliffRock, _sandAlbedo, mix(0.26, 1.0, _flatness));

        // Modulate procedural base texture grain subtly instead of washing it out
        float _texDetail = clamp(dot(diffuseColor.rgb, vec3(0.333)) * 1.15, 0.7, 1.2);
        diffuseColor.rgb = _sandAlbedo * _texDetail;
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        // Perturb surface normal with wind-carved sand ripples in world space -> view space
        float _nDist = length(cameraPosition - vSandWorldPos);
        float _nFade = (1.0 - smoothstep(14.0, 86.0, _nDist)) * smoothstep(0.54, 0.88, abs(vSandWorldNormal.y));
        if (_nFade > 0.01) {
          vec3 _nRip = sandRippleField(vSandWorldPos.xz, uSandQuality, _nFade);
          float _amp = 0.165 * uSandRippleStrength;
          vec3 _wN = normalize(vSandWorldNormal + vec3(-_nRip.y * _amp, 0.0, -_nRip.z * _amp));
          vec3 _vN = normalize(mat3(viewMatrix) * _wN);
          // Blend softly so we preserve underlying mesh smoothing
          normal = normalize(mix(normal, _vN, 0.88));
        }
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        // Subtle movie-style warm subsurface backlit scatter across sharp sunlit dune crests (no halo)
        if (uSandNightFactor < 0.88) {
          vec3 _wView = normalize(cameraPosition - vSandWorldPos);
          vec3 _wSun = normalize(uSandSunDir);
          float _backLit = pow(max(dot(-_wView, _wSun), 0.0), 3.0);
          float _crestMask = smoothstep(0.6, 5.2, vSandWorldPos.y) * smoothstep(0.55, 0.9, 1.0 - abs(dot(normalize(vSandWorldNormal), _wView)));
          float _sunElevFade = smoothstep(-0.02, 0.25, _wSun.y);
          reflectedLight.directDiffuse += vec3(0.95, 0.48, 0.2) * _backLit * _crestMask * _sunElevFade * 0.28 * (1.0 - uSandNightFactor);
        }
        // Subtle view-dependent quartz micro-sparkle glints driven by low golden sun
        if (uSandQuality > 0.5 && uSandSparkleStrength > 0.01 && uSandNightFactor < 0.85) {
          float _spDist = length(cameraPosition - vSandWorldPos);
          float _spFade = (1.0 - smoothstep(4.0, 42.0, _spDist)) * smoothstep(0.68, 0.96, abs(vSandWorldNormal.y));
          if (_spFade > 0.01) {
            vec3 _toCam = normalize(cameraPosition - vSandWorldPos);
            vec3 _halfVec = normalize(_toCam + normalize(uSandSunDir));
            float _sunFacing = max(dot(normalize(vSandWorldNormal), normalize(uSandSunDir)), 0.0);
            float _sunAlign = pow(max(dot(normalize(vSandWorldNormal), _halfVec), 0.0), 3.0);

            // Multi-cell quartz grain hash that shimmers naturally with viewing angle
            float _cellScale = uSandQuality > 1.5 ? 24.0 : 15.0;
            vec2 _cell = floor(vSandWorldPos.xz * _cellScale + _toCam.xz * 2.2);
            float _h1 = sandHash21(_cell);
            float _h2 = sandHash21(_cell + vec2(37.2, 14.7));
            float _twinkle = sin(_toCam.x * 16.0 + _toCam.z * 14.0 + _h2 * 6.2831 + uSandTime * 0.45) * 0.5 + 0.5;
            float _glint = smoothstep(0.955, 0.996, _h1 * (0.55 + _twinkle * 0.45));

            // Fine secondary pinpoint glint on high desktop tier
            if (uSandQuality > 1.5) {
              vec2 _cell2 = floor(vSandWorldPos.xz * 41.0 + _toCam.zx * 3.1 + vec2(9.4, 3.7));
              float _hf = sandHash21(_cell2);
              _glint += smoothstep(0.972, 0.998, _hf) * 0.65;
            }

            float _glintPower = _glint * _spFade * (0.35 + _sunFacing * 0.65) * (0.25 + _sunAlign * 0.95);
            reflectedLight.directSpecular += vec3(1.0, 0.86, 0.62) * _glintPower * 0.62 * uSandSparkleStrength * (1.0 - uSandNightFactor);
          }
        }
        `
      );
  };

  return {
    material,
    update(elapsed, sunDir, nightFactor, quality) {
      uniforms.uSandTime.value = elapsed;
      uniforms.uSandSunDir.value.copy(sunDir).normalize();
      uniforms.uSandNightFactor.value = nightFactor;
      uniforms.uSandQuality.value =
        quality === 'low' ? 0.0 : quality === 'medium' ? 1.0 : 2.0;
    },
    dispose() {
      material.dispose();
    },
  };
}

// ============================================================================
// LIVING DESERT SAND FX:
// 1. Drifting low wind-blown sand wisps hugging dune crests
// 2. Pooled boot footprints (alternating left/right, terrain-normal aligned)
// 3. Pooled twin speeder repulsor/tread sand trails
// 4. Velocity-scaled rust-sand dust puffs (speeders + sprinting on sand)
// ============================================================================

export interface DuneWispAreaConfig {
  /** Sampling function returning exact ground height (y) at world (x, z). */
  getHeight: (x: number, z: number) => number;
  /** World bounds where dune wisps are distributed. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Minimum height threshold so wisps favor elevated dune crests/ridges. */
  minCrestHeight?: number;
  /** Optional predicate skipping paved city centers or interiors. */
  shouldSkip?: (x: number, z: number) => boolean;
  /** Maximum wisps for 'high' quality tier (auto-scaled on medium/low). */
  maxWisps?: number;
}

export interface LivingDesertSandFX {
  group: THREE.Group;
  stampFootprint: (
    x: number,
    z: number,
    yaw: number,
    isRightFoot: boolean,
    getHeight: (x: number, z: number) => number,
    sprinting: boolean
  ) => void;
  stampSpeederTrail: (
    x: number,
    z: number,
    yaw: number,
    speed: number,
    isBoosting: boolean,
    getHeight: (x: number, z: number) => number
  ) => void;
  emitDustBurst: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    count: number,
    size: number
  ) => void;
  update: (
    dt: number,
    elapsed: number,
    camPos: THREE.Vector3,
    fogColor: THREE.Color,
    nightFactor: number,
    quality: SandQualityTier,
    visible: boolean
  ) => void;
  clearTrails: () => void;
  dispose: () => void;
}

interface WispInstance {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseX: number;
  baseZ: number;
  driftPhase: number;
  driftSpeed: number;
  driftSpan: number;
  baseOpacity: number;
  getHeight: (x: number, z: number) => number;
  tierIndex: number; // 0 = always, 1 = medium+, 2 = high only
}

interface DecalSlot {
  active: boolean;
  age: number;
  maxAge: number;
  baseScaleX: number;
  baseScaleZ: number;
  baseAlpha: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

interface DustParticle {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

const MAX_FOOTPRINTS = 160;
const MAX_TRACKS = 180;
const MAX_DUST = 128;

const WIND_DIR_X = 0.88;
const WIND_DIR_Z = 0.47;

// Scratch helpers (zero GC per frame)
const _up = new THREE.Vector3(0, 1, 0);
const _nTmp = new THREE.Vector3();
const _qTilt = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _mTmp = new THREE.Matrix4();
const _sTmp = new THREE.Vector3();
const _zeroScale = new THREE.Matrix4().makeScale(0, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);

function sampleNormal(
  x: number,
  z: number,
  getHeight: (x: number, z: number) => number,
  out: THREE.Vector3
) {
  const e = 0.45;
  const hL = getHeight(x - e, z);
  const hR = getHeight(x + e, z);
  const hD = getHeight(x, z - e);
  const hU = getHeight(x, z + e);
  out.set(hL - hR, 2.0 * e, hD - hU).normalize();
}

function createDecalInstancedShader(tex: THREE.Texture, maxInstances: number) {
  const alphas = new Float32Array(maxInstances);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const alphaAttr = new THREE.InstancedBufferAttribute(alphas, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAlpha', alphaAttr);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      tMap: { value: tex },
      uTint: { value: new THREE.Color(0xffffff) },
      uFogColor: { value: new THREE.Color(0xdc7f40) },
      uFogNear: { value: 38.0 },
      uFogFar: { value: 160.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vDist;
      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vDist = length(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap;
      uniform vec3 uTint;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vDist;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec4 texel = texture2D(tMap, vUv);
        float a = texel.a * vAlpha;
        if (a <= 0.005) discard;
        float fogF = smoothstep(uFogNear, uFogFar, vDist);
        vec3 col = mix(texel.rgb * uTint, uFogColor, fogF * 0.85);
        gl_FragColor = vec4(col, a * (1.0 - fogF * 0.72));
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, maxInstances);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  for (let i = 0; i < maxInstances; i++) {
    mesh.setMatrixAt(i, _zeroScale);
    alphas[i] = 0;
  }
  mesh.instanceMatrix.needsUpdate = true;
  alphaAttr.needsUpdate = true;

  return { mesh, geo, mat, alphaAttr, alphas };
}

export function createLivingDesertSandFX(wispAreas: DuneWispAreaConfig[]): LivingDesertSandFX {
  const group = new THREE.Group();
  const fxTex = createSandFxTextures();

  // 1. Drifting Low Wind-Blown Sand Wisps over Dune Crests
  const wispGeo = new THREE.PlaneGeometry(1, 1, 3, 1);
  // Subtle gentle vertical arch so wisps catch eye smoothly from low third-person angles
  const wPos = wispGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const ux = wPos.getX(i); // -0.5..0.5
    const uy = wPos.getY(i);
    wPos.setZ(i, Math.cos(ux * Math.PI) * 0.45);
    wPos.setY(i, uy * 0.92 + Math.sin(ux * Math.PI) * 0.14);
  }
  wispGeo.computeVertexNormals();

  const wisps: WispInstance[] = [];
  const windYaw = Math.atan2(WIND_DIR_X, WIND_DIR_Z) + Math.PI * 0.5;

  wispAreas.forEach((area) => {
    const count = area.maxWisps ?? 32;
    const minCrest = area.minCrestHeight ?? 0.6;
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < count * 14) {
      attempts++;
      const x = area.minX + Math.random() * (area.maxX - area.minX);
      const z = area.minZ + Math.random() * (area.maxZ - area.minZ);
      if (area.shouldSkip?.(x, z)) continue;
      const y = area.getHeight(x, z);
      if (y < minCrest && attempts < count * 7) continue;

      const mat = new THREE.MeshBasicMaterial({
        map: fxTex.wispTex,
        color: 0xe68a52,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(wispGeo, mat);
      const len = 11 + Math.random() * 14;
      const ht = 1.45 + Math.random() * 1.4;
      mesh.scale.set(len, ht, 1);
      mesh.rotation.y = windYaw + (Math.random() - 0.5) * 0.22;
      mesh.position.set(x, y + ht * 0.32, z);
      mesh.renderOrder = 3;
      group.add(mesh);

      const tierIndex = placed < 10 ? 0 : placed < 22 ? 1 : 2;
      wisps.push({
        mesh,
        mat,
        baseX: x,
        baseZ: z,
        driftPhase: Math.random(),
        driftSpeed: 0.045 + Math.random() * 0.035,
        driftSpan: 18 + Math.random() * 14,
        baseOpacity: 0.16 + Math.random() * 0.13,
        getHeight: area.getHeight,
        tierIndex,
      });
      placed++;
    }
  });

  // 2. Pooled Boot Footprints (InstancedMesh ring-buffer)
  const fpPool = createDecalInstancedShader(fxTex.fpTex, MAX_FOOTPRINTS);
  group.add(fpPool.mesh);
  const fpSlots: DecalSlot[] = Array.from({ length: MAX_FOOTPRINTS }, () => ({
    active: false,
    age: 0,
    maxAge: 20,
    baseScaleX: 0.26,
    baseScaleZ: 0.42,
    baseAlpha: 0.85,
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
  }));
  let fpCursor = 0;

  // 3. Pooled Twin Speeder Repulsor/Tread Trails (InstancedMesh ring-buffer)
  const trPool = createDecalInstancedShader(fxTex.trackTex, MAX_TRACKS);
  group.add(trPool.mesh);
  const trSlots: DecalSlot[] = Array.from({ length: MAX_TRACKS }, () => ({
    active: false,
    age: 0,
    maxAge: 14,
    baseScaleX: 2.1,
    baseScaleZ: 1.9,
    baseAlpha: 0.72,
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
  }));
  let trCursor = 0;
  let lastTrailX = -9999;
  let lastTrailZ = -9999;

  // 4. Pooled Velocity-Scaled Rust Sand Dust Puffs (single Points draw call)
  const dustParticles: DustParticle[] = Array.from({ length: MAX_DUST }, () => ({
    active: false,
    age: 0,
    maxAge: 1.1,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 1.0,
  }));
  let dustCursor = 0;
  const dustPos = new Float32Array(MAX_DUST * 3);
  const dustSize = new Float32Array(MAX_DUST);
  const dustAlpha = new Float32Array(MAX_DUST);
  for (let i = 0; i < MAX_DUST; i++) {
    dustPos[i * 3 + 1] = -999;
    dustSize[i] = 0;
    dustAlpha[i] = 0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  dustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(dustAlpha, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      tMap: { value: fxTex.dustPuffTex },
      uTint: { value: new THREE.Color(0xe6925c) },
      uPixelScale: { value: 220.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelScale;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelScale / max(-mv.z, 1.0), 0.0, 96.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap;
      uniform vec3 uTint;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.008) discard;
        vec4 texel = texture2D(tMap, gl_PointCoord);
        float a = texel.a * vAlpha;
        if (a <= 0.008) discard;
        gl_FragColor = vec4(texel.rgb * uTint, a);
      }
    `,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 4;
  group.add(dustPoints);

  function stampFootprint(
    x: number,
    z: number,
    yaw: number,
    isRightFoot: boolean,
    getHeight: (x: number, z: number) => number,
    sprinting: boolean
  ) {
    const sideSign = isRightFoot ? 1 : -1;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fx = x + rightX * sideSign * 0.14;
    const fz = z + rightZ * sideSign * 0.14;
    const fy = getHeight(fx, fz) + 0.035;

    sampleNormal(fx, fz, getHeight, _nTmp);
    _qTilt.setFromUnitVectors(_up, _nTmp);
    _qYaw.setFromAxisAngle(_yAxis, yaw + (isRightFoot ? -0.06 : 0.06));

    const slot = fpSlots[fpCursor];
    fpCursor = (fpCursor + 1) % MAX_FOOTPRINTS;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 20;
    slot.baseScaleX = sprinting ? 0.31 : 0.27;
    slot.baseScaleZ = sprinting ? 0.48 : 0.43;
    slot.baseAlpha = sprinting ? 0.92 : 0.8;
    slot.pos.set(fx, fy, fz);
    slot.quat.copy(_qTilt).multiply(_qYaw);

    _sTmp.set(slot.baseScaleX, 1, slot.baseScaleZ);
    _mTmp.compose(slot.pos, slot.quat, _sTmp);
    fpPool.mesh.setMatrixAt((fpCursor + MAX_FOOTPRINTS - 1) % MAX_FOOTPRINTS, _mTmp);
    fpPool.mesh.instanceMatrix.needsUpdate = true;

    // Subtle kick-up puff while sprinting in rust sand
    if (sprinting) {
      emitDustBurst(
        fx,
        fy + 0.06,
        fz,
        -Math.sin(yaw) * 0.55 + WIND_DIR_X * 0.4,
        0.55,
        -Math.cos(yaw) * 0.55 + WIND_DIR_Z * 0.4,
        1,
        0.65
      );
    }
  }

  function stampSpeederTrail(
    x: number,
    z: number,
    yaw: number,
    speed: number,
    isBoosting: boolean,
    getHeight: (x: number, z: number) => number
  ) {
    if (speed < 1.8) return;
    const dx = x - lastTrailX;
    const dz = z - lastTrailZ;
    if (dx * dx + dz * dz < 1.15 * 1.15) return;
    lastTrailX = x;
    lastTrailZ = z;

    // Drop trail slightly behind the hull center so it stays visible behind the speeder
    const backX = x + Math.sin(yaw) * 1.05;
    const backZ = z + Math.cos(yaw) * 1.05;
    const by = getHeight(backX, backZ) + 0.04;

    sampleNormal(backX, backZ, getHeight, _nTmp);
    _qTilt.setFromUnitVectors(_up, _nTmp);
    _qYaw.setFromAxisAngle(_yAxis, yaw);

    const idx = trCursor;
    trCursor = (trCursor + 1) % MAX_TRACKS;
    const slot = trSlots[idx];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 14;
    slot.baseScaleX = isBoosting ? 2.45 : 2.15;
    slot.baseScaleZ = 2.05;
    slot.baseAlpha = THREE.MathUtils.clamp(0.45 + (speed / 28) * 0.36 + (isBoosting ? 0.14 : 0), 0.45, 0.9);
    slot.pos.set(backX, by, backZ);
    slot.quat.copy(_qTilt).multiply(_qYaw);

    _sTmp.set(slot.baseScaleX, 1, slot.baseScaleZ);
    _mTmp.compose(slot.pos, slot.quat, _sTmp);
    trPool.mesh.setMatrixAt(idx, _mTmp);
    trPool.mesh.instanceMatrix.needsUpdate = true;

    // Velocity-scaled dust wake behind the speeder
    const puffCount = isBoosting ? 3 : speed > 10 ? 2 : 1;
    const backDirX = Math.sin(yaw);
    const backDirZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    for (let i = 0; i < puffCount; i++) {
      const side = (Math.random() - 0.5) * 1.65;
      emitDustBurst(
        backX + backDirX * 0.8 + rightX * side,
        by + 0.25 + Math.random() * 0.25,
        backZ + backDirZ * 0.8 + rightZ * side,
        backDirX * (0.8 + Math.random() * 1.2) + WIND_DIR_X * 1.4,
        0.55 + Math.random() * 0.95,
        backDirZ * (0.8 + Math.random() * 1.2) + WIND_DIR_Z * 1.4,
        1,
        (isBoosting ? 1.85 : 1.35) + Math.min(0.85, speed * 0.03)
      );
    }
  }

  function emitDustBurst(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    count: number,
    size: number
  ) {
    for (let i = 0; i < count; i++) {
      const idx = dustCursor;
      dustCursor = (dustCursor + 1) % MAX_DUST;
      const p = dustParticles[idx];
      p.active = true;
      p.age = 0;
      p.maxAge = 0.85 + Math.random() * 0.55;
      p.x = x + (Math.random() - 0.5) * 0.28;
      p.y = y + (Math.random() - 0.5) * 0.12;
      p.z = z + (Math.random() - 0.5) * 0.28;
      p.vx = vx + (Math.random() - 0.5) * 0.45;
      p.vy = vy + Math.random() * 0.35;
      p.vz = vz + (Math.random() - 0.5) * 0.45;
      p.size = size * (0.82 + Math.random() * 0.42);
    }
  }

  function clearTrails() {
    for (let i = 0; i < MAX_FOOTPRINTS; i++) {
      fpSlots[i].active = false;
      fpPool.alphas[i] = 0;
      fpPool.mesh.setMatrixAt(i, _zeroScale);
    }
    fpPool.mesh.instanceMatrix.needsUpdate = true;
    fpPool.alphaAttr.needsUpdate = true;

    for (let i = 0; i < MAX_TRACKS; i++) {
      trSlots[i].active = false;
      trPool.alphas[i] = 0;
      trPool.mesh.setMatrixAt(i, _zeroScale);
    }
    trPool.mesh.instanceMatrix.needsUpdate = true;
    trPool.alphaAttr.needsUpdate = true;
    lastTrailX = -9999;
    lastTrailZ = -9999;

    for (let i = 0; i < MAX_DUST; i++) {
      dustParticles[i].active = false;
      dustPos[i * 3 + 1] = -999;
      dustSize[i] = 0;
      dustAlpha[i] = 0;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.aSize.needsUpdate = true;
    dustGeo.attributes.aAlpha.needsUpdate = true;
  }

  function update(
    dt: number,
    elapsed: number,
    camPos: THREE.Vector3,
    fogColor: THREE.Color,
    nightFactor: number,
    quality: SandQualityTier,
    visible: boolean
  ) {
    group.visible = visible;
    if (!visible) return;

    const tierMax = quality === 'high' ? 2 : quality === 'medium' ? 1 : 0;
    const activeDustCap = quality === 'high' ? MAX_DUST : quality === 'medium' ? 68 : 32;
    const dayTint = 1.0 - nightFactor * 0.58;

    // Update decal fog tint to match horizon golden-hour haze seamlessly
    fpPool.mat.uniforms.uFogColor.value.copy(fogColor);
    trPool.mat.uniforms.uFogColor.value.copy(fogColor);
    dustMat.uniforms.uTint.value.setRGB(
      0.92 * dayTint + 0.14 * nightFactor,
      0.56 * dayTint + 0.12 * nightFactor,
      0.34 * dayTint + 0.14 * nightFactor
    );

    // 1. Update drifting low dune crest wisps
    for (let i = 0; i < wisps.length; i++) {
      const w = wisps[i];
      if (w.tierIndex > tierMax) {
        w.mesh.visible = false;
        continue;
      }
      w.driftPhase = (w.driftPhase + dt * w.driftSpeed) % 1;
      const travel = (w.driftPhase - 0.5) * w.driftSpan;
      const wx = w.baseX + WIND_DIR_X * travel;
      const wz = w.baseZ + WIND_DIR_Z * travel;
      const dist = Math.hypot(wx - camPos.x, wz - camPos.z);
      if (dist > 145) {
        w.mesh.visible = false;
        continue;
      }
      const wy = w.getHeight(wx, wz) + w.mesh.scale.y * 0.34 + Math.sin(elapsed * 0.9 + i) * 0.08;
      w.mesh.position.set(wx, wy, wz);
      const lifeFade = Math.sin(w.driftPhase * Math.PI);
      const distFade = 1.0 - THREE.MathUtils.smoothstep(dist, 72, 145);
      const nearFade = THREE.MathUtils.smoothstep(dist, 3.0, 9.0);
      w.mat.opacity = w.baseOpacity * lifeFade * distFade * nearFade * (0.48 + dayTint * 0.52);
      w.mat.color.setRGB(
        (0.92 * dayTint + 0.2 * nightFactor),
        (0.55 * dayTint + 0.16 * nightFactor),
        (0.32 * dayTint + 0.18 * nightFactor)
      );
      w.mesh.visible = w.mat.opacity > 0.01;
    }

    // 2. Fade footprints smoothly
    let fpDirty = false;
    let fpMatDirty = false;
    for (let i = 0; i < MAX_FOOTPRINTS; i++) {
      const s = fpSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        fpPool.alphas[i] = 0;
        fpPool.mesh.setMatrixAt(i, _zeroScale);
        fpMatDirty = true;
      } else {
        const life = 1.0 - s.age / s.maxAge;
        const fade = life < 0.35 ? life / 0.35 : 1.0;
        fpPool.alphas[i] = s.baseAlpha * fade * (0.65 + dayTint * 0.35);
      }
      fpDirty = true;
    }
    if (fpDirty) fpPool.alphaAttr.needsUpdate = true;
    if (fpMatDirty) fpPool.mesh.instanceMatrix.needsUpdate = true;

    // 3. Fade speeder repulsor tracks smoothly
    let trDirty = false;
    let trMatDirty = false;
    for (let i = 0; i < MAX_TRACKS; i++) {
      const s = trSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        trPool.alphas[i] = 0;
        trPool.mesh.setMatrixAt(i, _zeroScale);
        trMatDirty = true;
      } else {
        const life = 1.0 - s.age / s.maxAge;
        const fade = life < 0.4 ? life / 0.4 : 1.0;
        trPool.alphas[i] = s.baseAlpha * fade * (0.62 + dayTint * 0.38);
      }
      trDirty = true;
    }
    if (trDirty) trPool.alphaAttr.needsUpdate = true;
    if (trMatDirty) trPool.mesh.instanceMatrix.needsUpdate = true;

    // 4. Advance velocity-scaled dust puffs
    let dustDirty = false;
    for (let i = 0; i < MAX_DUST; i++) {
      const p = dustParticles[i];
      if (!p.active) continue;
      if (i >= activeDustCap) {
        p.active = false;
        dustAlpha[i] = 0;
        dustPos[i * 3 + 1] = -999;
        dustDirty = true;
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        dustAlpha[i] = 0;
        dustSize[i] = 0;
        dustPos[i * 3 + 1] = -999;
      } else {
        const u = p.age / p.maxAge;
        p.vx += (WIND_DIR_X * 1.15 - p.vx * 0.85) * dt;
        p.vz += (WIND_DIR_Z * 1.15 - p.vz * 0.85) * dt;
        p.vy -= 0.12 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        dustPos[i * 3] = p.x;
        dustPos[i * 3 + 1] = p.y;
        dustPos[i * 3 + 2] = p.z;
        dustSize[i] = p.size * (0.75 + u * 2.1);
        dustAlpha[i] = Math.sin(Math.min(1, u * 3.2) * Math.PI * 0.5) * (1.0 - u) * 0.62;
      }
      dustDirty = true;
    }
    if (dustDirty) {
      dustGeo.attributes.position.needsUpdate = true;
      dustGeo.attributes.aSize.needsUpdate = true;
      dustGeo.attributes.aAlpha.needsUpdate = true;
    }
  }

  function dispose() {
    wispGeo.dispose();
    wisps.forEach((w) => w.mat.dispose());
    fpPool.geo.dispose();
    fpPool.mat.dispose();
    trPool.geo.dispose();
    trPool.mat.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    fxTex.wispTex.dispose();
    fxTex.fpTex.dispose();
    fxTex.trackTex.dispose();
    fxTex.dustPuffTex.dispose();
  }

  return {
    group,
    stampFootprint,
    stampSpeederTrail,
    emitDustBurst,
    update,
    clearTrails,
    dispose,
  };
}
