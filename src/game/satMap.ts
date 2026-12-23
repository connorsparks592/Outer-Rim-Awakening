import {
  CARKOON_PIT_POS,
  JABBA_COURTYARD_POS,
  JABBA_PALACE_DOOR_POS,
  JUNDLAND_LANDMARKS,
  getJundlandHeight,
} from './wastesAndArena';
import { MOS_EISLEY_DISTRICTS, ELEVATED_DECKS, STAIR_RAMPS } from './mosEisleyDetails';
import { MOS_EISLEY_ROADS, MOS_EISLEY_SPOKES } from './mosEisley';
import { TIME_TRIAL_GATES } from './timeTrial';
import { CIRCUIT_LANDMARKS, createPodraceTrackCurve } from './podrace';
import {
  PALACE_DUNGEON_CRATE_POS,
  PALACE_EV9D9_NPC_POS,
  PALACE_EXIT_PORTAL_POS,
  PALACE_GATE_SWITCH_POS,
  PALACE_HAN_CARBONITE_POS,
  PALACE_JABBA_NPC_POS,
  PALACE_PIT_GRATE_POS,
  PALACE_PIT_LIFT_POS,
} from './jabbasPalace';

export type SatMapZoneId =
  | 'cantina'
  | 'spaceport'
  | 'jundland'
  | 'mos_espa'
  | 'casino'
  | 'jabbas_palace'
  | 'player_house';

export type SatMapFilterGroup = 'landmarks' | 'transit' | 'npcs' | 'threats' | 'loot';

export type SatMapMarkerKind =
  | 'npc'
  | 'enemy'
  | 'door'
  | 'quest'
  | 'taxi'
  | 'bookie'
  | 'seat'
  | 'ticket'
  | 'casino'
  | 'sabacc'
  | 'landmark'
  | 'player'
  | 'droid_vendor'
  | 'loot'
  | 'revive'
  | 'droid_pit'
  | 'time_trial'
  | 'waypoint';

export interface SatMapMarker {
  id: string;
  zone: SatMapZoneId;
  x: number;
  z: number;
  label: string;
  subtitle?: string;
  color: string;
  kind: SatMapMarkerKind;
  group: SatMapFilterGroup;
  clampOnRadar?: boolean;
  discovered?: boolean;
  priority?: number;
  quickTravelDest?: 'spaceport' | 'jundland' | 'mos_espa';
}

export interface RadarBlipView {
  id: string;
  x: number; // normalized -1..1 in camera-oriented space
  z: number;
  label: string;
  color: string;
  kind: SatMapMarkerKind;
  clamped?: boolean;
}

export interface MapWaypoint {
  zone: SatMapZoneId;
  x: number;
  z: number;
  label: string;
}

export interface SatMapTrailPoint {
  x: number;
  z: number;
}

export interface SatMapLivePodracer {
  id: string;
  name: string;
  x: number;
  z: number;
  rank: number;
  color: string;
  dnf: boolean;
  boosting?: boolean;
}

export interface SatMapBoxFootprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SatMapCircleFootprint {
  x: number;
  z: number;
  r: number;
}

export interface SatMapGeometryInputs {
  boxes?: SatMapBoxFootprint[];
  circles?: SatMapCircleFootprint[];
}

export type SatMapGeometryRegistry = Partial<Record<SatMapZoneId | 'jabbas_palace_pit', SatMapGeometryInputs>>;

export interface SatMapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label: string;
  shortLabel: string;
  isInterior?: boolean;
}

export const ZONE_MAP_BOUNDS: Record<SatMapZoneId, SatMapBounds> = {
  spaceport: {
    minX: -94,
    maxX: 94,
    minZ: -74,
    maxZ: 114,
    label: 'Mos Eisley Spaceport',
    shortLabel: 'Mos Eisley',
  },
  jundland: {
    minX: -158,
    maxX: 158,
    minZ: -160,
    maxZ: 88,
    label: 'Jundland Wastes',
    shortLabel: 'Wastes',
  },
  jabbas_palace: {
    minX: -28,
    maxX: 24,
    minZ: -22,
    maxZ: 36,
    label: "Jabba's Palace",
    shortLabel: 'Palace',
    isInterior: true,
  },
  mos_espa: {
    minX: -280,
    maxX: 300,
    minZ: -440,
    maxZ: 140,
    label: 'Mos Espa · Boonta Eve Circuit',
    shortLabel: 'Mos Espa',
  },
  cantina: {
    minX: -16,
    maxX: 16,
    minZ: -16,
    maxZ: 16,
    label: "Chalmun's Cantina",
    shortLabel: 'Cantina',
    isInterior: true,
  },
  casino: {
    minX: -30,
    maxX: 30,
    minZ: -32,
    maxZ: 32,
    label: "Krayt's Luck Casino",
    shortLabel: 'Casino',
    isInterior: true,
  },
  player_house: {
    minX: -15,
    maxX: 15,
    minZ: -15,
    maxZ: 15,
    label: 'Personal Homestead',
    shortLabel: 'Home',
    isInterior: true,
  },
};

export const SAT_MAP_ZONE_ORDER: SatMapZoneId[] = [
  'spaceport',
  'jundland',
  'jabbas_palace',
  'mos_espa',
  'cantina',
  'casino',
  'player_house',
];

export const SAT_MAP_FILTER_META: Record<SatMapFilterGroup, { label: string; color: string }> = {
  landmarks: { label: 'Landmarks', color: '#fbbf24' },
  transit: { label: 'Gates & Taxi', color: '#2dd4bf' },
  npcs: { label: 'NPCs & Shops', color: '#38bdf8' },
  threats: { label: 'Threats', color: '#ef4444' },
  loot: { label: 'Loot', color: '#34d399' },
};

export function worldToMapUV(x: number, z: number, bounds: SatMapBounds): [number, number] {
  const u = (x - bounds.minX) / (bounds.maxX - bounds.minX);
  const v = (z - bounds.minZ) / (bounds.maxZ - bounds.minZ);
  return [u, v];
}

export function mapUVToWorld(u: number, v: number, bounds: SatMapBounds): [number, number] {
  const x = bounds.minX + u * (bounds.maxX - bounds.minX);
  const z = bounds.minZ + v * (bounds.maxZ - bounds.minZ);
  return [x, z];
}

export function projectWorldToRadar(
  wx: number,
  wz: number,
  px: number,
  pz: number,
  camYaw: number,
  radarRadius: number,
  clampEdge = false
): [number, number, boolean] {
  const cosY = Math.cos(camYaw);
  const sinY = Math.sin(camYaw);
  const dx = wx - px;
  const dz = wz - pz;
  const rx = (dx * cosY - dz * sinY) / radarRadius;
  const rz = (dx * sinY + dz * cosY) / radarRadius;
  const mag = Math.hypot(rx, rz);
  if (mag > 0.92 && clampEdge) {
    return [(rx / mag) * 0.9, (rz / mag) * 0.9, true];
  }
  return [rx, rz, false];
}

export function projectMarkersToRadarBlips(
  markers: SatMapMarker[],
  px: number,
  pz: number,
  camYaw: number,
  radarRadius: number
): RadarBlipView[] {
  const sorted = [...markers].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  const out: RadarBlipView[] = [];
  for (const m of sorted) {
    const clamp = Boolean(m.clampOnRadar);
    const [rx, rz, clamped] = projectWorldToRadar(m.x, m.z, px, pz, camYaw, radarRadius, clamp);
    if (!clamp && Math.hypot(rx, rz) > 0.95) continue;
    out.push({
      id: m.id,
      x: rx,
      z: rz,
      label: m.label,
      color: m.color,
      kind: m.kind,
      clamped,
    });
  }
  return out;
}

