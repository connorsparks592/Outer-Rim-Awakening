import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { addGroundContactShadow, TILE_METERS } from './uvTiling';
import {
  buildSculptedCargoCrate,
  createBeveledBoxGeo,
  createBrassLanternGeo,
  createDesertJarGeo,
  createDrapedAwningGeo,
  createRoundedBenchCushionGeo,
  createTurnedPostGeo,
} from './sculptedProps';

export type HousingPlotId = 'spaceport' | 'jundland' | 'mos_espa';
export type HouseItemCategory = 'furniture' | 'trophies' | 'decor' | 'functional';
export type JukeboxTrackId = 'cantina' | 'ambient_dunes' | 'palace_groove' | 'off';

export interface HousePlotDef {
  id: HousingPlotId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  doorX: number;
  doorZ: number;
  yaw: number; // exterior rotation facing outward from door
  relocateCost: number;
}

export const HOUSING_PLOTS: Record<HousingPlotId, HousePlotDef> = {
  spaceport: {
    id: 'spaceport',
    name: 'Mos Eisley Courtyard Dome',
    subtitle: 'Quiet adobe residence near the West Terraces',
    x: -36.5,
    z: -10.5,
    doorX: -36.5,
    doorZ: -4.8,
    yaw: 0,
    relocateCost: 220,
  },
  jundland: {
    id: 'jundland',
    name: 'Jundland Ridge Homestead',
    subtitle: 'Scenic desert dome overlooking the canyon trail',
    x: 28.0,
    z: 30.0,
    doorX: 28.0,
    doorZ: 35.7,
    yaw: 0,
    relocateCost: 140,
  },
  mos_espa: {
    id: 'mos_espa',
    name: 'Mos Espa Plaza Villa',
    subtitle: 'Steps from the Grand Arena & podracing stands',
    x: -19.2,
    z: 68.0,
    doorX: -13.5,
    doorZ: 68.0,
    yaw: Math.PI / 2,
    relocateCost: 260,
  },
};

export const HOUSING_PLOT_ORDER: HousingPlotId[] = ['spaceport', 'jundland', 'mos_espa'];

export const PLAYER_HOUSE_RADIUS = 12.2;
export const PLAYER_HOUSE_EXIT_POS = { x: 0, y: 0, z: 11.4 };

export interface HouseItemDef {
  id: string;
  name: string;
  category: HouseItemCategory;
  cost: number;
  footprintRadius: number;
  walkable?: boolean;
  interactive?: 'stash' | 'droid_bay' | 'jukebox' | 'sabacc';
  description: string;
  accentColor: string;
}

export const HOUSE_ITEMS: HouseItemDef[] = [
  // Furniture
  {
    id: 'cantina_booth',
    name: 'Curved Cantina Booth',
    category: 'furniture',
    cost: 90,
    footprintRadius: 1.75,
    description: 'Padded curved booth with weathered alloy rim',
    accentColor: '#d97706',
  },
  {
    id: 'bunk_bed',
    name: 'Homestead Bunk Bed',
    category: 'furniture',
    cost: 85,
    footprintRadius: 1.35,
    description: 'Plaster sleeper frame with quilted desert blanket',
    accentColor: '#b45309',
  },
  {
    id: 'holo_table',
    name: 'Holo-Projector Table',
    category: 'furniture',
    cost: 140,
    footprintRadius: 1.25,
    description: 'Circular spacer table with spinning cyan star map',
    accentColor: '#22d3ee',
  },
  {
    id: 'lounge_table',
    name: 'Low Sandstone Table',
    category: 'furniture',
    cost: 55,
    footprintRadius: 1.1,
    description: 'Carved low table ideal over woven rugs',
    accentColor: '#ca8a04',
  },
  {
    id: 'stool_pair',
    name: 'Cantina Stool Pair',
    category: 'furniture',
    cost: 40,
    footprintRadius: 0.9,
    description: 'Two riveted spacer barstools',
    accentColor: '#a16207',
  },
  {
    id: 'cantina_counter',
    name: 'Drink Counter Bar',
    category: 'furniture',
    cost: 110,
    footprintRadius: 1.55,
    description: 'Curved serving counter stocked with glowing bottles',
    accentColor: '#0284c7',
  },
  {
    id: 'storage_locker',
    name: 'Armory Gear Locker',
    category: 'furniture',
    cost: 70,
    footprintRadius: 0.85,
    description: 'Tall brushed-steel locker for desert kits',
    accentColor: '#64748b',
  },
  // Trophies
  {
    id: 'carbonite_slab',
    name: 'Carbonite Trophy Slab',
    category: 'trophies',
    cost: 320,
    footprintRadius: 1.0,
    description: 'Iconic upright carbonite block with side telemetry lights',
    accentColor: '#38bdf8',
  },
  {
    id: 'krayt_skull',
    name: 'Krayt Dragon Skull',
    category: 'trophies',
    cost: 380,
    footprintRadius: 1.3,
    description: 'Bleached horned skull mounted on sandstone plinth',
    accentColor: '#f59e0b',
  },
  {
    id: 'sabacc_table',
    name: 'Personal Sabacc Table',
    category: 'trophies',
    cost: 260,
    footprintRadius: 1.65,
    interactive: 'sabacc',
    description: 'Playable emerald-felt Sabacc table for home games',
    accentColor: '#10b981',
  },
  {
    id: 'trophy_pedestal',
    name: 'Outer Rim Champion Trophy',
    category: 'trophies',
    cost: 180,
    footprintRadius: 0.75,
    description: 'Gilded championship cup under amber spotlight',
    accentColor: '#facc15',
  },
  {
    id: 'bounty_banner',
    name: 'Guild Bounty Banner',
    category: 'trophies',
    cost: 95,
    footprintRadius: 0.7,
    description: 'Crimson & gold Aurebesh tapestry on iron stand',
    accentColor: '#ef4444',
  },
  // Ambient Decor & Lighting
  {
    id: 'rug_tatooine',
    name: 'Woven Tatooine Rug',
    category: 'decor',
    cost: 45,
    footprintRadius: 2.3,
    walkable: true,
    description: 'Flat patterned desert rug (place furniture right on top)',
    accentColor: '#be123c',
  },
  {
    id: 'lantern_stand',
    name: 'Glow Lantern Stand',
    category: 'decor',
    cost: 50,
    footprintRadius: 0.6,
    description: 'Warm amber floor lantern casting cozy light',
    accentColor: '#fb923c',
  },
  {
    id: 'floor_brazier',
    name: 'Desert Fire Brazier',
    category: 'decor',
    cost: 75,
    footprintRadius: 0.8,
    description: 'Stone bowl hearth with flickering flame light',
    accentColor: '#f97316',
  },
  {
    id: 'potted_flora',
    name: 'Potted Jundland Agave',
    category: 'decor',
    cost: 40,
    footprintRadius: 0.75,
    description: 'Hardy desert succulent in terracotta urn',
    accentColor: '#22c55e',
  },
  {
    id: 'aurebesh_sign',
    name: 'Aurebesh Holo-Sign',
    category: 'decor',
    cost: 80,
    footprintRadius: 0.8,
    description: 'Standing neon-style cyan/amber cantina beacon sign',
    accentColor: '#22d3ee',
  },
  {
    id: 'moisture_lamp',
    name: 'Vapor Accent Lamp',
    category: 'decor',
    cost: 60,
    footprintRadius: 0.55,
    description: 'Brushed-chrome tower lamp with soft blue core',
    accentColor: '#60a5fa',
  },
  // Functional Stations
  {
    id: 'stash_chest',
    name: 'Reinforced Stash Chest',
    category: 'functional',
    cost: 120,
    footprintRadius: 1.0,
    interactive: 'stash',
    description: 'Separate vault for items & credits (saved on device)',
    accentColor: '#f59e0b',
  },
  {
    id: 'droid_bay',
    name: 'Companion Droid Bay',
    category: 'functional',
    cost: 150,
    footprintRadius: 1.25,
    interactive: 'droid_bay',
    description: 'Charging pad to customize your companion droid',
    accentColor: '#a855f7',
  },
  {
    id: 'jukebox',
    name: 'Outer Rim Jukebox',
    category: 'functional',
    cost: 135,
    footprintRadius: 0.9,
    interactive: 'jukebox',
    description: 'Switch music tracks audible to visiting friends',
    accentColor: '#38bdf8',
  },
];

