/**
 * Pure, deterministic Authoritative Multiplayer Sabacc Engine.
 * Zero React or Three.js dependencies so it runs identically in:
 * - Browser Host-as-Server (RoomRegistry / PeerJS / BroadcastChannel)
 * - Offline / Solo local fallback
 * - node:test unit tests
 */

export type SabaccSuit = 'Sand' | 'Flask' | 'Saber' | 'Stave' | 'Coin' | 'Sylop';

export interface SabaccCard {
  id: number;
  value: number; // -10..-1, 0 (Sylop), +1..+10
  suit: SabaccSuit;
  label: string;
}

export type SabaccTableId = 'sabacc_center' | 'sabacc_west' | 'sabacc_east';
export type SabaccPhase = 'LOBBY' | 'BETTING' | 'PLAYING' | 'RESULT';
export type SabaccSeatStatus =
  | 'empty'
  | 'waiting'
  | 'ready'
  | 'playing'
  | 'stood'
  | 'folded';

export type SabaccActionKind = 'draw' | 'swap' | 'stand' | 'fold' | 'raise' | 'call';

export interface SabaccTableConfig {
  id: SabaccTableId;
  label: string;
  opponentName: string;
  opponentTitle: string;
  opponentAccent: string;
  minStake: number;
  maxStake: number;
  presets: number[];
  baseSabaccPot: number;
  isHighRoller: boolean;
  dealerKind: 'noble' | 'pilot' | 'droid';
}

export const SABACC_MAX_SEATS = 4;
export const SABACC_MAX_ROUNDS = 3;
export const SABACC_MAX_HAND_SIZE = 5;
export const SABACC_TURN_TIMEOUT_SEC = 30;
export const SABACC_DEALER_PLAYER_ID = '__HOUSE_DEALER__';

export const SABACC_TABLE_CONFIGS: Record<SabaccTableId, SabaccTableConfig> = {
  sabacc_center: {
    id: 'sabacc_center',
    label: 'High-Stakes Table',
    opponentName: 'Baron Korrath',
    opponentTitle: 'High-Roller Syndicate Noble',
    opponentAccent: '#fbbf24',
    minStake: 25,
    maxStake: 500,
    presets: [25, 50, 100, 250],
    baseSabaccPot: 250,
    isHighRoller: true,
    dealerKind: 'noble',
  },
  sabacc_west: {
    id: 'sabacc_west',
    label: 'Smuggler Table',
    opponentName: 'Lana Vex',
    opponentTitle: 'Corellian Freighter Pilot',
    opponentAccent: '#38bdf8',
    minStake: 10,
    maxStake: 250,
    presets: [10, 25, 50, 100],
    baseSabaccPot: 120,
    isHighRoller: false,
    dealerKind: 'pilot',
  },
  sabacc_east: {
    id: 'sabacc_east',
    label: 'Droid Table',
    opponentName: 'BOBB-9',
    opponentTitle: 'Odds-Analysis Protocol Droid',
    opponentAccent: '#34d399',
    minStake: 10,
    maxStake: 250,
    presets: [10, 25, 50, 100],
    baseSabaccPot: 120,
    isHighRoller: false,
    dealerKind: 'droid',
  },
};

export const VALID_SABACC_TABLE_IDS = Object.keys(SABACC_TABLE_CONFIGS) as SabaccTableId[];

export function isValidSabaccTableId(id: unknown): id is SabaccTableId {
  return typeof id === 'string' && id in SABACC_TABLE_CONFIGS;
}

export function getSabaccTableConfig(tableId: string): SabaccTableConfig {
  if (isValidSabaccTableId(tableId)) return SABACC_TABLE_CONFIGS[tableId];
  return SABACC_TABLE_CONFIGS.sabacc_center;
}

export function sumSabaccHand(hand: readonly SabaccCard[]): number {
  let total = 0;
  for (let i = 0; i < hand.length; i++) {
    total += hand[i].value;
  }
  return total;
}

export function createSabaccDeck(rng: () => number = Math.random, idOffset = 1): SabaccCard[] {
  const deck: SabaccCard[] = [];
  const posSuits: SabaccSuit[] = ['Sand', 'Flask', 'Saber'];
  const negSuits: SabaccSuit[] = ['Stave', 'Coin'];
  let nextId = idOffset;

  for (let v = 1; v <= 10; v++) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: nextId++, value: v, suit: posSuits[s], label: `+${v}` });
    }
  }
  for (let v = -1; v >= -10; v--) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: nextId++, value: v, suit: negSuits[s % 2], label: `${v}` });
    }
  }
  deck.push({ id: nextId++, value: 0, suit: 'Sylop', label: '0' });
  deck.push({ id: nextId++, value: 0, suit: 'Sylop', label: '0' });

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

/**
 * Compares two non-folded Sabacc hands.
 * Returns > 0 if `a` beats `b`, < 0 if `b` beats `a`, 0 if exact tie.
 * Hierarchy:
 * 1. Closest |total| to 0 (0 = Pure Sabacc beats all!)
 * 2. More cards in hand
 * 3. Higher signed total (+2 beats -2)
 * 4. Higher max single card magnitude
 */