const mapCanvasCache = new Map<string, HTMLCanvasElement>();
let cachedPodracePts: { x: number; z: number; t: number }[] | null = null;

function getPodraceSplinePoints(): { x: number; z: number; t: number }[] {
  if (cachedPodracePts) return cachedPodracePts;
  const curve = createPodraceTrackCurve();
  const samples = 240;
  const pts: { x: number; z: number; t: number }[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const p = curve.getPointAt(t % 1);
    pts.push({ x: p.x, z: p.z, t });
  }
  cachedPodracePts = pts;
  return pts;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return (
    smoothNoise(x, y) * 0.55 +
    smoothNoise(x * 2.13, y * 2.13) * 0.28 +
    smoothNoise(x * 4.71, y * 4.71) * 0.17
  );
}

function worldRectPx(bounds: SatMapBounds, size: number, x: number, z: number, w: number, d: number) {
  const [u1, v1] = worldToMapUV(x - w / 2, z - d / 2, bounds);
  const [u2, v2] = worldToMapUV(x + w / 2, z + d / 2, bounds);
  return { x: u1 * size, y: v1 * size, w: (u2 - u1) * size, h: (v2 - v1) * size };
}

function drawLabeledZoneRect(
  ctx: CanvasRenderingContext2D,
  bounds: SatMapBounds,
  size: number,
  x: number,
  z: number,
  w: number,
  d: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5
) {
  const r = worldRectPx(bounds, size, x, z, w, d);
  ctx.fillStyle = fill;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
}

function drawWorldCircle(
  ctx: CanvasRenderingContext2D,
  bounds: SatMapBounds,
  size: number,
  x: number,
  z: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5
) {
  const [u, v] = worldToMapUV(x, z, bounds);
  const rx = (r / (bounds.maxX - bounds.minX)) * size;
  const ry = (r / (bounds.maxZ - bounds.minZ)) * size;
  ctx.beginPath();
  ctx.ellipse(u * size, v * size, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawSatBoxShadowed(
  ctx: CanvasRenderingContext2D,
  bounds: SatMapBounds,
  size: number,
  b: SatMapBoxFootprint,
  fill: string,
  stroke: string,
  shadowOffsetPx = 5,
  lineWidth = 1.4
) {
  const [u1, v1] = worldToMapUV(b.minX, b.minZ, bounds);
  const [u2, v2] = worldToMapUV(b.maxX, b.maxZ, bounds);
  const x = u1 * size;
  const y = v1 * size;
  const w = (u2 - u1) * size;
  const h = (v2 - v1) * size;
  if (w < 1.2 && h < 1.2) return;

  // SE cast shadow from NW twin suns
  ctx.fillStyle = 'rgba(20, 10, 4, 0.42)';
  ctx.fillRect(x + shadowOffsetPx, y + shadowOffsetPx, w, h);

  // Main structure roof / wall footprint
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);

  // Sunlit NW bevel + shadowed SE edge
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(x, y, w, h);

  // Inset parapet / rooftop detail for larger buildings
  if (w > 18 && h > 18) {
    ctx.fillStyle = 'rgba(255, 224, 178, 0.1)';
    ctx.fillRect(x + 2, y + 2, w - 4, 2);
    ctx.fillRect(x + 2, y + 2, 2, h - 4);
    ctx.strokeStyle = 'rgba(56, 30, 14, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
  }
}

function drawSatCircleShadowed(
  ctx: CanvasRenderingContext2D,
  bounds: SatMapBounds,
  size: number,
  c: SatMapCircleFootprint,
  baseHex: string,
  highlightHex: string,
  strokeHex: string,
  shadowOffsetPx = 4
) {
  const [u, v] = worldToMapUV(c.x, c.z, bounds);
  const cx = u * size;
  const cy = v * size;
  const rx = (c.r / (bounds.maxX - bounds.minX)) * size;
  const ry = (c.r / (bounds.maxZ - bounds.minZ)) * size;
  if (rx < 1.5) return;

  // SE cast shadow
  ctx.beginPath();
  ctx.ellipse(cx + shadowOffsetPx, cy + shadowOffsetPx, rx * 1.03, ry * 1.03, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 9, 4, 0.42)';
  ctx.fill();

  // NW spherical shading gradient (makes domes & spires pop in 3D!)
  const grad = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, rx * 0.1, cx, cy, rx * 1.05);
  grad.addColorStop(0, highlightHex);
  grad.addColorStop(0.62, baseHex);
  grad.addColorStop(1, strokeHex);

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = strokeHex;
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

function drawSubtleSatGrid(ctx: CanvasRenderingContext2D, bounds: SatMapBounds, size: number, divisions = 8) {
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.09)';
  ctx.lineWidth = 1;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(255, 224, 178, 0.35)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let i = 1; i < divisions; i += 1) {
    const f = i / divisions;
    const p = f * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
    const wx = Math.round(bounds.minX + (bounds.maxX - bounds.minX) * f);
    const wz = Math.round(bounds.minZ + (bounds.maxZ - bounds.minZ) * f);
    ctx.fillText(`${wx}`, p + 4, 4);
    ctx.fillText(`${wz}`, 4, p + 3);
  }
}

