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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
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