export function compareSabaccHands(a: readonly SabaccCard[], b: readonly SabaccCard[]): number {
  const sumA = sumSabaccHand(a);
  const sumB = sumSabaccHand(b);
  const absA = Math.abs(sumA);
  const absB = Math.abs(sumB);
  if (absA !== absB) return absB - absA; // smaller abs wins
  if (a.length !== b.length) return a.length - b.length; // more cards wins
  if (sumA !== sumB) return sumA - sumB; // positive beats negative
  let maxA = 0;
  let maxB = 0;
  for (const c of a) maxA = Math.max(maxA, Math.abs(c.value));
  for (const c of b) maxB = Math.max(maxB, Math.abs(c.value));
  return maxA - maxB;
}

export interface SabaccSeatDTO {
  seatIndex: number;
  playerId: string | null;
  name: string;
  accentColor: string;
  isBot: boolean;
  isReady: boolean;
  status: SabaccSeatStatus;
  bet: number;
  stake: number;
  cardCount: number;
  hand: SabaccCard[]; // Empty for opponents during PLAYING
  handTotal: number | null; // Null for opponents during PLAYING
  wins: number;
  losses: number;
  lastAction: string;
  isTurn: boolean;
  lastPayout: number;
  isWinner: boolean;
  isPureSabacc: boolean;
  hasRaisedThisRound: boolean;
}

export interface SabaccTableDTO {
  tableId: SabaccTableId;
  tableLabel: string;
  dealerName: string;
  dealerTitle: string;
  dealerAccent: string;
  dealerKind: 'noble' | 'pilot' | 'droid';
  phase: SabaccPhase;
  round: number;
  maxRounds: number;
  handId: number;
  seq: number;
  tableStake: number;
  currentBet: number;
  minStake: number;
  maxStake: number;
  mainPot: number;
  sabaccPot: number;
  cubes: [number, number];
  cubesRollSeq: number;
  lastShift: string | null;
  statusMessage: string;
  turnSeatIndex: number | null;
  turnTimerSec: number;
  turnTimeoutSec: number;
  humanCount: number;
  seats: SabaccSeatDTO[];
  winnerSeatIndices: number[];
  winnerSummary: string | null;
}

export interface SabaccTableEvent {
  tableId: SabaccTableId;
  seq: number;
  kind:
    | 'join'
    | 'leave'
    | 'deal'
    | 'draw'
    | 'swap'
    | 'stand'
    | 'fold'
    | 'raise'
    | 'call'
    | 'cubes'
    | 'shift'
    | 'showdown'
    | 'sabacc'
    | 'turn'
    | 'error';
  actorName?: string;
  seatIndex?: number;
  message: string;
  cubes?: [number, number];
}

export interface SabaccPayoutEvent {
  tableId: SabaccTableId;
  playerId: string;
  delta: number; // negative for ante/raise deduction, positive for payout/refund
  reason: 'ante' | 'raise' | 'call' | 'refund' | 'win' | 'sabacc' | 'push';
  handId: number;
  txId: string;
}

interface InternalSeat {
  seatIndex: number;
  playerId: string | null;
  name: string;
  accentColor: string;
  isBot: boolean;
  isReady: boolean;
  status: SabaccSeatStatus;
  bet: number;
  stake: number;
  hand: SabaccCard[];
  wins: number;
  losses: number;
  lastAction: string;
  lastPayout: number;
  isWinner: boolean;
  isPureSabacc: boolean;
  hasRaisedThisRound: boolean;
  actedThisRound: boolean;
}

export interface EngineDispatchOutput {
  changed: boolean;
  payouts: SabaccPayoutEvent[];
  events: SabaccTableEvent[];
  error?: { playerId: string; message: string };
}

const SEAT_ACCENTS = ['#fbbf24', '#38bdf8', '#f472b6', '#34d399'];

function makeEmptyOutput(): EngineDispatchOutput {
  return { changed: false, payouts: [], events: [] };
}

export class SabaccTableEngine {
  public readonly config: SabaccTableConfig;
  public phase: SabaccPhase = 'LOBBY';
  public round = 1;
  public handId = 0;
  public seq = 0;
  public tableStake: number;
  public currentBet = 0;
  public mainPot = 0;
  public sabaccPot: number;
  public cubes: [number, number] = [3, 5];
  public cubesRollSeq = 0;
  public lastShift: string | null = null;
  public statusMessage: string;
  public turnSeatIndex: number | null = null;
  public turnTimerSec = SABACC_TURN_TIMEOUT_SEC;
  public winnerSeatIndices: number[] = [];
  public winnerSummary: string | null = null;

  private readonly rng: () => number;
  private deck: SabaccCard[] = [];
  private cardSeq = 1;
  private txSeq = 1;
  private pendingBotThinkSec = 0;
  private seats: InternalSeat[];

  constructor(tableId: SabaccTableId, rng: () => number = Math.random) {
    this.config = SABACC_TABLE_CONFIGS[tableId];
    this.rng = rng;
    this.tableStake = this.config.minStake;
    this.sabaccPot = this.config.baseSabaccPot;
    this.statusMessage = `Take a seat at ${this.config.label}. Closest to 0 wins!`;
    this.seats = Array.from({ length: SABACC_MAX_SEATS }, (_, idx) => this.makeEmptySeat(idx));
  }

  private makeEmptySeat(seatIndex: number): InternalSeat {
    return {
      seatIndex,
      playerId: null,
      name: '',
      accentColor: SEAT_ACCENTS[seatIndex % SEAT_ACCENTS.length],
      isBot: false,
      isReady: false,
      status: 'empty',
      bet: 0,
      stake: this.tableStake,
      hand: [],
      wins: 0,
      losses: 0,
      lastAction: '',
      lastPayout: 0,
      isWinner: false,
      isPureSabacc: false,
      hasRaisedThisRound: false,
      actedThisRound: false,
    };
  }

