export type FactionId = 'guild' | 'syndicate' | 'spacers';
export type ContractKind = 'hunt' | 'smuggle' | 'escort';
export type ContractZoneId = 'cantina' | 'spaceport' | 'jundland' | 'mos_espa' | 'casino' | 'jabbas_palace';

export interface FactionStanding {
  guild: number;
  syndicate: number;
  spacers: number;
  contractsCompleted?: number;
}

export interface FactionRankTier {
  rank: number;
  title: string;
  minXp: number;
  perkSummary: string;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  shortName: string;
  accentHex: string;
  description: string;
  tiers: FactionRankTier[];
}

export interface FactionRankInfo {
  factionId: FactionId;
  xp: number;
  rank: number;
  title: string;
  perkSummary: string;
  nextRankXp: number | null;
  progressPct: number;
}

export interface FactionPerksSummary {
  damageMult: number;
  creditBonusMult: number;
  speedMult: number;
  bonusMaxHp: number;
  bonusMaxEnergy: number;
  bonusEnergyRegen: number;
  taxiDiscountMult: number;
  primaryTitle: string;
  primaryFaction: FactionId;
  ranks: Record<FactionId, FactionRankInfo>;
}

export interface ContractWaypoint {
  zone: ContractZoneId;
  x: number;
  z: number;
  label: string;
  holdSec?: number;
}

export interface BountyContractDTO {
  id: string;
  templateId: string;
  faction: FactionId;
  kind: ContractKind;
  title: string;
  briefing: string;
  targetZone: ContractZoneId;
  targetLabel: string;
  requiredCount: number;
  targetEnemyIds?: string[];
  waypoints?: ContractWaypoint[];
  durationSec: number;
  rewardCredits: number;
  rewardXp: number;
  minRank: number;
}

export interface ActiveBountyContractDTO extends BountyContractDTO {
  acceptedAt: number;
  expiresAt: number;
  progress: number;
  completed: boolean;
  sharedBy?: string | null;
}

export interface BountyBoardSnapshotDTO {
  epoch: number;
  rotationEndsAt: number;
  contracts: BountyContractDTO[];
}

export const CONTRACT_ROTATION_MS = 10 * 60 * 1000;

export const FACTION_ORDER: FactionId[] = ['guild', 'syndicate', 'spacers'];

export const FACTIONS: Record<FactionId, FactionDef> = {
  guild: {
    id: 'guild',
    name: 'Bounty Guild',
    shortName: 'Guild',
    accentHex: '#ef4444',
    description: 'Licensed Outer Rim trackers specializing in high-value Raider & Krayt hunts.',
    tiers: [
      { rank: 1, title: 'Freelance Tracker', minXp: 0, perkSummary: 'Guild Board Access' },
      { rank: 2, title: 'Licensed Hunter', minXp: 150, perkSummary: '+5% Blaster Damage' },
      { rank: 3, title: 'Guild Enforcer', minXp: 400, perkSummary: '+10% Blaster Damage' },
      { rank: 4, title: 'Master Marksman', minXp: 800, perkSummary: '+15% Damage · +10 Energy' },
      { rank: 5, title: 'Apex Bounty Legend', minXp: 1400, perkSummary: '+20% Damage · +20 Energy' },
    ],
  },
  syndicate: {
    id: 'syndicate',
    name: 'Crimson Syndicate',
    shortName: 'Syndicate',
    accentHex: '#a855f7',
    description: 'Underworld brokers paying steep margins for covert smuggling & spice runs.',
    tiers: [
      { rank: 1, title: 'Back-Alley Runner', minXp: 0, perkSummary: 'Syndicate Contraband Access' },
      { rank: 2, title: 'Smuggler Courier', minXp: 150, perkSummary: '+10% Payout Credits' },
      { rank: 3, title: 'Syndicate Broker', minXp: 400, perkSummary: '+18% Credits · 15% Taxi Off' },
      { rank: 4, title: 'Black-Sun Operative', minXp: 800, perkSummary: '+25% Credits · 30% Taxi Off' },
      { rank: 5, title: 'Underworld Capo', minXp: 1400, perkSummary: '+35% Credits · 50% Taxi Off' },
    ],
  },
  spacers: {
    id: 'spacers',
    name: 'Free Spacers',
    shortName: 'Spacers',
    accentHex: '#38bdf8',
    description: 'Frontier pilots and caravan scouts keeping Mos Eisley supply lanes open.',
    tiers: [
      { rank: 1, title: 'Drift Pilot', minXp: 0, perkSummary: 'Convoy Escort Access' },
      { rank: 2, title: 'Convoy Scout', minXp: 150, perkSummary: '+5% Speed · +10 Max HP' },
      { rank: 3, title: 'Outpost Ranger', minXp: 400, perkSummary: '+8% Speed · +20 Max HP' },
      { rank: 4, title: 'Dune Pathfinder', minXp: 800, perkSummary: '+10% Speed · +30 HP · +2 Regen' },
      { rank: 5, title: 'Outer Rim Marshal', minXp: 1400, perkSummary: '+12% Speed · +45 HP · +4 Regen' },
    ],
  },
};

