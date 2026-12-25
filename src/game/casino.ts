import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import { buildCitizenNPC, type CitizenActor } from './actors';
import type { BoxCollider, CircleCollider } from './wastesAndArena';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
} from './uvTiling';
import {
  createBeveledBoxGeo,
  createSlotCabinetGeo,
  createTurnedPostGeo,
} from './sculptedProps';

// ============================================================================
// 1. SABACC CARD GAME ENGINE (Corellian / Classic Outer Rim Rules)
// ============================================================================

export type SabaccSuit = 'Sand' | 'Flask' | 'Saber' | 'Stave' | 'Coin' | 'Sylop';

export interface SabaccCard {
  id: number;
  value: number; // -10..-1, 0 (Sylop), +1..+10
  suit: SabaccSuit;
  label: string;
}

export type SabaccPhase = 'BETTING' | 'PLAYING' | 'RESULT';

export interface SabaccSnapshot {
  phase: SabaccPhase;
  round: number;
  maxRounds: number;
  wager: number;
  mainPot: number;
  sabaccPot: number;
  playerHand: SabaccCard[];
  playerTotal: number;
  playerStood: boolean;
  dealerHand: SabaccCard[];
  dealerTotal: number | null; // hidden until RESULT
  dealerStood: boolean;
  swapMode: boolean;
  lastShift: string | null;
  statusMessage: string;
  lastOutcome: 'win' | 'sabacc' | 'loss' | 'push' | 'fold' | null;
  handsPlayed: number;
}

let cardIdCounter = 1;

function createSabaccDeck(): SabaccCard[] {
  const deck: SabaccCard[] = [];
  const posSuits: SabaccSuit[] = ['Sand', 'Flask', 'Saber'];
  const negSuits: SabaccSuit[] = ['Stave', 'Coin'];
  // Positive 1..10 (2 copies each suite mix -> 30 positive)
  for (let v = 1; v <= 10; v++) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: cardIdCounter++, value: v, suit: posSuits[s], label: `+${v}` });
    }
  }
  // Negative -1..-10 (3 copies across negative suits -> 30 negative)
  for (let v = -1; v >= -10; v--) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: cardIdCounter++, value: v, suit: negSuits[s % 2], label: `${v}` });
    }
  }
  // Two iconic 0 Sylop wild cards
  deck.push({ id: cardIdCounter++, value: 0, suit: 'Sylop', label: '0' });
  deck.push({ id: cardIdCounter++, value: 0, suit: 'Sylop', label: '0' });

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function sumHand(hand: SabaccCard[]): number {
  return hand.reduce((acc, c) => acc + c.value, 0);
}

export class SabaccEngine {
  public phase: SabaccPhase = 'BETTING';
  public round = 1;
  public readonly maxRounds = 3;
  public wager = 25;
  public mainPot = 0;
  public sabaccPot = 120;
  public playerHand: SabaccCard[] = [];
  public dealerHand: SabaccCard[] = [];
  public playerStood = false;
  public dealerStood = false;
  public swapMode = false;
  public lastShift: string | null = null;
  public statusMessage = 'Set your stake and deal into Krayt\'s Luck Sabacc.';
  public lastOutcome: SabaccSnapshot['lastOutcome'] = null;
  public handsPlayed = 0;

  private deck: SabaccCard[] = [];
  private audioCtx: AudioContext | null = null;

  private ensureAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private playTone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, muted: boolean) {
    if (muted) return;
    const ctx = this.ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private drawCard(): SabaccCard {
    if (this.deck.length === 0) this.deck = createSabaccDeck();
    return this.deck.pop()!;
  }

  public deal(amount: number, availableCredits: number, muted: boolean): number {
    const bet = Math.floor(Math.min(availableCredits, Math.max(5, amount)));
    if (availableCredits < 5 || bet <= 0) {
      this.statusMessage = 'Need at least 5 CR to sit at the Sabacc table.';
      return 0;
    }
    this.wager = bet;
    this.mainPot = bet * 2;
    this.sabaccPot += 5;
    this.deck = createSabaccDeck();
    this.playerHand = [this.drawCard(), this.drawCard()];
    this.dealerHand = [this.drawCard(), this.drawCard()];
    this.round = 1;
    this.playerStood = false;
    this.dealerStood = false;
    this.swapMode = false;
    this.lastShift = null;
    this.lastOutcome = null;
    this.phase = 'PLAYING';
    this.statusMessage = `Round 1/${this.maxRounds} — Closest to 0 wins! Draw, Swap, or Stand.`;
    this.playTone(460, 720, 0.08, 'triangle', 0.06, muted);
    return bet;
  }

  public toggleSwapMode(): void {
    if (this.phase !== 'PLAYING' || this.playerStood) return;
    this.swapMode = !this.swapMode;
    this.statusMessage = this.swapMode
      ? 'Click a card in your hand to swap it with the deck.'
      : `Round ${this.round}/${this.maxRounds} — Choose your move.`;
  }

  public draw(muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING' || this.playerStood) return { payout: 0 };
    if (this.playerHand.length >= 5) {
      this.statusMessage = 'Hand full (5 cards) — Swap a card or Stand.';
      return { payout: 0 };
    }
    this.swapMode = false;
    this.playerHand.push(this.drawCard());
    this.playTone(520, 840, 0.07, 'triangle', 0.06, muted);
    return this.advanceTurn('You drew a card.', muted);
  }

  public swapCard(index: number, muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING' || this.playerStood) return { payout: 0 };
    if (index < 0 || index >= this.playerHand.length) return { payout: 0 };
    this.swapMode = false;
    const oldCard = this.playerHand[index];
    this.playerHand[index] = this.drawCard();
    this.playTone(620, 380, 0.09, 'sine', 0.06, muted);
    return this.advanceTurn(`You swapped ${oldCard.label} for ${this.playerHand[index].label}.`, muted);
  }

  public stand(muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING') return { payout: 0 };
    this.swapMode = false;
    this.playerStood = true;
    this.playTone(320, 320, 0.08, 'sine', 0.05, muted);
    return this.advanceTurn('You stand.', muted);
  }

  public fold(muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING') return { payout: 0 };
    this.swapMode = false;
    this.sabaccPot += Math.floor(this.wager * 0.5);
    this.phase = 'RESULT';
    this.lastOutcome = 'fold';
    this.handsPlayed += 1;
    this.statusMessage = `You folded. Lost ${this.wager} CR.`;
    this.playTone(260, 140, 0.22, 'sawtooth', 0.05, muted);
    return { payout: 0 };
  }

  private dealerAct(): string {
    if (this.dealerStood) return 'Dealer stands.';
    const dTotal = sumHand(this.dealerHand);
    const absD = Math.abs(dTotal);
    if (absD <= 1) {
      this.dealerStood = true;
      return 'Dealer stands.';
    }
    // Find card whose removal gets dealer closest to 0, or draw if far from 0
    if (this.dealerHand.length < 4 && absD >= 4 && Math.random() < 0.65) {
      this.dealerHand.push(this.drawCard());
      return 'Dealer draws a card.';
    }
    let worstIdx = 0;
    let bestScore = Infinity;
    this.dealerHand.forEach((_, idx) => {
      const rest = this.dealerHand.reduce((s, c, j) => (j === idx ? s : s + c.value), 0);
      if (Math.abs(rest) < bestScore) {
        bestScore = Math.abs(rest);
        worstIdx = idx;
      }
    });
    if (bestScore < absD) {
      this.dealerHand[worstIdx] = this.drawCard();
      return 'Dealer swaps a card.';
    }
    this.dealerStood = true;
    return 'Dealer stands.';
  }

  private advanceTurn(playerNote: string, muted: boolean): { payout: number } {
    const dealerNote = this.dealerAct();
    if (this.round >= this.maxRounds || (this.playerStood && this.dealerStood)) {
      return this.resolveShowdown(muted);
    }

    // Dramatic Chance Cubes roll -> Sabacc Shift!
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    if (d1 === d2 || Math.random() < 0.16) {
      const idx = Math.floor(Math.random() * this.playerHand.length);
      const old = this.playerHand[idx];
      this.playerHand[idx] = this.drawCard();
      this.lastShift = `Sabacc Shift! (${d1}·${d2}) ${old.label} shifted → ${this.playerHand[idx].label}`;
      this.playTone(300, 960, 0.2, 'triangle', 0.06, muted);
    } else {
      this.lastShift = null;
    }

    this.round += 1;
    this.statusMessage = `${playerNote} ${dealerNote} Round ${this.round}/${this.maxRounds}.`;
    return { payout: 0 };
  }

  private resolveShowdown(muted: boolean): { payout: number } {
    this.phase = 'RESULT';
    this.handsPlayed += 1;
    const pTotal = sumHand(this.playerHand);
    const dTotal = sumHand(this.dealerHand);
    const pAbs = Math.abs(pTotal);
    const dAbs = Math.abs(dTotal);

    let winner: 'player' | 'dealer' | 'push' = 'push';
    if (pAbs < dAbs) winner = 'player';
    else if (dAbs < pAbs) winner = 'dealer';
    else if (this.playerHand.length > this.dealerHand.length) winner = 'player';
    else if (this.dealerHand.length > this.playerHand.length) winner = 'dealer';
    else if (pTotal > dTotal) winner = 'player';
    else if (dTotal > pTotal) winner = 'dealer';

    if (winner === 'player') {
      const pureSabacc = pTotal === 0;
      const bonus = pureSabacc ? this.sabaccPot : 0;
      const payout = this.mainPot + bonus;
      if (pureSabacc) {
        this.sabaccPot = 120;
        this.lastOutcome = 'sabacc';
        this.statusMessage = `PURE SABACC (0)! You win ${this.mainPot} + ${bonus} CR Sabacc Pot!`;
        this.playTone(523, 1046, 0.35, 'triangle', 0.09, muted);
      } else {
        this.lastOutcome = 'win';
        this.statusMessage = `You win ${payout} CR! (${pTotal} vs Dealer ${dTotal})`;
        this.playTone(440, 660, 0.24, 'triangle', 0.07, muted);
      }
      return { payout };
    }
    if (winner === 'push') {
      this.lastOutcome = 'push';
      this.statusMessage = `Push! (${pTotal} vs ${dTotal}) Stake returned.`;
      this.playTone(392, 392, 0.14, 'sine', 0.06, muted);
      return { payout: this.wager };
    }
    this.lastOutcome = 'loss';
    this.statusMessage = `Dealer wins (${dTotal} vs your ${pTotal}).`;
    this.playTone(290, 140, 0.26, 'sawtooth', 0.06, muted);
    return { payout: 0 };
  }

  public getSnapshot(): SabaccSnapshot {
    return {
      phase: this.phase,
      round: this.round,
      maxRounds: this.maxRounds,
      wager: this.wager,
      mainPot: this.mainPot,
      sabaccPot: this.sabaccPot,
      playerHand: this.playerHand.map((c) => ({ ...c })),
      playerTotal: sumHand(this.playerHand),
      playerStood: this.playerStood,
      dealerHand: this.phase === 'RESULT' ? this.dealerHand.map((c) => ({ ...c })) : [],
      dealerTotal: this.phase === 'RESULT' ? sumHand(this.dealerHand) : null,
      dealerStood: this.dealerStood,
      swapMode: this.swapMode,
      lastShift: this.lastShift,
      statusMessage: this.statusMessage,
      lastOutcome: this.lastOutcome,
      handsPlayed: this.handsPlayed,
    };
  }
}

// ============================================================================
// 2. KRAYT'S LUCK GRAND CASINO & SABACC PALACE (Multi-Story Neon Edition)
// ============================================================================

export const CASINO_RADIUS = 33.2;
export const CASINO_LEVEL_2_Y = 5.6;
export const CASINO_LEVEL_3_Y = 11.2;

export type CasinoFloor = 0 | 1 | 2;

export interface SlotMachineObject {
  id: string;
  group: THREE.Group;
  leverPivot: THREE.Group;
  reels: THREE.Mesh[];
  reelsSpinning: boolean;
  reelAngles: [number, number, number];
  reelSpeeds: [number, number, number];
  spinTimer: number;
  pos: THREE.Vector3;
  cost: number;
  resultIndices: [number, number, number];
  payoutPending: boolean;
  floor: CasinoFloor;
  beaconMat?: THREE.MeshBasicMaterial;
}

