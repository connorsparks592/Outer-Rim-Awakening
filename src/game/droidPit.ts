import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { applyWorldBoxUVs, TILE_METERS } from './uvTiling';

export type DroidPitStatus = 'OPEN' | 'FIGHTING' | 'FINISHED';
export type DroidFighterCondition = 'PRISTINE' | 'OVERCLOCKED' | 'BATTLE_SCARRED' | 'UNSTABLE';

export interface DroidFighterSpec {
  id: string;
  name: string;
  chassisType: string;
  primaryHex: number;
  accentHex: number;
  baseHp: number;
  attackPower: number;
  defense: number;
  aggression: number;
  baseOdds: number;
}

export const DROID_FIGHTER_ROSTER: DroidFighterSpec[] = [
  {
    id: 'gladiator_b2',
    name: 'B2-Gladiator Brute',
    chassisType: 'Super Battle Droid Heavy Unit',
    primaryHex: 0x334155,
    accentHex: 0xf59e0b,
    baseHp: 180,
    attackPower: 22,
    defense: 14,
    aggression: 0.45,
    baseOdds: 2.1,
  },
  {
    id: 'ig_assassin',
    name: 'IG-08 Executioner',
    chassisType: 'Assassin Droid Series',
    primaryHex: 0x1e293b,
    accentHex: 0xdc2626,
    baseHp: 130,
    attackPower: 31,
    defense: 8,
    aggression: 0.82,
    baseOdds: 1.8,
  },
  {
    id: 'destroyer_sentry',
    name: 'Droideka Shield-Sentry',
    chassisType: 'Colicoid Destroyer Frame',
    primaryHex: 0xb45309,
    accentHex: 0x38bdf8,
    baseHp: 150,
    attackPower: 26,
    defense: 18,
    aggression: 0.6,
    baseOdds: 2.6,
  },
  {
    id: 'scrapper_rig',
    name: 'Jaw-B1 Scrap Lord',
    chassisType: 'Welded Junkyard Brawler',
    primaryHex: 0x78350f,
    accentHex: 0xfbbf24,
    baseHp: 110,
    attackPower: 19,
    defense: 6,
    aggression: 0.9,
    baseOdds: 4.2,
  },
  {
    id: 'dark_trooper_mk1',
    name: 'Dark-Trooper Prototype',
    chassisType: 'Imperial Phase-1 Exoskeleton',
    primaryHex: 0x0f172a,
    accentHex: 0xa855f7,
    baseHp: 210,
    attackPower: 28,
    defense: 20,
    aggression: 0.5,
    baseOdds: 3.4,
  },
];

export interface DroidFighterRuntime {
  spec: DroidFighterSpec;
  hp: number;
  maxHp: number;
  attackTimer: number;
  stunTimer: number;
  condition: DroidFighterCondition;
  odds: number;
  formScore: number;
  group: THREE.Group;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  velocity: THREE.Vector3;
  isWinner: boolean;
  isDefeated: boolean;
}

export interface DroidPitHudState {
  matchNumber: number;
  status: DroidPitStatus;
  countdown: number;
  elapsed: number;
  callout: string | null;
  activeBet: {
    matchNumber?: number;
    fighterId: string;
    fighterName: string;
    amount: number;
    odds: number;
  } | null;
  lastSettlement: string | null;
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
    accentColor: string;
    isWinner: boolean;
    isDefeated: boolean;
  }[];
}

export interface ServerDroidPitActiveBet {
  playerId: string;
  matchNumber?: number;
  fighterId: string;
  fighterName: string;
  amount: number;
  odds: number;
}