  private nextTxId(): string {
    return `${this.config.id}_${this.handId}_${this.txSeq++}`;
  }

  private drawCard(): SabaccCard {
    if (this.deck.length === 0) {
      this.deck = createSabaccDeck(this.rng, this.cardSeq);
      this.cardSeq += 100;
    }
    return this.deck.pop()!;
  }

  private emit(out: EngineDispatchOutput, event: Omit<SabaccTableEvent, 'tableId' | 'seq'>) {
    this.seq += 1;
    out.events.push({
      tableId: this.config.id,
      seq: this.seq,
      ...event,
    });
  }

  public getHumanSeats(): InternalSeat[] {
    return this.seats.filter((s) => s.playerId !== null && !s.isBot);
  }

  public getHumanCount(): number {
    return this.getHumanSeats().length;
  }

  public hasPlayer(playerId: string): boolean {
    return this.seats.some((s) => s.playerId === playerId);
  }

  public getSeatIndexOf(playerId: string): number {
    return this.seats.findIndex((s) => s.playerId === playerId);
  }

  public getOccupiedPlayerIds(): string[] {
    return this.seats.filter((s) => s.playerId !== null && !s.isBot).map((s) => s.playerId!);
  }

  private ensureHouseDealerSync() {
    const humans = this.getHumanSeats();
    const botIdx = this.seats.findIndex((s) => s.isBot);

    if (humans.length === 1) {
      // Solo human gets the house rival seated across the table (slot 2 if free)
      if (botIdx === -1 && this.phase !== 'PLAYING') {
        const preferred = this.seats[2].playerId === null ? 2 : this.seats.findIndex((s) => s.playerId === null);
        if (preferred !== -1) {
          this.seats[preferred] = {
            ...this.makeEmptySeat(preferred),
            playerId: SABACC_DEALER_PLAYER_ID,
            name: this.config.opponentName,
            accentColor: this.config.opponentAccent,
            isBot: true,
            isReady: true,
            status: 'ready',
            stake: this.tableStake,
            lastAction: 'House Rival',
          };
        }
      }
    } else if (humans.length >= 2) {
      // Multiple humans play head-to-head; remove solo bot when not mid-hand
      if (botIdx !== -1 && this.phase !== 'PLAYING') {
        this.seats[botIdx] = this.makeEmptySeat(botIdx);
      }
    } else if (humans.length === 0) {
      // Empty table resets cleanly to fresh LOBBY
      if (botIdx !== -1) {
        this.seats[botIdx] = this.makeEmptySeat(botIdx);
      }
      this.phase = 'LOBBY';
      this.round = 1;
      this.mainPot = 0;
      this.currentBet = 0;
      this.turnSeatIndex = null;
      this.winnerSeatIndices = [];
      this.winnerSummary = null;
      this.lastShift = null;
      this.pendingBotThinkSec = 0;
      this.statusMessage = `Take a seat at ${this.config.label}. Closest to 0 wins!`;
    }
  }

  public join(
    playerId: string,
    name: string,
    accentColor?: string,
    preferredStake?: number
  ): EngineDispatchOutput {
    const out = makeEmptyOutput();
    const existingIdx = this.getSeatIndexOf(playerId);
    if (existingIdx !== -1) {
      const seat = this.seats[existingIdx];
      seat.name = name || seat.name;
      if (accentColor) seat.accentColor = accentColor;
      out.changed = true;
      return out;
    }

    // Pick first empty human seat (prefer slot 0, 1, 3, 2 so solo faces dealer across table!)
    const seatOrder = [0, 1, 3, 2];
    let targetIdx = -1;
    for (const candidate of seatOrder) {
      if (this.seats[candidate].playerId === null) {
        targetIdx = candidate;
        break;
      }
    }
    if (targetIdx === -1) {
      out.error = { playerId, message: `${this.config.label} is full (4/4 seats).` };
      this.emit(out, { kind: 'error', message: out.error.message });
      return out;
    }

    const clampedStake =
      typeof preferredStake === 'number' && Number.isFinite(preferredStake)
        ? Math.max(this.config.minStake, Math.min(this.config.maxStake, Math.round(preferredStake)))
        : this.tableStake;

    const joiningMidHand = this.phase === 'PLAYING';
    this.seats[targetIdx] = {
      ...this.makeEmptySeat(targetIdx),
      playerId,
      name: name || `Spacer ${targetIdx + 1}`,
      accentColor: accentColor || SEAT_ACCENTS[targetIdx % SEAT_ACCENTS.length],
      isBot: false,
      isReady: !joiningMidHand && this.getHumanCount() === 0,
      status: joiningMidHand ? 'waiting' : 'ready',
      stake: clampedStake,
      lastAction: joiningMidHand ? 'Waiting for next hand' : 'Seated',
    };

    if (this.getHumanCount() === 1) {
      this.tableStake = clampedStake;
      this.phase = 'BETTING';
      this.statusMessage = `Set your stake and press Deal to challenge ${this.config.opponentName}.`;
    } else if (this.phase === 'LOBBY') {
      this.phase = 'BETTING';
    } else if (this.phase === 'BETTING') {
      this.statusMessage = `${this.seats[targetIdx].name} joined the table! Ready up to deal.`;
    } else if (joiningMidHand) {
      this.statusMessage = `${this.seats[targetIdx].name} took Seat ${targetIdx + 1} (joining next hand).`;
    }

    this.ensureHouseDealerSync();
    this.emit(out, {
      kind: 'join',
      actorName: this.seats[targetIdx].name,
      seatIndex: targetIdx,
      message: `${this.seats[targetIdx].name} sat down at Seat ${targetIdx + 1}.`,
    });
    out.changed = true;
    return out;
  }

