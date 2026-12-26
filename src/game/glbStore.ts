import {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearGlbModel,
  clearSavedCharacterGlb,
  loadGlbModel,
  loadGlbModelRecord,
  loadSavedCharacterGlbRecord,
  storeGlbModel,
  type StoredGlbModelMeta,
  type StoredGlbModelRecord,
} from './glbIndexedDb';

export {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearGlbModel,
  clearSavedCharacterGlb,
  loadGlbModel,
  loadGlbModelRecord,
  loadSavedCharacterGlbRecord,
  storeGlbModel,
  type StoredGlbModelMeta,
  type StoredGlbModelRecord,
};

export const DEFAULT_PLAYER_GLB_ASSET_ID = 'model_ue4_storm_trooper_rigged__game_ready';
export const INDEXEDDB_PLAYER_ASSET_ID = 'idb_override::stormtrooper';
export const DEFAULT_CANTINA_GLB_ASSET_ID = 'model_mos_eisley_cantina_star_wars';
export const DEFAULT_CANTINA_PLACEMENT_ID = 'place_default_mos_eisley_cantina';

/**
 * Permanent default Stormtrooper .glb URL used on first launch, fresh APK installs,
 * or after "Reset to Default" when IndexedDB has no saved override.
 * Paste a direct HTTPS .glb URL here or bundle under public/models/.
 */
export const PERMANENT_DEFAULT_STORMTROOPER_URL =
  './models/ue4_storm_trooper_rigged__game_ready.glb';

export const PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_STORMTROOPER_URL,
  './models/stormtrooper.glb',
];

export const PERMANENT_DEFAULT_CANTINA_URL = './models/mos_eisley_cantina_star_wars.glb';

export const PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_CANTINA_URL,
];

export const PERMANENT_DEFAULT_BLASTER_URL = './models/star_wars_blaster_e-11_free.glb';

export const PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_BLASTER_URL,
];

export const PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL = './models/mos_eisley_buildings_props.glb';

export const PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
];

export const PERMANENT_DEFAULT_MOS_EISLEY_BUILDINGS_URL = './models/mos_eisley_buildings.glb';

export const PERMANENT_DEFAULT_MOS_EISLEY_BUILDINGS_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_MOS_EISLEY_BUILDINGS_URL,
];

/**
 * Resolves a relative ./models/... URL safely against document.baseURI so GitHub Pages
 * subpaths and Capacitor Android WebViews always fetch the bundled asset reliably.
 */
export function resolveModelUrl(url: string): string {
  if (!url) return url;
  if (/^(https?:|blob:|data:|file:)/i.test(url)) return url;
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(url, document.baseURI).href;
    } catch {
      return url;
    }
  }
  return url;
}

export function isCantinaShellReplacementPlacement(p: GlbZonePlacement): boolean {
  if (p.zone !== 'cantina' || p.hidden) return false;
  return (
    p.assetId === DEFAULT_CANTINA_GLB_ASSET_ID ||
    p.id === DEFAULT_CANTINA_PLACEMENT_ID ||
    /cantina|interior|building/i.test(`${p.label} ${p.assetId}`)
  );
}

export type GlbCategory = 'character' | 'prop' | 'building' | 'animation';

export type GlbClipRole =
  | 'idle'
  | 'walk'
  | 'walk_left'
  | 'walk_right'
  | 'walk_back'
  | 'run'
  | 'run_left'
  | 'run_right'
  | 'crouch_idle'
  | 'crouch_aim'
  | 'crouch_walk'
  | 'jump'
  | 'death'
  | 'aim'
  | 'fire'
  | 'start_run'
  | 'walk_to_stop'
  | 'aim_to_down'
  | 'talk';

export type GlbCharacterSlot =
  | 'player'
  | 'npc_bounty_hunter'
  | 'npc_merchant'
  | 'npc_dockworker'
  | 'npc_spacer'
  | 'npc_guard'
  | 'npc_droid';