function drawMiniText(
  ctx: CanvasRenderingContext2D,
  bounds: SatMapBounds,
  size: number,
  x: number,
  z: number,
  text: string,
  color = 'rgba(255, 244, 214, 0.85)',
  pxSize = 15,
  withPill = false
) {
  const [u, v] = worldToMapUV(x, z, bounds);
  const tx = u * size;
  const ty = v * size;
  ctx.font = `700 ${pxSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (withPill) {
    const tw = ctx.measureText(text).width + 12;
    const th = pxSize + 8;
    ctx.fillStyle = 'rgba(12, 8, 5, 0.72)';
    ctx.fillRect(tx - tw / 2, ty - th / 2, tw, th);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx - tw / 2, ty - th / 2, tw, th);
  } else {
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(10, 6, 3, 0.82)';
    ctx.strokeText(text, tx, ty);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, tx, ty);
}

function renderHeightfieldLayer(
  ctx: CanvasRenderingContext2D,
  bounds: SatMapBounds,
  size: number,
  sampleH: (x: number, z: number) => number,
  mode: 'spaceport' | 'jundland' | 'mos_espa'
) {
  // Compute at 512x512 then smoothly upscale to 1024x1024 for fast instant generation + crisp vector overlays on top
  const res = 512;
  const off = document.createElement('canvas');
  off.width = res;
  off.height = res;
  const octx = off.getContext('2d')!;
  const img = octx.createImageData(res, res);
  const data = img.data;
  const stepX = (bounds.maxX - bounds.minX) / res;
  const stepZ = (bounds.maxZ - bounds.minZ) / res;
  const sampleStep = mode === 'jundland' ? 2.1 : mode === 'mos_espa' ? 4.5 : 1.3;

  for (let py = 0; py < res; py += 1) {
    const wz = bounds.minZ + (py + 0.5) * stepZ;
    for (let px = 0; px < res; px += 1) {
      const wx = bounds.minX + (px + 0.5) * stepX;
      const h = sampleH(wx, wz);
      const hx = sampleH(wx + sampleStep, wz);
      const hz = sampleH(wx, wz + sampleStep);
      const dx = (hx - h) / sampleStep;
      const dz = (hz - h) / sampleStep;

      // Twin-sun NW directional hillshade
      let shade = 0.9 - dx * 0.46 - dz * 0.39;
      shade = Math.max(0.38, Math.min(1.32, shade));

      // Wind-swept sand ripple + multi-octave fbm micro-relief
      const ripple = Math.sin((wx * 0.22 + wz * 0.36) + fbm(wx * 0.04, wz * 0.04) * 5.0) * 0.03;
      const micro = (fbm(wx * 0.08, wz * 0.08) - 0.5) * 0.14;
      shade += ripple + micro;

      let r = 186;
      let g = 138;
      let b = 88;
      if (mode === 'jundland') {
        if (h < -1.1) {
          r = 104; g = 68; b = 42;
        } else if (h > 12.0) {
          r = 122; g = 72; b = 45;
        } else if (h > 7.5) {
          r = 144; g = 90; b = 55;
        } else if (h > 3.5) {
          r = 172; g = 114; b = 68;
        } else {
          r = 204; g = 156; b = 102;
        }
      } else if (mode === 'mos_espa') {
        if (h > 10) {
          r = 126; g = 76; b = 48;
        } else if (h > 4) {
          r = 160; g = 108; b = 66;
        } else {
          r = 198; g = 152; b = 98;
        }
      } else {
        if (h > 4.2) {
          r = 126; g = 79; b = 48;
        } else if (h > 1.5) {
          r = 164; g = 115; b = 70;
        } else {
          r = 202; g = 158; b = 108;
        }
      }

      // Crisp topographic contour lines (major every 4m, minor every 2m)
      const cMinor = Math.abs((((h % 2) + 2) % 2) - 1);
      const cMajor = Math.abs((((h % 4) + 4) % 4) - 2);
      if (mode === 'jundland' || mode === 'mos_espa') {
        if (cMajor > 1.9) shade *= 0.72;
        else if (cMinor > 0.93) shade *= 0.88;
      } else if (h > 0.8 && cMinor > 0.92) {
        shade *= 0.85;
      }

      const idx = (py * res + px) * 4;
      data[idx] = clampByte(r * shade);
      data[idx + 1] = clampByte(g * shade);
      data[idx + 2] = clampByte(b * shade);
      data[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, size, size);
}

/**
 * Generates and caches a crisp 1024x1024 top-down procedural satellite map
 * built directly from real 3D heightfields, roads, tracks, decks, & collider geometry.
 */
export function getSatelliteMapCanvas(
  zone: SatMapZoneId,
  getSpaceportHeight: (x: number, z: number) => number,
  palaceLevel: 'upper' | 'pit' = 'upper',
  geometryRegistry?: SatMapGeometryRegistry
): HTMLCanvasElement {
  const geomKey = zone === 'jabbas_palace' && palaceLevel === 'pit' ? 'jabbas_palace_pit' : zone;
  const geom = geometryRegistry?.[geomKey];
  const hasGeom = Boolean(geom && ((geom.boxes?.length ?? 0) > 0 || (geom.circles?.length ?? 0) > 0));
  const cacheKey = `${zone}:${palaceLevel}:${hasGeom ? 'real' : 'base'}`;
  const cached = mapCanvasCache.get(cacheKey);
  if (cached) return cached;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const bounds = ZONE_MAP_BOUNDS[zone];

  if (zone === 'spaceport') {
    renderHeightfieldLayer(ctx, bounds, size, getSpaceportHeight, 'spaceport');

    // City hard-packed duracrete apron
    drawLabeledZoneRect(
      ctx,
      bounds,
      size,
      0,
      39,
      174,
      128,
      'rgba(166, 128, 86, 0.36)',
      'rgba(82, 48, 22, 0.65)',
      3
    );

    // Subtle tile block grid inside city walls
    ctx.strokeStyle = 'rgba(84, 52, 26, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = -80; gx <= 80; gx += 12) {
      const [u] = worldToMapUV(gx, 0, bounds);
      const [, v1] = worldToMapUV(0, -24, bounds);
      const [, v2] = worldToMapUV(0, 102, bounds);
      ctx.beginPath();
      ctx.moveTo(u * size, v1 * size);
      ctx.lineTo(u * size, v2 * size);
      ctx.stroke();
    }
    for (let gz = -20; gz <= 98; gz += 12) {
      const [u1] = worldToMapUV(-86, 0, bounds);
      const [u2] = worldToMapUV(86, 0, bounds);
      const [, v] = worldToMapUV(0, gz, bounds);
      ctx.beginPath();
      ctx.moveTo(u1 * size, v * size);
      ctx.lineTo(u2 * size, v * size);
      ctx.stroke();
    }

    // Real Mos Eisley avenues from MOS_EISLEY_ROADS
    for (const road of MOS_EISLEY_ROADS) {
      const w = road.alongZ ? road.width : road.length;
      const d = road.alongZ ? road.length : road.width;
      drawLabeledZoneRect(
        ctx,
        bounds,
        size,
        road.x,
        road.z,
        w,
        d,
        'rgba(224, 190, 140, 0.56)',
        'rgba(116, 76, 40, 0.45)',
        1.5
      );
      // Dashed lane center stripe
      const [u1, v1] = worldToMapUV(
        road.alongZ ? road.x : road.x - road.length / 2,
        road.alongZ ? road.z - road.length / 2 : road.z,
        bounds
      );
      const [u2, v2] = worldToMapUV(
        road.alongZ ? road.x : road.x + road.length / 2,
        road.alongZ ? road.z + road.length / 2 : road.z,
        bounds
      );
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(u1 * size, v1 * size);
      ctx.lineTo(u2 * size, v2 * size);
      ctx.stroke();
      ctx.restore();
    }

    // Real radial spokes from Grand Fountain Square
    for (const spoke of MOS_EISLEY_SPOKES) {
      const [u1, v1] = worldToMapUV(spoke.x1, spoke.z1, bounds);
      const [u2, v2] = worldToMapUV(spoke.x2, spoke.z2, bounds);
      const pxW = (spoke.width / (bounds.maxX - bounds.minX)) * size;
      ctx.strokeStyle = 'rgba(112, 74, 38, 0.5)';
      ctx.lineWidth = pxW + 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(u1 * size, v1 * size);
      ctx.lineTo(u2 * size, v2 * size);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(224, 190, 140, 0.58)';
      ctx.lineWidth = pxW;
      ctx.beginPath();
      ctx.moveTo(u1 * size, v1 * size);
      ctx.lineTo(u2 * size, v2 * size);
      ctx.stroke();
    }

    // Lit amber canyon trail from City Wall (z=-24) -> Jundland Wastes Gate (z=-64.5)
    drawLabeledZoneRect(
      ctx,
      bounds,
      size,
      0,
      -44.2,
      7.4,
      42,
      'rgba(232, 186, 120, 0.8)',
      'rgba(245, 158, 11, 0.85)',
      2
    );
    for (let tz = -28; tz >= -60; tz -= 6.5) {
      drawLabeledZoneRect(ctx, bounds, size, 0, tz, 4.2, 2.2, 'rgba(255, 224, 150, 0.72)');
      drawWorldCircle(ctx, bounds, size, -3.5, tz, 0.75, '#fbbf24', '#78350f', 1);
      drawWorldCircle(ctx, bounds, size, 3.5, tz, 0.75, '#fbbf24', '#78350f', 1);
    }

    // Real 3D Building Box Colliders (with cast shadows & adobe roofs)
    if (geom?.boxes) {
      for (const b of geom.boxes) {
        const w = b.maxX - b.minX;
        const d = b.maxZ - b.minZ;
        if (w < 0.8 && d < 0.8) continue;
        // Skip full-length perimeter border walls from receiving thick building inset
        const isWall = w > 25 || d > 25;
        drawSatBoxShadowed(
          ctx,
          bounds,
          size,
          b,
          isWall ? '#6d4729' : '#9c683d',
          isWall ? '#3f2411' : '#533015',
          isWall ? 3 : 5,
          isWall ? 1.2 : 1.5
        );
      }
    }

    // Real 3D Dome / Silo / Spire Circle Colliders
    if (geom?.circles) {
      for (const c of geom.circles) {
        if (c.r < 0.9) continue;
        drawSatCircleShadowed(ctx, bounds, size, c, '#a86e40', '#d8a06d', '#4c2c13', 4);
      }
    }

    // Real Elevated Rooftop Decks & Stairways (above ground buildings!)
    for (const deck of ELEVATED_DECKS) {
      drawSatBoxShadowed(
        ctx,
        bounds,
        size,
        deck,
        'rgba(196, 152, 102, 0.88)',
        '#f59e0b',
        6,
        1.8
      );
    }
    for (const stair of STAIR_RAMPS) {
      const r = worldRectPx(
        bounds,
        size,
        (stair.minX + stair.maxX) / 2,
        (stair.minZ + stair.maxZ) / 2,
        stair.maxX - stair.minX,
        stair.maxZ - stair.minZ
      );
      ctx.fillStyle = '#d4a66e';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#5a361a';
      ctx.lineWidth = 1;
      const steps = 6;
      for (let i = 1; i < steps; i += 1) {
        ctx.beginPath();
        if (stair.axis === 'x') {
          const sx = r.x + (r.w * i) / steps;
          ctx.moveTo(sx, r.y);
          ctx.lineTo(sx, r.y + r.h);
        } else {
          const sy = r.y + (r.h * i) / steps;
          ctx.moveTo(r.x, sy);
          ctx.lineTo(r.x + r.w, sy);
        }
        ctx.stroke();
      }
    }

    // Iconic Hero Footprints (exact architectural overlays)
    // Chalmun's Cantina Dome
    drawSatCircleShadowed(ctx, bounds, size, { x: 0, z: 20.5, r: 9.8 }, '#a96f42', '#e0ac75', '#4a2e16', 7);
    drawWorldCircle(ctx, bounds, size, 0, 20.5, 4.2, '#8b5732', '#f59e0b', 1.6);

    // Docking Bays 7, 94, 95 with landing markings & freighter silhouette
    const bays = [
      { x: 26, z: -10, r: 13.5, label: 'BAY 7', hasShip: false },
      { x: 66, z: 4, r: 11.8, label: 'BAY 94', hasShip: true },
      { x: 72, z: 66, r: 11.8, label: 'BAY 95', hasShip: false },
    ];
    for (const bay of bays) {
      drawWorldCircle(ctx, bounds, size, bay.x, bay.z, bay.r, '#5e422b', '#d97706', 3.5);
      drawWorldCircle(ctx, bounds, size, bay.x, bay.z, bay.r * 0.8, '#463222', 'rgba(245, 158, 11, 0.55)', 1.5);
      if (bay.hasShip) {
        // YT-1300-style freighter top-down silhouette!
        const [su, sv] = worldToMapUV(bay.x, bay.z, bounds);
        const sx = su * size;
        const sy = sv * size;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-0.4);
        ctx.fillStyle = 'rgba(20, 10, 4, 0.5)';
        ctx.beginPath();
        ctx.arc(4, 5, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0.28, Math.PI * 2 - 0.28);
        ctx.lineTo(28, -9);
        ctx.lineTo(28, -2);
        ctx.lineTo(13, -1);
        ctx.lineTo(13, 1);
        ctx.lineTo(28, 2);
        ctx.lineTo(28, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(-4, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawMiniText(ctx, bounds, size, bay.x, bay.z + bay.r - 3, bay.label, '#fde68a', 12, true);
    }

    // Grand Fountain Square water basin
    drawWorldCircle(ctx, bounds, size, 0, 66, 12.2, '#b6895b', '#4d3119', 2.5);
    drawWorldCircle(ctx, bounds, size, 0, 66, 6.4, '#0f5e6e', '#22d3ee', 2);
    drawWorldCircle(ctx, bounds, size, 0, 66, 2.2, '#38bdf8', '#e0f2fe', 1.2);
    // Krayt's Luck Casino emerald dome
    drawSatCircleShadowed(ctx, bounds, size, { x: 21.5, z: 16.5, r: 7.8 }, '#115e59', '#2dd4bf', '#064e3b', 6);
    // North City Wall gate arch
    drawLabeledZoneRect(ctx, bounds, size, 0, -24, 180, 2.8, '#5c381c', '#2d190b', 2);
    drawLabeledZoneRect(ctx, bounds, size, 0, -24, 8.8, 4.6, '#d9b37c', '#f59e0b', 2);

    // Crisp District Micro-Labels
    for (const d of MOS_EISLEY_DISTRICTS) {
      drawMiniText(ctx, bounds, size, d.landmarkPos[0], d.landmarkPos[1], d.name.toUpperCase(), '#fff7df', 12);
    }
    drawMiniText(ctx, bounds, size, 0, -64.5, 'JUNDLAND WASTES GATE ▲', '#fde047', 13, true);
  } else if (zone === 'jundland') {
    renderHeightfieldLayer(ctx, bounds, size, getJundlandHeight, 'jundland');

    // Real 3D rock spires / mesas / props from jundlandData
    if (geom?.circles) {
      for (const c of geom.circles) {
        if (c.r < 1.1) continue;
        drawSatCircleShadowed(ctx, bounds, size, c, '#8a5534', '#bd8152', '#3f2210', 4);
      }
    }
    if (geom?.boxes) {
      for (const b of geom.boxes) {
        if (b.maxX - b.minX < 1.2 && b.maxZ - b.minZ < 1.2) continue;
        drawSatBoxShadowed(ctx, bounds, size, b, '#7d4d2f', '#3d2211', 4, 1.2);
      }
    }

    // Main canyon highway curve (Mos Eisley Gate -> Mos Espa Gate)
    const highway: [number, number][] = [
      [0, 46.5],
      [-10, 28],
      [-12, 14],
      [-2, -2],
      [9, -22],
      [5, -45],
      [0, -64],
    ];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(84, 52, 26, 0.55)';
    ctx.lineWidth = 22;
    ctx.beginPath();
    highway.forEach(([wx, wz], i) => {
      const [u, v] = worldToMapUV(wx, wz, bounds);
      if (i === 0) ctx.moveTo(u * size, v * size);
      else ctx.lineTo(u * size, v * size);
    });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 192, 134, 0.72)';
    ctx.lineWidth = 15;
    ctx.stroke();

    // Branch trail to Sandcrawler & Jabba's Palace
    const palaceTrail: [number, number][] = [
      [-10, 28],
      [-50, 26],
      [-94, 24],
      [-118, 38],
      [-135.5, 61.5],
    ];
    ctx.strokeStyle = 'rgba(84, 52, 26, 0.45)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    palaceTrail.forEach(([wx, wz], i) => {
      const [u, v] = worldToMapUV(wx, wz, bounds);
      if (i === 0) ctx.moveTo(u * size, v * size);
      else ctx.lineTo(u * size, v * size);
    });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 178, 120, 0.58)';
    ctx.lineWidth = 9;
    ctx.stroke();

    // Real Time Trial 8-gate dashed circuit loop!
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    TIME_TRIAL_GATES.forEach((g, idx) => {
      const [u, v] = worldToMapUV(g.x, g.z, bounds);
      if (idx === 0) ctx.moveTo(u * size, v * size);
      else ctx.lineTo(u * size, v * size);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    TIME_TRIAL_GATES.forEach((g, idx) => {
      drawWorldCircle(ctx, bounds, size, g.x, g.z, 3.0, '#083344', '#22d3ee', 2);
      drawMiniText(ctx, bounds, size, g.x, g.z, `${idx + 1}`, '#cffafe', 11);
    });

    // Massive Jabba's Palace Fortress Citadel footprint
    drawSatCircleShadowed(ctx, bounds, size, { x: -147, z: 76, r: 19 }, '#593b25', '#9a6842', '#261509', 9);
    drawSatCircleShadowed(ctx, bounds, size, { x: -147, z: 76, r: 11.5 }, '#7c4e2e', '#b57b50', '#d97706', 5);
    drawSatCircleShadowed(ctx, bounds, size, { x: -135, z: 70, r: 6.5 }, '#6b4227', '#a67149', '#f59e0b', 4);
    drawWorldCircle(ctx, bounds, size, JABBA_COURTYARD_POS.x, JABBA_COURTYARD_POS.z, 11.5, 'rgba(150, 104, 62, 0.75)', '#f59e0b', 2.5);
    drawLabeledZoneRect(ctx, bounds, size, JABBA_PALACE_DOOR_POS.x, JABBA_PALACE_DOOR_POS.z, 7, 3, '#3b2414', '#fb923c', 2);

    // Jawa Sandcrawler detailed treads + armored hull
    drawSatBoxShadowed(ctx, bounds, size, { minX: -120, maxX: -100, minZ: 12.5, maxZ: 23.5 }, '#5e3b22', '#facc15', 7, 2);
    drawLabeledZoneRect(ctx, bounds, size, -110, 14, 18, 2.2, '#27170d');
    drawLabeledZoneRect(ctx, bounds, size, -110, 22, 18, 2.2, '#27170d');

    // Great Pit of Carkoon multi-ring funnel
    drawWorldCircle(ctx, bounds, size, CARKOON_PIT_POS.x, CARKOON_PIT_POS.z, 20, 'rgba(92, 54, 28, 0.75)', '#b45309', 2);
    drawWorldCircle(ctx, bounds, size, CARKOON_PIT_POS.x, CARKOON_PIT_POS.z, 14, '#432717', '#ef4444', 2.5);
    drawWorldCircle(ctx, bounds, size, CARKOON_PIT_POS.x, CARKOON_PIT_POS.z, 8, '#2b150e', '#f97316', 1.8);
    drawWorldCircle(ctx, bounds, size, CARKOON_PIT_POS.x, CARKOON_PIT_POS.z, 4.5, '#120705');

    // Krayt Dragon Skeleton ribcage arch pattern
    for (let i = -3; i <= 3; i += 1) {
      drawLabeledZoneRect(ctx, bounds, size, 68 + i * 2.8, -25, 1.0, 9.5 - Math.abs(i) * 1.4, '#e7d8bf', '#856e4d', 0.8);
    }

    // Moisture Farm vaporator yard & Tusken Raider Camp tents
    drawWorldCircle(ctx, bounds, size, -68, -12, 8.5, '#8c6642', '#38bdf8', 2);
    [[-71, -14], [-65, -14], [-68, -9]].forEach(([vx, vz]) => {
      drawWorldCircle(ctx, bounds, size, vx, vz, 1.4, '#e2e8f0', '#0284c7', 1);
    });
    drawWorldCircle(ctx, bounds, size, 96, 22, 13, 'rgba(110, 66, 40, 0.65)', '#ef4444', 2);
    [[93, 18], [100, 21], [95, 27], [89, 25]].forEach(([tx, tz]) => {
      drawWorldCircle(ctx, bounds, size, tx, tz, 2.7, '#7c3f28', '#fed7aa', 1.2);
    });

    // Landmark Labels
    for (const lm of JUNDLAND_LANDMARKS) {
      const label =
        lm.id === 'carkoon_pit'
          ? 'GREAT PIT OF CARKOON'
          : lm.id === 'jabba_palace'
          ? "JABBA'S PALACE"
          : lm.id === 'sandcrawler'
          ? 'JAWA SANDCRAWLER'
          : lm.id === 'moisture_farm'
          ? 'MOISTURE FARM'
          : lm.id === 'krayt_bones'
          ? 'KRAYT SKELETON'
          : lm.id === 'kenobi_hut'
          ? "KENOBI'S HUT"
          : lm.id === 'crashed_pod'
          ? 'ESCAPE POD'
          : 'TUSKEN CAMP';
      drawMiniText(
        ctx,
        bounds,
        size,
        lm.x,
        lm.z + (lm.id === 'jabba_palace' ? -24 : 18),
        label,
        '#fff5d6',
        12,
        true
      );
    }
    drawMiniText(ctx, bounds, size, 0, 56, '▼ MOS EISLEY GATE', '#7dd3fc', 13, true);
    drawMiniText(ctx, bounds, size, 0, -72, '▲ MOS ESPA ARENA GATE', '#fde047', 13, true);
  } else if (zone === 'mos_espa') {
    // Full-scale Boonta Eve Classic Circuit terrain + spline!
    renderHeightfieldLayer(
      ctx,
      bounds,
      size,
      (x, z) => {
        const dMesa = Math.hypot(x - 10, z + 180);
        const mesa = Math.max(0, 14 - dMesa * 0.085);
        const ridge = Math.sin(x * 0.018) * Math.cos(z * 0.016) * 6.5 + 3.0;
        const flatArena = Math.max(0, 1 - Math.hypot(x, z - 25) / 85);
        return (mesa + ridge) * (1 - flatArena * 0.85);
      },
      'mos_espa'
    );

    const pts = getPodraceSplinePoints();

    // Soft rock canyon shadow beneath track
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(42, 24, 12, 0.58)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [u, v] = worldToMapUV(p.x, p.z, bounds);
      if (i === 0) ctx.moveTo(u * size, v * size);
      else ctx.lineTo(u * size, v * size);
    });
    ctx.closePath();
    ctx.stroke();

    // Track packed sand surface
    ctx.strokeStyle = '#dfbd89';
    ctx.lineWidth = 22;
    ctx.stroke();

    // Center racing groove
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(130, 82, 42, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Highlight Tunnels (Laguna Caves & Corkscrew) + Tusken Ambush Zone
    const drawSegment = (tStart: number, tEnd: number, stroke: string, width: number, dashed = false) => {
      ctx.save();
      if (dashed) ctx.setLineDash([9, 7]);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      let startedSeg = false;
      for (const p of pts) {
        if (p.t >= tStart && p.t <= tEnd) {
          const [u, v] = worldToMapUV(p.x, p.z, bounds);
          if (!startedSeg) {
            ctx.moveTo(u * size, v * size);
            startedSeg = true;
          } else {
            ctx.lineTo(u * size, v * size);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    };
    drawSegment(CIRCUIT_LANDMARKS.lagunaCaves.start, CIRCUIT_LANDMARKS.lagunaCaves.end, '#38bdf8', 11, true);
    drawSegment(CIRCUIT_LANDMARKS.corkscrewTunnel.start, CIRCUIT_LANDMARKS.corkscrewTunnel.end, '#a855f7', 11, true);
    drawSegment(CIRCUIT_LANDMARKS.canyonDuneTurn.start, CIRCUIT_LANDMARKS.canyonDuneTurn.end, 'rgba(239, 68, 68, 0.72)', 26);

    // Checkered Start / Finish Line at x=-2, z=14.5
    drawLabeledZoneRect(ctx, bounds, size, -2, 14.5, 5, 22, '#ffffff', '#111827', 2);
    // Grandstands & Arena Plaza footprint
    drawLabeledZoneRect(ctx, bounds, size, 0, 74, 52, 34, '#c2925f', '#6b4222', 2.5);
    drawLabeledZoneRect(ctx, bounds, size, 0, 49, 28, 16, '#6e492c', '#38bdf8', 2.5);
    drawLabeledZoneRect(ctx, bounds, size, -30, 34, 48, 12, '#7c5335', '#f59e0b', 2);
    drawLabeledZoneRect(ctx, bounds, size, 30, 34, 48, 12, '#7c5335', '#f59e0b', 2);

    // Sector Labels
    drawMiniText(ctx, bounds, size, 156, -32, 'MUSHROOM MESA', '#fff7df', 12, true);
    drawMiniText(ctx, bounds, size, 240, -142, 'DIABLO CUT', '#fff7df', 12, true);
    drawMiniText(ctx, bounds, size, 248, -238, "DEAD MAN'S TURN", '#fde68a', 12, true);
    drawMiniText(ctx, bounds, size, 172, -338, "BEGGAR'S CANYON", '#fff7df', 12, true);
    drawMiniText(ctx, bounds, size, -54, -330, 'LAGUNA CAVES (TUNNEL)', '#7dd3fc', 12, true);
    drawMiniText(ctx, bounds, size, -198, -364, 'CANYON DUNE TURN · AMBUSH', '#fca5a5', 12, true);
    drawMiniText(ctx, bounds, size, -212, -110, 'CORKSCREW (TUNNEL)', '#e9d5ff', 12, true);
    drawMiniText(ctx, bounds, size, -120, 8, 'HUTT FLATS', '#fff7df', 12, true);
    drawMiniText(ctx, bounds, size, 0, 74, 'MOS ESPA PLAZA & ARENA', '#fde047', 13, true);
  } else if (zone === 'jabbas_palace') {
    ctx.fillStyle = '#0f0906';
    ctx.fillRect(0, 0, size, size);
    // Subtle blueprint hatching across bedrock outside walls
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.08)';
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - size, size);
      ctx.stroke();
    }

    if (palaceLevel === 'pit') {
      drawLabeledZoneRect(ctx, bounds, size, 0, 0, 32, 32, '#2d1c13', '#b45309', 4);
      // Masonry floor slabs
      ctx.strokeStyle = 'rgba(180, 120, 70, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = -16; gx <= 16; gx += 4) {
        const [u] = worldToMapUV(gx, 0, bounds);
        const [, v1] = worldToMapUV(0, -16, bounds);
        const [, v2] = worldToMapUV(0, 16, bounds);
        ctx.beginPath();
        ctx.moveTo(u * size, v1 * size);
        ctx.lineTo(u * size, v2 * size);
        ctx.stroke();
      }
      drawWorldCircle(ctx, bounds, size, 0, -1.5, 4.6, '#451a14', '#ef4444', 3);
      drawWorldCircle(ctx, bounds, size, 0, -1.5, 2.2, '#2b0d0a', '#fca5a5', 1.2);
      // Spiked portcullis teeth
      drawLabeledZoneRect(ctx, bounds, size, 0, -13.2, 9.2, 2.6, '#3f3f46', '#f97316', 2.5);
      for (let sx = -4; sx <= 4; sx += 1.6) {
        drawWorldCircle(ctx, bounds, size, sx, -13.2, 0.45, '#fde047');
      }
      drawLabeledZoneRect(ctx, bounds, size, PALACE_PIT_LIFT_POS.x, PALACE_PIT_LIFT_POS.z, 3.6, 3.6, '#172554', '#38bdf8', 2.5);
      drawMiniText(ctx, bounds, size, 0, -1.5, 'RANCOR PIT CAVERN', '#fca5a5', 16, true);
      drawMiniText(ctx, bounds, size, 0, -13.2, 'PORTCULLIS TRAP', '#fdba74', 12, true);
      drawMiniText(ctx, bounds, size, PALACE_PIT_LIFT_POS.x, PALACE_PIT_LIFT_POS.z - 3.6, 'ESCAPE LIFT', '#7dd3fc', 11, true);
    } else {
      // Main Throne Room, Entry Corridor & EV-9D9 Droid Dungeon wing
      drawLabeledZoneRect(ctx, bounds, size, 0, -3.0, 36.8, 30.4, '#3a2619', '#c27b29', 4);
      drawLabeledZoneRect(ctx, bounds, size, 0, 22.5, 11.4, 21.6, '#2f1f14', '#c27b29', 3.5);
      drawLabeledZoneRect(ctx, bounds, size, -14.8, 19.0, 18.8, 14.4, '#1b2b25', '#10b981', 3.5);
      // Sandstone paving grid
      ctx.strokeStyle = 'rgba(255, 220, 170, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = -24; gx <= 20; gx += 3) {
        const [u] = worldToMapUV(gx, 0, bounds);
        ctx.beginPath();
        ctx.moveTo(u * size, 0);
        ctx.lineTo(u * size, size);
        ctx.stroke();
      }
      // Raised Dais & Steps
      drawLabeledZoneRect(ctx, bounds, size, 0, -13.7, 16.0, 8.2, '#4c2816', '#d97706', 2);
      drawLabeledZoneRect(ctx, bounds, size, 0, -13.7, 13.6, 6.2, '#69361d', '#fbbf24', 2);
      // Max Rebo Band Stage + circular organ
      drawLabeledZoneRect(ctx, bounds, size, -14.4, -2.5, 6.6, 9.8, '#3b2450', '#c084fc', 2.5);
      drawWorldCircle(ctx, bounds, size, -14.4, -2.5, 1.8, '#2563eb', '#e9d5ff', 1.5);
      // Han in Carbonite gallery recess
      drawLabeledZoneRect(ctx, bounds, size, PALACE_HAN_CARBONITE_POS.x, PALACE_HAN_CARBONITE_POS.z, 2.2, 4.4, '#334155', '#38bdf8', 2.5);
      // Central Rancor Trapdoor Grate
      drawWorldCircle(ctx, bounds, size, PALACE_PIT_GRATE_POS.x, PALACE_PIT_GRATE_POS.z, 4.0, '#190b08', '#ef4444', 3);
      for (let gr = -2.8; gr <= 2.8; gr += 1.4) {
        const [u1, v1] = worldToMapUV(gr, PALACE_PIT_GRATE_POS.z - 3.6, bounds);
        const [u2, v2] = worldToMapUV(gr, PALACE_PIT_GRATE_POS.z + 3.6, bounds);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(u1 * size, v1 * size);
        ctx.lineTo(u2 * size, v2 * size);
        ctx.stroke();
      }
      // Real colliders (pillars, dais trim, cages)
      if (geom?.circles) {
        for (const c of geom.circles) {
          drawSatCircleShadowed(ctx, bounds, size, c, '#7a5234', '#ad7950', '#2b190d', 2);
        }
      }
      if (geom?.boxes) {
        for (const b of geom.boxes) {
          drawSatBoxShadowed(ctx, bounds, size, b, 'rgba(110, 72, 42, 0.65)', '#2d190b', 2, 1);
        }
      }
      drawMiniText(ctx, bounds, size, 0, -13.7, "JABBA'S THRONE DAIS", '#fde68a', 13, true);
      drawMiniText(ctx, bounds, size, 0, -1.5, 'PIT GRATE', '#fca5a5', 11, true);
      drawMiniText(ctx, bounds, size, -14.4, -2.5, 'MAX REBO', '#e9d5ff', 11, true);
      drawMiniText(ctx, bounds, size, -14.8, 19.0, 'EV-9D9 DROID DUNGEON', '#6ee7b7', 12, true);
      drawMiniText(ctx, bounds, size, 0, 22.5, 'ENTRY HALL', '#fde68a', 12, true);
    }
  } else if (zone === 'cantina') {
    ctx.fillStyle = '#120b07';
    ctx.fillRect(0, 0, size, size);
    drawWorldCircle(ctx, bounds, size, 0, 0, 14.4, '#2f1c11', '#f59e0b', 4);
    drawWorldCircle(ctx, bounds, size, 0, 0, 12.6, '#402617', '#78350f', 2);
    // Booth radial alcoves
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      drawWorldCircle(ctx, bounds, size, Math.cos(a) * 10.6, Math.sin(a) * 10.6, 2.2, '#28160d', '#b45309', 1.8);
    }
    // Central oval bar
    drawWorldCircle(ctx, bounds, size, 0, 0, 4.1, '#63371e', '#fbbf24', 3);
    drawWorldCircle(ctx, bounds, size, 0, 0, 2.2, '#3a2011', '#f59e0b', 1.5);
    drawLabeledZoneRect(ctx, bounds, size, 0, -13.5, 4.2, 2.4, '#d97706', '#fef3c7', 2);
    if (geom?.boxes) {
      for (const b of geom.boxes) drawSatBoxShadowed(ctx, bounds, size, b, '#6b4222', '#261409', 2, 1);
    }
    if (geom?.circles) {
      for (const c of geom.circles) drawSatCircleShadowed(ctx, bounds, size, c, '#7a4d2c', '#b47c4e', '#261409', 2);
    }
    drawMiniText(ctx, bounds, size, 0, 0, 'CANTINA BAR', '#fde68a', 15, true);
    drawMiniText(ctx, bounds, size, 0, -11.4, 'EXIT TO MOS EISLEY', '#fde047', 12, true);
  } else if (zone === 'casino') {
    ctx.fillStyle = '#091412';
    ctx.fillRect(0, 0, size, size);
    drawLabeledZoneRect(ctx, bounds, size, 0, 0, 48, 56, '#122923', '#10b981', 4);
    drawLabeledZoneRect(ctx, bounds, size, 0, 0, 34, 42, '#173830', '#0d9488', 2);
    drawWorldCircle(ctx, bounds, size, 0, 0, 9.5, '#0f2f2a', '#2dd4bf', 2);
    if (geom?.boxes) {
      for (const b of geom.boxes) drawSatBoxShadowed(ctx, bounds, size, b, '#1e4a40', '#10b981', 2, 1);
    }
    if (geom?.circles) {
      for (const c of geom.circles) drawSatCircleShadowed(ctx, bounds, size, c, '#0f766e', '#2dd4bf', '#042f2e', 2);
    }
    drawMiniText(ctx, bounds, size, 0, 0, "KRAYT'S LUCK CASINO FLOOR", '#6ee7b7', 15, true);
    drawMiniText(ctx, bounds, size, 0, -27.2, 'EXIT TO MOS EISLEY', '#fde047', 12, true);
  } else if (zone === 'player_house') {
    ctx.fillStyle = '#18100a';
    ctx.fillRect(0, 0, size, size);
    drawWorldCircle(ctx, bounds, size, 0, 0, 13.0, '#3a2416', '#f59e0b', 4);
    drawWorldCircle(ctx, bounds, size, 0, 0, 12.2, '#5a3a22', '#b45309', 2);
    // Decorative recessed outer floor ring
    drawWorldCircle(ctx, bounds, size, 0, 0, 9.4, '#4c301c', 'rgba(245,158,11,0.35)', 1.5);
    // Skylight projection ring at center
    drawWorldCircle(ctx, bounds, size, 0, 0, 3.0, '#6a472d', 'rgba(253,224,71,0.45)', 2);
    // Radial dome ribs
    ctx.strokeStyle = 'rgba(245,158,11,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const [u1, v1] = worldToMapUV(Math.cos(a) * 3.1, Math.sin(a) * 3.1, bounds);
      const [u2, v2] = worldToMapUV(Math.cos(a) * 12.2, Math.sin(a) * 12.2, bounds);
      ctx.beginPath();
      ctx.moveTo(u1 * size, v1 * size);
      ctx.lineTo(u2 * size, v2 * size);
      ctx.stroke();
    }
    // Exit alcove arch at south (z = +11.4)
    drawLabeledZoneRect(ctx, bounds, size, 0, 11.7, 4.0, 2.2, '#d97706', '#fef3c7', 2);
    drawMiniText(ctx, bounds, size, 0, 0, 'HOMESTEAD ATRIUM', '#fde68a', 15, true);
    drawMiniText(ctx, bounds, size, 0, 10.1, 'EXIT DOOR', '#fde047', 12, true);
  }

  // Subtle coordinate grid with world meter ticks
  drawSubtleSatGrid(ctx, bounds, size, 8);
  // Subtle CRT scanline sheen
  ctx.fillStyle = 'rgba(255, 224, 168, 0.022)';
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1);
  }

  mapCanvasCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Provides rich static overview markers when inspecting a zone other than the
 * one the player is currently standing in.
 */
export function buildOverviewMarkersForZone(
  zone: SatMapZoneId,
  discoveredDistricts: string[],
  discoveredJundlandLandmarks: string[],
  discoveredMosEspa: boolean
): SatMapMarker[] {
  const markers: SatMapMarker[] = [];
  if (zone === 'spaceport') {
    markers.push(
      {
        id: 'ov_sp_wastes_gate',
        zone,
        x: 0,
        z: -64.5,
        label: 'Jundland Wastes Dune Gate',
        subtitle: 'Walk north past the City Wall to enter the Wastes',
        color: '#fb923c',
        kind: 'door',
        group: 'transit',
        clampOnRadar: true,
        quickTravelDest: 'jundland',
      },
      {
        id: 'ov_sp_taxi',
        zone,
        x: 24.5,
        z: 10.5,
        label: 'City Gate Speeder Taxi',
        subtitle: 'Fast transit to Jundland Wastes & Mos Espa',
        color: '#2dd4bf',
        kind: 'taxi',
        group: 'transit',
        quickTravelDest: 'jundland',
      },
      {
        id: 'ov_sp_cantina',
        zone,
        x: 0,
        z: 12.4,
        label: "Chalmun's Cantina",
        subtitle: 'WA-7, bounties & shelter',
        color: '#f59e0b',
        kind: 'door',
        group: 'landmarks',
      },
      {
        id: 'ov_sp_casino',
        zone,
        x: 21.5,
        z: 12.5,
        label: "Krayt's Luck Casino",
        subtitle: 'Sabacc tables & high-stakes lounges',
        color: '#10b981',
        kind: 'casino',
        group: 'landmarks',
      },
      {
        id: 'ov_sp_home',
        zone,
        x: -36.5,
        z: -4.8,
        label: 'Mos Eisley Homestead Plot',
        subtitle: 'Claim or enter your Tatooine dome home',
        color: '#34d399',
        kind: 'door',
        group: 'landmarks',
      }
    );
    for (const d of MOS_EISLEY_DISTRICTS) {
      markers.push({
        id: `ov_sp_dist_${d.id}`,
        zone,
        x: d.landmarkPos[0],
        z: d.landmarkPos[1],
        label: d.name,
        subtitle: d.subtitle,
        color: d.radarColor,
        kind: 'landmark',
        group: 'landmarks',
        discovered: discoveredDistricts.includes(d.id),
      });
    }
  } else if (zone === 'jundland') {
    markers.push(
      {
        id: 'ov_jl_eisley_gate',
        zone,
        x: 0,
        z: 46.5,
        label: 'Mos Eisley Return Gate',
        subtitle: 'Walk or taxi back to Mos Eisley Spaceport',
        color: '#38bdf8',
        kind: 'door',
        group: 'transit',
        quickTravelDest: 'spaceport',
      },
      {
        id: 'ov_jl_mos_espa_gate',
        zone,
        x: 0,
        z: -64.0,
        label: 'Mos Espa Canyon Gate',
        subtitle: discoveredMosEspa ? 'Leads to Mos Espa Grand Arena' : 'Walk through to discover Mos Espa',
        color: '#f59e0b',
        kind: 'door',
        group: 'transit',
        quickTravelDest: discoveredMosEspa ? 'mos_espa' : undefined,
      },
      {
        id: 'ov_jl_palace_door',
        zone,
        x: JABBA_PALACE_DOOR_POS.x,
        z: JABBA_PALACE_DOOR_POS.z,
        label: "Jabba's Palace Blast Door",
        subtitle: "Enter the B'omarr monastery fortress",
        color: '#f97316',
        kind: 'door',
        group: 'transit',
      },
      {
        id: 'ov_jl_home',
        zone,
        x: 28.0,
        z: 35.7,
        label: 'Jundland Ridge Homestead',
        subtitle: 'Desert dome overlooking the canyon trail',
        color: '#34d399',
        kind: 'door',
        group: 'landmarks',
      }
    );
    for (const lm of JUNDLAND_LANDMARKS) {
      const discovered = discoveredJundlandLandmarks.includes(lm.id);
      markers.push({
        id: `ov_jl_lm_${lm.id}`,
        zone,
        x: lm.x,
        z: lm.z,
        label: lm.name,
        subtitle: lm.subtitle,
        color: discovered ? '#fbbf24' : '#94a3b8',
        kind: 'landmark',
        group: 'landmarks',
        discovered,
      });
    }
  } else if (zone === 'jabbas_palace') {
    markers.push(
      { id: 'ov_jp_exit', zone, x: PALACE_EXIT_PORTAL_POS.x, z: PALACE_EXIT_PORTAL_POS.z, label: 'Palace Blast Door Exit', color: '#f59e0b', kind: 'door', group: 'transit' },
      { id: 'ov_jp_jabba', zone, x: PALACE_JABBA_NPC_POS.x, z: PALACE_JABBA_NPC_POS.z, label: 'Jabba the Hutt', color: '#38bdf8', kind: 'npc', group: 'npcs' },
      { id: 'ov_jp_ev', zone, x: PALACE_EV9D9_NPC_POS.x, z: PALACE_EV9D9_NPC_POS.z, label: 'EV-9D9 Dungeon', color: '#38bdf8', kind: 'npc', group: 'npcs' },
      { id: 'ov_jp_grate', zone, x: PALACE_PIT_GRATE_POS.x, z: PALACE_PIT_GRATE_POS.z, label: 'Rancor Pit Floor Grate', color: '#ef4444', kind: 'landmark', group: 'threats' },
      { id: 'ov_jp_han', zone, x: PALACE_HAN_CARBONITE_POS.x, z: PALACE_HAN_CARBONITE_POS.z, label: 'Han Solo in Carbonite', color: '#38bdf8', kind: 'landmark', group: 'landmarks' },
      { id: 'ov_jp_crate', zone, x: PALACE_DUNGEON_CRATE_POS.x, z: PALACE_DUNGEON_CRATE_POS.z, label: 'Dungeon Salvage Crate', color: '#34d399', kind: 'loot', group: 'loot' },
      { id: 'ov_jp_switch', zone, x: PALACE_GATE_SWITCH_POS.x, z: PALACE_GATE_SWITCH_POS.z, label: 'Spiked Gate Crush Switch', color: '#22c55e', kind: 'landmark', group: 'landmarks' },
      { id: 'ov_jp_lift', zone, x: PALACE_PIT_LIFT_POS.x, z: PALACE_PIT_LIFT_POS.z, label: 'Pit Maintenance Lift', color: '#38bdf8', kind: 'door', group: 'transit' }
    );
  } else if (zone === 'mos_espa') {
    markers.push(
      { id: 'ov_me_bookie', zone, x: -4.6, z: 49.5, label: 'Podrace Bookie', color: '#38bdf8', kind: 'bookie', group: 'npcs' },
      { id: 'ov_me_ticket', zone, x: 4.6, z: 49.5, label: 'Arena Ticket Kiosk', color: '#c084fc', kind: 'ticket', group: 'npcs' },
      { id: 'ov_me_taxi', zone, x: 10.5, z: 75.5, label: 'Arena Taxi Stand', color: '#2dd4bf', kind: 'taxi', group: 'transit', quickTravelDest: 'spaceport' },
      { id: 'ov_me_gate', zone, x: 0, z: 89.5, label: 'Wastes Return Gate', color: '#f59e0b', kind: 'door', group: 'transit', quickTravelDest: 'jundland' },
      { id: 'ov_me_home', zone, x: -13.5, z: 68.0, label: 'Mos Espa Villa Plot', subtitle: 'Homestead dome steps from the Arena', color: '#34d399', kind: 'door', group: 'landmarks' }
    );
  } else if (zone === 'cantina') {
    markers.push({ id: 'ov_ct_door', zone, x: 0, z: -13.5, label: 'Exit to Mos Eisley', color: '#f59e0b', kind: 'door', group: 'transit', quickTravelDest: 'spaceport' });
  } else if (zone === 'casino') {
    markers.push({ id: 'ov_cs_door', zone, x: 0, z: -28.0, label: 'Exit to Mos Eisley', color: '#f59e0b', kind: 'door', group: 'transit', quickTravelDest: 'spaceport' });
  } else if (zone === 'player_house') {
    markers.push({ id: 'ov_ph_exit', zone, x: 0, z: 11.4, label: 'Exit Homestead', color: '#f59e0b', kind: 'door', group: 'transit' });
  }
  return markers;
}
