/**
 * Pure presentation helpers for Krayt's Luck Sabacc.
 * Zero React, Three.js, or binary asset imports so this module stays
 * cleanly tree-shaken and testable in Node.
 */
import {
  sumSabaccHand,
  type SabaccCard,
  type SabaccSeatDTO,
  type SabaccSuit,
  type SabaccTableConfig,
} from './sabaccEngine';

export type SabaccCameraMode = 'firstPerson' | 'overhead' | 'cinematic';

export type DealerQuipEvent =
  | 'greeting'
  | 'deal'
  | 'draw'
  | 'swap'
  | 'stand'
  | 'raise'
  | 'call'
  | 'fold'
  | 'shift'
  | 'sabacc'
  | 'win'
  | 'loss';

export interface SuitVisualMeta {
  suit: SabaccSuit;
  label: string;
  polarity: 'positive' | 'negative' | 'wild';
  /** High-contrast ink used on ivory/obsidian card faces. */
  ink: string;
  /** Muted metallic accent for Art Deco card frames. */
  frame: string;
  /** Card face background stop (light / dark). */
  bgTop: string;
  bgBottom: string;
  /** Badge background for crisp inline indicators. */
  chipBg: string;
  /** Card border tint for mini HUD cards. */
  chipBorder: string;
}

export const SABACC_SUIT_META: Record<SabaccSuit, SuitVisualMeta> = {
  Sand: {
    suit: 'Sand',
    label: 'Sand',
    polarity: 'positive',
    ink: '#2d1c0c',
    frame: '#b58d46',
    bgTop: '#f5ecd9',
    bgBottom: '#e5d4b1',
    chipBg: '#f1e5cb',
    chipBorder: '#c9a35a',
  },
  Flask: {
    suit: 'Flask',
    label: 'Flask',
    polarity: 'positive',
    ink: '#0d3b31',
    frame: '#4d9b87',
    bgTop: '#eef4f0',
    bgBottom: '#d7e5dd',
    chipBg: '#e4efe9',
    chipBorder: '#4e9b86',
  },
  Saber: {
    suit: 'Saber',
    label: 'Saber',
    polarity: 'positive',
    ink: '#3a2210',
    frame: '#c99c4e',
    bgTop: '#f6efe0',
    bgBottom: '#e6d3b3',
    chipBg: '#f2e6cf',
    chipBorder: '#d4af65',
  },
  Stave: {
    suit: 'Stave',
    label: 'Stave',
    polarity: 'negative',
    ink: '#d9c8e8',
    frame: '#806b99',
    bgTop: '#241c2c',
    bgBottom: '#14101a',
    chipBg: '#221a2a',
    chipBorder: '#7d6896',
  },
  Coin: {
    suit: 'Coin',
    label: 'Coin',
    polarity: 'negative',
    ink: '#d9edf7',
    frame: '#5b8fa9',
    bgTop: '#162530',
    bgBottom: '#0d161e',
    chipBg: '#162631',
    chipBorder: '#5b8fa9',
  },
  Sylop: {
    suit: 'Sylop',
    label: 'Sylop',
    polarity: 'wild',
    ink: '#f0cf87',
    frame: '#e5c16c',
    bgTop: '#0d322a',
    bgBottom: '#071d18',
    chipBg: '#0c2e26',
    chipBorder: '#e2bd69',
  },
};

export function getSuitVisualMeta(suit: SabaccSuit): SuitVisualMeta {
  return SABACC_SUIT_META[suit];
}

export interface HandGuidance {
  total: number;
  absTotal: number;
  isPureSabacc: boolean;
  tone: 'emerald' | 'brass' | 'ivory' | 'slate';
  statusLabel: string;
  hint: string;
  bestSwapIndex: number | null;
}