export const HOUSE_ITEM_MAP: Record<string, HouseItemDef> = Object.fromEntries(
  HOUSE_ITEMS.map((item) => [item.id, item])
);

export const JUKEBOX_TRACKS: { id: JukeboxTrackId; label: string; subtitle: string }[] = [
  { id: 'cantina', label: 'Cantina Bounce', subtitle: 'Classic Mos Eisley jazz vibe' },
  { id: 'ambient_dunes', label: 'Twin Suns Drift', subtitle: 'Warm desert wind & synth pad' },
  { id: 'palace_groove', label: 'Palace Courtyard', subtitle: 'Deep bass Outer Rim lounge' },
  { id: 'off', label: 'Silence', subtitle: 'Mute jukebox playback' },
];

export interface PlacedHouseItem {
  uid: string;
  itemId: string;
  x: number;
  z: number;
  yaw: number;
}

export interface PlayerHousingState {
  claimed: boolean;
  plotId: HousingPlotId;
  openToRoom: boolean;
  jukeboxTrack: JukeboxTrackId;
  ownedItems: Record<string, number>;
  placedItems: PlacedHouseItem[];
  stashItems: { id: string; qty: number }[];
  stashCredits: number;
}

export interface PublishedHouseLayout {
  ownerId: string;
  ownerName: string;
  plotId: HousingPlotId;
  openToRoom: boolean;
  jukeboxTrack: JukeboxTrackId;
  placedItems: PlacedHouseItem[];
  updatedAt: number;
}

export function createDefaultHousingState(): PlayerHousingState {
  return {
    claimed: false,
    plotId: 'spaceport',
    openToRoom: true,
    jukeboxTrack: 'cantina',
    ownedItems: {
      rug_tatooine: 1,
      lounge_table: 1,
      stool_pair: 1,
      bunk_bed: 1,
      lantern_stand: 2,
      stash_chest: 1,
      jukebox: 1,
      potted_flora: 1,
    },
    placedItems: [
      { uid: 'starter_rug', itemId: 'rug_tatooine', x: 0, z: 0.5, yaw: 0 },
      { uid: 'starter_table', itemId: 'lounge_table', x: 0, z: 0.5, yaw: 0.2 },
      { uid: 'starter_stools', itemId: 'stool_pair', x: 1.5, z: 1.2, yaw: -0.9 },
      { uid: 'starter_bed', itemId: 'bunk_bed', x: -6.8, z: -4.2, yaw: 0.55 },
      { uid: 'starter_lantern_l', itemId: 'lantern_stand', x: -3.2, z: 8.8, yaw: 0 },
      { uid: 'starter_lantern_r', itemId: 'lantern_stand', x: 3.2, z: 8.8, yaw: 0 },
      { uid: 'starter_stash', itemId: 'stash_chest', x: 6.4, z: -4.4, yaw: -0.6 },
      { uid: 'starter_jukebox', itemId: 'jukebox', x: 6.8, z: 4.4, yaw: -2.2 },
      { uid: 'starter_flora', itemId: 'potted_flora', x: -6.8, z: 4.5, yaw: 0.4 },
    ],
    stashItems: [],
    stashCredits: 0,
  };
}