export interface CasinoTableDef {
  id: string;
  engineTableId: 'sabacc_center' | 'sabacc_west' | 'sabacc_east';
  x: number;
  y: number;
  z: number;
  label: string;
  floor: CasinoFloor;
}

export interface CasinoBarDef {
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
  drinkName: string;
  cost: number;
  healAmount: number;
  energyAmount: number;
  floor: CasinoFloor;
}

export interface CasinoNeonPulse {
  mat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
  altColor: THREE.Color;
  speed: number;
  phase: number;
}

export interface CasinoBuildResult {
  group: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  floorCircles: [CircleCollider[], CircleCollider[], CircleCollider[]];
  floorBoxes: [BoxCollider[], BoxCollider[], BoxCollider[]];
  citizens: CitizenActor[];
  citizenBaseY: number[];
  holoRings: THREE.Mesh[];
  holoBaseYs: number[];
  chandelierRings: THREE.Mesh[];
  eqBars: THREE.Mesh[];
  neonPulses: CasinoNeonPulse[];
  slotMachines: SlotMachineObject[];
  slotJackpotLight: THREE.PointLight;
  pitLight: THREE.PointLight;
  centerChandelierLight: THREE.PointLight;
  tablePositions: CasinoTableDef[];
  bars: CasinoBarDef[];
}

// Stair geometry constants (polar coordinates: theta = atan2(x, z), 0 = +Z North, ±PI = -Z South)
const L1_STAIR_R_IN = 13.0;
const L1_STAIR_R_OUT = 17.8;
const L1_STAIR_T_BOT = 2.55; // South-West / South-East floor landing (y = 0)
const L1_STAIR_T_TOP = 1.60; // West / East top landing (y = 5.6)
const L1_BRIDGE_T_MIN = 1.30;
const L1_BRIDGE_T_MAX = 1.64;
const L1_BRIDGE_R_OUT = 19.6;

const L2_DECK_R_IN = 18.2;
const L2_STAIR_R_IN = 18.3;
const L2_STAIR_R_OUT = 22.1;
const L2_STAIR_T_BOT = 1.10; // West-North / East-North floor 2 landing (y = 5.6)
const L2_STAIR_T_TOP = 0.34; // North top landing (y = 11.2)
const L2_BRIDGE_T_MIN = 0.10;
const L2_BRIDGE_T_MAX = 0.38;
const L2_BRIDGE_R_OUT = 23.6;

const L3_DECK_R_IN = 22.2;

/**
 * Computes exact walkable floor height inside the 3-story casino based on current player Y.
 * Smoothly tracks sweeping arc stairs between Ground (0), Level 2 (5.6), and Level 3 (11.2)
 * without snapping through ceilings or trapping players under ramps.
 */
export function getCasinoHeight(x: number, z: number, currentY = 0): number {
  const r = Math.hypot(x, z);
  const absT = Math.abs(Math.atan2(x, z));
  const stepUpLimit = currentY + 1.48;
  let bestY = 0;

  // 1. Level 3 Sky-VIP Deck & Top Bridge
  if (r >= L3_DECK_R_IN && r <= CASINO_RADIUS + 0.5) {
    if (CASINO_LEVEL_3_Y <= stepUpLimit && CASINO_LEVEL_3_Y > bestY) {
      bestY = CASINO_LEVEL_3_Y;
    }
  }
  if (
    r >= L2_STAIR_R_IN &&
    r <= L2_BRIDGE_R_OUT &&
    absT >= L2_BRIDGE_T_MIN &&
    absT <= L2_BRIDGE_T_MAX
  ) {
    if (CASINO_LEVEL_3_Y <= stepUpLimit && CASINO_LEVEL_3_Y > bestY) {
      bestY = CASINO_LEVEL_3_Y;
    }
  }

  // 2. Upper Arc Stairs (Level 2 <-> Level 3)
  if (
    r >= L2_STAIR_R_IN &&
    r <= L2_STAIR_R_OUT &&
    absT >= L2_STAIR_T_TOP &&
    absT <= L2_STAIR_T_BOT
  ) {
    const t = (L2_STAIR_T_BOT - absT) / (L2_STAIR_T_BOT - L2_STAIR_T_TOP);
    const stairY = CASINO_LEVEL_2_Y + THREE.MathUtils.clamp(t, 0, 1) * (CASINO_LEVEL_3_Y - CASINO_LEVEL_2_Y);
    if (stairY <= stepUpLimit && stairY > bestY) {
      bestY = stairY;
    }
  }

  // 3. Level 2 Mezzanine Deck & Lower Top Bridge
  if (r >= L2_DECK_R_IN && r <= CASINO_RADIUS + 0.5) {
    if (CASINO_LEVEL_2_Y <= stepUpLimit && CASINO_LEVEL_2_Y > bestY) {
      bestY = CASINO_LEVEL_2_Y;
    }
  }
  if (
    r >= L1_STAIR_R_IN &&
    r <= L1_BRIDGE_R_OUT &&
    absT >= L1_BRIDGE_T_MIN &&
    absT <= L1_BRIDGE_T_MAX
  ) {
    if (CASINO_LEVEL_2_Y <= stepUpLimit && CASINO_LEVEL_2_Y > bestY) {
      bestY = CASINO_LEVEL_2_Y;
    }
  }

  // 4. Lower Arc Stairs (Ground <-> Level 2)
  if (
    r >= L1_STAIR_R_IN &&
    r <= L1_STAIR_R_OUT &&
    absT >= L1_STAIR_T_TOP &&
    absT <= L1_STAIR_T_BOT
  ) {
    const t = (L1_STAIR_T_BOT - absT) / (L1_STAIR_T_BOT - L1_STAIR_T_TOP);
    const stairY = THREE.MathUtils.clamp(t, 0, 1) * CASINO_LEVEL_2_Y;
    if (stairY <= stepUpLimit && stairY > bestY) {
      bestY = stairY;
    }
  }

  return bestY;
}

/**
 * Floor-aware perimeter, balustrade, and prop collision resolver for the 3-story casino.
 */
export function resolveCasinoCollisions(
  x: number,
  z: number,
  y: number,
  playerRadius: number,
  floorCircles: [CircleCollider[], CircleCollider[], CircleCollider[]],
  floorBoxes: [BoxCollider[], BoxCollider[], BoxCollider[]]
): [number, number] {
  let nx = x;
  let nz = z;

  const r = Math.hypot(nx, nz);
  const absT = Math.abs(Math.atan2(nx, nz));
  const maxR = CASINO_RADIUS - 0.9;
  const inExitPortal = y < 2.2 && Math.abs(nx) < 2.4 && nz < -26.5;

  if (r > maxR && !inExitPortal) {
    nx = (nx / r) * maxR;
    nz = (nz / r) * maxR;
  }

  // Keep player safely inside balcony railings and stair corridors
  const onL1Stair =
    y > 0.65 &&
    y < CASINO_LEVEL_2_Y - 0.55 &&
    absT >= L1_STAIR_T_TOP - 0.08 &&
    absT <= L1_STAIR_T_BOT + 0.08;
  const onL2Stair =
    y > CASINO_LEVEL_2_Y + 0.65 &&
    y < CASINO_LEVEL_3_Y - 0.55 &&
    absT >= L2_STAIR_T_TOP - 0.08 &&
    absT <= L2_STAIR_T_BOT + 0.08;

  if (onL1Stair) {
    const cr = Math.hypot(nx, nz);
    const clampedR = THREE.MathUtils.clamp(cr, L1_STAIR_R_IN + 0.55, L1_STAIR_R_OUT - 0.55);
    if (cr > 0.001 && cr !== clampedR) {
      nx = (nx / cr) * clampedR;
      nz = (nz / cr) * clampedR;
    }
  } else if (onL2Stair) {
    const cr = Math.hypot(nx, nz);
    const clampedR = THREE.MathUtils.clamp(cr, L2_STAIR_R_IN + 0.55, L2_STAIR_R_OUT - 0.55);
    if (cr > 0.001 && cr !== clampedR) {
      nx = (nx / cr) * clampedR;
      nz = (nz / cr) * clampedR;
    }
  } else if (y >= CASINO_LEVEL_3_Y - 0.9) {
    const inUpperTopOpen = absT >= L2_BRIDGE_T_MIN - 0.04 && absT <= L2_BRIDGE_T_MAX + 0.04;
    const cr = Math.hypot(nx, nz);
    const minR = inUpperTopOpen ? L2_STAIR_R_IN + 0.55 : L3_DECK_R_IN + 0.55;
    if (cr < minR && cr > 0.001) {
      nx = (nx / cr) * minR;
      nz = (nz / cr) * minR;
    }
  } else if (y >= CASINO_LEVEL_2_Y - 0.9) {
    const inLowerTopOpen = absT >= L1_BRIDGE_T_MIN - 0.04 && absT <= L1_BRIDGE_T_MAX + 0.04;
    const cr = Math.hypot(nx, nz);
    const minR = inLowerTopOpen ? L1_STAIR_R_IN + 0.55 : L2_DECK_R_IN + 0.55;
    if (cr < minR && cr > 0.001) {
      nx = (nx / cr) * minR;
      nz = (nz / cr) * minR;
    }
  }

  // Pick collider bucket matching player's active floor
  const floorIdx: CasinoFloor =
    y >= CASINO_LEVEL_3_Y - 1.2 ? 2 : y >= CASINO_LEVEL_2_Y - 1.2 ? 1 : 0;

  const circles = floorCircles[floorIdx];
  const boxes = floorBoxes[floorIdx];

  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const dx = nx - c.x;
    const dz = nz - c.z;
    const minDist = c.r + playerRadius;
    const d2 = dx * dx + dz * dz;
    if (d2 < minDist * minDist) {
      const d = Math.sqrt(d2) || 0.001;
      nx = c.x + (dx / d) * minDist;
      nz = c.z + (dz / d) * minDist;
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const cx = THREE.MathUtils.clamp(nx, b.minX, b.maxX);
    const cz = THREE.MathUtils.clamp(nz, b.minZ, b.maxZ);
    const dx = nx - cx;
    const dz = nz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < playerRadius * playerRadius) {
      const d = Math.sqrt(d2);
      if (d > 0.0001) {
        nx = cx + (dx / d) * playerRadius;
        nz = cz + (dz / d) * playerRadius;
      } else {
        const pushLeft = Math.abs(nx - b.minX);
        const pushRight = Math.abs(b.maxX - nx);
        const pushBack = Math.abs(nz - b.minZ);
        const pushFront = Math.abs(b.maxZ - nz);
        const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (m === pushLeft) nx = b.minX - playerRadius;
        else if (m === pushRight) nx = b.maxX + playerRadius;
        else if (m === pushBack) nz = b.minZ - playerRadius;
        else nz = b.maxZ + playerRadius;
      }
    }
  }

  return [nx, nz];
}

/** Deterministic tiny hash for repeatable procedural marble veins & fabric grain */
function casinoNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Shared Luxury Palette (Canto Bight / Imperial Art Deco Salon) */
const DECO_PALETTE = {
  obsidian: 0x15171c,
  slateWall: 0x1e2128,
  slateDark: 0x121419,
  brass: 0xc9a35a,
  brassSpec: 0xffe8bd,
  champagneGlow: 0xffdfa8,
  warmAmberGlow: 0xe6ad5c,
  softIvoryGlow: 0xfff3db,
  walnut: 0x2b1a12,
  walnutSpec: 0x6b4b34,
  oxblood: 0x4b151d,
  oxbloodDark: 0x2e0b10,
  emerald: 0x0f3b32,
  emeraldAccent: 0x2c8a78,
  emeraldGlow: 0x3ea893,
  smokedGlass: 0x1c2129,
  gunmetal: 0x3a3f4a,
} as const;