export interface ServerDroidPitSettlement {
  playerId: string;
  matchNumber: number;
  winnerId: string;
  winnerName: string;
  fighterId: string;
  fighterName: string;
  amount: number;
  payout: number;
  won: boolean;
  message: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class DroidPitController {
  public group: THREE.Group;
  public matchNumber = 1;
  public status: DroidPitStatus = 'OPEN';
  public countdown = 6.0;
  public elapsed = 0;
  public callout: string | null = 'PIT MATCH #1 — PLACE WAGERS AT THE TERMINAL';
  public calloutTimer = 4.5;
  public activeBet: DroidPitHudState['activeBet'] = null;
  public lastSettlement: string | null = null;

  public fighters: DroidFighterRuntime[] = [];
  private sparkPool: { active: boolean; sprite: THREE.Sprite; vel: THREE.Vector3; life: number; maxLife: number }[] = [];
  private pitLight: THREE.PointLight;

  constructor(tex: TextureLibrary) {
    this.group = new THREE.Group();

    const arenaFloor = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(16, 0.4, 16), 16, 0.4, 16, TILE_METERS.STONE_WALL),
      new THREE.MeshStandardMaterial({ color: 0x1e150f, roughness: 0.85 })
    );
    arenaFloor.position.set(0, -0.2, 0);
    arenaFloor.receiveShadow = true;
    this.group.add(arenaFloor);

    const ringGeo = new THREE.RingGeometry(5.8, 6.4, 32);
    const hazardRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    hazardRing.rotation.x = -Math.PI * 0.5;
    hazardRing.position.y = 0.02;
    this.group.add(hazardRing);

    this.pitLight = new THREE.PointLight(0x38bdf8, 4.5, 18);
    this.pitLight.position.set(0, 3.5, 0);
    this.group.add(this.pitLight);

    this.fighters = [
      this.createFighterInstance(DROID_FIGHTER_ROSTER[0], -2.2, 0),
      this.createFighterInstance(DROID_FIGHTER_ROSTER[1], 2.2, 1),
    ];

    for (let i = 0; i < 30; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.visible = false;
      this.group.add(sp);
      this.sparkPool.push({ active: false, sprite: sp, vel: new THREE.Vector3(), life: 0, maxLife: 0.35 });
    }

