import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  RoomRegistry,
  SERVER_HOST_ID,
  dispatchSabaccBundle,
  routeHostClientMessage,
  type ClientMessage,
  type ServerMessage,
} from './src/game/multiplayerProtocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  // Allow CORS on API endpoints so shared previews & iframes never fail preflight
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Model-Meta');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const registry = new RoomRegistry();
  const socketsByPlayer = new Map<string, WebSocket>();
  const httpClients = new Map<string, { queue: ServerMessage[]; lastPollAt: number }>();

  const deliverToPlayer = (playerId: string, msg: ServerMessage) => {
    const ws = socketsByPlayer.get(playerId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return;
    }
    const hc = httpClients.get(playerId);
    if (hc) {
      // Replace older queued race:sync so HTTP polling clients always receive only the freshest race frame
      if (msg.type === 'race:sync') {
        const idx = hc.queue.findIndex((queued) => queued.type === 'race:sync');
        if (idx !== -1) {
          hc.queue[idx] = msg;
          return;
        }
      }
      if (hc.queue.length >= 100) hc.queue.shift();
      hc.queue.push(msg);
    }
  };

  const broadcastToRoom = (roomCode: string, msg: ServerMessage, excludePlayerId?: string) => {
    const players = registry.getRoomPlayers(roomCode);
    for (const p of players) {
      if (excludePlayerId && p.id === excludePlayerId) continue;
      deliverToPlayer(p.id, msg);
    }
  };

  const handleDisconnect = (playerId: string) => {
    socketsByPlayer.delete(playerId);
    httpClients.delete(playerId);
    const left = registry.leaveRoom(playerId);
    if (left) {
      if (left.sabaccUpdate) {
        dispatchSabaccBundle(left.sabaccUpdate, deliverToPlayer, broadcastToRoom);
      }
      if (left.tradeClosed) {
        for (const nid of left.tradeClosed.notifyIds) {
          if (nid !== playerId) {
            deliverToPlayer(nid, {
              type: 'trade:closed',
              tradeId: left.tradeClosed.tradeId,
              reason: left.tradeClosed.reason,
            });
          }
        }
      }
      left.partyUpdates?.updatedPlayers.forEach((p) => {
        broadcastToRoom(left.roomCode, { type: 'player:updated', roomCode: left.roomCode, player: p });
      });
      broadcastToRoom(left.roomCode, {
        type: 'player:left',
        roomCode: left.roomCode,
        playerId,
        hostId: left.hostId,
      });
    }
  };

  const handleClientMessage = (playerId: string, msg: ClientMessage) => {
    if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
    routeHostClientMessage(registry, playerId, msg, deliverToPlayer, broadcastToRoom);
  };

  // Authoritative Server Host loop: drives Tatooine clock, Mos Espa podraces & bet settlements independently of any browser
  let lastRaceTickAt = Date.now();
  const raceTickTimer = setInterval(() => {
    const nowTick = Date.now();
    const dtSec = Math.max(0.01, Math.min(0.25, (nowTick - lastRaceTickAt) / 1000));
    lastRaceTickAt = nowTick;
    const roomUpdates = registry.stepRooms(dtSec);
    for (const upd of roomUpdates) {
      broadcastToRoom(upd.roomCode, {
        type: 'race:sync',
        roomCode: upd.roomCode,
        snapshot: upd.snapshot,
      });
      if (upd.droidPitSnapshot) {
        broadcastToRoom(upd.roomCode, {
          type: 'droidPit:sync',
          roomCode: upd.roomCode,
          snapshot: upd.droidPitSnapshot,
        });
      }
      for (const settlement of upd.settlements) {
        deliverToPlayer(settlement.playerId, {
          type: 'race:betSettled',
          settlement,
        });
      }
      for (const settlement of (upd.droidPitSettlements ?? [])) {
        deliverToPlayer(settlement.playerId, {
          type: 'droidPit:betSettled',
          settlement,
        });
      }
      for (const bundle of upd.sabaccUpdates) {
        dispatchSabaccBundle(bundle, deliverToPlayer, broadcastToRoom);
      }
      if (upd.combatUpdate) {
        broadcastToRoom(upd.roomCode, {
          type: 'combat:sync',
          roomCode: upd.roomCode,
          snapshot: upd.combatUpdate.snapshot,
        });
        for (const shot of upd.combatUpdate.shots) {
          broadcastToRoom(upd.roomCode, {
            type: 'combat:enemyShot',
            roomCode: upd.roomCode,
            shot,
          });
        }
        for (const burst of upd.combatUpdate.aoeBursts) {
          broadcastToRoom(upd.roomCode, {
            type: 'combat:aoeBurst',
            roomCode: upd.roomCode,
            burst,
          });
        }
        if (upd.combatUpdate.respawnedBoss) {
          broadcastToRoom(upd.roomCode, {
            type: 'combat:bossRespawned',
            roomCode: upd.roomCode,
          });
        }
      }
    }
  }, 100);
  raceTickTimer.unref?.();

  // Prune stale HTTP-polling players & expired empty rooms
  const pruneTimer = setInterval(() => {
    const now = Date.now();
    const cutoff = now - 16000;
    httpClients.forEach((hc, pid) => {
      if (hc.lastPollAt < cutoff) {
        handleDisconnect(pid);
      }
    });
    registry.pruneExpiredRooms(now);
  }, 5000);
  pruneTimer.unref?.();

  // Health & room lookup endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverHosted: true, hostId: SERVER_HOST_ID, rooms: registry.getRoomCount() });
  });

  app.get('/api/rooms/:code', (req, res) => {
    res.json(registry.getRoomInfo(String(req.params.code || '')));
  });

  // HTTP Polling Fallback Multiplayer Endpoints (resilient when WS upgrades fail on proxies)
  app.post('/api/mp/join', (req, res) => {
    const body = req.body ?? {};
    const existingId = typeof body.playerId === 'string' && body.playerId.length >= 6 && body.playerId.length <= 24
      ? body.playerId
      : crypto.randomUUID().slice(0, 12);
    if (!httpClients.has(existingId)) {
      httpClients.set(existingId, { queue: [], lastPollAt: Date.now() });
    } else {
      const hc = httpClients.get(existingId)!;
      hc.lastPollAt = Date.now();
    }
    handleClientMessage(existingId, {
      type: 'room:join',
      roomCode: String(body.roomCode || ''),
      player: body.player,
    });
    const hc = httpClients.get(existingId);
    const events = hc ? hc.queue.splice(0, hc.queue.length) : [];
    res.json({ ok: true, playerId: existingId, events });
  });

  app.post('/api/mp/send', (req, res) => {
    const body = req.body ?? {};
    const pid = typeof body.playerId === 'string' ? body.playerId : '';
    const hc = httpClients.get(pid);
    if (!pid || !hc) {
      res.status(404).json({ ok: false, message: 'HTTP multiplayer session expired.' });
      return;
    }
    hc.lastPollAt = Date.now();
    if (body.msg && typeof body.msg === 'object') {
      handleClientMessage(pid, body.msg as ClientMessage);
    }
    const events = hc.queue.splice(0, hc.queue.length);
    res.json({ ok: true, events });
  });

  app.get('/api/mp/poll', (req, res) => {
    const pid = typeof req.query.playerId === 'string' ? req.query.playerId : '';
    const hc = httpClients.get(pid);
    if (!pid || !hc) {
      res.status(404).json({ ok: false, message: 'HTTP multiplayer session expired.' });
      return;
    }
    hc.lastPollAt = Date.now();
    const events = hc.queue.splice(0, hc.queue.length);
    res.json({ ok: true, events });
  });

  app.post('/api/mp/leave', (req, res) => {
    const pid = typeof req.body?.playerId === 'string' ? req.body.playerId : '';
    if (pid) handleDisconnect(pid);
    res.json({ ok: true });
  });

  // ==========================================================================
  // PERMANENT PROJECT GLB & FBX MODEL STORAGE (public/models/* + manifest.json)
  // ==========================================================================
  const modelsDir = path.resolve(__dirname, 'public', 'models');
  const distModelsDir = path.resolve(__dirname, 'dist', 'models');
  const manifestPath = path.join(modelsDir, 'manifest.json');
  const ensureModelsDir = () => {
    if (!fs.existsSync(modelsDir)) fs.mkdirSync(modelsDir, { recursive: true });
  };
  const syncDistModels = (onlyFilename?: string) => {
    const distRoot = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(distRoot) || !fs.existsSync(modelsDir)) return;
    try {
      if (!fs.existsSync(distModelsDir)) fs.mkdirSync(distModelsDir, { recursive: true });
      const distManifest = path.join(distModelsDir, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        fs.copyFileSync(manifestPath, distManifest);
      }
      if (onlyFilename) {
        const srcFile = path.join(modelsDir, onlyFilename);
        const dstFile = path.join(distModelsDir, onlyFilename);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, dstFile);
        }
        return;
      }
      for (const f of fs.readdirSync(modelsDir)) {
        if (f.startsWith('.tmp_upload_')) continue;
        const srcFile = path.join(modelsDir, f);
        const dstFile = path.join(distModelsDir, f);
        const srcStat = fs.statSync(srcFile);
        if (!srcStat.isFile()) continue;
        if (fs.existsSync(dstFile)) {
          const dstStat = fs.statSync(dstFile);
          if (dstStat.size === srcStat.size && dstStat.mtimeMs >= srcStat.mtimeMs - 5) continue;
        }
        fs.copyFileSync(srcFile, dstFile);
      }
    } catch {
      // non-fatal mirror warning ignored
    }
  };
  const isModelExt = (name: string): boolean => !name.startsWith('.tmp_upload_') && /\.(glb|fbx)$/i.test(name);
  const safeModelFilename = (raw: string, fallbackExt: '.glb' | '.fbx' = '.glb'): string => {
    const cleanRaw = path.basename(raw || `model${fallbackExt}`);
    const ext = /\.fbx$/i.test(cleanRaw) ? '.fbx' : /\.glb$/i.test(cleanRaw) ? '.glb' : fallbackExt;
    const base = cleanRaw.replace(/\.(glb|fbx)$/i, '');
    const slug = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'model';
    return `${slug}${ext}`;
  };
  const resolveSafeModelFile = (filename: string): string | null => {
    const clean = path.basename(filename);
    if (!isModelExt(clean)) return null;
    const resolved = path.resolve(modelsDir, clean);
    if (!resolved.startsWith(modelsDir + path.sep)) return null;
    return resolved;
  };
  interface DiskManifest {
    assets: Array<{
      id: string;
      name: string;
      category: 'character' | 'prop' | 'building' | 'animation';
      format?: 'glb' | 'fbx';
      source: 'bundled';
      url: string;
      filename: string;
      sizeBytes: number;
      addedAt: number;
      triangles: number;
      dimensions: [number, number, number];
      boneNames: string[];
      clipNames: string[];
    }>;
    slots: Record<string, unknown>;
    placements: Array<Record<string, unknown>>;
  }
  const readDiskManifest = (): DiskManifest => {
    ensureModelsDir();
    let parsed: Partial<DiskManifest> = {};
    if (fs.existsSync(manifestPath)) {
      try {
        parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<DiskManifest>;
      } catch {
        parsed = {};
      }
    }
    const assets = Array.isArray(parsed.assets) ? parsed.assets.filter((a) => a && typeof a.id === 'string') : [];
    const knownFiles = new Set(assets.map((a) => path.basename(a.filename || a.url || '')));
    // Also auto-discover any .glb or .fbx files manually dropped into public/models/
    const files = fs.readdirSync(modelsDir).filter((f) => isModelExt(f));
    let dirty = false;
    for (const file of files) {
      if (knownFiles.has(file)) continue;
      const stat = fs.statSync(path.join(modelsDir, file));
      const isFbx = /\.fbx$/i.test(file);
      const baseName = file.replace(/\.(glb|fbx)$/i, '');
      const isCharName = /trooper|character|rigged|player|npc|droid/i.test(baseName);
      const isBuildingName = /cantina|palace|building|bldg|house|compound|interior|arena|spaceport/i.test(baseName);
      assets.push({
        id: `model_${baseName}`,
        name: baseName.replace(/[_-]+/g, ' '),
        category: isFbx ? 'animation' : isCharName ? 'character' : isBuildingName ? 'building' : 'prop',
        format: isFbx ? 'fbx' : 'glb',
        source: 'bundled',
        url: `./models/${file}`,
        filename: file,
        sizeBytes: stat.size,
        addedAt: Math.round(stat.mtimeMs),
        triangles: 0,
        dimensions: [1, 1, 1],
        boneNames: [],
        clipNames: [],
      });
      dirty = true;
    }
    const cleanAssetsRaw = assets.filter((a) => {
      const f = path.basename(a.filename || a.url || '');
      return Boolean(f && !f.startsWith('.tmp_upload_') && fs.existsSync(path.join(modelsDir, f)));
    });
    // Deduplicate by id, keeping the richer metadata entry (bones/clips/triangles)
    const dedupMap = new Map<string, DiskManifest['assets'][number]>();
    for (const a of cleanAssetsRaw) {
      const prev = dedupMap.get(a.id);
      if (!prev) {
        dedupMap.set(a.id, a);
      } else {
        const score = (x: DiskManifest['assets'][number]) =>
          (x.triangles > 0 ? 4 : 0) + (x.boneNames.length > 0 ? 2 : 0) + (x.clipNames.length > 0 ? 2 : 0);
        if (score(a) >= score(prev)) dedupMap.set(a.id, a);
        dirty = true;
      }
    }
    const cleanAssets = Array.from(dedupMap.values());
    if (cleanAssets.length !== assets.length) dirty = true;
    const result: DiskManifest = {
      assets: cleanAssets,
      slots: parsed.slots && typeof parsed.slots === 'object' ? parsed.slots : {},
      placements: Array.isArray(parsed.placements) ? parsed.placements : [],
    };
    if (dirty || !fs.existsSync(manifestPath)) {
      fs.writeFileSync(manifestPath, JSON.stringify(result, null, 2), 'utf8');
    }
    return result;
  };
  const writeDiskManifest = (m: DiskManifest, changedModelFilename?: string) => {
    ensureModelsDir();
    fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2), 'utf8');
    syncDistModels(changedModelFilename);
  };

  const detectModelMagic = (head: Buffer): { ok: boolean; isGlb: boolean; detectedExt: '.glb' | '.fbx' } => {
    if (head.length < 16) return { ok: false, isGlb: false, detectedExt: '.glb' };
    const isGlb = head.readUInt32LE(0) === 0x46546c67;
    const isBinaryFbx = head.subarray(0, 18).toString('ascii') === 'Kaydara FBX Binary';
    const headText = !isGlb && !isBinaryFbx ? head.subarray(0, Math.min(2048, head.length)).toString('utf8') : '';
    const isAsciiFbx = !isGlb && !isBinaryFbx && (/^;\s*FBX\s+/m.test(headText) || headText.includes('FBXHeaderExtension'));
    return {
      ok: isGlb || isBinaryFbx || isAsciiFbx,
      isGlb,
      detectedExt: isGlb ? '.glb' : '.fbx',
    };
  };

  const CANONICAL_MODEL_TARGETS = {
    player: {
      filename: 'ue4_storm_trooper_rigged__game_ready.glb',
      id: 'model_ue4_storm_trooper_rigged__game_ready',
      category: 'character' as const,
      defaultName: 'Stormtrooper (UE4 Rigged)',
    },
    blaster: {
      filename: 'star_wars_blaster_e-11_free.glb',
      id: 'model_star_wars_blaster_e-11_free',
      category: 'prop' as const,
      defaultName: 'Imperial E-11 Blaster',
    },
    cantina: {
      filename: 'mos_eisley_cantina_star_wars.glb',
      id: 'model_mos_eisley_cantina_star_wars',
      category: 'building' as const,
      defaultName: 'Mos Eisley Cantina',
    },
    mos_eisley_pack: {
      filename: 'mos_eisley_buildings_props.glb',
      id: 'model_mos_eisley_buildings_props',
      category: 'building' as const,
      defaultName: 'Mos Eisley Market & Props Pack',
    },
    mos_eisley_buildings: {
      filename: 'mos_eisley_buildings.glb',
      id: 'model_mos_eisley_buildings',
      category: 'building' as const,
      defaultName: 'Mos Eisley Buildings Pack',
    },
  };
  type CanonicalSlotKey = keyof typeof CANONICAL_MODEL_TARGETS;
  const DEFAULT_STORMTROOPER_CLIP_MAP: Record<string, string> = {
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
  };
  const parseCanonicalSlot = (raw: unknown): CanonicalSlotKey | null => {
    if (
      raw === 'player' ||
      raw === 'blaster' ||
      raw === 'cantina' ||
      raw === 'mos_eisley_pack' ||
      raw === 'mos_eisley_buildings'
    ) {
      return raw;
    }
    return null;
  };
  const getMosEisleyPackFiles = (): string[] => {
    ensureModelsDir();
    return fs
      .readdirSync(modelsDir)
      .filter(
        (f) =>
          isModelExt(f) &&
          (f === CANONICAL_MODEL_TARGETS.mos_eisley_pack.filename || f.startsWith('mos_eisley_pack_'))
      )
      .sort();
  };
  const getMosEisleyBuildingsFiles = (): string[] => {
    ensureModelsDir();
    return fs
      .readdirSync(modelsDir)
      .filter(
        (f) =>
          isModelExt(f) &&
          (f === CANONICAL_MODEL_TARGETS.mos_eisley_buildings.filename ||
            f.startsWith('mos_eisley_bldg_'))
      )
      .sort();
  };
  const getDiskDefaultStatus = (): {
    player: boolean;
    blaster: boolean;
    cantina: boolean;
    mosEisleyPack: boolean;
    mosEisleyPackFiles: string[];
    mosEisleyBuildings: boolean;
    mosEisleyBuildingsFiles: string[];
  } => {
    ensureModelsDir();
    const mosEisleyPackFiles = getMosEisleyPackFiles();
    const mosEisleyBuildingsFiles = getMosEisleyBuildingsFiles();
    return {
      player: fs.existsSync(path.join(modelsDir, CANONICAL_MODEL_TARGETS.player.filename)),
      blaster: fs.existsSync(path.join(modelsDir, CANONICAL_MODEL_TARGETS.blaster.filename)),
      cantina: fs.existsSync(path.join(modelsDir, CANONICAL_MODEL_TARGETS.cantina.filename)),
      mosEisleyPack: mosEisleyPackFiles.length > 0,
      mosEisleyPackFiles,
      mosEisleyBuildings: mosEisleyBuildingsFiles.length > 0,
      mosEisleyBuildingsFiles,
    };
  };

  const commitUploadedModel = (
    metaIn: Record<string, unknown>,
    detectedExt: '.glb' | '.fbx',
    isGlb: boolean,
    sizeBytes: number,
    writeDestFile: (destPath: string) => void
  ) => {
    ensureModelsDir();
    const canonicalSlot = parseCanonicalSlot(metaIn.canonicalSlot);
    if (canonicalSlot && !isGlb) {
      throw new Error('Permanent default slots require a valid .glb binary file.');
    }
    const isMosEisleyPackMember = metaIn.packGroup === 'mos_eisley_pack';
    const isMosEisleyBuildingMember = metaIn.packGroup === 'mos_eisley_buildings';
    const isAnyPackMember = isMosEisleyPackMember || isMosEisleyBuildingMember;
    const canonical = canonicalSlot ? CANONICAL_MODEL_TARGETS[canonicalSlot] : null;
    const requestedName = typeof metaIn.filename === 'string' ? metaIn.filename : `model${detectedExt}`;
    let filename = canonical
      ? canonical.filename
      : safeModelFilename(requestedName, detectedExt);
    if (!canonical && isMosEisleyPackMember && !filename.startsWith('mos_eisley_pack_')) {
      const stem = filename.replace(/\.(glb|fbx)$/i, '').slice(0, 48);
      const ext = /\.fbx$/i.test(filename) ? '.fbx' : '.glb';
      filename = `mos_eisley_pack_${stem}${ext}`;
    } else if (!canonical && isMosEisleyBuildingMember && !filename.startsWith('mos_eisley_bldg_')) {
      const stem = filename.replace(/\.(glb|fbx)$/i, '').slice(0, 48);
      const ext = /\.fbx$/i.test(filename) ? '.fbx' : '.glb';
      filename = `mos_eisley_bldg_${stem}${ext}`;
    }
    let dest = resolveSafeModelFile(filename);
    if (!dest) {
      throw new Error('Invalid filename.');
    }
    if (!canonical && !isAnyPackMember && fs.existsSync(dest)) {
      const stem = filename.replace(/\.(glb|fbx)$/i, '');
      const ext = /\.fbx$/i.test(filename) ? '.fbx' : '.glb';
      filename = `${stem}_${Date.now().toString(36).slice(-4)}${ext}`;
      dest = resolveSafeModelFile(filename)!;
    }
    // Read manifest BEFORE placing file so auto-discovery doesn't insert a duplicate stub
    const manifest = readDiskManifest();
    writeDestFile(dest);

    const allowedCats = ['character', 'prop', 'building', 'animation'] as const;
    const cat = canonical
      ? canonical.category
      : typeof metaIn.category === 'string' && (allowedCats as readonly string[]).includes(metaIn.category)
      ? (metaIn.category as 'character' | 'prop' | 'building' | 'animation')
      : isGlb
      ? 'character'
      : 'animation';

    const dimsRaw = Array.isArray(metaIn.dimensions) ? metaIn.dimensions : [1, 1, 1];
    const stemName = filename.replace(/\.(glb|fbx)$/i, '');
    const asset = {
      id: canonical ? canonical.id : `model_${stemName}`,
      name: canonical
        ? canonical.defaultName
        : typeof metaIn.name === 'string' && metaIn.name.trim()
        ? metaIn.name.trim().slice(0, 80)
        : stemName,
      category: cat,
      format: (isGlb ? 'glb' : 'fbx') as 'glb' | 'fbx',
      source: 'bundled' as const,
      url: `./models/${filename}`,
      filename,
      sizeBytes,
      addedAt: Date.now(),
      triangles: typeof metaIn.triangles === 'number' && Number.isFinite(metaIn.triangles) ? Math.max(0, Math.round(metaIn.triangles)) : 0,
      dimensions: [
        Number(dimsRaw[0]) || 1,
        Number(dimsRaw[1]) || 1,
        Number(dimsRaw[2]) || 1,
      ] as [number, number, number],
      boneNames: Array.isArray(metaIn.boneNames) ? metaIn.boneNames.filter((b): b is string => typeof b === 'string').slice(0, 200) : [],
      clipNames: Array.isArray(metaIn.clipNames) ? metaIn.clipNames.filter((c): c is string => typeof c === 'string').slice(0, 64) : [],
    };
    manifest.assets = manifest.assets.filter(
      (a) => a.id !== asset.id && path.basename(a.filename || a.url || '') !== filename
    );
    manifest.assets.unshift(asset);

    if (canonicalSlot === 'player') {
      const hasDefaultPack = asset.clipNames.some((c) => c.toLowerCase() === 'pack idle');
      const prevSlot =
        manifest.slots.player && typeof manifest.slots.player === 'object'
          ? (manifest.slots.player as Record<string, unknown>)
          : {};
      const nextClipMap = hasDefaultPack
        ? { ...DEFAULT_STORMTROOPER_CLIP_MAP }
        : prevSlot.assetId === asset.id && prevSlot.clipMap && typeof prevSlot.clipMap === 'object'
        ? (prevSlot.clipMap as Record<string, string>)
        : {};
      manifest.slots.player = {
        assetId: asset.id,
        scale: typeof prevSlot.scale === 'number' && Number.isFinite(prevSlot.scale) ? prevSlot.scale : 1,
        yOffset: typeof prevSlot.yOffset === 'number' && Number.isFinite(prevSlot.yOffset) ? prevSlot.yOffset : 0,
        yawOffsetDeg:
          typeof prevSlot.yawOffsetDeg === 'number' && Number.isFinite(prevSlot.yawOffsetDeg)
            ? prevSlot.yawOffsetDeg
            : 0,
        clipMap: nextClipMap,
      };
    } else if (canonicalSlot === 'cantina') {
      const hasCantinaPlacement = manifest.placements.some(
        (p) =>
          p.id === 'place_default_mos_eisley_cantina' ||
          p.assetId === CANONICAL_MODEL_TARGETS.cantina.id
      );
      if (!hasCantinaPlacement) {
        manifest.placements.push({
          id: 'place_default_mos_eisley_cantina',
          assetId: CANONICAL_MODEL_TARGETS.cantina.id,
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
        });
      }
    }

    writeDiskManifest(manifest, filename);
    return { asset, manifest, diskStatus: getDiskDefaultStatus() };
  };

  interface ChunkedUploadSession {
    tmpPath: string;
    metaIn: Record<string, unknown>;
    expectedSize: number;
    receivedBytes: number;
    isGlb: boolean;
    detectedExt: '.glb' | '.fbx';
    updatedAt: number;
  }
  const activeChunkUploads = new Map<string, ChunkedUploadSession>();
  const cleanupStaleChunkUploads = () => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    activeChunkUploads.forEach((sess, id) => {
      if (sess.updatedAt < cutoff) {
        try {
          if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
        } catch {
          // ignore
        }
        activeChunkUploads.delete(id);
      }
    });
    if (fs.existsSync(modelsDir)) {
      for (const f of fs.readdirSync(modelsDir)) {
        if (!f.startsWith('.tmp_upload_')) continue;
        const p = path.join(modelsDir, f);
        try {
          if (fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p);
        } catch {
          // ignore
        }
      }
    }
  };

  // Serve permanent project models + Three.js Draco glTF decoders cleanly in both dev and production
  app.use('/models', express.static(modelsDir));
  app.use('/models', (req, res) => {
    res.status(404).json({ error: `Model file not found: /models${req.path}` });
  });
  const dracoGltfDir = path.resolve(__dirname, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
  if (fs.existsSync(dracoGltfDir)) {
    app.use('/draco', express.static(dracoGltfDir));
  }

  app.get('/api/models', (_req, res) => {
    try {
      res.json({ ...readDiskManifest(), diskStatus: getDiskDefaultStatus() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read models manifest.' });
    }
  });

  app.post('/api/models/upload/init', (req, res) => {
    try {
      cleanupStaleChunkUploads();
      ensureModelsDir();
      const body = (req.body ?? {}) as { totalSize?: number; meta?: Record<string, unknown> };
      const totalSize = Number(body.totalSize || 0);
      if (!Number.isFinite(totalSize) || totalSize < 16) {
        res.status(400).json({ error: 'Empty or truncated 3D model file.' });
        return;
      }
      const uploadId = crypto.randomUUID();
      const tmpPath = path.join(modelsDir, `.tmp_upload_${uploadId}`);
      fs.writeFileSync(tmpPath, Buffer.alloc(0));
      activeChunkUploads.set(uploadId, {
        tmpPath,
        metaIn: body.meta && typeof body.meta === 'object' ? body.meta : {},
        expectedSize: totalSize,
        receivedBytes: 0,
        isGlb: true,
        detectedExt: '.glb',
        updatedAt: Date.now(),
      });
      res.json({ ok: true, uploadId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to initialize model upload.' });
    }
  });

  app.post(
    '/api/models/upload/chunk/:uploadId',
    express.raw({ type: ['application/octet-stream', 'model/gltf-binary', 'application/x-fbx'], limit: '16mb' }),
    (req, res) => {
      const uploadId = String(req.params.uploadId || '');
      const sess = activeChunkUploads.get(uploadId);
      if (!sess) {
        res.status(404).json({ error: 'Upload session not found or expired.' });
        return;
      }
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length === 0) {
          res.status(400).json({ error: 'Empty upload chunk.' });
          return;
        }
        if (sess.receivedBytes === 0) {
          const magic = detectModelMagic(buf);
          if (!magic.ok) {
            try {
              if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
            } catch {
              // ignore
            }
            activeChunkUploads.delete(uploadId);
            res.status(400).json({ error: 'Unsupported 3D file (must be a valid .glb or .fbx binary/ASCII file).' });
            return;
          }
          sess.isGlb = magic.isGlb;
          sess.detectedExt = magic.detectedExt;
        }
        fs.appendFileSync(sess.tmpPath, buf);
        sess.receivedBytes += buf.length;
        sess.updatedAt = Date.now();
        res.json({ ok: true, receivedBytes: sess.receivedBytes });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to write upload chunk.' });
      }
    }
  );

  app.post('/api/models/upload/complete/:uploadId', (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeChunkUploads.get(uploadId);
    if (!sess) {
      res.status(404).json({ error: 'Upload session not found or expired.' });
      return;
    }
    try {
      if (!fs.existsSync(sess.tmpPath)) {
        activeChunkUploads.delete(uploadId);
        res.status(400).json({ error: 'Uploaded temp file missing.' });
        return;
      }
      const stat = fs.statSync(sess.tmpPath);
      if (stat.size < 16 || stat.size !== sess.expectedSize) {
        fs.unlinkSync(sess.tmpPath);
        activeChunkUploads.delete(uploadId);
        res.status(400).json({
          error: `Upload size mismatch (${stat.size} of ${sess.expectedSize} bytes received).`,
        });
        return;
      }
      const result = commitUploadedModel(sess.metaIn, sess.detectedExt, sess.isGlb, stat.size, (destPath) => {
        fs.renameSync(sess.tmpPath, destPath);
      });
      activeChunkUploads.delete(uploadId);
      res.json({ ok: true, ...result });
    } catch (err) {
      try {
        if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
      } catch {
        // ignore
      }
      activeChunkUploads.delete(uploadId);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to finalize 3D model upload.' });
    }
  });

  app.delete('/api/models/upload/chunk/:uploadId', (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeChunkUploads.get(uploadId);
    if (sess) {
      try {
        if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
      } catch {
        // ignore
      }
      activeChunkUploads.delete(uploadId);
    }
    res.json({ ok: true });
  });

  app.post(
    '/api/models/upload',
    express.raw({ type: ['application/octet-stream', 'model/gltf-binary', 'application/x-fbx'], limit: '2gb' }),
    (req, res) => {
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const magic = detectModelMagic(buf);
        if (buf.length < 16) {
          res.status(400).json({ error: 'Empty or truncated 3D model file.' });
          return;
        }
        if (!magic.ok) {
          res.status(400).json({ error: 'Unsupported 3D file (must be a valid .glb or .fbx binary/ASCII file).' });
          return;
        }
        const rawHeader = typeof req.headers['x-model-meta'] === 'string' ? req.headers['x-model-meta'] : '{}';
        let metaIn: Record<string, unknown> = {};
        try {
          metaIn = JSON.parse(decodeURIComponent(rawHeader)) as Record<string, unknown>;
        } catch {
          metaIn = {};
        }
        const result = commitUploadedModel(metaIn, magic.detectedExt, magic.isGlb, buf.length, (destPath) => {
          fs.writeFileSync(destPath, buf);
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save 3D model file.' });
      }
    }
  );

  app.patch('/api/models/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      const allowedCats = ['character', 'prop', 'building', 'animation'] as const;
      const cat = req.body?.category;
      if (typeof cat !== 'string' || !(allowedCats as readonly string[]).includes(cat)) {
        res.status(400).json({ error: 'Invalid category.' });
        return;
      }
      const manifest = readDiskManifest();
      const target = manifest.assets.find((a) => a.id === id);
      if (!target) {
        res.status(404).json({ error: 'Model not found.' });
        return;
      }
      target.category = cat as 'character' | 'prop' | 'building' | 'animation';
      writeDiskManifest(manifest);
      res.json({ ok: true, asset: target });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update model.' });
    }
  });

  app.delete('/api/models/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      const manifest = readDiskManifest();
      const idx = manifest.assets.findIndex((a) => a.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Model not found.' });
        return;
      }
      const removed = manifest.assets[idx];
      const filePath = resolveSafeModelFile(removed.filename || removed.url || '');
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (filePath) {
        const distFile = path.join(distModelsDir, path.basename(filePath));
        if (fs.existsSync(distFile)) {
          try {
            fs.unlinkSync(distFile);
          } catch {
            // ignore
          }
        }
      }
      manifest.assets.splice(idx, 1);
      for (const slotKey of Object.keys(manifest.slots)) {
        const s = manifest.slots[slotKey] as { assetId?: string; clipMap?: Record<string, string> } | undefined;
        if (s?.assetId === id) {
          delete manifest.slots[slotKey];
        } else if (s?.clipMap && typeof s.clipMap === 'object') {
          for (const roleKey of Object.keys(s.clipMap)) {
            const val = s.clipMap[roleKey];
            if (typeof val === 'string' && (val === `ext:${id}` || val.startsWith(`ext:${id}::`))) {
              delete s.clipMap[roleKey];
            }
          }
        }
      }
      manifest.placements = manifest.placements.filter((p) => (p as { assetId?: string }).assetId !== id);
      writeDiskManifest(manifest);
      res.json({ ok: true, manifest, diskStatus: getDiskDefaultStatus() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete model.' });
    }
  });

  app.put('/api/models/manifest', (req, res) => {
    try {
      const manifest = readDiskManifest();
      if (req.body?.slots && typeof req.body.slots === 'object' && !Array.isArray(req.body.slots)) {
        manifest.slots = req.body.slots as Record<string, unknown>;
      }
      if (Array.isArray(req.body?.placements)) {
        manifest.placements = req.body.placements as Array<Record<string, unknown>>;
      }
      writeDiskManifest(manifest);
      res.json({ ok: true, manifest });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save manifest.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    const playerId = crypto.randomUUID().slice(0, 12);
    socketsByPlayer.set(playerId, ws);

    ws.on('message', (rawBuf) => {
      let msg: ClientMessage | null = null;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientMessage;
      } catch {
        deliverToPlayer(playerId, { type: 'room:error', message: 'Invalid JSON payload.' });
        return;
      }
      handleClientMessage(playerId, msg);
    });

    ws.on('close', () => {
      handleDisconnect(playerId);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[OuterRimServer] Listening on http://0.0.0.0:${PORT} (WebSocket /ws + HTTP /api/mp fallback)`);
  });
}

startServer().catch((err) => {
  console.error('[OuterRimServer] Fatal error:', err);
  process.exit(1);
});