/** Procedural 256x256 Nero Marquina Black-Gold Veined Marble Floor Texture */
function makeCasinoMarbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich charcoal-obsidian stone base
  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle tile-to-tile tonal variation (2x2 large honed marble slabs)
  const tones = ['#181a20', '#1c1f26', '#1a1c22', '#17191f'];
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      ctx.fillStyle = tones[ty * 2 + tx];
      ctx.fillRect(tx * 128, ty * 128, 128, 128);
      // Soft diagonal specular cloud inside slab
      const grad = ctx.createLinearGradient(tx * 128, ty * 128, tx * 128 + 128, ty * 128 + 128);
      grad.addColorStop(0, 'rgba(255,244,224,0.045)');
      grad.addColorStop(0.5, 'rgba(255,244,224,0.0)');
      grad.addColorStop(1, 'rgba(18,16,22,0.09)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx * 128, ty * 128, 128, 128);
    }
  }

  // Organic champagne-gold & muted ivory veining
  for (let v = 0; v < 14; v++) {
    const isGold = v % 3 === 0;
    ctx.strokeStyle = isGold ? 'rgba(201,163,90,0.22)' : 'rgba(226,220,208,0.11)';
    ctx.lineWidth = isGold ? 1.2 + casinoNoise(v * 3) * 1.1 : 0.7 + casinoNoise(v * 5) * 1.0;
    ctx.beginPath();
    let vx = casinoNoise(v * 11.3) * 256;
    let vy = casinoNoise(v * 17.7) * 256;
    ctx.moveTo(vx, vy);
    for (let s = 0; s < 10; s++) {
      vx += 18 + (casinoNoise(v * 31 + s * 7.1) - 0.35) * 28;
      vy += (casinoNoise(v * 23 + s * 13.7) - 0.45) * 34;
      ctx.lineTo(vx, vy);
    }
    ctx.stroke();
  }

  // Hairline honed marble grout seams
  ctx.strokeStyle = 'rgba(201,163,90,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(8,9,12,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);

  // Subtle brass diamond corner inlays at slab intersections
  ctx.fillStyle = '#c9a35a';
  const corners: [number, number][] = [[128, 128], [0, 0], [256, 0], [0, 256], [256, 256]];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 256x256 Fluted Obsidian Slate & Champagne Brass Art Deco Wall Panel */
function makeArtDecoWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1e25';
  ctx.fillRect(0, 0, 256, 256);

  // Vertical architectural slate fluting
  for (let x = 0; x < 256; x += 16) {
    const g = ctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, '#121419');
    g.addColorStop(0.28, '#232730');
    g.addColorStop(0.7, '#1d2028');
    g.addColorStop(1, '#101216');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 16, 256);
  }

  // Horizontal brushed-brass wainscot & entablature hairline bands
  for (const by of [36, 40, 188, 194, 248]) {
    ctx.fillStyle = by === 40 || by === 194 ? 'rgba(201,163,90,0.65)' : 'rgba(138,108,56,0.42)';
    ctx.fillRect(0, by, 256, by === 40 || by === 194 ? 3 : 2);
  }

  // Restrained Art Deco stepped chevron inlay along upper frieze
  ctx.strokeStyle = 'rgba(201,163,90,0.34)';
  ctx.lineWidth = 1.6;
  for (let cx = 32; cx < 256; cx += 64) {
    ctx.beginPath();
    ctx.moveTo(cx - 26, 186);
    ctx.lineTo(cx - 26, 78);
    ctx.lineTo(cx, 50);
    ctx.lineTo(cx + 26, 78);
    ctx.lineTo(cx + 26, 186);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 16, 186);
    ctx.lineTo(cx - 16, 86);
    ctx.lineTo(cx, 66);
    ctx.lineTo(cx + 16, 86);
    ctx.lineTo(cx + 16, 186);
    ctx.stroke();
  }

  // Subtle vertical ambient shading near base & crown
  const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0, 'rgba(0,0,0,0.32)');
  vGrad.addColorStop(0.25, 'rgba(0,0,0,0)');
  vGrad.addColorStop(0.75, 'rgba(0,0,0,0)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 256x256 Brushed Champagne Brass Texture */
function makeBrushedBrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#a88342');
  g.addColorStop(0.35, '#d8b66c');
  g.addColorStop(0.65, '#b69049');
  g.addColorStop(1, '#e2c57e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const a = 0.04 + casinoNoise(y * 1.7) * 0.08;
    ctx.fillStyle = y % 4 === 0 ? `rgba(255,244,214,${a})` : `rgba(60,40,12,${a})`;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 256x256 Smoked Espresso Walnut Woodgrain Texture */
function makeWalnutWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d1b12';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal slats & fine grain streaks
  for (let y = 0; y < 256; y++) {
    const n = Math.sin(y * 0.19) * 0.5 + 0.5;
    const f = casinoNoise(y * 3.1);
    ctx.fillStyle = n > 0.55
      ? `rgba(84,52,32,${0.12 + f * 0.14})`
      : `rgba(18,9,5,${0.14 + f * 0.16})`;
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.fillStyle = 'rgba(12,6,3,0.48)';
  for (let sy = 64; sy < 256; sy += 64) ctx.fillRect(0, sy, 256, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 256x256 Deep Emerald-Teal Sabacc Baize Felt with Gold Betting Rings */
function makeSabaccFeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const rad = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  rad.addColorStop(0, '#145347');
  rad.addColorStop(0.68, '#0f3d34');
  rad.addColorStop(1, '#092620');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle wool felt nap texture
  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(casinoNoise(i * 1.13) * 256);
    const y = Math.floor(casinoNoise(i * 2.71) * 256);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Concentric antique-gold betting rings
  ctx.strokeStyle = 'rgba(209,174,104,0.82)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(209,174,104,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Radial card placement lines
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 56, 128 + Math.sin(a) * 56);
    ctx.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104);
    ctx.stroke();
  }

  // Corellian octagonal compass star at center
  ctx.strokeStyle = 'rgba(232,200,132,0.78)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 8;
    const r = i % 2 === 0 ? 32 : 14;
    const px = 128 + Math.cos(a) * r;
    const py = 128 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Shared Procedural 256x256 Mechanical Luxury Slot Reel Drum Texture (8 Emblems) */
function makeSlotReelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const symbols = [
    { label: '7', color: '#9f1d28', bg: '#efe4cc' },
    { label: 'CR', color: '#c9a35a', bg: '#15181e' },
    { label: '◈', color: '#2b8a78', bg: '#efe4cc' },
    { label: '▲', color: '#c27b2b', bg: '#181a20' },
    { label: '◆', color: '#8f1f2d', bg: '#16181e' },
    { label: '★', color: '#d8b468', bg: '#201815' },
    { label: 'BAR', color: '#1b1d23', bg: '#e8d8b7' },
    { label: '7', color: '#d8b468', bg: '#3b1117' },
  ];

  const sliceH = 256 / symbols.length;
  symbols.forEach((s, i) => {
    const y = i * sliceH;
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, y, 256, sliceH);

    // Subtle metallic bevel dividers
    ctx.fillStyle = '#c9a35a';
    ctx.fillRect(0, y, 256, 2);
    ctx.fillRect(0, y + sliceH - 2, 256, 2);

    ctx.strokeStyle = 'rgba(201,163,90,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, y + 3, 236, sliceH - 6);

    ctx.fillStyle = s.color;
    ctx.font = 'bold 21px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.label, 128, y + sliceH * 0.5 + 1);
  });

  // Soft cylindrical edge shadow
  const sideGrad = ctx.createLinearGradient(0, 0, 256, 0);
  sideGrad.addColorStop(0, 'rgba(0,0,0,0.32)');
  sideGrad.addColorStop(0.18, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(0.82, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 256x128 Luxury Obsidian & Brushed-Brass Art Deco Marquee Plaque */
function makeNeonSignTexture(
  title: string,
  subtitle: string,
  primary: string,
  secondary: string,
  bg = '#13151a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Rich satin obsidian gradient plate
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#1f222a');
  g.addColorStop(0.45, bg);
  g.addColorStop(1, '#0d0e12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // Double hairline Art Deco stepped brass border
  ctx.strokeStyle = primary;
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.strokeStyle = secondary;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(15, 15, 226, 98);

  // Stepped geometric corner brackets
  ctx.fillStyle = primary;
  for (const [cx, cy] of [[15, 15], [241, 15], [15, 113], [241, 113]]) {
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
  }

  // Divider rule with center diamond
  ctx.strokeStyle = 'rgba(209,174,104,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(42, 76);
  ctx.lineTo(116, 76);
  ctx.moveTo(140, 76);
  ctx.lineTo(214, 76);
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(128, 71);
  ctx.lineTo(133, 76);
  ctx.lineTo(128, 81);
  ctx.lineTo(123, 76);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = primary;
  ctx.font = 'bold 31px Georgia, serif';
  ctx.fillText(title, 128, 49);

  ctx.fillStyle = secondary;
  ctx.font = '600 13px sans-serif';
  ctx.fillText(subtitle, 128, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 256x256 Oxblood-Burgundy Velvet Carpet with Antique-Gold Art Deco Lattice */
function makeCasinoCarpetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3b1117';
  ctx.fillRect(0, 0, 256, 256);

  // Fine woven velvet pile noise
  for (let i = 0; i < 1400; i++) {
    const x = Math.floor(casinoNoise(i * 4.3) * 256);
    const y = Math.floor(casinoNoise(i * 7.1) * 256);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110,32,42,0.16)' : 'rgba(20,5,8,0.22)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Deep tonal diamond backing
  ctx.strokeStyle = 'rgba(26,7,10,0.65)';
  ctx.lineWidth = 4;
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  // Restrained antique-gold interlocking Art Deco motif
  ctx.strokeStyle = 'rgba(201,163,90,0.34)';
  ctx.lineWidth = 1.6;
  for (let x = 32; x < 256; x += 64) {
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 18);
      ctx.lineTo(x + 18, y);
      ctx.lineTo(x, y + 18);
      ctx.lineTo(x - 18, y);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 8, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  tex.anisotropy = 8;
  return tex;
}

/** Builds a luxury Art Deco Obsidian & Brushed-Brass Slot Machine sharing cached materials & reel texture */
function buildSlotMachine(
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  cost: number,
  floor: CasinoFloor,
  shared: {
    brassMat: THREE.Material;
    darkMetalMat: THREE.Material;
    walnutMat: THREE.Material;
    goldTrimMat: THREE.Material;
    glassMat: THREE.Material;
    reelGeo: THREE.BufferGeometry;
    reelMat: THREE.Material;
    marqueeMat: THREE.Material;
    knobMat: THREE.Material;
    blobTex: THREE.Texture;
    trimColor: number;
    vip?: boolean;
  }
): SlotMachineObject {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;

  const trimMat = shared.vip ? shared.goldTrimMat : shared.brassMat;

  // Sculpted Curved Art Deco Obsidian Main Cabinet Chassis
  const chassis = new THREE.Mesh(
    createSlotCabinetGeo(1.06, 2.02, 0.94),
    shared.darkMetalMat
  );
  chassis.position.set(0, 0.14, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Smoked Walnut Side Inlay Panels for warmth (beveled)
  for (const sx of [-0.535, 0.535]) {
    const sidePanel = new THREE.Mesh(
      createBeveledBoxGeo(0.04, 1.38, 0.66, 0.08, 0.015, 1),
      shared.walnutMat
    );
    sidePanel.position.set(sx, 1.06, -0.02);
    group.add(sidePanel);
  }

  // Stepped Beveled Brushed-Brass Plinth Base
  const base = new THREE.Mesh(
    createBeveledBoxGeo(1.2, 0.2, 1.08, 0.12, 0.04, 2, TILE_METERS.METAL),
    trimMat
  );
  base.position.y = 0.1;
  group.add(base);

  const plinthStep = new THREE.Mesh(
    createBeveledBoxGeo(1.12, 0.08, 1.0, 0.1, 0.025, 2, TILE_METERS.METAL),
    shared.darkMetalMat
  );
  plinthStep.position.y = 0.24;
  group.add(plinthStep);

  // Fluted Brass Corner Pilasters with thin warm accent filament
  const stripMat = new THREE.MeshBasicMaterial({ color: shared.trimColor });
  for (const sx of [-0.51, 0.51]) {
    const pilaster = new THREE.Mesh(
      createBeveledBoxGeo(0.08, 1.62, 0.08, 0.025, 0.015, 1),
      trimMat
    );
    pilaster.position.set(sx, 1.08, 0.42);
    group.add(pilaster);

    const filament = new THREE.Mesh(
      createBeveledBoxGeo(0.024, 1.44, 0.026, 0.01, 0.005, 1),
      stripMat
    );
    filament.position.set(sx, 1.08, 0.465);
    group.add(filament);
  }

  // Arched Art Deco Brass Marquee Crown & Illuminated Plaque
  const crown = new THREE.Mesh(
    createBeveledBoxGeo(1.12, 0.09, 0.36, 0.08, 0.02, 2),
    trimMat
  );
  crown.position.set(0, 2.1, 0.3);
  group.add(crown);

  const archCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 16, 1, false, 0, Math.PI), trimMat);
  archCap.rotation.z = Math.PI / 2;
  archCap.rotation.y = Math.PI / 2;
  archCap.position.set(0, 2.12, 0.3);
  archCap.scale.set(1, 0.32, 1);
  group.add(archCap);

  const marquee = new THREE.Mesh(
    createBeveledBoxGeo(0.92, 0.42, 0.22, 0.06, 0.02, 1),
    shared.marqueeMat
  );
  marquee.position.set(0, 1.84, 0.35);
  group.add(marquee);

  // Refined Frosted Champagne Beacon Finial
  const beaconMat = new THREE.MeshBasicMaterial({ color: shared.trimColor });
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.07, 12), trimMat);
  beaconBase.position.set(0, 2.17, 0.18);
  group.add(beaconBase);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.18, 12), beaconMat);
  beacon.position.set(0, 2.28, 0.18);
  group.add(beacon);

  // Brass Bezel Frame & Smoked Glass Reel Window
  const bezelTop = new THREE.Mesh(createBeveledBoxGeo(0.94, 0.055, 0.09, 0.02, 0.01, 1), trimMat);
  bezelTop.position.set(0, 1.5, 0.45);
  group.add(bezelTop);
  const bezelBot = new THREE.Mesh(createBeveledBoxGeo(0.94, 0.055, 0.09, 0.02, 0.01, 1), trimMat);
  bezelBot.position.set(0, 1.0, 0.45);
  group.add(bezelBot);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.46, 0.04), shared.glassMat);
  glass.position.set(0, 1.25, 0.455);
  group.add(glass);

  // 3 Mechanical Cylindrical Reels (shared geometry + single cached CanvasTexture!)
  const reels: THREE.Mesh[] = [];
  [-0.26, 0, 0.26].forEach((rx) => {
    const reel = new THREE.Mesh(shared.reelGeo, shared.reelMat);
    reel.position.set(rx, 1.25, 0.34);
    group.add(reel);
    reels.push(reel);
  });

  // Brass Divider Fins between Reels
  for (const dx of [-0.13, 0.13]) {
    const div = new THREE.Mesh(createBeveledBoxGeo(0.02, 0.44, 0.12, 0.006, 0.004, 1), trimMat);
    div.position.set(dx, 1.25, 0.41);
    group.add(div);
  }

  // Pull Lever on Right Side (Brass Arm + Deep Oxblood Lacquer Knob)
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.58, 1.15, 0.1);
  group.add(leverPivot);

  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.48, 8), trimMat);
  leverArm.position.y = 0.24;
  leverPivot.add(leverArm);

  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 10), shared.knobMat);
  leverKnob.position.y = 0.48;
  leverPivot.add(leverKnob);

  // Brass Coin Payout Hopper Tray & Gold Chips
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.32), trimMat);
  tray.position.set(0, 0.46, 0.48);
  group.add(tray);

  const trayInner = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.24), shared.darkMetalMat);
  trayInner.position.set(0, 0.49, 0.5);
  group.add(trayInner);

  const coins = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 10), shared.goldTrimMat);
  coins.position.set(0, 0.54, 0.5);
  group.add(coins);

  addGroundContactShadow(group, shared.blobTex, 0.78, 0.72, 0.56);

  return {
    id,
    group,
    leverPivot,
    reels,
    reelsSpinning: false,
    reelAngles: [0, 0, 0],
    reelSpeeds: [0, 0, 0],
    spinTimer: 0,
    pos: new THREE.Vector3(x, y, z),
    cost,
    resultIndices: [0, 0, 0],
    payoutPending: false,
    floor,
    beaconMat,
  };
}

