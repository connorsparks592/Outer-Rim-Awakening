import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
} from './uvTiling';
import { buildExteriorBlastDoor, buildSpeederModel } from './architecture';
import { buildCitizenNPC, createStarWarsCharacter, type CitizenActor } from './actors';
import { buildStarWarsAircraft, type StarWarsAircraftKind } from './starWarsAircraft';
import type { BoxCollider, CircleCollider } from './wastesAndArena';
import {
  createBeveledBoxGeo,
  createDrapedAwningGeo,
  createRibbedDrumGeo,
  createTurnedPostGeo,
} from './sculptedProps';

// ============================================================================
// 1. DISTRICT REGISTRY & FAST-HOP MARKERS
// ============================================================================

export type MosEisleyDistrictId =
  | 'cantina_courtyard'
  | 'smugglers_alleys'
  | 'docking_row'
  | 'upper_terraces'
  | 'gate_wards'
  | 'spice_souk'
  | 'jawa_scrapyard'
  | 'fountain_square';

export interface MosEisleyDistrictDef {
  id: MosEisleyDistrictId;
  name: string;
  subtitle: string;
  spawnPos: [number, number, number];
  spawnYaw: number;
  radarColor: string;
  landmarkPos: [number, number];
}

export const MOS_EISLEY_DISTRICTS: MosEisleyDistrictDef[] = [
  {
    id: 'cantina_courtyard',
    name: 'Cantina Courtyard',
    subtitle: 'Chalmun’s Bazaar & Central Plaza',
    spawnPos: [0, 0, 2.8],
    spawnYaw: Math.PI,
    radarColor: '#f59e0b',
    landmarkPos: [0, 10.6],
  },
  {
    id: 'smugglers_alleys',
    name: "Smuggler's Alleys",
    subtitle: 'Winding Switchbacks & Backstreets',
    spawnPos: [-56.0, 0, 35.0],
    spawnYaw: -Math.PI * 0.5,
    radarColor: '#a855f7',
    landmarkPos: [-64, 35],
  },
  {
    id: 'docking_row',
    name: 'Docking Bay Row',
    subtitle: 'Bays 94–95, Cranes & Repair Yards',
    spawnPos: [46.0, 0, 6.0],
    spawnYaw: Math.PI * 0.5,
    radarColor: '#38bdf8',
    landmarkPos: [66, 4],
  },
  {
    id: 'upper_terraces',
    name: 'Upper Terraces',
    subtitle: 'Rooftop Walkways & Lookout Ledges',
    spawnPos: [-23.5, 3.8, 12.0],
    spawnYaw: Math.PI,
    radarColor: '#fbbf24',
    landmarkPos: [-23.5, 12.0],
  },
  {
    id: 'spice_souk',
    name: "Wuher's Spice Souk",
    subtitle: 'Shaded Stalls & Customs Row',
    spawnPos: [-26.0, 0, 66.0],
    spawnYaw: Math.PI * 0.5,
    radarColor: '#fb923c',
    landmarkPos: [-26, 66],
  },
  {
    id: 'jawa_scrapyard',
    name: 'Jawa Scrapyard',
    subtitle: 'Sandcrawler Lot & Salvage Alleys',
    spawnPos: [-52.0, 0, 18.0],
    spawnYaw: -Math.PI * 0.5,
    radarColor: '#d97706',
    landmarkPos: [-68, 18],
  },
  {
    id: 'fountain_square',
    name: 'Grand Fountain Square',
    subtitle: 'Radial Hub & Vaporator Basin',
    spawnPos: [0, 0, 56.5],
    spawnYaw: Math.PI,
    radarColor: '#2dd4bf',
    landmarkPos: [0, 66],
  },
  {
    id: 'gate_wards',
    name: 'South Gate Ward',
    subtitle: 'Perimeter Checkpoint & Rim Blvd',
    spawnPos: [0, 0, 92.0],
    spawnYaw: Math.PI,
    radarColor: '#f87171',
    landmarkPos: [0, 103],
  },
];

export function resolveMosEisleyDistrict(x: number, z: number, y = 0): MosEisleyDistrictDef {
  if (y >= 2.2) return MOS_EISLEY_DISTRICTS[3]; // Upper Terraces
  if (Math.hypot(x - 66, z - 4) < 15.5 || Math.hypot(x - 72, z - 66) < 15.5 || (x > 42 && z >= -18 && z <= 86)) {
    return MOS_EISLEY_DISTRICTS[2]; // Docking Bay Row
  }
  if (x < -54 && z >= 6 && z <= 32) return MOS_EISLEY_DISTRICTS[5]; // Jawa Scrapyard
  if ((x < -52 && (z < 6 || z > 32)) || (x > -42 && x < -19 && z >= 71 && z <= 90)) {
    return MOS_EISLEY_DISTRICTS[1]; // Smuggler's Alleys
  }
  if (Math.hypot(x, z - 66) < 14.5) return MOS_EISLEY_DISTRICTS[6]; // Fountain Square
  if (z > 87.5 || Math.abs(x) > 79) return MOS_EISLEY_DISTRICTS[7]; // Gate Wards
  if (z > 59 && z < 73 && x <= -14 && x >= -43) return MOS_EISLEY_DISTRICTS[4]; // Spice Souk
  return MOS_EISLEY_DISTRICTS[0]; // Cantina Courtyard
}

// ============================================================================
// 2. WALKABLE UPPER TERRACES, SKYBRIDGES & EXTERIOR STAIRS
// ============================================================================

export interface ElevatedDeck {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface StairRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yLow: number;
  yHigh: number;
  axis: 'x' | 'z';
  highAtMax: boolean;
}

export const ELEVATED_DECKS: ElevatedDeck[] = [
  // Existing West Bazaar Adobe Rooftop Terrace (preserved!)
  { minX: -29.5, maxX: -18.3, minZ: -19.5, maxZ: 15.8, y: 3.8 },
  // New West Alley Lookout Terrace connected to existing West Bazaar deck
  { minX: -39.0, maxX: -29.5, minZ: 16.5, maxZ: 27.5, y: 3.8 },
  // Connecting Stone Skybridge spanning seamlessly across corner gap
  { minX: -31.5, maxX: -25.5, minZ: 13.8, maxZ: 18.0, y: 3.8 },
  // East Bazaar Sniper / Lookout Ledge clear of Krayt's Luck Casino
  { minX: 32.0, maxX: 40.0, minZ: 16.0, maxZ: 27.0, y: 3.8 },
  // South Spice Souk Parapet Deck overlooking Grand Fountain Square approach
  { minX: -39.2, maxX: -27.8, minZ: 52.0, maxZ: 59.2, y: 4.2 },
];

export const STAIR_RAMPS: StairRamp[] = [
  // Existing West Bazaar Sandstone Stairway (preserved!)
  { minX: -18.3, maxX: -13.5, minZ: 9.6, maxZ: 14.4, yLow: 0, yHigh: 3.8, axis: 'x', highAtMax: false },
  // East Bazaar Exterior Stairway climbing north from Grand Bazaar Ave sidewalk
  { minX: 32.4, maxX: 35.8, minZ: 27.0, maxZ: 30.5, yLow: 0, yHigh: 3.8, axis: 'z', highAtMax: false },
  // South Spice Souk Exterior Stairway climbing west toward Parapet Deck
  { minX: -27.8, maxX: -22.2, minZ: 52.6, maxZ: 56.2, yLow: 0, yHigh: 4.2, axis: 'x', highAtMax: false },
];

export function sampleElevatedHeight(x: number, z: number): number {
  let best = -1;
  for (const d of ELEVATED_DECKS) {
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      if (d.y > best) best = d.y;
    }
  }
  for (const s of STAIR_RAMPS) {
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      const tRaw =
        s.axis === 'x'
          ? (x - s.minX) / Math.max(0.001, s.maxX - s.minX)
          : (z - s.minZ) / Math.max(0.001, s.maxZ - s.minZ);
      const t = THREE.MathUtils.clamp(s.highAtMax ? tRaw : 1 - tRaw, 0, 1);
      const y = s.yLow + (s.yHigh - s.yLow) * t;
      if (y > best) best = y;
    }
  }
  return best;
}

// ============================================================================
// 3. RETURN HANDLES & SECTOR CULLING
// ============================================================================

export interface SectorChunk {
  id: string;
  group: THREE.Group;
  cx: number;
  cz: number;
  radius: number;
}

export interface SkyTrafficShip {
  group: THREE.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  yAmp: number;
  speed: number;
  phase: number;
  prevX: number;
  prevZ: number;
}

export interface DustDevilHandle {
  group: THREE.Group;
  cones: THREE.Mesh[];
  homeX: number;
  homeZ: number;
  orbitR: number;
  speed: number;
  phase: number;
}

export interface SteamVentHandle {
  puffs: { mesh: THREE.Mesh; offset: number; speed: number; baseR: number }[];
  originX: number;
  originY: number;
  originZ: number;
}

export interface FlickerSignHandle {
  mat: THREE.MeshPhongMaterial;
  baseIntensity: number;
  phase: number;
  rate: number;
  glitchy: boolean;
}

