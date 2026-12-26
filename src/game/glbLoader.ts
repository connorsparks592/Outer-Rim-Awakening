import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinnedObject } from 'three/addons/utils/SkeletonUtils.js';
import {
  ACTIVE_CHARACTER_IDB_SLOT,
  DEFAULT_CANTINA_GLB_ASSET_ID,
  DEFAULT_PLAYER_GLB_ASSET_ID,
  getGlbAssetUrl,
  INDEXEDDB_PLAYER_ASSET_ID,
  loadGlbArrayBuffer,
  loadSavedCharacterGlbRecord,
  parseExternalClipRef,
  PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS,
  PERMANENT_DEFAULT_BLASTER_URL,
  PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
  PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS,
  PERMANENT_DEFAULT_STORMTROOPER_URL,
  resolveModelUrl,
  type GlbCharacterSlot,
  type GlbClipRole,
  type GlbSlotAssignment,
  type GlbZonePlacement,
} from './glbStore';
import { createAllBakedStormtrooperClips } from './bakedStormtrooperAnims';

export interface ParsedModelBundle {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  format: 'glb' | 'fbx';
  loadedFromIndexedDb?: boolean;
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./draco/');

const loader = new GLTFLoader();
loader.setCrossOrigin('anonymous');
loader.setDRACOLoader(dracoLoader);
loader.setMeshoptDecoder(MeshoptDecoder);

const fbxLoader = new FBXLoader();
fbxLoader.setCrossOrigin('anonymous');
const gltfCache = new Map<string, Promise<ParsedModelBundle | null>>();
const retargetedClipCache = new Map<string, THREE.AnimationClip>();
const activeSlotObjectUrls = new Map<string, string>();

export function revokeSlotObjectUrl(slot: string): void {
  const prev = activeSlotObjectUrls.get(slot);
  if (prev) {
    URL.revokeObjectURL(prev);
    activeSlotObjectUrls.delete(slot);
  }
}

export function revokeAllGlbObjectUrls(): void {
  for (const url of activeSlotObjectUrls.values()) {
    URL.revokeObjectURL(url);
  }
  activeSlotObjectUrls.clear();
}

export interface GlbInspectResult {
  format: 'glb' | 'fbx';
  triangles: number;
  dimensions: [number, number, number];
  boneNames: string[];
  clipNames: string[];
}

export interface DetectedHumanoidBones {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  head?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  rightHand?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftShin?: THREE.Object3D;
  rightShin?: THREE.Object3D;
}

export interface GlbBlasterInstance {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  dispose: () => void;
}

export interface GlbCharacterInstance {
  group: THREE.Group;
  innerRoot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  blobShadow: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<GlbClipRole, THREE.AnimationAction>>;
  activeRole: GlbClipRole | null;
  bones: DetectedHumanoidBones;
  restRotations: Map<THREE.Object3D, THREE.Euler>;
  hasEmbeddedAnimations: boolean;
  loadedFromIndexedDb: boolean;
  attachWeaponToHand: (weapon: GlbBlasterInstance | null) => boolean;
  updateAnimation: (
    dt: number,
    elapsed: number,
    speed: number,
    sprinting: boolean,
    aiming: boolean,
    talking: boolean,
    firing?: boolean,
    opts?: {
      crouching?: boolean;
      downed?: boolean;
      airborne?: boolean;
      moveLocalX?: number;
      moveLocalZ?: number;
    }
  ) => void;
  applySlotTransform: (cfg: GlbSlotAssignment) => void;
  applyClipMap: (clipMap: Partial<Record<GlbClipRole, string>>) => void;
  dispose: () => void;
}

export interface GlbWorldBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GlbStaticInstance {
  placementId: string;
  zone: string;
  group: THREE.Group;
  innerRoot: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  collider: GlbWorldBoxCollider | null;
  applyPlacement: (p: GlbZonePlacement, groundHeight: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

function detectModelFormat(buffer: ArrayBuffer, filenameHint?: string): 'glb' | 'fbx' {
  if (buffer.byteLength >= 4) {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) === 0x46546c67) {
      return 'glb';
    }
  }
  if (buffer.byteLength >= 18) {
    const headBytes = new Uint8Array(buffer, 0, Math.min(2048, buffer.byteLength));
    let headAscii = '';
    for (let i = 0; i < Math.min(32, headBytes.length); i++) {
      headAscii += String.fromCharCode(headBytes[i]);
    }
    if (headAscii.startsWith('Kaydara FBX Binary')) {
      return 'fbx';
    }
    const textDec = new TextDecoder('utf-8', { fatal: false }).decode(headBytes);
    if (/^;\s*FBX\s+/m.test(textDec) || textDec.includes('FBXHeaderExtension')) {
      return 'fbx';
    }
  }
  if (filenameHint && /\.fbx$/i.test(filenameHint)) {
    return 'fbx';
  }
  return 'glb';
}

function parseArrayBuffer(buffer: ArrayBuffer, filenameHint?: string): Promise<ParsedModelBundle> {
  const safeCopy = buffer.slice(0);
  const fmt = detectModelFormat(safeCopy, filenameHint);
  if (fmt === 'fbx') {
    return new Promise((resolve, reject) => {
      try {
        const group = fbxLoader.parse(safeCopy, '');
        resolve({
          scene: group,
          animations: Array.isArray(group.animations) ? group.animations : [],
          format: 'fbx',
        });
      } catch (err) {
        reject(err);
      }
    });
  }
  return new Promise((resolve, reject) => {
    loader.parse(
      safeCopy,
      '',
      (gltf) =>
        resolve({
          scene: gltf.scene,
          animations: gltf.animations ?? [],
          format: 'glb',
        }),
      (err) => reject(err)
    );
  });
}

export function clearGlbCache(assetId?: string): void {
  if (assetId) {
    gltfCache.delete(assetId);
    gltfCache.delete(`player::${assetId}`);
    if (assetId === INDEXEDDB_PLAYER_ASSET_ID || assetId === DEFAULT_PLAYER_GLB_ASSET_ID) {
      gltfCache.delete(INDEXEDDB_PLAYER_ASSET_ID);
      gltfCache.delete(`player::${INDEXEDDB_PLAYER_ASSET_ID}`);
      gltfCache.delete(`player::${DEFAULT_PLAYER_GLB_ASSET_ID}`);
    }
    for (const key of Array.from(retargetedClipCache.keys())) {
      if (key.includes(`::${assetId}::`) || key.startsWith(`${assetId}::`)) {
        retargetedClipCache.delete(key);
      }
    }
  } else {
    gltfCache.clear();
    retargetedClipCache.clear();
  }
}

async function loadBundleFromIndexedDbBuffer(
  slotKey: string,
  buffer: ArrayBuffer,
  filenameHint?: string
): Promise<ParsedModelBundle> {
  const fmt = detectModelFormat(buffer, filenameHint);
  if (fmt === 'fbx') {
    return parseArrayBuffer(buffer, filenameHint);
  }
  revokeSlotObjectUrl(slotKey);
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  const objectUrl = URL.createObjectURL(blob);
  activeSlotObjectUrls.set(slotKey, objectUrl);
  const gltf = await loader.loadAsync(objectUrl);
  return {
    scene: gltf.scene,
    animations: gltf.animations ?? [],
    format: 'glb',
  };
}

async function tryFetchAndParseModel(url: string): Promise<ParsedModelBundle> {
  const res = await fetch(url, { cache: 'default' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error(`Received HTML instead of binary model at ${url}`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 12) {
    throw new Error(`Empty/truncated model response (${buf.byteLength} bytes) at ${url}`);
  }
  return parseArrayBuffer(buf, url);
}

async function tryLoadModelUrl(url: string): Promise<ParsedModelBundle> {
  const resolved = resolveModelUrl(url);
  if (/\.fbx(?:$|\?)/i.test(resolved)) {
    const group = await fbxLoader.loadAsync(resolved);
    return {
      scene: group,
      animations: Array.isArray(group.animations) ? group.animations : [],
      format: 'fbx',
    };
  }
  try {
    const gltf = await loader.loadAsync(resolved);
    return {
      scene: gltf.scene,
      animations: gltf.animations ?? [],
      format: 'glb',
    };
  } catch (xhrErr) {
    // Fallback to fetch() + GLTFLoader.parse() in case XHR/blob handling glitches on static hosts or WebViews
    try {
      return await tryFetchAndParseModel(resolved);
    } catch (fetchErr) {
      throw fetchErr ?? xhrErr;
    }
  }
}

export async function loadCachedGltf(
  assetId: string,
  opts?: { slot?: GlbCharacterSlot; forceReload?: boolean }
): Promise<ParsedModelBundle | null> {
  const isPlayerSlot = opts?.slot === 'player' || assetId === INDEXEDDB_PLAYER_ASSET_ID;
  const cacheKey = isPlayerSlot ? `player::${assetId}` : assetId;

  if (opts?.forceReload) {
    gltfCache.delete(cacheKey);
  } else {
    const existing = gltfCache.get(cacheKey);
    if (existing) return existing;
  }

  const p = (async () => {
    try {
      await MeshoptDecoder.ready;
      let bundle: ParsedModelBundle | null = null;
      let loadedFromIndexedDb = false;

      if (isPlayerSlot) {
        try {
          const savedRecord = await loadSavedCharacterGlbRecord();
          if (savedRecord && savedRecord.arrayBuffer.byteLength >= 12) {
            bundle = await loadBundleFromIndexedDbBuffer(
              ACTIVE_CHARACTER_IDB_SLOT,
              savedRecord.arrayBuffer,
              savedRecord.meta.filename
            );
            loadedFromIndexedDb = true;
          } else {
            revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
          }
        } catch (idbErr) {
          // Never let a stale/corrupt IndexedDB override block fallback to the permanent Stormtrooper
          console.warn('[ModelLoader] IndexedDB override failed; falling back to default Stormtrooper:', idbErr);
          revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
          bundle = null;
          loadedFromIndexedDb = false;
        }
      }

      if (!bundle) {
        const primaryUrl =
          assetId === INDEXEDDB_PLAYER_ASSET_ID
            ? PERMANENT_DEFAULT_STORMTROOPER_URL
            : await getGlbAssetUrl(assetId);
        const isDefaultStormtrooper =
          isPlayerSlot || assetId === DEFAULT_PLAYER_GLB_ASSET_ID;
        const isDefaultCantina = assetId === DEFAULT_CANTINA_GLB_ASSET_ID;
        const candidateUrls = Array.from(
          new Set(
            [
              primaryUrl,
              ...(isDefaultStormtrooper ? PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS : []),
              ...(isDefaultCantina ? PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS : []),
            ].filter((u): u is string => Boolean(u && typeof u === 'string'))
          )
        );

        let lastErr: unknown = null;
        for (const url of candidateUrls) {
          try {
            bundle = await tryLoadModelUrl(url);
            break;
          } catch (err) {
            lastErr = err;
            console.warn(`[ModelLoader] Candidate failed for ${assetId}: ${url}`, err);
          }
        }

        if (!bundle) {
          const buf = await loadGlbArrayBuffer(assetId).catch(() => null);
          if (buf && buf.byteLength >= 12) {
            bundle = await parseArrayBuffer(buf);
          } else {
            if (lastErr) throw lastErr;
            return null;
          }
        }
      }

      bundle.animations = (bundle.animations ?? []).filter(
        (c) => c.duration > 0.01 && c.tracks.length > 0
      );

      const hasUe4PelvisBone = Boolean(bundle.scene.getObjectByName('pelvis_01'));
      const attachBakedTrooperClips =
        (bundle.animations.length === 0 && hasUe4PelvisBone) ||
        (!loadedFromIndexedDb &&
          (assetId === DEFAULT_PLAYER_GLB_ASSET_ID ||
            (isPlayerSlot && assetId === INDEXEDDB_PLAYER_ASSET_ID)));
      if (attachBakedTrooperClips) {
        const existingNames = new Set(bundle.animations.map((c) => c.name));
        for (const bakedClip of createAllBakedStormtrooperClips()) {
          if (!existingNames.has(bakedClip.name)) {
            bundle.animations.push(bakedClip);
          }
        }
      }
      bundle.loadedFromIndexedDb = loadedFromIndexedDb;
      return bundle;
    } catch (err) {
      console.warn('[ModelLoader] Failed to load asset:', assetId, err);
      gltfCache.delete(cacheKey);
      return null;
    }
  })();
  gltfCache.set(cacheKey, p);
  return p;
}

interface RawGltfJson {
  scenes?: Array<{ nodes?: number[] }>;
  scene?: number;
  nodes?: Array<{
    name?: string;
    mesh?: number;
    children?: number[];
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
  }>;
  meshes?: Array<{
    primitives?: Array<{
      mode?: number;
      indices?: number;
      attributes?: Record<string, number>;
    }>;
  }>;
  accessors?: Array<{
    count?: number;
    min?: number[];
    max?: number[];
  }>;
  skins?: Array<{ joints?: number[] }>;
  animations?: Array<{ name?: string; channels?: unknown[] }>;
}

function inspectGlbJsonBytes(jsonBytes: Uint8Array): GlbInspectResult {
  const jsonText = new TextDecoder('utf-8', { fatal: false }).decode(jsonBytes);
  const gltf = JSON.parse(jsonText) as RawGltfJson;
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];

  const getPrimitiveTriCount = (prim: { mode?: number; indices?: number; attributes?: Record<string, number> }): number => {
    const mode = prim.mode ?? 4; // TRIANGLES
    let vertCount = 0;
    if (typeof prim.indices === 'number' && accessors[prim.indices]?.count) {
      vertCount = accessors[prim.indices].count ?? 0;
    } else if (typeof prim.attributes?.POSITION === 'number' && accessors[prim.attributes.POSITION]?.count) {
      vertCount = accessors[prim.attributes.POSITION].count ?? 0;
    }
    if (mode === 4) return vertCount / 3;
    if (mode === 5 || mode === 6) return Math.max(0, vertCount - 2);
    return 0;
  };

  let triangles = 0;
  const worldBox = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const localMat = new THREE.Matrix4();

  const walkNode = (nodeIdx: number, parentMat: THREE.Matrix4, depth = 0) => {
    if (depth > 64) return;
    const node = nodes[nodeIdx];
    if (!node) return;
    const worldMat = parentMat.clone();
    if (Array.isArray(node.matrix) && node.matrix.length === 16) {
      localMat.fromArray(node.matrix);
      worldMat.multiply(localMat);
    } else if (node.translation || node.rotation || node.scale) {
      tmpPos.set(node.translation?.[0] ?? 0, node.translation?.[1] ?? 0, node.translation?.[2] ?? 0);
      tmpQuat.set(
        node.rotation?.[0] ?? 0,
        node.rotation?.[1] ?? 0,
        node.rotation?.[2] ?? 0,
        node.rotation?.[3] ?? 1
      );
      tmpScale.set(node.scale?.[0] ?? 1, node.scale?.[1] ?? 1, node.scale?.[2] ?? 1);
      localMat.compose(tmpPos, tmpQuat, tmpScale);
      worldMat.multiply(localMat);
    }

    if (typeof node.mesh === 'number' && meshes[node.mesh]) {
      for (const prim of meshes[node.mesh].primitives ?? []) {
        triangles += getPrimitiveTriCount(prim);
        const posAccIdx = prim.attributes?.POSITION;
        if (typeof posAccIdx === 'number' && accessors[posAccIdx]) {
          const acc = accessors[posAccIdx];
          if (Array.isArray(acc.min) && acc.min.length >= 3 && Array.isArray(acc.max) && acc.max.length >= 3) {
            tmpBox.min.set(acc.min[0], acc.min[1], acc.min[2]);
            tmpBox.max.set(acc.max[0], acc.max[1], acc.max[2]);
            tmpBox.applyMatrix4(worldMat);
            worldBox.union(tmpBox);
          }
        }
      }
    }

    if (Array.isArray(node.children)) {
      for (const childIdx of node.children) {
        walkNode(childIdx, worldMat, depth + 1);
      }
    }
  };

  const sceneList = Array.isArray(gltf.scenes) ? gltf.scenes : [];
  const rootScene = sceneList[typeof gltf.scene === 'number' ? gltf.scene : 0];
  const rootNodes = Array.isArray(rootScene?.nodes) ? rootScene.nodes : [];
  if (rootNodes.length > 0) {
    const idMat = new THREE.Matrix4();
    for (const rn of rootNodes) {
      walkNode(rn, idMat);
    }
  } else {
    for (const mesh of meshes) {
      for (const prim of mesh.primitives ?? []) {
        triangles += getPrimitiveTriCount(prim);
        const posAccIdx = prim.attributes?.POSITION;
        if (typeof posAccIdx === 'number' && accessors[posAccIdx]) {
          const acc = accessors[posAccIdx];
          if (Array.isArray(acc.min) && acc.min.length >= 3 && Array.isArray(acc.max) && acc.max.length >= 3) {
            tmpBox.min.set(acc.min[0], acc.min[1], acc.min[2]);
            tmpBox.max.set(acc.max[0], acc.max[1], acc.max[2]);
            worldBox.union(tmpBox);
          }
        }
      }
    }
  }

  const size = new THREE.Vector3(1, 1, 1);
  if (!worldBox.isEmpty()) {
    worldBox.getSize(size);
  }

  const boneSet = new Set<string>();
  for (const skin of gltf.skins ?? []) {
    for (const jointIdx of skin.joints ?? []) {
      const jointName = nodes[jointIdx]?.name;
      if (jointName) boneSet.add(jointName);
    }
  }

  const clipNames = (gltf.animations ?? [])
    .filter((a) => !a.channels || a.channels.length > 0)
    .map((a, idx) => a.name || `Clip ${idx + 1}`);

  return {
    format: 'glb',
    triangles: Math.max(0, Math.round(triangles)),
    dimensions: [
      Math.max(0.01, Math.round(size.x * 100) / 100),
      Math.max(0.01, Math.round(size.y * 100) / 100),
      Math.max(0.01, Math.round(size.z * 100) / 100),
    ],
    boneNames: Array.from(boneSet),
    clipNames,
  };
}

/**
 * Inspects a .glb or .fbx Blob/File or ArrayBuffer without decoding 100+ MB of textures into RAM.
 * For .glb files, reads only the 20-byte header + Chunk 0 JSON (< 2 MB even on a 130 MB Cantina GLB).
 */
export async function inspectModelFile(
  input: Blob | ArrayBuffer,
  filenameHint?: string
): Promise<GlbInspectResult> {
  if (input instanceof Blob) {
    if (input.size >= 20) {
      const headBuf = await input.slice(0, 20).arrayBuffer();
      const headView = new DataView(headBuf);
      const magic = headView.getUint32(0, true);
      if (magic === 0x46546c67) {
        const chunk0Len = headView.getUint32(12, true);
        const chunk0Type = headView.getUint32(16, true);
        if (chunk0Type === 0x4e4f534a && chunk0Len > 0 && 20 + chunk0Len <= input.size) {
          const jsonBuf = await input.slice(20, 20 + chunk0Len).arrayBuffer();
          return inspectGlbJsonBytes(new Uint8Array(jsonBuf));
        }
      }
    }
    const fullBuf = await input.arrayBuffer();
    return inspectGlbArrayBuffer(fullBuf, filenameHint);
  }
  return inspectGlbArrayBuffer(input, filenameHint);
}

export async function inspectGlbArrayBuffer(
  buffer: ArrayBuffer,
  filenameHint?: string
): Promise<GlbInspectResult> {
  if (buffer.byteLength >= 20) {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) === 0x46546c67) {
      const chunk0Len = view.getUint32(12, true);
      const chunk0Type = view.getUint32(16, true);
      if (chunk0Type === 0x4e4f534a && chunk0Len > 0 && 20 + chunk0Len <= buffer.byteLength) {
        try {
          return inspectGlbJsonBytes(new Uint8Array(buffer, 20, chunk0Len));
        } catch {
          // Fall through to full GLTFLoader parse if custom non-standard chunk
        }
      }
    }
  }