    this.prepareNextMatch(true);
  }

  private createFighterInstance(spec: DroidFighterSpec, xOffset: number, slotIdx: number): DroidFighterRuntime {
    const group = new THREE.Group();
    group.position.set(xOffset, 0, slotIdx === 0 ? -1.5 : 1.5);

    const torsoMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 1.1, 0.5),
      new THREE.MeshStandardMaterial({ color: spec.primaryHex, roughness: 0.5 })
    );
    torsoMesh.position.y = 0.85;
    torsoMesh.castShadow = true;
    group.add(torsoMesh);

    const headMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.4, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 })
    );
    headMesh.position.set(0, 1.55, 0);
    group.add(headMesh);

    const opticVisor = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.1, 0.12),
      new THREE.MeshBasicMaterial({ color: spec.accentHex })
    );
    opticVisor.position.set(0, 1.57, 0.2);
    group.add(opticVisor);

    this.group.add(group);

    return {
      spec,
      hp: spec.baseHp,
      maxHp: spec.baseHp,
      attackTimer: 0.8 + Math.random() * 0.6,
      stunTimer: 0,
      condition: 'PRISTINE',
      odds: spec.baseOdds,
      formScore: 3,
      group,
      pos: group.position,
      targetPos: group.position.clone(),
      velocity: new THREE.Vector3(),
      isWinner: false,
      isDefeated: false,
    };
  }

  public prepareNextMatch(initial = false) {
    this.status = 'OPEN';
    this.countdown = 6.0;
    this.elapsed = 0;
    if (!initial) this.matchNumber += 1;
    if (this.activeBet && typeof this.activeBet.matchNumber === 'number' && this.activeBet.matchNumber !== this.matchNumber) {
      this.activeBet = null;
    }
    this.callout = `PIT MATCH #${this.matchNumber} — WAGER WINDOW OPEN`;
    this.calloutTimer = 4.5;

    const shuffled = [...DROID_FIGHTER_ROSTER].sort(() => Math.random() - 0.5);
    const f1Spec = shuffled[0];
    const f2Spec = shuffled[1];

    const conditions: DroidFighterCondition[] = ['PRISTINE', 'OVERCLOCKED', 'BATTLE_SCARRED', 'UNSTABLE'];
    [f1Spec, f2Spec].forEach((spec, idx) => {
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
      f.stunTimer = 0;

      const torso = f.group.children[0] as THREE.Mesh;
      if (torso && torso.material) {
        (torso.material as THREE.MeshStandardMaterial).color.setHex(spec.primaryHex);
      }
      const visor = f.group.children[2] as THREE.Mesh;
      if (visor && visor.material) {
        (visor.material as THREE.MeshBasicMaterial).color.setHex(spec.accentHex);
      }

      const startX = idx === 0 ? -2.8 : 2.8;
      f.group.position.set(startX, 0, (Math.random() - 0.5) * 1.5);
      f.targetPos.copy(f.group.position);
    });
  }

  public startMatchNow() {
    if (this.status !== 'OPEN') return;
    this.status = 'FIGHTING';
    this.countdown = 0;
    this.elapsed = 0;
    this.callout = `PIT MATCH #${this.matchNumber} UNDERWAY — FIGHT!`;
    this.calloutTimer = 3.0;
  }

  public update(dt: number) {
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    for (const s of this.sparkPool) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.sprite.visible = false;
      } else {
        s.vel.y -= 12 * dt;
        s.sprite.position.addScaledVector(s.vel, dt);
        const a = s.life / s.maxLife;
        (s.sprite.material as THREE.SpriteMaterial).opacity = a * 0.95;
      }
    }

    if (this.status === 'OPEN') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.startMatchNow();
      }
      return;
    }

    if (this.status === 'FIGHTING') {
      this.elapsed += dt;
      const f1 = this.fighters[0];
      const f2 = this.fighters[1];

      if (!f1.isDefeated && !f2.isDefeated) {
        const dist = f1.group.position.distanceTo(f2.group.position);
        f1.group.lookAt(f2.group.position.x, f1.group.position.y, f2.group.position.z);
        f2.group.lookAt(f1.group.position.x, f2.group.position.y, f1.group.position.z);

        if (dist > 1.8) {
          const dir = new THREE.Vector3().subVectors(f2.group.position, f1.group.position).normalize();
          f1.group.position.addScaledVector(dir, dt * 1.6);
          const dir2 = new THREE.Vector3().subVectors(f1.group.position, f2.group.position).normalize();
          f2.group.position.addScaledVector(dir2, dt * 1.6);
        } else {
          f1.attackTimer -= dt;
          f2.attackTimer -= dt;

          if (f1.attackTimer <= 0) {
            f1.attackTimer = 0.7 + Math.random() * 0.6;
            const dmg = Math.round(f1.spec.attackPower * (0.8 + Math.random() * 0.4));
            f2.hp = Math.max(0, f2.hp - dmg);
            this.spawnSparkBurst(f2.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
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
            this.spawnSparkBurst(f1.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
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
      }
    } else if (this.status === 'FINISHED') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.prepareNextMatch(false);
      }
    }
  }

  private spawnSparkBurst(pos: THREE.Vector3) {
    for (let i = 0; i < 6; i++) {
      const sp = this.sparkPool.find((p) => !p.active);
      if (!sp) break;
      sp.active = true;
      sp.life = 0.2 + Math.random() * 0.15;
      sp.maxLife = sp.life;
      sp.sprite.visible = true;
      sp.sprite.position.copy(pos);
      sp.vel.set((Math.random() - 0.5) * 4.0, 2.0 + Math.random() * 3.0, (Math.random() - 0.5) * 4.0);
    }
  }

  public getHudSnapshot(): DroidPitHudState {
    return {
      matchNumber: this.matchNumber,
      status: this.status,
      countdown: Math.max(0, Math.ceil(this.countdown)),
      elapsed: Number(this.elapsed.toFixed(1)),
      callout: this.callout,
      activeBet: this.activeBet ? { ...this.activeBet } : null,
      lastSettlement: this.lastSettlement,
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
        accentColor: `#${f.spec.accentHex.toString(16).padStart(6, '0')}`,
        isWinner: f.isWinner,
        isDefeated: f.isDefeated,
      })),
    };
  }
}