  public leave(playerId: string): EngineDispatchOutput {
    const out = makeEmptyOutput();
    const idx = this.getSeatIndexOf(playerId);
    if (idx === -1) return out;

    const leaving = this.seats[idx];
    const wasInActiveHand =
      this.phase === 'PLAYING' &&
      (leaving.status === 'playing' || leaving.status === 'stood');
    const wasTurn = this.turnSeatIndex === idx;

    this.seats[idx] = this.makeEmptySeat(idx);
    this.emit(out, {
      kind: 'leave',
      actorName: leaving.name,
      seatIndex: idx,
      message: `${leaving.name} left the table.`,
    });

    if (wasInActiveHand) {
      // Leaving mid-hand forfeits their stake into the Sabacc pot boost
      this.sabaccPot += Math.floor(leaving.bet * 0.25);
      const remaining = this.getActiveHandSeats();
      if (remaining.length <= 1) {
        this.resolveShowdown(out);
      } else if (wasTurn) {
        this.advanceTurn(out, false);
      }
    }

    this.ensureHouseDealerSync();
    if (this.getHumanCount() === 1 && this.phase === 'BETTING') {
      this.statusMessage = `Waiting to deal against ${this.config.opponentName}.`;
    }
    out.changed = true;
    return out;
  }

  public setStake(playerId: string, rawStake: number): EngineDispatchOutput {
    const out = makeEmptyOutput();
    const idx = this.getSeatIndexOf(playerId);
    if (idx === -1) return out;
    if (this.phase !== 'BETTING' && this.phase !== 'LOBBY' && this.phase !== 'RESULT') return out;

    const stake = Math.max(
      this.config.minStake,
      Math.min(this.config.maxStake, Math.round(Number.isFinite(rawStake) ? rawStake : this.config.minStake))
    );
    this.tableStake = stake;
    for (const s of this.seats) {
      if (s.playerId !== null) s.stake = stake;
    }
    this.statusMessage = `Table ante set to ${stake} CR.`;
    out.changed = true;
    return out;
  }

  public setReady(playerId: string, ready: boolean): EngineDispatchOutput {
    const out = makeEmptyOutput();
    const idx = this.getSeatIndexOf(playerId);
    if (idx === -1) return out;
    if (this.phase === 'PLAYING') return out;

    const seat = this.seats[idx];
    seat.isReady = ready;
    seat.status = ready ? 'ready' : 'waiting';
    seat.lastAction = ready ? 'Ready' : 'Not Ready';
    this.statusMessage = ready
      ? `${seat.name} is ready.`
      : `${seat.name} is choosing a bet.`;
    out.changed = true;
    return out;
  }

  public nextHand(playerId: string): EngineDispatchOutput {
    const out = makeEmptyOutput();
    const idx = this.getSeatIndexOf(playerId);
    if (idx === -1) return out;
    if (this.phase !== 'RESULT') return out;

    this.phase = 'BETTING';
    this.round = 1;
    this.currentBet = 0;
    this.mainPot = 0;
    this.turnSeatIndex = null;
    this.lastShift = null;
    this.winnerSeatIndices = [];
    this.winnerSummary = null;
    this.pendingBotThinkSec = 0;

    for (const s of this.seats) {
      if (s.playerId === null) continue;
      s.hand = [];
      s.bet = 0;
      s.lastPayout = 0;
      s.isWinner = false;
      s.isPureSabacc = false;
      s.hasRaisedThisRound = false;
      s.actedThisRound = false;
      s.stake = this.tableStake;
      s.isReady = s.isBot || s.playerId === playerId || this.getHumanCount() === 1;
      s.status = s.isReady ? 'ready' : 'waiting';
      s.lastAction = s.isReady ? 'Ready' : 'Waiting';
    }
    this.ensureHouseDealerSync();
    this.statusMessage =
      this.getHumanCount() === 1
        ? `Set stake and Deal Hand #${this.handId + 1}.`
        : `Ready up for Hand #${this.handId + 1} (${this.tableStake} CR ante).`;
    out.changed = true;
    return out;
  }