export function normalizeHousingState(raw: unknown): PlayerHousingState {
  const def = createDefaultHousingState();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  const plotId: HousingPlotId =
    o.plotId === 'jundland' || o.plotId === 'mos_espa' || o.plotId === 'spaceport'
      ? o.plotId
      : def.plotId;
  const jukeboxTrack: JukeboxTrackId =
    o.jukeboxTrack === 'cantina' ||
    o.jukeboxTrack === 'ambient_dunes' ||
    o.jukeboxTrack === 'palace_groove' ||
    o.jukeboxTrack === 'off'
      ? o.jukeboxTrack
      : def.jukeboxTrack;
  const ownedItems: Record<string, number> = {};
  if (o.ownedItems && typeof o.ownedItems === 'object') {
    for (const [k, v] of Object.entries(o.ownedItems as Record<string, unknown>)) {
      if (HOUSE_ITEM_MAP[k] && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        ownedItems[k] = Math.min(20, Math.floor(v));
      }
    }
  }
  const placedItems: PlacedHouseItem[] = Array.isArray(o.placedItems)
    ? o.placedItems
        .filter((it): it is PlacedHouseItem => {
          if (!it || typeof it !== 'object') return false;
          const p = it as Record<string, unknown>;
          return (
            typeof p.uid === 'string' &&
            typeof p.itemId === 'string' &&
            Boolean(HOUSE_ITEM_MAP[p.itemId]) &&
            typeof p.x === 'number' &&
            typeof p.z === 'number' &&
            typeof p.yaw === 'number'
          );
        })
        .slice(0, 60)
        .map((p) => ({
          uid: p.uid,
          itemId: p.itemId,
          x: Math.max(-PLAYER_HOUSE_RADIUS + 0.8, Math.min(PLAYER_HOUSE_RADIUS - 0.8, p.x)),
          z: Math.max(-PLAYER_HOUSE_RADIUS + 0.8, Math.min(PLAYER_HOUSE_RADIUS - 0.8, p.z)),
          yaw: p.yaw,
        }))
    : def.placedItems;
  const stashItems: { id: string; qty: number }[] = Array.isArray(o.stashItems)
    ? o.stashItems
        .filter(
          (e): e is { id: string; qty: number } =>
            Boolean(e) &&
            typeof e === 'object' &&
            typeof (e as Record<string, unknown>).id === 'string' &&
            typeof (e as Record<string, unknown>).qty === 'number' &&
            (e as { qty: number }).qty > 0
        )
        .map((e) => ({ id: e.id, qty: Math.floor(e.qty) }))
    : [];
  const stashCredits =
    typeof o.stashCredits === 'number' && Number.isFinite(o.stashCredits) && o.stashCredits >= 0
      ? Math.floor(o.stashCredits)
      : 0;

  return {
    claimed: Boolean(o.claimed),
    plotId,
    openToRoom: o.openToRoom === undefined ? true : Boolean(o.openToRoom),
    jukeboxTrack,
    ownedItems: Object.keys(ownedItems).length > 0 ? ownedItems : def.ownedItems,
    placedItems,
    stashItems,
    stashCredits,
  };
}

export function isHousePlacementValid(
  x: number,
  z: number,
  itemId: string,
  placedItems: PlacedHouseItem[],
  ignoreUid?: string | null
): boolean {
  const def = HOUSE_ITEM_MAP[itemId];
  if (!def) return false;
  const r = def.footprintRadius;
  const distCenter = Math.hypot(x, z);
  // Keep inside curved adobe dome wall
  if (distCenter + r * 0.72 > PLAYER_HOUSE_RADIUS - 0.6) return false;
  // Keep clear of the exit doorway corridor
  if (Math.abs(x) < 2.1 + (def.walkable ? 0 : r * 0.6) && z > 8.2) return false;
  if (def.walkable) return true;

  for (const existing of placedItems) {
    if (ignoreUid && existing.uid === ignoreUid) continue;
    const eDef = HOUSE_ITEM_MAP[existing.itemId];
    if (!eDef || eDef.walkable) continue;
    const minSep = (r + eDef.footprintRadius) * 0.74;
    if (Math.hypot(x - existing.x, z - existing.z) < minSep) {
      return false;
    }
  }
  return true;
}

function makeCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 128,
  h = 128
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let cachedRugTex: THREE.CanvasTexture | null = null;
let cachedBannerTex: THREE.CanvasTexture | null = null;
let cachedSignTex: THREE.CanvasTexture | null = null;

function getRugTexture(): THREE.CanvasTexture {
  if (cachedRugTex) return cachedRugTex;
  cachedRugTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(w / 2, 26);
    ctx.lineTo(w - 28, h / 2);
    ctx.lineTo(w / 2, h - 26);
    ctx.lineTo(28, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(w / 2 - 14, h / 2 - 14, 28, 28);
  });
  return cachedRugTex;
}

function getBannerTexture(): THREE.CanvasTexture {
  if (cachedBannerTex) return cachedBannerTex;
  cachedBannerTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);
    ctx.fillRect(22, 18, w - 44, 10);
    ctx.fillRect(22, h - 28, w - 44, 10);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(w / 2 - 6, h / 2 - 22, 12, 44);
    ctx.fillRect(w / 2 - 20, h / 2 - 6, 40, 12);
  }, 128, 256);
  return cachedBannerTex;
}

function getAurebeshSignTexture(): THREE.CanvasTexture {
  if (cachedSignTex) return cachedSignTex;
  cachedSignTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#0c1922';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fbbf24';
    for (let i = 0; i < 6; i += 1) {
      const gx = 16 + i * 16;
      ctx.fillRect(gx, 18, 9, 4);
      ctx.fillRect(gx, 18, 4, 24);
      if (i % 2 === 0) ctx.fillRect(gx, 38, 10, 4);
      else ctx.fillRect(gx + 6, 26, 4, 16);
    }
  }, 128, 64);
  return cachedSignTex;
}

/**
 * Exterior Tatooine homestead dome placed in Mos Eisley, Jundland Wastes, and Mos Espa.
 */
