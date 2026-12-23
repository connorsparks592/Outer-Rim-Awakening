import {
  DROID_FIGHTER_ROSTER,
  type DroidFighterSpec,
  type DroidPitStatus,
  type DroidFighterCondition,
  type ServerDroidPitActiveBet,
  type ServerDroidPitSettlement,
} from './droidPit';

export type { ServerDroidPitActiveBet, ServerDroidPitSettlement };

export interface ServerDroidFighterRuntime {
  spec: DroidFighterSpec;
  hp: number;
  maxHp: number;
  attackTimer: number;
  condition: DroidFighterCondition;
  odds: number;
  formScore: number;
  isWinner: boolean;
  isDefeated: boolean;
}

export interface ServerDroidPitSnapshotDTO {
  matchNumber: number;
  status: DroidPitStatus;
  countdown: number;
  elapsed: number;
  callout: string | null;
  fighters: {
    id: string;
    name: string;
    chassisType: string;
    hpPct: number;
    hp: number;
    maxHp: number;
    odds: number;
    condition: DroidFighterCondition;
    formScore: number;
    isWinner: boolean;
    isDefeated: boolean;
  }[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class ServerDroidPitSimulation {
  public matchNumber = 1;
  public status: DroidPitStatus = 'OPEN';
  public countdown = 6.0;
  public elapsed = 0;
  public callout: string | null = 'PIT MATCH #1 — WAGER WINDOW OPEN';
  private calloutTimer = 4.5;
  private activeBets = new Map<string, ServerDroidPitActiveBet>();
  public fighters: ServerDroidFighterRuntime[] = [];

  constructor() {
    this.fighters = [
      this.createRuntime(DROID_FIGHTER_ROSTER[0]),
      this.createRuntime(DROID_FIGHTER_ROSTER[1]),
    ];
    this.prepareNextMatch(true);
  }

  private createRuntime(spec: DroidFighterSpec): ServerDroidFighterRuntime {
    return {
      spec,
      hp: spec.baseHp,
      maxHp: spec.baseHp,
      attackTimer: 0.8,
      condition: 'PRISTINE',
      odds: spec.baseOdds,
      formScore: 3,
      isWinner: false,
      isDefeated: false,
    };
  }

  public prepareNextMatch(initial = false) {
    this.status = 'OPEN';
    this.countdown = 6.0;
    this.elapsed = 0;
    if (!initial) this.matchNumber += 1;
    this.callout = `PIT MATCH #${this.matchNumber} — WAGER WINDOW OPEN`;
    this.calloutTimer = 4.5;
    this.activeBets.clear();

    const shuffled = [...DROID_FIGHTER_ROSTER].sort(() => Math.random() - 0.5);
    const conditions: DroidFighterCondition[] = ['PRISTINE', 'OVERCLOCKED', 'BATTLE_SCARRED', 'UNSTABLE'];

    [shuffled[0], shuffled[1]].forEach((spec, idx) => {
      const f = this.fighters[idx];
      f.spec = spec;
      f.maxHp = spec.baseHp;
      f.hp = spec.baseHp;
      const cond = conditions[Math.floor(Math.random() * conditions.length)];
      f.condition = cond;
      const oddsMod = cond === 'OVERCLOCKED' ? 0.85 : cond === 'UNSTABLE' ? 1.3 : 1.0;
      f.odds = Number(clamp(spec.baseOdds * oddsMod * (0.9 + Math.random() * 0.2), 1.5, 5.5).toFixed(1));
      f.formScore = cond === 'OVERCLOCKED' ? 5 : cond === 'PRISTINE' ? 4 : 3;
      f.isWinner = false;
      f.isDefeated = false;
      f.attackTimer = 0.6 + Math.random() * 0.5;
    });
  }

  public startMatchNow(): boolean {
    if (this.status !== 'OPEN') return false;
    this.status = 'FIGHTING';
    this.countdown = 0;
    this.elapsed = 0;
    this.callout = `PIT MATCH #${this.matchNumber} UNDERWAY — FIGHT!`;
    this.calloutTimer = 3.0;
    return true;
  }

  public placeBet(
    playerId: string,
    fighterId: string,
    amountRaw: number
  ): { ok: true; bet: ServerDroidPitActiveBet } | { ok: false; message: string } {
    if (this.status !== 'OPEN') {
      return { ok: false, message: 'Betting window closed — match is underway.' };
    }
    if (this.activeBets.has(playerId)) {
      const existing = this.activeBets.get(playerId)!;
      return { ok: false, message: `Ticket already locked on ${existing.fighterName}.` };
    }
    const fighter = this.fighters.find((f) => f.spec.id === fighterId);
    if (!fighter) {
      return { ok: false, message: 'Invalid combatant selection.' };
    }
    const amount = Math.floor(clamp(Number(amountRaw) || 0, 0, 50000));
    if (amount <= 0) {
      return { ok: false, message: 'Invalid bet amount.' };
    }
    const bet: ServerDroidPitActiveBet = {
      playerId,
      matchNumber: this.matchNumber,
      fighterId: fighter.spec.id,
      fighterName: fighter.spec.name,
      amount,
      odds: fighter.odds,
    };
    this.activeBets.set(playerId, bet);
    return { ok: true, bet };
  }

  public cancelBet(
    playerId: string
  ): { ok: true; bet: ServerDroidPitActiveBet } | { ok: false; message: string } {
    if (this.status !== 'OPEN') {
      return { ok: false, message: 'Cannot cancel ticket once the match has started.' };
    }
    const existing = this.activeBets.get(playerId);
    if (!existing) {
      return { ok: false, message: 'No active ticket to cancel.' };
    }
    this.activeBets.delete(playerId);
    return { ok: true, bet: existing };
  }

  public removePlayerBet(playerId: string) {
    this.activeBets.delete(playerId);
  }

  public step(dtSec: number): ServerDroidPitSettlement[] {
    const dt = clamp(dtSec, 0, 0.25);
    const settlements: ServerDroidPitSettlement[] = [];

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    if (this.status === 'OPEN') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.startMatchNow();
      }
      return settlements;
    }

    if (this.status === 'FIGHTING') {
      this.elapsed += dt;
      const f1 = this.fighters[0];
      const f2 = this.fighters[1];

      if (!f1.isDefeated && !f2.isDefeated) {
        f1.attackTimer -= dt;
        f2.attackTimer -= dt;

        if (f1.attackTimer <= 0) {
          f1.attackTimer = 0.7 + Math.random() * 0.6;
          const dmg = Math.round(f1.spec.attackPower * (0.8 + Math.random() * 0.4));
          f2.hp = Math.max(0, f2.hp - dmg);
          if (f2.hp <= 0) {
            f2.isDefeated = true;
            f1.isWinner = true;
            this.status = 'FINISHED';
            this.countdown = 12.0;
            this.callout = `${f1.spec.name.toUpperCase()} WINS PIT MATCH #${this.matchNumber}!`;
            this.calloutTimer = 5.0;
          }
        }

        if (f2.attackTimer <= 0 && !f2.isDefeated) {
          f2.attackTimer = 0.7 + Math.random() * 0.6;
          const dmg = Math.round(f2.spec.attackPower * (0.8 + Math.random() * 0.4));
          f1.hp = Math.max(0, f1.hp - dmg);
          if (f1.hp <= 0) {
            f1.isDefeated = true;
            f2.isWinner = true;
            this.status = 'FINISHED';
            this.countdown = 12.0;
            this.callout = `${f2.spec.name.toUpperCase()} WINS PIT MATCH #${this.matchNumber}!`;
            this.calloutTimer = 5.0;
          }
        }
      }

      if (this.status === 'FINISHED') {
        const winner = this.fighters.find((f) => f.isWinner) ?? this.fighters[0];
        this.activeBets.forEach((bet) => {
          const won = winner.spec.id === bet.fighterId;
          const payout = won ? Math.round(bet.amount * bet.odds) : 0;
          const message = won
            ? `PIT PAYOUT! ${bet.fighterName} won (+${payout} CR)`
            : `Settled: ${winner.spec.name} won pit match (-${bet.amount} CR)`;
          settlements.push({
            playerId: bet.playerId,
            matchNumber: this.matchNumber,
            winnerId: winner.spec.id,
            winnerName: winner.spec.name,
            fighterId: bet.fighterId,
            fighterName: bet.fighterName,
            amount: bet.amount,
            payout,
            won,
            message,
          });
        });
        this.activeBets.clear();
      }
    } else if (this.status === 'FINISHED') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.prepareNextMatch(false);
      }
    }

    return settlements;
  }

  public getSnapshot(): ServerDroidPitSnapshotDTO {
    return {
      matchNumber: this.matchNumber,
      status: this.status,
      countdown: Number(this.countdown.toFixed(2)),
      elapsed: Number(this.elapsed.toFixed(2)),
      callout: this.callout,
      fighters: this.fighters.map((f) => ({
        id: f.spec.id,
        name: f.spec.name,
        chassisType: f.spec.chassisType,
        hpPct: Math.max(0, Math.min(100, (f.hp / Math.max(1, f.maxHp)) * 100)),
        hp: f.hp,
        maxHp: f.maxHp,
        odds: f.odds,
        condition: f.condition,
        formScore: f.formScore,
        isWinner: f.isWinner,
        isDefeated: f.isDefeated,
      })),
    };
  }
}