  public deal(playerId: string, requestedStake?: number): EngineDispatchOutput {
    const out = makeEmptyOutput();
    const idx = this.getSeatIndexOf(playerId);
    if (idx === -1) {
      out.error = { playerId, message: 'Sit down at the table first.' };
      return out;
    }
    if (this.phase === 'PLAYING') {
      return out;
    }

    if (typeof requestedStake === 'number' && Number.isFinite(requestedStake)) {
      const clamped = Math.max(
        this.config.minStake,
        Math.min(this.config.maxStake, Math.round(requestedStake))
      );
      this.tableStake = clamped;
    }

    this.ensureHouseDealerSync();

    // Everyone currently seated (humans + solo house bot if present) enters the hand
    const playersInHand = this.seats.filter((s) => s.playerId !== null);
    if (playersInHand.length < 2) {
      out.error = { playerId, message: 'Waiting for another player to sit down.' };
      return out;
    }

    this.handId += 1;
    this.phase = 'PLAYING';
    this.round = 1;
    this.deck = createSabaccDeck(this.rng, this.cardSeq);
    this.cardSeq += 100;
    this.currentBet = this.tableStake;
    this.mainPot = 0;
    this.sabaccPot += 5;
    this.lastShift = null;
    this.winnerSeatIndices = [];
    this.winnerSummary = null;
    this.pendingBotThinkSec = 0;

    for (const s of this.seats) {
      if (s.playerId === null) continue;
      s.hand = [this.drawCard(), this.drawCard()];
      s.bet = this.tableStake;
      s.stake = this.tableStake;
      s.status = 'playing';
      s.isReady = true;
      s.lastPayout = 0;
      s.isWinner = false;
      s.isPureSabacc = false;
      s.hasRaisedThisRound = false;
      s.actedThisRound = false;
      s.lastAction = `Ante ${this.tableStake}`;
      this.mainPot += this.tableStake;

      if (!s.isBot) {
        out.payouts.push({
          tableId: this.config.id,
          playerId: s.playerId,
          delta: -this.tableStake,
          reason: 'ante',
          handId: this.handId,
          txId: this.nextTxId(),
        });
      }
    }

    // Dealer's side / seat after dealer goes first (human initiator goes first for snappy start)
    this.turnSeatIndex = idx;
    this.turnTimerSec = SABACC_TURN_TIMEOUT_SEC;
    this.statusMessage = `Hand #${this.handId} — Round 1/${SABACC_MAX_ROUNDS}. ${this.seats[idx].name}'s turn!`;

    this.emit(out, {
      kind: 'deal',
      actorName: this.seats[idx].name,
      seatIndex: idx,
      message: `Cards dealt! Main Pot: ${this.mainPot} CR.`,
    });
    out.changed = true;
    return out;
  }

  private getActiveHandSeats(): InternalSeat[] {
    return this.seats.filter(
      (s) => s.playerId !== null && (s.status === 'playing' || s.status === 'stood')
    );
  }

  public performAction(
    playerId: string,
    action: SabaccActionKind,
    opts?: { cardIndex?: number; amount?: number }
  ): EngineDispatchOutput {
    const out = makeEmptyOutput();
    if (this.phase !== 'PLAYING') {
      out.error = { playerId, message: 'No active hand in progress.' };
      return out;
    }

    const idx = this.getSeatIndexOf(playerId);
    if (idx === -1) {
      out.error = { playerId, message: 'You are not seated at this table.' };
      return out;
    }
    if (this.turnSeatIndex !== idx) {
      out.error = { playerId, message: 'Wait for your turn.' };
      return out;
    }

    const seat = this.seats[idx];
    if (seat.status === 'folded' || seat.status === 'waiting' || seat.status === 'empty') {
      return out;
    }

    const toCall = Math.max(0, this.currentBet - seat.bet);

    if (action === 'fold') {
      seat.status = 'folded';
      seat.actedThisRound = true;
      seat.lastAction = 'Folded';
      this.emit(out, {
        kind: 'fold',
        actorName: seat.name,
        seatIndex: idx,
        message: `${seat.name} folded.`,
      });
      const remaining = this.getActiveHandSeats();
      if (remaining.length <= 1) {
        this.resolveShowdown(out);
      } else {
        this.advanceTurn(out, false);
      }
      out.changed = true;
      return out;
    }

    if (action === 'call') {
      if (toCall <= 0) {
        out.error = { playerId, message: 'Nothing to call.' };
        return out;
      }
      seat.bet += toCall;
      this.mainPot += toCall;
      seat.lastAction = `Called +${toCall}`;
      if (!seat.isBot) {
        out.payouts.push({
          tableId: this.config.id,
          playerId,
          delta: -toCall,
          reason: 'call',
          handId: this.handId,
          txId: this.nextTxId(),
        });
      }
      this.statusMessage = `${seat.name} called +${toCall} CR — choose Draw, Swap, or Stand.`;
      this.emit(out, {
        kind: 'call',
        actorName: seat.name,
        seatIndex: idx,
        message: `${seat.name} called ${toCall} CR.`,
      });
      this.turnTimerSec = SABACC_TURN_TIMEOUT_SEC;
      out.changed = true;
      return out;
    }

    if (action === 'raise') {
      if (seat.hasRaisedThisRound) {
        out.error = { playerId, message: 'Already raised this round.' };
        return out;
      }
      const raiseStep = Math.max(
        this.config.minStake,
        Math.min(this.config.maxStake, Math.round(opts?.amount ?? this.tableStake))
      );
      const totalAdd = toCall + raiseStep;
      seat.bet += totalAdd;
      this.currentBet = seat.bet;
      this.mainPot += totalAdd;
      seat.hasRaisedThisRound = true;
      seat.lastAction = `Raised +${raiseStep}`;
      // Anyone else who stood must now respond to the raise (call or fold)
      for (const other of this.seats) {
        if (other.playerId !== null && other.seatIndex !== idx && other.status === 'stood') {
          other.actedThisRound = false;
        }
      }
      if (!seat.isBot) {
        out.payouts.push({
          tableId: this.config.id,
          playerId,
          delta: -totalAdd,
          reason: 'raise',
          handId: this.handId,
          txId: this.nextTxId(),
        });
      }
      this.statusMessage = `${seat.name} raised +${raiseStep} CR (Pot: ${this.mainPot} CR)!`;
      this.emit(out, {
        kind: 'raise',
        actorName: seat.name,
        seatIndex: idx,
        message: `${seat.name} raised +${raiseStep} CR!`,
      });
      this.turnTimerSec = SABACC_TURN_TIMEOUT_SEC;
      out.changed = true;
      return out;
    }

    // Must match current bet before Draw / Swap / Stand
    if (toCall > 0) {
      out.error = { playerId, message: `Call ${toCall} CR or Fold first.` };
      return out;
    }

    if (action === 'draw') {
      if (seat.hand.length >= SABACC_MAX_HAND_SIZE) {
        out.error = { playerId, message: `Hand full (${SABACC_MAX_HAND_SIZE} cards). Swap or Stand.` };
        return out;
      }
      const card = this.drawCard();
      seat.hand.push(card);
      seat.status = 'playing';
      seat.actedThisRound = true;
      seat.lastAction = 'Drew a card';
      this.emit(out, {
        kind: 'draw',
        actorName: seat.name,
        seatIndex: idx,
        message: `${seat.name} drew a card.`,
      });
      this.advanceTurn(out, false);
      out.changed = true;
      return out;
    }

    if (action === 'swap') {
      const cardIdx = opts?.cardIndex ?? -1;
      if (!Number.isInteger(cardIdx) || cardIdx < 0 || cardIdx >= seat.hand.length) {
        out.error = { playerId, message: 'Select a valid card to swap.' };
        return out;
      }
      const oldCard = seat.hand[cardIdx];
      const newCard = this.drawCard();
      seat.hand[cardIdx] = newCard;
      seat.status = 'playing';
      seat.actedThisRound = true;
      seat.lastAction = seat.isBot
        ? 'Swapped a card'
        : `Swapped a card`;
      this.emit(out, {
        kind: 'swap',
        actorName: seat.name,
        seatIndex: idx,
        message: seat.isBot
          ? `${seat.name} swapped a card.`
          : `${seat.name} swapped a card (${oldCard.label} → new).`,
      });
      this.advanceTurn(out, false);
      out.changed = true;
      return out;
    }

    if (action === 'stand') {
      seat.status = 'stood';
      seat.actedThisRound = true;
      seat.lastAction = 'Stood';
      this.emit(out, {
        kind: 'stand',
        actorName: seat.name,
        seatIndex: idx,
        message: `${seat.name} stands.`,
      });
      this.advanceTurn(out, false);
      out.changed = true;
      return out;
    }

    return out;
  }