  const bundle = await parseArrayBuffer(buffer, filenameHint);
  let triangles = 0;
  const boneSet = new Set<string>();
  const boneBox = new THREE.Box3();
  const tmpPos = new THREE.Vector3();

  bundle.scene.updateMatrixWorld(true);
  bundle.scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const geo = mesh.geometry;
      if (geo.index) {
        triangles += geo.index.count / 3;
      } else if (geo.attributes.position) {
        triangles += geo.attributes.position.count / 3;
      }
    }
    if ((obj as THREE.Bone).isBone) {
      if (obj.name) boneSet.add(obj.name);
      obj.getWorldPosition(tmpPos);
      boneBox.expandByPoint(tmpPos);
    }
  });

  const meshBox = new THREE.Box3().setFromObject(bundle.scene);
  const box = !meshBox.isEmpty() ? meshBox : boneBox;
  const size = new THREE.Vector3(1, 1, 1);
  if (!box.isEmpty()) {
    box.getSize(size);
  }

  return {
    format: bundle.format,
    triangles: Math.round(triangles),
    dimensions: [
      Math.max(0.01, Math.round(size.x * 100) / 100),
      Math.max(0.01, Math.round(size.y * 100) / 100),
      Math.max(0.01, Math.round(size.z * 100) / 100),
    ],
    boneNames: Array.from(boneSet),
    clipNames: bundle.animations
      .filter((c) => c.duration > 0.01 && c.tracks.length > 0)
      .map((c, idx) => c.name || `Clip ${idx + 1}`),
  };
}

/**
 * Harmonizes imported GLB/FBX materials with our Natural Golden Hour lighting:
 * - Enables crisp cast/receive shadows on meshes.
 * - Prevents plastic mirror glare on clothes/stone downloaded from mixed exporters.
 * - Preserves skinning, textures, alpha cutouts, and double-sided cloaks safely.
 */
function normalizeGlbMaterials(
  root: THREE.Object3D,
  opts?: { isInteriorShell?: boolean }
): void {
  const clonedByUuid = new Map<string, THREE.Material>();
  const isInteriorShell = Boolean(opts?.isInteriorShell);

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const lowerName = (mesh.name || '').toLowerCase();
    // Enclosed room shells (floor/walls/ceiling) shouldn't cast opaque sun shadows into the interior
    const isShellSurface =
      isInteriorShell &&
      /(chao|solo|parede|teto|floor|wall|ceil|roof)/.test(lowerName);
    mesh.castShadow = !isShellSurface;
    mesh.receiveShadow = true;
    mesh.frustumCulled = !(mesh as THREE.SkinnedMesh).isSkinnedMesh;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((m) => {
      if (!m) return m;
      let clone = clonedByUuid.get(m.uuid);
      if (!clone) {
        clone = m.clone();
        const std = clone as THREE.MeshStandardMaterial;
        const phys = clone as THREE.MeshPhysicalMaterial;
        let isTransmissiveGlass = false;

        if (phys.isMeshPhysicalMaterial && phys.transmission > 0) {
          // Neutralize KHR_materials_transmission to avoid an expensive extra full-scene render pass
          // inside the 640x480 WebGLRenderTarget pipeline (which can stall or glitch WebGL/WebView).
          isTransmissiveGlass = true;
          phys.transmission = 0;
          phys.thickness = 0;
          phys.transparent = true;
          phys.opacity = Math.min(phys.opacity > 0 ? phys.opacity : 0.55, 0.55);
          phys.depthWrite = false;
        }

        if (std.isMeshStandardMaterial) {
          if (!std.metalnessMap && std.metalness < 0.35) {
            std.roughness = Math.max(std.roughness, 0.58);
          }
          // Subtle safety so dark hair/robes don't clip to flat black
          std.envMapIntensity = Math.min(std.envMapIntensity ?? 1, 0.85);
        } else if ((clone as THREE.MeshPhongMaterial).isMeshPhongMaterial) {
          const phong = clone as THREE.MeshPhongMaterial;
          phong.shininess = Math.min(phong.shininess ?? 30, 26);
          if (phong.specular) {
            phong.specular.multiplyScalar(0.35);
          }
          if (phong.map) {
            phong.map.colorSpace = THREE.SRGBColorSpace;
            phong.map.needsUpdate = true;
          }
        } else if ((clone as THREE.MeshLambertMaterial).isMeshLambertMaterial) {
          const lamb = clone as THREE.MeshLambertMaterial;
          if (lamb.map) {
            lamb.map.colorSpace = THREE.SRGBColorSpace;
            lamb.map.needsUpdate = true;
          }
        }
        if (!isTransmissiveGlass && std.transparent && std.opacity < 0.98) {
          std.alphaTest = Math.max(std.alphaTest || 0, 0.05);
        }
        if (
          lowerName.includes('cape') ||
          lowerName.includes('cloak') ||
          lowerName.includes('robe') ||
          lowerName.includes('cloth') ||
          lowerName.includes('fabric') ||
          lowerName.includes('leaf') ||
          lowerName.includes('tarp')
        ) {
          clone.side = THREE.DoubleSide;
        }
        clonedByUuid.set(m.uuid, clone);
      }
      return clone;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });
}

function cleanBoneName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(mixamorig|bip01|armature|skeleton|rig)[:_\s.-]*/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Auto-detects humanoid bones across Mixamo, Unity, Blender, ReadyPlayerMe, and generic rigs.
 */