export function createEmptyFactionStanding(): FactionStanding {
  return { guild: 0, syndicate: 0, spacers: 0, contractsCompleted: 0 };
}

export function sanitizeFactionStanding(raw: unknown): FactionStanding {
  if (!raw || typeof raw !== 'object') return createEmptyFactionStanding();
  const r = raw as Record<string, unknown>;
  const clampXp = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100000, Math.round(v))) : 0;
  return {
    guild: clampXp(r.guild),
    syndicate: clampXp(r.syndicate),
    spacers: clampXp(r.spacers),
    contractsCompleted: clampXp(r.contractsCompleted),
  };
}

export function getFactionRankInfo(factionId: FactionId, xpRaw: number): FactionRankInfo {
  const def = FACTIONS[factionId];
  const xp = Math.max(0, Math.round(Number.isFinite(xpRaw) ? xpRaw : 0));
  let current = def.tiers[0];
  let next: FactionRankTier | null = null;
  for (let i = 0; i < def.tiers.length; i++) {
    if (xp >= def.tiers[i].minXp) {
      current = def.tiers[i];
      next = def.tiers[i + 1] ?? null;
    }
  }
  const progressPct = next
    ? Math.max(
        0,
        Math.min(100, Math.round(((xp - current.minXp) / Math.max(1, next.minXp - current.minXp)) * 100))
      )
    : 100;
  return {
    factionId,
    xp,
    rank: current.rank,
    title: current.title,
    perkSummary: current.perkSummary,
    nextRankXp: next ? next.minXp : null,
    progressPct,
  };
}

export function computeFactionPerks(standingRaw?: Partial<FactionStanding> | null): FactionPerksSummary {
  const s = sanitizeFactionStanding(standingRaw);
  const guildRank = getFactionRankInfo('guild', s.guild);
  const syndicateRank = getFactionRankInfo('syndicate', s.syndicate);
  const spacersRank = getFactionRankInfo('spacers', s.spacers);

  const damageMult = [1, 1, 1.05, 1.1, 1.15, 1.2][guildRank.rank] ?? 1;
  const bonusMaxEnergy = [0, 0, 0, 0, 10, 20][guildRank.rank] ?? 0;

  const creditBonusMult = [1, 1, 1.1, 1.18, 1.25, 1.35][syndicateRank.rank] ?? 1;
  const taxiDiscountMult = [1, 1, 1, 0.85, 0.7, 0.5][syndicateRank.rank] ?? 1;

  const speedMult = [1, 1, 1.05, 1.08, 1.1, 1.12][spacersRank.rank] ?? 1;
  const bonusMaxHp = [0, 0, 10, 20, 30, 45][spacersRank.rank] ?? 0;
  const bonusEnergyRegen = [0, 0, 0, 0, 2, 4][spacersRank.rank] ?? 0;

  const ranked = [guildRank, syndicateRank, spacersRank].sort((a, b) =>
    b.rank !== a.rank ? b.rank - a.rank : b.xp - a.xp
  );
  const top = ranked[0];

  return {
    damageMult,
    creditBonusMult,
    speedMult,
    bonusMaxHp,
    bonusMaxEnergy,
    bonusEnergyRegen,
    taxiDiscountMult,
    primaryTitle: top.xp > 0 ? top.title : 'Outer Rim Spacer',
    primaryFaction: top.factionId,
    ranks: {
      guild: guildRank,
      syndicate: syndicateRank,
      spacers: spacersRank,
    },
  };
}