export function buildHomesteadExteriorDome(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const plasterMat = new THREE.MeshLambertMaterial({
    color: 0xd9b07e,
    map: tex.stoneWallArcade,
  });
  const trimMat = new THREE.MeshLambertMaterial({
    color: 0x8f5b34,
    map: tex.stoneWallArcade,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    color: 0x52525b,
    shininess: 48,
    specular: 0x9ca3af,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Broad cylindrical homestead base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 2.7, 16), plasterMat);
  base.position.y = 1.35;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Curved plaster dome roof
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(5.55, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    plasterMat
  );
  dome.position.y = 2.65;
  dome.castShadow = true;
  dome.receiveShadow = true;
  g.add(dome);

  // Rim cornice band
  const cornice = new THREE.Mesh(new THREE.TorusGeometry(5.62, 0.2, 6, 24), trimMat);
  cornice.rotation.x = Math.PI / 2;
  cornice.position.y = 2.65;
  g.add(cornice);

  // Roof moisture vent cupola
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.3, 8), metalMat);
  vent.position.set(-1.6, 7.6, -0.8);
  g.add(vent);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.45, 8), metalMat);
  dish.position.set(1.8, 7.2, 0.6);
  dish.rotation.x = Math.PI;
  g.add(dish);

  // Recessed arched entryway facing +Z
  const portico = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.0, 2.0), plasterMat);
  portico.position.set(0, 1.5, 5.3);
  portico.castShadow = true;
  g.add(portico);
  const archTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.75, 2.0, 12, 1, false, 0, Math.PI),
    plasterMat
  );
  archTop.rotation.z = Math.PI / 2;
  archTop.rotation.y = Math.PI / 2;
  archTop.position.set(0, 2.95, 5.3);
  g.add(archTop);

  // Blast door slab & glowing cyan/amber home beacon
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.45, 0.25), metalMat);
  door.position.set(0, 1.22, 6.26);
  g.add(door);
  const doorStrip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.3), glowMat);
  doorStrip.position.set(0, 2.55, 6.28);
  g.add(doorStrip);

  // Entry lanterns + warm welcome point light
  [-1.35, 1.35].forEach((sx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.65, 6), metalMat);
    post.position.set(sx, 0.82, 6.75);
    g.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), warmGlowMat);
    bulb.position.set(sx, 1.7, 6.75);
    g.add(bulb);
  });
  const doorLight = new THREE.PointLight(0xffb366, 2.1, 10, 1.6);
  doorLight.position.set(0, 2.4, 7.0);
  g.add(doorLight);

  addGroundContactShadow(g, tex.blobShadow, 6.6, 6.6, 0.38);
  return g;
}

export interface FurnitureStoreDef {
  id: 'spaceport' | 'jundland' | 'mos_espa';
  name: string;
  subtitle: string;
  x: number;
  z: number;
}

export const FURNITURE_STORES: Record<string, FurnitureStoreDef> = {
  spaceport: {
    id: 'spaceport',
    name: 'Eisley Emporium',
    subtitle: 'Cantina booths, bar counters & lounge furnishings',
    x: -32.0,
    z: -16.0,
  },
  jundland: {
    id: 'jundland',
    name: 'Scavenger Post',
    subtitle: 'Rugged trophies, campfires & krayt relics',
    x: 20.0,
    z: 24.0,
  },
  mos_espa: {
    id: 'mos_espa',
    name: 'Espa Bazaar',
    subtitle: 'Holo-tables, droid bays, flora & luxury decor',
    x: -24.0,
    z: 62.0,
  },
};

export function buildFurnitureStoreStallMesh(storeId: string, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x6b4226, map: tex.barkWood });
  const metalMat = new THREE.MeshPhongMaterial({ color: 0x52525b, shininess: 50, specular: 0x9ca3af });
  const tarpMat = new THREE.MeshLambertMaterial({ color: 0xd87432, map: tex.tarpStriped, side: THREE.DoubleSide });
  const counterMat = new THREE.MeshLambertMaterial({ color: 0xc99c68, map: tex.stoneWallArcade });
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0.65, specular: 0xfef08a, shininess: 80 });

  const postGeo = createTurnedPostGeo(0.11, 3.25, 10);
  [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(px, 0, pz);
    post.castShadow = true;
    g.add(post);
  });

  // Draped scalloped awning tarp
  const canopyGeo = createDrapedAwningGeo(4.2, 3.1, 0.24, 0.13, 14, 8);
  const canopy = new THREE.Mesh(canopyGeo, tarpMat);
  canopy.position.set(0, 3.26, 0.05);
  canopy.rotation.x = 0.2;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);

  // Beveled stone plinth + arched/beveled counter + polished slab
  const plinth = new THREE.Mesh(
    createBeveledBoxGeo(3.12, 0.14, 1.05, 0.08, 0.03, 1, TILE_METERS.STONE_WALL),
    new THREE.MeshLambertMaterial({ color: 0x8f6239, map: tex.stoneWallArcade })
  );
  plinth.position.set(0, 0.07, 0.4);
  g.add(plinth);

  const counter = new THREE.Mesh(
    createBeveledBoxGeo(3.2, 0.78, 1.08, 0.12, 0.05, 2, TILE_METERS.STONE_WALL),
    counterMat
  );
  counter.position.set(0, 0.5, 0.4);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const topSlab = new THREE.Mesh(
    createBeveledBoxGeo(3.38, 0.1, 1.24, 0.1, 0.03, 2, TILE_METERS.METAL),
    metalMat
  );
  topSlab.position.set(0, 0.94, 0.4);
  topSlab.castShadow = true;
  g.add(topSlab);

  // Sample decor: lathed amphora jars & hanging brass lantern
  const jarLeft = new THREE.Mesh(createDesertJarGeo(0.2, 0.52), new THREE.MeshPhongMaterial({ color: 0xb45309, shininess: 48 }));
  jarLeft.position.set(-0.95, 0.99, 0.35);
  jarLeft.castShadow = true;
  g.add(jarLeft);

  const jarMid = new THREE.Mesh(createDesertJarGeo(0.24, 0.62), metalMat);
  jarMid.position.set(0, 0.99, 0.42);
  jarMid.castShadow = true;
  g.add(jarMid);

  const lantern = new THREE.Mesh(createBrassLanternGeo(0.14, 0.34), brassMat);
  lantern.position.set(1.75, 2.48, 1.32);
  g.add(lantern);

  // Beveled steel sign frame + glowing store plaque
  const signFrame = new THREE.Mesh(
    createBeveledBoxGeo(2.58, 0.78, 0.16, 0.1, 0.035, 2, TILE_METERS.METAL),
    metalMat
  );
  signFrame.position.set(0, 2.7, -1.25);
  g.add(signFrame);

  const sign = new THREE.Mesh(
    createBeveledBoxGeo(2.38, 0.58, 0.19, 0.06, 0.02, 1),
    new THREE.MeshBasicMaterial({ color: storeId === 'spaceport' ? 0x22d3ee : storeId === 'jundland' ? 0xf59e0b : 0xa855f7 })
  );
  sign.position.set(0, 2.7, -1.25);
  g.add(sign);

  const light = new THREE.PointLight(0xffb366, 1.8, 7.0, 1.5);
  light.position.set(0, 2.4, 0.6);
  g.add(light);

  addGroundContactShadow(g, tex.blobShadow, 3.2, 2.8, 0.35);
  return g;
}