  private advanceTurn(out: EngineDispatchOutput, forceAdvanceRound: boolean) {
    const active = this.getActiveHandSeats();
    if (active.length <= 1) {
      this.resolveShowdown(out);
      return;
    }

    const anyoneOwesCall = active.some((s) => s.bet < this.currentBet);
    const allStoodAndMatched = !anyoneOwesCall && active.every((s) => s.status === 'stood');
    if (allStoodAndMatched) {
      this.resolveShowdown(out);
      return;
    }

    // Check if everyone who still needs to act this round has acted
    const needsTurn = active.filter((s) => s.bet < this.currentBet || !s.actedThisRound);

    if (!forceAdvanceRound && needsTurn.length > 0) {
      const start = this.turnSeatIndex ?? 0;
      for (let offset = 1; offset <= SABACC_MAX_SEATS; offset++) {
        const candidateIdx = (start + offset) % SABACC_MAX_SEATS;
        const cand = this.seats[candidateIdx];
        if (
          cand.playerId !== null &&
          (cand.status === 'playing' || cand.status === 'stood') &&
          (cand.bet < this.currentBet || !cand.actedThisRound)
        ) {
          this.turnSeatIndex = candidateIdx;
          this.turnTimerSec = SABACC_TURN_TIMEOUT_SEC;
          this.statusMessage = cand.isBot
            ? `${cand.name} is considering a move...`
            : `Round ${this.round}/${SABACC_MAX_ROUNDS} — ${cand.name}'s turn!`;
          if (cand.isBot) {
            this.pendingBotThinkSec = 0.95;
          }
          this.emit(out, {
            kind: 'turn',
            actorName: cand.name,
            seatIndex: candidateIdx,
            message: `${cand.name}'s turn.`,
          });
          return;
        }
      }
    }

    // End of round! Check if showdown or roll Chance Cubes -> next round
    if (this.round >= SABACC_MAX_ROUNDS) {
      this.resolveShowdown(out);
      return;
    }

    // Roll Chance Cubes!
    const d1 = 1 + Math.floor(this.rng() * 6);
    const d2 = 1 + Math.floor(this.rng() * 6);
    this.cubes = [d1, d2];
    this.cubesRollSeq += 1;
    this.emit(out, {
      kind: 'cubes',
      message: `Chance Cubes rolled ${d1} & ${d2}.`,
      cubes: [d1, d2],
    });

    if (d1 === d2) {
      // Iconic SABACC SHIFT! Swap one random card from every non-folded player's hand
      for (const s of active) {
        if (s.hand.length > 0) {
          const shiftIdx = Math.floor(this.rng() * s.hand.length) % s.hand.length;
          s.hand[shiftIdx] = this.drawCard();
        }
        // Shift breaks stands so everyone gets a tactical reaction next round
        if (s.status === 'stood') s.status = 'playing';
      }
      this.lastShift = `SABACC SHIFT! Doubles (${d1}·${d2}) scrambled a card in every hand!`;
      this.emit(out, {
        kind: 'shift',
        message: this.lastShift,
        cubes: [d1, d2],
      });
    } else {
      this.lastShift = null;
    }

    this.round += 1;
    for (const s of active) {
      s.actedThisRound = false;
      s.hasRaisedThisRound = false;
      // If a player already stood and no Shift happened, auto-skip them? No, allow them to react or keep stood.
    }

    // Pick first active non-folded player for the new round
    const firstActive = active.find((s) => s.status !== 'stood') ?? active[0];
    this.turnSeatIndex = firstActive.seatIndex;
    this.turnTimerSec = SABACC_TURN_TIMEOUT_SEC;
    if (firstActive.isBot) {
      this.pendingBotThinkSec = 1.05;
    }
    this.statusMessage = this.lastShift
      ? `${this.lastShift} Round ${this.round}/${SABACC_MAX_ROUNDS}.`
      : `Round ${this.round}/${SABACC_MAX_ROUNDS} — ${firstActive.name}'s turn!`;
  }