interface ContractTemplate {
  templateId: string;
  faction: FactionId;
  kind: ContractKind;
  title: string;
  briefing: string;
  targetZone: ContractZoneId;
  targetLabel: string;
  requiredCount: number;
  targetEnemyIds?: string[];
  waypoints?: ContractWaypoint[];
  durationSec: number;
  rewardCredits: number;
  rewardXp: number;
  minRank: number;
}

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  // === BOUNTY GUILD ===
  {
    templateId: 'guild_dune_sweep',
    faction: 'guild',
    kind: 'hunt',
    title: 'Northern Dune Raider Sweep',
    briefing: 'Clear 2 Sand Raiders probing the moisture vaporators north of Mos Eisley.',
    targetZone: 'spaceport',
    targetLabel: 'Northern Dune Raiders',
    requiredCount: 2,
    targetEnemyIds: ['raider_west', 'raider_east', 'captain_skar'],
    durationSec: 420,
    rewardCredits: 130,
    rewardXp: 85,
    minRank: 1,
  },
  {
    templateId: 'guild_droid_purge',
    faction: 'guild',
    kind: 'hunt',
    title: 'Rogue Combat Droid Bounty',
    briefing: 'Scrap 2 rogue combat droids patrolling Mos Eisley dunes or Jundland Canyon.',
    targetZone: 'spaceport',
    targetLabel: 'Rogue Patrol Droids',
    requiredCount: 2,
    targetEnemyIds: ['space_droid_1', 'wastes_droid_1'],
    durationSec: 480,
    rewardCredits: 175,
    rewardXp: 110,
    minRank: 1,
  },
  {
    templateId: 'guild_skar_headhunt',
    faction: 'guild',
    kind: 'hunt',
    title: 'Red Warrant: Captain Skar',
    briefing: 'Track down Raider Captain Skar in the Northern Dunes and claim the guild warrant.',
    targetZone: 'spaceport',
    targetLabel: 'Captain Skar',
    requiredCount: 1,
    targetEnemyIds: ['captain_skar'],
    durationSec: 480,
    rewardCredits: 220,
    rewardXp: 140,
    minRank: 1,
  },
  {
    templateId: 'guild_krayt_cull',
    faction: 'guild',
    kind: 'hunt',
    title: 'Apex Krayt Extermination',
    briefing: 'Squad Contract: Bring down the Apex Dune Krayt inside Jundland Canyon.',
    targetZone: 'jundland',
    targetLabel: 'Apex Dune Krayt',
    requiredCount: 1,
    targetEnemyIds: ['krayt_apex_boss'],
    durationSec: 600,
    rewardCredits: 420,
    rewardXp: 240,
    minRank: 1,
  },

  // === CRIMSON SYNDICATE ===
  {
    templateId: 'syndicate_coaxium_run',
    faction: 'syndicate',
    kind: 'smuggle',
    title: 'Coaxium Vial Dead-Drop',
    briefing: 'Recover the concealed canister in West Bazaar and smuggle it into Chalmun’s back corner.',
    targetZone: 'spaceport',
    targetLabel: 'Coaxium Dead-Drop',
    requiredCount: 2,
    waypoints: [
      { zone: 'spaceport', x: -24.5, z: 9.5, label: 'West Bazaar Drop Cache' },
      { zone: 'cantina', x: 10.6, z: -9.8, label: 'Cantina Syndicate Lockbox' },
    ],
    durationSec: 420,
    rewardCredits: 165,
    rewardXp: 105,
    minRank: 1,
  },
  {
    templateId: 'syndicate_casino_ledger',
    faction: 'syndicate',
    kind: 'smuggle',
    title: 'Canto Vault Cipher Delivery',
    briefing: 'Collect encrypted credit chips at Docking Bay 7 and deliver them to Krayt’s Luck floor.',
    targetZone: 'spaceport',
    targetLabel: 'Vault Cipher Run',
    requiredCount: 2,
    waypoints: [
      { zone: 'spaceport', x: 20.5, z: -12.5, label: 'Docking Bay 7 Crate' },
      { zone: 'casino', x: 8.5, z: -12.0, label: 'Casino Broker Alcove' },
    ],
    durationSec: 480,
    rewardCredits: 210,
    rewardXp: 130,
    minRank: 1,
  },
  {
    templateId: 'syndicate_jundland_spice',
    faction: 'syndicate',
    kind: 'smuggle',
    title: 'Jundland Spice Contraband',
    briefing: 'Retrieve hidden spice canisters near the Jundland trailhead and drop them at the Bazaar.',
    targetZone: 'jundland',
    targetLabel: 'Jundland Contraband',
    requiredCount: 2,
    waypoints: [
      { zone: 'jundland', x: -5.2, z: 22.0, label: 'Canyon Spice Satchel' },
      { zone: 'spaceport', x: -21.0, z: -6.5, label: 'Bazaar Smuggler Drop' },
    ],
    durationSec: 540,
    rewardCredits: 245,
    rewardXp: 150,
    minRank: 1,
  },
  {
    templateId: 'syndicate_canyon_enforcers',
    faction: 'syndicate',
    kind: 'hunt',
    title: 'Silence Rival Hijackers',
    briefing: 'Eliminate 2 rival ambushers operating along the Jundland Canyon pass.',
    targetZone: 'jundland',
    targetLabel: 'Canyon Ambushers',
    requiredCount: 2,
    targetEnemyIds: ['wastes_raider_1', 'wastes_raider_2', 'smuggler_guard_1', 'smuggler_guard_2'],
    durationSec: 480,
    rewardCredits: 185,
    rewardXp: 115,
    minRank: 1,
  },

  // === FREE SPACERS ===
  {
    templateId: 'spacers_vaporator_patrol',
    faction: 'spacers',
    kind: 'escort',
    title: 'Mos Eisley Perimeter Beacon Patrol',
    briefing: 'Calibrate 3 frontier defense beacons circling Mos Eisley and the Northern Rim.',
    targetZone: 'spaceport',
    targetLabel: 'Perimeter Nav-Beacons',
    requiredCount: 3,
    waypoints: [
      { zone: 'spaceport', x: -13.5, z: -22.0, label: 'West Rim Beacon' },
      { zone: 'spaceport', x: 11.5, z: -24.0, label: 'North Vaporator Relay' },
      { zone: 'spaceport', x: 22.5, z: 4.0, label: 'East Gate Relay' },
    ],
    durationSec: 420,
    rewardCredits: 145,
    rewardXp: 95,
    minRank: 1,
  },
  {
    templateId: 'spacers_jundland_convoy',
    faction: 'spacers',
    kind: 'escort',
    title: 'Jundland Convoy Escort Route',
    briefing: 'Secure 3 canyon convoy nav-beacons across Jundland Wastes toward the Mos Espa pass.',
    targetZone: 'jundland',
    targetLabel: 'Jundland Convoy Beacons',
    requiredCount: 3,
    waypoints: [
      { zone: 'jundland', x: 1.5, z: 16.0, label: 'South Trailhead Beacon' },
      { zone: 'jundland', x: -2.5, z: -12.0, label: 'Mid-Canyon Relay' },
      { zone: 'jundland', x: 2.5, z: -48.0, label: 'North Pass Beacon' },
    ],
    durationSec: 540,
    rewardCredits: 225,
    rewardXp: 145,
    minRank: 1,
  },
  {
    templateId: 'spacers_track_relay',
    faction: 'spacers',
    kind: 'escort',
    title: 'Mos Espa Circuit Telemetry Run',
    briefing: 'Inspect 3 raceway transponder beacons from the Grand Lobby to the Outer Stands.',
    targetZone: 'mos_espa',
    targetLabel: 'Circuit Transponders',
    requiredCount: 3,
    waypoints: [
      { zone: 'mos_espa', x: -8.5, z: 68.0, label: 'West Plaza Pylon' },
      { zone: 'mos_espa', x: 9.0, z: 60.0, label: 'East Approach Pylon' },
      { zone: 'mos_espa', x: 0.0, z: 45.5, label: 'Grandstand Gate Beacon' },
    ],
    durationSec: 420,
    rewardCredits: 155,
    rewardXp: 100,
    minRank: 1,
  },
  {
    templateId: 'spacers_raider_clear',
    faction: 'spacers',
    kind: 'hunt',
    title: 'Clear the Trade Caravan Lane',
    briefing: 'Neutralize 3 hostiles threatening Mos Eisley or Jundland supply trails.',
    targetZone: 'spaceport',
    targetLabel: 'Trade Lane Hostiles',
    requiredCount: 3,
    targetEnemyIds: [
      'raider_west',
      'raider_east',
      'space_droid_1',
      'captain_skar',
      'wastes_raider_1',
      'wastes_raider_2',
      'wastes_droid_1',
      'smuggler_guard_1',
      'smuggler_guard_2',
    ],
    durationSec: 540,
    rewardCredits: 195,
    rewardXp: 125,
    minRank: 1,
  },
];

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getBountyRotationEpoch(now = Date.now()): number {
  return Math.floor(now / CONTRACT_ROTATION_MS);
}

