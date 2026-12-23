import { DEFAULT_CLASS_ID, getClassDef, isValidClassId, type ClassId } from './classes.ts';
import { sanitizeCompanionDroid, type CompanionDroidConfig } from './droids.ts';
import {
  SEAT_CAPACITY_PER_SECTION,
  isValidSeatId,
  pickAvailableSeatSlot,
  type SeatSlotIndex,
} from './seats.ts';
import {
  ServerRoomSimulation,
  type ServerActiveBet,
  type ServerBetSettlement,
  type ServerRaceSnapshotDTO,
} from './serverRaceSim.ts';
import {
  ServerDroidPitSimulation,
  type ServerDroidPitActiveBet,
  type ServerDroidPitSettlement,
  type ServerDroidPitSnapshotDTO,
} from './serverDroidPitSim.ts';
import {
  SabaccTableEngine,
  VALID_SABACC_TABLE_IDS,
  isValidSabaccTableId,
  type SabaccActionKind,
  type SabaccPayoutEvent,
  type SabaccTableDTO,
  type SabaccTableEvent,
  type SabaccTableId,
} from './sabaccEngine.ts';
import { getMaxTradeableQty } from './items.ts';
import {
  EMOTE_DEFS,
  isValidChatChannel,
  isValidEmoteId,
  sanitizeChatText,
  type ChatChannel,
  type ChatMessagePayload,
  type EmoteEventPayload,
  type EmoteId,
  type TradeCommittedPayload,
  type TradeItemEntry,
  type TradeParticipantOffer,
  type TradeSessionDTO,
} from './socialTypes.ts';
import {
  CombatSimulation,
  type CombatPlayerProxy,
} from './combatEngine.ts';
import type {
  CombatAoeBurstEvent,
  CombatCrateBrokenEvent,
  CombatDamageEvent,
  CombatEnemyDefeatedEvent,
  CombatLootClaimedEvent,
  CombatRevivedEvent,
  CombatSnapshotDTO,
  EnemyShotEvent,
} from './combatTypes.ts';

import type { PublishedHouseLayout } from './playerHousing.ts';

export type SyncZoneId = 'cantina' | 'spaceport' | 'jundland' | 'mos_espa' | 'casino' | 'jabbas_palace' | 'player_house';
export type PartyQuestKey = 'bounty' | 'droid';

const VALID_ZONES = new Set<SyncZoneId>(['cantina', 'spaceport', 'jundland', 'mos_espa', 'casino', 'jabbas_palace', 'player_house']);

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const MAX_PLAYERS_PER_ROOM = 12;
export const SERVER_HOST_ID = 'SERVER';
export const EMPTY_ROOM_TTL_MS = 120_000;

export function isValidZoneId(zone: unknown): zone is SyncZoneId {
  return typeof zone === 'string' && VALID_ZONES.has(zone as SyncZoneId);
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function isValidRoomCode(raw: string): boolean {
  const norm = normalizeRoomCode(raw);
  return norm.length >= 4 && norm.length <= 8;
}

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Spacer';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Spacer';
}

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export interface RemotePlayerState {
  id: string;
  name: string;
  classId: ClassId;
  zone: SyncZoneId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  sprinting: boolean;
  gunDrawn: boolean;
  hp: number;
  maxHp: number;
  downed?: boolean;
  seatId?: string | null;
  seatSlot?: SeatSlotIndex | null;
  partyId?: string | null;
  companion?: CompanionDroidConfig | null;
  credits?: number;
  questStage?: number;
  activeEmote?: EmoteId | null;
  emoteStartedAt?: number;
  emoteUntil?: number;
  vehicleMounted?: boolean;
  vehicleKind?: 'landspeeder' | 'swoop' | null;
  updatedAt: number;
}

export interface ShotEventPayload {
  playerId: string;
  zone: SyncZoneId;
  origin: [number, number, number];
  dir: [number, number, number];
  colorHex: number;
}

export type ClientMessage =
  | {
      type: 'room:join';
      roomCode: string;
      player: {
        name: string;
        classId: ClassId;
        zone: SyncZoneId;
        x: number;
        y: number;
        z: number;
        yaw: number;
        hp: number;
        maxHp: number;
        credits?: number;
        questStage?: number;
      };
    }
  | {
      type: 'player:update';
      state: {
        name?: string;
        classId?: ClassId;
        zone?: SyncZoneId;
        x?: number;
        y?: number;
        z?: number;
        yaw?: number;
        moving?: boolean;
        sprinting?: boolean;
        gunDrawn?: boolean;
        hp?: number;
        maxHp?: number;
        downed?: boolean;
        companion?: CompanionDroidConfig | null;
        credits?: number;
        questStage?: number;
        vehicleMounted?: boolean;
        vehicleKind?: 'landspeeder' | 'swoop' | null;
      };
    }
  | {
      type: 'seat:claim';
      seatId: string;
    }
  | {
      type: 'seat:release';
    }
  | {
      type: 'party:invite';
      targetId: string;
    }
  | {
      type: 'party:respond';
      fromId: string;
      accept: boolean;
    }
  | {
      type: 'party:leave';
    }
  | {
      type: 'party:missionProgress';
      questKey: PartyQuestKey;
      stage: number;
      rewardCredits?: number;
    }
  | {
      type: 'player:shot';
      zone: SyncZoneId;
      origin: [number, number, number];
      dir: [number, number, number];
      colorHex?: number;
    }
  | {
      type: 'race:bet';
      racerId: string;
      amount: number;
    }
  | {
      type: 'race:cancelBet';
    }
  | {
      type: 'race:start';
    }
  | {
      type: 'droidPit:bet';
      fighterId: string;
      amount: number;
    }
  | {
      type: 'droidPit:cancelBet';
    }
  | {
      type: 'droidPit:start';
    }
  | {
      type: 'sabacc:join';
      tableId: string;
      stake?: number;
    }
  | {
      type: 'sabacc:leave';
    }
  | {
      type: 'sabacc:setStake';
      stake: number;
    }
  | {
      type: 'sabacc:ready';
      ready: boolean;
    }
  | {
      type: 'sabacc:deal';
      stake?: number;
    }
  | {
      type: 'sabacc:action';
      action: SabaccActionKind;
      cardIndex?: number;
      amount?: number;
    }
  | {
      type: 'sabacc:nextHand';
    }
  | {
      type: 'chat:send';
      channel: ChatChannel;
      text: string;
    }
  | {
      type: 'player:emote';
      emoteId: EmoteId;
    }
  | {
      type: 'trade:request';
      targetId: string;
      credits: number;
      items: TradeItemEntry[];
    }
  | {
      type: 'trade:respond';
      tradeId: string;
      accept: boolean;
      credits?: number;
      items?: TradeItemEntry[];
    }
  | {
      type: 'trade:updateOffer';
      tradeId: string;
      credits: number;
      items: TradeItemEntry[];
    }
  | {
      type: 'trade:setLocked';
      tradeId: string;
      locked: boolean;
    }
  | {
      type: 'trade:confirm';
      tradeId: string;
    }
  | {
      type: 'trade:cancel';
      tradeId: string;
    }
  | {
      type: 'combat:hitEnemy';
      enemyId: string;
      damage: number;
      hitPos?: [number, number, number];
    }
  | {
      type: 'combat:hitCrate';
      crateId: string;
      damage: number;
    }
  | {
      type: 'combat:claimLoot';
      dropId: string;
    }
  | {
      type: 'combat:revive';
      targetId: string;
    }
  | {
      type: 'house:publishLayout';
      layout: PublishedHouseLayout;
    }
  | { type: 'room:leave' }
  | { type: 'ping'; ts: number };