export function evaluateHandGuidance(hand: readonly SabaccCard[]): HandGuidance {
  const total = sumSabaccHand(hand);
  const absTotal = Math.abs(total);
  const isPureSabacc = hand.length > 0 && total === 0;

  if (hand.length === 0) {
    return {
      total: 0,
      absTotal: 0,
      isPureSabacc: false,
      tone: 'ivory',
      statusLabel: 'No Cards',
      hint: 'Ante in to receive your opening hand.',
      bestSwapIndex: null,
    };
  }

  let bestSwapIndex: number | null = null;
  let bestProjectedAbs = absTotal;
  for (let i = 0; i < hand.length; i++) {
    const remainingAbs = Math.abs(total - hand[i].value);
    if (remainingAbs < bestProjectedAbs) {
      bestProjectedAbs = remainingAbs;
      bestSwapIndex = i;
    }
  }

  if (isPureSabacc) {
    return {
      total,
      absTotal,
      isPureSabacc: true,
      tone: 'emerald',
      statusLabel: 'Pure Sabacc',
      hint: 'Exact zero — stand to guard the Sabacc Pot.',
      bestSwapIndex: null,
    };
  }

  if (absTotal === 1) {
    return {
      total,
      absTotal,
      isPureSabacc: false,
      tone: 'brass',
      statusLabel: '1 From Zero',
      hint:
        total > 0
          ? 'Strong hand. A -1 hits Pure Sabacc.'
          : 'Strong hand. A +1 hits Pure Sabacc.',
      bestSwapIndex,
    };
  }

  if (absTotal <= 3) {
    return {
      total,
      absTotal,
      isPureSabacc: false,
      tone: 'brass',
      statusLabel: `${absTotal} From Zero`,
      hint:
        total > 0
          ? `Competitive total. Look for a negative draw or swap card #${(bestSwapIndex ?? 0) + 1}.`
          : `Competitive total. Look for a positive draw or swap card #${(bestSwapIndex ?? 0) + 1}.`,
      bestSwapIndex,
    };
  }

  return {
    total,
    absTotal,
    isPureSabacc: false,
    tone: 'slate',
    statusLabel: `${absTotal} Off Zero`,
    hint:
      total > 0
        ? 'High positive total — draw or swap your largest positive card.'
        : 'Deep negative total — draw or swap your largest negative card.',
    bestSwapIndex,
  };
}

export function formatSignedTotal(value: number | null): string {
  if (value === null) return '—';
  if (value > 0) return `+${value}`;
  return `${value}`;
}

export function explainShowdown(
  seats: readonly SabaccSeatDTO[],
  winnerSeatIndices: readonly number[]
): string {
  const contenders = seats.filter(
    (s) => s.playerId !== null && s.status !== 'waiting' && s.status !== 'folded'
  );
  if (contenders.length === 0) return 'Hand resolved.';

  const winners = seats.filter((s) => winnerSeatIndices.includes(s.seatIndex));
  if (contenders.length === 1 && winners.length === 1) {
    return 'Last player standing — all opponents folded.';
  }

  if (winners.some((w) => w.isPureSabacc)) {
    return 'Pure Sabacc (0) sweeps both the Main Pot and Sabacc Pot.';
  }

  if (winners.length > 1) {
    const t = winners[0].handTotal ?? 0;
    return `Exact deadlock at ${formatSignedTotal(t)} — pot split evenly.`;
  }

  const winSeat = winners[0];
  if (!winSeat || winSeat.handTotal === null) return 'Closest hand to zero takes the pot.';

  const runners = contenders.filter((c) => c.seatIndex !== winSeat.seatIndex && c.handTotal !== null);
  const winAbs = Math.abs(winSeat.handTotal);

  const sameAbs = runners.filter((r) => Math.abs(r.handTotal!) === winAbs);
  if (sameAbs.length === 0) {
    const bestRunner = [...runners].sort((a, b) => Math.abs(a.handTotal!) - Math.abs(b.handTotal!))[0];
    if (bestRunner && bestRunner.handTotal !== null) {
      return `Closest to zero (${formatSignedTotal(winSeat.handTotal)} vs ${formatSignedTotal(bestRunner.handTotal)}).`;
    }
    return `Closest to zero (${formatSignedTotal(winSeat.handTotal)}).`;
  }

  const sameCount = sameAbs.filter((r) => r.hand.length === winSeat.hand.length);
  if (sameCount.length === 0) {
    return `Tie-break: more cards held (${winSeat.hand.length} vs ${sameAbs[0].hand.length}).`;
  }

  const sameSigned = sameCount.filter((r) => r.handTotal === winSeat.handTotal);
  if (sameSigned.length === 0) {
    return `Tie-break: positive beats negative (${formatSignedTotal(winSeat.handTotal)} vs ${formatSignedTotal(sameCount[0].handTotal)}).`;
  }

  const winMax = winSeat.hand.reduce((m, c) => Math.max(m, Math.abs(c.value)), 0);
  const otherMax = sameSigned[0].hand.reduce((m, c) => Math.max(m, Math.abs(c.value)), 0);
  return `Tie-break: highest card value (${winMax} vs ${otherMax}).`;
}