export interface CraneHandle {
  boom: THREE.Group;
  baseYaw: number;
  sweepAmp: number;
  speed: number;
  phase: number;
}

export interface SparkEmitterHandle {
  points: THREE.Vector3;
  timer: number;
  interval: number;
  color: number;
}

export interface MosEisleyDetailHandles {
  sectors: SectorChunk[];
  trafficShips: SkyTrafficShip[];
  dustDevils: DustDevilHandle[];
  steamVents: SteamVentHandle[];
  flickerSigns: FlickerSignHandle[];
  cranes: CraneHandle[];
  sparkEmitters: SparkEmitterHandle[];
  dynamicExclude: THREE.Object3D[];
  batchableStaticGroups: THREE.Group[];
  signposts: { label: string; x: number; z: number }[];
  alleyHouseGroups: THREE.Group[];
  alleyHouseSpecs: Array<{ x: number; z: number; w: number; h: number; d: number; v: number }>;
  alleyOverheadLines: THREE.Group[];
  alleyWallSigns: THREE.Mesh[];
  updateSectorCulling: (camX: number, camZ: number, maxDist?: number) => void;
  hideDishesOverBoxes: (boxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>) => void;
}

// ============================================================================
// 4. PROCEDURAL HELPERS (SIGNPOSTS, ALLEY LINES, CRANES, TANKS, SHIPS, ETC.)
// ============================================================================

function makeCanvasSignTexture(text: string, sub: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 84);
  // Subtle Aurebesh-style glyph bar on top
  ctx.fillStyle = fg;
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 38);
  ctx.font = '15px monospace';
  ctx.globalAlpha = 0.85;
  ctx.fillText(sub, 128, 69);
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildAlleySignpost(
  label: string,
  sub: string,
  arrowDir: 'left' | 'right' | 'forward',
  tex: TextureLibrary,
  accentHex = '#fbbf24'
): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x3b4149, shininess: 35 });
  const pole = new THREE.Mesh(createTurnedPostGeo(0.085, 3.08, 10), metalMat);
  pole.castShadow = true;
  g.add(pole);

  const base = new THREE.Mesh(
    createBeveledBoxGeo(0.56, 0.22, 0.56, 0.14, 0.04, 2, TILE_METERS.METAL),
    metalMat
  );
  base.position.y = 0.11;
  g.add(base);

  const glyph = arrowDir === 'left' ? '← ' : arrowDir === 'right' ? ' →' : '↑ ';
  const signTex = makeCanvasSignTexture(
    arrowDir === 'right' ? `${label}${glyph}` : `${glyph}${label}`,
    sub,
    '#1b130e',
    accentHex
  );
  const frame = new THREE.Mesh(
    createBeveledBoxGeo(1.9, 0.78, 0.14, 0.09, 0.03, 2, TILE_METERS.METAL),
    metalMat
  );
  frame.position.y = 2.68;
  frame.castShadow = true;
  g.add(frame);

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 0.62),
    new THREE.MeshPhongMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.48,
      side: THREE.DoubleSide,
    })
  );
  board.position.set(0, 2.68, 0.075);
  g.add(board);
  const boardBack = board.clone();
  boardBack.position.z = -0.075;
  boardBack.rotation.y = Math.PI;
  g.add(boardBack);
  return g;
}

/**
 * Draped overhead laundry / power cable line spanning between two alley walls.
 */
function buildOverheadLine(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  sag: number,
  clothColors: number[] | null
): THREE.Group {
  const g = new THREE.Group();
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0x2f251c });
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const ax = x1 + (x2 - x1) * t0;
    const az = z1 + (z2 - z1) * t0;
    const ay = y1 + (y2 - y1) * t0 - Math.sin(t0 * Math.PI) * sag;
    const bx = x1 + (x2 - x1) * t1;
    const bz = z1 + (z2 - z1) * t1;
    const by = y1 + (y2 - y1) * t1 - Math.sin(t1 * Math.PI) * sag;
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const link = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.045), ropeMat);
    link.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    link.lookAt(bx, by, bz);
    link.rotateY(Math.PI * 0.5);
    g.add(link);

    if (clothColors && i >= 1 && i <= segs - 1 && i % 2 === 1) {
      const clothW = 0.55 + ((i * 37) % 10) * 0.04;
      const clothH = 0.72 + ((i * 19) % 10) * 0.05;
      const col = clothColors[i % clothColors.length];
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(clothW, clothH),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
      );
      cloth.position.set((ax + bx) * 0.5, (ay + by) * 0.5 - clothH * 0.52, (az + bz) * 0.5);
      cloth.rotation.y = Math.atan2(x2 - x1, z2 - z1) + Math.PI * 0.5;
      cloth.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.07;
      g.add(cloth);
    }
  }
  return g;
}

/**
 * Pivoting hydraulic dockyard crane with welded mast, boom arm, counterweight & hook cable.
 */
function buildHydraulicCrane(tex: TextureLibrary, accentHex = 0xc27d38): { group: THREE.Group; boom: THREE.Group } {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x4b535e,
    shininess: 36,
  });
  const hazardMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: accentHex,
    shininess: 24,
  });

  const base = new THREE.Mesh(
    createBeveledBoxGeo(2.7, 0.9, 2.7, 0.22, 0.1, 2, TILE_METERS.METAL),
    metalMat
  );
  base.position.y = 0.45;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const mast = new THREE.Mesh(
    createBeveledBoxGeo(1.15, 10.6, 1.15, 0.1, 0.06, 2, TILE_METERS.METAL),
    hazardMat
  );
  mast.position.y = 6.1;
  mast.castShadow = true;
  g.add(mast);

  // Welded beveled collar rings
  for (const ry of [2.5, 5.5, 8.5, 10.9]) {
    const collar = new THREE.Mesh(
      createBeveledBoxGeo(1.56, 0.36, 1.56, 0.12, 0.05, 2, TILE_METERS.METAL),
      metalMat
    );
    collar.position.y = ry;
    g.add(collar);
  }

  const boom = new THREE.Group();
  boom.position.set(0, 11.2, 0);
  boom.userData.dynamic = true;

  const arm = new THREE.Mesh(
    createBeveledBoxGeo(10.8, 0.72, 0.78, 0.08, 0.05, 2, TILE_METERS.METAL),
    hazardMat
  );
  arm.position.set(3.2, 0.6, 0);
  arm.rotation.z = 0.14;
  arm.castShadow = true;
  boom.add(arm);

  const counter = new THREE.Mesh(
    createBeveledBoxGeo(2.2, 1.3, 1.5, 0.16, 0.08, 2, TILE_METERS.METAL),
    metalMat
  );
  counter.position.set(-2.5, 0.0, 0);
  boom.add(counter);

  const cab = new THREE.Mesh(
    createBeveledBoxGeo(1.45, 1.35, 1.3, 0.14, 0.07, 2, TILE_METERS.METAL),
    metalMat
  );
  cab.position.set(0.6, -0.5, 0.95);
  boom.add(cab);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.6, 6), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
  cable.position.set(7.6, -1.2, 0);
  boom.add(cable);

  const hookCrate = new THREE.Mesh(
    createBeveledBoxGeo(1.3, 0.95, 1.1, 0.09, 0.05, 2, TILE_METERS.METAL),
    metalMat
  );
  hookCrate.position.set(7.6, -3.7, 0);
  boom.add(hookCrate);

  g.add(boom);
  addGroundContactShadow(g, tex.blobShadow, 2.2, 2.2, 0.56);
  return { group: g, boom };
}

/**
 * Horizontal pressurized fuel tank cluster with saddle piers & manifold pipe.
 */
function buildFuelTankCluster(tex: TextureLibrary, tint = 0xe07b34): THREE.Group {
  const g = new THREE.Group();
  const tankMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: tint,
    shininess: 36,
  });
  const pipeMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x4b5563, shininess: 40 });
  const stripeMat = new THREE.MeshPhongMaterial({ map: tex.cargoStripe, color: 0xb24f20, shininess: 20 });

  for (const dz of [-1.2, 1.2]) {
    const body = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(0.95, 0.95, 5.2, 12), 0.95, 5.2, TILE_METERS.METAL),
      tankMat
    );
    body.rotation.z = Math.PI * 0.5;
    body.position.set(0, 1.45, dz);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    for (const sx of [-2.6, 2.6]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.94, 10, 8), tankMat);
      cap.scale.x = 0.55;
      cap.position.set(sx, 1.45, dz);
      g.add(cap);
    }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.99, 0.99, 0.45, 12), stripeMat);
    band.rotation.z = Math.PI * 0.5;
    band.position.set(0, 1.45, dz);
    g.add(band);

    for (const sx of [-1.5, 1.5]) {
      const pier = new THREE.Mesh(
        createBeveledBoxGeo(0.68, 1.0, 1.96, 0.1, 0.05, 2, TILE_METERS.METAL),
        pipeMat
      );
      pier.position.set(sx, 0.5, dz);
      pier.castShadow = true;
      g.add(pier);
    }
  }
  const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 8), pipeMat);
  manifold.rotation.x = Math.PI * 0.5;
  manifold.position.set(-1.1, 2.48, 0);
  g.add(manifold);
  addGroundContactShadow(g, tex.blobShadow, 3.4, 2.4, 0.5);
  return g;
}