export function autoDetectHumanoidBones(root: THREE.Object3D): DetectedHumanoidBones {
  const found: DetectedHumanoidBones = {};
  const candidates: Array<{ obj: THREE.Object3D; key: string; isBone: boolean }> = [];

  root.traverse((obj) => {
    if (!obj.name) return;
    candidates.push({
      obj,
      key: cleanBoneName(obj.name),
      isBone: Boolean((obj as THREE.Bone).isBone),
    });
  });

  // Prefer actual THREE.Bone objects first
  candidates.sort((a, b) => Number(b.isBone) - Number(a.isBone));

  const globalExclude = ['twist', 'ik', 'end', 'dummy', 'socket', 'prop', 'weapon', 'gun', 'corrective', 'roll'];

  const pick = (patterns: string[], exclude: string[] = []): THREE.Object3D | undefined => {
    const blocked = [...globalExclude, ...exclude];
    for (const p of patterns) {
      const hit = candidates.find(
        (c) =>
          (c.key === p || c.key.includes(p)) &&
          !blocked.some((ex) => c.key.includes(ex))
      );
      if (hit) return hit.obj;
    }
    return undefined;
  };

  found.hips = pick(['hips', 'pelvis', 'rootbone']);
  found.spine = pick(['spine2', 'spine02', 'upperchest', 'chest', 'spine1', 'spine01', 'spine']);
  found.head = pick(['head'], ['headtop', 'headend']);

  found.leftArm = pick(['leftupperarm', 'leftarm', 'lupperarm', 'upperarml', 'arml', 'shoulderl'], ['fore', 'lower', 'hand', 'finger', 'clavicle']);
  found.rightArm = pick(['rightupperarm', 'rightarm', 'rupperarm', 'upperarmr', 'armr', 'shoulderr'], ['fore', 'lower', 'hand', 'finger', 'clavicle']);
  found.leftForearm = pick(['leftforearm', 'leftlowerarm', 'lforearm', 'forearml', 'lowerarml'], ['hand', 'finger']);
  found.rightForearm = pick(['rightforearm', 'rightlowerarm', 'rforearm', 'forearmr', 'lowerarmr'], ['hand', 'finger']);
  found.rightHand = pick(['righthand', 'handr', 'rhand', 'wristr', 'rightwrist'], ['thumb', 'index', 'middle', 'ring', 'pinky', 'finger']);

  found.leftLeg = pick(['leftupleg', 'leftthigh', 'leftupperleg', 'lthigh', 'thighl', 'upperlegl'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  found.rightLeg = pick(['rightupleg', 'rightthigh', 'rightupperleg', 'rthigh', 'thighr', 'upperlegr'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  found.leftShin = pick(['leftleg', 'leftshin', 'leftlowerleg', 'lshin', 'shinl', 'calfl', 'lowerlegl'], ['up', 'thigh', 'foot', 'toe', 'ball']);
  found.rightShin = pick(['rightleg', 'rightshin', 'rightlowerleg', 'rshin', 'shinr', 'calfr', 'lowerlegr'], ['up', 'thigh', 'foot', 'toe', 'ball']);

  return found;
}

type RetargetBoneRole =
  | 'hips'
  | 'spine'
  | 'spine1'
  | 'spine2'
  | 'neck'
  | 'head'
  | 'leftClavicle'
  | 'leftArm'
  | 'leftForearm'
  | 'leftHand'
  | 'leftMiddle'
  | 'rightClavicle'
  | 'rightArm'
  | 'rightForearm'
  | 'rightHand'
  | 'rightMiddle'
  | 'leftLeg'
  | 'leftShin'
  | 'leftFoot'
  | 'leftToe'
  | 'rightLeg'
  | 'rightShin'
  | 'rightFoot'
  | 'rightToe';

type RetargetBoneMap = Partial<Record<RetargetBoneRole, THREE.Object3D>>;

function detectRetargetBones(root: THREE.Object3D): RetargetBoneMap {
  const candidates: Array<{ obj: THREE.Object3D; key: string; isBone: boolean }> = [];
  root.traverse((obj) => {
    if (!obj.name) return;
    candidates.push({
      obj,
      key: cleanBoneName(obj.name),
      isBone: Boolean((obj as THREE.Bone).isBone),
    });
  });
  candidates.sort((a, b) => Number(b.isBone) - Number(a.isBone));

  const globalExclude = ['twist', 'ik', 'end', 'dummy', 'socket', 'prop', 'weapon', 'gun', 'corrective', 'roll'];
  const used = new Set<THREE.Object3D>();

  const pick = (patterns: string[], exclude: string[] = []): THREE.Object3D | undefined => {
    const blocked = [...globalExclude, ...exclude];
    for (const p of patterns) {
      const hit = candidates.find(
        (c) =>
          !used.has(c.obj) &&
          (c.key === p || c.key.includes(p)) &&
          !blocked.some((ex) => c.key.includes(ex))
      );
      if (hit) {
        used.add(hit.obj);
        return hit.obj;
      }
    }
    return undefined;
  };

  const map: RetargetBoneMap = {};
  map.hips = pick(['hips', 'pelvis', 'rootbone']);
  map.spine2 = pick(['spine2', 'spine02', 'upperchest', 'chest']);
  map.spine1 = pick(['spine1', 'spine01']);
  map.spine = pick(['spine', 'abdomen', 'torso'], ['spine1', 'spine2', 'spine01', 'spine02']);
  map.neck = pick(['neck', 'neck01']);
  map.head = pick(['head'], ['headtop', 'headend']);

  map.leftClavicle = pick(['leftshoulder', 'leftclavicle', 'lclavicle', 'claviclel', 'lshoulder']);
  map.leftArm = pick(['leftupperarm', 'leftarm', 'lupperarm', 'upperarml', 'arml'], ['fore', 'lower', 'hand', 'finger', 'clavicle', 'shoulder']);
  map.leftForearm = pick(['leftforearm', 'leftlowerarm', 'lforearm', 'forearml', 'lowerarml'], ['hand', 'finger']);
  map.leftHand = pick(['lefthand', 'handl', 'lhand', 'wristl', 'leftwrist'], ['thumb', 'index', 'middle', 'ring', 'pinky', 'finger']);
  map.leftMiddle = pick(['lefthandmiddle1', 'middle01l', 'middle1l', 'lmiddle1', 'lefthandmiddle']);

  map.rightClavicle = pick(['rightshoulder', 'rightclavicle', 'rclavicle', 'clavicler', 'rshoulder']);
  map.rightArm = pick(['rightupperarm', 'rightarm', 'rupperarm', 'upperarmr', 'armr'], ['fore', 'lower', 'hand', 'finger', 'clavicle', 'shoulder']);
  map.rightForearm = pick(['rightforearm', 'rightlowerarm', 'rforearm', 'forearmr', 'lowerarmr'], ['hand', 'finger']);
  map.rightHand = pick(['righthand', 'handr', 'rhand', 'wristr', 'rightwrist'], ['thumb', 'index', 'middle', 'ring', 'pinky', 'finger']);
  map.rightMiddle = pick(['righthandmiddle1', 'middle01r', 'middle1r', 'rmiddle1', 'righthandmiddle']);

  map.leftLeg = pick(['leftupleg', 'leftthigh', 'leftupperleg', 'lthigh', 'thighl', 'upperlegl'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  map.leftShin = pick(['leftleg', 'leftshin', 'leftlowerleg', 'lshin', 'shinl', 'calfl', 'lowerlegl'], ['up', 'thigh', 'foot', 'toe', 'ball']);
  map.leftFoot = pick(['leftfoot', 'footl', 'lfoot', 'anklel'], ['toe', 'ball']);
  map.leftToe = pick(['lefttoebase', 'lefttoe', 'toel', 'ltoe', 'leftball']);

  map.rightLeg = pick(['rightupleg', 'rightthigh', 'rightupperleg', 'rthigh', 'thighr', 'upperlegr'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  map.rightShin = pick(['rightleg', 'rightshin', 'rightlowerleg', 'rshin', 'shinr', 'calfr', 'lowerlegr'], ['up', 'thigh', 'foot', 'toe', 'ball']);
  map.rightFoot = pick(['rightfoot', 'footr', 'rfoot', 'ankler'], ['toe', 'ball']);
  map.rightToe = pick(['righttoebase', 'righttoe', 'toer', 'rtoe', 'rightball']);

  return map;
}

function measureCharacterBasis(
  root: THREE.Object3D,
  bones: RetargetBoneMap
): { left: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3; height: number } {
  root.updateMatrixWorld(true);
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const left = new THREE.Vector3(1, 0, 0);

  if (bones.leftLeg && bones.rightLeg) {
    bones.leftLeg.getWorldPosition(p1);
    bones.rightLeg.getWorldPosition(p2);
    p1.sub(p2);
    p1.y = 0;
    if (p1.lengthSq() > 1e-4) left.copy(p1).normalize();
  } else if (bones.leftArm && bones.rightArm) {
    bones.leftArm.getWorldPosition(p1);
    bones.rightArm.getWorldPosition(p2);
    p1.sub(p2);
    p1.y = 0;
    if (p1.lengthSq() > 1e-4) left.copy(p1).normalize();
  }
  const forward = new THREE.Vector3().crossVectors(left, up).normalize();
  left.crossVectors(up, forward).normalize();

  const meshBox = new THREE.Box3().setFromObject(root);
  let height = !meshBox.isEmpty() ? meshBox.max.y - meshBox.min.y : 0;
  if (height < 0.05) {
    const boneBox = new THREE.Box3();
    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        obj.getWorldPosition(p1);
        boneBox.expandByPoint(p1);
      }
    });
    height = !boneBox.isEmpty() ? (boneBox.max.y - boneBox.min.y) * 1.08 : 1.78;
  }
  return { left, up, forward, height: Math.max(0.05, height) };
}

interface TargetRetargetSnapshot {
  bones: RetargetBoneMap;
  basis: { left: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3; height: number };
  restLocalQuat: Map<THREE.Object3D, THREE.Quaternion>;
  restLocalPos: Map<THREE.Object3D, THREE.Vector3>;
  restWorldQuat: Map<THREE.Object3D, THREE.Quaternion>;
  rootRestWorldQuat: THREE.Quaternion;
  hipsParentWorldScaleY: number;
  hipsParentUpLocal: THREE.Vector3;
}

/**
 * Retargets any external FBX/GLB AnimationClip (Mixamo, UE4, Unity, Blender)
 * onto a target humanoid character hierarchy with automatic rest-pose T/A-pose
 * arm compensation and in-place root-motion stabilization.
 */
function retargetClipToCharacterHierarchy(
  targetRoot: THREE.Object3D,
  tgtSnap: TargetRetargetSnapshot,
  sourceScene: THREE.Group,
  sourceClip: THREE.AnimationClip
): THREE.AnimationClip {
  const srcRoot = cloneSkinnedObject(sourceScene);
  const srcBones = detectRetargetBones(srcRoot);
  const srcBasis = measureCharacterBasis(srcRoot, srcBones);

  const srcRestWorldQuat = new Map<RetargetBoneRole, THREE.Quaternion>();
  const srcHipsRestWorldPos = new THREE.Vector3();
  const qTmp = new THREE.Quaternion();
  (Object.keys(srcBones) as RetargetBoneRole[]).forEach((role) => {
    const sb = srcBones[role];
    if (!sb) return;
    sb.getWorldQuaternion(qTmp);
    srcRestWorldQuat.set(role, qTmp.clone());
  });
  if (srcBones.hips) {
    srcBones.hips.getWorldPosition(srcHipsRestWorldPos);
  }

  // Canonical character-space alignment: rotates source vectors/rotations into target character space
  const mSrc = new THREE.Matrix4().makeBasis(srcBasis.left, srcBasis.up, srcBasis.forward);
  const mTgt = new THREE.Matrix4().makeBasis(tgtSnap.basis.left, tgtSnap.basis.up, tgtSnap.basis.forward);
  const qSrcBasis = new THREE.Quaternion().setFromRotationMatrix(mSrc);
  const qTgtBasis = new THREE.Quaternion().setFromRotationMatrix(mTgt);
  const qAlign = qTgtBasis.clone().multiply(qSrcBasis.clone().invert());
  const qAlignInv = qAlign.clone().invert();

  // Compute rest-pose limb orientation offset (handles Mixamo T-pose <-> UE4 A-pose cleanly)
  const limbChildPairs: Array<[RetargetBoneRole, RetargetBoneRole]> = [
    ['leftArm', 'leftForearm'],
    ['leftForearm', 'leftHand'],
    ['leftHand', 'leftMiddle'],
    ['rightArm', 'rightForearm'],
    ['rightForearm', 'rightHand'],
    ['rightHand', 'rightMiddle'],
    ['leftLeg', 'leftShin'],
    ['leftShin', 'leftFoot'],
    ['rightLeg', 'rightShin'],
    ['rightShin', 'rightFoot'],
  ];
  const restOffsets = new Map<RetargetBoneRole, THREE.Quaternion>();
  const vSrcA = new THREE.Vector3();
  const vSrcB = new THREE.Vector3();
  const vTgtA = new THREE.Vector3();
  const vTgtB = new THREE.Vector3();

  // Temporarily derive target bone rest world positions via snapshot local transforms? No—compute from limb vectors at rig creation or directly from tgtSnap?
  // Note: Target bone world positions only depend on rest pose if we walk rest hierarchy, or measure unit directions from targetRoot's rest pose!
  // Let's reconstruct exact target bone rest world positions once cleanly from tgtSnap.restLocalPos & restWorldQuat!
  const tgtRestWorldPos = new Map<THREE.Object3D, THREE.Vector3>();
  const calcRestWorldPositions = (node: THREE.Object3D, parentPos: THREE.Vector3, parentWorldQuat: THREE.Quaternion) => {
    const lPos = tgtSnap.restLocalPos.get(node) ?? node.position;
    const wPos = lPos.clone().applyQuaternion(parentWorldQuat).add(parentPos);
    tgtRestWorldPos.set(node, wPos);
    const wQuat = tgtSnap.restWorldQuat.get(node) ?? parentWorldQuat;
    for (const ch of node.children) {
      calcRestWorldPositions(ch, wPos, wQuat);
    }
  };
  calcRestWorldPositions(targetRoot, new THREE.Vector3(), tgtSnap.rootRestWorldQuat);

  for (const [parentRole, childRole] of limbChildPairs) {
    const sP = srcBones[parentRole];
    const sC = srcBones[childRole];
    const tP = tgtSnap.bones[parentRole];
    const tC = tgtSnap.bones[childRole];
    if (!sP || !sC || !tP || !tC) continue;
    sP.getWorldPosition(vSrcA);
    sC.getWorldPosition(vSrcB);
    const srcDir = vSrcB.sub(vSrcA);
    const tPosA = tgtRestWorldPos.get(tP);
    const tPosB = tgtRestWorldPos.get(tC);
    if (!tPosA || !tPosB) continue;
    const tgtDir = vTgtB.copy(tPosB).sub(tPosA);
    if (srcDir.lengthSq() < 1e-6 || tgtDir.lengthSq() < 1e-6) continue;
    srcDir.normalize().applyQuaternion(qAlign);
    tgtDir.normalize();
    const qOff = new THREE.Quaternion().setFromUnitVectors(tgtDir, srcDir);
    const angle = 2 * Math.acos(THREE.MathUtils.clamp(qOff.w, -1, 1));
    if (angle <= 1.25) {
      restOffsets.set(parentRole, qOff);
    }
  }

  // Build lookup from target Object3D -> RetargetBoneRole for top-down traversal
  const tgtObjToRole = new Map<THREE.Object3D, RetargetBoneRole>();
  const matchedRoles: RetargetBoneRole[] = [];
  (Object.keys(tgtSnap.bones) as RetargetBoneRole[]).forEach((role) => {
    const tb = tgtSnap.bones[role];
    const sb = srcBones[role];
    if (tb && sb) {
      tgtObjToRole.set(tb, role);
      matchedRoles.push(role);
    }
  });

  // Topological order of targetRoot nodes for single-pass parent->child world quaternion propagation
  const topoNodes: THREE.Object3D[] = [];
  targetRoot.traverse((obj) => topoNodes.push(obj));

  const srcMixer = new THREE.AnimationMixer(srcRoot);
  const srcAction = srcMixer.clipAction(sourceClip);
  srcAction.loop = THREE.LoopOnce;
  srcAction.clampWhenFinished = true;
  srcAction.play();

  const duration = Math.max(0.05, sourceClip.duration || 1);
  const fps = 30;
  const sampleCount = Math.max(2, Math.min(240, Math.ceil(duration * fps) + 1));
  const times = new Float32Array(sampleCount);

  const quatBuffers = new Map<RetargetBoneRole, Float32Array>();
  for (const role of matchedRoles) {
    quatBuffers.set(role, new Float32Array(sampleCount * 4));
  }
  const hasHips = Boolean(tgtSnap.bones.hips && srcBones.hips);
  const hipsPosBuffer = hasHips ? new Float32Array(sampleCount * 3) : null;
  const hipsRestLocalPos = tgtSnap.bones.hips
    ? (tgtSnap.restLocalPos.get(tgtSnap.bones.hips) ?? tgtSnap.bones.hips.position).clone()
    : new THREE.Vector3();

  const animatedWorldQuat = new Map<THREE.Object3D, THREE.Quaternion>();
  const qSrcCurr = new THREE.Quaternion();
  const qDeltaSrc = new THREE.Quaternion();
  const qDeltaTgt = new THREE.Quaternion();
  const qDesiredWorld = new THREE.Quaternion();
  const qLocalOut = new THREE.Quaternion();
  const pSrcCurr = new THREE.Vector3();
  const pDelta = new THREE.Vector3();

  for (let i = 0; i < sampleCount; i++) {
    const t = i === sampleCount - 1 ? duration : (i / (sampleCount - 1)) * duration;
    const sampleTime = i === sampleCount - 1 ? Math.max(0, duration - 1e-4) : t;
    times[i] = t;
    srcMixer.setTime(sampleTime);
    srcRoot.updateMatrixWorld(true);

    animatedWorldQuat.clear();
    animatedWorldQuat.set(targetRoot, tgtSnap.rootRestWorldQuat);

    for (let nIdx = 1; nIdx < topoNodes.length; nIdx++) {
      const node = topoNodes[nIdx];
      const parentWorld = node.parent
        ? animatedWorldQuat.get(node.parent) ?? tgtSnap.rootRestWorldQuat
        : tgtSnap.rootRestWorldQuat;

      const role = tgtObjToRole.get(node);
      if (role) {
        const sb = srcBones[role]!;
        const sbRest = srcRestWorldQuat.get(role)!;
        const tbRest = tgtSnap.restWorldQuat.get(node)!;
        sb.getWorldQuaternion(qSrcCurr);
        // Delta world rotation in source space
        qDeltaSrc.copy(qSrcCurr).multiply(qTmp.copy(sbRest).invert());
        // Change of basis into target character space
        qDeltaTgt.copy(qAlign).multiply(qDeltaSrc).multiply(qAlignInv);
        // Apply rest-pose arm/leg flare compensation if applicable
        const rOff = restOffsets.get(role);
        if (rOff) {
          qDesiredWorld.copy(qDeltaTgt).multiply(rOff).multiply(tbRest);
        } else {
          qDesiredWorld.copy(qDeltaTgt).multiply(tbRest);
        }
        qDesiredWorld.normalize();
        animatedWorldQuat.set(node, qDesiredWorld.clone());

        qLocalOut.copy(parentWorld).invert().multiply(qDesiredWorld).normalize();
        const buf = quatBuffers.get(role)!;
        buf[i * 4 + 0] = qLocalOut.x;
        buf[i * 4 + 1] = qLocalOut.y;
        buf[i * 4 + 2] = qLocalOut.z;
        buf[i * 4 + 3] = qLocalOut.w;
      } else {
        const restLocal = tgtSnap.restLocalQuat.get(node);
        if (restLocal) {
          animatedWorldQuat.set(node, parentWorld.clone().multiply(restLocal));
        } else {
          animatedWorldQuat.set(node, parentWorld.clone());
        }
      }
    }

    if (hasHips && hipsPosBuffer && srcBones.hips) {
      srcBones.hips.getWorldPosition(pSrcCurr);
      const bobMeters =
        ((pSrcCurr.y - srcHipsRestWorldPos.y) / srcBasis.height) *
        (tgtSnap.basis.height / Math.max(0.0001, tgtSnap.hipsParentWorldScaleY));
      pDelta
        .copy(hipsRestLocalPos)
        .addScaledVector(tgtSnap.hipsParentUpLocal, bobMeters);
      hipsPosBuffer[i * 3 + 0] = pDelta.x;
      hipsPosBuffer[i * 3 + 1] = pDelta.y;
      hipsPosBuffer[i * 3 + 2] = pDelta.z;
    }
  }

  srcMixer.stopAllAction();

  const tracks: THREE.KeyframeTrack[] = [];
  for (const role of matchedRoles) {
    const tb = tgtSnap.bones[role];
    const buf = quatBuffers.get(role);
    if (!tb?.name || !buf) continue;
    tracks.push(new THREE.QuaternionKeyframeTrack(`${tb.name}.quaternion`, times, buf));
  }
  if (hasHips && hipsPosBuffer && tgtSnap.bones.hips?.name) {
    tracks.push(
      new THREE.VectorKeyframeTrack(`${tgtSnap.bones.hips.name}.position`, times, hipsPosBuffer)
    );
  }

  return new THREE.AnimationClip(`retarget_${sourceClip.name || 'clip'}`, duration, tracks);
}

function findAutoClip(
  clips: THREE.AnimationClip[],
  role: GlbClipRole
): THREE.AnimationClip | undefined {
  const specs: Record<GlbClipRole, { include: string[]; exclude?: string[] }> = {
    idle: {
      include: ['pack idle', 'rifle idle', 'idle', 'stand', 'breathe', 'rest'],
      exclude: ['aiming', 'crouch'],
    },
    aim: {
      include: ['pack idle aiming', 'idle_aiming', 'idle aiming', 'stationary', 'not moving', 'aim'],
      exclude: ['to down', 'aim_to_down', 'aimtodown', 'crouch'],
    },
    walk: {
      include: ['pack walk forward', 'walk_forward', 'rifle walk', 'walk'],
      exclude: ['to stop', 'walk_to_stop', 'crouch', 'left', 'right', 'back'],
    },
    walk_left: {
      include: ['pack walk left', 'walk_left', 'strafe left'],
      exclude: ['crouch'],
    },
    walk_right: {
      include: ['pack walk right', 'walk_right', 'strafe right'],
      exclude: ['crouch'],
    },
    walk_back: {
      include: ['pack run backward', 'run_backward', 'walk_backward', 'backward'],
      exclude: ['crouch', 'left', 'right'],
    },
    run: {
      include: ['pack sprint forward', 'sprint_forward', 'rifle run', 'run', 'sprint', 'jog'],
      exclude: ['start run', 'start_run', 'left', 'right', 'back'],
    },
    run_left: {
      include: ['pack sprint left', 'sprint_left', 'run_left'],
    },
    run_right: {
      include: ['pack sprint right', 'sprint_right', 'run_right'],
    },
    crouch_idle: {
      include: ['pack crouch idle', 'idle_crouching', 'crouch idle'],
      exclude: ['aim'],
    },
    crouch_aim: {
      include: ['pack crouch aim', 'idle_crouching_aiming', 'crouch aim'],
    },
    crouch_walk: {
      include: ['pack crouch walk', 'walk_crouching_forward', 'crouch walk'],
      exclude: ['left', 'right', 'back'],
    },
    jump: {
      include: ['pack jump loop', 'jump_loop', 'jump'],
    },
    death: {
      include: ['pack death', 'death_from_the_front', 'death'],
      exclude: ['crouching'],
    },
    fire: {
      include: ['firing rifle', 'fire', 'shoot', 'attack'],
      exclude: ['stationary', 'not moving', 'not_moving'],
    },
    start_run: { include: ['start run', 'start_run', 'startrun'] },
    walk_to_stop: { include: ['walk to stop', 'walk_to_stop', 'walktostop'] },
    aim_to_down: { include: ['aim to down', 'aim_to_down', 'aimtodown', 'holster'] },
    talk: { include: ['talk', 'speak', 'wave', 'greet', 'gesture'] },
  };
  const spec = specs[role];
  for (const kw of spec.include) {
    const match = clips.find((c) => {
      const lower = c.name.toLowerCase();
      if (!lower.includes(kw)) return false;
      if (spec.exclude && spec.exclude.some((ex) => lower.includes(ex))) return false;
      return true;
    });
    if (match) return match;
  }
  return undefined;
}

function createBlobShadow(tex: THREE.CanvasTexture, radius = 0.52): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

/**
 * Instantiates a cloned, height-normalized, grounded rigged GLB character
 * with both embedded AnimationMixer crossfading AND procedural bone fallback.
 */
export async function createGlbCharacterRigInstance(
  assetId: string,
  slotCfg: GlbSlotAssignment,
  blobShadowTex: THREE.CanvasTexture,
  targetBaseHeight = 1.78,
  opts?: { slot?: GlbCharacterSlot; forceReload?: boolean }
): Promise<GlbCharacterInstance | null> {
  const gltf = await loadCachedGltf(assetId, opts);
  if (!gltf) return null;

  const group = new THREE.Group();
  const innerRoot = new THREE.Group();
  const cloned = cloneSkinnedObject(gltf.scene);
  normalizeGlbMaterials(cloned);
  innerRoot.add(cloned);
  group.add(innerRoot);

  // Measure unscaled bounds to normalize feet to y = 0 and scale to targetBaseHeight
  cloned.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(cloned);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  let normScale = 1;
  let footShiftY = 0;
  let centerShiftX = 0;
  let centerShiftZ = 0;

  if (!rawBox.isEmpty()) {
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);
    if (rawSize.y > 0.05) {
      normScale = targetBaseHeight / rawSize.y;
    }
    footShiftY = -rawBox.min.y * normScale;
    centerShiftX = -rawCenter.x * normScale;
    centerShiftZ = -rawCenter.z * normScale;
  }

  const blobShadow = createBlobShadow(blobShadowTex, 0.52);
  group.add(blobShadow);

  const defaultMuzzlePoint = new THREE.Object3D();
  defaultMuzzlePoint.position.set(0.28, targetBaseHeight * 0.72, 0.55);
  group.add(defaultMuzzlePoint);
  let activeMuzzlePoint: THREE.Object3D = defaultMuzzlePoint;

  // Hand socket container attached to rightHand bone when present
  let handSocket: THREE.Group | null = null;
  let attachedWeapon: GlbBlasterInstance | null = null;

  const bones = autoDetectHumanoidBones(cloned);
  const restRotations = new Map<THREE.Object3D, THREE.Euler>();

  // Build exporter-agnostic anatomical bone frames (supports UE4, Mixamo, Unity, Blender & Sketchfab rigs)
  interface BoneFrame {
    bone: THREE.Object3D;
    restQuat: THREE.Quaternion;
    restPos: THREE.Vector3;
    localLeft: THREE.Vector3;
    localUp: THREE.Vector3;
    localForward: THREE.Vector3;
  }

  cloned.updateMatrixWorld(true);
  const tmpP1 = new THREE.Vector3();
  const tmpP2 = new THREE.Vector3();
  const charUp = new THREE.Vector3(0, 1, 0);
  const charLeft = new THREE.Vector3(1, 0, 0);

  if (bones.leftLeg && bones.rightLeg) {
    bones.leftLeg.getWorldPosition(tmpP1);
    bones.rightLeg.getWorldPosition(tmpP2);
    tmpP1.sub(tmpP2);
    tmpP1.y = 0;
    if (tmpP1.lengthSq() > 1e-4) charLeft.copy(tmpP1).normalize();
  } else if (bones.leftArm && bones.rightArm) {
    bones.leftArm.getWorldPosition(tmpP1);
    bones.rightArm.getWorldPosition(tmpP2);
    tmpP1.sub(tmpP2);
    tmpP1.y = 0;
    if (tmpP1.lengthSq() > 1e-4) charLeft.copy(tmpP1).normalize();
  }
  const charForward = new THREE.Vector3().crossVectors(charLeft, charUp).normalize();
  charLeft.crossVectors(charUp, charForward).normalize();

  const boneFrames = new Map<THREE.Object3D, BoneFrame>();
  const qWorldRest = new THREE.Quaternion();
  const qWorldInv = new THREE.Quaternion();
  (Object.values(bones) as Array<THREE.Object3D | undefined>).forEach((b) => {
    if (!b || boneFrames.has(b)) return;
    restRotations.set(b, b.rotation.clone());
    b.getWorldQuaternion(qWorldRest);
    qWorldInv.copy(qWorldRest).invert();
    boneFrames.set(b, {
      bone: b,
      restQuat: b.quaternion.clone(),
      restPos: b.position.clone(),
      localLeft: charLeft.clone().applyQuaternion(qWorldInv).normalize(),
      localUp: charUp.clone().applyQuaternion(qWorldInv).normalize(),
      localForward: charForward.clone().applyQuaternion(qWorldInv).normalize(),
    });
  });

  // Compute hips vertical-bob vector in hips' parent local space (scaled by unscaled height)
  const hipsParentUpLocal = new THREE.Vector3(0, 1, 0);
  let rawModelHeight = rawBox.isEmpty() ? 1.78 : Math.max(0.1, rawSize.y);
  if (bones.hips && bones.hips.parent) {
    bones.hips.parent.getWorldQuaternion(qWorldRest);
    qWorldInv.copy(qWorldRest).invert();
    hipsParentUpLocal.copy(charUp).applyQuaternion(qWorldInv).normalize();
  }
  const hipsBobScale = rawModelHeight * 0.024;

  // Measure arm outward flare from vertical so T-pose/A-pose rigs relax cleanly without thigh clipping
  const measureArmRelax = (upper?: THREE.Object3D, lower?: THREE.Object3D): number => {
    if (!upper || !lower) return 0;
    upper.getWorldPosition(tmpP1);
    lower.getWorldPosition(tmpP2);
    tmpP2.sub(tmpP1);
    if (tmpP2.lengthSq() < 1e-4) return 0;
    const out = Math.abs(tmpP2.dot(charLeft));
    const down = Math.max(0.01, -tmpP2.dot(charUp));
    const flare = Math.atan2(out, down);
    return flare > 0.28 ? Math.min(flare - 0.26, 0.85) : 0;
  };
  const leftArmRelax = measureArmRelax(bones.leftArm, bones.leftForearm);
  const rightArmRelax = measureArmRelax(bones.rightArm, bones.rightForearm);

  // Measure any rest-pose elbow forward pre-bend (common on UE4 Mannequin rigs) so we don't over-bend
  const detectElbowPreBend = (forearm?: THREE.Object3D): boolean => {
    if (!forearm || forearm.children.length === 0) return false;
    const hand = forearm.children.find((c) => /hand|wrist/i.test(c.name)) || forearm.children[0];
    forearm.getWorldPosition(tmpP1);
    hand.getWorldPosition(tmpP2);
    tmpP2.sub(tmpP1);
    if (tmpP2.lengthSq() < 1e-4) return false;
    tmpP2.normalize();
    return tmpP2.dot(charForward) > 0.25;
  };
  const leftHasPreBend = detectElbowPreBend(bones.leftForearm);
  const rightHasPreBend = detectElbowPreBend(bones.rightForearm);

  // Capture immutable rest-pose skeleton snapshot (at scale=1, pos=0) for cross-rig FBX retargeting
  const retargetBones = detectRetargetBones(cloned);
  const retargetBasis = measureCharacterBasis(cloned, retargetBones);
  // Ensure spine1 / spine2 also have boneFrames for smooth aim twist blending on Rifle Idle
  ([retargetBones.spine, retargetBones.spine1, retargetBones.spine2] as Array<THREE.Object3D | undefined>).forEach((b) => {
    if (!b || boneFrames.has(b)) return;
    b.getWorldQuaternion(qWorldRest);
    qWorldInv.copy(qWorldRest).invert();
    boneFrames.set(b, {
      bone: b,
      restQuat: b.quaternion.clone(),
      restPos: b.position.clone(),
      localLeft: charLeft.clone().applyQuaternion(qWorldInv).normalize(),
      localUp: charUp.clone().applyQuaternion(qWorldInv).normalize(),
      localForward: charForward.clone().applyQuaternion(qWorldInv).normalize(),
    });
  });

  const restLocalQuat = new Map<THREE.Object3D, THREE.Quaternion>();
  const restLocalPos = new Map<THREE.Object3D, THREE.Vector3>();
  const restWorldQuat = new Map<THREE.Object3D, THREE.Quaternion>();
  const rootRestWorldQuat = new THREE.Quaternion();
  cloned.getWorldQuaternion(rootRestWorldQuat);
  cloned.traverse((obj) => {
    restLocalQuat.set(obj, obj.quaternion.clone());
    restLocalPos.set(obj, obj.position.clone());
    const wq = new THREE.Quaternion();
    obj.getWorldQuaternion(wq);
    restWorldQuat.set(obj, wq);
  });
  const hipsParentWorldScaleVec = new THREE.Vector3(1, 1, 1);
  if (retargetBones.hips?.parent) {
    retargetBones.hips.parent.getWorldScale(hipsParentWorldScaleVec);
  }
  const retargetSnapshot: TargetRetargetSnapshot = {
    bones: retargetBones,
    basis: retargetBasis,
    restLocalQuat,
    restLocalPos,
    restWorldQuat,
    rootRestWorldQuat,
    hipsParentWorldScaleY: Math.max(0.0001, hipsParentWorldScaleVec.y),
    hipsParentUpLocal: hipsParentUpLocal.clone(),
  };

  // Scratch objects reused every frame to avoid GC allocations
  const _qPitch = new THREE.Quaternion();
  const _qYaw = new THREE.Quaternion();
  const _qRoll = new THREE.Quaternion();
  const _qTargetPose = new THREE.Quaternion();

  const clips = (gltf.animations ?? []).filter((c) => c.duration > 0.01 && c.tracks.length > 0);
  let mixer: THREE.AnimationMixer | null = clips.length > 0 ? new THREE.AnimationMixer(cloned) : null;
  let actions: Partial<Record<GlbClipRole, THREE.AnimationAction>> = {};
  let activeRole: GlbClipRole | null = null;
  let oneShotRole: GlbClipRole | null = null;
  let clipMapReqSeq = 0;
  let stridePhase = 0;
  let moveBlend = 0;
  let sprintBlend = 0;
  let aimBlend = 0;
  let talkBlend = 0;

  function applySlotTransform(cfg: GlbSlotAssignment) {
    const s = normScale * Math.max(0.1, cfg.scale || 1);
    cloned.scale.setScalar(s);
    cloned.position.set(
      centerShiftX * (cfg.scale || 1),
      footShiftY * (cfg.scale || 1) + (cfg.yOffset || 0),
      centerShiftZ * (cfg.scale || 1)
    );
    innerRoot.rotation.y = THREE.MathUtils.degToRad(cfg.yawOffsetDeg || 0);
    blobShadow.scale.setScalar(Math.max(0.5, cfg.scale || 1));
    defaultMuzzlePoint.position.set(
      0.26 * (cfg.scale || 1),
      targetBaseHeight * 0.72 * (cfg.scale || 1) + (cfg.yOffset || 0),
      0.56 * (cfg.scale || 1)
    );
  }

  function attachWeaponToHand(weapon: GlbBlasterInstance | null): boolean {
    if (handSocket && attachedWeapon) {
      handSocket.remove(attachedWeapon.group);
    }
    attachedWeapon = weapon;
    if (!weapon) {
      activeMuzzlePoint = defaultMuzzlePoint;
      return false;
    }
    if (bones.rightHand) {
      if (!handSocket) {
        handSocket = new THREE.Group();
        handSocket.name = 'glb_right_hand_weapon_socket';

        const rHand = bones.rightHand;
        const findChildBone = (rx: RegExp): THREE.Object3D | undefined => {
          let hit: THREE.Object3D | undefined;
          rHand.traverse((c) => {
            if (!hit && c !== rHand && rx.test(cleanBoneName(c.name))) hit = c;
          });
          return hit;
        };
        const idxBone = findChildBone(/index0?1|index1|index/);
        const midBone = retargetBones.rightMiddle ?? findChildBone(/middle0?1|middle1|middle/);
        const pnkBone = findChildBone(/pinky0?1|pinky1|pinky|little/);

        // Reconstruct rest-pose world positions cleanly (independent of live animation state)
        const getRestWorldPos = (obj: THREE.Object3D): THREE.Vector3 => {
          const chain: THREE.Object3D[] = [];
          let cur: THREE.Object3D | null = obj;
          while (cur && cur !== cloned) {
            chain.unshift(cur);
            cur = cur.parent;
          }
          const pos = new THREE.Vector3();
          let wQuat = rootRestWorldQuat.clone();
          for (const node of chain) {
            const lp = restLocalPos.get(node) ?? node.position;
            pos.add(lp.clone().applyQuaternion(wQuat));
            wQuat = restWorldQuat.get(node) ?? wQuat;
          }
          return pos;
        };

        const qHandRestWorld = restWorldQuat.get(rHand) ?? new THREE.Quaternion();
        if (idxBone && midBone && pnkBone) {
          // Anatomical palm-grip basis: scope +Y points pinky->index, barrel +Z aims across palm toward supporting left hand
          const pH = getRestWorldPos(rHand);
          const pMid = getRestWorldPos(midBone);
          const pIdx = getRestWorldPos(idxBone);
          const pPnk = getRestWorldPos(pnkBone);
          const reach = pMid.clone().sub(pH).normalize();
          const upGrip = pIdx.clone().sub(pPnk).normalize();
          const side = new THREE.Vector3().crossVectors(upGrip, reach).normalize();
          const fwd = reach.clone().addScaledVector(upGrip, -0.26).addScaledVector(side, -0.04).normalize();
          const right = new THREE.Vector3().crossVectors(upGrip, fwd).normalize();
          const upOrtho = new THREE.Vector3().crossVectors(fwd, right).normalize();
          const mSock = new THREE.Matrix4().makeBasis(right, upOrtho, fwd);
          const qSockWorld = new THREE.Quaternion().setFromRotationMatrix(mSock);
          handSocket.quaternion.copy(qHandRestWorld).invert().multiply(qSockWorld);
          const midLocal = restLocalPos.get(midBone) ?? midBone.position;
          handSocket.position.copy(midLocal).multiplyScalar(0.48).add(new THREE.Vector3(0.004, -0.015, 0.005));
        } else {
          // Fallback orientation for hand rigs without finger knuckles
          const mChar = new THREE.Matrix4().makeBasis(charLeft, charUp, charForward);
          const qChar = new THREE.Quaternion().setFromRotationMatrix(mChar);
          const qAimPreTilt = new THREE.Quaternion().setFromAxisAngle(charLeft, 1.36);
          const qTargetWorld = qAimPreTilt.multiply(qChar);
          handSocket.quaternion.copy(qHandRestWorld).invert().multiply(qTargetWorld);
        }

        // Compensate for character normalization scale so the blaster keeps real-world ~0.48m carbine scale
        const invScale = 1 / Math.max(0.001, normScale);
        handSocket.scale.setScalar(invScale);
        rHand.add(handSocket);
      }
      handSocket.add(weapon.group);
      weapon.group.position.set(0, 0, 0);
      weapon.group.rotation.set(0, 0, 0);
      activeMuzzlePoint = weapon.muzzlePoint;
      return true;
    }
    // Fallback if rig has no rightHand bone: mount near right hip/chest height
    innerRoot.add(weapon.group);
    weapon.group.position.set(-0.28, targetBaseHeight * 0.72, 0.36);
    weapon.group.rotation.set(0, 0, 0);
    activeMuzzlePoint = weapon.muzzlePoint;
    return false;
  }

  const ONE_SHOT_ROLES = new Set<GlbClipRole>(['start_run', 'walk_to_stop', 'aim_to_down', 'death']);

  function applyClipMap(clipMap: Partial<Record<GlbClipRole, string>>) {
    const seq = ++clipMapReqSeq;
    const roles: GlbClipRole[] = [
      'idle',
      'aim',
      'walk',
      'walk_left',
      'walk_right',
      'walk_back',
      'run',
      'run_left',
      'run_right',
      'crouch_idle',
      'crouch_aim',
      'crouch_walk',
      'jump',
      'death',
      'fire',
      'start_run',
      'walk_to_stop',
      'aim_to_down',
      'talk',
    ];

    const commitResolvedClips = (resolvedMap: Partial<Record<GlbClipRole, THREE.AnimationClip>>) => {
      if (seq !== clipMapReqSeq) return;
      const roleEntries = Object.entries(resolvedMap) as Array<[GlbClipRole, THREE.AnimationClip]>;
      if (roleEntries.length === 0) {
        if (activeRole && actions[activeRole]) {
          actions[activeRole]?.stop();
        }
        actions = {};
        activeRole = null;
        oneShotRole = null;
        return;
      }
      if (!mixer) {
        mixer = new THREE.AnimationMixer(cloned);
      }
      const nextActions: Partial<Record<GlbClipRole, THREE.AnimationAction>> = {};
      for (const [role, clip] of roleEntries) {
        const act = mixer.clipAction(clip);
        act.enabled = true;
        if (ONE_SHOT_ROLES.has(role)) {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        } else {
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.clampWhenFinished = false;
        }
        nextActions[role] = act;
      }
      if (activeRole && actions[activeRole] && actions[activeRole] !== nextActions[activeRole]) {
        actions[activeRole]?.stop();
      }
      actions = nextActions;
      activeRole = null;
      oneShotRole = null;
    };

    const syncResolved: Partial<Record<GlbClipRole, THREE.AnimationClip>> = {};
    const pendingExt: Array<{ role: GlbClipRole; extAssetId: string; extClipName?: string }> = [];

    for (const role of roles) {
      const explicitName = clipMap?.[role];
      const extRef = parseExternalClipRef(explicitName);
      if (extRef) {
        pendingExt.push({ role, extAssetId: extRef.assetId, extClipName: extRef.clipName });
        continue;
      }
      let clip = explicitName ? clips.find((c) => c.name === explicitName) : undefined;
      if (clip && (clip.duration <= 0.01 || clip.tracks.length === 0)) clip = undefined;
      if (!clip) {
        clip = findAutoClip(clips, role);
      }
      if (!clip && role === 'idle' && clips.length > 0) {
        clip = clips[0];
      }
      if (clip) {
        syncResolved[role] = clip;
      }
    }

    commitResolvedClips(syncResolved);

    if (pendingExt.length > 0) {
      void (async () => {
        const combined: Partial<Record<GlbClipRole, THREE.AnimationClip>> = { ...syncResolved };
        await Promise.all(
          pendingExt.map(async ({ role, extAssetId, extClipName }) => {
            const extBundle = await loadCachedGltf(extAssetId);
            if (!extBundle || extBundle.animations.length === 0) return;
            const validClips = extBundle.animations.filter(
              (c) => c.duration > 0.01 && c.tracks.length > 0
            );
            if (validClips.length === 0) return;
            const srcClip =
              (extClipName
                ? validClips.find((c) => c.name === extClipName)
                : undefined) ?? validClips[0];
            if (!srcClip) return;
            const cacheKey = `${assetId}::${extAssetId}::${srcClip.name || 'clip0'}`;
            let retargeted = retargetedClipCache.get(cacheKey);
            if (!retargeted) {
              retargeted = retargetClipToCharacterHierarchy(
                cloned,
                retargetSnapshot,
                extBundle.scene,
                srcClip
              );
              retargetedClipCache.set(cacheKey, retargeted);
            }
            combined[role] = retargeted;
          })
        );
        commitResolvedClips(combined);
      })();
    }
  }

  applySlotTransform(slotCfg);
  applyClipMap(slotCfg.clipMap || {});

  function updateAnimation(
    dt: number,
    elapsed: number,
    speed: number,
    sprinting: boolean,
    aiming: boolean,
    talking: boolean,
    firing = false,
    opts?: {
      crouching?: boolean;
      downed?: boolean;
      airborne?: boolean;
      moveLocalX?: number;
      moveLocalZ?: number;
    }
  ) {
    const crouching = Boolean(opts?.crouching);
    const downed = Boolean(opts?.downed);
    const airborne = Boolean(opts?.airborne);
    const localX = opts?.moveLocalX ?? 0;
    const localZ = opts?.moveLocalZ ?? 0;

    const isMoving = !downed && speed > 0.12;
    moveBlend = THREE.MathUtils.damp(moveBlend, isMoving ? 1 : 0, 9.5, dt);
    sprintBlend = THREE.MathUtils.damp(sprintBlend, isMoving && sprinting && !crouching ? 1 : 0, 8.5, dt);
    aimBlend = THREE.MathUtils.damp(aimBlend, !downed && (aiming || firing) ? 1 : 0, 11, dt);
    talkBlend = THREE.MathUtils.damp(talkBlend, !downed && talking ? 1 : 0, 7, dt);

    if (moveBlend > 0.01) {
      const rate = THREE.MathUtils.lerp(6.8, 10.2, sprintBlend);
      stridePhase += dt * rate;
    }

    const legAmp = THREE.MathUtils.lerp(0.42, 0.66, sprintBlend) * moveBlend;
    const kneeAmp = THREE.MathUtils.lerp(0.62, 0.98, sprintBlend) * moveBlend;
    const armAmp = THREE.MathUtils.lerp(0.32, 0.56, sprintBlend) * moveBlend;
    const sw = Math.sin(stridePhase);
    const cPh = Math.cos(stridePhase);
    const legL = sw * legAmp;
    const legR = -sw * legAmp;
    const kneeL = 0.04 + Math.max(0, -cPh + 0.12) * kneeAmp;
    const kneeR = 0.04 + Math.max(0, cPh + 0.12) * kneeAmp;
    const bob = Math.abs(sw) * THREE.MathUtils.lerp(0.5, 0.95, sprintBlend) * moveBlend;

    if (mixer && Object.keys(actions).length > 0) {
      const wantsMove = !downed && speed > 0.15;
      const wantsSprint = !downed && !crouching && sprinting && speed > 0.25;

      // Clear active one-shot transition when interrupted by player input or when clip finishes
      if (oneShotRole) {
        const osAct = actions[oneShotRole];
        const osDur = osAct ? osAct.getClip().duration : 0;
        const finished = !osAct || !osAct.isRunning() || osAct.time >= Math.max(0.05, osDur - 0.05);
        if (oneShotRole === 'death') {
          if (!downed) oneShotRole = null;
        } else if (oneShotRole === 'start_run') {
          if (downed || crouching || airborne || !wantsSprint || !wantsMove || firing || finished) {
            oneShotRole = null;
          }
        } else if (oneShotRole === 'walk_to_stop' || oneShotRole === 'aim_to_down') {
          if (downed || crouching || airborne || wantsMove || aiming || firing || talking || finished) {
            oneShotRole = null;
          }
        } else {
          oneShotRole = null;
        }
      }

      const pickMoveRole = (sprint: boolean): GlbClipRole => {
        const absX = Math.abs(localX);
        const absZ = Math.abs(localZ);
        if (absX > absZ * 1.15 && absX > 0.2) {
          if (sprint) {
            if (localX < 0 && actions.run_left) return 'run_left';
            if (localX > 0 && actions.run_right) return 'run_right';
          } else {
            if (localX < 0 && actions.walk_left) return 'walk_left';
            if (localX > 0 && actions.walk_right) return 'walk_right';
          }
        } else if (localZ < -0.25 && absZ >= absX * 0.75 && actions.walk_back) {
          return 'walk_back';
        }
        return sprint && actions.run ? 'run' : actions.walk ? 'walk' : actions.run ? 'run' : 'idle';
      };

      let desired: GlbClipRole = 'idle';
      if (downed && actions.death) {
        oneShotRole = 'death';
        desired = 'death';
      } else if (airborne && actions.jump) {
        desired = 'jump';
      } else if (crouching) {
        if (wantsMove && actions.crouch_walk) desired = 'crouch_walk';
        else if (firing && actions.fire) desired = 'fire';
        else if ((aiming || firing) && actions.crouch_aim) desired = 'crouch_aim';
        else if (actions.crouch_idle) desired = 'crouch_idle';
        else desired = wantsMove ? pickMoveRole(false) : 'idle';
      } else if (oneShotRole && actions[oneShotRole]) {
        desired = oneShotRole;
      } else if (wantsSprint && actions.run) {
        desired = pickMoveRole(true);
      } else if (wantsMove) {
        desired = pickMoveRole(false);
      } else if (firing && (actions.fire || actions.aim)) {
        desired = actions.fire ? 'fire' : 'aim';
      } else if (aiming && (actions.aim || actions.fire)) {
        desired = actions.aim ? 'aim' : 'fire';
      } else if (talking && actions.talk) {
        desired = 'talk';
      } else {
        if ((activeRole === 'aim' || activeRole === 'fire') && actions.aim_to_down) {
          oneShotRole = 'aim_to_down';
          desired = 'aim_to_down';
        } else if (
          (activeRole === 'walk' || activeRole === 'walk_left' || activeRole === 'walk_right' || activeRole === 'run') &&
          actions.walk_to_stop
        ) {
          oneShotRole = 'walk_to_stop';
          desired = 'walk_to_stop';
        } else {
          desired = 'idle';
        }
      }

      if (!actions[desired] && desired !== 'idle' && actions.idle) {
        desired = 'idle';
      }

      const targetAct = actions[desired];
      if (targetAct) {
        if (desired !== activeRole) {
          const prevAct = activeRole ? actions[activeRole] : undefined;
          const fadeDur =
            desired === 'fire' || desired === 'death' || desired === 'aim' || desired === 'jump'
              ? 0.10
              : 0.15;
          targetAct.reset().setEffectiveWeight(1).fadeIn(fadeDur).play();
          if (prevAct && prevAct !== targetAct) {
            prevAct.fadeOut(fadeDur);
          }
          activeRole = desired;
        }
        const speedScale =
          desired === 'walk' || desired === 'walk_left' || desired === 'walk_right'
            ? THREE.MathUtils.clamp(speed / 2.2, 0.75, 1.55)
            : desired === 'walk_back'
            ? THREE.MathUtils.clamp(speed / 2.8, 0.75, 1.45)
            : desired === 'run' || desired === 'run_left' || desired === 'run_right'
            ? THREE.MathUtils.clamp(speed / 4.2, 0.8, 1.5)
            : desired === 'crouch_walk'
            ? THREE.MathUtils.clamp(speed / 1.8, 0.7, 1.4)
            : desired === 'start_run'
            ? 1.28
            : desired === 'walk_to_stop'
            ? 1.25
            : desired === 'aim_to_down'
            ? 1.2
            : desired === 'fire'
            ? 1.35
            : 1.0;
        targetAct.setEffectiveTimeScale(speedScale);
        mixer.update(dt);

        // When holding Idle without a dedicated Walk/Run clip, blend procedural leg stride underneath
        if (desired === 'idle' && moveBlend > 0.01) {
          const blendLeg = (bone: THREE.Object3D | undefined, pitch: number) => {
            if (!bone) return;
            const frame = boneFrames.get(bone);
            if (!frame) return;
            _qPitch.setFromAxisAngle(frame.localLeft, pitch);
            _qTargetPose.copy(frame.restQuat).multiply(_qPitch);
            bone.quaternion.slerp(_qTargetPose, moveBlend);
          };
          blendLeg(bones.leftLeg, -legL);
          blendLeg(bones.rightLeg, -legR);
          blendLeg(bones.leftShin, kneeL);
          blendLeg(bones.rightShin, kneeR);
          if (bones.hips) {
            const hipFrame = boneFrames.get(bones.hips);
            if (hipFrame) {
              bones.hips.position.addScaledVector(hipsParentUpLocal, (bob - 0.35 * moveBlend) * hipsBobScale);
            }
          }
        }

        // Subtle torso recoil when firing while walking, sprinting, or crouching
        if (
          firing &&
          (desired === 'walk' ||
            desired === 'walk_left' ||
            desired === 'walk_right' ||
            desired === 'walk_back' ||
            desired === 'run' ||
            desired === 'run_left' ||
            desired === 'run_right' ||
            desired === 'crouch_walk' ||
            desired === 'crouch_aim')
        ) {
          const s2 = retargetBones.spine2 ?? bones.spine;
          if (s2) {
            const frame = boneFrames.get(s2);
            if (frame) {
              _qPitch.setFromAxisAngle(frame.localLeft, -0.07 * Math.abs(Math.sin(elapsed * 26)));
              s2.quaternion.multiply(_qPitch);
            }
          }
        }

        return;
      }
      if (activeRole && actions[activeRole]) {
        actions[activeRole]?.stop();
        activeRole = null;
        oneShotRole = null;
      }
    }

    // Smoothly damped procedural anatomical animation fallback for rigged characters without embedded clips

    // Anatomical convention (right-hand rule around charLeft / charUp / charForward):
    //   pitch (- swings limb forward toward chest, + bends knee backward / leans torso forward)
    //   yaw   (+ turns left around charUp)
    //   roll  (- lowers left arm toward side, + lowers right arm toward side)
    const setAnatomical = (
      bone: THREE.Object3D | undefined,
      pitch: number,
      yaw = 0,
      roll = 0
    ) => {
      if (!bone) return;
      const frame = boneFrames.get(bone);
      if (!frame) return;
      bone.quaternion.copy(frame.restQuat);
      if (pitch !== 0) {
        _qPitch.setFromAxisAngle(frame.localLeft, pitch);
        bone.quaternion.multiply(_qPitch);
      }
      if (yaw !== 0) {
        _qYaw.setFromAxisAngle(frame.localUp, yaw);
        bone.quaternion.multiply(_qYaw);
      }
      if (roll !== 0) {
        _qRoll.setFromAxisAngle(frame.localForward, roll);
        bone.quaternion.multiply(_qRoll);
      }
    };

    const breathe = Math.sin(elapsed * 2.1);
    const breathPitch = breathe * 0.018;
    const breathSway = breathe * 0.012;

    if (bones.hips) {
      const hipFrame = boneFrames.get(bones.hips);
      if (hipFrame) {
        const drop = -0.65 * moveBlend;
        bones.hips.position
          .copy(hipFrame.restPos)
          .addScaledVector(hipsParentUpLocal, (bob + drop) * hipsBobScale);
      }
      setAnatomical(bones.hips, 0, -sw * THREE.MathUtils.lerp(0.05, 0.09, sprintBlend) * moveBlend, 0);
    }

    setAnatomical(
      bones.spine,
      THREE.MathUtils.lerp(0.06, 0.16, sprintBlend) * moveBlend + breathPitch,
      sw * THREE.MathUtils.lerp(0.07, 0.13, sprintBlend) * moveBlend +
        Math.sin(elapsed * 3.1) * 0.06 * talkBlend * (1 - moveBlend),
      0
    );
    setAnatomical(
      bones.head,
      Math.sin(elapsed * 4.2) * 0.05 * talkBlend -
        THREE.MathUtils.lerp(0.03, 0.09, sprintBlend) * moveBlend +
        breathPitch * 0.4 * (1 - moveBlend),
      Math.sin(elapsed * 2.3) * 0.12 * talkBlend +
        -sw * 0.05 * moveBlend +
        Math.sin(elapsed * 0.7) * 0.06 * (1 - moveBlend),
      0
    );

    // Legs & knees
    setAnatomical(bones.leftLeg, -legL, 0, 0);
    setAnatomical(bones.rightLeg, -legR, 0, 0);
    setAnatomical(bones.leftShin, kneeL, 0, 0);
    setAnatomical(bones.rightShin, kneeR, 0, 0);

    // Arms & elbows (with pre-bend compensation so UE4 forearms don't over-bend)
    const armSwingL = sw * armAmp;
    const armSwingR = -sw * armAmp;
    const lElbowBase = leftHasPreBend ? -0.02 : -0.14;
    const rElbowBase = rightHasPreBend ? -0.02 : -0.14;
    const lElbowMove = leftHasPreBend
      ? -THREE.MathUtils.lerp(0.08, 0.34, sprintBlend) * moveBlend
      : -THREE.MathUtils.lerp(0.28, 0.68, sprintBlend) * moveBlend;
    const rElbowMove = rightHasPreBend
      ? -THREE.MathUtils.lerp(0.08, 0.34, sprintBlend) * moveBlend
      : -THREE.MathUtils.lerp(0.28, 0.68, sprintBlend) * moveBlend;

    setAnatomical(
      bones.leftArm,
      THREE.MathUtils.lerp(armSwingL, -0.52, aimBlend),
      0,
      -leftArmRelax - THREE.MathUtils.lerp(breathSway, 0.02, moveBlend)
    );
    setAnatomical(
      bones.leftForearm,
      THREE.MathUtils.lerp(lElbowBase + lElbowMove, leftHasPreBend ? -0.36 : -0.72, aimBlend),
      0,
      0
    );

    setAnatomical(
      bones.rightArm,
      THREE.MathUtils.lerp(armSwingR, -1.36, aimBlend),
      0.05 * aimBlend,
      rightArmRelax * THREE.MathUtils.lerp(1, 0.35, aimBlend) + THREE.MathUtils.lerp(breathSway, 0.02, moveBlend)
    );
    setAnatomical(
      bones.rightForearm,
      THREE.MathUtils.lerp(rElbowBase + rElbowMove, -0.12, aimBlend),
      0,
      0
    );
  }

  function dispose() {
    mixer?.stopAllAction();
    blobShadow.geometry.dispose();
    (blobShadow.material as THREE.Material).dispose();
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose?.());
      }
    });
  }

  return {
    group,
    innerRoot,
    get muzzlePoint() {
      return activeMuzzlePoint;
    },
    blobShadow,
    get mixer() {
      return mixer;
    },
    get actions() {
      return actions;
    },
    get activeRole() {
      return activeRole;
    },
    bones,
    restRotations,
    hasEmbeddedAnimations: clips.length > 0,
    loadedFromIndexedDb: Boolean(gltf.loadedFromIndexedDb),
    attachWeaponToHand,
    updateAnimation,
    applySlotTransform,
    applyClipMap,
    dispose,
  };
}