export const GLB_CHARACTER_SLOT_LABELS: Record<GlbCharacterSlot, string> = {
  player: 'Player Character',
  npc_bounty_hunter: 'Bounty Hunter NPCs',
  npc_merchant: 'Merchant NPCs',
  npc_dockworker: 'Dockworker NPCs',
  npc_spacer: 'Spacer / Crowd NPCs',
  npc_guard: 'Guard / Trooper NPCs',
  npc_droid: 'Protocol / Utility Droids',
};

export interface GlbAssetMeta {
  id: string;
  name: string;
  category: GlbCategory;
  format?: 'glb' | 'fbx';
  source: 'upload' | 'bundled';
  url?: string;
  filename?: string;
  sizeBytes: number;
  addedAt: number;
  triangles: number;
  dimensions: [number, number, number];
  boneNames: string[];
  clipNames: string[];
}

export interface GlbSlotAssignment {
  assetId: string;
  scale: number;
  yOffset: number;
  yawOffsetDeg: number;
  clipMap: Partial<Record<GlbClipRole, string>>;
}

export interface GlbZonePlacement {
  id: string;
  assetId: string;
  zone: string;
  label: string;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  scale: number;
  collidable: boolean;
  groundSnapped: boolean;
  hidden?: boolean;
}

export interface GlbManifest {
  slots: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>>;
  placements: GlbZonePlacement[];
}

export type CanonicalModelSlot =
  | 'player'
  | 'blaster'
  | 'cantina'
  | 'mos_eisley_pack'
  | 'mos_eisley_buildings';

export interface PermanentDiskStatus {
  player: boolean;
  blaster: boolean;
  cantina: boolean;
  mosEisleyPack?: boolean;
  mosEisleyPackFiles?: string[];
  mosEisleyBuildings?: boolean;
  mosEisleyBuildingsFiles?: string[];
}

export interface PermanentModelsPayload {
  assets: GlbAssetMeta[];
  slots: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>>;
  placements: GlbZonePlacement[];
  diskStatus?: PermanentDiskStatus;
}