export function getBountyRotationEndsAt(epoch: number): number {
  return (epoch + 1) * CONTRACT_ROTATION_MS;
}

export function generateRotatingBountyBoard(
  roomSeed = 'LOCAL',
  now = Date.now()
): BountyBoardSnapshotDTO {
  const epoch = getBountyRotationEpoch(now);
  const rotationEndsAt = getBountyRotationEndsAt(epoch);
  const rng = seededRand(hashSeed(`${roomSeed}:${epoch}`));

  const contracts: BountyContractDTO[] = [];
  for (const faction of FACTION_ORDER) {
    const pool = CONTRACT_TEMPLATES.filter((t) => t.faction === faction).slice();
    // Fisher-Yates shuffle deterministically
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const picked = pool.slice(0, 2);
    picked.forEach((tpl, idx) => {
      const bonusRoll = 0.95 + rng() * 0.18;
      contracts.push({
        id: `ctr_${epoch}_${tpl.templateId}_${idx}`,
        templateId: tpl.templateId,
        faction: tpl.faction,
        kind: tpl.kind,
        title: tpl.title,
        briefing: tpl.briefing,
        targetZone: tpl.targetZone,
        targetLabel: tpl.targetLabel,
        requiredCount: tpl.requiredCount,
        targetEnemyIds: tpl.targetEnemyIds ? [...tpl.targetEnemyIds] : undefined,
        waypoints: tpl.waypoints ? tpl.waypoints.map((w) => ({ ...w })) : undefined,
        durationSec: tpl.durationSec,
        rewardCredits: Math.round((tpl.rewardCredits * bonusRoll) / 5) * 5,
        rewardXp: Math.round((tpl.rewardXp * bonusRoll) / 5) * 5,
        minRank: tpl.minRank,
      });
    });
  }

  return {
    epoch,
    rotationEndsAt,
    contracts,
  };
}