let blasterGltfPromise: Promise<ParsedModelBundle | null> | null = null;

export function clearE11BlasterCache(): void {
  blasterGltfPromise = null;
}

function createE11MuzzleFlashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,140,120,0.92)');
  grad.addColorStop(0.65, 'rgba(239,68,68,0.45)');
  grad.addColorStop(1, 'rgba(239,68,68,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Loads the permanent Imperial E-11 Blaster GLB once and returns a clone oriented
 * with the pistol grip at (0,0,0), barrel pointing straight along +Z, and scope up (+Y).
 */
export async function loadE11BlasterInstance(
  url = PERMANENT_DEFAULT_BLASTER_URL,
  targetLength = 0.48
): Promise<GlbBlasterInstance | null> {
  if (!blasterGltfPromise) {
    blasterGltfPromise = (async (): Promise<ParsedModelBundle | null> => {
      await MeshoptDecoder.ready;
      const candidates = Array.from(
        new Set([url, ...PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS].filter(Boolean))
      );
      let lastErr: unknown = null;
      for (const candidate of candidates) {
        try {
          const bundle = await tryLoadModelUrl(candidate);
          console.info('[E11BlasterGLB] Loaded from', resolveModelUrl(candidate));
          return bundle;
        } catch (err) {
          lastErr = err;
          console.warn('[E11BlasterGLB] Candidate failed:', candidate, err);
        }
      }
      console.warn('[E11BlasterGLB] E-11 Blaster GLB not available:', lastErr);
      blasterGltfPromise = null;
      return null;
    })();
  }
  const gltf = await blasterGltfPromise;
  if (!gltf) return null;

  const group = new THREE.Group();
  group.name = 'glb_e11_blaster';

  const model = gltf.scene.clone(true);
  normalizeGlbMaterials(model);
  // Subtle dark gunmetal polish so the E-11 reads crisply in golden hour light
  model.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      if (std && std.isMeshStandardMaterial) {
        std.metalness = Math.max(std.metalness ?? 0.5, 0.55);
        std.roughness = Math.min(std.roughness ?? 0.5, 0.48);
      }
    });
  });

  // In raw GLB space: barrel length runs along X (-2.332 muzzle -> +2.320 rear), pistol grip centered at (+0.94, -0.56, 0), scope +Y, magazine +Z.
  // Shift pistol grip to local origin and rotate +90° around Y so muzzle points straight along +Z and scope faces +Y.
  const pivot = new THREE.Group();
  const s = targetLength / 4.652;
  model.position.set(-0.94, 0.56, 0);
  pivot.add(model);
  pivot.rotation.y = Math.PI / 2;
  pivot.scale.setScalar(s);
  group.add(pivot);

  // Muzzle tip at front of barrel shroud along +Z
  const muzzleZ = (2.332 + 0.94) * s + 0.02;
  const muzzleY = (0.273 + 0.56) * s;
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'e11_muzzle_point';
  muzzlePoint.position.set(0, muzzleY, muzzleZ);
  group.add(muzzlePoint);

  const flashTex = createE11MuzzleFlashTexture();
  const flashMat = new THREE.MeshBasicMaterial({
    map: flashTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), flashMat);
  muzzleFlash.visible = false;
  muzzlePoint.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xff3b30, 0, 7.5, 1.8);
  muzzlePoint.add(muzzleLight);

  const dispose = () => {
    muzzleFlash.geometry.dispose();
    flashMat.dispose();
    flashTex.dispose();
    const disposedMats = new Set<THREE.Material>();
    model.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose?.();
          }
        });
      }
    });
  };

  return { group, muzzlePoint, muzzleFlash, muzzleLight, dispose };
}