export const DEFAULT_BUNDLED_MANIFEST: PermanentModelsPayload = {
  assets: [
    {
      id: 'model_ue4_storm_trooper_rigged__game_ready',
      name: 'Stormtrooper (UE4 Rigged)',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/ue4_storm_trooper_rigged__game_ready.glb',
      filename: 'ue4_storm_trooper_rigged__game_ready.glb',
      sizeBytes: 7217060,
      addedAt: 1798188875792,
      triangles: 34702,
      dimensions: [126.45, 184.37, 42.08],
      boneNames: [],
      clipNames: [
        'Pack Idle',
        'Pack Idle Aiming',
        'Pack Walk Forward',
        'Pack Walk Left',
        'Pack Walk Right',
        'Pack Run Backward',
        'Pack Sprint Forward',
        'Pack Sprint Left',
        'Pack Sprint Right',
        'Pack Crouch Idle',
        'Pack Crouch Aim',
        'Pack Crouch Walk',
        'Pack Jump Loop',
        'Pack Death',
        'Firing Rifle',
        'Rifle Start Run',
        'Rifle Walk To Stop',
        'Rifle Aim To Down',
      ],
    },
    {
      id: 'model_rifle_idle_8jyu',
      name: 'Rifle Idle',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_idle_8jyu.fbx',
      filename: 'rifle_idle_8jyu.fbx',
      sizeBytes: 2192768,
      addedAt: 1798188890648,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_walk',
      name: 'Rifle Walk',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_walk.fbx',
      filename: 'rifle_walk.fbx',
      sizeBytes: 1839680,
      addedAt: 1798189783537,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_run',
      name: 'Rifle Run',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_run.fbx',
      filename: 'rifle_run.fbx',
      sizeBytes: 1815776,
      addedAt: 1798189796715,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_firing_rifle',
      name: 'Firing Rifle',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/firing_rifle.fbx',
      filename: 'firing_rifle.fbx',
      sizeBytes: 1813536,
      addedAt: 1798189812206,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_firing_rifle_not_moving',
      name: 'Firing Rifle (Stationary)',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/firing_rifle_not_moving.fbx',
      filename: 'firing_rifle_not_moving.fbx',
      sizeBytes: 1861776,
      addedAt: 1798189777777,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_aim_to_down',
      name: 'Rifle Aim To Down',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_aim_to_down.fbx',
      filename: 'rifle_aim_to_down.fbx',
      sizeBytes: 1905888,
      addedAt: 1798189789204,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_start_run',
      name: 'Rifle Start Run',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_start_run.fbx',
      filename: 'rifle_start_run.fbx',
      sizeBytes: 1913616,
      addedAt: 1798189805725,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_walk_to_stop',
      name: 'Rifle Walk To Stop',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_walk_to_stop.fbx',
      filename: 'rifle_walk_to_stop.fbx',
      sizeBytes: 2140240,
      addedAt: 1798189821411,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_star_wars_blaster_e-11_free',
      name: 'Imperial E-11 Blaster',
      category: 'prop',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_blaster_e-11_free.glb',
      filename: 'star_wars_blaster_e-11_free.glb',
      sizeBytes: 9504316,
      addedAt: 1798187590599,
      triangles: 7910,
      dimensions: [4.65, 1.59, 0.81],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_CANTINA_GLB_ASSET_ID,
      name: 'Mos Eisley Cantina',
      category: 'building',
      format: 'glb',
      source: 'bundled',
      url: './models/mos_eisley_cantina_star_wars.glb',
      filename: 'mos_eisley_cantina_star_wars.glb',
      sizeBytes: 23097156,
      addedAt: 1798306449285,
      triangles: 0,
      dimensions: [37.59, 4.96, 20.77],
      boneNames: [],
      clipNames: [],
    },
  ],
  slots: {
    player: {
      assetId: 'model_ue4_storm_trooper_rigged__game_ready',
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Pack Idle',
        aim: 'Pack Idle Aiming',
        walk: 'Pack Walk Forward',
        walk_left: 'Pack Walk Left',
        walk_right: 'Pack Walk Right',
        walk_back: 'Pack Run Backward',
        run: 'Pack Sprint Forward',
        run_left: 'Pack Sprint Left',
        run_right: 'Pack Sprint Right',
        crouch_idle: 'Pack Crouch Idle',
        crouch_aim: 'Pack Crouch Aim',
        crouch_walk: 'Pack Crouch Walk',
        jump: 'Pack Jump Loop',
        death: 'Pack Death',
        fire: 'Firing Rifle',
        start_run: 'Rifle Start Run',
        walk_to_stop: 'Rifle Walk To Stop',
        aim_to_down: 'Rifle Aim To Down',
      },
    },
  },
  placements: [
    {
      id: DEFAULT_CANTINA_PLACEMENT_ID,
      assetId: DEFAULT_CANTINA_GLB_ASSET_ID,
      zone: 'cantina',
      label: 'Mos Eisley Cantina',
      x: -1.0,
      y: -0.99,
      z: 0,
      yawDeg: 90,
      scale: 1,
      collidable: false,
      groundSnapped: false,
      hidden: false,
    },
  ],
};

/**
 * In-memory URL index populated from /api/models or ./models/manifest.json
 * so every `.glb` / `.fbx` loads cleanly from `/models/`.
 */
const assetUrlMap = new Map<string, string>(
  DEFAULT_BUNDLED_MANIFEST.assets.map((a) => [a.id, a.url || `./models/${a.filename}`])
);

function dedupeAssetsById(assets: GlbAssetMeta[]): GlbAssetMeta[] {
  const seen = new Set<string>();
  const out: GlbAssetMeta[] = [];
  for (const a of assets) {
    if (!a || !a.id || seen.has(a.id)) continue;
    seen.add(a.id);
    out.push(a);
  }
  return out;
}