/**
 * Welded durasteel scaffolding gantry hugging a docking bay apron or repair yard.
 */
function buildScaffoldingGantry(len: number, h: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x515861, shininess: 32 });
  const deckMat = new THREE.MeshLambertMaterial({ map: tex.cargoStripe, color: 0xb24f20 });

  const posts = Math.max(2, Math.round(len / 3.6) + 1);
  for (let i = 0; i < posts; i++) {
    const x = -len * 0.5 + (i / (posts - 1)) * len;
    for (const sz of [-1.1, 1.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.22), metalMat);
      leg.position.set(x, h * 0.5, sz);
      leg.castShadow = true;
      g.add(leg);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.4), metalMat);
    cross.position.set(x, h * 0.55, 0);
    g.add(cross);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.22, 2.5), deckMat);
  deck.position.y = h;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.14, 0.12), metalMat);
  rail.position.set(0, h + 1.0, 1.18);
  g.add(rail);
  return g;
}

/**
 * Tall skyline communications mast with dish array — serves as a crisp sightline landmark!
 */
function buildCommsMast(height: number, tex: TextureLibrary, beaconColor = 0xff6b35): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x4e5661, shininess: 40 });
  const rustMat = new THREE.MeshLambertMaterial({ map: tex.stoneWallArcade, color: 0xcc6528 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 2.2, 8), rustMat);
  plinth.position.y = 1.1;
  g.add(plinth);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, height, 6), metalMat);
  spire.position.y = 2.0 + height * 0.5;
  spire.castShadow = true;
  g.add(spire);

  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85 - i * 0.18, 0.08, 6, 8), metalMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 4.2 + i * (height * 0.25);
    g.add(ring);
  }
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.35, 0.38, 10), metalMat);
  dish.position.set(0.9, height * 0.72, 0);
  dish.rotation.z = -Math.PI * 0.35;
  g.add(dish);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 7, 5),
    new THREE.MeshBasicMaterial({ color: beaconColor })
  );
  beacon.position.y = 2.2 + height;
  g.add(beacon);
  return g;
}

/**
 * Distinct adobe alley house block with varied silhouette (domes, stepped parapets,
 * curved buttresses, recessed dark windows & awning) — never repeats neighbor shape!
 */
function buildAlleyHouse(
  w: number,
  h: number,
  d: number,
  tex: TextureLibrary,
  variant: number,
  wallTint: number
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: wallTint,
    vertexColors: true,
  });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x1b1510 });
  const awningColors = [0xa64b2a, 0x3b635c, 0xc27d38, 0x7c3e26];

  const body = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(w, h, d), -h * 0.5, h * 0.5, 0.52, 1.04),
      w,
      h,
      d,
      TILE_METERS.STONE_WALL
    ),
    wallMat
  );
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Curved / battered side buttresses for authentic Tatooine mudbrick silhouette
  if (variant % 2 === 0) {
    for (const sx of [-1, 1]) {
      const butt = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(0.65, h * 0.72, 0.9), 0.65, h * 0.72, 0.9, TILE_METERS.STONE_WALL),
        wallMat
      );
      butt.position.set(sx * (w * 0.5 + 0.16), h * 0.34, d * 0.25);
      butt.rotation.z = sx * 0.08;
      g.add(butt);
    }
  }

  // Stepped parapet crown
  const capH = 0.55 + (variant % 3) * 0.28;
  const parapet = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(w + 0.3, capH, d + 0.3), w + 0.3, capH, d + 0.3, TILE_METERS.STONE_WALL),
    wallMat
  );
  parapet.position.y = h + capH * 0.5 - 0.1;
  g.add(parapet);

  // Second stepped penthouse or dome cluster
  const style = variant % 4;
  if (style === 0 || style === 2) {
    const domeR = Math.min(w, d) * 0.34;
    const dome = new THREE.Mesh(
      applyTriplanarWorldUVs(
        new THREE.SphereGeometry(domeR, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    dome.position.set(style === 0 ? -w * 0.16 : 0, h + capH - 0.15, 0);
    g.add(dome);
    if (style === 0) {
      const mini = new THREE.Mesh(
        new THREE.SphereGeometry(domeR * 0.55, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
        wallMat
      );
      mini.position.set(w * 0.24, h + capH - 0.15, d * 0.15);
      g.add(mini);
    }
  } else {
    const upper = new THREE.Mesh(
      applyWorldBoxUVs(
        new THREE.BoxGeometry(w * 0.58, 1.9, d * 0.58),
        w * 0.58,
        1.9,
        d * 0.58,
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    upper.position.set(w * 0.12, h + capH + 0.85, -d * 0.1);
    g.add(upper);
    const smallDome = new THREE.Mesh(
      new THREE.SphereGeometry(Math.min(w, d) * 0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      wallMat
    );
    smallDome.position.set(w * 0.12, h + capH + 1.75, -d * 0.1);
    g.add(smallDome);
  }

  // Recessed dark slit windows along front and back
  const winCount = Math.max(1, Math.floor(w / 2.8));
  for (let i = 0; i < winCount; i++) {
    const wx = -w * 0.34 + (winCount === 1 ? w * 0.34 : (i / (winCount - 1)) * w * 0.68);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.15, 0.14), darkMat);
    win.position.set(wx, Math.min(h - 1.4, 3.2), d * 0.5 + 0.02);
    g.add(win);
    const winB = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.14), darkMat);
    winB.position.set(wx, Math.min(h - 1.5, 3.8), -d * 0.5 - 0.02);
    g.add(winB);
  }

  // Draped scalloped fabric awning on alternate buildings
  if (variant % 3 !== 1) {
    const awW = Math.min(w * 0.68, 4.3);
    const awn = new THREE.Mesh(
      createDrapedAwningGeo(awW, 1.62, 0.16, 0.08, 10, 6),
      new THREE.MeshPhongMaterial({
        map: tex.tarpStriped,
        color: awningColors[variant % awningColors.length],
        shininess: 6,
        side: THREE.DoubleSide,
      })
    );
    awn.position.set(0, 2.86, d * 0.5 + 0.72);
    awn.rotation.x = 0.28;
    awn.castShadow = true;
    g.add(awn);
  }

  // Exterior wall power conduit pipe
  const conduit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, h * 0.92, 6),
    new THREE.MeshPhongMaterial({ color: 0x3b4047, shininess: 30 })
  );
  conduit.position.set(w * 0.44, h * 0.46, d * 0.5 + 0.09);
  g.add(conduit);

  return g;
}

/**
 * Exterior walkable sandstone staircase matching a StairRamp definition exactly.
 */
function buildExteriorStairMesh(ramp: StairRamp, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });
  const spanX = ramp.maxX - ramp.minX;
  const spanZ = ramp.maxZ - ramp.minZ;
  const steps = 10;
  const dh = (ramp.yHigh - ramp.yLow) / steps;

  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const h = ramp.yLow + (i + 1) * dh;
    const sw = ramp.axis === 'x' ? spanX / steps : spanX;
    const sd = ramp.axis === 'z' ? spanZ / steps : spanZ;
    const step = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(sw + 0.05, h, sd + 0.05), sw, h, sd, TILE_METERS.STONE_WALL),
      stoneMat
    );
    const sx =
      ramp.axis === 'x'
        ? ramp.highAtMax
          ? ramp.minX + t * spanX
          : ramp.maxX - t * spanX
        : (ramp.minX + ramp.maxX) * 0.5;
    const sz =
      ramp.axis === 'z'
        ? ramp.highAtMax
          ? ramp.minZ + t * spanZ
          : ramp.maxZ - t * spanZ
        : (ramp.minZ + ramp.maxZ) * 0.5;
    step.position.set(sx, h * 0.5, sz);
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }
  return g;
}

/**
 * Iconic Star Wars air traffic craft for overhead Mos Eisley flight lanes.
 */
function buildTrafficShip(variant: number, tex: TextureLibrary): THREE.Group {
  const kinds: StarWarsAircraftKind[] = ['yt_freighter', 'lambda_shuttle', 'xwing', 'tie_fighter'];
  const scales = [1.22, 1.15, 1.08, 1.18];
  const idx = variant % kinds.length;
  return buildStarWarsAircraft(kinds[idx], tex, scales[idx]);
}

// ============================================================================
// 5. MAIN EXPANSION DETAIL BUILDER
// ============================================================================