const DEALER_QUIPS: Record<
  SabaccTableConfig['dealerKind'],
  Record<DealerQuipEvent, readonly string[]>
> = {
  noble: {
    greeting: [
      'Take a seat, spacer. Champagne costs extra; losing costs your ship.',
      'Krayt’s Luck favors composed nerves. Set your ante.',
      'The high-stakes salon welcomes a bold challenger.',
    ],
    deal: [
      'Fresh foil from the vault shoe. Mind your tells.',
      'Credits on the baize. Let us see who blinks first.',
      'Two cards to test your mettle.',
    ],
    draw: [
      'Chasing zero with another card? Ambitious.',
      'Every draw narrows the margin—or ruins a fortune.',
    ],
    swap: [
      'Trading fate at the table’s edge. Let’s see if it holds.',
      'A discreet exchange. I’m watching closely.',
    ],
    stand: [
      'Standing firm? Either you hold gold or pure nerve.',
      'Confidence looks expensive at this table.',
    ],
    raise: [
      'Let’s separate tourists from syndicate players.',
      'I’ll sweeten the pot. Match the pace if you dare.',
    ],
    call: [
      'Called without flinching. I respect that.',
      'Very well—into the center it goes.',
    ],
    fold: [
      'Wise retreat. Survival is a luxury on Tatooine.',
      'Credits stay safe for another hand.',
    ],
    shift: [
      'Doubles! The stasis field betrays us all.',
      'Sabacc Shift. Watch those fortunes rewrite themselves.',
    ],
    sabacc: [
      'Pure Sabacc! The vault surrenders to zero.',
      'Extraordinary—an immaculate zero on the emerald felt.',
    ],
    win: [
      'Well played. Spend it before the Hutt hears.',
      'A clean sweep. Care to test luck a second time?',
    ],
    loss: [
      'The salon always collects its tribute eventually.',
      'Fortune prefers silk tonight. Rebuy when ready.',
    ],
  },
  pilot: {
    greeting: [
      'Pull up a chair, flyboy. No blasters on the felt.',
      'Smuggler rules: trust the cubes, never trust the grin.',
      'Just got back from the Kessel lane with burning credits.',
    ],
    deal: [
      'Cards are out—try not to sweat onto the brass.',
      'Good luck reading a Corellian poker face.',
      'Clean deal. Let’s fly.',
    ],
    draw: [
      'Pulling one more off the stack. Bold route.',
      'Hope that card lands softer than my last docking.',
    ],
    swap: [
      'Quick swap before the cubes catch wind.',
      'Smart dump. Keep the hand trimmed light.',
    ],
    stand: [
      'Locking in? Alright, locking S-foils too.',
      'You’re parked close to zero, aren’t you?',
    ],
    raise: [
      'Punching the throttle—upping the ante.',
      'If you’re bluffing, this is gonna sting.',
    ],
    call: [
      'Matched. Let’s see what’s under the hood.',
      'I’ll ride that bet.',
    ],
    fold: [
      'Smart bailout. Live to jump another parsec.',
      'Clearing the lane.',
    ],
    shift: [
      'Whoa—Chance Cubes threw doubles! Hold your hand!',
      'Sabacc Shift! Whole table just jumped hyperspace.',
    ],
    sabacc: [
      'By the stars—Pure Sabacc! Drinks are on you.',
      'Dead zero! That hand belongs in a cantina song.',
    ],
    win: [
      'Nice flying, hotshot. You took my fuel budget.',
      'Fair win. Next hand I’m bringing sharper luck.',
    ],
    loss: [
      'Ha! Corellian luck beats bravado every time.',
      'Better luck next jump, partner.',
    ],
  },
  droid: {
    greeting: [
      'Probability matrices calibrated. Welcome to Table East.',
      'My win rate against organic intuition is currently 71.4%.',
      'Greetings, player. Please refrain from spilling Corellian ale.',
    ],
    deal: [
      'Distribution verified random. Initial odds computed.',
      'Opening hands deployed. Variance remains substantial.',
      'Ante registered. Commencing Round One analysis.',
    ],
    draw: [
      'Recalculating deck entropy following card acquisition.',
      'Drawing increases tie-break length—a sound heuristic.',
    ],
    swap: [
      'Replacement executed. Expected distance to zero shifting.',
      'Discarded outlier noted in session memory.',
    ],
    stand: [
      'Lock confirmed. Inferring elevated confidence.',
      'No action taken. Modeling bluff probability at 42%.',
    ],
    raise: [
      'Expected value favors a wager escalation.',
      'Raising stake. Please evaluate your risk tolerance.',
    ],
    call: [
      'Pot odds justify calling. Credits allocated.',
      'Matching wager to preserve equity.',
    ],
    fold: [
      'Prudent exit. Preserving capital minimizes ruin.',
      'Folding yields higher long-term credit retention.',
    ],
    shift: [
      'Alert: doubles detected on Chance Cubes. Initiating Sabacc Shift.',
      'Hands scrambled. Prior probability models invalidated.',
    ],
    sabacc: [
      'Pure Sabacc confirmed! Probability event: remarkable.',
      'Zero sum achieved. Sabacc Pot disbursement authorized.',
    ],
    win: [
      'Well executed. Updating opponent skill parameter upward.',
      'Organic intuition outperformed statistical projection.',
    ],
    loss: [
      'Calculation confirmed. Rematch ready whenever you are.',
      'Variance favored logic this hand. Deal again?',
    ],
  },
};