function registerAssetUrls(assets: GlbAssetMeta[]) {
  assetUrlMap.clear();
  for (const b of DEFAULT_BUNDLED_MANIFEST.assets) {
    if (b.url) assetUrlMap.set(b.id, b.url);
  }
  for (const a of assets) {
    if (a.url) assetUrlMap.set(a.id, a.url);
    else if (a.filename) assetUrlMap.set(a.id, `./models/${a.filename}`);
  }
}

function normalizeLoadedSlots(
  rawSlots?: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>>
): Partial<Record<GlbCharacterSlot, GlbSlotAssignment>> {
  const slots =
    rawSlots && typeof rawSlots === 'object'
      ? { ...rawSlots }
      : { ...DEFAULT_BUNDLED_MANIFEST.slots };
  const defaultPlayer = DEFAULT_BUNDLED_MANIFEST.slots.player;
  if (defaultPlayer) {
    if (!slots.player) {
      slots.player = { ...defaultPlayer, clipMap: { ...defaultPlayer.clipMap } };
    } else if (slots.player.assetId === defaultPlayer.assetId) {
      slots.player = {
        ...slots.player,
        clipMap: {
          ...defaultPlayer.clipMap,
          ...(slots.player.clipMap || {}),
        },
      };
    }
  }
  return slots;
}

function normalizeLoadedPlacements(rawPlacements?: unknown): GlbZonePlacement[] {
  if (Array.isArray(rawPlacements)) {
    return rawPlacements.map((p) => ({ ...(p as GlbZonePlacement) }));
  }
  return DEFAULT_BUNDLED_MANIFEST.placements.map((p) => ({ ...p }));
}

export async function fetchPermanentModels(): Promise<PermanentModelsPayload> {
  // Primary: live Express endpoint reading public/models/ + auto-discovering dropped .glb/.fbx files
  try {
    const res = await fetch('./api/models', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && !ct.includes('text/html')) {
      const data = (await res.json()) as Partial<PermanentModelsPayload>;
      const assets = dedupeAssetsById(Array.isArray(data.assets) ? data.assets : []);
      registerAssetUrls(assets);
      return {
        assets: assets.length > 0 ? assets : DEFAULT_BUNDLED_MANIFEST.assets,
        slots: normalizeLoadedSlots(data.slots),
        placements: normalizeLoadedPlacements(data.placements),
        diskStatus: data.diskStatus,
      };
    }
  } catch {
    // Fallback to static manifest when hosted purely statically or in APK
  }

  try {
    const res = await fetch('./models/manifest.json', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && !ct.includes('text/html')) {
      const data = (await res.json()) as Partial<PermanentModelsPayload>;
      const assets = dedupeAssetsById(Array.isArray(data.assets) ? data.assets : []);
      registerAssetUrls(assets);
      return {
        assets: assets.length > 0 ? assets : DEFAULT_BUNDLED_MANIFEST.assets,
        slots: normalizeLoadedSlots(data.slots),
        placements: normalizeLoadedPlacements(data.placements),
      };
    }
  } catch {
    // Baked manifest fallback below
  }

  registerAssetUrls(DEFAULT_BUNDLED_MANIFEST.assets);
  return {
    assets: [...DEFAULT_BUNDLED_MANIFEST.assets],
    slots: normalizeLoadedSlots(DEFAULT_BUNDLED_MANIFEST.slots),
    placements: normalizeLoadedPlacements(DEFAULT_BUNDLED_MANIFEST.placements),
  };
}

export async function listGlbAssets(): Promise<GlbAssetMeta[]> {
  const payload = await fetchPermanentModels();
  return payload.assets;
}

async function readUploadErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // non-JSON response (e.g., proxy HTML)
    }
    const clean = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return clean ? `${fallback}: ${clean.slice(0, 140)}` : fallback;
  } catch {
    return fallback;
  }
}