/**
 * Instantiates a placed GLB Prop, Droid, Vehicle, or Building into a zone
 * with exact ground snapping, optional looping animation, and auto-derived BoxCollider.
 */
export async function createGlbStaticInstance(
  placement: GlbZonePlacement,
  groundHeight: number
): Promise<GlbStaticInstance | null> {
  const gltf = await loadCachedGltf(placement.assetId);
  if (!gltf) return null;

  const group = new THREE.Group();
  const innerRoot = new THREE.Group();
  let hasSkinned = false;
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
  });
  const cloned = hasSkinned ? cloneSkinnedObject(gltf.scene) : gltf.scene.clone(true);
  const isInteriorShell =
    placement.assetId === DEFAULT_CANTINA_GLB_ASSET_ID ||
    (placement.zone === 'cantina' && !placement.collidable);
  normalizeGlbMaterials(cloned, { isInteriorShell });
  innerRoot.add(cloned);
  group.add(innerRoot);

  // Compute unscaled ground offset so lowest vertex sits cleanly at y = 0
  cloned.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(cloned);
  const minY = rawBox.isEmpty() ? 0 : rawBox.min.y;
  const center = new THREE.Vector3();
  if (!rawBox.isEmpty()) rawBox.getCenter(center);

  const mixer = gltf.animations && gltf.animations.length > 0 ? new THREE.AnimationMixer(cloned) : null;
  if (mixer && gltf.animations[0]) {
    const act = mixer.clipAction(gltf.animations[0]);
    act.setLoop(THREE.LoopRepeat, Infinity).play();
  }

  const inst: GlbStaticInstance = {
    placementId: placement.id,
    zone: placement.zone,
    group,
    innerRoot,
    mixer,
    collider: null,
    applyPlacement(p: GlbZonePlacement, gh: number) {
      const sc = Math.max(0.05, p.scale || 1);
      cloned.scale.setScalar(sc);
      cloned.position.set(-center.x * sc, -minY * sc, -center.z * sc);
      group.position.set(p.x, p.groundSnapped ? gh : p.y, p.z);
      group.rotation.set(0, THREE.MathUtils.degToRad(p.yawDeg || 0), 0);
      group.visible = !p.hidden;

      if (p.collidable && !p.hidden) {
        group.updateMatrixWorld(true);
        const worldBox = new THREE.Box3().setFromObject(cloned);
        if (!worldBox.isEmpty()) {
          // Slight inset so collision hugs solid walls cleanly without snagging thin roof eaves
          const padX = Math.min(0.35, (worldBox.max.x - worldBox.min.x) * 0.06);
          const padZ = Math.min(0.35, (worldBox.max.z - worldBox.min.z) * 0.06);
          inst.collider = {
            minX: worldBox.min.x + padX,
            maxX: worldBox.max.x - padX,
            minZ: worldBox.min.z + padZ,
            maxZ: worldBox.max.z - padZ,
          };
        } else {
          inst.collider = null;
        }
      } else {
        inst.collider = null;
      }
    },
    update(dt: number) {
      if (mixer && group.visible) mixer.update(dt);
    },
    dispose() {
      mixer?.stopAllAction();
      const disposedMats = new Set<THREE.Material>();
      cloned.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => {
            if (mat && !disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.dispose?.();
            }
          });
        }
      });
    },
  };

  inst.applyPlacement(placement, groundHeight);
  return inst;
}