export type ServerMessage =
  | {
      type: 'room:init';
      roomCode: string;
      selfId: string;
      players: RemotePlayerState[];
      hostId: string;
      dayTime: number;
      raceSnapshot: ServerRaceSnapshotDTO;
      droidPitSnapshot?: ServerDroidPitSnapshotDTO;
      sabaccOccupancy?: Record<string, number>;
      recentChat?: ChatMessagePayload[];
      combatSnapshot?: CombatSnapshotDTO;
      houseLayouts?: PublishedHouseLayout[];
    }
  | {
      type: 'player:joined';
      roomCode: string;
      player: RemotePlayerState;
    }
  | {
      type: 'player:updated';
      roomCode: string;
      player: RemotePlayerState;
    }
  | {
      type: 'player:left';
      roomCode: string;
      playerId: string;
      hostId: string;
    }
  | {
      type: 'player:shot';
      roomCode: string;
      shot: ShotEventPayload;
    }
  | {
      type: 'seat:result';
      ok: boolean;
      seatId: string;
      seatSlot?: SeatSlotIndex;
      message?: string;
    }
  | {
      type: 'race:sync';
      roomCode: string;
      snapshot: ServerRaceSnapshotDTO;
    }
  | {
      type: 'race:betResult';
      ok: boolean;
      bet?: Omit<ServerActiveBet, 'playerId'>;
      message?: string;
    }
  | {
      type: 'race:cancelResult';
      ok: boolean;
      refundAmount?: number;
      message?: string;
    }
  | {
      type: 'race:betSettled';
      settlement: ServerBetSettlement;
    }
  | {
      type: 'droidPit:sync';
      roomCode: string;
      snapshot: ServerDroidPitSnapshotDTO;
    }
  | {
      type: 'droidPit:betResult';
      ok: boolean;
      bet?: Omit<ServerDroidPitActiveBet, 'playerId'>;
      message?: string;
    }
  | {
      type: 'droidPit:cancelResult';
      ok: boolean;
      refundAmount?: number;
      message?: string;
    }
  | {
      type: 'droidPit:betSettled';
      settlement: ServerDroidPitSettlement;
    }
  | {
      type: 'sabacc:sync';
      table: SabaccTableDTO;
    }
  | {
      type: 'sabacc:occupancy';
      counts: Record<string, number>;
    }
  | {
      type: 'sabacc:event';
      event: SabaccTableEvent;
    }
  | {
      type: 'sabacc:payout';
      payout: SabaccPayoutEvent;
    }
  | {
      type: 'party:invited';
      fromId: string;
      fromName: string;
    }
  | {
      type: 'party:updated';
      partyId: string | null;
      memberIds: string[];
    }
  | {
      type: 'party:missionCredit';
      questKey: PartyQuestKey;
      stage: number;
      byName: string;
      rewardCredits: number;
    }
  | {
      type: 'party:error';
      message: string;
    }
  | {
      type: 'chat:message';
      roomCode: string;
      message: ChatMessagePayload;
    }
  | {
      type: 'chat:error';
      message: string;
    }
  | {
      type: 'player:emoted';
      roomCode: string;
      event: EmoteEventPayload;
    }
  | {
      type: 'trade:invited';
      tradeId: string;
      fromId: string;
      fromName: string;
    }
  | {
      type: 'trade:sync';
      session: TradeSessionDTO;
    }
  | {
      type: 'trade:committed';
      payload: TradeCommittedPayload;
    }
  | {
      type: 'trade:closed';
      tradeId: string;
      reason: string;
    }
  | {
      type: 'trade:error';
      message: string;
    }
  | {
      type: 'combat:sync';
      roomCode: string;
      snapshot: CombatSnapshotDTO;
    }
  | {
      type: 'combat:damage';
      roomCode: string;
      event: CombatDamageEvent;
    }
  | {
      type: 'combat:enemyShot';
      roomCode: string;
      shot: EnemyShotEvent;
    }
  | {
      type: 'combat:aoeBurst';
      roomCode: string;
      burst: CombatAoeBurstEvent;
    }
  | {
      type: 'combat:enemyDefeated';
      roomCode: string;
      event: CombatEnemyDefeatedEvent;
    }
  | {
      type: 'combat:crateBroken';
      roomCode: string;
      event: CombatCrateBrokenEvent;
    }
  | {
      type: 'combat:lootClaimed';
      event: CombatLootClaimedEvent;
    }
  | {
      type: 'combat:revived';
      roomCode: string;
      event: CombatRevivedEvent;
    }
  | {
      type: 'combat:bossRespawned';
      roomCode: string;
    }
  | {
      type: 'combat:error';
      message: string;
    }
  | {
      type: 'house:layoutUpdated';
      roomCode: string;
      layout: PublishedHouseLayout;
    }
  | {
      type: 'house:removed';
      roomCode: string;
      ownerId: string;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | { type: 'pong'; ts: number };

export interface SabaccDispatchBundle {
  roomCode: string;
  tableId: SabaccTableId;
  recipientIds: string[];
  dtoFor: (viewerId: string) => SabaccTableDTO;
  payouts: SabaccPayoutEvent[];
  events: SabaccTableEvent[];
  occupancy: Record<string, number>;
  error?: { playerId: string; message: string };
}

interface TradeHoldings {
  credits: number;
  items: Record<string, number>;
}

interface InternalTradeSession {
  tradeId: string;
  roomCode: string;
  status: 'pending' | 'active';
  initiatorId: string;
  targetId: string;
  a: TradeParticipantOffer;
  b: TradeParticipantOffer;
  holdings: Record<string, TradeHoldings>;
  updatedAt: number;
}

interface RoomRecord {
  code: string;
  hostId: string;
  players: Map<string, RemotePlayerState>;
  createdAt: number;
  emptyAt: number | null;
  sim: ServerRoomSimulation;
  droidPit: ServerDroidPitSimulation;
  combat: CombatSimulation;
  sabaccTables: Map<SabaccTableId, SabaccTableEngine>;
  playerToSabaccTable: Map<string, SabaccTableId>;
  recentChat: ChatMessagePayload[];
  lastChatByPlayer: Map<string, number>;
  trades: Map<string, InternalTradeSession>;
  playerToTrade: Map<string, string>;
  houses: Map<string, PublishedHouseLayout>;
}

/**
 * Pure room-isolated multiplayer state registry (source of truth for server.ts).
 */
export class RoomRegistry {
  private rooms = new Map<string, RoomRecord>();
  private playerToRoom = new Map<string, string>();

  public joinRoom(
    playerId: string,
    rawRoomCode: string,
    initial: Partial<Omit<RemotePlayerState, 'id' | 'updatedAt'>>,
    now = Date.now()
  ):
    | {
        ok: true;
        roomCode: string;
        hostId: string;
        dayTime: number;
        raceSnapshot: ServerRaceSnapshotDTO;
        droidPitSnapshot?: ServerDroidPitSnapshotDTO;
      sabaccOccupancy?: Record<string, number>;
      recentChat?: ChatMessagePayload[];
      combatSnapshot?: CombatSnapshotDTO;
      houseLayouts?: PublishedHouseLayout[];
      player: RemotePlayerState;
      snapshot: RemotePlayerState[];
      leftRoom?: { roomCode: string; hostId: string };
    }
  | { ok: false; message: string } {
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (!isValidRoomCode(roomCode)) {
      return { ok: false, message: 'Room code must be 4-8 letters or numbers.' };
    }

    // Leave any previous room first (idempotent room switching)
    let leftRoom: { roomCode: string; hostId: string } | undefined;
    const prevCode = this.playerToRoom.get(playerId);
    if (prevCode && prevCode !== roomCode) {
      const removed = this.leaveRoom(playerId, now);
      if (removed) {
        leftRoom = { roomCode: removed.roomCode, hostId: removed.hostId };
      }
    }

    let room = this.rooms.get(roomCode);
    if (!room) {
      const sabaccTables = new Map<SabaccTableId, SabaccTableEngine>();
      for (const tid of VALID_SABACC_TABLE_IDS) {
        sabaccTables.set(tid, new SabaccTableEngine(tid));
      }
      room = {
        code: roomCode,
        hostId: SERVER_HOST_ID,
        players: new Map(),
        createdAt: now,
        emptyAt: null,
        sim: new ServerRoomSimulation(),
        droidPit: new ServerDroidPitSimulation(),
        combat: new CombatSimulation(),
        sabaccTables,
        playerToSabaccTable: new Map(),
        recentChat: [],
        lastChatByPlayer: new Map(),
        trades: new Map(),
        playerToTrade: new Map(),
        houses: new Map(),
      };
      this.rooms.set(roomCode, room);
    } else if (!room.players.has(playerId) && room.players.size >= MAX_PLAYERS_PER_ROOM) {
      return { ok: false, message: `Room ${roomCode} is full (${MAX_PLAYERS_PER_ROOM} players max).` };
    }

    const classId: ClassId = isValidClassId(initial.classId) ? initial.classId : DEFAULT_CLASS_ID;
    const cls = getClassDef(classId);
    const maxHp = Math.round(clampFinite(initial.maxHp, cls.baseMaxHp, 1, 500));
    const player: RemotePlayerState = {
      id: playerId,
      name: sanitizeDisplayName(initial.name),
      classId,
      zone: isValidZoneId(initial.zone) ? initial.zone : 'cantina',
      x: clampFinite(initial.x, 0, -600, 600),
      y: clampFinite(initial.y, 0, -50, 200),
      z: clampFinite(initial.z, 5.5, -600, 600),
      yaw: clampFinite(initial.yaw, Math.PI, -Math.PI * 4, Math.PI * 4),
      moving: Boolean(initial.moving),
      sprinting: Boolean(initial.sprinting),
      gunDrawn: Boolean(initial.gunDrawn),
      hp: Math.round(clampFinite(initial.hp, maxHp, 0, maxHp)),
      maxHp,
      downed: Boolean(initial.downed),
      seatId: null,
      seatSlot: null,
      partyId: null,
      companion: sanitizeCompanionDroid(initial.companion),
      credits: Math.round(clampFinite(initial.credits, 0, 0, 100_000_000)),
      questStage: Math.round(clampFinite(initial.questStage, 0, 0, 10)),
      activeEmote: null,
      emoteStartedAt: 0,
      emoteUntil: 0,
      updatedAt: now,
    };

    room.players.set(playerId, player);
    room.emptyAt = null;
    room.hostId = SERVER_HOST_ID;
    this.playerToRoom.set(playerId, roomCode);

    const raceSnapshot = room.sim.getSnapshot();
    const droidPitSnapshot = room.droidPit.getSnapshot();
    const recentChat = room.recentChat.filter(
      (m) => m.channel === 'room' || (m.channel === 'zone' && m.zone === player.zone)
    );
    return {
      ok: true,
      roomCode,
      hostId: SERVER_HOST_ID,
      dayTime: raceSnapshot.dayTime,
      raceSnapshot,
      droidPitSnapshot,
      sabaccOccupancy: this.getSabaccOccupancy(room),
      recentChat,
      combatSnapshot: room.combat.getSnapshot(now),
      houseLayouts: Array.from(room.houses.values()),
      player: { ...player },
      snapshot: Array.from(room.players.values(), (p) => ({ ...p })),
      leftRoom,
    };
  }

  private getSabaccOccupancy(room: RoomRecord): Record<string, number> {
    const counts: Record<string, number> = {};
    room.sabaccTables.forEach((engine, tid) => {
      counts[tid] = engine.getHumanCount();
    });
    return counts;
  }

  private makeSabaccBundle(
    room: RoomRecord,
    table: SabaccTableEngine,
    out: {
      payouts: SabaccPayoutEvent[];
      events: SabaccTableEvent[];
      error?: { playerId: string; message: string };
    }
  ): SabaccDispatchBundle {
    return {
      roomCode: room.code,
      tableId: table.config.id,
      recipientIds: table.getOccupiedPlayerIds(),
      dtoFor: (viewerId: string) => table.getDTOForViewer(viewerId),
      payouts: out.payouts,
      events: out.events,
      occupancy: this.getSabaccOccupancy(room),
      error: out.error,
    };
  }

  public getSabaccOccupancyByCode(rawRoomCode: string): Record<string, number> {
    const room = this.rooms.get(normalizeRoomCode(rawRoomCode));
    if (!room) return {};
    return this.getSabaccOccupancy(room);
  }

  public joinSabaccTable(
    playerId: string,
    rawTableId: string,
    preferredStake?: number
  ): SabaccDispatchBundle[] {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return [];
    const room = this.rooms.get(roomCode);
    const player = room?.players.get(playerId);
    if (!room || !player) return [];

    const tableId: SabaccTableId = isValidSabaccTableId(rawTableId) ? rawTableId : 'sabacc_center';
    const bundles: SabaccDispatchBundle[] = [];

    // Leave any previous Sabacc table first
    const prevTableId = room.playerToSabaccTable.get(playerId);
    if (prevTableId && prevTableId !== tableId) {
      const prevTable = room.sabaccTables.get(prevTableId);
      if (prevTable) {
        const leaveOut = prevTable.leave(playerId);
        room.playerToSabaccTable.delete(playerId);
        if (leaveOut.changed) {
          bundles.push(this.makeSabaccBundle(room, prevTable, leaveOut));
        }
      }
    }

    const table = room.sabaccTables.get(tableId);
    if (!table) return bundles;
    const cls = getClassDef(player.classId);
    const joinOut = table.join(playerId, player.name, cls.boltColorCss, preferredStake);
    if (!joinOut.error) {
      room.playerToSabaccTable.set(playerId, tableId);
    }
    bundles.push(this.makeSabaccBundle(room, table, joinOut));
    return bundles;
  }

  public leaveSabaccTable(playerId: string): SabaccDispatchBundle | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const tableId = room.playerToSabaccTable.get(playerId);
    if (!tableId) return null;
    const table = room.sabaccTables.get(tableId);
    room.playerToSabaccTable.delete(playerId);
    if (!table) return null;
    const out = table.leave(playerId);
    if (!out.changed) return null;
    return this.makeSabaccBundle(room, table, out);
  }

  public sabaccSetStake(playerId: string, stake: number): SabaccDispatchBundle | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const tableId = room?.playerToSabaccTable.get(playerId);
    const table = tableId ? room?.sabaccTables.get(tableId) : undefined;
    if (!room || !table) return null;
    const out = table.setStake(playerId, stake);
    if (!out.changed) return null;
    return this.makeSabaccBundle(room, table, out);
  }

  public sabaccSetReady(playerId: string, ready: boolean): SabaccDispatchBundle | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const tableId = room?.playerToSabaccTable.get(playerId);
    const table = tableId ? room?.sabaccTables.get(tableId) : undefined;
    if (!room || !table) return null;
    const out = table.setReady(playerId, ready);
    if (!out.changed) return null;
    return this.makeSabaccBundle(room, table, out);
  }

  public sabaccDeal(playerId: string, stake?: number): SabaccDispatchBundle | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const tableId = room?.playerToSabaccTable.get(playerId);
    const table = tableId ? room?.sabaccTables.get(tableId) : undefined;
    if (!room || !table) return null;
    const out = table.deal(playerId, stake);
    if (!out.changed && !out.error) return null;
    return this.makeSabaccBundle(room, table, out);
  }

  public sabaccAction(
    playerId: string,
    action: SabaccActionKind,
    opts?: { cardIndex?: number; amount?: number }
  ): SabaccDispatchBundle | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const tableId = room?.playerToSabaccTable.get(playerId);
    const table = tableId ? room?.sabaccTables.get(tableId) : undefined;
    if (!room || !table) return null;
    const out = table.performAction(playerId, action, opts);
    if (!out.changed && !out.error) return null;
    return this.makeSabaccBundle(room, table, out);
  }

  public sabaccNextHand(playerId: string): SabaccDispatchBundle | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const tableId = room?.playerToSabaccTable.get(playerId);
    const table = tableId ? room?.sabaccTables.get(tableId) : undefined;
    if (!room || !table) return null;
    const out = table.nextHand(playerId);
    if (!out.changed) return null;
    return this.makeSabaccBundle(room, table, out);
  }

  public updatePlayer(
    playerId: string,
    patch: Partial<Omit<RemotePlayerState, 'id' | 'updatedAt'>>,
    now = Date.now()
  ): { roomCode: string; player: RemotePlayerState } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const current = room.players.get(playerId);
    if (!current) return null;

    if (patch.name !== undefined) current.name = sanitizeDisplayName(patch.name);
    if (patch.classId !== undefined && isValidClassId(patch.classId)) current.classId = patch.classId;
    if (patch.zone !== undefined && isValidZoneId(patch.zone)) {
      current.zone = patch.zone;
      if (patch.zone !== 'mos_espa') {
        current.seatId = null;
        current.seatSlot = null;
      }
    }
    if (patch.x !== undefined) current.x = clampFinite(patch.x, current.x, -600, 600);
    if (patch.y !== undefined) current.y = clampFinite(patch.y, current.y, -50, 200);
    if (patch.z !== undefined) current.z = clampFinite(patch.z, current.z, -600, 600);
    if (patch.yaw !== undefined) current.yaw = clampFinite(patch.yaw, current.yaw, -Math.PI * 4, Math.PI * 4);
    if (patch.moving !== undefined) current.moving = Boolean(patch.moving);
    if (patch.sprinting !== undefined) current.sprinting = Boolean(patch.sprinting);
    if (patch.gunDrawn !== undefined) current.gunDrawn = Boolean(patch.gunDrawn);
    if (patch.maxHp !== undefined) current.maxHp = Math.round(clampFinite(patch.maxHp, current.maxHp, 1, 500));
    if (patch.hp !== undefined) current.hp = Math.round(clampFinite(patch.hp, current.hp, 0, current.maxHp));
    if (patch.downed !== undefined) current.downed = Boolean(patch.downed);
    if (patch.companion !== undefined) current.companion = sanitizeCompanionDroid(patch.companion);
    if (patch.credits !== undefined) current.credits = Math.round(clampFinite(patch.credits, current.credits ?? 0, 0, 100_000_000));
    if (patch.questStage !== undefined) current.questStage = Math.round(clampFinite(patch.questStage, current.questStage ?? 0, 0, 10));
    if (patch.vehicleMounted !== undefined) current.vehicleMounted = Boolean(patch.vehicleMounted);
    if (patch.vehicleKind !== undefined) current.vehicleKind = patch.vehicleKind;
    if (patch.moving || patch.gunDrawn) {
      current.activeEmote = null;
      current.emoteUntil = 0;
    }
    current.updatedAt = now;

    return { roomCode, player: { ...current } };
  }

  public claimSeat(
    playerId: string,
    rawSeatId: string,
    now = Date.now()
  ):
    | { ok: true; roomCode: string; seatId: string; seatSlot: SeatSlotIndex; player: RemotePlayerState }
    | { ok: false; seatId: string; message: string } {
    const seatId = typeof rawSeatId === 'string' ? rawSeatId : '';
    if (!isValidSeatId(seatId)) {
      return { ok: false, seatId, message: 'Invalid seating section.' };
    }
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) {
      return { ok: false, seatId, message: 'Not connected to a multiplayer room.' };
    }
    const room = this.rooms.get(roomCode);
    const current = room?.players.get(playerId);
    if (!room || !current) {
      return { ok: false, seatId, message: 'Player not found in room.' };
    }

    // Re-claiming the section already held by this player is idempotent
    if (current.seatId === seatId && (current.seatSlot === 0 || current.seatSlot === 1)) {
      current.updatedAt = now;
      return { ok: true, roomCode, seatId, seatSlot: current.seatSlot, player: { ...current } };
    }

    const occupied: SeatSlotIndex[] = [];
    room.players.forEach((other, otherId) => {
      if (otherId === playerId) return;
      if (other.seatId === seatId && (other.seatSlot === 0 || other.seatSlot === 1)) {
        occupied.push(other.seatSlot);
      }
    });

    const slot = pickAvailableSeatSlot(occupied);
    if (slot === null) {
      return {
        ok: false,
        seatId,
        message: `That section is full (${SEAT_CAPACITY_PER_SECTION}/${SEAT_CAPACITY_PER_SECTION} seats taken).`,
      };
    }

    current.zone = 'mos_espa';
    current.seatId = seatId;
    current.seatSlot = slot;
    current.updatedAt = now;
    return { ok: true, roomCode, seatId, seatSlot: slot, player: { ...current } };
  }

  public releaseSeat(
    playerId: string,
    now = Date.now()
  ): { roomCode: string; player: RemotePlayerState } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const current = room?.players.get(playerId);
    if (!room || !current) return null;
    if (!current.seatId && current.seatSlot == null) return null;
    current.seatId = null;
    current.seatSlot = null;
    current.updatedAt = now;
    return { roomCode, player: { ...current } };
  }

  public recordShot(
    playerId: string,
    zone: unknown,
    origin: unknown,
    dir: unknown,
    colorHex?: unknown
  ): { roomCode: string; shot: ShotEventPayload } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const player = room?.players.get(playerId);
    if (!room || !player) return null;
    if (!Array.isArray(origin) || origin.length !== 3 || !Array.isArray(dir) || dir.length !== 3) {
      return null;
    }
    const validZone = isValidZoneId(zone) ? zone : player.zone;
    const cls = getClassDef(player.classId);
    const col = typeof colorHex === 'number' && Number.isFinite(colorHex) ? Math.floor(colorHex) & 0xffffff : cls.boltColorHex;
    const ox = clampFinite(origin[0], player.x, -600, 600);
    const oy = clampFinite(origin[1], player.y + 1.2, -50, 200);
    const oz = clampFinite(origin[2], player.z, -600, 600);
    const dx = clampFinite(dir[0], 0, -10, 10);
    const dy = clampFinite(dir[1], 0, -10, 10);
    const dz = clampFinite(dir[2], 1, -10, 10);
    const mag = Math.hypot(dx, dy, dz) || 1;
    return {
      roomCode,
      shot: {
        playerId,
        zone: validZone,
        origin: [ox, oy, oz],
        dir: [dx / mag, dy / mag, dz / mag],
        colorHex: col,
      },
    };
  }

  public inviteToParty(
    fromId: string,
    targetId: string
  ):
    | { ok: true; roomCode: string; fromId: string; fromName: string; targetId: string }
    | { ok: false; message: string } {
    if (fromId === targetId) {
      return { ok: false, message: 'You cannot invite yourself to a party.' };
    }
    const roomCode = this.playerToRoom.get(fromId);
    if (!roomCode || roomCode !== this.playerToRoom.get(targetId)) {
      return { ok: false, message: 'That player is not in your room.' };
    }
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(fromId);
    const target = room?.players.get(targetId);
    if (!room || !sender || !target) {
      return { ok: false, message: 'Player not found in room.' };
    }
    if (sender.partyId && target.partyId && sender.partyId === target.partyId) {
      return { ok: false, message: `${target.name} is already in your party.` };
    }
    return { ok: true, roomCode, fromId, fromName: sender.name, targetId };
  }

  public respondPartyInvite(
    responderId: string,
    fromId: string,
    accept: boolean,
    now = Date.now()
  ):
    | {
        ok: true;
        roomCode: string;
        accepted: boolean;
        partyId: string | null;
        memberIds: string[];
        updatedPlayers: RemotePlayerState[];
      }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(responderId);
    if (!roomCode || roomCode !== this.playerToRoom.get(fromId)) {
      return { ok: false, message: 'Inviting player is no longer in your room.' };
    }
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(fromId);
    const responder = room?.players.get(responderId);
    if (!room || !sender || !responder) {
      return { ok: false, message: 'Player not found in room.' };
    }
    if (!accept) {
      return { ok: true, roomCode, accepted: false, partyId: null, memberIds: [], updatedPlayers: [] };
    }
    const partyId = sender.partyId ?? responder.partyId ?? `pty_${roomCode}_${fromId}`;
    const updatedPlayers: RemotePlayerState[] = [];
    // Merge any existing party mates cleanly into partyId
    const oldPartyIds = new Set<string>();
    if (sender.partyId && sender.partyId !== partyId) oldPartyIds.add(sender.partyId);
    if (responder.partyId && responder.partyId !== partyId) oldPartyIds.add(responder.partyId);
    room.players.forEach((p) => {
      if (p.id === sender.id || p.id === responder.id || (p.partyId && oldPartyIds.has(p.partyId))) {
        p.partyId = partyId;
        p.updatedAt = now;
        updatedPlayers.push({ ...p });
      }
    });
    const memberIds = Array.from(room.players.values())
      .filter((p) => p.partyId === partyId)
      .map((p) => p.id);
    return { ok: true, roomCode, accepted: true, partyId, memberIds, updatedPlayers };
  }

  public leaveParty(
    playerId: string,
    now = Date.now()
  ): {
    roomCode: string;
    oldPartyId: string;
    remainingMemberIds: string[];
    updatedPlayers: RemotePlayerState[];
  } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const player = room?.players.get(playerId);
    if (!room || !player || !player.partyId) return null;
    const oldPartyId = player.partyId;
    player.partyId = null;
    player.updatedAt = now;
    const updatedPlayers: RemotePlayerState[] = [{ ...player }];
    const survivors = Array.from(room.players.values()).filter((p) => p.partyId === oldPartyId);
    // Disband single-person leftover party automatically
    if (survivors.length === 1) {
      survivors[0].partyId = null;
      survivors[0].updatedAt = now;
      updatedPlayers.push({ ...survivors[0] });
      return { roomCode, oldPartyId, remainingMemberIds: [], updatedPlayers };
    }
    return {
      roomCode,
      oldPartyId,
      remainingMemberIds: survivors.map((p) => p.id),
      updatedPlayers,
    };
  }

  public getPartyCreditTargets(
    playerId: string,
    questKey: unknown,
    stage: unknown,
    rewardCredits?: unknown
  ): {
    roomCode: string;
    byName: string;
    questKey: PartyQuestKey;
    stage: number;
    rewardCredits: number;
    targetIds: string[];
  } | null {
    if (questKey !== 'bounty' && questKey !== 'droid') return null;
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(playerId);
    if (!room || !sender || !sender.partyId) return null;
    const targetIds: string[] = [];
    room.players.forEach((p, id) => {
      if (id !== playerId && p.partyId === sender.partyId) {
        targetIds.push(id);
      }
    });
    if (targetIds.length === 0) return null;
    return {
      roomCode,
      byName: sender.name,
      questKey,
      stage: Math.max(0, Math.min(3, Math.round(clampFinite(stage, 0, 0, 3)))),
      rewardCredits: Math.max(0, Math.min(1000, Math.round(clampFinite(rewardCredits, 0, 0, 1000)))),
      targetIds,
    };
  }

  public placeRaceBet(
    playerId: string,
    racerId: string,
    amount: number
  ):
    | { ok: true; roomCode: string; bet: Omit<ServerActiveBet, 'playerId'> }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return { ok: false, message: 'Not connected to a multiplayer room.' };
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, message: 'Room not found.' };
    const res = room.sim.placeBet(playerId, racerId, amount);
    if (!res.ok) return res;
    return {
      ok: true,
      roomCode,
      bet: {
        heatNumber: res.bet.heatNumber,
        racerId: res.bet.racerId,
        racerName: res.bet.racerName,
        amount: res.bet.amount,
        odds: res.bet.odds,
      },
    };
  }

  public cancelRaceBet(
    playerId: string
  ):
    | { ok: true; roomCode: string; refundAmount: number; bet: Omit<ServerActiveBet, 'playerId'> }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return { ok: false, message: 'Not connected to a multiplayer room.' };
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, message: 'Room not found.' };
    const res = room.sim.cancelBet(playerId);
    if (!res.ok) return res;
    return {
      ok: true,
      roomCode,
      refundAmount: res.bet.amount,
      bet: {
        heatNumber: res.bet.heatNumber,
        racerId: res.bet.racerId,
        racerName: res.bet.racerName,
        amount: res.bet.amount,
        odds: res.bet.odds,
      },
    };
  }

  public placeDroidPitBet(
    playerId: string,
    fighterId: string,
    amount: number
  ):
    | { ok: true; roomCode: string; bet: Omit<ServerDroidPitActiveBet, 'playerId'> }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return { ok: false, message: 'Not connected to a multiplayer room.' };
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, message: 'Room not found.' };
    const res = room.droidPit.placeBet(playerId, fighterId, amount);
    if (!res.ok) return res;
    return {
      ok: true,
      roomCode,
      bet: {
        matchNumber: res.bet.matchNumber,
        fighterId: res.bet.fighterId,
        fighterName: res.bet.fighterName,
        amount: res.bet.amount,
        odds: res.bet.odds,
      },
    };
  }

  public cancelDroidPitBet(
    playerId: string
  ):
    | { ok: true; roomCode: string; refundAmount: number; bet: Omit<ServerDroidPitActiveBet, 'playerId'> }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return { ok: false, message: 'Not connected to a multiplayer room.' };
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, message: 'Room not found.' };
    const res = room.droidPit.cancelBet(playerId);
    if (!res.ok) return res;
    return {
      ok: true,
      roomCode,
      refundAmount: res.bet.amount,
      bet: {
        matchNumber: res.bet.matchNumber,
        fighterId: res.bet.fighterId,
        fighterName: res.bet.fighterName,
        amount: res.bet.amount,
        odds: res.bet.odds,
      },
    };
  }

  public startDroidPitMatch(playerId: string): { ok: boolean; roomCode: string; snapshot: ServerDroidPitSnapshotDTO } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const ok = room.droidPit.startMatchNow();
    return { ok, roomCode, snapshot: room.droidPit.getSnapshot() };
  }

  public startRace(playerId: string): { ok: boolean; roomCode: string; snapshot: ServerRaceSnapshotDTO } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const ok = room.sim.startRaceNow();
    return { ok, roomCode, snapshot: room.sim.getSnapshot() };
  }

  public stepRooms(
    dtSec: number,
    now = Date.now()
  ): {
    roomCode: string;
    snapshot: ServerRaceSnapshotDTO;
    droidPitSnapshot: ServerDroidPitSnapshotDTO;
    settlements: ServerBetSettlement[];
    droidPitSettlements: ServerDroidPitSettlement[];
    sabaccUpdates: SabaccDispatchBundle[];
    combatUpdate: {
      snapshot: CombatSnapshotDTO;
      shots: EnemyShotEvent[];
      aoeBursts: CombatAoeBurstEvent[];
      respawnedBoss: boolean;
    } | null;
  }[] {
    const updates: {
      roomCode: string;
      snapshot: ServerRaceSnapshotDTO;
      droidPitSnapshot: ServerDroidPitSnapshotDTO;
      settlements: ServerBetSettlement[];
      droidPitSettlements: ServerDroidPitSettlement[];
      sabaccUpdates: SabaccDispatchBundle[];
      combatUpdate: {
        snapshot: CombatSnapshotDTO;
        shots: EnemyShotEvent[];
        aoeBursts: CombatAoeBurstEvent[];
        respawnedBoss: boolean;
      } | null;
    }[] = [];
    this.rooms.forEach((room) => {
      let hasSeatedSpectator = false;
      const combatProxies: CombatPlayerProxy[] = [];
      room.players.forEach((p) => {
        if (p.zone === 'mos_espa' && Boolean(p.seatId)) {
          hasSeatedSpectator = true;
        }
        combatProxies.push({
          id: p.id,
          name: p.name,
          zone: p.zone,
          x: p.x,
          y: p.y,
          z: p.z,
          hp: p.hp,
          downed: p.downed,
          partyId: p.partyId,
        });
      });
      const settlements = room.sim.step(dtSec, hasSeatedSpectator);
      const droidPitSettlements = room.droidPit.step(dtSec);
      const sabaccUpdates: SabaccDispatchBundle[] = [];
      room.sabaccTables.forEach((table) => {
        const res = table.step(dtSec);
        if (res.changed || res.payouts.length > 0 || res.events.length > 0) {
          sabaccUpdates.push(this.makeSabaccBundle(room, table, res));
        }
      });
      const combatStep = room.combat.step(dtSec, combatProxies, now);
      const combatUpdate =
        combatStep.changed ||
        combatStep.shots.length > 0 ||
        combatStep.aoeBursts.length > 0 ||
        combatStep.respawnedBoss
          ? {
              snapshot: combatStep.snapshot,
              shots: combatStep.shots,
              aoeBursts: combatStep.aoeBursts,
              respawnedBoss: combatStep.respawnedBoss,
            }
          : null;
      if (room.players.size > 0 || settlements.length > 0 || droidPitSettlements.length > 0 || sabaccUpdates.length > 0 || combatUpdate) {
        updates.push({
          roomCode: room.code,
          snapshot: room.sim.getSnapshot(),
          droidPitSnapshot: room.droidPit.getSnapshot(),
          settlements,
          droidPitSettlements,
          sabaccUpdates,
          combatUpdate,
        });
      }
    });
    return updates;
  }

  private toCombatProxy(p: RemotePlayerState): CombatPlayerProxy {
    return {
      id: p.id,
      name: p.name,
      zone: p.zone,
      x: p.x,
      y: p.y,
      z: p.z,
      hp: p.hp,
      downed: p.downed,
      partyId: p.partyId,
    };
  }

  public combatHitEnemy(
    playerId: string,
    enemyId: string,
    damage: number,
    hitPos?: [number, number, number],
    now = Date.now()
  ) {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const player = room?.players.get(playerId);
    if (!roomCode || !room || !player) {
      return { ok: false as const, reason: 'Not connected to a room.' };
    }
    const allProxies = Array.from(room.players.values(), (p) => this.toCombatProxy(p));
    const res = room.combat.hitEnemy(this.toCombatProxy(player), enemyId, damage, hitPos, allProxies, now);
    if (!res.ok) return res;
    return {
      ok: true as const,
      roomCode,
      damageEvent: res.damageEvent,
      defeatedEvent: res.defeatedEvent,
      snapshot: room.combat.getSnapshot(now),
    };
  }

  public combatHitCrate(playerId: string, crateId: string, damage: number, now = Date.now()) {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const player = room?.players.get(playerId);
    if (!roomCode || !room || !player) {
      return { ok: false as const, reason: 'Not connected to a room.' };
    }
    const res = room.combat.hitCrate(this.toCombatProxy(player), crateId, damage, now);
    if (!res.ok) return res;
    return {
      ok: true as const,
      roomCode,
      broken: res.broken,
      snapshot: room.combat.getSnapshot(now),
    };
  }

  public combatClaimLoot(playerId: string, dropId: string, now = Date.now()) {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const player = room?.players.get(playerId);
    if (!roomCode || !room || !player) {
      return { ok: false as const, message: 'Not connected to a room.' };
    }
    const res = room.combat.claimLootDrop(this.toCombatProxy(player), dropId, now);
    if (!res.ok) return res;
    return {
      ok: true as const,
      roomCode,
      event: res.event,
      snapshot: room.combat.getSnapshot(now),
    };
  }

  public combatRevivePlayer(reviverId: string, targetId: string, now = Date.now()) {
    if (reviverId === targetId) {
      return { ok: false as const, message: 'You cannot revive yourself.' };
    }
    const roomCode = this.playerToRoom.get(reviverId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const reviver = room?.players.get(reviverId);
    const target = room?.players.get(targetId);
    if (!roomCode || !room || !reviver || !target) {
      return { ok: false as const, message: 'Target player not in room.' };
    }
    if (reviver.downed || reviver.hp <= 0) {
      return { ok: false as const, message: 'You must be standing to revive a teammate.' };
    }
    if (!target.downed && target.hp > 0) {
      return { ok: false as const, message: `${target.name} does not need reviving.` };
    }
    if (reviver.zone !== target.zone || Math.hypot(reviver.x - target.x, reviver.z - target.z) > 4.8) {
      return { ok: false as const, message: `Move closer to revive ${target.name}.` };
    }
    const restoredHp = Math.max(20, Math.round(target.maxHp * 0.5));
    target.downed = false;
    target.hp = restoredHp;
    target.updatedAt = now;
    return {
      ok: true as const,
      roomCode,
      target: { ...target },
      event: {
        targetId: target.id,
        targetName: target.name,
        byId: reviver.id,
        byName: reviver.name,
        hp: restoredHp,
      },
    };
  }

  public pruneExpiredRooms(now = Date.now(), ttlMs = EMPTY_ROOM_TTL_MS): string[] {
    const removed: string[] = [];
    this.rooms.forEach((room, code) => {
      if (room.players.size === 0 && room.emptyAt !== null && now - room.emptyAt >= ttlMs) {
        this.rooms.delete(code);
        removed.push(code);
      }
    });
    return removed;
  }

  public sendChat(
    playerId: string,
    rawChannel: unknown,
    rawText: unknown,
    now = Date.now()
  ):
    | { ok: true; roomCode: string; recipientIds: string[]; message: ChatMessagePayload }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const sender = room?.players.get(playerId);
    if (!roomCode || !room || !sender) {
      return { ok: false, message: 'Join a room first to chat.' };
    }
    const channel: ChatChannel = isValidChatChannel(rawChannel) ? rawChannel : 'room';
    const text = sanitizeChatText(rawText);
    if (!text) {
      return { ok: false, message: 'Message cannot be empty.' };
    }
    const prevAt = room.lastChatByPlayer.get(playerId) ?? 0;
    if (now - prevAt < 300) {
      return { ok: false, message: 'Slow down slightly before sending another message.' };
    }
    if (channel === 'party' && !sender.partyId) {
      return { ok: false, message: 'Join a party first to use Party chat.' };
    }

    room.lastChatByPlayer.set(playerId, now);
    const payload: ChatMessagePayload = {
      id: `msg_${now}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: sender.id,
      senderName: sender.name,
      classId: sender.classId,
      channel,
      zone: sender.zone,
      text,
      ts: now,
    };

    const recipientIds: string[] = [];
    room.players.forEach((p) => {
      if (channel === 'room') {
        recipientIds.push(p.id);
      } else if (channel === 'zone') {
        if (p.zone === sender.zone) recipientIds.push(p.id);
      } else if (channel === 'party') {
        if (sender.partyId && p.partyId === sender.partyId) recipientIds.push(p.id);
      }
    });

    if (channel !== 'party') {
      room.recentChat.push(payload);
      if (room.recentChat.length > 25) {
        room.recentChat.shift();
      }
    }

    return { ok: true, roomCode, recipientIds, message: payload };
  }

  public triggerEmote(
    playerId: string,
    rawEmoteId: unknown,
    now = Date.now()
  ):
    | { ok: true; roomCode: string; event: EmoteEventPayload; player: RemotePlayerState }
    | { ok: false; message: string } {
    if (!isValidEmoteId(rawEmoteId)) {
      return { ok: false, message: 'Unknown emote.' };
    }
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const player = room?.players.get(playerId);
    if (!roomCode || !room || !player) {
      return { ok: false, message: 'Not connected to a room.' };
    }
    const def = EMOTE_DEFS[rawEmoteId];
    const durationMs = Math.round(def.durationSec * 1000);
    player.activeEmote = rawEmoteId;
    player.emoteStartedAt = now;
    player.emoteUntil = now + durationMs;
    player.updatedAt = now;

    return {
      ok: true,
      roomCode,
      event: {
        playerId: player.id,
        playerName: player.name,
        classId: player.classId,
        zone: player.zone,
        emoteId: rawEmoteId,
        startedAt: now,
        durationMs,
      },
      player: { ...player },
    };
  }

  private sanitizeHoldings(rawCredits: unknown, rawItems: unknown): TradeHoldings {
    const credits = Math.round(clampFinite(rawCredits, 0, 0, 100_000_000));
    const items: Record<string, number> = {};
    if (Array.isArray(rawItems)) {
      for (const entry of rawItems.slice(0, 64)) {
        if (!entry || typeof entry !== 'object') continue;
        const id = typeof (entry as TradeItemEntry).id === 'string' ? (entry as TradeItemEntry).id : '';
        const qty = Math.round(clampFinite((entry as TradeItemEntry).qty, 0, 0, 999));
        if (!id || qty <= 0) continue;
        const allowed = getMaxTradeableQty(id, (items[id] ?? 0) + qty);
        if (allowed > 0) {
          items[id] = allowed;
        }
      }
    }
    return { credits, items };
  }

  private sanitizeTradeOffer(
    rawCredits: unknown,
    rawItems: unknown,
    holdings: TradeHoldings
  ): { credits: number; items: TradeItemEntry[] } {
    const credits = Math.round(clampFinite(rawCredits, 0, 0, holdings.credits));
    const aggregated = new Map<string, number>();
    if (Array.isArray(rawItems)) {
      for (const entry of rawItems.slice(0, 32)) {
        if (!entry || typeof entry !== 'object') continue;
        const id = typeof (entry as TradeItemEntry).id === 'string' ? (entry as TradeItemEntry).id : '';
        const rawQty = Math.round(clampFinite((entry as TradeItemEntry).qty, 0, 0, 999));
        if (!id || rawQty <= 0) continue;
        const maxHold = holdings.items[id] ?? 0;
        if (maxHold <= 0) continue;
        const next = Math.min(maxHold, (aggregated.get(id) ?? 0) + rawQty);
        if (next > 0) aggregated.set(id, next);
      }
    }
    const items: TradeItemEntry[] = [];
    aggregated.forEach((qty, id) => {
      items.push({ id, qty });
    });
    return { credits, items };
  }

  private toTradeDTO(session: InternalTradeSession): TradeSessionDTO {
    return {
      tradeId: session.tradeId,
      roomCode: session.roomCode,
      status: session.status,
      initiatorId: session.initiatorId,
      targetId: session.targetId,
      a: {
        playerId: session.a.playerId,
        playerName: session.a.playerName,
        credits: session.a.credits,
        items: session.a.items.map((i) => ({ ...i })),
        locked: session.a.locked,
        confirmed: session.a.confirmed,
      },
      b: {
        playerId: session.b.playerId,
        playerName: session.b.playerName,
        credits: session.b.credits,
        items: session.b.items.map((i) => ({ ...i })),
        locked: session.b.locked,
        confirmed: session.b.confirmed,
      },
      updatedAt: session.updatedAt,
    };
  }

  public requestTrade(
    fromId: string,
    targetId: string,
    rawCredits: unknown,
    rawItems: unknown,
    now = Date.now()
  ):
    | { ok: true; tradeId: string; fromId: string; fromName: string; targetId: string }
    | { ok: false; message: string } {
    if (fromId === targetId) {
      return { ok: false, message: 'You cannot trade with yourself.' };
    }
    const roomCode = this.playerToRoom.get(fromId);
    if (!roomCode || roomCode !== this.playerToRoom.get(targetId)) {
      return { ok: false, message: 'That player is not in your room.' };
    }
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(fromId);
    const target = room?.players.get(targetId);
    if (!room || !sender || !target) {
      return { ok: false, message: 'Player not found in room.' };
    }
    if (room.playerToTrade.has(fromId)) {
      return { ok: false, message: 'Finish or cancel your current trade first.' };
    }
    if (room.playerToTrade.has(targetId)) {
      return { ok: false, message: `${target.name} is already busy in another trade.` };
    }

    const tradeId = `trd_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const holdingsA = this.sanitizeHoldings(rawCredits, rawItems);
    const session: InternalTradeSession = {
      tradeId,
      roomCode,
      status: 'pending',
      initiatorId: fromId,
      targetId,
      a: {
        playerId: fromId,
        playerName: sender.name,
        credits: 0,
        items: [],
        locked: false,
        confirmed: false,
      },
      b: {
        playerId: targetId,
        playerName: target.name,
        credits: 0,
        items: [],
        locked: false,
        confirmed: false,
      },
      holdings: {
        [fromId]: holdingsA,
        [targetId]: { credits: 0, items: {} },
      },
      updatedAt: now,
    };
    room.trades.set(tradeId, session);
    room.playerToTrade.set(fromId, tradeId);
    room.playerToTrade.set(targetId, tradeId);
    return { ok: true, tradeId, fromId, fromName: sender.name, targetId };
  }

  public respondTrade(
    responderId: string,
    tradeId: string,
    accept: boolean,
    rawCredits: unknown,
    rawItems: unknown,
    now = Date.now()
  ):
    | { ok: true; accepted: true; session: TradeSessionDTO }
    | { ok: true; accepted: false; tradeId: string; notifyIds: string[]; reason: string }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(responderId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const session = room?.trades.get(tradeId);
    if (!room || !session) {
      return { ok: false, message: 'Trade request expired.' };
    }
    if (session.targetId !== responderId || session.status !== 'pending') {
      return { ok: false, message: 'You cannot respond to that trade.' };
    }
    if (!accept) {
      room.trades.delete(tradeId);
      room.playerToTrade.delete(session.initiatorId);
      room.playerToTrade.delete(session.targetId);
      return {
        ok: true,
        accepted: false,
        tradeId,
        notifyIds: [session.initiatorId, session.targetId],
        reason: `${session.b.playerName} declined the trade request.`,
      };
    }
    session.holdings[responderId] = this.sanitizeHoldings(rawCredits, rawItems);
    session.status = 'active';
    session.updatedAt = now;
    return { ok: true, accepted: true, session: this.toTradeDTO(session) };
  }

  public updateTradeOffer(
    playerId: string,
    tradeId: string,
    rawCredits: unknown,
    rawItems: unknown,
    now = Date.now()
  ): { ok: true; session: TradeSessionDTO } | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const session = room?.trades.get(tradeId);
    if (!room || !session || session.status !== 'active') {
      return { ok: false, message: 'No active trade session.' };
    }
    if (playerId !== session.initiatorId && playerId !== session.targetId) {
      return { ok: false, message: 'Not a participant in this trade.' };
    }
    const side = session.a.playerId === playerId ? session.a : session.b;
    const holdings = session.holdings[playerId] ?? { credits: 0, items: {} };
    const clean = this.sanitizeTradeOffer(rawCredits, rawItems, holdings);
    side.credits = clean.credits;
    side.items = clean.items;
    // Anti-bait-and-switch: any edit unlocks & unconfirms BOTH sides
    session.a.locked = false;
    session.a.confirmed = false;
    session.b.locked = false;
    session.b.confirmed = false;
    session.updatedAt = now;
    return { ok: true, session: this.toTradeDTO(session) };
  }

  public setTradeLocked(
    playerId: string,
    tradeId: string,
    locked: boolean,
    now = Date.now()
  ): { ok: true; session: TradeSessionDTO } | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const session = room?.trades.get(tradeId);
    if (!room || !session || session.status !== 'active') {
      return { ok: false, message: 'No active trade session.' };
    }
    if (playerId !== session.initiatorId && playerId !== session.targetId) {
      return { ok: false, message: 'Not a participant in this trade.' };
    }
    const side = session.a.playerId === playerId ? session.a : session.b;
    side.locked = Boolean(locked);
    if (!side.locked) {
      session.a.confirmed = false;
      session.b.confirmed = false;
    }
    session.updatedAt = now;
    return { ok: true, session: this.toTradeDTO(session) };
  }

  public confirmTrade(
    playerId: string,
    tradeId: string,
    now = Date.now()
  ):
    | { ok: true; committed: false; session: TradeSessionDTO }
    | {
        ok: true;
        committed: true;
        aPayload: TradeCommittedPayload;
        bPayload: TradeCommittedPayload;
        aId: string;
        bId: string;
      }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const session = room?.trades.get(tradeId);
    if (!room || !session || session.status !== 'active') {
      return { ok: false, message: 'No active trade session.' };
    }
    if (playerId !== session.initiatorId && playerId !== session.targetId) {
      return { ok: false, message: 'Not a participant in this trade.' };
    }
    if (!session.a.locked || !session.b.locked) {
      return { ok: false, message: 'Both players must lock their offers before confirming.' };
    }
    const side = session.a.playerId === playerId ? session.a : session.b;
    side.confirmed = true;
    session.updatedAt = now;

    if (!session.a.confirmed || !session.b.confirmed) {
      return { ok: true, committed: false, session: this.toTradeDTO(session) };
    }

    const totalOffered =
      session.a.credits +
      session.b.credits +
      session.a.items.length +
      session.b.items.length;
    if (totalOffered === 0) {
      session.a.confirmed = false;
      session.b.confirmed = false;
      return { ok: false, message: 'Add at least 1 credit or item before completing a trade.' };
    }

    // Validate both offers strictly against escrow holdings before atomic commit
    const holdA = session.holdings[session.a.playerId] ?? { credits: 0, items: {} };
    const holdB = session.holdings[session.b.playerId] ?? { credits: 0, items: {} };
    const validA =
      session.a.credits <= holdA.credits &&
      session.a.items.every((i) => i.qty > 0 && i.qty <= (holdA.items[i.id] ?? 0));
    const validB =
      session.b.credits <= holdB.credits &&
      session.b.items.every((i) => i.qty > 0 && i.qty <= (holdB.items[i.id] ?? 0));
    if (!validA || !validB) {
      session.a.locked = false;
      session.a.confirmed = false;
      session.b.locked = false;
      session.b.confirmed = false;
      return { ok: false, message: 'Trade validation failed — check available items or credits.' };
    }

    room.trades.delete(tradeId);
    room.playerToTrade.delete(session.initiatorId);
    room.playerToTrade.delete(session.targetId);

    const txId = `tx_${tradeId}_${now}`;
    const aItems = session.a.items.map((i) => ({ ...i }));
    const bItems = session.b.items.map((i) => ({ ...i }));

    return {
      ok: true,
      committed: true,
      aId: session.a.playerId,
      bId: session.b.playerId,
      aPayload: {
        txId,
        tradeId,
        partnerId: session.b.playerId,
        partnerName: session.b.playerName,
        sentCredits: session.a.credits,
        receivedCredits: session.b.credits,
        sentItems: aItems,
        receivedItems: bItems,
      },
      bPayload: {
        txId,
        tradeId,
        partnerId: session.a.playerId,
        partnerName: session.a.playerName,
        sentCredits: session.b.credits,
        receivedCredits: session.a.credits,
        sentItems: bItems,
        receivedItems: aItems,
      },
    };
  }

  public cancelTrade(
    playerId: string,
    tradeId?: string,
    reason = 'Trade cancelled.'
  ): { tradeId: string; notifyIds: string[]; reason: string } | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    if (!room) return null;
    const activeTradeId = tradeId ?? room.playerToTrade.get(playerId);
    if (!activeTradeId) return null;
    const session = room.trades.get(activeTradeId);
    if (!session) return null;
    if (session.initiatorId !== playerId && session.targetId !== playerId) return null;
    room.trades.delete(activeTradeId);
    room.playerToTrade.delete(session.initiatorId);
    room.playerToTrade.delete(session.targetId);
    return {
      tradeId: activeTradeId,
      notifyIds: [session.initiatorId, session.targetId],
      reason,
    };
  }

  public leaveRoom(playerId: string, now = Date.now()): {
    roomCode: string;
    hostId: string;
    sabaccUpdate?: SabaccDispatchBundle | null;
    tradeClosed?: { tradeId: string; notifyIds: string[]; reason: string } | null;
    partyUpdates?: { remainingMemberIds: string[]; updatedPlayers: RemotePlayerState[] };
  } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const sabaccUpdate = this.leaveSabaccTable(playerId);
    const tradeClosed = this.cancelTrade(playerId, undefined, 'Trade cancelled — partner left room.');
    const partyLeave = this.leaveParty(playerId, now);
    this.playerToRoom.delete(playerId);
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    room.lastChatByPlayer.delete(playerId);
    room.sim.removePlayerBet(playerId);
    room.droidPit.removePlayerBet(playerId);
    room.houses.delete(playerId);
    room.players.delete(playerId);
    if (room.players.size === 0) {
      room.emptyAt = now;
      return { roomCode, hostId: SERVER_HOST_ID, sabaccUpdate, tradeClosed };
    }
    room.hostId = SERVER_HOST_ID;
    return {
      roomCode,
      hostId: SERVER_HOST_ID,
      sabaccUpdate,
      tradeClosed,
      partyUpdates: partyLeave
        ? {
            remainingMemberIds: partyLeave.remainingMemberIds,
            updatedPlayers: partyLeave.updatedPlayers.filter((p) => p.id !== playerId),
          }
        : undefined,
    };
  }

  public getPlayerRoomCode(playerId: string): string | null {
    return this.playerToRoom.get(playerId) ?? null;
  }

  public getRoomPlayers(rawRoomCode: string): RemotePlayerState[] {
    const room = this.rooms.get(normalizeRoomCode(rawRoomCode));
    if (!room) return [];
    return Array.from(room.players.values(), (p) => ({ ...p }));
  }

  public publishHouseLayout(
    playerId: string,
    raw: PublishedHouseLayout,
    now = Date.now()
  ): { roomCode: string; layout: PublishedHouseLayout } | null {
    const roomCode = this.playerToRoom.get(playerId);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const player = room?.players.get(playerId);
    if (!roomCode || !room || !player || !raw || typeof raw !== 'object') return null;

    const plotId =
      raw.plotId === 'jundland' || raw.plotId === 'mos_espa' || raw.plotId === 'spaceport'
        ? raw.plotId
        : 'spaceport';
    const jukeboxTrack =
      raw.jukeboxTrack === 'cantina' ||
      raw.jukeboxTrack === 'ambient_dunes' ||
      raw.jukeboxTrack === 'palace_groove' ||
      raw.jukeboxTrack === 'off'
        ? raw.jukeboxTrack
        : 'cantina';
    const placedItems = Array.isArray(raw.placedItems)
      ? raw.placedItems
          .slice(0, 60)
          .filter(
            (it) =>
              it &&
              typeof it.uid === 'string' &&
              typeof it.itemId === 'string' &&
              typeof it.x === 'number' &&
              Number.isFinite(it.x) &&
              typeof it.z === 'number' &&
              Number.isFinite(it.z) &&
              typeof it.yaw === 'number' &&
              Number.isFinite(it.yaw)
          )
          .map((it) => ({
            uid: it.uid.slice(0, 48),
            itemId: it.itemId.slice(0, 48),
            x: Math.max(-12, Math.min(12, Number(it.x.toFixed(3)))),
            z: Math.max(-12, Math.min(12, Number(it.z.toFixed(3)))),
            yaw: Number(it.yaw.toFixed(3)),
          }))
      : [];

    const layout: PublishedHouseLayout = {
      ownerId: playerId,
      ownerName: player.name,
      plotId,
      openToRoom: Boolean(raw.openToRoom),
      jukeboxTrack,
      placedItems,
      updatedAt: now,
    };

    if (layout.openToRoom) {
      room.houses.set(playerId, layout);
    } else {
      room.houses.delete(playerId);
    }
    return { roomCode, layout };
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getRoomInfo(rawRoomCode: string): { code: string; exists: boolean; playerCount: number; hostId: string } {
    const code = normalizeRoomCode(rawRoomCode);
    const room = this.rooms.get(code);
    return {
      code,
      exists: Boolean(room),
      playerCount: room ? room.players.size : 0,
      hostId: SERVER_HOST_ID,
    };
  }
}

