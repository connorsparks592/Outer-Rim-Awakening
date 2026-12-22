export type CombatZoneId = 'spaceport' | 'jundland';

export type EnemyKind = 'raider' | 'captain' | 'droid' | 'raid_boss';

export type LootRarity = 'standard' | 'rare' | 'raid';

export interface BossTelegraphDTO {
  x: number;
  z: number;
  radius: number;
  progress: number; // 0..1 windup
}

export interface SyncEnemyDTO {
  id: string;
  name: string;
  zone: CombatZoneId;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  moving: boolean;
  phase: 1 | 2;
  respawnRemainingSec: number;
  aggroTargetId: string | null;
  aggroTargetName: string | null;
  telegraph: BossTelegraphDTO | null;
}

export interface SyncCrateDTO {
  id: string;
  zone: CombatZoneId;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  looted: boolean;
  respawnRemainingSec: number;
  reward: 'credits' | 'bacta';
}

export interface SyncLootDropDTO {
  id: string;
  zone: CombatZoneId;
  label: string;
  rarity: LootRarity;
  x: number;
  y: number;
  z: number;
  credits: number;
  itemId: string | null;
  itemQty: number;
  eligibleIds: string[]; // empty => anyone in zone
  claimedBy: string[];
  expiresAt: number;
}

export interface CombatSnapshotDTO {
  enemies: SyncEnemyDTO[];
  crates: SyncCrateDTO[];
  lootDrops: SyncLootDropDTO[];
  raidBossStatus: {
    alive: boolean;
    hp: number;
    maxHp: number;
    phase: 1 | 2;
    respawnRemainingSec: number;
    aggroTargetId: string | null;
    aggroTargetName: string | null;
    telegraphActive: boolean;
  };
}

export interface CombatDamageEvent {
  enemyId: string;
  zone: CombatZoneId;
  amount: number;
  isCrit: boolean;
  byId: string;
  byName: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  killed: boolean;
  aggroTargetId: string | null;
  aggroTargetName: string | null;
}

export interface EnemyShotEvent {
  enemyId: string;
  zone: CombatZoneId;
  origin: [number, number, number];
  dir: [number, number, number];
  speed: number;
  damage: number;
  colorHex: number;
  targetId: string | null;
}

export interface CombatAoeBurstEvent {
  enemyId: string;
  zone: CombatZoneId;
  x: number;
  y: number;
  z: number;
  radius: number;
  damage: number;
}

export interface CombatEnemyDefeatedEvent {
  enemyId: string;
  enemyName: string;
  kind: EnemyKind;
  zone: CombatZoneId;
  killerId: string;
  killerName: string;
  participantIds: string[];
  directCredits: number;
  bountyStageCredited: boolean;
  lootDrop: SyncLootDropDTO | null;
}

export interface CombatLootClaimedEvent {
  dropId: string;
  playerId: string;
  playerName: string;
  label: string;
  rarity: LootRarity;
  credits: number;
  itemId: string | null;
  itemQty: number;
}

export interface CombatCrateBrokenEvent {
  crateId: string;
  zone: CombatZoneId;
  byId: string;
  byName: string;
  reward: 'credits' | 'bacta';
  credits: number;
  x: number;
  y: number;
  z: number;
}

export interface CombatRevivedEvent {
  targetId: string;
  targetName: string;
  byId: string;
  byName: string;
  hp: number;
}