export interface MosEisleyPackStallSpec {
  x: number;
  z: number;
  yaw: number;
}

export interface MosEisleyPackDecor {
  group: THREE.Group;
  pillarColliders: Array<{ x: number; z: number; r: number }>;
  propColliders: Array<{ x: number; z: number; r: number }>;
  stallCount: number;
  pillarCount: number;
  propCount: number;
  dispose: () => void;
}

let mosEisleyPackPromise: Promise<ParsedModelBundle | null> | null = null;

/**
 * Loads the uploaded Mos Eisley Buildings & Props GLB pack once, extracts its clean
 * low/mid-poly market canopy stalls, sandstone tower pillars, barrels, crates, tables,
 * and chairs (skipping heavy chains/food/sand backdrop planes), and places them cleanly
 * across Mos Eisley Spaceport with exact ground seating.
 */
export async function loadMosEisleyPackDecor(
  stallSpecs: readonly MosEisleyPackStallSpec[],
  url = PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL
): Promise<MosEisleyPackDecor | null> {
  if (!mosEisleyPackPromise) {
    mosEisleyPackPromise = (async (): Promise<ParsedModelBundle | null> => {
      await MeshoptDecoder.ready;
      const candidates = Array.from(
        new Set([url, ...PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS].filter(Boolean))
      );
      let lastErr: unknown = null;
      for (const candidate of candidates) {
        try {
          const bundle = await tryLoadModelUrl(candidate);
          console.info('[MosEisleyPackGLB] Loaded from', resolveModelUrl(candidate));
          return bundle;
        } catch (err) {
          lastErr = err;
          console.warn('[MosEisleyPackGLB] Candidate failed:', candidate, err);
        }
      }
      console.warn('[MosEisleyPackGLB] Mos Eisley Buildings & Props pack not available:', lastErr);
      mosEisleyPackPromise = null;
      return null;
    })();
  }
  const gltf = await mosEisleyPackPromise;
  if (!gltf) return null;

  gltf.scene.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Object3D>();
  gltf.scene.traverse((obj) => {
    if (obj.name && !byName.has(obj.name)) {
      byName.set(obj.name, obj);
    }
  });

  // Normalize shared materials once so all instanced stalls, pillars & props share shaders/textures cleanly
  const ownedMaterials = new Set<THREE.Material>();
  const matCloneMap = new Map<string, THREE.Material>();
  const makePreparedClone = (src: THREE.Object3D, castShadow: boolean): THREE.Object3D => {
    const clone = src.clone(true);
    clone.matrixAutoUpdate = true;
    clone.updateMatrixWorld(true);
    // Preserve full world transform relative to gltf.scene (handles Sketchfab cm/Z-up wrappers)
    src.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      const rawMats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = rawMats.map((raw) => {
        if (!raw) return raw;
        const cached = matCloneMap.get(raw.uuid);
        if (cached) return cached;
        const mat = raw.clone();
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.roughness = Math.max(std.roughness ?? 0.85, 0.78);
          std.metalness = Math.min(std.metalness ?? 0.1, 0.45);
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
          }
          std.side = THREE.DoubleSide;
          std.needsUpdate = true;
        }
        matCloneMap.set(raw.uuid, mat);
        ownedMaterials.add(mat);
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    return clone;
  };

  // Assemble a grounded sub-group from one or more RootNode sibling names (preserving relative alignment)
  const buildGroundedAssembly = (
    partNames: readonly string[],
    targetScale: number,
    castShadow: boolean
  ): THREE.Group | null => {
    const wrapper = new THREE.Group();
    const inner = new THREE.Group();
    let added = 0;
    for (const partName of partNames) {
      const src = byName.get(partName);
      if (!src) continue;
      inner.add(makePreparedClone(src, castShadow));
      added += 1;
    }
    if (added === 0) return null;
    wrapper.add(inner);
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    if (box.isEmpty()) return null;
    const ctr = new THREE.Vector3();
    box.getCenter(ctr);
    // Keep XZ centered and ground minY exactly to 0, then convert cm -> m * hero scale
    inner.position.set(-ctr.x, -box.min.y, -ctr.z);
    wrapper.scale.setScalar(targetScale);
    return wrapper;
  };

  // Check if pack uses centimeter scale (e.g. Sketchfab FBX export) so hero sizes match meters cleanly
  const samplePales = byName.get('pales') ?? byName.get('base.003') ?? byName.get('barrel1');
  let cmToMeters = 0.01;
  if (samplePales) {
    const sb = new THREE.Box3().setFromObject(samplePales);
    const ssz = new THREE.Vector3();
    sb.getSize(ssz);
    if (ssz.y < 15) cmToMeters = 1.0;
  }

  const root = new THREE.Group();
  root.name = 'mos_eisley_pack_decor';
  const pillarColliders: Array<{ x: number; z: number; r: number }> = [];
  const propColliders: Array<{ x: number; z: number; r: number }> = [];
  let stallCount = 0;
  let pillarCount = 0;
  let propCount = 0;

  // 1) Replace all 5 Mos Eisley Bazaar Market Stalls with the GLB canopy stalls + dressed props
  const stallDefs = [
    ['pales', 'cloth'],
    ['pales.001', 'cloth.001'],
  ] as const;
  stallSpecs.forEach((spec, idx) => {
    const parts = stallDefs[idx % stallDefs.length];
    const stallGroup = new THREE.Group();
    const canopy = buildGroundedAssembly(parts, cmToMeters * 1.35, true);
    if (!canopy) return;
    stallGroup.add(canopy);

    // Add lightweight authentic market counter/crate/barrel props inside the canopy footprint
    const counter = buildGroundedAssembly(
      idx % 2 === 0 ? ['small table'] : ['table.001'],
      cmToMeters * 1.15,
      false
    );
    if (counter) {
      counter.position.set(0, 0, 0.25);
      stallGroup.add(counter);
    }
    const barrel = buildGroundedAssembly(
      idx % 2 === 0 ? ['barrel1'] : ['barrel3'],
      cmToMeters * 1.35,
      false
    );
    if (barrel) {
      barrel.position.set(1.35, 0, 0.55);
      stallGroup.add(barrel);
    }
    const crate = buildGroundedAssembly(['box'], cmToMeters * 1.25, false);
    if (crate) {
      crate.position.set(-1.35, 0, 0.52);
      crate.rotation.y = 0.28;
      stallGroup.add(crate);
    }
    const bowl = buildGroundedAssembly(['big bowl'], cmToMeters * 1.1, false);
    if (bowl) {
      bowl.position.set(-0.65, 0, 1.05);
      stallGroup.add(bowl);
    }

    stallGroup.position.set(spec.x, 0, spec.z);
    stallGroup.rotation.y = spec.yaw;
    root.add(stallGroup);
    stallCount += 1;
  });

  // 2) Weathered Sandstone Tower Pillars flanking Central Plaza & Bazaar approaches
  const pillarPlacements: Array<{
    part: 'base.001' | 'base.003';
    x: number;
    z: number;
    yaw: number;
    scale: number;
  }> = [
    { part: 'base.003', x: -6.8, z: -19.2, yaw: 0.0, scale: 1.55 },
    { part: 'base.001', x: 6.8, z: -19.2, yaw: Math.PI, scale: 1.55 },
    { part: 'base.001', x: -7.4, z: 8.8, yaw: 0.4, scale: 1.4 },
    { part: 'base.003', x: 12.2, z: -3.5, yaw: -0.5, scale: 1.48 },
    { part: 'base.003', x: -13.2, z: -8.0, yaw: Math.PI / 2, scale: 1.42 },
    { part: 'base.001', x: -13.2, z: 3.8, yaw: Math.PI / 2, scale: 1.42 },
  ];
  for (const pp of pillarPlacements) {
    const pillar = buildGroundedAssembly([pp.part], cmToMeters * pp.scale, true);
    if (!pillar) continue;
    pillar.position.set(pp.x, 0, pp.z);
    pillar.rotation.y = pp.yaw;
    root.add(pillar);
    pillarColliders.push({ x: pp.x, z: pp.z, r: 0.78 });
    pillarCount += 1;
  }

  // 3) Grounded Street Prop Clusters (barrels, crates, spacer tables & chairs) tucked along plaza walls
  const propPlacements: Array<{
    part: string;
    x: number;
    z: number;
    yaw: number;
    scale: number;
    r?: number;
  }> = [
    // Near Cantina front plaza left & right aprons (keeps spawn & doorway clear!)
    { part: 'barrel1', x: -6.4, z: 4.8, yaw: 0.4, scale: 1.42, r: 0.38 },
    { part: 'barrel2', x: -7.1, z: 4.3, yaw: 1.1, scale: 1.38 },
    { part: 'box', x: 6.6, z: 4.6, yaw: -0.35, scale: 1.35, r: 0.62 },
    { part: 'barrel4', x: 7.4, z: 5.1, yaw: 0.9, scale: 1.4 },
    // West Bazaar outer corridor clusters
    { part: 'barrel3', x: -9.8, z: -8.4, yaw: 0.2, scale: 1.4 },
    { part: 'barrel4.001', x: -10.5, z: -7.7, yaw: 0.85, scale: 1.35 },
    { part: 'box', x: -9.9, z: -17.2, yaw: 0.18, scale: 1.38, r: 0.62 },
    { part: 'tub', x: -10.6, z: -16.4, yaw: 0.5, scale: 1.28 },
    // Spacer outdoor seating nook (East Plaza shade)
    { part: 'table.001', x: 7.8, z: -1.8, yaw: 0.15, scale: 1.35, r: 0.5 },
    { part: 'right chair', x: 8.6, z: -2.0, yaw: -Math.PI * 0.52, scale: 1.05 },
    { part: 'right chair.001', x: 7.0, z: -1.7, yaw: Math.PI * 0.48, scale: 1.05 },
    // North boulevard flanking props toward Dune Gate
    { part: 'box', x: -5.6, z: -17.5, yaw: 0.5, scale: 1.35, r: 0.6 },
    { part: 'barrel1', x: -4.9, z: -17.9, yaw: 0.2, scale: 1.38 },
    { part: 'barrel3', x: 5.4, z: -17.4, yaw: 1.2, scale: 1.42 },
    { part: 'barrel2', x: 6.1, z: -17.0, yaw: -0.4, scale: 1.38 },
    // Southwest Gate Market cluster
    { part: 'box', x: -15.4, z: 24.4, yaw: 0.35, scale: 1.4, r: 0.62 },
    { part: 'barrel4', x: -14.8, z: 25.1, yaw: 0.9, scale: 1.4 },
    { part: 'small table', x: -19.2, z: 24.0, yaw: Math.PI * 0.5, scale: 1.18 },
  ];
  for (const pr of propPlacements) {
    const obj = buildGroundedAssembly([pr.part], cmToMeters * pr.scale, false);
    if (!obj) continue;
    obj.position.set(pr.x, 0, pr.z);
    obj.rotation.y = pr.yaw;
    root.add(obj);
    if (pr.r) propColliders.push({ x: pr.x, z: pr.z, r: pr.r });
    propCount += 1;
  }

  console.info(
    `[MosEisleyPackGLB] Placed ${stallCount} market stalls, ${pillarCount} sandstone pillars, ${propCount} street props`
  );

  const dispose = () => {
    ownedMaterials.forEach((mat) => mat.dispose?.());
    ownedMaterials.clear();
  };

  return {
    group: root,
    pillarColliders,
    propColliders,
    stallCount,
    pillarCount,
    propCount,
    dispose,
  };
}

export interface MosEisleyBuildingSlotSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw?: number;
  preferCompound?: boolean;
}

export interface MosEisleyBuildingsDecor {
  group: THREE.Group;
  replacedIndices: number[];
  houseCount: number;
  compoundCount: number;
  dispose: () => void;
}

const TATOOINE_HOUSE_V2_URL = './models/mos_eisley_bldg_tatooine_styled_house_v2.glb';
const TATOOINE_COMPOUND_2_URL = './models/mos_eisley_bldg_tatooine_2.glb';
const TATOOINE_KITBASH_URL = './models/mos_eisley_bldg_tattoine_buildings_kitbash.glb';

let tatooineHousePromise: Promise<ParsedModelBundle | null> | null = null;
let tatooineCompoundPromise: Promise<ParsedModelBundle | null> | null = null;
let tatooineKitbashPromise: Promise<ParsedModelBundle | null> | null = null;

function loadKitbashBundle(): Promise<ParsedModelBundle | null> {
  if (!tatooineKitbashPromise) {
    tatooineKitbashPromise = (async () => {
      await MeshoptDecoder.ready;
      try {
        const bundle = await tryLoadModelUrl(TATOOINE_KITBASH_URL);
        console.info('[MosEisleyKitbashGLB] Loaded kitbash:', resolveModelUrl(TATOOINE_KITBASH_URL));
        return bundle;
      } catch (err) {
        console.warn('[MosEisleyKitbashGLB] Kitbash GLB unavailable:', err);
        tatooineKitbashPromise = null;
        return null;
      }
    })();
  }
  return tatooineKitbashPromise;
}

interface PreparedTpl {
  root: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

function buildKitbashTemplate(
  gltf: ParsedModelBundle,
  partNames: readonly string[],
  castShadow: boolean,
  matCache: Map<string, THREE.Material>,
  ownedMaterials: Set<THREE.Material>
): PreparedTpl | null {
  gltf.scene.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Object3D>();
  gltf.scene.traverse((obj) => {
    if (obj.name && !byName.has(obj.name)) byName.set(obj.name, obj);
  });
  const inner = new THREE.Group();
  let added = 0;
  for (const name of partNames) {
    const src = byName.get(name);
    if (!src) continue;
    const clone = src.clone(true);
    clone.matrixAutoUpdate = true;
    src.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((raw) => {
        if (!raw) return raw;
        const cached = matCache.get(raw.uuid);
        if (cached) return cached;
        const mat = raw.clone();
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.roughness = Math.max(std.roughness ?? 0.85, 0.82);
          std.metalness = Math.min(std.metalness ?? 0.05, 0.3);
          if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
          std.side = THREE.DoubleSide;
          std.needsUpdate = true;
        }
        matCache.set(raw.uuid, mat);
        ownedMaterials.add(mat);
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    inner.add(clone);
    added += 1;
  }
  if (added === 0) return null;
  const pivot = new THREE.Group();
  pivot.add(inner);
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  if (box.isEmpty()) return null;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  inner.position.set(-center.x, -box.min.y, -center.z);
  return { root: pivot, size, center, minY: box.min.y };
}

/**
 * Loads the uploaded Mos Eisley Buildings Pack GLBs (plus the Tatooine kitbash pack when present)
 * and populates every specified city building footprint with a varied mix of grounded,
 * proportioned Tatooine houses and compounds.
 */
export async function loadMosEisleyBuildingsDecor(
  specs: readonly MosEisleyBuildingSlotSpec[]
): Promise<MosEisleyBuildingsDecor | null> {
  if (!tatooineHousePromise) {
    tatooineHousePromise = (async () => {
      await MeshoptDecoder.ready;
      try {
        const bundle = await tryLoadModelUrl(TATOOINE_HOUSE_V2_URL);
        console.info('[MosEisleyBuildingsGLB] Loaded house:', resolveModelUrl(TATOOINE_HOUSE_V2_URL));
        return bundle;
      } catch (err) {
        console.warn('[MosEisleyBuildingsGLB] House GLB unavailable:', err);
        tatooineHousePromise = null;
        return null;
      }
    })();
  }
  if (!tatooineCompoundPromise) {
    tatooineCompoundPromise = (async () => {
      await MeshoptDecoder.ready;
      try {
        const bundle = await tryLoadModelUrl(TATOOINE_COMPOUND_2_URL);
        console.info('[MosEisleyBuildingsGLB] Loaded compound:', resolveModelUrl(TATOOINE_COMPOUND_2_URL));
        return bundle;
      } catch (err) {
        console.warn('[MosEisleyBuildingsGLB] Compound GLB unavailable:', err);
        tatooineCompoundPromise = null;
        return null;
      }
    })();
  }

  const [houseGltf, compoundGltf, kitbashGltf] = await Promise.all([
    tatooineHousePromise,
    tatooineCompoundPromise,
    loadKitbashBundle(),
  ]);
  if (!houseGltf && !compoundGltf && !kitbashGltf) return null;

  const ownedMaterials = new Set<THREE.Material>();
  const matCache = new Map<string, THREE.Material>();
  const prepareTemplate = (
    gltf: ParsedModelBundle,
    opts: { castShadow: boolean; skipMeshNames?: ReadonlySet<string> }
  ): PreparedTpl | null => {
    const clone = gltf.scene.clone(true);
    const matMap = new Map<string, THREE.Material>();
    clone.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      if (opts.skipMeshNames && (opts.skipMeshNames.has(m.name) || opts.skipMeshNames.has(m.parent?.name || ''))) {
        m.visible = false;
        return;
      }
      m.castShadow = opts.castShadow;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((raw) => {
        if (!raw) return raw;
        const hit = matMap.get(raw.uuid);
        if (hit) return hit;
        const mat = raw.clone();
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.roughness = Math.max(std.roughness ?? 0.85, 0.82);
          std.metalness = Math.min(std.metalness ?? 0.05, 0.25);
          if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
          std.side = THREE.DoubleSide;
          std.needsUpdate = true;
        }
        matMap.set(raw.uuid, mat);
        ownedMaterials.add(mat);
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3();
    clone.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.visible) {
        box.expandByObject(m);
      }
    });
    if (box.isEmpty()) return null;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const pivot = new THREE.Group();
    clone.position.set(-center.x, -box.min.y, -center.z);
    pivot.add(clone);
    return { root: pivot, size, center, minY: box.min.y };
  };