export interface PlayerHouseInteriorData {
  group: THREE.Group;
  itemsLayer: THREE.Group;
  exitLight: THREE.PointLight;
  ambientWarmLight: THREE.PointLight;
}

/**
 * Spacious domed Tatooine interior residence supporting free placement & visiting friends.
 */
export function buildPlayerHouseInteriorGroup(tex: TextureLibrary): PlayerHouseInteriorData {
  const group = new THREE.Group();
  const plasterMat = new THREE.MeshLambertMaterial({
    color: 0xd4aa79,
    map: tex.stoneWallArcade,
    side: THREE.BackSide,
  });
  const trimMat = new THREE.MeshLambertMaterial({
    color: 0x7e4e2a,
    map: tex.stoneWallArcade,
  });
  const floorMat = new THREE.MeshLambertMaterial({
    color: 0xc2935f,
    map: tex.stoneWallArcade,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    color: 0x4b5563,
    shininess: 40,
    specular: 0x9ca3af,
  });

  // Circular tiled floor
  const floor = new THREE.Mesh(new THREE.CircleGeometry(PLAYER_HOUSE_RADIUS + 0.6, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle decorative inner stone ring inlay
  const ringInlay = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 4.95, 32),
    new THREE.MeshLambertMaterial({ color: 0x8f5b34 })
  );
  ringInlay.rotation.x = -Math.PI / 2;
  ringInlay.position.y = 0.015;
  group.add(ringInlay);

  // Interior dome shell (backside rendered so we see walls inside)
  const wallCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(PLAYER_HOUSE_RADIUS + 0.3, PLAYER_HOUSE_RADIUS + 0.3, 4.4, 32, 1, true),
    plasterMat
  );
  wallCyl.position.y = 2.2;
  group.add(wallCyl);

  const domeRoof = new THREE.Mesh(
    new THREE.SphereGeometry(PLAYER_HOUSE_RADIUS + 0.3, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    plasterMat
  );
  domeRoof.position.y = 4.3;
  group.add(domeRoof);

  // Structural plaster ribs & recessed wall niches around perimeter
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0.5) continue; // keep exit clear
    const rx = Math.sin(a) * (PLAYER_HOUSE_RADIUS - 0.1);
    const rz = Math.cos(a) * (PLAYER_HOUSE_RADIUS - 0.1);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.6, 0.55), trimMat);
    pillar.position.set(rx, 2.3, rz);
    pillar.rotation.y = a;
    group.add(pillar);

    // Subtle warm wall sconce on every second pillar
    if (i % 2 === 1) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffc670 })
      );
      bulb.position.set(Math.sin(a) * (PLAYER_HOUSE_RADIUS - 0.55), 3.1, Math.cos(a) * (PLAYER_HOUSE_RADIUS - 0.55));
      group.add(bulb);
    }
  }

  // Central skylight oculus beam glow
  const skylight = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 20),
    new THREE.MeshBasicMaterial({ color: 0xffe4b5, side: THREE.DoubleSide })
  );
  skylight.rotation.x = Math.PI / 2;
  skylight.position.y = 14.8;
  group.add(skylight);

  // Baseboard trim
  const baseboard = new THREE.Mesh(new THREE.TorusGeometry(PLAYER_HOUSE_RADIUS + 0.05, 0.22, 6, 36), trimMat);
  baseboard.rotation.x = Math.PI / 2;
  baseboard.position.y = 0.2;
  group.add(baseboard);

  // Exit Door Arch at (0, 0, PLAYER_HOUSE_EXIT_POS.z)
  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 0.8), trimMat);
  exitFrame.position.set(0, 1.6, PLAYER_HOUSE_RADIUS - 0.1);
  group.add(exitFrame);
  const exitSlab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.3), metalMat);
  exitSlab.position.set(0, 1.3, PLAYER_HOUSE_RADIUS - 0.4);
  group.add(exitSlab);
  const exitGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.15, 0.34),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  exitGlow.position.set(0, 2.65, PLAYER_HOUSE_RADIUS - 0.4);
  group.add(exitGlow);

  // Warm interior lighting rig
  const ambientWarmLight = new THREE.PointLight(0xffcb88, 2.6, 28, 1.1);
  ambientWarmLight.position.set(0, 7.2, 0);
  group.add(ambientWarmLight);

  const exitLight = new THREE.PointLight(0x38bdf8, 1.8, 10, 1.4);
  exitLight.position.set(0, 2.2, PLAYER_HOUSE_EXIT_POS.z - 1.2);
  group.add(exitLight);

  const fillNorth = new THREE.PointLight(0xffb870, 1.5, 22, 1.3);
  fillNorth.position.set(0, 4.5, -7.5);
  group.add(fillNorth);

  const itemsLayer = new THREE.Group();
  group.add(itemsLayer);

  return { group, itemsLayer, exitLight, ambientWarmLight };
}

/**
 * Composite multi-part 3D procedural builders for all 21 catalog house items.
 */