function buildSabaccTable(
  walnutMat: THREE.Material,
  brassMat: THREE.Material,
  feltMat: THREE.Material,
  oxbloodMat: THREE.Material,
  blobTex: THREE.Texture,
  scale = 1.0,
  accentHex = 0xc9a35a
): { group: THREE.Group; holoRing: THREE.Mesh } {
  const group = new THREE.Group();

  // Turned sculpted walnut & brass pedestal base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.48, 0.14, 20), brassMat);
  plinth.position.y = 0.07;
  group.add(plinth);

  const ped = new THREE.Mesh(createTurnedPostGeo(0.86, 0.78, 16), walnutMat);
  ped.position.y = 0.12;
  group.add(ped);

  const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.02, 0.12, 18), brassMat);
  pedCollar.position.y = 0.78;
  group.add(pedCollar);

  // Sculpted thick walnut armrest rim + brushed brass edge band
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.16, 2.02, 0.24, 16), walnutMat);
  rim.position.y = 0.94;
  group.add(rim);

  const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.055, 8, 32), brassMat);
  brassTrim.rotation.x = Math.PI / 2;
  brassTrim.position.y = 0.98;
  group.add(brassTrim);

  // Subtle recessed under-rim light fillet
  const accentEdge = new THREE.Mesh(
    new THREE.TorusGeometry(2.06, 0.024, 6, 32),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  accentEdge.rotation.x = Math.PI / 2;
  accentEdge.position.y = 0.83;
  group.add(accentEdge);

  // Textured Deep Emerald-Teal Sabacc Baize Felt Top
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 1.82, 0.05, 24), feltMat);
  felt.position.y = 1.06;
  group.add(felt);

  // Delicate slim floating brass/gold holo indicator ring above table center
  const holoRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.02, 6, 24),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.78 })
  );
  holoRing.rotation.x = Math.PI / 2;
  holoRing.position.y = 1.68;
  group.add(holoRing);

  // Neat credit chip stacks (alternating brass & oxblood lacquer)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const chipMat = i % 2 === 0 ? brassMat : oxbloodMat;
    const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16 + (i % 2) * 0.08, 10), chipMat);
    chip.position.set(Math.sin(a) * 1.48, 1.16, Math.cos(a) * 1.48);
    group.add(chip);
  }

  // Tufted oxblood-leather & brass club stools encircling player side
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * 0.55 + (i / 4) * Math.PI * 1.1;
    const sx = Math.sin(a) * 2.55;
    const sz = Math.cos(a) * 2.55;
    const sBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 10), brassMat);
    sBase.position.set(sx, 0.025, sz);
    group.add(sBase);
    const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.6, 8), brassMat);
    sPole.position.set(sx, 0.34, sz);
    group.add(sPole);
    const sTop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.14, 12), oxbloodMat);
    sTop.position.set(sx, 0.66, sz);
    group.add(sTop);
    const sBand = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 16), brassMat);
    sBand.rotation.x = Math.PI / 2;
    sBand.position.set(sx, 0.61, sz);
    group.add(sBand);
  }

  addGroundContactShadow(group, blobTex, 2.38, 2.38, 0.55);
  group.scale.setScalar(scale);
  return { group, holoRing };
}

/** Builds a curved Nero Marquina marble balcony/mezzanine deck with smoked glass & brass balustrades */
function buildMezzanineDeck(
  parent: THREE.Group,
  rIn: number,
  rOut: number,
  y: number,
  thickness: number,
  floorMat: THREE.Material,
  brassMat: THREE.Material,
  walnutMat: THREE.Material,
  coveGlowHex: number,
  railingOpenings: [number, number][]
): void {
  const segs = 40;
  const top = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, segs), floorMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = y + 0.01;
  top.receiveShadow = true;
  parent.add(top);

  const bottom = new THREE.Mesh(
    new THREE.RingGeometry(rIn, rOut, segs),
    new THREE.MeshLambertMaterial({ color: DECO_PALETTE.slateDark, side: THREE.BackSide })
  );
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = y - thickness;
  parent.add(bottom);

  const fascia = new THREE.Mesh(
    new THREE.CylinderGeometry(rIn, rIn, thickness, segs, 1, true),
    walnutMat
  );
  fascia.position.y = y - thickness * 0.5;
  parent.add(fascia);

  // Brushed brass molding rings framing the deck fascia
  const brassTopRing = new THREE.Mesh(new THREE.TorusGeometry(rIn + 0.02, 0.065, 6, segs), brassMat);
  brassTopRing.rotation.x = Math.PI / 2;
  brassTopRing.position.y = y + 0.03;
  parent.add(brassTopRing);

  const brassBotRing = new THREE.Mesh(new THREE.TorusGeometry(rIn + 0.02, 0.055, 6, segs), brassMat);
  brassBotRing.rotation.x = Math.PI / 2;
  brassBotRing.position.y = y - thickness;
  parent.add(brassBotRing);

  // Slim warm indirect champagne cove strip tucked under the balcony lip
  const coveStrip = new THREE.Mesh(
    new THREE.TorusGeometry(rIn + 0.09, 0.028, 6, segs),
    new THREE.MeshBasicMaterial({ color: coveGlowHex })
  );
  coveStrip.rotation.x = Math.PI / 2;
  coveStrip.position.y = y - thickness - 0.03;
  parent.add(coveStrip);

  // Smoked charcoal glass panels & brushed-brass handrails (skip stair openings!)
  const glassMat = new THREE.MeshBasicMaterial({
    color: DECO_PALETTE.smokedGlass,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const isInOpening = (absT: number) =>
    railingOpenings.some(([lo, hi]) => absT >= lo && absT <= hi);

  const railSegs = 48;
  for (let i = 0; i < railSegs; i++) {
    const t0 = -Math.PI + (i / railSegs) * Math.PI * 2;
    const t1 = -Math.PI + ((i + 1) / railSegs) * Math.PI * 2;
    const tm = (t0 + t1) * 0.5;
    if (isInOpening(Math.abs(tm))) continue;

    const x0 = Math.sin(t0) * (rIn + 0.14);
    const z0 = Math.cos(t0) * (rIn + 0.14);
    const x1 = Math.sin(t1) * (rIn + 0.14);
    const z1 = Math.cos(t1) * (rIn + 0.14);
    const xm = (x0 + x1) * 0.5;
    const zm = (z0 + z1) * 0.5;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const segYaw = Math.atan2(x1 - x0, z1 - z0);

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, len + 0.05), brassMat);
    railTop.position.set(xm, y + 1.04, zm);
    railTop.rotation.y = segYaw;
    parent.add(railTop);

    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, len + 0.04), brassMat);
    railBot.position.set(xm, y + 0.1, zm);
    railBot.rotation.y = segYaw;
    parent.add(railBot);

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.02, 0.9), glassMat);
    panel.position.set(xm, y + 0.56, zm);
    panel.rotation.y = segYaw + Math.PI / 2;
    parent.add(panel);

    if (i % 2 === 0) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 1.08, 8), brassMat);
      post.position.set(x0, y + 0.54, z0);
      parent.add(post);
    }
  }
}