/**
 * Pure authoritative message router shared by the browser Host-as-Server and server tests.
 * Routes one ClientMessage against RoomRegistry and dispatches exact ServerMessages.
 */
export function routeHostClientMessage(
  registry: RoomRegistry,
  playerId: string,
  msg: ClientMessage,
  sendToPlayer: (targetId: string, payload: ServerMessage) => void,
  broadcastToRoom: (roomCode: string, payload: ServerMessage, excludePlayerId?: string) => void,
  now = Date.now()
) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    sendToPlayer(playerId, { type: 'pong', ts: msg.ts });
    return;
  }

  if (msg.type === 'room:join') {
    const joined = registry.joinRoom(playerId, msg.roomCode, msg.player ?? {}, now);
    if (!joined.ok) {
      sendToPlayer(playerId, { type: 'room:error', message: joined.message });
      return;
    }
    if (joined.leftRoom) {
      broadcastToRoom(
        joined.leftRoom.roomCode,
        {
          type: 'player:left',
          roomCode: joined.leftRoom.roomCode,
          playerId,
          hostId: joined.leftRoom.hostId,
        },
        playerId
      );
    }
    sendToPlayer(playerId, {
      type: 'room:init',
      roomCode: joined.roomCode,
      selfId: playerId,
      hostId: joined.hostId,
      players: joined.snapshot,
      dayTime: joined.dayTime,
      raceSnapshot: joined.raceSnapshot,
      droidPitSnapshot: joined.droidPitSnapshot,
      sabaccOccupancy: joined.sabaccOccupancy,
      recentChat: joined.recentChat,
      combatSnapshot: joined.combatSnapshot,
      houseLayouts: joined.houseLayouts,
    });
    broadcastToRoom(
      joined.roomCode,
      {
        type: 'player:joined',
        roomCode: joined.roomCode,
        player: joined.player,
      },
      playerId
    );
    return;
  }

  if (msg.type === 'player:update') {
    const updated = registry.updatePlayer(playerId, msg.state ?? {}, now);
    if (updated) {
      broadcastToRoom(
        updated.roomCode,
        {
          type: 'player:updated',
          roomCode: updated.roomCode,
          player: updated.player,
        },
        playerId
      );
    }
    return;
  }

  if (msg.type === 'player:shot') {
    const recorded = registry.recordShot(playerId, msg.zone, msg.origin, msg.dir, msg.colorHex);
    if (recorded) {
      broadcastToRoom(
        recorded.roomCode,
        {
          type: 'player:shot',
          roomCode: recorded.roomCode,
          shot: recorded.shot,
        },
        playerId
      );
    }
    return;
  }

  if (msg.type === 'seat:claim') {
    const res = registry.claimSeat(playerId, msg.seatId, now);
    if (!res.ok) {
      sendToPlayer(playerId, {
        type: 'seat:result',
        ok: false,
        seatId: res.seatId,
        message: res.message,
      });
      return;
    }
    sendToPlayer(playerId, {
      type: 'seat:result',
      ok: true,
      seatId: res.seatId,
      seatSlot: res.seatSlot,
    });
    broadcastToRoom(
      res.roomCode,
      {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: res.player,
      },
      playerId
    );
    return;
  }

  if (msg.type === 'seat:release') {
    const res = registry.releaseSeat(playerId, now);
    if (res) {
      broadcastToRoom(
        res.roomCode,
        {
          type: 'player:updated',
          roomCode: res.roomCode,
          player: res.player,
        },
        playerId
      );
    }
    return;
  }

  if (msg.type === 'party:invite') {
    const res = registry.inviteToParty(playerId, msg.targetId);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'party:error', message: res.message });
      return;
    }
    sendToPlayer(res.targetId, {
      type: 'party:invited',
      fromId: res.fromId,
      fromName: res.fromName,
    });
    return;
  }

  if (msg.type === 'party:respond') {
    const res = registry.respondPartyInvite(playerId, msg.fromId, Boolean(msg.accept), now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'party:error', message: res.message });
      return;
    }
    if (!res.accepted) return;
    for (const mId of res.memberIds) {
      sendToPlayer(mId, {
        type: 'party:updated',
        partyId: res.partyId,
        memberIds: res.memberIds,
      });
    }
    for (const updatedPlayer of res.updatedPlayers) {
      broadcastToRoom(res.roomCode, {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: updatedPlayer,
      });
    }
    return;
  }

  if (msg.type === 'party:leave') {
    const res = registry.leaveParty(playerId, now);
    if (!res) return;
    sendToPlayer(playerId, { type: 'party:updated', partyId: null, memberIds: [] });
    if (res.remainingMemberIds.length === 0) {
      for (const up of res.updatedPlayers) {
        if (up.id !== playerId) {
          sendToPlayer(up.id, { type: 'party:updated', partyId: null, memberIds: [] });
        }
      }
    } else {
      for (const mId of res.remainingMemberIds) {
        sendToPlayer(mId, {
          type: 'party:updated',
          partyId: res.oldPartyId,
          memberIds: res.remainingMemberIds,
        });
      }
    }
    for (const up of res.updatedPlayers) {
      broadcastToRoom(res.roomCode, {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: up,
      });
    }
    return;
  }

  if (msg.type === 'party:missionProgress') {
    const res = registry.getPartyCreditTargets(playerId, msg.questKey, msg.stage, msg.rewardCredits);
    if (!res) return;
    for (const tid of res.targetIds) {
      sendToPlayer(tid, {
        type: 'party:missionCredit',
        questKey: res.questKey,
        stage: res.stage,
        byName: res.byName,
        rewardCredits: res.rewardCredits,
      });
    }
    return;
  }

  if (msg.type === 'race:bet') {
    const res = registry.placeRaceBet(playerId, msg.racerId, msg.amount);
    sendToPlayer(playerId, {
      type: 'race:betResult',
      ok: res.ok,
      bet: res.ok ? res.bet : undefined,
      message: res.ok ? undefined : res.message,
    });
    return;
  }

  if (msg.type === 'race:cancelBet') {
    const res = registry.cancelRaceBet(playerId);
    sendToPlayer(playerId, {
      type: 'race:cancelResult',
      ok: res.ok,
      refundAmount: res.ok ? res.refundAmount : undefined,
      message: res.ok ? undefined : res.message,
    });
    return;
  }

  if (msg.type === 'race:start') {
    const started = registry.startRace(playerId);
    if (started && started.ok) {
      broadcastToRoom(started.roomCode, {
        type: 'race:sync',
        roomCode: started.roomCode,
        snapshot: started.snapshot,
      });
    }
    return;
  }

  if (msg.type === 'droidPit:bet') {
    const res = registry.placeDroidPitBet(playerId, msg.fighterId, msg.amount);
    sendToPlayer(playerId, {
      type: 'droidPit:betResult',
      ok: res.ok,
      bet: res.ok ? res.bet : undefined,
      message: res.ok ? undefined : res.message,
    });
    return;
  }

  if (msg.type === 'droidPit:cancelBet') {
    const res = registry.cancelDroidPitBet(playerId);
    sendToPlayer(playerId, {
      type: 'droidPit:cancelResult',
      ok: res.ok,
      refundAmount: res.ok ? res.refundAmount : undefined,
      message: res.ok ? undefined : res.message,
    });
    return;
  }

  if (msg.type === 'droidPit:start') {
    const started = registry.startDroidPitMatch(playerId);
    if (started && started.ok) {
      broadcastToRoom(started.roomCode, {
        type: 'droidPit:sync',
        roomCode: started.roomCode,
        snapshot: started.snapshot,
      });
    }
    return;
  }

  if (msg.type === 'sabacc:join') {
    const bundles = registry.joinSabaccTable(playerId, msg.tableId, msg.stake);
    for (const bundle of bundles) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'sabacc:leave') {
    const bundle = registry.leaveSabaccTable(playerId);
    if (bundle) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'sabacc:setStake') {
    const bundle = registry.sabaccSetStake(playerId, msg.stake);
    if (bundle) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'sabacc:ready') {
    const bundle = registry.sabaccSetReady(playerId, Boolean(msg.ready));
    if (bundle) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'sabacc:deal') {
    const bundle = registry.sabaccDeal(playerId, msg.stake);
    if (bundle) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'sabacc:action') {
    const bundle = registry.sabaccAction(playerId, msg.action, {
      cardIndex: msg.cardIndex,
      amount: msg.amount,
    });
    if (bundle) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'sabacc:nextHand') {
    const bundle = registry.sabaccNextHand(playerId);
    if (bundle) {
      dispatchSabaccBundle(bundle, sendToPlayer, broadcastToRoom);
    }
    return;
  }

  if (msg.type === 'chat:send') {
    const res = registry.sendChat(playerId, msg.channel, msg.text, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'chat:error', message: res.message });
      return;
    }
    for (const tid of res.recipientIds) {
      sendToPlayer(tid, {
        type: 'chat:message',
        roomCode: res.roomCode,
        message: res.message,
      });
    }
    return;
  }

  if (msg.type === 'player:emote') {
    const res = registry.triggerEmote(playerId, msg.emoteId, now);
    if (!res.ok) return;
    broadcastToRoom(res.roomCode, {
      type: 'player:emoted',
      roomCode: res.roomCode,
      event: res.event,
    });
    return;
  }

  if (msg.type === 'trade:request') {
    const res = registry.requestTrade(playerId, msg.targetId, msg.credits, msg.items, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'trade:error', message: res.message });
      return;
    }
    sendToPlayer(res.targetId, {
      type: 'trade:invited',
      tradeId: res.tradeId,
      fromId: res.fromId,
      fromName: res.fromName,
    });
    return;
  }

  if (msg.type === 'trade:respond') {
    const res = registry.respondTrade(playerId, msg.tradeId, Boolean(msg.accept), msg.credits, msg.items, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'trade:error', message: res.message });
      return;
    }
    if (!res.accepted) {
      for (const nid of res.notifyIds) {
        sendToPlayer(nid, { type: 'trade:closed', tradeId: res.tradeId, reason: res.reason });
      }
      return;
    }
    sendToPlayer(res.session.a.playerId, { type: 'trade:sync', session: res.session });
    sendToPlayer(res.session.b.playerId, { type: 'trade:sync', session: res.session });
    return;
  }

  if (msg.type === 'trade:updateOffer') {
    const res = registry.updateTradeOffer(playerId, msg.tradeId, msg.credits, msg.items, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'trade:error', message: res.message });
      return;
    }
    sendToPlayer(res.session.a.playerId, { type: 'trade:sync', session: res.session });
    sendToPlayer(res.session.b.playerId, { type: 'trade:sync', session: res.session });
    return;
  }

  if (msg.type === 'trade:setLocked') {
    const res = registry.setTradeLocked(playerId, msg.tradeId, Boolean(msg.locked), now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'trade:error', message: res.message });
      return;
    }
    sendToPlayer(res.session.a.playerId, { type: 'trade:sync', session: res.session });
    sendToPlayer(res.session.b.playerId, { type: 'trade:sync', session: res.session });
    return;
  }

  if (msg.type === 'trade:confirm') {
    const res = registry.confirmTrade(playerId, msg.tradeId, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'trade:error', message: res.message });
      return;
    }
    if (!res.committed) {
      sendToPlayer(res.session.a.playerId, { type: 'trade:sync', session: res.session });
      sendToPlayer(res.session.b.playerId, { type: 'trade:sync', session: res.session });
      return;
    }
    sendToPlayer(res.aId, { type: 'trade:committed', payload: res.aPayload });
    sendToPlayer(res.bId, { type: 'trade:committed', payload: res.bPayload });
    return;
  }

  if (msg.type === 'trade:cancel') {
    const closed = registry.cancelTrade(playerId, msg.tradeId);
    if (closed) {
      for (const nid of closed.notifyIds) {
        sendToPlayer(nid, { type: 'trade:closed', tradeId: closed.tradeId, reason: closed.reason });
      }
    }
    return;
  }

  if (msg.type === 'combat:hitEnemy') {
    const res = registry.combatHitEnemy(playerId, msg.enemyId, msg.damage, msg.hitPos, now);
    if (!res.ok) return;
    broadcastToRoom(res.roomCode, {
      type: 'combat:damage',
      roomCode: res.roomCode,
      event: res.damageEvent,
    });
    if (res.defeatedEvent) {
      broadcastToRoom(res.roomCode, {
        type: 'combat:enemyDefeated',
        roomCode: res.roomCode,
        event: res.defeatedEvent,
      });
    }
    broadcastToRoom(res.roomCode, {
      type: 'combat:sync',
      roomCode: res.roomCode,
      snapshot: res.snapshot,
    });
    return;
  }

  if (msg.type === 'combat:hitCrate') {
    const res = registry.combatHitCrate(playerId, msg.crateId, msg.damage, now);
    if (!res.ok) return;
    if (res.broken) {
      broadcastToRoom(res.roomCode, {
        type: 'combat:crateBroken',
        roomCode: res.roomCode,
        event: res.broken,
      });
    }
    broadcastToRoom(res.roomCode, {
      type: 'combat:sync',
      roomCode: res.roomCode,
      snapshot: res.snapshot,
    });
    return;
  }

  if (msg.type === 'combat:claimLoot') {
    const res = registry.combatClaimLoot(playerId, msg.dropId, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'combat:error', message: res.message });
      return;
    }
    sendToPlayer(playerId, {
      type: 'combat:lootClaimed',
      event: res.event,
    });
    broadcastToRoom(res.roomCode, {
      type: 'combat:sync',
      roomCode: res.roomCode,
      snapshot: res.snapshot,
    });
    return;
  }

  if (msg.type === 'combat:revive') {
    const res = registry.combatRevivePlayer(playerId, msg.targetId, now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'combat:error', message: res.message });
      return;
    }
    broadcastToRoom(res.roomCode, {
      type: 'combat:revived',
      roomCode: res.roomCode,
      event: res.event,
    });
    broadcastToRoom(res.roomCode, {
      type: 'player:updated',
      roomCode: res.roomCode,
      player: res.target,
    });
    return;
  }

  if (msg.type === 'house:publishLayout') {
    const res = registry.publishHouseLayout(playerId, msg.layout, now);
    if (!res) return;
    if (res.layout.openToRoom) {
      broadcastToRoom(res.roomCode, {
        type: 'house:layoutUpdated',
        roomCode: res.roomCode,
        layout: res.layout,
      });
    } else {
      broadcastToRoom(res.roomCode, {
        type: 'house:removed',
        roomCode: res.roomCode,
        ownerId: playerId,
      });
    }
    return;
  }

  if (msg.type === 'room:leave') {
    const left = registry.leaveRoom(playerId, now);
    if (left) {
      if (left.sabaccUpdate) {
        dispatchSabaccBundle(left.sabaccUpdate, sendToPlayer, broadcastToRoom);
      }
      if (left.tradeClosed) {
        for (const nid of left.tradeClosed.notifyIds) {
          if (nid !== playerId) {
            sendToPlayer(nid, {
              type: 'trade:closed',
              tradeId: left.tradeClosed.tradeId,
              reason: left.tradeClosed.reason,
            });
          }
        }
      }
      broadcastToRoom(left.roomCode, {
        type: 'house:removed',
        roomCode: left.roomCode,
        ownerId: playerId,
      });
      broadcastToRoom(left.roomCode, {
        type: 'player:left',
        roomCode: left.roomCode,
        playerId,
        hostId: left.hostId,
      });
      if (left.partyUpdates) {
        if (left.partyUpdates.remainingMemberIds.length === 0) {
          for (const up of left.partyUpdates.updatedPlayers) {
            sendToPlayer(up.id, { type: 'party:updated', partyId: null, memberIds: [] });
          }
        }
        for (const up of left.partyUpdates.updatedPlayers) {
          broadcastToRoom(left.roomCode, {
            type: 'player:updated',
            roomCode: left.roomCode,
            player: up,
          });
        }
      }
    }
  }
}

export function dispatchSabaccBundle(
  bundle: SabaccDispatchBundle,
  sendToPlayer: (targetId: string, payload: ServerMessage) => void,
  broadcastToRoom: (roomCode: string, payload: ServerMessage, excludePlayerId?: string) => void
) {
  if (bundle.error) {
    sendToPlayer(bundle.error.playerId, {
      type: 'sabacc:event',
      event: {
        tableId: bundle.tableId,
        seq: Date.now(),
        kind: 'error',
        message: bundle.error.message,
      },
    });
  }
  for (const recipientId of bundle.recipientIds) {
    sendToPlayer(recipientId, {
      type: 'sabacc:sync',
      table: bundle.dtoFor(recipientId),
    });
    for (const ev of bundle.events) {
      sendToPlayer(recipientId, {
        type: 'sabacc:event',
        event: ev,
      });
    }
  }
  for (const payout of bundle.payouts) {
    sendToPlayer(payout.playerId, {
      type: 'sabacc:payout',
      payout,
    });
  }
  broadcastToRoom(bundle.roomCode, {
    type: 'sabacc:occupancy',
    counts: bundle.occupancy,
  });
}