export function buildHouseItemMesh(itemId: string, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x6b4226 });
  const sandstoneMat = new THREE.MeshLambertMaterial({ color: 0xc99c68, map: tex.stoneWallArcade });
  const metalMat = new THREE.MeshPhongMaterial({ color: 0x64748b, shininess: 65, specular: 0xcbd5e1 });
  const darkMetalMat = new THREE.MeshPhongMaterial({ color: 0x334155, shininess: 40, specular: 0x94a3b8 });
  const leatherMat = new THREE.MeshLambertMaterial({ color: 0x7c2d12 });
  const cushionMat = new THREE.MeshLambertMaterial({ color: 0x9a3412 });
  const boneMat = new THREE.MeshLambertMaterial({ color: 0xf1e5c8 });
  const goldMat = new THREE.MeshPhongMaterial({ color: 0xfacc15, shininess: 90, specular: 0xfef08a });
  const feltMat = new THREE.MeshLambertMaterial({ color: 0x065f46 });

  switch (itemId) {
    case 'cantina_booth': {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.75, 0.55, 14, 1, false, 0, Math.PI), leatherMat);
      seat.position.y = 0.28;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 1.15, 14, 1, true, 0, Math.PI), cushionMat);
      back.material.side = THREE.DoubleSide;
      back.position.y = 0.72;
      g.add(back);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.1, 6, 16, Math.PI), metalMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.28;
      g.add(rim);
      addGroundContactShadow(g, tex.blobShadow, 1.8, 1.8, 0.35);
      break;
    }
    case 'bunk_bed': {
      const frame = new THREE.Mesh(
        createBeveledBoxGeo(1.54, 0.46, 2.38, 0.12, 0.04, 2, TILE_METERS.STONE_WALL),
        sandstoneMat
      );
      frame.position.y = 0.23;
      g.add(frame);
      const mattress = new THREE.Mesh(
        createRoundedBenchCushionGeo(1.38, 0.24, 2.2),
        new THREE.MeshLambertMaterial({ color: 0xe7d8bf })
      );
      mattress.position.y = 0.56;
      g.add(mattress);
      const blanket = new THREE.Mesh(
        createRoundedBenchCushionGeo(1.42, 0.26, 1.28),
        leatherMat
      );
      blanket.position.set(0, 0.59, 0.42);
      g.add(blanket);
      const pillow = new THREE.Mesh(
        createRoundedBenchCushionGeo(0.92, 0.2, 0.44),
        new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
      );
      pillow.position.set(0, 0.77, -0.78);
      g.add(pillow);
      const head = new THREE.Mesh(
        createBeveledBoxGeo(1.58, 1.05, 0.2, 0.14, 0.04, 2, TILE_METERS.STONE_WALL),
        woodMat
      );
      head.position.set(0, 0.52, -1.12);
      g.add(head);
      addGroundContactShadow(g, tex.blobShadow, 1.45, 1.45, 0.34);
      break;
    }
    case 'holo_table': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 0.72, 12), darkMetalMat);
      base.position.y = 0.36;
      g.add(base);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.0, 0.16, 16), metalMat);
      top.position.y = 0.78;
      g.add(top);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.08, 12), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
      emitter.position.y = 0.9;
      g.add(emitter);
      const holoPlanet = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72, wireframe: true })
      );
      holoPlanet.position.y = 1.42;
      holoPlanet.name = 'spin_part';
      g.add(holoPlanet);
      const holoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.025, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.8 })
      );
      holoRing.rotation.x = Math.PI * 0.38;
      holoRing.position.y = 1.42;
      holoRing.name = 'spin_part_2';
      g.add(holoRing);
      const light = new THREE.PointLight(0x22d3ee, 1.5, 6.5, 1.6);
      light.position.y = 1.5;
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 1.25, 1.25, 0.34);
      break;
    }
    case 'lounge_table': {
      const top = new THREE.Mesh(
        createBeveledBoxGeo(1.78, 0.14, 1.08, 0.16, 0.035, 2, TILE_METERS.METAL),
        woodMat
      );
      top.position.y = 0.54;
      g.add(top);
      const legGeo = createTurnedPostGeo(0.06, 0.5, 8);
      [[-0.72, -0.38], [0.72, -0.38], [-0.72, 0.38], [0.72, 0.38]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, darkMetalMat);
        leg.position.set(lx, 0, lz);
        g.add(leg);
      });
      const cup = new THREE.Mesh(createDesertJarGeo(0.08, 0.2), goldMat);
      cup.position.set(-0.35, 0.61, 0.12);
      g.add(cup);
      addGroundContactShadow(g, tex.blobShadow, 1.15, 1.15, 0.28);
      break;
    }
    case 'stool_pair': {
      [-0.45, 0.45].forEach((sx) => {
        const stem = new THREE.Mesh(createTurnedPostGeo(0.11, 0.56, 10), darkMetalMat);
        stem.position.set(sx, 0, 0);
        g.add(stem);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.12, 12), leatherMat);
        pad.position.set(sx, 0.58, 0);
        g.add(pad);
      });
      addGroundContactShadow(g, tex.blobShadow, 0.9, 0.9, 0.26);
      break;
    }
    case 'cantina_counter': {
      const body = new THREE.Mesh(
        createBeveledBoxGeo(2.6, 1.02, 0.86, 0.1, 0.04, 2, TILE_METERS.STONE_WALL),
        sandstoneMat
      );
      body.position.y = 0.51;
      g.add(body);
      const top = new THREE.Mesh(
        createBeveledBoxGeo(2.78, 0.12, 1.02, 0.09, 0.03, 2, TILE_METERS.METAL),
        metalMat
      );
      top.position.y = 1.06;
      g.add(top);
      [-0.8, -0.35, 0.2, 0.75].forEach((bx, idx) => {
        const bottle = new THREE.Mesh(
          createDesertJarGeo(0.08, 0.34),
          new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x38bdf8 : 0xfbbf24 })
        );
        bottle.position.set(bx, 1.12, -0.1);
        g.add(bottle);
      });
      addGroundContactShadow(g, tex.blobShadow, 1.5, 1.5, 0.34);
      break;
    }
    case 'storage_locker': {
      const box = new THREE.Mesh(
        createBeveledBoxGeo(1.12, 2.05, 0.72, 0.08, 0.04, 2, TILE_METERS.METAL),
        metalMat
      );
      box.position.y = 1.025;
      g.add(box);
      const doorLine = new THREE.Mesh(
        createBeveledBoxGeo(0.04, 1.85, 0.74, 0.015, 0.008, 1),
        darkMetalMat
      );
      doorLine.position.y = 1.02;
      g.add(doorLine);
      const handle = new THREE.Mesh(
        createBeveledBoxGeo(0.07, 0.24, 0.1, 0.02, 0.01, 1),
        goldMat
      );
      handle.position.set(0.18, 1.06, 0.36);
      g.add(handle);
      addGroundContactShadow(g, tex.blobShadow, 0.85, 0.85, 0.32);
      break;
    }
    case 'carbonite_slab': {
      const plinth = new THREE.Mesh(
        createBeveledBoxGeo(1.32, 0.24, 0.82, 0.12, 0.04, 2, TILE_METERS.METAL),
        darkMetalMat
      );
      plinth.position.y = 0.12;
      g.add(plinth);
      const slab = new THREE.Mesh(
        createBeveledBoxGeo(1.06, 2.25, 0.44, 0.09, 0.04, 2, TILE_METERS.METAL),
        new THREE.MeshPhongMaterial({ color: 0x475569, shininess: 85, specular: 0x94a3b8 })
      );
      slab.position.set(0, 1.32, 0);
      slab.rotation.x = -0.06;
      g.add(slab);
      // Sculpted relief silhouette inside slab
      const torso = new THREE.Mesh(
        createBeveledBoxGeo(0.56, 0.95, 0.18, 0.12, 0.04, 2),
        new THREE.MeshPhongMaterial({ color: 0x64748b, shininess: 70 })
      );
      torso.position.set(0, 1.45, 0.22);
      g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshPhongMaterial({ color: 0x64748b, shininess: 70 }));
      head.position.set(0, 2.04, 0.22);
      g.add(head);
      // Side telemetry LEDs
      [-0.54, 0.54].forEach((sx) => {
        const led = new THREE.Mesh(
          createBeveledBoxGeo(0.06, 0.35, 0.08, 0.02, 0.01, 1),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        led.position.set(sx, 1.15, 0.18);
        g.add(led);
      });
      const glow = new THREE.PointLight(0x38bdf8, 1.0, 4.5, 1.6);
      glow.position.set(0, 1.5, 0.7);
      g.add(glow);
      addGroundContactShadow(g, tex.blobShadow, 0.95, 0.95, 0.36);
      break;
    }
    case 'krayt_skull': {
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.95, 8), sandstoneMat);
      pedestal.position.y = 0.47;
      g.add(pedestal);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), boneMat);
      skull.scale.set(1.0, 0.75, 1.55);
      skull.position.set(0, 1.32, 0.1);
      g.add(skull);
      [-0.36, 0.36].forEach((sx) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 7), boneMat);
        horn.position.set(sx, 1.55, -0.35);
        horn.rotation.set(-0.8, sx > 0 ? -0.45 : 0.45, 0);
        g.add(horn);
      });
      addGroundContactShadow(g, tex.blobShadow, 1.2, 1.2, 0.34);
      break;
    }
    case 'sabacc_table': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 0.78, 8), darkMetalMat);
      base.position.y = 0.39;
      g.add(base);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.48, 0.16, 8), woodMat);
      rim.position.y = 0.82;
      g.add(rim);
      const felt = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.18, 8), feltMat);
      felt.position.y = 0.83;
      g.add(felt);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.03, 6, 16), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.93;
      g.add(ring);
      const light = new THREE.PointLight(0x10b981, 1.1, 5.5, 1.6);
      light.position.y = 1.6;
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 1.65, 1.65, 0.36);
      break;
    }
    case 'trophy_pedestal': {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 1.05, 8), darkMetalMat);
      col.position.y = 0.52;
      g.add(col);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.12, 0.5, 12), goldMat);
      cup.position.y = 1.35;
      g.add(cup);
      const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 12), goldMat);
      baseCap.position.y = 1.1;
      g.add(baseCap);
      addGroundContactShadow(g, tex.blobShadow, 0.72, 0.72, 0.3);
      break;
    }
    case 'bounty_banner': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 8), darkMetalMat);
      base.position.y = 0.08;
      g.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.75, 6), metalMat);
      pole.position.y = 1.45;
      g.add(pole);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 6), goldMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.y = 2.65;
      g.add(crossbar);
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.98, 1.9),
        new THREE.MeshLambertMaterial({ map: getBannerTexture(), side: THREE.DoubleSide })
      );
      cloth.position.y = 1.68;
      g.add(cloth);
      addGroundContactShadow(g, tex.blobShadow, 0.68, 0.68, 0.25);
      break;
    }
    case 'rug_tatooine': {
      const rug = new THREE.Mesh(
        createBeveledBoxGeo(3.8, 0.05, 2.8, 0.18, 0.015, 1, TILE_METERS.CLOTH),
        new THREE.MeshLambertMaterial({ map: getRugTexture() })
      );
      rug.position.y = 0.025;
      rug.receiveShadow = true;
      g.add(rug);
      break;
    }
    case 'lantern_stand': {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.14, 10), darkMetalMat);
      foot.position.y = 0.07;
      g.add(foot);
      const rod = new THREE.Mesh(createTurnedPostGeo(0.05, 1.75, 10), darkMetalMat);
      rod.position.y = 0.12;
      g.add(rod);
      const lantern = new THREE.Mesh(
        createBrassLanternGeo(0.18, 0.42),
        new THREE.MeshPhongMaterial({ color: 0xd97706, emissive: 0xffc668, emissiveIntensity: 0.78, shininess: 80 })
      );
      lantern.position.y = 2.02;
      g.add(lantern);
      const light = new THREE.PointLight(0xffb35c, 2.0, 9, 1.4);
      light.position.y = 1.95;
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 0.52, 0.52, 0.28);
      break;
    }
    case 'floor_brazier': {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.36, 0.55, 8), darkMetalMat);
      bowl.position.y = 0.28;
      g.add(bowl);
      const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xea580c }));
      coals.position.y = 0.54;
      g.add(coals);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 7), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 }));
      flame.position.y = 0.85;
      flame.name = 'flicker_flame';
      g.add(flame);
      const light = new THREE.PointLight(0xff8c2b, 2.4, 10, 1.35);
      light.position.y = 1.1;
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 0.8, 0.8, 0.35);
      break;
    }
    case 'potted_flora': {
      const pot = new THREE.Mesh(createDesertJarGeo(0.42, 0.58), new THREE.MeshLambertMaterial({ color: 0x9a4c2e }));
      g.add(pot);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10), woodMat);
      soil.position.y = 0.52;
      g.add(soil);
      const leafMat = new THREE.MeshLambertMaterial({ color: 0x3f7d41 });
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.88, 6), leafMat);
        leaf.position.set(Math.cos(a) * 0.18, 0.92, Math.sin(a) * 0.18);
        leaf.rotation.z = -Math.cos(a) * 0.55;
        leaf.rotation.x = Math.sin(a) * 0.55;
        g.add(leaf);
      }
      addGroundContactShadow(g, tex.blobShadow, 0.72, 0.72, 0.3);
      break;
    }
    case 'aurebesh_sign': {
      const base = new THREE.Mesh(
        createBeveledBoxGeo(0.88, 0.16, 0.52, 0.1, 0.03, 2, TILE_METERS.METAL),
        darkMetalMat
      );
      base.position.y = 0.08;
      g.add(base);
      const post = new THREE.Mesh(createTurnedPostGeo(0.055, 1.85, 8), metalMat);
      post.position.y = 0.14;
      g.add(post);
      const frame = new THREE.Mesh(
        createBeveledBoxGeo(1.66, 0.86, 0.14, 0.08, 0.03, 2, TILE_METERS.METAL),
        darkMetalMat
      );
      frame.position.y = 1.95;
      g.add(frame);
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.72),
        new THREE.MeshBasicMaterial({ map: getAurebeshSignTexture(), side: THREE.DoubleSide })
      );
      panel.position.set(0, 1.95, 0.075);
      g.add(panel);
      const light = new THREE.PointLight(0x22d3ee, 1.2, 5.5, 1.6);
      light.position.set(0, 1.95, 0.45);
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 0.75, 0.75, 0.25);
      break;
    }
    case 'moisture_lamp': {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.16, 12), metalMat);
      foot.position.y = 0.08;
      g.add(foot);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.4, 12), new THREE.MeshBasicMaterial({ color: 0x60a5fa }));
      core.position.y = 0.86;
      g.add(core);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 12), metalMat);
      cap.position.y = 1.6;
      g.add(cap);
      const light = new THREE.PointLight(0x60a5fa, 1.5, 7, 1.5);
      light.position.y = 1.1;
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 0.48, 0.48, 0.24);
      break;
    }
    case 'stash_chest': {
      const crate = buildSculptedCargoCrate(1.48, 0.92, 0.88, darkMetalMat, metalMat, goldMat);
      g.add(crate);
      const lock = new THREE.Mesh(
        createBeveledBoxGeo(0.2, 0.2, 0.08, 0.03, 0.015, 1),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      lock.position.set(0, 0.64, 0.46);
      g.add(lock);
      addGroundContactShadow(g, tex.blobShadow, 1.0, 1.0, 0.36);
      break;
    }
    case 'droid_bay': {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.22, 18), darkMetalMat);
      pad.position.y = 0.11;
      g.add(pad);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 22), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.24;
      g.add(ring);
      const consoleBase = new THREE.Mesh(
        createBeveledBoxGeo(0.58, 1.25, 0.32, 0.07, 0.03, 2, TILE_METERS.METAL),
        metalMat
      );
      consoleBase.position.set(0, 0.68, -0.85);
      g.add(consoleBase);
      const screen = new THREE.Mesh(
        createBeveledBoxGeo(0.42, 0.28, 0.06, 0.03, 0.01, 1),
        new THREE.MeshBasicMaterial({ color: 0xc084fc })
      );
      screen.position.set(0, 1.08, -0.68);
      g.add(screen);
      const light = new THREE.PointLight(0xa855f7, 1.4, 6, 1.5);
      light.position.y = 1.0;
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 1.28, 1.28, 0.35);
      break;
    }
    case 'jukebox':
    default: {
      const body = new THREE.Mesh(
        createBeveledBoxGeo(1.06, 1.65, 0.72, 0.14, 0.045, 2, TILE_METERS.METAL),
        darkMetalMat
      );
      body.position.y = 0.825;
      g.add(body);
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.72, 16, 1, false, 0, Math.PI), metalMat);
      arch.rotation.z = Math.PI / 2;
      arch.rotation.y = Math.PI / 2;
      arch.position.y = 1.62;
      g.add(arch);
      const eq = new THREE.Mesh(
        createBeveledBoxGeo(0.76, 0.45, 0.07, 0.06, 0.015, 1),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      eq.position.set(0, 1.28, 0.36);
      g.add(eq);
      const glowBar = new THREE.Mesh(
        createBeveledBoxGeo(0.84, 0.14, 0.09, 0.04, 0.015, 1),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      glowBar.position.set(0, 0.75, 0.36);
      g.add(glowBar);
      const light = new THREE.PointLight(0x38bdf8, 1.3, 6, 1.5);
      light.position.set(0, 1.35, 0.65);
      g.add(light);
      addGroundContactShadow(g, tex.blobShadow, 0.9, 0.9, 0.34);
      break;
    }
  }

  return g;
}