/** Builds a sweeping walnut & brass grand arc staircase with subtle warm recessed step lights */
function buildArcStairway(
  parent: THREE.Group,
  side: -1 | 1,
  rIn: number,
  rOut: number,
  yBot: number,
  yTop: number,
  tBot: number,
  tTop: number,
  bridgeTMin: number,
  bridgeTMax: number,
  bridgeROut: number,
  treadMat: THREE.Material,
  brassMat: THREE.Material,
  riserGlowHex: number
): void {
  const steps = 16;
  const rMid = (rIn + rOut) * 0.5;
  const width = rOut - rIn;
  const stepGlowMat = new THREE.MeshBasicMaterial({ color: riserGlowHex });

  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const absT = THREE.MathUtils.lerp(tBot, tTop, f);
    const t = side * absT;
    const sy = THREE.MathUtils.lerp(yBot, yTop, f);
    const cx = Math.sin(t) * rMid;
    const cz = Math.cos(t) * rMid;

    const stepDepth = Math.abs(tBot - tTop) * (rMid / steps) * 1.18;
    const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.34, stepDepth), treadMat);
    step.position.set(cx, sy - 0.17, cz);
    step.rotation.y = t + Math.PI / 2;
    parent.add(step);

    // Subtle thin brass nosing & recessed warm amber tread strip
    if (i % 2 === 0 || i === steps) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, 0.025, 0.04), stepGlowMat);
      strip.position.set(cx, sy + 0.008, cz);
      strip.rotation.y = t + Math.PI / 2;
      parent.add(strip);
    }

    // Brushed brass baluster posts with warm glass finials
    if (i % 2 === 0) {
      for (const rr of [rIn + 0.1, rOut - 0.1]) {
        const px = Math.sin(t) * rr;
        const pz = Math.cos(t) * rr;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 1.0, 8), brassMat);
        post.position.set(px, sy + 0.5, pz);
        parent.add(post);

        const railOrb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), stepGlowMat);
        railOrb.position.set(px, sy + 1.03, pz);
        parent.add(railOrb);
      }
    }
  }

  // Smooth continuous brushed-brass handrail tubes
  for (const rr of [rIn + 0.1, rOut - 0.1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      const t = side * THREE.MathUtils.lerp(tBot, tTop, f);
      const sy = THREE.MathUtils.lerp(yBot, yTop, f) + 1.02;
      pts.push(new THREE.Vector3(Math.sin(t) * rr, sy, Math.cos(t) * rr));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.045, 8, false), brassMat);
    parent.add(tube);
  }

  // Flat Top Landing Bridge with brass edge trim
  const bridgeMidT = side * ((bridgeTMin + bridgeTMax) * 0.5);
  const bridgeWidth = bridgeROut - rIn;
  const bridgeR = (rIn + bridgeROut) * 0.5;
  const bridgeArcLen = (bridgeTMax - bridgeTMin) * bridgeR * 1.12;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(bridgeWidth, 0.38, bridgeArcLen), treadMat);
  bridge.position.set(Math.sin(bridgeMidT) * bridgeR, yTop - 0.19, Math.cos(bridgeMidT) * bridgeR);
  bridge.rotation.y = bridgeMidT + Math.PI / 2;
  parent.add(bridge);

  const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(bridgeWidth * 0.94, 0.03, bridgeArcLen * 0.94), brassMat);
  bridgeTrim.position.set(Math.sin(bridgeMidT) * bridgeR, yTop - 0.005, Math.cos(bridgeMidT) * bridgeR);
  bridgeTrim.rotation.y = bridgeMidT + Math.PI / 2;
  parent.add(bridgeTrim);
}

/** Builds a luxury smoked-walnut, black-marble & brass cocktail bar with backlit bottle shelves */
function buildNeonBarUnit(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  yaw: number,
  length: number,
  accentHex: number,
  tex: TextureLibrary,
  brassMat: THREE.Material,
  woodMat: THREE.Material,
  marbleTopMat: THREE.Material,
  oxbloodMat: THREE.Material,
  signTex: THREE.Texture,
  barFloor: CasinoFloor,
  floorCircles: [CircleCollider[], CircleCollider[], CircleCollider[]],
  floorBoxes: [BoxCollider[], BoxCollider[], BoxCollider[]],
  citizens: CitizenActor[],
  citizenBaseY: number[]
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  // Beveled smoked walnut main counter body
  const counter = new THREE.Mesh(
    createBeveledBoxGeo(length, 1.24, 1.62, 0.18, 0.05, 2, TILE_METERS.METAL),
    woodMat
  );
  counter.position.set(0, 0.62, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  // Vertical fluted brass Art Deco slats along the front apron
  const slatCount = Math.max(8, Math.floor(length * 1.4));
  for (let i = 0; i < slatCount; i++) {
    const sx = -length * 0.46 + (i / Math.max(1, slatCount - 1)) * length * 0.92;
    const slat = new THREE.Mesh(
      createBeveledBoxGeo(0.06, 0.94, 0.07, 0.015, 0.01, 1),
      brassMat
    );
    slat.position.set(sx, 0.64, 0.82);
    g.add(slat);
  }

  // Brass footrail running along the bar front
  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, length * 0.94, 10), brassMat);
  footRail.rotation.z = Math.PI / 2;
  footRail.position.set(0, 0.22, 1.02);
  g.add(footRail);

  // Beveled honed Nero Marquina marble counter top with brass overhang edge
  const counterTop = new THREE.Mesh(
    createBeveledBoxGeo(length + 0.24, 0.14, 1.98, 0.22, 0.04, 2, TILE_METERS.METAL),
    marbleTopMat
  );
  counterTop.position.set(0, 1.26, 0);
  g.add(counterTop);

  const lipBrass = new THREE.Mesh(
    createBeveledBoxGeo(length + 0.26, 0.045, 0.06, 0.02, 0.01, 1),
    brassMat
  );
  lipBrass.position.set(0, 1.25, 0.98);
  g.add(lipBrass);

  // Warm recessed under-lip & kick-plate glow strip
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const topStrip = new THREE.Mesh(new THREE.BoxGeometry(length - 0.1, 0.028, 0.04), glowMat);
  topStrip.position.set(0, 1.18, 0.84);
  g.add(topStrip);

  const baseStrip = new THREE.Mesh(new THREE.BoxGeometry(length - 0.2, 0.03, 0.04), glowMat);
  baseStrip.position.set(0, 0.06, 0.83);
  g.add(baseStrip);

  // Refined brass draft towers with frosted amber glass globes
  const globeMat = new THREE.MeshBasicMaterial({ color: DECO_PALETTE.champagneGlow });
  const towerCount = Math.max(2, Math.floor(length / 3.4));
  for (let i = 0; i < towerCount; i++) {
    const bx = -length * 0.36 + (i / Math.max(1, towerCount - 1)) * length * 0.72;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.62, 10), brassMat);
    stem.position.set(bx, 1.62, -0.35);
    g.add(stem);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 10), brassMat);
    collar.position.set(bx, 1.94, -0.35);
    g.add(collar);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), globeMat);
    globe.position.set(bx, 2.06, -0.35);
    g.add(globe);
  }

  // Dark walnut back-bar cabinetry with warm golden backlit liquor shelves
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(length * 0.94, 3.45, 0.46),
    woodMat
  );
  backWall.position.set(0, 1.72, -2.55);
  g.add(backWall);

  // Subtle brass frame pilasters flanking back-bar
  for (const fx of [-length * 0.46, length * 0.46]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.55, 0.56), brassMat);
    frame.position.set(fx, 1.77, -2.5);
    g.add(frame);
  }

  // Realistic glass liquor bottle materials (amber, cognac, emerald, smoked slate)
  const bottleMats = [
    new THREE.MeshPhongMaterial({ color: 0xa66321, shininess: 95, specular: 0xffe0a8 }),
    new THREE.MeshPhongMaterial({ color: 0x5c2c16, shininess: 95, specular: 0xf5d0a0 }),
    new THREE.MeshPhongMaterial({ color: 0x1e5c4a, shininess: 95, specular: 0xc2f0df }),
    new THREE.MeshPhongMaterial({ color: 0x2f3644, shininess: 95, specular: 0xc8d2e2 }),
  ];

  for (let row = 0; row < 3; row++) {
    const shelfY = 1.18 + row * 0.72;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(length * 0.88, 0.06, 0.34), brassMat);
    shelf.position.set(0, shelfY, -2.28);
    g.add(shelf);

    // Warm recessed backlight bar behind the bottles on each tier
    const backlight = new THREE.Mesh(
      new THREE.BoxGeometry(length * 0.86, 0.22, 0.04),
      new THREE.MeshBasicMaterial({ color: row === 1 ? DECO_PALETTE.champagneGlow : DECO_PALETTE.warmAmberGlow })
    );
    backlight.position.set(0, shelfY + 0.16, -2.31);
    g.add(backlight);

    const bottleCount = Math.max(5, Math.floor(length * 1.1));
    for (let b = 0; b < bottleCount; b++) {
      const lx = -length * 0.39 + (b / Math.max(1, bottleCount - 1)) * length * 0.78;
      const bH = 0.28 + ((b + row) % 3) * 0.07;
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.068, bH, 8),
        bottleMats[(b + row) % bottleMats.length]
      );
      bottle.position.set(lx, shelfY + 0.03 + bH * 0.5, -2.18);
      g.add(bottle);
    }
  }

  // Brass-framed Art Deco Bar Plaque overhead
  const signW = Math.min(5.0, length * 0.62);
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.18, 1.48, 0.22), brassMat);
  signFrame.position.set(0, 3.65, -0.2);
  g.add(signFrame);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(signW, 1.32, 0.25),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, 3.65, -0.2);
  g.add(sign);

  // Tufted oxblood-leather bar stools with brass rings
  const stoolCount = Math.max(3, Math.floor(length / 2.2));
  for (let i = 0; i < stoolCount; i++) {
    const sx = -length * 0.38 + (i / Math.max(1, stoolCount - 1)) * length * 0.76;
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.04, 10), brassMat);
    baseDisc.position.set(sx, 0.02, 1.55);
    g.add(baseDisc);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.7, 8), brassMat);
    pole.position.set(sx, 0.37, 1.55);
    g.add(pole);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.13, 12), oxbloodMat);
    seat.position.set(sx, 0.72, 1.55);
    g.add(seat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.02, 6, 14), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, 0.67, 1.55);
    g.add(ring);

    const wp = new THREE.Vector3(sx, 0, 1.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    floorCircles[barFloor].push({ x: x + wp.x, z: z + wp.z, r: 0.42 });
  }

  // Bartender NPC standing behind bar (excluded from static batching!)
  const barkeep = buildCitizenNPC(tex, barFloor === 2 ? 'noble_teal' : 'merchant_sand');
  const bkLocal = new THREE.Vector3(0, 0, -1.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  barkeep.group.position.set(x + bkLocal.x, y, z + bkLocal.z);
  barkeep.group.rotation.y = yaw;
  parent.add(barkeep.group);
  citizens.push({
    ...barkeep,
    homeX: x + bkLocal.x,
    homeZ: z + bkLocal.z,
    patrolRadius: 0,
    angle: yaw,
    speed: 0,
    hasParasol: false,
  });
  citizenBaseY.push(y);

  // Approximate axis-aligned box collider for bar counter
  const halfLen = length * 0.52;
  const sinA = Math.abs(Math.sin(yaw));
  const cosA = Math.abs(Math.cos(yaw));
  const extX = cosA * halfLen + sinA * 1.1;
  const extZ = sinA * halfLen + cosA * 1.1;
  floorBoxes[barFloor].push({
    minX: x - extX,
    maxX: x + extX,
    minZ: z - extZ,
    maxZ: z + extZ,
  });

  parent.add(g);
}