  private resolveShowdown(out: EngineDispatchOutput) {
    this.phase = 'RESULT';
    this.turnSeatIndex = null;
    this.pendingBotThinkSec = 0;

    const contenders = this.getActiveHandSeats();
    if (contenders.length === 0) {
      this.winnerSeatIndices = [];
      this.winnerSummary = 'Hand cancelled.';
      this.statusMessage = 'Hand ended with no contenders.';
      return;
    }

    if (contenders.length === 1) {
      const winner = contenders[0];
      winner.isWinner = true;
      winner.wins += 1;
      const pure = sumSabaccHand(winner.hand) === 0;
      winner.isPureSabacc = pure;
      const bonus = pure ? this.sabaccPot : 0;
      const payout = this.mainPot + bonus;
      winner.lastPayout = payout;
      if (pure) this.sabaccPot = this.config.baseSabaccPot;

      for (const s of this.seats) {
        if (s.playerId !== null && s.seatIndex !== winner.seatIndex && s.status === 'folded') {
          s.losses += 1;
        }
      }

      if (!winner.isBot && winner.playerId) {
        out.payouts.push({
          tableId: this.config.id,
          playerId: winner.playerId,
          delta: payout,
          reason: pure ? 'sabacc' : 'win',
          handId: this.handId,
          txId: this.nextTxId(),
        });
      }

      this.winnerSeatIndices = [winner.seatIndex];
      this.winnerSummary = `${winner.name} wins ${payout} CR (last player standing)`;
      this.statusMessage = this.winnerSummary;
      this.emit(out, {
        kind: pure ? 'sabacc' : 'showdown',
        actorName: winner.name,
        seatIndex: winner.seatIndex,
        message: this.winnerSummary,
      });
      return;
    }

    // Rank contenders from best to worst using compareSabaccHands
    const ranked = [...contenders].sort((a, b) => compareSabaccHands(b.hand, a.hand));
    const best = ranked[0];
    const winners = ranked.filter((s) => compareSabaccHands(s.hand, best.hand) === 0);
    const bestTotal = sumSabaccHand(best.hand);
    const isPureSabacc = bestTotal === 0;
    const bonusPool = isPureSabacc ? this.sabaccPot : 0;
    const totalPool = this.mainPot + bonusPool;
    const share = Math.floor(totalPool / winners.length);
    const remainder = totalPool - share * winners.length;

    if (isPureSabacc) {
      this.sabaccPot = this.config.baseSabaccPot;
    }

    this.winnerSeatIndices = winners.map((w) => w.seatIndex);
    const winnerSet = new Set(this.winnerSeatIndices);

    winners.forEach((w, i) => {
      const payout = share + (i === 0 ? remainder : 0);
      w.isWinner = true;
      w.isPureSabacc = isPureSabacc;
      w.lastPayout = payout;
      if (winners.length === 1) {
        w.wins += 1;
      }
      if (!w.isBot && w.playerId) {
        out.payouts.push({
          tableId: this.config.id,
          playerId: w.playerId,
          delta: payout,
          reason: isPureSabacc ? 'sabacc' : winners.length > 1 ? 'push' : 'win',
          handId: this.handId,
          txId: this.nextTxId(),
        });
      }
    });

    for (const s of this.seats) {
      if (s.playerId !== null && !winnerSet.has(s.seatIndex) && s.status !== 'waiting') {
        s.losses += 1;
      }
    }

    if (isPureSabacc && winners.length === 1) {
      this.winnerSummary = `PURE SABACC (0)! ${best.name} sweeps ${totalPool} CR (+${bonusPool} Sabacc Pot)!`;
      this.emit(out, {
        kind: 'sabacc',
        actorName: best.name,
        seatIndex: best.seatIndex,
        message: this.winnerSummary,
      });
    } else if (winners.length > 1) {
      const names = winners.map((w) => w.name).join(' & ');
      this.winnerSummary = `Split Pot! ${names} tie at ${bestTotal >= 0 ? `+${bestTotal}` : bestTotal} (${share} CR each)`;
      this.emit(out, {
        kind: 'showdown',
        message: this.winnerSummary,
      });
    } else {
      const fmtTotal = bestTotal > 0 ? `+${bestTotal}` : `${bestTotal}`;
      this.winnerSummary = `${best.name} wins ${totalPool} CR with ${fmtTotal}!`;
      this.emit(out, {
        kind: 'showdown',
        actorName: best.name,
        seatIndex: best.seatIndex,
        message: this.winnerSummary,
      });
    }
    this.statusMessage = this.winnerSummary;
  }

