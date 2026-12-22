import * as THREE from 'three';

/**
 * Full Tatooine in-game day/night cycle duration:
 * 45 real-time minutes = 2700 seconds for 24:00 -> 24:00.
 */
export const DAY_NIGHT_DURATION_SEC = 45 * 60;

/**
 * Starting time of day: 5:18 PM — iconic Tatooine binary sunset greeting players
 * straight down the Mos Eisley avenue as they exit Chalmun's Cantina.
 */
export const DEFAULT_DAY_TIME = 17.3 / 24;

export interface DayNightState {
  /** Normalized 0..1 time of day (0 = midnight, 0.25 = 6am, 0.5 = noon, 0.75 = 6pm). */
  dayTime: number;
  hours24: number;
  phaseLabel: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  timeLabel: string;
  nightFactor: number; // 0 = bright day, 1 = deep night
  zenithColor: THREE.Color;
  midColor: THREE.Color;
  horizonColor: THREE.Color;
  groundColor: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  sun1Dir: THREE.Vector3;
  sun2Dir: THREE.Vector3;
  keyLightDir: THREE.Vector3;
  fogNearScale: number;
  fogFarScale: number;
  practicalBoost: number;
  exposure: number;
}

interface SkyKeyframe {
  t: number; // 0..1
  zenith: number;
  mid: number;
  horizon: number;
  ground: number;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fillColor: number;
  fillIntensity: number;
  nightFactor: number;
  fogNearScale: number;
  fogFarScale: number;
  practicalBoost: number;
  exposure: number;
}