export function getDealerQuip(
  dealerKind: SabaccTableConfig['dealerKind'],
  event: DealerQuipEvent,
  seed: number
): string {
  const pool = DEALER_QUIPS[dealerKind][event];
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  return pool[idx];
}

export interface SabaccSessionStats {
  handsPlayed: number;
  wins: number;
  losses: number;
  pushes: number;
  pureSabaccs: number;
  netCredits: number;
  currentStreak: number;
  bestStreak: number;
}

export function createInitialSessionStats(): SabaccSessionStats {
  return {
    handsPlayed: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    pureSabaccs: 0,
    netCredits: 0,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function recordSessionOutcome(
  prev: SabaccSessionStats,
  seat: SabaccSeatDTO,
  winnerCount: number
): SabaccSessionStats {
  const isPush = seat.isWinner && winnerCount > 1;
  const isWin = seat.isWinner && winnerCount === 1;
  const netDelta = seat.lastPayout - seat.bet;
  const currentStreak = isWin ? prev.currentStreak + 1 : isPush ? prev.currentStreak : 0;

  return {
    handsPlayed: prev.handsPlayed + 1,
    wins: prev.wins + (isWin ? 1 : 0),
    losses: prev.losses + (!seat.isWinner ? 1 : 0),
    pushes: prev.pushes + (isPush ? 1 : 0),
    pureSabaccs: prev.pureSabaccs + (seat.isWinner && seat.isPureSabacc ? 1 : 0),
    netCredits: prev.netCredits + netDelta,
    currentStreak,
    bestStreak: Math.max(prev.bestStreak, currentStreak),
  };
}