  private performBotMove(bot: InternalSeat): EngineDispatchOutput {
    const toCall = Math.max(0, this.currentBet - bot.bet);
    if (toCall > 0) {
      const absTot = Math.abs(sumSabaccHand(bot.hand));
      if (absTot <= 6 || this.rng() < 0.72) {
        return this.performAction(bot.playerId!, 'call');
      }
      return this.performAction(bot.playerId!, 'fold');
    }

    const total = sumSabaccHand(bot.hand);
    const absD = Math.abs(total);
    if (absD <= 1) {
      return this.performAction(bot.playerId!, 'stand');
    }
    if (bot.hand.length < 4 && absD >= 4 && this.rng() < 0.62) {
      return this.performAction(bot.playerId!, 'draw');
    }

    // Find worst card whose removal minimizes |sum|
    let worstIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < bot.hand.length; i++) {
      let rest = 0;
      for (let j = 0; j < bot.hand.length; j++) {
        if (j !== i) rest += bot.hand[j].value;
      }
      if (Math.abs(rest) < bestScore) {
        bestScore = Math.abs(rest);
        worstIdx = i;
      }
    }
    if (bestScore < absD) {
      return this.performAction(bot.playerId!, 'swap', { cardIndex: worstIdx });
    }
    return this.performAction(bot.playerId!, 'stand');
  }

  /**
   * Advances turn countdown & house rival AI delay.
   * Call periodically (e.g. 10 Hz from Host or animation loop in solo mode).
   */
  public step(dtSec: number): EngineDispatchOutput {
    const out = makeEmptyOutput();
    if (this.phase !== 'PLAYING' || this.turnSeatIndex === null) return out;
    const clamped = Math.max(0, Math.min(2, dtSec));
    const seat = this.seats[this.turnSeatIndex];
    if (!seat || seat.playerId === null) {
      this.advanceTurn(out, false);
      out.changed = true;
      return out;
    }

    if (seat.isBot) {
      this.pendingBotThinkSec -= clamped;
      if (this.pendingBotThinkSec <= 0) {
        return this.performBotMove(seat);
      }
      return out;
    }

    const prevWhole = Math.ceil(this.turnTimerSec);
    this.turnTimerSec = Math.max(0, this.turnTimerSec - clamped);
    const nextWhole = Math.ceil(this.turnTimerSec);
    if (nextWhole !== prevWhole) {
      out.changed = true;
    }

    if (this.turnTimerSec <= 0) {
      const toCall = Math.max(0, this.currentBet - seat.bet);
      const fallbackAction: SabaccActionKind = toCall > 0 ? 'fold' : 'stand';
      const autoOut = this.performAction(seat.playerId, fallbackAction);
      autoOut.changed = true;
      return autoOut;
    }
    return out;
  }

  /**
   * Returns a viewer-sanitized table snapshot:
   * - Viewer ALWAYS sees their own cards and hand total.
   * - Opponents' hole cards remain hidden (hand: [], handTotal: null) until RESULT showdown!
   */
  public getDTOForViewer(viewerId: string | null): SabaccTableDTO {
    const revealAll = this.phase === 'RESULT';
    return {
      tableId: this.config.id,
      tableLabel: this.config.label,
      dealerName: this.config.opponentName,
      dealerTitle: this.config.opponentTitle,
      dealerAccent: this.config.opponentAccent,
      dealerKind: this.config.dealerKind,
      phase: this.phase,
      round: this.round,
      maxRounds: SABACC_MAX_ROUNDS,
      handId: this.handId,
      seq: this.seq,
      tableStake: this.tableStake,
      currentBet: this.currentBet,
      minStake: this.config.minStake,
      maxStake: this.config.maxStake,
      mainPot: this.mainPot,
      sabaccPot: this.sabaccPot,
      cubes: [this.cubes[0], this.cubes[1]],
      cubesRollSeq: this.cubesRollSeq,
      lastShift: this.lastShift,
      statusMessage: this.statusMessage,
      turnSeatIndex: this.turnSeatIndex,
      turnTimerSec: Math.ceil(this.turnTimerSec),
      turnTimeoutSec: SABACC_TURN_TIMEOUT_SEC,
      humanCount: this.getHumanCount(),
      winnerSeatIndices: [...this.winnerSeatIndices],
      winnerSummary: this.winnerSummary,
      seats: this.seats.map((s) => {
        const isSelf = viewerId !== null && s.playerId === viewerId;
        const canSeeCards = isSelf || (revealAll && s.status !== 'folded' && s.status !== 'waiting');
        return {
          seatIndex: s.seatIndex,
          playerId: s.playerId,
          name: s.name,
          accentColor: s.accentColor,
          isBot: s.isBot,
          isReady: s.isReady,
          status: s.status,
          bet: s.bet,
          stake: s.stake,
          cardCount: s.hand.length,
          hand: canSeeCards ? s.hand.map((c) => ({ ...c })) : [],
          handTotal: canSeeCards && s.hand.length > 0 ? sumSabaccHand(s.hand) : null,
          wins: s.wins,
          losses: s.losses,
          lastAction: s.lastAction,
          isTurn: this.phase === 'PLAYING' && this.turnSeatIndex === s.seatIndex,
          lastPayout: s.lastPayout,
          isWinner: s.isWinner,
          isPureSabacc: s.isPureSabacc,
          hasRaisedThisRound: s.hasRaisedThisRound,
        };
      }),
    };
  }
}