const KEYFRAMES: SkyKeyframe[] = [
  // 00:00 Midnight — starry indigo night, crisp silver moonlight + glowing city lanterns
  {
    t: 0.0,
    zenith: 0x071026,
    mid: 0x102040,
    horizon: 0x1f2f4d,
    ground: 0x181c26,
    fog: 0x162238,
    sunColor: 0xa6c4ff,
    sunIntensity: 0.72,
    hemiSky: 0x3b588c,
    hemiGround: 0x2c2520,
    hemiIntensity: 0.56,
    fillColor: 0x4f70a8,
    fillIntensity: 0.34,
    nightFactor: 1.0,
    fogNearScale: 0.85,
    fogFarScale: 0.86,
    practicalBoost: 1.75,
    exposure: 1.05,
  },
  // 05:00 Pre-dawn — twilight violet warming at horizon
  {
    t: 0.208,
    zenith: 0x121d3b,
    mid: 0x2f3557,
    horizon: 0x9c6556,
    ground: 0x463226,
    fog: 0x5c4a48,
    sunColor: 0xffb380,
    sunIntensity: 0.95,
    hemiSky: 0x6b7aa3,
    hemiGround: 0x5c4430,
    hemiIntensity: 0.72,
    fillColor: 0x8ea0c8,
    fillIntensity: 0.35,
    nightFactor: 0.72,
    fogNearScale: 0.9,
    fogFarScale: 0.92,
    practicalBoost: 1.35,
    exposure: 1.06,
  },
  // 06:30 Binary Dawn — apricot rose sunrise lighting up the dunes
  {
    t: 0.271,
    zenith: 0x3c78b8,
    mid: 0x8ab8db,
    horizon: 0xffb878,
    ground: 0xcc6528,
    fog: 0xec9e58,
    sunColor: 0xffdca8,
    sunIntensity: 2.05,
    hemiSky: 0xcce3ff,
    hemiGround: 0xc25f24,
    hemiIntensity: 1.05,
    fillColor: 0xffe2bd,
    fillIntensity: 0.45,
    nightFactor: 0.16,
    fogNearScale: 0.94,
    fogFarScale: 1.06,
    practicalBoost: 0.72,
    exposure: 1.06,
  },
  // 09:00 Bright Desert Morning — crisp turquoise sky & suspended orange sand haze
  {
    t: 0.375,
    zenith: 0x2d87d4,
    mid: 0x7ac3ed,
    horizon: 0xf7c288,
    ground: 0xe07b34,
    fog: 0xf0ad6c,
    sunColor: 0xfff5dc,
    sunIntensity: 2.65,
    hemiSky: 0xdff2ff,
    hemiGround: 0xd97530,
    hemiIntensity: 1.04,
    fillColor: 0xbde0ff,
    fillIntensity: 0.44,
    nightFactor: 0.0,
    fogNearScale: 0.98,
    fogFarScale: 1.12,
    practicalBoost: 0.32,
    exposure: 1.08,
  },
  // 12:30 Blazing Tatooine Midday — crisp high-res sky, luminous airborne sand haze
  {
    t: 0.52,
    zenith: 0x2682d6,
    mid: 0x78c7f2,
    horizon: 0xfcc990,
    ground: 0xe8863c,
    fog: 0xf2b574,
    sunColor: 0xfffaf0,
    sunIntensity: 2.95,
    hemiSky: 0xe8f6ff,
    hemiGround: 0xe07b34,
    hemiIntensity: 1.08,
    fillColor: 0xcce8ff,
    fillIntensity: 0.46,
    nightFactor: 0.0,
    fogNearScale: 1.04,
    fogFarScale: 1.16,
    practicalBoost: 0.24,
    exposure: 1.08,
  },
  // 16:00 Golden Desert Afternoon — rich sunlit orange sandstone & dusty amber haze
  {
    t: 0.667,
    zenith: 0x2c78c4,
    mid: 0x7cb4e0,
    horizon: 0xfcb56b,
    ground: 0xd8702c,
    fog: 0xea9a54,
    sunColor: 0xffe2a8,
    sunIntensity: 2.9,
    hemiSky: 0xcbe4ff,
    hemiGround: 0xc45e22,
    hemiIntensity: 0.94,
    fillColor: 0x9ac4f0,
    fillIntensity: 0.42,
    nightFactor: 0.0,
    fogNearScale: 0.96,
    fogFarScale: 1.08,
    practicalBoost: 0.55,
    exposure: 1.04,
  },
  // 17:18 Iconic Binary Sunset — dramatic amber-orange key light through dusty air
  {
    t: 0.721,
    zenith: 0x244d8f,
    mid: 0x926e8a,
    horizon: 0xff9845,
    ground: 0xbe5a22,
    fog: 0xdc7f40,
    sunColor: 0xffc275,
    sunIntensity: 2.55,
    hemiSky: 0xc0b2de,
    hemiGround: 0xa64e1e,
    hemiIntensity: 0.86,
    fillColor: 0x8cb0e0,
    fillIntensity: 0.46,
    nightFactor: 0.16,
    fogNearScale: 0.92,
    fogFarScale: 1.04,
    practicalBoost: 1.15,
    exposure: 1.05,
  },
  // 18:45 Deep Twilight Ember — rich coral dusk with crisp indigo shadows
  {
    t: 0.781,
    zenith: 0x1c3468,
    mid: 0x6f4d6b,
    horizon: 0xe88a5a,
    ground: 0x7d543c,
    fog: 0xa87054,
    sunColor: 0xff945c,
    sunIntensity: 1.9,
    hemiSky: 0x9e8eb8,
    hemiGround: 0x684532,
    hemiIntensity: 0.76,
    fillColor: 0x7c9cc9,
    fillIntensity: 0.42,
    nightFactor: 0.44,
    fogNearScale: 0.94,
    fogFarScale: 1.04,
    practicalBoost: 1.55,
    exposure: 1.04,
  },
  // 20:15 Dusk Blue Hour — cooling indigo sky, Mos Eisley lights blazing warm
  {
    t: 0.844,
    zenith: 0x0d1836,
    mid: 0x242f59,
    horizon: 0x5c4259,
    ground: 0x2b2429,
    fog: 0x292d45,
    sunColor: 0x98b4f0,
    sunIntensity: 0.82,
    hemiSky: 0x4c6294,
    hemiGround: 0x3b2c24,
    hemiIntensity: 0.62,
    fillColor: 0x627ab0,
    fillIntensity: 0.34,
    nightFactor: 0.88,
    fogNearScale: 0.86,
    fogFarScale: 0.88,
    practicalBoost: 1.6,
    exposure: 1.06,
  },
  // 24:00 wrap back to Midnight
  {
    t: 1.0,
    zenith: 0x071026,
    mid: 0x102040,
    horizon: 0x1f2f4d,
    ground: 0x181c26,
    fog: 0x162238,
    sunColor: 0xa6c4ff,
    sunIntensity: 0.72,
    hemiSky: 0x3b588c,
    hemiGround: 0x2c2520,
    hemiIntensity: 0.56,
    fillColor: 0x4f70a8,
    fillIntensity: 0.34,
    nightFactor: 1.0,
    fogNearScale: 0.85,
    fogFarScale: 0.86,
    practicalBoost: 1.75,
    exposure: 1.05,
  },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(out: THREE.Color, hexA: number, hexB: number, alpha: number) {
  _cA.setHex(hexA);
  _cB.setHex(hexB);
  out.copy(_cA).lerp(_cB, alpha);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function formatClock12(hours24: number): string {
  const wrapped = ((hours24 % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, '0')} ${suffix}`;
}

export function createDayNightState(): DayNightState {
  return {
    dayTime: DEFAULT_DAY_TIME,
    hours24: DEFAULT_DAY_TIME * 24,
    phaseLabel: 'DAY',
    timeLabel: formatClock12(DEFAULT_DAY_TIME * 24),
    nightFactor: 0,
    zenithColor: new THREE.Color(),
    midColor: new THREE.Color(),
    horizonColor: new THREE.Color(),
    groundColor: new THREE.Color(),
    fogColor: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunIntensity: 2.8,
    hemiSkyColor: new THREE.Color(),
    hemiGroundColor: new THREE.Color(),
    hemiIntensity: 1.3,
    fillColor: new THREE.Color(),
    fillIntensity: 0.58,
    sun1Dir: new THREE.Vector3(-0.35, 0.72, -0.58).normalize(),
    sun2Dir: new THREE.Vector3(-0.22, 0.62, -0.68).normalize(),
    keyLightDir: new THREE.Vector3(-0.35, 0.72, -0.58).normalize(),
    fogNearScale: 1.2,
    fogFarScale: 1.35,
    practicalBoost: 0.25,
    exposure: 1.1,
  };
}

/**
 * Updates `out` in-place with zero heap allocations per frame.
 */
export function computeDayNightState(dayTimeRaw: number, out: DayNightState): DayNightState {
  const t = ((dayTimeRaw % 1) + 1) % 1;
  out.dayTime = t;
  const h = t * 24;
  out.hours24 = h;
  out.timeLabel = formatClock12(h);

  if (h >= 5 && h < 7.5) out.phaseLabel = 'DAWN';
  else if (h >= 7.5 && h < 17.5) out.phaseLabel = 'DAY';
  else if (h >= 17.5 && h < 20) out.phaseLabel = 'DUSK';
  else out.phaseLabel = 'NIGHT';

  let a = KEYFRAMES[0];
  let b = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (t >= KEYFRAMES[i].t && t <= KEYFRAMES[i + 1].t) {
      a = KEYFRAMES[i];
      b = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.t - a.t);
  const rawU = THREE.MathUtils.clamp((t - a.t) / span, 0, 1);
  // Smoothstep interpolation avoids sharp color transitions between keyframes
  const u = rawU * rawU * (3 - 2 * rawU);

  lerpHex(out.zenithColor, a.zenith, b.zenith, u);
  lerpHex(out.midColor, a.mid, b.mid, u);
  lerpHex(out.horizonColor, a.horizon, b.horizon, u);
  lerpHex(out.groundColor, a.ground, b.ground, u);
  lerpHex(out.fogColor, a.fog, b.fog, u);
  lerpHex(out.sunColor, a.sunColor, b.sunColor, u);
  lerpHex(out.hemiSkyColor, a.hemiSky, b.hemiSky, u);
  lerpHex(out.hemiGroundColor, a.hemiGround, b.hemiGround, u);
  lerpHex(out.fillColor, a.fillColor, b.fillColor, u);

  out.sunIntensity = lerpNum(a.sunIntensity, b.sunIntensity, u);
  out.hemiIntensity = lerpNum(a.hemiIntensity, b.hemiIntensity, u);
  out.fillIntensity = lerpNum(a.fillIntensity, b.fillIntensity, u);
  out.nightFactor = lerpNum(a.nightFactor, b.nightFactor, u);
  out.fogNearScale = lerpNum(a.fogNearScale, b.fogNearScale, u);
  out.fogFarScale = lerpNum(a.fogFarScale, b.fogFarScale, u);
  out.practicalBoost = lerpNum(a.practicalBoost, b.practicalBoost, u);
  out.exposure = lerpNum(a.exposure, b.exposure, u);

  // Twin Tatooine binary suns arc smoothly from East (+X) through midday zenith
  // to the iconic North-Northwest horizon (-Z) so exiting Chalmun's greets players with both suns!
  // Angle = 0 at sunrise (06:00), PI/2 at noon (12:00), PI at sunset (18:00)
  const sunArc = (t - 0.25) * Math.PI * 2;
  const elev1 = Math.sin(sunArc);
  const westFactor = THREE.MathUtils.clamp((t - 0.25) / 0.5, 0, 1);
  const x1 = lerpNum(0.92, 0.13, westFactor);
  const z1 = lerpNum(-0.32, -0.96, westFactor);
  out.sun1Dir.set(x1, elev1 * 0.88, z1).normalize();

  // Companion Tatoo II sits slightly higher and to the right for the classic diagonal binary sunset
  const sunArc2 = sunArc - 0.14;
  out.sun2Dir.set(x1 + 0.13, Math.sin(sunArc2) * 0.84, z1 + 0.02).normalize();

  // Key directional light comes from the sun during day and flips cleanly to a high moon arc at night
  if (elev1 > 0.08) {
    out.keyLightDir.copy(out.sun1Dir);
  } else {
    const moonArc = sunArc + Math.PI;
    out.keyLightDir.set(Math.cos(moonArc) * 0.55, Math.max(0.38, Math.sin(moonArc) * 0.78), 0.35).normalize();
  }

  return out;
}

export interface DynamicSkyRig {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  stars: THREE.Points;
  starMat: THREE.PointsMaterial;
  update: (state: DayNightState, camPos: THREE.Vector3, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Dynamic camera-centered Tatooine sky dome with smooth atmospheric gradient,
 * soft drifting high-desert cirrus clouds, twin binary suns with warm coronas,
 * and twinkling night-sky stars.
 */
export function createDynamicSkyDome(): DynamicSkyRig {
  const group = new THREE.Group();
  group.frustumCulled = false;

  const skyGeo = new THREE.SphereGeometry(520, 40, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x2682d6) },
      uMidColor: { value: new THREE.Color(0x78c7f2) },
      uHorizonColor: { value: new THREE.Color(0xfcdab0) },
      uGroundColor: { value: new THREE.Color(0xe07b34) },
      uSun1Dir: { value: new THREE.Vector3(-0.3, 0.7, -0.6).normalize() },
      uSun2Dir: { value: new THREE.Vector3(-0.18, 0.58, -0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xfff5dc) },
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSun1Dir;
      uniform vec3 uSun2Dir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      // Cheap value noise for crisp drifting high-desert cirrus clouds
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;

        vec3 col;
        if (h >= 0.0) {
          float midBlend = smoothstep(0.0, 0.34, h);
          float zenBlend = smoothstep(0.24, 0.92, h);
          col = mix(uHorizonColor, uMidColor, midBlend);
          col = mix(col, uZenithColor, zenBlend);
        } else {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.35, h));
        }

        // High-altitude drifting desert wisps
        if (h > 0.03) {
          vec2 cuv = dir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float cloud = fbm(cuv);
          float mask = smoothstep(0.54, 0.84, cloud) * smoothstep(0.03, 0.22, h) * smoothstep(0.95, 0.45, h);
          vec3 cloudCol = mix(vec3(1.0, 0.97, 0.92), uHorizonColor * 1.15, 0.35);
          cloudCol = mix(cloudCol, vec3(0.24, 0.30, 0.44), uNightFactor * 0.85);
          col = mix(col, cloudCol, mask * (0.34 - uNightFactor * 0.16));
        }

        // Tatooine Binary Sun 1 (Tatoo I — crisp bright golden-white)
        float vis1 = smoothstep(-0.08, 0.06, uSun1Dir.y);
        float s1 = max(dot(dir, uSun1Dir), 0.0);
        float disc1 = smoothstep(0.9982, 0.9992, s1);
        float glow1 = pow(s1, 14.0) * 0.38 + pow(s1, 220.0) * 0.72;
        col += (mix(vec3(1.0, 0.92, 0.72), uSunColor, 0.5) * glow1 + vec3(1.0, 0.98, 0.92) * disc1 * 2.2) * vis1 * (1.0 - uNightFactor * 0.85);

        // Tatooine Binary Sun 2 (Tatoo II — slightly smaller warm amber-orange companion)
        float vis2 = smoothstep(-0.08, 0.06, uSun2Dir.y);
        float s2 = max(dot(dir, uSun2Dir), 0.0);
        float disc2 = smoothstep(0.9989, 0.9995, s2);
        float glow2 = pow(s2, 18.0) * 0.28 + pow(s2, 260.0) * 0.58;
        col += (vec3(1.0, 0.62, 0.30) * glow2 + vec3(1.0, 0.78, 0.50) * disc2 * 2.0) * vis2 * (1.0 - uNightFactor * 0.85);

        // Atmospheric sand haze suspended along the lower desert horizon (zero fill-rate bloat!)
        float dustBand = exp(-max(h, 0.0) * 5.2) * (1.0 - uNightFactor * 0.65);
        float dustDrift = 0.88 + 0.12 * sin(atan(dir.z, dir.x) * 3.0 + uTime * 0.18);
        vec3 sandHazeCol = mix(uHorizonColor, vec3(0.94, 0.56, 0.28), 0.42);
        col = mix(col, sandHazeCol, dustBand * 0.46 * dustDrift);

        // Subtle atmospheric horizon scatter band during dusk & dawn
        float horizonGlow = exp(-abs(h) * 6.0) * (0.22 + (1.0 - uNightFactor) * 0.12);
        col += uHorizonColor * horizonGlow * 0.2;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, material);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // Starfield for crisp Tatooine nights (twinkles gently after sunset)
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.08 + Math.random() * 0.92); // upper hemisphere only
    const r = 470;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    const tint = Math.random();
    const bright = 0.65 + Math.random() * 0.35;
    if (tint < 0.25) {
      starColors[i * 3] = bright * 0.82;
      starColors[i * 3 + 1] = bright * 0.9;
      starColors[i * 3 + 2] = bright;
    } else if (tint < 0.45) {
      starColors[i * 3] = bright;
      starColors[i * 3 + 1] = bright * 0.88;
      starColors[i * 3 + 2] = bright * 0.72;
    } else {
      starColors[i * 3] = bright;
      starColors[i * 3 + 1] = bright;
      starColors[i * 3 + 2] = bright;
    }
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.1,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  group.add(stars);

  return {
    group,
    material,
    stars,
    starMat,
    update(state: DayNightState, camPos: THREE.Vector3, elapsed: number) {
      group.position.set(camPos.x, Math.min(camPos.y * 0.2, 12), camPos.z);
      material.uniforms.uZenithColor.value.copy(state.zenithColor);
      material.uniforms.uMidColor.value.copy(state.midColor);
      material.uniforms.uHorizonColor.value.copy(state.horizonColor);
      material.uniforms.uGroundColor.value.copy(state.groundColor);
      material.uniforms.uSun1Dir.value.copy(state.sun1Dir);
      material.uniforms.uSun2Dir.value.copy(state.sun2Dir);
      material.uniforms.uSunColor.value.copy(state.sunColor);
      material.uniforms.uNightFactor.value = state.nightFactor;
      material.uniforms.uTime.value = elapsed;

      const starAlpha = THREE.MathUtils.clamp((state.nightFactor - 0.18) / 0.65, 0, 1);
      starMat.opacity = starAlpha * (0.88 + Math.sin(elapsed * 1.9) * 0.08);
      stars.visible = starAlpha > 0.01;
    },
    dispose() {
      skyGeo.dispose();
      material.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