export async function uploadPermanentGlbAsset(
  meta: Omit<GlbAssetMeta, 'id' | 'source' | 'url' | 'addedAt'>,
  filename: string,
  data: Blob | ArrayBuffer,
  onProgress?: (pct: number, loadedBytes: number, totalBytes: number) => void,
  canonicalSlot?: CanonicalModelSlot,
  packGroup?: 'mos_eisley_pack' | 'mos_eisley_buildings'
): Promise<{ asset: GlbAssetMeta; payload: PermanentModelsPayload; diskStatus?: PermanentDiskStatus }> {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const metaPayload: Record<string, unknown> = {
    name: meta.name,
    filename,
    category: meta.category,
    format: meta.format,
    triangles: meta.triangles,
    dimensions: meta.dimensions,
    boneNames: meta.boneNames,
    clipNames: meta.clipNames,
  };
  if (canonicalSlot) {
    metaPayload.canonicalSlot = canonicalSlot;
  }
  if (packGroup) {
    metaPayload.packGroup = packGroup;
  }

  // Use 4 MB chunked uploads for anything > 8 MB so Cloud Run / nginx 32 MB limits never reject large GLBs
  const CHUNKED_THRESHOLD_BYTES = 8 * 1024 * 1024;
  const CHUNK_SIZE_BYTES = 4 * 1024 * 1024;

  let body: { asset: GlbAssetMeta; manifest: PermanentModelsPayload; diskStatus?: PermanentDiskStatus };

  if (blob.size <= CHUNKED_THRESHOLD_BYTES) {
    onProgress?.(25, 0, blob.size);
    const encodedMeta = encodeURIComponent(JSON.stringify(metaPayload));
    const res = await fetch('./api/models/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Model-Meta': encodedMeta,
      },
      body: blob,
    });
    if (!res.ok) {
      throw new Error(await readUploadErrorMessage(res, `Upload failed (${res.status})`));
    }
    onProgress?.(100, blob.size, blob.size);
    body = (await res.json()) as {
      asset: GlbAssetMeta;
      manifest: PermanentModelsPayload;
    };
  } else {
    onProgress?.(0, 0, blob.size);
    const initRes = await fetch('./api/models/upload/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        totalSize: blob.size,
        meta: metaPayload,
      }),
    });
    if (!initRes.ok) {
      throw new Error(await readUploadErrorMessage(initRes, `Upload init failed (${initRes.status})`));
    }
    const initJson = (await initRes.json()) as { uploadId?: string };
    const uploadId = initJson.uploadId;
    if (!uploadId) {
      throw new Error('Server did not return an upload session ID.');
    }

    try {
      let offset = 0;
      while (offset < blob.size) {
        const end = Math.min(blob.size, offset + CHUNK_SIZE_BYTES);
        const chunk = blob.slice(offset, end);
        let chunkOk = false;
        let lastErr: Error | null = null;
        for (let attempt = 0; attempt < 2 && !chunkOk; attempt++) {
          try {
            const chunkRes = await fetch(`./api/models/upload/chunk/${encodeURIComponent(uploadId)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: chunk,
            });
            if (!chunkRes.ok) {
              const errMsg = await readUploadErrorMessage(
                chunkRes,
                `Chunk upload failed (${chunkRes.status})`
              );
              // Don't retry permanent client rejections (400/404/413)
              if (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 408 && chunkRes.status !== 429) {
                throw new Error(errMsg);
              }
              lastErr = new Error(errMsg);
            } else {
              chunkOk = true;
            }
          } catch (err) {
            lastErr = err instanceof Error ? err : new Error('Chunk network error');
            if (lastErr.message.includes('Unsupported 3D file') || lastErr.message.includes('Upload session')) {
              throw lastErr;
            }
          }
        }
        if (!chunkOk) {
          throw lastErr || new Error('Chunk upload failed.');
        }
        offset = end;
        onProgress?.(Math.min(99, Math.round((offset / blob.size) * 100)), offset, blob.size);
      }

      const completeRes = await fetch(`./api/models/upload/complete/${encodeURIComponent(uploadId)}`, {
        method: 'POST',
      });
      if (!completeRes.ok) {
        throw new Error(await readUploadErrorMessage(completeRes, `Upload finalize failed (${completeRes.status})`));
      }
      onProgress?.(100, blob.size, blob.size);
      body = (await completeRes.json()) as {
        asset: GlbAssetMeta;
        manifest: PermanentModelsPayload;
      };
    } catch (err) {
      void fetch(`./api/models/upload/chunk/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }).catch(() => {});
      throw err;
    }
  }

  const dedupedAssets = dedupeAssetsById(body.manifest.assets);
  registerAssetUrls(dedupedAssets);
  return {
    asset: body.asset,
    payload: { ...body.manifest, assets: dedupedAssets, diskStatus: body.diskStatus },
    diskStatus: body.diskStatus,
  };
}