export function buildCasinoInteriorGroup(tex: TextureLibrary): CasinoBuildResult {
  const group = new THREE.Group();
  const floorCircles: [CircleCollider[], CircleCollider[], CircleCollider[]] = [[], [], []];
  const floorBoxes: [BoxCollider[], BoxCollider[], BoxCollider[]] = [[], [], []];
  const citizens: CitizenActor[] = [];
  const citizenBaseY: number[] = [];
  const holoRings: THREE.Mesh[] = [];
  const holoBaseYs: number[] = [];
  const chandelierRings: THREE.Mesh[] = [];
  const eqBars: THREE.Mesh[] = [];
  const neonPulses: CasinoNeonPulse[] = [];
  const slotMachines: SlotMachineObject[] = [];
  const tablePositions: CasinoTableDef[] = [];
  const bars: CasinoBarDef[] = [];

  // Dedicated high-resolution procedural Art Deco textures
  const marbleTex = makeCasinoMarbleTexture();
  const wallTex = makeArtDecoWallTexture();
  const brassTex = makeBrushedBrassTexture();
  const walnutTex = makeWalnutWoodTexture();
  const feltTex = makeSabaccFeltTexture();
  const carpetTex = makeCasinoCarpetTexture();

  // Cohesive luxury Phong/Lambert materials (zero MeshStandardMaterial overhead!)
  const wallMat = new THREE.MeshPhongMaterial({
    map: wallTex,
    color: 0xffffff,
    shininess: 30,
    specular: 0x3b352c,
    side: THREE.BackSide,
  });
  const floorMarbleMat = new THREE.MeshPhongMaterial({
    map: marbleTex,
    color: 0xffffff,
    shininess: 82,
    specular: 0x6b604a,
  });
  const mezzanineMarbleMat = new THREE.MeshPhongMaterial({
    map: marbleTex,
    color: 0xe6e2d8,
    shininess: 76,
    specular: 0x5c5240,
  });
  const brassMat = new THREE.MeshPhongMaterial({
    map: brassTex,
    color: 0xdec07c,
    shininess: 88,
    specular: DECO_PALETTE.brassSpec,
  });
  const goldTrimMat = new THREE.MeshPhongMaterial({
    map: brassTex,
    color: 0xf0d28b,
    shininess: 98,
    specular: 0xfff1cc,
  });
  const woodMat = new THREE.MeshPhongMaterial({
    map: walnutTex,
    color: 0xffffff,
    shininess: 52,
    specular: DECO_PALETTE.walnutSpec,
  });
  const darkMetalMat = new THREE.MeshPhongMaterial({
    color: DECO_PALETTE.obsidian,
    shininess: 68,
    specular: 0x454a54,
  });
  const oxbloodMat = new THREE.MeshPhongMaterial({
    color: DECO_PALETTE.oxblood,
    shininess: 32,
    specular: 0x73323a,
  });
  const carpetMat = new THREE.MeshPhongMaterial({
    map: carpetTex,
    color: 0xffffff,
    shininess: 18,
    specular: 0x3a141a,
  });
  const sabaccFeltMat = new THREE.MeshPhongMaterial({
    map: feltTex,
    color: 0xffffff,
    emissive: 0x06241d,
    emissiveIntensity: 0.35,
    shininess: 14,
  });
  const stairTreadMat = new THREE.MeshPhongMaterial({
    map: walnutTex,
    color: 0xd4c6b8,
    shininess: 48,
    specular: 0x594332,
  });

  // Refined Obsidian & Champagne-Brass Art Deco Marquee Plaques
  const signSlotsTex = makeNeonSignTexture('SLOTS', 'HIGH-LIMIT ARCADE', '#e8c87e', '#b59a62', '#13151a');
  const signSabaccTex = makeNeonSignTexture('SABACC', 'CORELLIAN PIT', '#e8c87e', '#5cb3a0', '#0e1716');
  const signBarTex = makeNeonSignTexture('LOUNGE', 'RESERVE SPIRITS', '#e8c87e', '#c9a97c', '#181412');
  const signVipTex = makeNeonSignTexture('VIP SALON', 'LEVEL 3 TERRACE', '#f2d38a', '#d1b57b', '#171412');
  const signExitTex = makeNeonSignTexture('EXIT', 'MOS EISLEY', '#e8c87e', '#6ab5a6', '#101616');

  // Shared slot machine GPU assets (1 single 256x256 mechanical reel texture across ALL 24 machines!)
  const sharedReelTex = makeSlotReelTexture();
  const sharedReelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.22, 14);
  sharedReelGeo.rotateZ(Math.PI / 2);
  const slotSharedBase = {
    brassMat,
    darkMetalMat,
    walnutMat: woodMat,
    goldTrimMat,
    glassMat: new THREE.MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: 0.36 }),
    reelGeo: sharedReelGeo,
    reelMat: new THREE.MeshBasicMaterial({ map: sharedReelTex }),
    marqueeMat: new THREE.MeshBasicMaterial({ map: signSlotsTex }),
    knobMat: new THREE.MeshPhongMaterial({ color: 0x8f1d28, shininess: 95, specular: 0xffb3b3 }),
    blobTex: tex.blobShadow,
  };

  // ==========================================================================
  // 1. GRAND 3-STORY ROTUNDA, COFFERED DOME & FLUTED COLUMNS (R = 34m, H = 24.5m)
  // ==========================================================================
  const floor = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(34.0, 34.0, 0.3, 40), 34.0, 0.3, TILE_METERS.PAVING),
    floorMarbleMat
  );
  floor.position.y = -0.15;
  floor.receiveShadow = true;
  group.add(floor);

  // Central Emerald-Teal Sabacc Pit Inlay (R = 11.2m) with beveled brass trim
  const pitFelt = new THREE.Mesh(
    new THREE.CircleGeometry(11.0, 40),
    new THREE.MeshPhongMaterial({ color: DECO_PALETTE.emerald, emissive: 0x051c17, emissiveIntensity: 0.35, shininess: 18 })
  );
  pitFelt.rotation.x = -Math.PI / 2;
  pitFelt.position.y = 0.025;
  group.add(pitFelt);

  const pitBrassRing = new THREE.Mesh(new THREE.TorusGeometry(11.12, 0.16, 8, 48), brassMat);
  pitBrassRing.rotation.x = Math.PI / 2;
  pitBrassRing.position.y = 0.05;
  group.add(pitBrassRing);

  const pitGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(10.92, 0.035, 6, 48),
    new THREE.MeshBasicMaterial({ color: DECO_PALETTE.emeraldGlow })
  );
  pitGlowRing.rotation.x = Math.PI / 2;
  pitGlowRing.position.y = 0.04;
  group.add(pitGlowRing);

  // Subtle geometric brass inlay ring on the outer marble promenade
  const outerInlayRing = new THREE.Mesh(
    new THREE.TorusGeometry(18.0, 0.09, 6, 48),
    brassMat
  );
  outerInlayRing.rotation.x = Math.PI / 2;
  outerInlayRing.position.y = 0.025;
  group.add(outerInlayRing);

  // South-to-Center Oxblood-Burgundy Velvet Carpet Runner framed in Brushed Brass
  const carpetRunner = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 17.5), carpetMat);
  carpetRunner.rotation.x = -Math.PI / 2;
  carpetRunner.position.set(0, 0.03, -20.0);
  group.add(carpetRunner);

  for (const rx of [-2.26, 2.26]) {
    const brassEdge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 17.6), brassMat);
    brassEdge.position.set(rx, 0.035, -20.0);
    group.add(brassEdge);
  }

  // Tall 3-Story Fluted Art Deco Perimeter Walls & Coffered Obsidian Dome
  const wallH = 20.5;
  const walls = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(33.8, 33.8, wallH, 40, 1, true), 33.8, wallH, TILE_METERS.STONE_WALL),
    wallMat
  );
  walls.position.y = wallH * 0.5;
  group.add(walls);

  const ceiling = new THREE.Mesh(
    new THREE.SphereGeometry(34.0, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: 0x0d0f14, side: THREE.BackSide })
  );
  ceiling.scale.set(1, 0.34, 1);
  ceiling.position.y = wallH;
  group.add(ceiling);

  // Architectural brushed-brass radial coffer ribs sweeping across the vaulted dome
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(33.6, 0.14, 6, 36, Math.PI),
      brassMat
    );
    rib.scale.set(1, 0.335, 1);
    rib.position.y = wallH;
    rib.rotation.y = a;
    group.add(rib);
  }

  // Dome oculus brass medallion & warm champagne skylight ring
  const oculus = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.24, 8, 32), brassMat);
  oculus.rotation.x = Math.PI / 2;
  oculus.position.y = wallH + 11.15;
  group.add(oculus);

  const oculusGlow = new THREE.Mesh(
    new THREE.CircleGeometry(4.65, 32),
    new THREE.MeshBasicMaterial({ color: 0x1c1814, side: THREE.DoubleSide })
  );
  oculusGlow.rotation.x = Math.PI / 2;
  oculusGlow.position.y = wallH + 11.2;
  group.add(oculusGlow);

  // Slim warm indirect architectural cornice cove rings around the rotunda
  const corniceSpecs: [number, number][] = [
    [4.6, DECO_PALETTE.warmAmberGlow],
    [10.2, DECO_PALETTE.champagneGlow],
    [15.8, DECO_PALETTE.warmAmberGlow],
    [20.2, DECO_PALETTE.champagneGlow],
  ];
  for (const [cy, cHex] of corniceSpecs) {
    const brassBand = new THREE.Mesh(new THREE.TorusGeometry(33.35, 0.18, 6, 48), brassMat);
    brassBand.rotation.x = Math.PI / 2;
    brassBand.position.y = cy + 0.16;
    group.add(brassBand);

    const coveLight = new THREE.Mesh(
      new THREE.TorusGeometry(33.25, 0.05, 6, 48),
      new THREE.MeshBasicMaterial({ color: cHex })
    );
    coveLight.rotation.x = Math.PI / 2;
    coveLight.position.y = cy;
    group.add(coveLight);
  }

  // 16 Full-Height Fluted Obsidian & Brushed-Brass Grand Columns
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const px = Math.sin(a) * 32.0;
    const pz = Math.cos(a) * 32.0;

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.12, wallH, 12), darkMetalMat);
    pillar.position.set(px, wallH * 0.5, pz);
    group.add(pillar);

    // Tall plinth base & stepped brass capital
    const pBase = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.38, 1.1, 12), brassMat);
    pBase.position.set(px, 0.55, pz);
    group.add(pBase);

    const pCap = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 0.96, 0.85, 12), brassMat);
    pCap.position.set(px, wallH - 0.5, pz);
    group.add(pCap);

    // Colliders on all 3 floors
    floorCircles[0].push({ x: px, z: pz, r: 1.25 });
    floorCircles[1].push({ x: px, z: pz, r: 1.2 });
    floorCircles[2].push({ x: px, z: pz, r: 1.15 });

    // Slim recessed warm-amber vertical sconce light slit facing the atrium
    const pulseMat = new THREE.MeshBasicMaterial({ color: DECO_PALETTE.champagneGlow });
    neonPulses.push({
      mat: pulseMat,
      baseColor: new THREE.Color(DECO_PALETTE.champagneGlow),
      altColor: new THREE.Color(DECO_PALETTE.warmAmberGlow),
      speed: 0.7 + (i % 3) * 0.18,
      phase: i * 0.55,
    });
    const sconceFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH - 2.4, 0.14), brassMat);
    sconceFrame.position.set(Math.sin(a) * 30.92, wallH * 0.5, Math.cos(a) * 30.92);
    sconceFrame.rotation.y = a;
    group.add(sconceFrame);

    const innerSlit = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallH - 2.9, 0.16), pulseMat);
    innerSlit.position.set(Math.sin(a) * 30.88, wallH * 0.5, Math.cos(a) * 30.88);
    innerSlit.rotation.y = a;
    group.add(innerSlit);

    // Brushed brass mezzanine collars
    for (const ry of [5.4, 11.0, 16.5]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.34, 12), brassMat);
      collar.position.set(px, ry, pz);
      group.add(collar);
    }
  }

  // ==========================================================================
  // 2. MULTI-STORY MEZZANINE DECKS & SWEEPING WALNUT/BRASS STAIRWAYS
  // ==========================================================================
  buildMezzanineDeck(
    group,
    L2_DECK_R_IN,
    33.4,
    CASINO_LEVEL_2_Y,
    0.42,
    mezzanineMarbleMat,
    brassMat,
    woodMat,
    DECO_PALETTE.champagneGlow,
    [[L1_BRIDGE_T_MIN, L1_BRIDGE_T_MAX]]
  );

  buildMezzanineDeck(
    group,
    L3_DECK_R_IN,
    33.4,
    CASINO_LEVEL_3_Y,
    0.42,
    mezzanineMarbleMat,
    brassMat,
    woodMat,
    DECO_PALETTE.warmAmberGlow,
    [[L2_BRIDGE_T_MIN, L2_BRIDGE_T_MAX]]
  );

  // Lower Grand Arc Stairs: Ground (0) -> Level 2 Mezzanine (5.6m)
  buildArcStairway(group, -1, L1_STAIR_R_IN, L1_STAIR_R_OUT, 0, CASINO_LEVEL_2_Y, L1_STAIR_T_BOT, L1_STAIR_T_TOP, L1_BRIDGE_T_MIN, L1_BRIDGE_T_MAX, L1_BRIDGE_R_OUT, stairTreadMat, brassMat, DECO_PALETTE.champagneGlow);
  buildArcStairway(group, 1, L1_STAIR_R_IN, L1_STAIR_R_OUT, 0, CASINO_LEVEL_2_Y, L1_STAIR_T_BOT, L1_STAIR_T_TOP, L1_BRIDGE_T_MIN, L1_BRIDGE_T_MAX, L1_BRIDGE_R_OUT, stairTreadMat, brassMat, DECO_PALETTE.champagneGlow);

  // Upper Grand Arc Stairs: Level 2 (5.6m) -> Level 3 Sky-VIP Deck (11.2m)
  buildArcStairway(group, -1, L2_STAIR_R_IN, L2_STAIR_R_OUT, CASINO_LEVEL_2_Y, CASINO_LEVEL_3_Y, L2_STAIR_T_BOT, L2_STAIR_T_TOP, L2_BRIDGE_T_MIN, L2_BRIDGE_T_MAX, L2_BRIDGE_R_OUT, stairTreadMat, brassMat, DECO_PALETTE.warmAmberGlow);
  buildArcStairway(group, 1, L2_STAIR_R_IN, L2_STAIR_R_OUT, CASINO_LEVEL_2_Y, CASINO_LEVEL_3_Y, L2_STAIR_T_BOT, L2_STAIR_T_TOP, L2_BRIDGE_T_MIN, L2_BRIDGE_T_MAX, L2_BRIDGE_R_OUT, stairTreadMat, brassMat, DECO_PALETTE.warmAmberGlow);

  // ==========================================================================
  // 3. SOUTH GRAND FOYER & SPACEPORT EXIT PORTAL at (0, 0, -28.2)
  // ==========================================================================
  const exitFrame = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(6.8, 5.2, 1.8), -2.6, 2.6, 0.55, 1.05),
    new THREE.MeshPhongMaterial({ color: 0x20232b, vertexColors: true, shininess: 40 })
  );
  exitFrame.position.set(0, 2.6, -29.2);
  group.add(exitFrame);

  // Stepped Art Deco brass archway surround
  const exitTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.9, 1.92), brassMat);
  exitTrimL.position.set(-3.3, 2.45, -29.2);
  group.add(exitTrimL);
  const exitTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.9, 1.92), brassMat);
  exitTrimR.position.set(3.3, 2.45, -29.2);
  group.add(exitTrimR);
  const exitLintel = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.34, 2.02), brassMat);
  exitLintel.position.set(0, 5.15, -29.2);
  group.add(exitLintel);

  const exitPortal = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 4.1),
    new THREE.MeshBasicMaterial({ color: DECO_PALETTE.emeraldGlow, opacity: 0.48, transparent: true })
  );
  exitPortal.position.set(0, 2.05, -28.25);
  group.add(exitPortal);

  const exitSignFrame = new THREE.Mesh(new THREE.BoxGeometry(4.95, 1.48, 0.24), brassMat);
  exitSignFrame.position.set(0, 4.9, -27.95);
  group.add(exitSignFrame);
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.75, 1.3, 0.28),
    new THREE.MeshBasicMaterial({ map: signExitTex })
  );
  exitSign.position.set(0, 4.9, -27.95);
  group.add(exitSign);
  floorBoxes[0].push({ minX: -4.2, maxX: 4.2, minZ: -30.8, maxZ: -28.6 });

  // Twin Art Deco Obsidian & Brass Torchère Uplight Pylons framing the Foyer
  for (const wx of [-5.8, 5.8]) {
    const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.48, 12), brassMat);
    pBase.position.set(wx, 0.24, -22.5);
    group.add(pBase);

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.56, 3.8, 12), darkMetalMat);
    pylon.position.set(wx, 2.35, -22.5);
    group.add(pylon);

    const pNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.36, 0.45, 12), brassMat);
    pNeck.position.set(wx, 4.3, -22.5);
    group.add(pNeck);

    const pGlobe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.28, 0.52, 12),
      new THREE.MeshBasicMaterial({ color: DECO_PALETTE.champagneGlow })
    );
    pGlobe.position.set(wx, 4.72, -22.5);
    group.add(pGlobe);

    floorCircles[0].push({ x: wx, z: -22.5, r: 0.72 });
  }

  // Suspended Brass-Framed Art Deco Wayfinding Plaques
  const bannerDefs: { x: number; y: number; z: number; yaw: number; tex: THREE.Texture; w: number; h: number }[] = [
    { x: 18.0, y: 4.2, z: -13.5, yaw: -0.78, tex: signSlotsTex, w: 5.0, h: 1.75 },
    { x: -18.0, y: 4.2, z: -13.5, yaw: 0.78, tex: signBarTex, w: 5.0, h: 1.75 },
    { x: 0, y: 4.4, z: 12.0, yaw: Math.PI, tex: signSabaccTex, w: 5.8, h: 1.95 },
    { x: 0, y: 9.8, z: -18.4, yaw: 0, tex: signVipTex, w: 5.8, h: 1.9 },
    { x: 18.2, y: 9.8, z: 0, yaw: -Math.PI / 2, tex: signSlotsTex, w: 5.0, h: 1.75 },
    { x: -18.2, y: 9.8, z: 0, yaw: Math.PI / 2, tex: signBarTex, w: 5.0, h: 1.75 },
    { x: 0, y: 15.2, z: 22.0, yaw: Math.PI, tex: signVipTex, w: 6.8, h: 2.2 },
  ];
  for (const bd of bannerDefs) {
    const bFrame = new THREE.Mesh(new THREE.BoxGeometry(bd.w + 0.18, bd.h + 0.18, 0.18), brassMat);
    bFrame.position.set(bd.x, bd.y, bd.z);
    bFrame.rotation.y = bd.yaw;
    group.add(bFrame);

    const bMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bd.w, bd.h, 0.22),
      new THREE.MeshBasicMaterial({ map: bd.tex })
    );
    bMesh.position.set(bd.x, bd.y, bd.z);
    bMesh.rotation.y = bd.yaw;
    group.add(bMesh);
  }

  // ==========================================================================
  // 4. SIX LUXURY SABACC TABLES ACROSS ALL 3 FLOORS
  // ==========================================================================
  const allTableDefs: { def: CasinoTableDef; scale: number; accentHex: number }[] = [
    // Ground Floor Central Pit (3 iconic tables)
    {
      def: { id: 'sabacc_center', engineTableId: 'sabacc_center', x: 0, y: 0, z: 0, label: 'High-Stakes Sabacc (100 CR)', floor: 0 },
      scale: 1.2,
      accentHex: DECO_PALETTE.champagneGlow,
    },
    {
      def: { id: 'sabacc_west', engineTableId: 'sabacc_west', x: -6.6, y: 0, z: -1.4, label: 'Smuggler Sabacc (25 CR)', floor: 0 },
      scale: 0.96,
      accentHex: DECO_PALETTE.emeraldGlow,
    },
    {
      def: { id: 'sabacc_east', engineTableId: 'sabacc_east', x: 6.6, y: 0, z: -1.4, label: 'Droid Odds Sabacc (10 CR)', floor: 0 },
      scale: 0.96,
      accentHex: DECO_PALETTE.emeraldGlow,
    },
    // Level 2 Mezzanine Balcony (2 tables overlooking atrium)
    {
      def: { id: 'sabacc_l2_west', engineTableId: 'sabacc_west', x: -13.5, y: CASINO_LEVEL_2_Y, z: -22.5, label: 'Mezzanine Smuggler Sabacc', floor: 1 },
      scale: 0.95,
      accentHex: DECO_PALETTE.brass,
    },
    {
      def: { id: 'sabacc_l2_east', engineTableId: 'sabacc_east', x: 13.5, y: CASINO_LEVEL_2_Y, z: -22.5, label: 'Mezzanine Droid Sabacc', floor: 1 },
      scale: 0.95,
      accentHex: DECO_PALETTE.brass,
    },
    // Level 3 Sky-VIP Deck (1 flagship panoramic high-roller table)
    {
      def: { id: 'sabacc_vip', engineTableId: 'sabacc_center', x: 0, y: CASINO_LEVEL_3_Y, z: 26.8, label: 'Sky-VIP High-Roller Sabacc', floor: 2 },
      scale: 1.15,
      accentHex: DECO_PALETTE.champagneGlow,
    },
  ];

  allTableDefs.forEach(({ def, scale, accentHex }, idx) => {
    const { group: tbl, holoRing } = buildSabaccTable(
      woodMat,
      brassMat,
      sabaccFeltMat,
      oxbloodMat,
      tex.blobShadow,
      scale,
      accentHex
    );
    tbl.position.set(def.x, def.y, def.z);
    group.add(tbl);
    holoRings.push(holoRing);
    holoBaseYs.push(def.y + 1.68 * scale);
    tablePositions.push(def);
    floorCircles[def.floor].push({ x: def.x, z: def.z, r: 2.35 * scale });

    // Dealer NPC behind table
    const dealer = buildCitizenNPC(tex, def.floor === 2 ? 'noble_teal' : idx % 2 === 0 ? 'noble_teal' : 'lady_teal');
    const dz = def.z + 2.25 * scale;
    dealer.group.position.set(def.x, def.y, dz);
    dealer.group.rotation.y = Math.PI;
    group.add(dealer.group);
    citizens.push({
      ...dealer,
      homeX: def.x,
      homeZ: dz,
      patrolRadius: 0,
      angle: idx,
      speed: 0,
      hasParasol: false,
    });
    citizenBaseY.push(def.y);
  });

  // ==========================================================================
  // 5. 24 WORKING LUXURY 3D SLOT MACHINES ACROSS ALL 3 FLOORS
  // ==========================================================================
  const slotPalette = [DECO_PALETTE.warmAmberGlow, DECO_PALETTE.champagneGlow, DECO_PALETTE.emeraldGlow];
  const registerSlot = (id: string, x: number, y: number, z: number, yaw: number, cost: number, floor: CasinoFloor, vip = false) => {
    const trimColor = vip ? DECO_PALETTE.champagneGlow : slotPalette[slotMachines.length % slotPalette.length];
    const sm = buildSlotMachine(id, x, y, z, yaw, cost, floor, { ...slotSharedBase, trimColor, vip });
    group.add(sm.group);
    slotMachines.push(sm);
    floorCircles[floor].push({ x, z, r: 0.92 });
  };

  // Floor 1: East Slot Arcade Wing (12 dense machines in 3 facing banks!)
  [-9.6, -6.4, -3.2, 0.0].forEach((sz, i) => {
    registerSlot(`slot_g1_${i}`, 20.4, 0, sz, -Math.PI * 0.5, i < 2 ? 10 : 25, 0);
    registerSlot(`slot_g2_${i}`, 23.6, 0, sz, Math.PI * 0.5, i < 2 ? 10 : 50, 0);
  });
  [-8.0, -4.8, -1.6, 1.6].forEach((sz, i) => {
    registerSlot(`slot_g3_${i}`, 27.8, 0, sz, -Math.PI * 0.5, i < 2 ? 25 : 100, 0);
  });

  // Coffered smoked-walnut & brass canopy crowning Ground East Slot Arcade
  const slotCanopy = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.28, 13.8), woodMat);
  slotCanopy.position.set(24.0, 4.95, -4.0);
  group.add(slotCanopy);
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(10.24, 0.1, 14.04), brassMat);
  canopyTrim.position.set(24.0, 4.82, -4.0);
  group.add(canopyTrim);
  for (const cx of [19.4, 24.0, 28.6]) {
    const coveBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.06, 13.2),
      new THREE.MeshBasicMaterial({ color: DECO_PALETTE.champagneGlow })
    );
    coveBar.position.set(cx, 4.78, -4.0);
    group.add(coveBar);
  }

  // Floor 2: East Mezzanine Curving Slot Gallery (8 machines facing atrium!)
  for (let i = 0; i < 8; i++) {
    const theta = 1.24 + i * 0.135;
    const r = 27.2;
    const sx = Math.sin(theta) * r;
    const sz = Math.cos(theta) * r;
    const cost = i < 3 ? 25 : i < 6 ? 50 : 100;
    registerSlot(`slot_l2_${i}`, sx, CASINO_LEVEL_2_Y, sz, theta + Math.PI, cost, 1);
  }

  // Floor 3: Sky-VIP High-Roller Gold Slot Bank (4 gold machines overlooking the palace!)
  [0.54, 0.72, 0.90, 1.08].forEach((theta, i) => {
    const r = 27.8;
    const sx = Math.sin(theta) * r;
    const sz = Math.cos(theta) * r;
    const costs = [50, 100, 150, 250];
    registerSlot(`slot_vip_${i}`, sx, CASINO_LEVEL_3_Y, sz, theta + Math.PI, costs[i], 2, true);
  });

  // ==========================================================================
  // 6. THREE WORKING LUXURY BARS ACROSS ALL 3 FLOORS
  // ==========================================================================
  // Floor 1 Main Lounge Bar (West Wing)
  buildNeonBarUnit(group, -22.8, 0, 0, Math.PI / 2, 13.5, DECO_PALETTE.warmAmberGlow, tex, brassMat, woodMat, floorMarbleMat, oxbloodMat, signBarTex, 0, floorCircles, floorBoxes, citizens, citizenBaseY);
  bars.push({
    id: 'bar_ground',
    x: -20.2,
    y: 0,
    z: 0,
    label: 'Krayt Grand Lounge Bar',
    drinkName: 'Corellian Ale',
    cost: 15,
    healAmount: 45,
    energyAmount: 60,
    floor: 0,
  });

  // Floor 2 Mezzanine Starlight Bar (West Balcony)
  buildNeonBarUnit(group, -27.2, CASINO_LEVEL_2_Y, -3.2, Math.PI / 2, 9.2, DECO_PALETTE.champagneGlow, tex, brassMat, woodMat, floorMarbleMat, oxbloodMat, signBarTex, 1, floorCircles, floorBoxes, citizens, citizenBaseY);
  bars.push({
    id: 'bar_l2',
    x: -24.6,
    y: CASINO_LEVEL_2_Y,
    z: -3.2,
    label: 'Mezzanine Reserve Bar',
    drinkName: 'Spiced Amber Fizz',
    cost: 25,
    healAmount: 75,
    energyAmount: 90,
    floor: 1,
  });

  // Floor 3 Sky-VIP Champagne & Spice Bar (North-West Sky Lounge)
  buildNeonBarUnit(group, -19.2, CASINO_LEVEL_3_Y, 19.6, Math.PI * 0.75, 7.6, DECO_PALETTE.champagneGlow, tex, brassMat, woodMat, floorMarbleMat, oxbloodMat, signVipTex, 2, floorCircles, floorBoxes, citizens, citizenBaseY);
  bars.push({
    id: 'bar_vip',
    x: -17.3,
    y: CASINO_LEVEL_3_Y,
    z: 17.7,
    label: 'Sky-VIP Reserve Bar',
    drinkName: 'Bespin Gold Reserve',
    cost: 40,
    healAmount: 120,
    energyAmount: 120,
    floor: 2,
  });

  // ==========================================================================
  // 7. NORTH WING: BITH SWING BAND STAGE, ACOUSTIC SCONCE FINS & CREDIT VAULT
  // ==========================================================================
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 0.86, 28), woodMat);
  stage.position.set(0, 0.43, 21.8);
  group.add(stage);

  const stageBrassEdge = new THREE.Mesh(new THREE.TorusGeometry(6.86, 0.12, 8, 40), brassMat);
  stageBrassEdge.rotation.x = Math.PI / 2;
  stageBrassEdge.position.set(0, 0.84, 21.8);
  group.add(stageBrassEdge);

  const stageFootlight = new THREE.Mesh(
    new THREE.TorusGeometry(6.98, 0.03, 6, 40),
    new THREE.MeshBasicMaterial({ color: DECO_PALETTE.warmAmberGlow })
  );
  stageFootlight.rotation.x = Math.PI / 2;
  stageFootlight.position.set(0, 0.78, 21.8);
  group.add(stageFootlight);
  floorCircles[0].push({ x: 0, z: 21.8, r: 6.9 });

  // Architectural Art Deco curved walnut backdrop + 9 breathing frosted-alabaster sconce fins
  const stageBacking = new THREE.Mesh(
    new THREE.CylinderGeometry(6.4, 6.4, 5.2, 20, 1, true, -0.75, 1.5),
    new THREE.MeshPhongMaterial({ map: walnutTex, color: 0x3b2519, shininess: 38, side: THREE.DoubleSide })
  );
  stageBacking.position.set(0, 3.2, 21.8);
  group.add(stageBacking);

  for (let i = 0; i < 9; i++) {
    const ex = (i - 4) * 1.45;
    const finBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.4, 0.18), brassMat);
    finBack.position.set(ex, 2.95, 27.68);
    group.add(finBack);

    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 3.6, 0.14),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? DECO_PALETTE.champagneGlow : DECO_PALETTE.warmAmberGlow,
        transparent: true,
        opacity: 0.78,
      })
    );
    bar.position.set(ex, 2.95, 27.56);
    group.add(bar);
    eqBars.push(bar);
  }

  // Bith Musician Trio on Stage
  [-2.2, 0, 2.2].forEach((bx, idx) => {
    const bith = buildCitizenNPC(tex, 'merchant_sand');
    bith.group.position.set(bx, 0.86, 21.8);
    bith.group.rotation.y = Math.PI;
    group.add(bith.group);
    citizens.push({
      ...bith,
      homeX: bx,
      homeZ: 21.8,
      patrolRadius: 0,
      angle: idx * 1.5,
      speed: 0,
      hasParasol: false,
    });
    citizenBaseY.push(0.86);
  });

  // Grand Brushed-Steel & Brass Credit Vault Door on North Wall
  const vaultFrame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 5.2, 1.4), darkMetalMat);
  vaultFrame.position.set(0, 2.6, 32.5);
  group.add(vaultFrame);

  const vaultBrassTrim = new THREE.Mesh(new THREE.BoxGeometry(6.7, 5.4, 1.15), brassMat);
  vaultBrassTrim.position.set(0, 2.7, 32.55);
  group.add(vaultBrassTrim);

  const vaultDoor = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.1, 0.48, 28),
    new THREE.MeshPhongMaterial({ color: DECO_PALETTE.gunmetal, shininess: 92, specular: 0x9aa3b2 })
  );
  vaultDoor.rotation.x = Math.PI / 2;
  vaultDoor.position.set(0, 2.5, 31.8);
  group.add(vaultDoor);

  const vaultRing = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.12, 8, 32), brassMat);
  vaultRing.position.set(0, 2.5, 31.55);
  group.add(vaultRing);

  const vaultWheel = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.08, 8, 20), goldTrimMat);
  vaultWheel.position.set(0, 2.5, 31.48);
  group.add(vaultWheel);

  for (let s = 0; s < 4; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), goldTrimMat);
    spoke.rotation.z = (s / 4) * Math.PI;
    spoke.position.set(0, 2.5, 31.48);
    group.add(spoke);
  }

  // Guards flanking Vault
  for (const gx of [-3.8, 3.8]) {
    const guard = buildCitizenNPC(tex, 'noble_teal');
    guard.group.position.set(gx, 0, 30.2);
    guard.group.rotation.y = Math.PI;
    group.add(guard.group);
    citizens.push({
      ...guard,
      homeX: gx,
      homeZ: 30.2,
      patrolRadius: 0,
      angle: gx,
      speed: 0,
      hasParasol: false,
    });
    citizenBaseY.push(0);
  }

  // ==========================================================================
  // 8. MONUMENTAL 3-TIER CASCADING BRASS & CRYSTAL CHANDELIER (3 POINT LIGHTS)
  // ==========================================================================
  // Central brass suspension mast dropping from the vaulted dome oculus
  const chanMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 24.8, 12), brassMat);
  chanMast.position.set(0, 19.3, 0);
  group.add(chanMast);

  const chanCore = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.35, 3.6, 16),
    new THREE.MeshBasicMaterial({ color: DECO_PALETTE.softIvoryGlow })
  );
  chanCore.position.set(0, 8.2, 0);
  group.add(chanCore);

  const chanConfigs: { y: number; r: number; rodCount: number; rodLen: number; hex: number }[] = [
    { y: 7.4, r: 4.4, rodCount: 24, rodLen: 1.5, hex: DECO_PALETTE.softIvoryGlow },
    { y: 12.6, r: 6.8, rodCount: 32, rodLen: 2.0, hex: DECO_PALETTE.champagneGlow },
    { y: 17.8, r: 9.4, rodCount: 40, rodLen: 2.4, hex: DECO_PALETTE.warmAmberGlow },
  ];
  const crystalRodGeo = new THREE.CylinderGeometry(0.05, 0.035, 1, 6);

  chanConfigs.forEach(({ y, r, rodCount, rodLen, hex }) => {
    const tierGroup = new THREE.Group();
    tierGroup.position.set(0, y, 0);

    // Sculpted double brushed-brass crown ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18, 8, 40), brassMat);
    ring.rotation.x = Math.PI / 2;
    tierGroup.add(ring);

    const lowerLip = new THREE.Mesh(new THREE.TorusGeometry(r - 0.18, 0.09, 6, 40), goldTrimMat);
    lowerLip.rotation.x = Math.PI / 2;
    lowerLip.position.y = -0.24;
    tierGroup.add(lowerLip);

    // Hanging frosted-crystal / alabaster drop rods encircling each brass ring
    const rodMat = new THREE.MeshBasicMaterial({ color: hex });
    for (let i = 0; i < rodCount; i++) {
      const a = (i / rodCount) * Math.PI * 2;
      const rod = new THREE.Mesh(crystalRodGeo, rodMat);
      const lenScale = rodLen * (0.78 + (i % 3) * 0.16);
      rod.scale.set(1, lenScale, 1);
      rod.position.set(Math.cos(a) * (r - 0.08), -lenScale * 0.5 - 0.1, Math.sin(a) * (r - 0.08));
      tierGroup.add(rod);
    }

    // Subtle warm additive ambient bloom skirt
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.72, r * 1.12, 32),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -rodLen * 0.45;
    tierGroup.add(halo);

    // Rotate inner carrier gently around Y via existing chandelierRings array
    const spinProxy = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.92, 0.035, 6, 36),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.65 })
    );
    spinProxy.rotation.x = Math.PI / 2;
    spinProxy.position.set(0, y - rodLen * 0.35, 0);
    group.add(spinProxy);
    chandelierRings.push(spinProxy);

    group.add(tierGroup);
  });

  // Only 3 real-time PointLights in the entire 3-story casino for locked 60 fps!
  const centerChandelierLight = new THREE.PointLight(0xffe4b8, 78, 66, 1.0);
  centerChandelierLight.position.set(0, 12.5, 0);
  group.add(centerChandelierLight);

  const pitLight = new THREE.PointLight(0xe8b970, 42, 40, 1.15);
  pitLight.position.set(0, 5.2, 0);
  group.add(pitLight);

  const slotJackpotLight = new THREE.PointLight(0xe5b24c, 0, 18, 1.5);
  slotJackpotLight.position.set(22.0, 2.2, -4.0);
  group.add(slotJackpotLight);

  // Strolling & Lounge Patrons across all 3 floors!
  const patronSpecs: { variant: 'lady_olive' | 'noble_teal' | 'merchant_sand' | 'lady_teal'; x: number; y: number; z: number; yaw: number; patrol: number }[] = [
    { variant: 'lady_olive', x: -7.5, y: 0, z: -15.5, yaw: 0.5, patrol: 2.2 },
    { variant: 'noble_teal', x: 7.5, y: 0, z: -15.5, yaw: -0.5, patrol: 2.2 },
    { variant: 'merchant_sand', x: -16.5, y: 0, z: 8.5, yaw: 1.1, patrol: 1.8 },
    { variant: 'lady_teal', x: 15.5, y: 0, z: 10.5, yaw: -1.8, patrol: 1.8 },
    { variant: 'noble_teal', x: 23.0, y: CASINO_LEVEL_2_Y, z: 8.0, yaw: -1.2, patrol: 1.6 },
    { variant: 'lady_olive', x: -24.0, y: CASINO_LEVEL_2_Y, z: 6.5, yaw: 1.4, patrol: 1.6 },
    { variant: 'lady_teal', x: 0, y: CASINO_LEVEL_3_Y, z: -26.5, yaw: 0, patrol: 2.4 },
    { variant: 'noble_teal', x: 10.5, y: CASINO_LEVEL_3_Y, z: -24.5, yaw: -0.6, patrol: 1.6 },
  ];
  patronSpecs.forEach((p, idx) => {
    const c = buildCitizenNPC(tex, p.variant);
    c.group.position.set(p.x, p.y, p.z);
    c.group.rotation.y = p.yaw;
    group.add(c.group);
    citizens.push({
      ...c,
      homeX: p.x,
      homeZ: p.z,
      patrolRadius: p.patrol,
      angle: idx * 2.1,
      speed: 0.45,
      hasParasol: false,
    });
    citizenBaseY.push(p.y);
  });

  // Backwards-compatible ground floor collider refs
  return {
    group,
    circles: floorCircles[0],
    boxes: floorBoxes[0],
    floorCircles,
    floorBoxes,
    citizens,
    citizenBaseY,
    holoRings,
    holoBaseYs,
    chandelierRings,
    eqBars,
    neonPulses,
    slotMachines,
    slotJackpotLight,
    pitLight,
    centerChandelierLight,
    tablePositions,
    bars,
  };
}