export function buildMosEisleyDetails(
  spaceportGroup: THREE.Group,
  tex: TextureLibrary,
  spaceCircles: CircleCollider[],
  spaceBoxes: BoxCollider[],
  spaceCitizens: CitizenActor[]
): MosEisleyDetailHandles {
  const sectors: SectorChunk[] = [];
  const dynamicExclude: THREE.Object3D[] = [];
  const trafficShips: SkyTrafficShip[] = [];
  const dustDevils: DustDevilHandle[] = [];
  const steamVents: SteamVentHandle[] = [];
  const flickerSigns: FlickerSignHandle[] = [];
  const cranes: CraneHandle[] = [];
  const sparkEmitters: SparkEmitterHandle[] = [];
  const signposts: { label: string; x: number; z: number }[] = [];

  const makeSector = (id: string, cx: number, cz: number, radius: number): THREE.Group => {
    const g = new THREE.Group();
    g.name = `sector_${id}`;
    spaceportGroup.add(g);
    sectors.push({ id, group: g, cx, cz, radius });
    dynamicExclude.push(g); // Keep sector subtree intact for visibility culling
    return g;
  };

  const secCantina = makeSector('cantina_courtyard', 0, 10, 36);
  const secWestAlleys = makeSector('west_alleys', -66, 20, 48);
  const secSwQuarter = makeSector('sw_quarter', -60, 74, 48);
  const secEastDocks = makeSector('east_docks', 66, 24, 52);
  const secSeQuarter = makeSector('se_quarter', 60, 76, 48);
  const secSouthWards = makeSector('south_wards', 0, 88, 52);
  const secMidtown = makeSector('midtown_bazaar', 0, 48, 46);

  const wallMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x4f5761,
    shininess: 38,
  });

  // --------------------------------------------------------------------------
  // A. WALKABLE UPPER TERRACES, SKYBRIDGE, EXTERIOR STAIRS & PARAPETS
  // --------------------------------------------------------------------------
  const terraceStatic = new THREE.Group();
  terraceStatic.name = 'skyline_terraces';
  spaceportGroup.add(terraceStatic);
  dynamicExclude.push(terraceStatic);
  const batchableStaticGroups: THREE.Group[] = [terraceStatic];

  // West Alley Lookout Platform supporting the expanded West Rooftop Terrace
  const westLookout = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(9.5, 3.8, 11.0), -1.9, 1.9, 0.56, 1.03),
      9.5,
      3.8,
      11.0,
      TILE_METERS.STONE_WALL
    ),
    wallMat
  );
  westLookout.position.set(-34.25, 1.9, 22.0);
  westLookout.castShadow = true;
  westLookout.receiveShadow = true;
  terraceStatic.add(westLookout);
  const westParapetW = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.72, 11.0), wallMat);
  westParapetW.position.set(-38.82, 4.16, 22.0);
  terraceStatic.add(westParapetW);
  const westParapetS = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.72, 0.35), wallMat);
  westParapetS.position.set(-34.25, 4.16, 27.32);
  terraceStatic.add(westParapetS);
  spaceBoxes.push({ minX: -39.0, maxX: -29.5, minZ: 16.5, maxZ: 27.5 });

  // Stone Skybridge slab linking original West Bazaar deck to West Alley Lookout deck
  const skyBridge = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(6.0, 0.72, 4.2), 6.0, 0.72, 4.2, TILE_METERS.STONE_WALL),
    wallMat
  );
  skyBridge.position.set(-28.5, 3.44, 15.9);
  skyBridge.castShadow = true;
  skyBridge.receiveShadow = true;
  terraceStatic.add(skyBridge);

  // East Bazaar Sniper / Lookout Platform (walkable via East exterior stair, clear of Casino!)
  const eastDeckBlock = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(8.0, 3.8, 11.0), -1.9, 1.9, 0.56, 1.03),
      8.0,
      3.8,
      11.0,
      TILE_METERS.STONE_WALL
    ),
    wallMat
  );
  eastDeckBlock.position.set(36.0, 1.9, 21.5);
  eastDeckBlock.castShadow = true;
  eastDeckBlock.receiveShadow = true;
  terraceStatic.add(eastDeckBlock);
  // Subtle rooftop parapet rim around East Lookout (keeps center deck open for walking!)
  const eastParapetS = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.75, 0.35), wallMat);
  eastParapetS.position.set(37.9, 4.18, 26.82);
  terraceStatic.add(eastParapetS);
  const eastParapetE = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.75, 11.0), wallMat);
  eastParapetE.position.set(39.82, 4.18, 21.5);
  terraceStatic.add(eastParapetE);

  // South Spice Souk Parapet Deck
  const soukDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(11.4, 4.2, 7.2), -2.1, 2.1, 0.56, 1.03),
      11.4,
      4.2,
      7.2,
      TILE_METERS.STONE_WALL
    ),
    wallMat
  );
  soukDeck.position.set(-33.5, 2.1, 55.6);
  soukDeck.castShadow = true;
  soukDeck.receiveShadow = true;
  terraceStatic.add(soukDeck);

  // Build exterior walkable stairs for the two new ramps (original West Bazaar stair already exists!)
  buildExteriorStairMesh(STAIR_RAMPS[1], tex).children.forEach((c) => terraceStatic.add(c.clone()));
  buildExteriorStairMesh(STAIR_RAMPS[2], tex).children.forEach((c) => terraceStatic.add(c.clone()));

  // Low rooftop domes & lookout turrets framing the Upper Terraces
  [
    { x: -37.2, y: 3.8, z: 18.2, r: 1.55 },
    { x: 37.8, y: 3.8, z: 18.0, r: 1.4 },
    { x: -37.4, y: 4.2, z: 54.0, r: 1.5 },
  ].forEach((dm) => {
    const dome = new THREE.Mesh(
      applyTriplanarWorldUVs(
        new THREE.SphereGeometry(dm.r, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    dome.position.set(dm.x, dm.y, dm.z);
    dome.castShadow = true;
    terraceStatic.add(dome);
  });

  // --------------------------------------------------------------------------
  // B. CANTINA COURTYARD COLONNADES & STEPPED ALCOVES (SAFE AROUND ALL ANCHORS)
  // --------------------------------------------------------------------------
  // Flanking shaded colonnade piers framing West/East Cantina Lanes (clear of skyStairs & Casino!)
  for (const colSide of [
    { x: -16.2, zs: [0.5, 4.5, 8.0], cz: 4.25, len: 8.6 },
    { x: 16.2, zs: [4.0, 8.0, 11.6], cz: 7.8, len: 8.6 },
  ]) {
    for (const cz of colSide.zs) {
      const col = new THREE.Mesh(
        applyWorldBoxUVs(
          bakeVerticalAO(new THREE.BoxGeometry(0.95, 5.2, 0.95), -2.6, 2.6, 0.55, 1.03),
          0.95,
          5.2,
          0.95,
          TILE_METERS.STONE_WALL
        ),
        wallMat
      );
      col.position.set(colSide.x, 2.6, cz);
      col.castShadow = true;
      col.receiveShadow = true;
      secCantina.add(col);
      spaceCircles.push({ x: colSide.x, z: cz, r: 0.62 });
    }
    const lintel = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(1.15, 0.85, colSide.len), 1.15, 0.85, colSide.len, TILE_METERS.STONE_WALL),
      wallMat
    );
    lintel.position.set(colSide.x, 5.4, colSide.cz);
    lintel.castShadow = true;
    secCantina.add(lintel);

    // Sunken stone curb framing colonnade apron
    const apron = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.1, 0.14, colSide.len + 0.2), 2.1, 0.14, colSide.len + 0.2, TILE_METERS.PAVING),
      wallMat
    );
    apron.position.set(colSide.x, 0.04, colSide.cz);
    apron.receiveShadow = true;
    secCantina.add(apron);
  }

  // (Unanchored mid-air Cantina Lane lines removed so nothing floats in open sky above lanes)

  // --------------------------------------------------------------------------
  // C. SMUGGLER'S ALLEYS & SWITCHBACKS (WINDING 3.2m–4.2m CORRIDORS)
  // --------------------------------------------------------------------------
  const alleyDefs: {
    sector: THREE.Group;
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    tint: number;
    v: number;
  }[] = [
    // NW Smuggler's Warrens (North of Jawa Scrapyard, West of West Market St)
    { sector: secWestAlleys, x: -57.5, z: -15.5, w: 6.2, h: 6.0, d: 6.8, tint: 0xe07b34, v: 0 },
    { sector: secWestAlleys, x: -79.5, z: -2.0, w: 7.4, h: 7.2, d: 8.2, tint: 0xf29f54, v: 1 },
    { sector: secWestAlleys, x: -56.5, z: -3.2, w: 5.4, h: 5.2, d: 5.2, tint: 0xcc6528, v: 2 },
    // West Alley Switchback Pocket (between Grand Bazaar Ave & Freighter Row, x < -52)
    { sector: secWestAlleys, x: -81.5, z: 35.0, w: 6.2, h: 6.8, d: 7.6, tint: 0xe07b34, v: 3 },
    { sector: secWestAlleys, x: -56.8, z: 45.2, w: 5.8, h: 5.8, d: 5.4, tint: 0xcc6528, v: 1 },
    { sector: secWestAlleys, x: -82.0, z: 54.5, w: 6.0, h: 7.4, d: 8.0, tint: 0xf29f54, v: 0 },
    // SW Backstreets & Ambush Pockets (z = 60..95, x < -52 & mid-SW)
    { sector: secSwQuarter, x: -57.5, z: 72.5, w: 6.4, h: 6.4, d: 5.8, tint: 0xe07b34, v: 2 },
    { sector: secSwQuarter, x: -82.0, z: 74.0, w: 6.2, h: 7.8, d: 7.4, tint: 0xcc6528, v: 3 },
    { sector: secSwQuarter, x: -57.8, z: 85.0, w: 6.0, h: 5.8, d: 5.2, tint: 0xf29f54, v: 0 },
    { sector: secSwQuarter, x: -81.8, z: 86.5, w: 6.4, h: 6.8, d: 6.4, tint: 0xe07b34, v: 1 },
    { sector: secSwQuarter, x: -34.0, z: 85.5, w: 7.2, h: 6.2, d: 5.0, tint: 0xcc6528, v: 2 },
    // SE Repair & Cargo Alleys
    { sector: secSeQuarter, x: 56.5, z: 83.5, w: 5.8, h: 5.8, d: 5.2, tint: 0xe07b34, v: 1 },
    { sector: secSeQuarter, x: 83.0, z: 81.5, w: 6.4, h: 7.4, d: 7.8, tint: 0xf29f54, v: 0 },
    { sector: secSeQuarter, x: 34.0, z: 85.5, w: 7.0, h: 6.0, d: 5.0, tint: 0xcc6528, v: 3 },
    // East Alley Flanking Blocks (North & South of Docking Bay 94)
    { sector: secEastDocks, x: 83.5, z: -12.5, w: 6.6, h: 7.0, d: 8.8, tint: 0xe07b34, v: 2 },
    { sector: secEastDocks, x: 58.2, z: -16.8, w: 7.2, h: 6.2, d: 5.6, tint: 0xcc6528, v: 0 },
    { sector: secEastDocks, x: 83.5, z: 24.5, w: 6.0, h: 6.6, d: 6.8, tint: 0xf29f54, v: 1 },
  ];

  const alleyHouseGroups: THREE.Group[] = [];
  const alleyHouseSpecs: Array<{ x: number; z: number; w: number; h: number; d: number; v: number }> = [];
  alleyDefs.forEach((b) => {
    const house = buildAlleyHouse(b.w, b.h, b.d, tex, b.v, b.tint);
    house.position.set(b.x, 0, b.z);
    b.sector.add(house);
    alleyHouseGroups.push(house);
    alleyHouseSpecs.push({ x: b.x, z: b.z, w: b.w, h: b.h, d: b.d, v: b.v });
    dynamicExclude.push(house);
    spaceBoxes.push({
      minX: b.x - b.w * 0.51,
      maxX: b.x + b.w * 0.51,
      minZ: b.z - b.d * 0.51,
      maxZ: b.z + b.d * 0.51,
    });
  });

  // Overhead laundry lines & tangled power cables anchored between opposing Smuggler's Alley walls
  const alleyOverheadLines: THREE.Group[] = [];
  [
    { sec: secWestAlleys, p: [-76, 5.4, -1, -60, 5.1, -3], cloth: [0xe07b34, 0xcc6528, 0xf29f54] },
    { sec: secSwQuarter, p: [-78, 5.4, 72, -61, 5.1, 73], cloth: [0x3b635c, 0xb24f20, 0xe07b34] },
    { sec: secSwQuarter, p: [-78, 5.3, 85, -61, 5.0, 84], cloth: [0xe07b34, 0x5c6670] },
    { sec: secSeQuarter, p: [61.2, 5.1, 81.5, 80.2, 5.4, 81.0], cloth: null },
    { sec: secEastDocks, p: [62, 5.3, -15, 80, 5.6, -11], cloth: null },
  ].forEach((ln) => {
    const line = buildOverheadLine(ln.p[0], ln.p[1], ln.p[2], ln.p[3], ln.p[4], ln.p[5], 0.72, ln.cloth);
    ln.sec.add(line);
    alleyOverheadLines.push(line);
    dynamicExclude.push(line);
  });

  // --------------------------------------------------------------------------
  // D. DOCKING BAY ROW & REPAIR YARDS (CRANES, GANTRIES, FUEL TANKS, SKIFFS)
  // --------------------------------------------------------------------------
  [
    { x: 54.0, z: -7.5, yaw: 0.4, col: 0xc27d38, amp: 0.55, speed: 0.14 },  // Bay 94
    { x: 60.0, z: 75.0, yaw: -2.2, col: 0xb45309, amp: 0.48, speed: 0.11 }, // Bay 95
    { x: 37.2, z: -15.2, yaw: 2.3, col: 0x3b635c, amp: 0.42, speed: 0.16 }, // Bay 7
  ].forEach((cr, idx) => {
    const crane = buildHydraulicCrane(tex, cr.col);
    crane.group.position.set(cr.x, 0, cr.z);
    crane.group.rotation.y = cr.yaw;
    spaceportGroup.add(crane.group);
    dynamicExclude.push(crane.group);
    cranes.push({
      boom: crane.boom,
      baseYaw: 0,
      sweepAmp: cr.amp,
      speed: cr.speed,
      phase: idx * 2.1,
    });
    spaceBoxes.push({ minX: cr.x - 1.4, maxX: cr.x + 1.4, minZ: cr.z - 1.4, maxZ: cr.z + 1.4 });
  });

  // Welded Scaffolding Gantries along repair yards (clear of Bay 95 wreck & crates!)
  [
    { x: 54.2, z: 16.5, len: 10.2, h: 4.8, yaw: Math.PI * 0.5 },
    { x: 18.4, z: 46.5, len: 6.6, h: 4.2, yaw: Math.PI * 0.5 },
    { x: 56.5, z: 56.5, len: 6.8, h: 4.6, yaw: 0 },
  ].forEach((gt) => {
    const gantry = buildScaffoldingGantry(gt.len, gt.h, tex);
    gantry.position.set(gt.x, 0, gt.z);
    gantry.rotation.y = gt.yaw;
    secEastDocks.add(gantry);
  });

  // Horizontal pressurized fuel tank clusters (clear of roads, Bay 7, crawler & floodlights!)
  [
    { x: 79.0, z: 14.5, yaw: 0, tint: 0xe07b34, sec: secEastDocks },
    { x: 78.8, z: -4.5, yaw: Math.PI * 0.5, tint: 0xcc6528, sec: secEastDocks },
    { x: 79.5, z: 56.5, yaw: Math.PI * 0.5, tint: 0x9aa2ab, sec: secSeQuarter },
    { x: -79.5, z: 25.5, yaw: Math.PI * 0.5, tint: 0xb24f20, sec: secWestAlleys },
  ].forEach((ft) => {
    const cluster = buildFuelTankCluster(tex, ft.tint);
    cluster.position.set(ft.x, 0, ft.z);
    cluster.rotation.y = ft.yaw;
    ft.sec.add(cluster);
    spaceBoxes.push({
      minX: ft.x - (ft.yaw === 0 ? 3.2 : 2.3),
      maxX: ft.x + (ft.yaw === 0 ? 3.2 : 2.3),
      minZ: ft.z - (ft.yaw === 0 ? 2.3 : 3.2),
      maxZ: ft.z + (ft.yaw === 0 ? 2.3 : 3.2),
    });
  });

  // Parked utility cargo skiffs tucked into repair bays (off roads & clear of cityBlocks/gantries!)
  [
    { x: 58.8, z: 19.6, yaw: -0.4, sec: secEastDocks },
    { x: 56.5, z: 76.5, yaw: 2.1, sec: secSeQuarter },
    { x: -63.5, z: 41.2, yaw: 0.7, sec: secWestAlleys },
  ].forEach((sk) => {
    const speeder = buildSpeederModel(tex);
    speeder.position.set(sk.x, 0, sk.z);
    speeder.rotation.y = sk.yaw;
    sk.sec.add(speeder);
    spaceCircles.push({ x: sk.x, z: sk.z, r: 1.9 });
  });

  // --------------------------------------------------------------------------
  // E. SKYLINE COMMS MASTS & LANDMARKS (NEVER CULLED — ALWAYS READABLE!)
  // --------------------------------------------------------------------------
  const skylineGroup = new THREE.Group();
  skylineGroup.name = 'skyline_comms_masts';
  spaceportGroup.add(skylineGroup);
  dynamicExclude.push(skylineGroup);
  batchableStaticGroups.push(skylineGroup);

  [
    { x: -79.5, z: -18.5, h: 24.0, col: 0xff6b35 },
    { x: 82.5, z: -17.5, h: 26.0, col: 0x38bdf8 },
    { x: -80.0, z: 96.0, h: 22.0, col: 0xfbbf24 },
    { x: 82.0, z: 96.0, h: 23.0, col: 0xff6b35 },
    { x: -34.0, z: 22.0, h: 16.5, col: 0x38bdf8 },
  ].forEach((ms) => {
    const mast = buildCommsMast(ms.h, tex, ms.col);
    mast.position.set(ms.x, 0, ms.z);
    skylineGroup.add(mast);
  });

  // --------------------------------------------------------------------------
  // F. GATE WARDS & SECONDARY CARGO BLAST GATES (EAST / WEST / SOUTH / NORTH)
  // --------------------------------------------------------------------------
  // West Cargo Blast Gate recessed into West Outer Wall (z = 35)
  const westCargoGate = buildExteriorBlastDoor(8.0, 5.6, tex, {
    leafTint: 0x6c727a,
    frameTint: 0x3e444b,
    trimTint: 0x9c7244,
    seamColor: 0xf59e0b,
    ribs: 4,
    showKeypad: false,
  });
  westCargoGate.position.set(-87.7, 0, 35);
  westCargoGate.rotation.y = Math.PI * 0.5;
  secWestAlleys.add(westCargoGate);
  spaceBoxes.push({ minX: -88.8, maxX: -87.0, minZ: 30.8, maxZ: 39.2 });

  // East Cargo Blast Gate recessed into East Outer Wall (z = 35)
  const eastCargoGate = buildExteriorBlastDoor(8.0, 5.6, tex, {
    leafTint: 0x6c727a,
    frameTint: 0x3e444b,
    trimTint: 0x9c7244,
    seamColor: 0x38bdf8,
    ribs: 4,
    showKeypad: false,
  });
  eastCargoGate.position.set(89.7, 0, 35);
  eastCargoGate.rotation.y = -Math.PI * 0.5;
  secEastDocks.add(eastCargoGate);
  spaceBoxes.push({ minX: 89.0, maxX: 90.8, minZ: 30.8, maxZ: 39.2 });

  // Gate Ward Checkpoint Booths & Jersey Barricades (North Gate flanks & South Gate flanks)
  [
    { x: -11.5, z: -20.5, yaw: 0.25, sec: secCantina },
    { x: 11.5, z: -20.5, yaw: -0.25, sec: secCantina },
    { x: -8.8, z: 97.5, yaw: 0.15, sec: secSouthWards },
    { x: 8.8, z: 97.5, yaw: -0.15, sec: secSouthWards },
  ].forEach((gp) => {
    const booth = new THREE.Mesh(
      createBeveledBoxGeo(2.6, 2.5, 2.1, 0.2, 0.08, 2, TILE_METERS.METAL),
      metalMat
    );
    booth.position.set(gp.x, 1.25, gp.z);
    booth.rotation.y = gp.yaw;
    booth.castShadow = true;
    booth.receiveShadow = true;
    gp.sec.add(booth);

    const roof = new THREE.Mesh(
      createBeveledBoxGeo(2.9, 0.24, 2.4, 0.18, 0.06, 2, TILE_METERS.METAL),
      metalMat
    );
    roof.position.set(gp.x, 2.58, gp.z);
    roof.rotation.y = gp.yaw;
    roof.castShadow = true;
    gp.sec.add(roof);

    const visor = new THREE.Mesh(
      createBeveledBoxGeo(2.15, 0.52, 0.14, 0.08, 0.03, 1),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    visor.position.set(gp.x, 1.85, gp.z + (gp.z < 0 ? 1.04 : -1.04));
    visor.rotation.y = gp.yaw;
    gp.sec.add(visor);
    spaceBoxes.push({ minX: gp.x - 1.35, maxX: gp.x + 1.35, minZ: gp.z - 1.15, maxZ: gp.z + 1.15 });
  });

  // --------------------------------------------------------------------------
  // G. INSTANCEDMESH LAYERED CLUTTER (CRATES, DRUMS, DISHES, CONDENSERS, LANTERNS)
  // --------------------------------------------------------------------------
  const cratePositions: [number, number, number, number, number][] = [
    // [x, y, z, scale, yaw] — all verified outside buildings, stalls, and road corridors!
    [-53.5, 0, -11.5, 1.0, 0.2], [-53.2, 0, -10.1, 0.78, 0.6], [-53.4, 0.92, -10.9, 0.68, 0.1],
    [-60.8, 0, -10.2, 1.05, -0.3], [-60.5, 0, -8.8, 0.85, 0.5], [-74.0, 0, -4.8, 0.95, 1.1],
    [-53.8, 0, 42.5, 1.05, 0.4], [-53.5, 0.96, 42.5, 0.72, 0.9], [-73.5, 0, 42.5, 0.92, -0.2],
    [-60.2, 0, 42.2, 1.0, 0.7], [-59.2, 0, 41.8, 0.75, 0.1], [-76.0, 0, 58.2, 1.15, 0.3],
    [-54.5, 0, 77.2, 0.92, 0.2], [-79.2, 0, 81.2, 1.0, -0.4], [-63.0, 0, 84.5, 0.88, 1.2],
    [52.8, 0, -11.0, 1.05, -0.2], [53.2, 0.95, -10.8, 0.72, 0.5], [75.0, 0, -10.5, 1.0, 0.8],
    [52.8, 0, 26.5, 0.95, 0.3], [78.0, 0, 19.2, 1.08, -0.5], [53.8, 0, 74.0, 0.98, 0.2],
    [76.5, 0, 74.5, 1.12, -0.3], [76.2, 1.02, 74.2, 0.7, 0.9], [52.8, 0, 84.5, 0.9, 0.6],
    [-16.8, 0, 18.6, 0.8, 0.2], [-17.8, 0, 19.4, 0.74, 0.8], [16.5, 0, 16.4, 0.82, -0.4],
    [-25.5, 3.8, 12.2, 0.78, 0.5], [-36.0, 3.8, 25.0, 0.82, -0.2], [35.5, 3.8, 18.5, 0.75, 0.6],
    [-31.2, 4.2, 57.5, 0.75, 0.3], [-15.2, 0, 84.5, 0.9, 0.4], [15.5, 0, 84.5, 0.95, -0.2],
    [-25.5, 0, 98.5, 1.0, 0.1], [25.5, 0, 98.5, 0.95, -0.4],
  ];
  const instCrateMat = new THREE.MeshLambertMaterial({
    map: tex.cargoStripe,
  });
  const instCrateGeo = createBeveledBoxGeo(1.18, 0.92, 1.02, 0.08, 0.055, 2, TILE_METERS.METAL);
  const instCrates = new THREE.InstancedMesh(instCrateGeo, instCrateMat, cratePositions.length);
  instCrates.castShadow = false;
  instCrates.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  const cratePalette = [0xe07b34, 0x626b75, 0xcc6528, 0xf29f54, 0x4b6a64];
  cratePositions.forEach(([x, y, z, s, yaw], i) => {
    dummy.position.set(x, y + 0.46 * s, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    instCrates.setMatrixAt(i, dummy.matrix);
    instCrates.setColorAt(i, cColor.setHex(cratePalette[i % cratePalette.length]));
  });
  instCrates.instanceMatrix.needsUpdate = true;
  if (instCrates.instanceColor) instCrates.instanceColor.needsUpdate = true;
  instCrates.computeBoundingSphere();
  spaceportGroup.add(instCrates);
  dynamicExclude.push(instCrates);

  // Instanced Fuel Drums tucked alongside alleys, crates & bay aprons
  const drumSpots: [number, number, number, number][] = [
    [-54.8, 0, -9.2, 1.0], [-54.2, 0, -8.5, 0.92], [-61.2, 0, -7.8, 1.05],
    [-73.2, 0, -3.8, 0.95], [-55.0, 0, 42.5, 1.0], [-74.8, 0, 42.5, 1.0],
    [-60.8, 0, 41.0, 0.95], [-77.0, 0, 58.0, 1.02], [-53.4, 0, 76.2, 0.9],
    [54.2, 0, -11.8, 1.0], [54.8, 0, -11.2, 0.95], [76.2, 0, -9.5, 1.02],
    [53.6, 0, 27.6, 0.98], [79.0, 0, 19.6, 1.0], [54.8, 0, 73.0, 1.04],
    [77.8, 0, 73.2, 0.96], [16.8, 0, 15.2, 0.9], [-18.0, 0, 17.5, 0.92],
    [19.2, 0, 42.5, 1.0], [-20.0, 0, 44.2, 1.0], [-14.2, 0, 84.5, 0.94], [14.2, 0, 84.5, 0.96],
  ];
  const instDrumMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    specular: 0x64748b,
    shininess: 38,
  });
  const instDrumGeo = createRibbedDrumGeo(0.32, 1.0, 12);
  const instDrums = new THREE.InstancedMesh(instDrumGeo, instDrumMat, drumSpots.length);
  instDrums.castShadow = false;
  instDrums.receiveShadow = true;
  const drumPalette = [0xb24f20, 0x3b635c, 0x4f565f, 0xe07b34];
  drumSpots.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    instDrums.setMatrixAt(i, dummy.matrix);
    instDrums.setColorAt(i, cColor.setHex(drumPalette[i % drumPalette.length]));
  });
  instDrums.instanceMatrix.needsUpdate = true;
  if (instDrums.instanceColor) instDrums.instanceColor.needsUpdate = true;
  instDrums.computeBoundingSphere();
  spaceportGroup.add(instDrums);
  dynamicExclude.push(instDrums);

  // Instanced Rooftop Satellite Dishes & Moisture Condensers across the skyline
  const dishSpots: [number, number, number, number][] = [
    [-34.2, 3.8, 25.5, 0.5], [-23.5, 3.8, -14.0, -0.7], [34.5, 3.8, 24.5, 2.2],
    [-33.5, 4.2, 53.0, 1.1], [-57.5, 6.2, -15.5, 0.8], [-79.5, 7.6, -2.0, 1.9],
    [-81.5, 7.0, 35.0, -0.6], [-82.0, 7.8, 54.5, 0.3], [-57.5, 6.7, 72.5, 2.6],
    [-82.0, 8.2, 74.0, -1.2], [58.2, 6.4, -16.8, 0.4], [83.5, 7.2, -12.5, -2.1],
    [83.5, 6.9, 24.5, 1.4], [83.0, 7.7, 81.5, -0.8], [34.0, 6.3, 85.5, 2.8],
    [-34.0, 6.5, 85.5, 0.2], [-69.5, 8.2, 50.5, 1.5], [69.5, 7.8, 80.5, -1.4],
  ];
  const instDishGeo = new THREE.CylinderGeometry(0.95, 0.26, 0.34, 9);
  const instDishMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xbac2cb,
    specular: 0x94a3b8,
    shininess: 46,
  });
  const instDishes = new THREE.InstancedMesh(instDishGeo, instDishMat, dishSpots.length);
  dishSpots.forEach(([x, y, z, yaw], i) => {
    dummy.position.set(x, y + 0.22, z);
    dummy.rotation.set(0.58, yaw, 0);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.22);
    dummy.updateMatrix();
    instDishes.setMatrixAt(i, dummy.matrix);
  });
  instDishes.instanceMatrix.needsUpdate = true;
  instDishes.computeBoundingSphere();
  spaceportGroup.add(instDishes);
  dynamicExclude.push(instDishes);

  // --------------------------------------------------------------------------
  // H. FLICKERING AUREBESH ALLEY SIGNS & DIRECTIONAL SIGNPOSTS
  // --------------------------------------------------------------------------
  const alleyWallSigns: THREE.Mesh[] = [];
  [
    { x: -16.2, y: 5.4, z: 5.2, rot: Math.PI * 0.5, tex: tex.aurebeshSignAmber, em: 0xf59e0b, glitchy: false, isAlley: false },
    { x: 16.2, y: 5.4, z: 8.0, rot: -Math.PI * 0.5, tex: tex.aurebeshSignCyan, em: 0x38bdf8, glitchy: true, isAlley: false },
    { x: -57.5, y: 3.9, z: -12.0, rot: 0, tex: tex.aurebeshSignAmber, em: 0xff8c42, glitchy: true, isAlley: true },
    { x: -57.5, y: 3.8, z: 69.5, rot: Math.PI, tex: tex.aurebeshSignCyan, em: 0x2dd4bf, glitchy: true, isAlley: true },
    { x: 58.2, y: 4.0, z: -13.9, rot: 0, tex: tex.aurebeshSignCyan, em: 0x38bdf8, glitchy: false, isAlley: true },
    { x: 56.5, y: 3.9, z: 80.8, rot: Math.PI, tex: tex.aurebeshSignAmber, em: 0xfbbf24, glitchy: true, isAlley: true },
  ].forEach((sg, idx) => {
    const mat = new THREE.MeshPhongMaterial({
      map: sg.tex,
      emissiveMap: sg.tex,
      emissive: sg.em,
      emissiveIntensity: 1.05,
    });
    const mesh = new THREE.Mesh(createBeveledBoxGeo(2.85, 0.88, 0.18, 0.08, 0.03, 2, TILE_METERS.METAL), mat);
    mesh.position.set(sg.x, sg.y, sg.z);
    mesh.rotation.y = sg.rot;
    mesh.userData.dynamic = true;
    spaceportGroup.add(mesh);
    dynamicExclude.push(mesh);
    if (sg.isAlley) alleyWallSigns.push(mesh);
    flickerSigns.push({
      mat,
      baseIntensity: 1.05,
      phase: idx * 1.37,
      rate: 2.2 + (idx % 3) * 0.9,
      glitchy: sg.glitchy,
    });
  });

  // Physical alleyway & plaza directional signposts keeping navigation readable!
  [
    { x: -7.5, z: 30.2, yaw: 0, label: 'SPICE SOUK', sub: 'SOUTH-WEST', dir: 'right' as const, col: '#fb923c' },
    { x: 7.5, z: 30.2, yaw: 0, label: 'BAY 94 / 95', sub: 'EAST DOCKS', dir: 'left' as const, col: '#38bdf8' },
    { x: -40.8, z: 29.8, yaw: Math.PI * 0.5, label: 'ALLEYS', sub: 'SCRAPYARD', dir: 'forward' as const, col: '#c084fc' },
    { x: 40.8, z: 29.8, yaw: -Math.PI * 0.5, label: 'BAY 94', sub: 'REPAIR YARD', dir: 'left' as const, col: '#38bdf8' },
    { x: 10.5, z: 52.0, yaw: Math.PI, label: 'CANTINA', sub: 'NORTH PLAZA', dir: 'forward' as const, col: '#fbbf24' },
    { x: -7.4, z: 86.2, yaw: Math.PI, label: 'SOUTH GATE', sub: 'CHECKPOINT', dir: 'forward' as const, col: '#f87171' },
  ].forEach((sp) => {
    const post = buildAlleySignpost(sp.label, sp.sub, sp.dir, tex, sp.col);
    post.position.set(sp.x, 0, sp.z);
    post.rotation.y = sp.yaw;
    spaceportGroup.add(post);
    dynamicExclude.push(post);
    spaceCircles.push({ x: sp.x, z: sp.z, r: 0.36 });
    signposts.push({ label: sp.label, x: sp.x, z: sp.z });
  });

  // --------------------------------------------------------------------------
  // I. AMBIENT MOTION: BANKING FREIGHTERS, DUST DEVILS, STEAM VENTS & SPARKS
  // --------------------------------------------------------------------------
  [
    // 0: Corellian YT-1300 Light Freighter (high majestic wide sweep)
    { cx: 8, cz: 20, rx: 92, rz: 68, y: 42, yAmp: 1.8, speed: 0.085, phase: 0.2 },
    // 1: Imperial Lambda-Class Shuttle (opposite slow sweeping approach)
    { cx: -10, cz: 34, rx: 86, rz: 64, y: 35, yAmp: 2.0, speed: -0.075, phase: 2.3 },
    // 2: T-65B X-Wing Starfighter (crisp solo crossing patrol)
    { cx: 4, cz: 14, rx: 78, rz: 58, y: 28, yAmp: 2.4, speed: 0.16, phase: 4.4 },
  ].forEach((cfg, idx) => {
    const ship = buildTrafficShip(idx, tex);
    const sx = cfg.cx + Math.cos(cfg.phase) * cfg.rx;
    const sz = cfg.cz + Math.sin(cfg.phase) * cfg.rz;
    ship.position.set(sx, cfg.y, sz);
    spaceportGroup.add(ship);
    dynamicExclude.push(ship);
    trafficShips.push({
      group: ship,
      cx: cfg.cx,
      cz: cfg.cz,
      rx: cfg.rx,
      rz: cfg.rz,
      baseY: cfg.y,
      yAmp: cfg.yAmp,
      speed: cfg.speed,
      phase: cfg.phase,
      prevX: sx,
      prevZ: sz,
    });
  });

  // Swirling dust devils & heat shimmer cones in wide sun-baked squares
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xf29f54,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  [
    { x: 0, z: 66, r: 9.5, spd: 0.28 },
    { x: -12, z: -8, r: 5.2, spd: -0.34 },
    { x: 2, z: -36, r: 8.5, spd: 0.24 },
  ].forEach((dd, idx) => {
    const g = new THREE.Group();
    g.userData.dynamic = true;
    const cones: THREE.Mesh[] = [];
    for (let k = 0; k < 2; k++) {
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9 + k * 0.75, 0.25 + k * 0.22, 2.4 + k * 1.6, 8, 1, true),
        dustMat
      );
      cone.position.y = 1.2 + k * 1.8;
      g.add(cone);
      cones.push(cone);
    }
    g.position.set(dd.x, 0, dd.z);
    spaceportGroup.add(g);
    dynamicExclude.push(g);
    dustDevils.push({
      group: g,
      cones,
      homeX: dd.x,
      homeZ: dd.z,
      orbitR: dd.r,
      speed: dd.spd,
      phase: idx * 2.0,
    });
  });

  // Rising steam vent plumes near Docking Bays, Tosche Garage & Smuggler's Alleys
  const steamGeo = new THREE.SphereGeometry(0.45, 7, 5);
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xe5e0d6,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  [
    { x: 35.5, y: 0.4, z: -6.8 },   // Bay 7 apron
    { x: 56.2, y: 0.4, z: 1.5 },    // Bay 94 vent
    { x: 63.0, y: 0.4, z: 68.5 },   // Bay 95 vent
    { x: 15.8, y: 0.4, z: 42.5 },   // Tosche Garage
    { x: -62.5, y: 0.4, z: 36.2 },  // Smuggler's Alley grate
    { x: -62.2, y: 0.4, z: 75.5 },  // SW Alley pipe
  ].forEach((sv, idx) => {
    const puffs: SteamVentHandle['puffs'] = [];
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(steamGeo, steamMat);
      m.position.set(sv.x, sv.y, sv.z);
      m.userData.dynamic = true;
      spaceportGroup.add(m);
      dynamicExclude.push(m);
      puffs.push({ mesh: m, offset: k * 0.33 + idx * 0.13, speed: 0.55 + (k % 2) * 0.12, baseR: 0.7 + k * 0.18 });
    }
    steamVents.push({ puffs, originX: sv.x, originY: sv.y, originZ: sv.z });
  });

  // Periodic welding / electrical repair-bay spark emitters
  sparkEmitters.push(
    { points: new THREE.Vector3(14.2, 1.4, 44.5), timer: 1.2, interval: 2.8, color: 0xfbbf24 },
    { points: new THREE.Vector3(59.2, 1.6, 5.8), timer: 0.6, interval: 3.4, color: 0x38bdf8 },
    { points: new THREE.Vector3(67.2, 1.5, 65.5), timer: 2.1, interval: 3.8, color: 0xfb923c }
  );

  // --------------------------------------------------------------------------
  // J. EXPANDED LIVING CROWD (WAYPOINT PATROLS, ARCHETYPES & DROIDS)
  // --------------------------------------------------------------------------
  const patrolRoutes: {
    kind: 'citizen' | 'guard' | 'bounty_hunter' | 'dockworker' | 'spacer';
    variant?: 'lady_teal' | 'merchant_sand' | 'noble_teal' | 'lady_olive';
    role: CitizenActor['role'];
    speed: number;
    waypoints: [number, number][];
  }[] = [
    // Merchants & spacers winding through Bazaar & Spice Souk
    { kind: 'citizen', variant: 'merchant_sand', role: 'merchant', speed: 1.45, waypoints: [[-22, 35], [-40, 35], [-40, 66], [-20, 66]] },
    { kind: 'citizen', variant: 'lady_teal', role: 'merchant', speed: 1.32, waypoints: [[22, 35], [40, 35], [40, 66], [22, 66]] },
    { kind: 'citizen', variant: 'lady_olive', role: 'spacer', speed: 1.25, waypoints: [[-4, 42], [-4, 56], [4, 56], [4, 42]] },
    { kind: 'spacer', role: 'spacer', speed: 1.55, waypoints: [[-12.6, 12], [-12.6, 28], [0, 32], [12.6, 28], [12.6, 16]] },
    // Dockworkers looping between Bay 94, East Starport Rd & Bay 95
    { kind: 'dockworker', role: 'dockworker', speed: 1.5, waypoints: [[46, -4], [46, 16], [53, 12], [53, -3]] },
    { kind: 'dockworker', role: 'dockworker', speed: 1.42, waypoints: [[46, 56], [46, 72], [58, 68], [58, 62]] },
    { kind: 'dockworker', role: 'dockworker', speed: 1.35, waypoints: [[19, 36], [21, 50], [9, 50], [9, 36]] },
    // Bounty hunters lurking through open Smuggler's Alleys & switchbacks (clear of buildings!)
    { kind: 'bounty_hunter', role: 'bounty_hunter', speed: 1.65, waypoints: [[-64, -3], [-64, 4], [-73, 4], [-73, -3]] },
    { kind: 'bounty_hunter', role: 'bounty_hunter', speed: 1.6, waypoints: [[-60, 40], [-74, 40], [-74, 42], [-60, 42]] },
    { kind: 'bounty_hunter', role: 'bounty_hunter', speed: 1.52, waypoints: [[-64, 62], [-74, 62], [-74, 70], [-64, 70]] },
    { kind: 'bounty_hunter', role: 'bounty_hunter', speed: 1.48, waypoints: [[63, 87], [76, 87], [76, 90], [63, 90]] },
    // Checkpoint guards patrolling North Dune Gate & South Outer Gate
    { kind: 'guard', role: 'guard', speed: 1.38, waypoints: [[-10, -19], [10, -19]] },
    { kind: 'guard', role: 'guard', speed: 1.38, waypoints: [[-10, 96], [10, 96]] },
    { kind: 'guard', role: 'guard', speed: 1.32, waypoints: [[-80, 32], [-80, 38]] },
    { kind: 'guard', role: 'guard', speed: 1.32, waypoints: [[82, 32], [82, 38]] },
  ];

  patrolRoutes.forEach((rt, idx) => {
    let actorBase: Omit<CitizenActor, 'homeX' | 'homeZ' | 'patrolRadius' | 'angle' | 'speed' | 'hasParasol'>;
    if (rt.kind === 'citizen') {
      actorBase = buildCitizenNPC(tex, rt.variant ?? 'merchant_sand');
    } else if (rt.kind === 'guard') {
      const rig = createStarWarsCharacter(
        {
          archetype: 'stormtrooper',
          primaryColor: 0xe2e8f0,
          secondaryColor: 0x1e2228,
          accentColor: 0x334155,
          clothColor: 0x1e2228,
          visorColor: 0x0b0f14,
          visorStyle: 't_visor',
          hasHolsters: true,
          weapon: 'e11_blaster',
        },
        tex
      );
      actorBase = rig;
    } else if (rt.kind === 'bounty_hunter') {
      const rig = createStarWarsCharacter(
        {
          archetype: 'bounty_hunter',
          primaryColor: idx % 2 === 0 ? 0x4b5d47 : 0x5c4636,
          secondaryColor: 0x2a241f,
          accentColor: 0xc27d38,
          clothColor: 0x3b2f26,
          visorColor: 0xf59e0b,
          visorStyle: 't_visor',
          hasHolsters: true,
          weapon: 'dl18_blaster',
        },
        tex
      );
      actorBase = rig;
    } else if (rt.kind === 'dockworker') {
      const rig = createStarWarsCharacter(
        {
          archetype: 'mechanic',
          primaryColor: 0xb45309,
          secondaryColor: 0x374151,
          accentColor: 0xfbbf24,
          clothColor: 0x4b5563,
          visorColor: 0x0f172a,
          hasHolsters: false,
        },
        tex
      );
      actorBase = rig;
    } else {
      const rig = createStarWarsCharacter(
        {
          archetype: 'hooded_hunter',
          primaryColor: 0x475569,
          secondaryColor: 0x7c5a3e,
          accentColor: 0x38bdf8,
          clothColor: 0x5c4838,
          visorColor: 0x111827,
          hasHolsters: true,
        },
        tex
      );
      actorBase = rig;
    }

    const start = rt.waypoints[0];
    actorBase.group.position.set(start[0], 0, start[1]);
    actorBase.group.userData.dynamic = true;
    spaceportGroup.add(actorBase.group);
    dynamicExclude.push(actorBase.group);

    spaceCitizens.push({
      ...actorBase,
      homeX: start[0],
      homeZ: start[1],
      patrolRadius: 0,
      angle: idx * 1.4,
      speed: rt.speed,
      hasParasol: rt.variant === 'lady_olive',
      waypoints: rt.waypoints,
      wpIndex: 1 % rt.waypoints.length,
      pauseTimer: (idx % 3) * 0.65,
      idlePhase: idx * 1.9,
      stridePhase: idx * 0.8,
      role: rt.role,
    });
  });

  // --------------------------------------------------------------------------
  // K. SECTOR VISIBILITY CULLING (DISTANCE + GENEROUS HYSTERESIS)
  // --------------------------------------------------------------------------
  const updateSectorCulling = (camX: number, camZ: number, maxDist = 38) => {
    for (const sec of sectors) {
      const d = Math.hypot(camX - sec.cx, camZ - sec.cz) - sec.radius;
      const show = sec.group.visible ? d <= maxDist + 10 : d <= maxDist;
      if (sec.group.visible !== show) {
        sec.group.visible = show;
      }
    }
  };

  const hideDishesOverBoxes = (
    boxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>
  ) => {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    let changed = false;
    dishSpots.forEach(([x, , z], i) => {
      const hit = boxes.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
      if (hit) {
        instDishes.setMatrixAt(i, zeroMat);
        changed = true;
      }
    });
    if (changed) {
      instDishes.instanceMatrix.needsUpdate = true;
      instDishes.computeBoundingSphere();
    }
  };

  return {
    sectors,
    trafficShips,
    dustDevils,
    steamVents,
    flickerSigns,
    cranes,
    sparkEmitters,
    dynamicExclude,
    batchableStaticGroups,
    signposts,
    alleyHouseGroups,
    alleyHouseSpecs,
    alleyOverheadLines,
    alleyWallSigns,
    updateSectorCulling,
    hideDishesOverBoxes,
  };
}