export async function getGlbAssetUrl(assetId: string): Promise<string | null> {
  let url = assetUrlMap.get(assetId);
  if (!url) {
    const payload = await fetchPermanentModels();
    url = assetUrlMap.get(assetId);
    if (!url) {
      const found = payload.assets.find((a) => a.id === assetId);
      url = found?.url || (found?.filename ? `./models/${found.filename}` : undefined);
    }
  }
  return url ?? null;
}

export async function loadGlbArrayBuffer(assetId: string): Promise<ArrayBuffer | null> {
  const url = await getGlbAssetUrl(assetId);
  if (!url) return null;
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.arrayBuffer();
}

export async function updateGlbAssetCategory(
  assetId: string,
  category: GlbCategory
): Promise<void> {
  const res = await fetch(`./api/models/${encodeURIComponent(assetId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category }),
  });
  if (!res.ok) {
    throw new Error(`Failed to update category (${res.status})`);
  }
}

export async function deleteGlbAsset(assetId: string): Promise<PermanentModelsPayload | null> {
  const res = await fetch(`./api/models/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`Failed to delete model (${res.status})`);
  }
  const body = (await res.json()) as { manifest?: PermanentModelsPayload; diskStatus?: PermanentDiskStatus };
  if (body.manifest) {
    registerAssetUrls(body.manifest.assets);
    return { ...body.manifest, diskStatus: body.diskStatus };
  }
  return null;
}

export function loadGlbManifest(): GlbManifest {
  const playerSlot = DEFAULT_BUNDLED_MANIFEST.slots.player;
  return {
    slots: playerSlot
      ? {
          player: {
            ...playerSlot,
            clipMap: { ...playerSlot.clipMap },
          },
        }
      : {},
    placements: DEFAULT_BUNDLED_MANIFEST.placements.map((p) => ({ ...p })),
  };
}

export function saveGlbManifest(manifest: GlbManifest): void {
  void fetch('./api/models/manifest', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      slots: manifest.slots,
      placements: manifest.placements,
    }),
  }).catch((err) => {
    console.warn('[GLBStore] Failed to persist manifest to project disk:', err);
  });
}

export function makeGlbId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function encodeExternalClipRef(assetId: string, clipName?: string): string {
  return clipName ? `ext:${assetId}::${clipName}` : `ext:${assetId}`;
}

export function parseExternalClipRef(
  value?: string
): { assetId: string; clipName?: string } | null {
  if (!value || !value.startsWith('ext:')) return null;
  const rest = value.slice(4);
  const sep = rest.indexOf('::');
  if (sep === -1) {
    return rest ? { assetId: rest } : null;
  }
  const assetId = rest.slice(0, sep);
  const clipName = rest.slice(sep + 2);
  if (!assetId) return null;
  return { assetId, clipName: clipName || undefined };
}