export function activateBountyContract(
  contract: BountyContractDTO,
  now = Date.now(),
  sharedBy?: string | null
): ActiveBountyContractDTO {
  return {
    ...contract,
    targetEnemyIds: contract.targetEnemyIds ? [...contract.targetEnemyIds] : undefined,
    waypoints: contract.waypoints ? contract.waypoints.map((w) => ({ ...w })) : undefined,
    acceptedAt: now,
    expiresAt: now + contract.durationSec * 1000,
    progress: 0,
    completed: false,
    sharedBy: sharedBy ?? null,
  };
}

export function getActiveContractWaypoint(
  contract: ActiveBountyContractDTO | null
): ContractWaypoint | null {
  if (!contract || contract.completed || !contract.waypoints || contract.waypoints.length === 0) {
    return null;
  }
  const idx = Math.max(0, Math.min(contract.waypoints.length - 1, contract.progress));
  return contract.waypoints[idx] ?? null;
}

export function tryAdvanceHuntContract(
  contract: ActiveBountyContractDTO | null,
  defeatedEnemyId: string,
  now = Date.now()
): { updated: ActiveBountyContractDTO; justCompleted: boolean } | null {
  if (!contract || contract.completed || contract.kind !== 'hunt') return null;
  if (contract.expiresAt <= now) return null;
  if (contract.targetEnemyIds && !contract.targetEnemyIds.includes(defeatedEnemyId)) {
    return null;
  }
  const nextProgress = Math.min(contract.requiredCount, contract.progress + 1);
  const completed = nextProgress >= contract.requiredCount;
  return {
    updated: {
      ...contract,
      progress: nextProgress,
      completed,
    },
    justCompleted: completed,
  };
}

export function tryAdvanceWaypointContract(
  contract: ActiveBountyContractDTO | null,
  playerZone: string,
  px: number,
  pz: number,
  maxDist = 4.6,
  now = Date.now()
): { ok: true; updated: ActiveBountyContractDTO; justCompleted: boolean } | { ok: false; message: string } {
  if (!contract || contract.completed) {
    return { ok: false, message: 'No active contract checkpoint.' };
  }
  if (contract.expiresAt <= now) {
    return { ok: false, message: 'Contract timer expired.' };
  }
  if (contract.kind !== 'smuggle' && contract.kind !== 'escort') {
    return { ok: false, message: 'Eliminate bounty targets to advance this contract.' };
  }
  const wp = getActiveContractWaypoint(contract);
  if (!wp) {
    return { ok: false, message: 'Checkpoint unavailable.' };
  }
  if (playerZone !== wp.zone) {
    return { ok: false, message: `Travel to ${wp.zone} for ${wp.label}.` };
  }
  const dist = Math.hypot(px - wp.x, pz - wp.z);
  if (dist > maxDist) {
    return { ok: false, message: `Move closer to ${wp.label}.` };
  }
  const nextProgress = Math.min(contract.requiredCount, contract.progress + 1);
  const completed = nextProgress >= contract.requiredCount;
  return {
    ok: true,
    updated: {
      ...contract,
      progress: nextProgress,
      completed,
    },
    justCompleted: completed,
  };
}