  // Styled house v2 is ultra-light (3,812 tris); compound skips 87k-tri Object_8/Object_9 micro-towers for mobile smoothness
  const houseTpl = houseGltf ? prepareTemplate(houseGltf, { castShadow: true }) : null;
  const compoundTpl = compoundGltf
    ? prepareTemplate(compoundGltf, {
        castShadow: false,
        skipMeshNames: new Set(['Object_8', 'Object_9']),
      })
    : null;
  const kbHouse1Tpl = kitbashGltf
    ? buildKitbashTemplate(kitbashGltf, ['SW house 1a', 'SW house 1b'], true, matCache, ownedMaterials)
    : null;
  const kbHouse2Tpl = kitbashGltf
    ? buildKitbashTemplate(kitbashGltf, ['SW house 2'], true, matCache, ownedMaterials)
    : null;

  const nonCompoundPool = [houseTpl, kbHouse1Tpl, kbHouse2Tpl].filter(
    (t): t is PreparedTpl => Boolean(t)
  );

  const group = new THREE.Group();
  group.name = 'mos_eisley_buildings_pack';
  const replacedIndices: number[] = [];
  let houseCount = 0;
  let compoundCount = 0;

  specs.forEach((spec, idx) => {
    const useCompound = Boolean(spec.preferCompound && compoundTpl);
    const tpl = useCompound
      ? compoundTpl!
      : nonCompoundPool.length > 0
      ? nonCompoundPool[idx % nonCompoundPool.length]
      : compoundTpl;
    if (!tpl) return;

    const inst = tpl.root.clone(true);
    let yaw = spec.yaw ?? ((idx % 4) * Math.PI) / 2;
    const slotIsWide = spec.w >= spec.d;
    const tplIsWide = tpl.size.x >= tpl.size.z;
    if ((useCompound || tpl === kbHouse1Tpl) && slotIsWide !== tplIsWide) {
      yaw = Math.PI / 2;
    }

    const rotated90 = Math.abs(Math.sin(yaw)) > 0.7;
    const targetW = rotated90 ? spec.d : spec.w;
    const targetD = rotated90 ? spec.w : spec.d;

    const sx = Math.max(0.45, Math.min(2.6, targetW / Math.max(0.1, tpl.size.x)));
    const sz = Math.max(0.45, Math.min(2.6, targetD / Math.max(0.1, tpl.size.z)));
    const baseXZ = (sx + sz) * 0.5;
    const desiredSy = spec.h / Math.max(0.1, tpl.size.y);
    const sy = Math.max(baseXZ * 0.72, Math.min(baseXZ * 1.42, desiredSy));

    const wrapper = new THREE.Group();
    inst.scale.set(sx, sy, sz);
    wrapper.add(inst);
    wrapper.position.set(spec.x, spec.y, spec.z);
    wrapper.rotation.y = yaw;
    group.add(wrapper);

    replacedIndices.push(idx);
    if (useCompound) compoundCount += 1;
    else houseCount += 1;
  });

  console.info(
    `[MosEisleyBuildingsGLB] Replaced ${replacedIndices.length} city buildings (${houseCount} houses across ${nonCompoundPool.length} variants, ${compoundCount} compounds)`
  );

  return {
    group,
    replacedIndices,
    houseCount,
    compoundCount,
    dispose: () => {
      ownedMaterials.forEach((mat) => mat.dispose?.());
      ownedMaterials.clear();
    },
  };
}

export interface MosEisleyKitbashDecor {
  group: THREE.Group;
  replacedAlleyIndices: number[];
  colliders: Array<{ x: number; z: number; r: number }>;
  towerCount: number;
  spireCount: number;
  archCount: number;
  tentCount: number;
  vaporatorCount: number;
  dispose: () => void;
}

/**
 * Populates Mos Eisley with the Tatooine Buildings Kitbash GLB:
 * - Replaces all 17 procedural alley houses with SW house 1a+1b / SW house 2
 * - Adds outer skyline towers (SW tower ) and vertical spires (SW structure)
 * - Adds 3 walkable street archways (swarch_low, 7.75m open span)
 * - Adds moisture vaporators (vap1_low), market tents (tent2_low + frame), and cargo crates
 */
export async function loadMosEisleyKitbashDecor(
  alleySpecs: ReadonlyArray<{ x: number; z: number; w: number; h: number; d: number; v: number }>
): Promise<MosEisleyKitbashDecor | null> {
  const gltf = await loadKitbashBundle();
  if (!gltf) return null;

  const ownedMaterials = new Set<THREE.Material>();
  const matCache = new Map<string, THREE.Material>();

  const house1Tpl = buildKitbashTemplate(gltf, ['SW house 1a', 'SW house 1b'], true, matCache, ownedMaterials);
  const house2Tpl = buildKitbashTemplate(gltf, ['SW house 2'], true, matCache, ownedMaterials);
  const towerTpl = buildKitbashTemplate(gltf, ['SW tower '], false, matCache, ownedMaterials);
  const spireTpl = buildKitbashTemplate(gltf, ['SW structure'], false, matCache, ownedMaterials);
  const archTpl = buildKitbashTemplate(gltf, ['swarch_low'], true, matCache, ownedMaterials);
  const vapTpl = buildKitbashTemplate(gltf, ['vap1_low'], true, matCache, ownedMaterials);
  const tentTpl = buildKitbashTemplate(
    gltf,
    ['tent2_low', 'props 2_e.001', 'props 2_e.002', 'props 2_e.003', 'props 2_e.004', 'props 2_e.005', 'props 2_e.006'],
    true,
    matCache,
    ownedMaterials
  );
  const crate1Tpl = buildKitbashTemplate(gltf, ['Crate1_low'], false, matCache, ownedMaterials);
  const crate2Tpl = buildKitbashTemplate(gltf, ['crate2_low'], false, matCache, ownedMaterials);

  const root = new THREE.Group();
  root.name = 'mos_eisley_kitbash_decor';
  const replacedAlleyIndices: number[] = [];
  const colliders: Array<{ x: number; z: number; r: number }> = [];
  let towerCount = 0;
  let spireCount = 0;
  let archCount = 0;
  let tentCount = 0;
  let vaporatorCount = 0;

  // 1) Replace all 17 procedural Smuggler's Alley houses with fitted kitbash dwellings
  const alleyPool = [house1Tpl, house2Tpl].filter((t): t is PreparedTpl => Boolean(t));
  if (alleyPool.length > 0) {
    alleySpecs.forEach((b, idx) => {
      const tpl = alleyPool[(b.v + idx) % alleyPool.length];
      const inst = tpl.root.clone(true);
      let yaw = ((idx % 4) * Math.PI) / 2;
      const slotIsWide = b.w >= b.d;
      const tplIsWide = tpl.size.x >= tpl.size.z;
      if (slotIsWide !== tplIsWide) yaw = Math.PI / 2;
      const rotated90 = Math.abs(Math.sin(yaw)) > 0.7;
      const targetW = rotated90 ? b.d : b.w;
      const targetD = rotated90 ? b.w : b.d;
      const sx = Math.max(0.55, Math.min(2.2, targetW / Math.max(0.1, tpl.size.x)));
      const sz = Math.max(0.55, Math.min(2.2, targetD / Math.max(0.1, tpl.size.z)));
      const baseXZ = (sx + sz) * 0.5;
      const desiredSy = b.h / Math.max(0.1, tpl.size.y);
      const sy = Math.max(baseXZ * 0.78, Math.min(baseXZ * 1.38, desiredSy));
      const wrap = new THREE.Group();
      inst.scale.set(sx, sy, sz);
      wrap.add(inst);
      wrap.position.set(b.x, 0, b.z);
      wrap.rotation.y = yaw;
      root.add(wrap);
      replacedAlleyIndices.push(idx);
    });
  }

  // 2) Outer perimeter skyline towers framing Mos Eisley from every angle (outside walls, no collision needed)
  if (towerTpl) {
    [
      { x: -99, z: -32, yaw: 0.4, scale: 0.78 },
      { x: 101, z: -32, yaw: -1.1, scale: 0.78 },
      { x: -99, z: 112, yaw: 1.9, scale: 0.78 },
      { x: 101, z: 112, yaw: -2.4, scale: 0.78 },
    ].forEach((tw) => {
      const inst = towerTpl.root.clone(true);
      inst.scale.setScalar(tw.scale);
      inst.position.set(tw.x, 0, tw.z);
      inst.rotation.y = tw.yaw;
      root.add(inst);
      towerCount += 1;
    });
  }

  // 3) Tall Tatooine spires punctuating the skyline just beyond outer walls
  if (spireTpl) {
    [
      { x: -94, z: 16, yaw: 0.2, scale: 0.68 },
      { x: 96, z: 18, yaw: -0.6, scale: 0.68 },
      { x: -50, z: 110, yaw: 1.2, scale: 0.68 },
      { x: 50, z: 110, yaw: -0.9, scale: 0.68 },
    ].forEach((sp) => {
      const inst = spireTpl.root.clone(true);
      inst.scale.setScalar(sp.scale);
      inst.position.set(sp.x, 0, sp.z);
      inst.rotation.y = sp.yaw;
      root.add(inst);
      spireCount += 1;
    });
  }

  // 4) Walkable Tatooine street archways spanning main approaches (7.75m clear road opening)
  if (archTpl) {
    [
      { x: 0, z: -14.5, yaw: 0, scale: 1.35 },
      { x: 0, z: 36.2, yaw: 0, scale: 1.35 },
      { x: -45.5, z: 66.0, yaw: Math.PI * 0.5, scale: 1.35 },
    ].forEach((ar) => {
      const inst = archTpl.root.clone(true);
      inst.scale.setScalar(ar.scale);
      inst.position.set(ar.x, 0, ar.z);
      inst.rotation.y = ar.yaw;
      root.add(inst);
      // Small colliders strictly on the left & right masonry piers outside the 7.75m opening
      const pierOff = 5.45;
      if (Math.abs(Math.sin(ar.yaw)) < 0.5) {
        colliders.push({ x: ar.x - pierOff, z: ar.z, r: 1.25 });
        colliders.push({ x: ar.x + pierOff, z: ar.z, r: 1.25 });
      } else {
        colliders.push({ x: ar.x, z: ar.z - pierOff, r: 1.25 });
        colliders.push({ x: ar.x, z: ar.z + pierOff, r: 1.25 });
      }
      archCount += 1;
    });
  }

  // 5) Authentic moisture vaporators flanking plaza aprons
  if (vapTpl) {
    [
      { x: -9.2, z: -18.5, yaw: 0.3 },
      { x: 9.2, z: -18.5, yaw: -0.5 },
      { x: 12.2, z: 24.5, yaw: 0.8 },
      { x: -12.8, z: 32.5, yaw: 1.4 },
      { x: 12.8, z: 32.5, yaw: -1.1 },
      { x: -12.2, z: 62.5, yaw: 0.2 },
    ].forEach((vp) => {
      const inst = vapTpl.root.clone(true);
      inst.scale.setScalar(1.12);
      inst.position.set(vp.x, 0, vp.z);
      inst.rotation.y = vp.yaw;
      root.add(inst);
      colliders.push({ x: vp.x, z: vp.z, r: 0.65 });
      vaporatorCount += 1;
    });
  }

  // 6) Shaded Tatooine market tents on open boulevard aprons
  if (tentTpl) {
    [
      { x: -14.2, z: 39.2, yaw: Math.PI * 0.5 },
      { x: 15.8, z: 38.8, yaw: -Math.PI * 0.5 },
      { x: -14.8, z: 74.0, yaw: 0.4 },
      { x: 14.8, z: 74.0, yaw: -0.4 },
    ].forEach((tn) => {
      const inst = tentTpl.root.clone(true);
      inst.scale.setScalar(0.95);
      inst.position.set(tn.x, 0, tn.z);
      inst.rotation.y = tn.yaw;
      root.add(inst);
      tentCount += 1;
    });
  }

  // 7) Star Wars cargo crates tucked alongside vaporators & tents
  const cratePool = [crate1Tpl, crate2Tpl].filter((t): t is PreparedTpl => Boolean(t));
  if (cratePool.length > 0) {
    [
      { x: -10.3, z: -18.0, yaw: 0.4 },
      { x: 10.2, z: -18.1, yaw: -0.6 },
      { x: 13.2, z: 24.1, yaw: 0.9 },
      { x: -13.9, z: 31.8, yaw: 0.2 },
      { x: 13.9, z: 31.9, yaw: -0.3 },
      { x: -13.4, z: 62.2, yaw: 0.7 },
      { x: -15.6, z: 75.2, yaw: 1.1 },
      { x: 15.5, z: 75.1, yaw: -0.8 },
    ].forEach((cr, idx) => {
      const inst = cratePool[idx % cratePool.length].root.clone(true);
      inst.scale.setScalar(1.18);
      inst.position.set(cr.x, 0, cr.z);
      inst.rotation.y = cr.yaw;
      root.add(inst);
    });
  }

  console.info(
    `[MosEisleyKitbashGLB] Replaced ${replacedAlleyIndices.length} alley houses; added ${towerCount} towers, ${spireCount} spires, ${archCount} arches, ${vaporatorCount} vaporators, ${tentCount} tents`
  );

  return {
    group: root,
    replacedAlleyIndices,
    colliders,
    towerCount,
    spireCount,
    archCount,
    tentCount,
    vaporatorCount,
    dispose: () => {
      ownedMaterials.forEach((mat) => mat.dispose?.());
      ownedMaterials.clear();
    },
  };
}
