import * as THREE from 'three';
import type { LootRarity } from './combatTypes';
import type { TextureLibrary } from './textures';

export interface KraytBossRig {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  hitMeshes: THREE.Mesh[];
  setPhase: (phase: 1 | 2) => void;
  setHitFlash: (flash: number) => void;
  animate: (dt: number, moving: boolean, phase: 1 | 2, elapsed: number, telegraphActive: boolean) => void;
  dispose: () => void;
}

export function buildKraytBossModel(tex: TextureLibrary): KraytBossRig {
  const group = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const hideMat = trackMat(
    new THREE.MeshPhongMaterial({
      map: tex.stoneWallArcade,
      color: 0x7a4826,
      specular: 0x5c3a21,
      shininess: 20,
    })
  );
  const carapaceMat = trackMat(
    new THREE.MeshPhongMaterial({
      map: tex.metalPlating,
      color: 0xc29b6b,
      specular: 0xebd2ad,
      shininess: 44,
    })
  );
  const darkChitinMat = trackMat(
    new THREE.MeshPhongMaterial({
      map: tex.metalPlating,
      color: 0x3b2316,
      specular: 0x6b422a,
      shininess: 32,
    })
  );
  const boneMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xead8b5,
    })
  );
  const coreGlowMat = trackMat(
    new THREE.MeshPhongMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.9,
      shininess: 60,
    })
  );
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
    })
  );

  // Soft ground blob shadow
  const shadow = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(2.75, 16)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.blobShadow,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    )
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  // Main body pivot grounded via leg length (~1.45m off floor)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.48;
  group.add(bodyPivot);

  const torsoMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 1.32, 3.35)), hideMat);
  torsoMesh.position.set(0, 0.2, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);
  hitMeshes.push(torsoMesh);

  // Layered armored dorsal plates
  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.35 - i * 0.14, 0.34, 0.72)), carapaceMat);
    plate.position.set(0, 0.86 - i * 0.04, 1.05 - i * 0.76);
    plate.rotation.x = -0.08;
    plate.castShadow = true;
    bodyPivot.add(plate);
    hitMeshes.push(plate);

    const spine = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.75 - i * 0.07, 5)), boneMat);
    spine.position.set(0, 1.24 - i * 0.04, 1.02 - i * 0.76);
    spine.rotation.x = -0.25;
    spine.castShadow = true;
    bodyPivot.add(spine);
  }

  // Molten underbelly / flank vents (glow brightens in Phase 2)
  const bellyGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.36, 2.55)), coreGlowMat);
  bellyGlow.position.set(0, -0.32, 0.05);
  bodyPivot.add(bellyGlow);

  // Shoulder armor ridge
  const collar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.58, 0.72, 1.05)), darkChitinMat);
  collar.position.set(0, 0.45, 1.28);
  collar.castShadow = true;
  bodyPivot.add(collar);
  hitMeshes.push(collar);

  // Neck & horned Krayt head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 1.85);
  bodyPivot.add(headPivot);

  const skull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.88, 1.65)), carapaceMat);
  skull.position.set(0, 0.24, 0.72);
  skull.castShadow = true;
  headPivot.add(skull);
  hitMeshes.push(skull);

  const snout = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.48, 0.92)), hideMat);
  snout.position.set(0, 0.14, 1.72);
  snout.castShadow = true;
  headPivot.add(snout);
  hitMeshes.push(snout);

  const lowerJaw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.3, 1.38)), darkChitinMat);
  lowerJaw.position.set(0, -0.24, 1.34);
  lowerJaw.rotation.x = 0.08;
  headPivot.add(lowerJaw);

  // Fangs & glowing eyes & sweeping horns
  [-0.38, 0.38].forEach((sx) => {
    const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 1.25, 6)), boneMat);
    horn.position.set(sx * 1.65, 0.78, 0.22);
    horn.rotation.x = -0.68;
    horn.rotation.z = sx > 0 ? -0.42 : 0.42;
    horn.castShadow = true;
    headPivot.add(horn);

    const fang = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.08, 0.36, 5)), boneMat);
    fang.position.set(sx, -0.02, 1.98);
    fang.rotation.x = Math.PI;
    headPivot.add(fang);

    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13, 8, 6)), eyeMat);
    eye.position.set(sx * 1.56, 0.34, 1.18);
    headPivot.add(eye);
  });

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.05, 2.25);
  headPivot.add(muzzlePoint);

  // Four heavy clawed legs anchored to bodyPivot
  const makeLeg = (px: number, pz: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(px, -0.15, pz);
    bodyPivot.add(legPivot);

    const thigh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.85, 0.62)), darkChitinMat);
    thigh.position.set(0, -0.4, 0);
    thigh.castShadow = true;
    legPivot.add(thigh);
    hitMeshes.push(thigh);

    const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.46, 0.82)), carapaceMat);
    foot.position.set(0, -1.04, 0.12);
    foot.castShadow = true;
    legPivot.add(foot);

    return legPivot;
  };

  const legFL = makeLeg(-1.12, 1.12);
  const legFR = makeLeg(1.12, 1.12);
  const legRL = makeLeg(-1.05, -1.16);
  const legRR = makeLeg(1.05, -1.16);

  // Articulated 3-segment tail
  const tailBase = new THREE.Group();
  tailBase.position.set(0, 0.14, -1.68);
  bodyPivot.add(tailBase);

  const t1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.78, 1.35)), hideMat);
  t1.position.set(0, 0, -0.64);
  t1.castShadow = true;
  tailBase.add(t1);
  hitMeshes.push(t1);

  const tailMid = new THREE.Group();
  tailMid.position.set(0, 0.04, -1.32);
  tailBase.add(tailMid);

  const t2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.56, 1.28)), carapaceMat);
  t2.position.set(0, 0, -0.6);
  t2.castShadow = true;
  tailMid.add(t2);

  const tailTip = new THREE.Group();
  tailTip.position.set(0, 0.04, -1.24);
  tailMid.add(tailTip);

  const t3 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.38, 1.35, 6)), boneMat);
  t3.rotation.x = -Math.PI / 2;
  t3.position.set(0, 0, -0.62);
  t3.castShadow = true;
  tailTip.add(t3);

  let currentPhase: 1 | 2 = 1;
  let walkPhase = 0;

  return {
    group,
    muzzlePoint,
    hitMeshes,
    setPhase: (phase) => {
      currentPhase = phase;
      if (phase === 2) {
        coreGlowMat.color.setHex(0xef4444);
        coreGlowMat.emissive.setHex(0xdc2626);
        coreGlowMat.emissiveIntensity = 1.65;
        eyeMat.color.setHex(0xff3b30);
      } else {
        coreGlowMat.color.setHex(0xf97316);
        coreGlowMat.emissive.setHex(0xea580c);
        coreGlowMat.emissiveIntensity = 0.9;
        eyeMat.color.setHex(0xfbbf24);
      }
    },
    setHitFlash: (flash) => {
      if (flash > 0) {
        hideMat.emissive.setHex(0x7c2d12);
        hideMat.emissiveIntensity = flash * 0.75;
        carapaceMat.emissive.setHex(0x9a3412);
        carapaceMat.emissiveIntensity = flash * 0.65;
      } else {
        hideMat.emissive.setHex(0x000000);
        hideMat.emissiveIntensity = 0;
        carapaceMat.emissive.setHex(0x000000);
        carapaceMat.emissiveIntensity = 0;
      }
    },
    animate: (dt, moving, phase, elapsed, telegraphActive) => {
      if (phase !== currentPhase) {
        currentPhase = phase;
        if (phase === 2) {
          coreGlowMat.color.setHex(0xef4444);
          coreGlowMat.emissive.setHex(0xdc2626);
          coreGlowMat.emissiveIntensity = 1.65;
          eyeMat.color.setHex(0xff3b30);
        } else {
          coreGlowMat.color.setHex(0xf97316);
          coreGlowMat.emissive.setHex(0xea580c);
          coreGlowMat.emissiveIntensity = 0.9;
          eyeMat.color.setHex(0xfbbf24);
        }
      }

      if (moving) {
        walkPhase += dt * (phase === 2 ? 7.6 : 5.6);
      } else {
        walkPhase += dt * 1.8;
      }

      const amp = moving ? 0.36 : 0.04;
      legFL.rotation.x = Math.sin(walkPhase) * amp;
      legRR.rotation.x = Math.sin(walkPhase) * amp;
      legFR.rotation.x = -Math.sin(walkPhase) * amp;
      legRL.rotation.x = -Math.sin(walkPhase) * amp;

      if (telegraphActive) {
        // Rear up slightly & open jaw during seismic slam telegraph
        bodyPivot.position.y = 1.48 + Math.abs(Math.sin(elapsed * 8)) * 0.28;
        headPivot.rotation.x = -0.32;
        lowerJaw.rotation.x = 0.42;
      } else {
        bodyPivot.position.y = 1.48 + (moving ? Math.abs(Math.sin(walkPhase * 2)) * 0.1 : Math.sin(elapsed * 2.2) * 0.04);
        headPivot.rotation.x = Math.sin(elapsed * 2.1) * 0.06;
        lowerJaw.rotation.x = 0.08 + Math.max(0, Math.sin(elapsed * 3.1)) * 0.12;
      }

      const tailSwing = moving ? 0.22 : 0.11;
      tailBase.rotation.y = Math.sin(elapsed * 2.6) * tailSwing;
      tailMid.rotation.y = Math.sin(elapsed * 2.6 - 0.7) * (tailSwing * 1.25);
      tailTip.rotation.y = Math.sin(elapsed * 2.6 - 1.4) * (tailSwing * 1.4);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface BossTelegraphMesh {
  group: THREE.Group;
  update: (x: number, y: number, z: number, radius: number, progress: number, elapsed: number) => void;
  dispose: () => void;
}

export function buildBossTelegraphRing(): BossTelegraphMesh {
  const group = new THREE.Group();
  group.visible = false;

  const outerGeo = new THREE.RingGeometry(0.92, 1.0, 40);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.rotation.x = -Math.PI / 2;
  group.add(outerRing);

  const fillGeo = new THREE.CircleGeometry(1.0, 40);
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const fillDisk = new THREE.Mesh(fillGeo, fillMat);
  fillDisk.rotation.x = -Math.PI / 2;
  group.add(fillDisk);

  const pulseGeo = new THREE.RingGeometry(0.9, 0.96, 40);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  pulseRing.rotation.x = -Math.PI / 2;
  group.add(pulseRing);

  return {
    group,
    update: (x, y, z, radius, progress, elapsed) => {
      group.position.set(x, y + 0.08, z);
      outerRing.scale.setScalar(radius);
      fillDisk.scale.setScalar(Math.max(0.12, progress) * radius);
      pulseRing.scale.setScalar(radius * (0.98 + Math.sin(elapsed * 14) * 0.02));
      fillMat.opacity = 0.18 + progress * 0.24;
    },
    dispose: () => {
      outerGeo.dispose();
      outerMat.dispose();
      fillGeo.dispose();
      fillMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
    },
  };
}

export interface LootDropVisual {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildLootDropMesh(tex: TextureLibrary, rarity: LootRarity): LootDropVisual {
  const group = new THREE.Group();
  const accentHex = rarity === 'raid' ? 0xfbbf24 : rarity === 'rare' ? 0x38bdf8 : 0x34d399;
  const beamHex = rarity === 'raid' ? 0xf43f5e : rarity === 'rare' ? 0x0ea5e9 : 0x10b981;

  const shadowGeo = new THREE.CircleGeometry(0.82, 12);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: tex.blobShadow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const boxGeo = new THREE.BoxGeometry(0.95, 0.52, 0.72);
  const boxMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: rarity === 'raid' ? 0x7c2d12 : 0x334155,
    specular: 0x94a3b8,
    shininess: 46,
  });
  const box = new THREE.Mesh(boxGeo, boxMat);
  box.position.y = 0.26;
  box.castShadow = true;
  group.add(box);

  const trimGeo = new THREE.BoxGeometry(1.01, 0.11, 0.78);
  const trimMat = new THREE.MeshPhongMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.75,
    shininess: 70,
  });
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = 0.48;
  group.add(trim);

  const crystalGeo = new THREE.OctahedronGeometry(0.19, 0);
  const crystalMat = new THREE.MeshBasicMaterial({
    color: accentHex,
  });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.position.y = 1.05;
  group.add(crystal);

  const pillarGeo = new THREE.CylinderGeometry(0.1, 0.34, 3.2, 8, 1, true);
  const pillarMat = new THREE.MeshBasicMaterial({
    color: beamHex,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pillar = new THREE.Mesh(pillarGeo, pillarMat);
  pillar.position.y = 1.9;
  group.add(pillar);

  return {
    group,
    update: (elapsed) => {
      crystal.rotation.y = elapsed * 2.2;
      crystal.position.y = 1.05 + Math.sin(elapsed * 3.1) * 0.11;
      pillarMat.opacity = 0.2 + Math.sin(elapsed * 4.0) * 0.06;
    },
    dispose: () => {
      shadowGeo.dispose();
      shadowMat.dispose();
      boxGeo.dispose();
      boxMat.dispose();
      trimGeo.dispose();
      trimMat.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      pillarGeo.dispose();
      pillarMat.dispose();
    },
  };
}

export interface DownedBeaconVisual {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildDownedBeaconMesh(): DownedBeaconVisual {
  const group = new THREE.Group();

  const ringGeo = new THREE.RingGeometry(0.85, 1.08, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  group.add(ring);

  const beamGeo = new THREE.CylinderGeometry(0.12, 0.28, 2.6, 8, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 1.35;
  group.add(beam);

  return {
    group,
    update: (elapsed) => {
      ring.rotation.z = elapsed * 1.4;
      const pulse = 1 + Math.sin(elapsed * 6.0) * 0.08;
      ring.scale.setScalar(pulse);
      beamMat.opacity = 0.22 + Math.sin(elapsed * 5.0) * 0.08;
    },
    dispose: () => {
      ringGeo.dispose();
      ringMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
    },
  };
}

export type DamageNumberKind = 'normal' | 'crit' | 'heal' | 'enemy';

interface PooledDamageSprite {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
}

export class DamageNumberPool {
  private pool: PooledDamageSprite[] = [];
  private cursor = 0;
  private parent: THREE.Object3D;

  constructor(parent: THREE.Object3D, count = 20) {
    this.parent = parent;
    for (let i = 0; i < count; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 192;
      canvas.height = 72;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.renderOrder = 25;
      parent.add(sprite);
      this.pool.push({
        sprite,
        canvas,
        ctx,
        texture,
        material,
        active: false,
        life: 0,
        maxLife: 0.95,
        vx: 0,
        vy: 1.5,
        vz: 0,
        baseScale: 1.45,
      });
    }
  }

  public show(worldPos: THREE.Vector3, text: string, kind: DamageNumberKind = 'normal') {
    const slot = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;

    const { ctx, canvas, texture, sprite, material } = slot;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const fontPx = kind === 'crit' ? 40 : 34;
    ctx.font = `900 ${fontPx}px "Rajdhani", "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(10, 8, 6, 0.94)';
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2);

    ctx.fillStyle =
      kind === 'crit'
        ? '#facc15'
        : kind === 'heal'
        ? '#34d399'
        : kind === 'enemy'
        ? '#fb7185'
        : '#f8fafc';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = kind === 'crit' ? 1.1 : 0.9;
    slot.vx = (Math.random() - 0.5) * 0.7;
    slot.vy = kind === 'crit' ? 1.85 : 1.45;
    slot.vz = (Math.random() - 0.5) * 0.7;
    slot.baseScale = kind === 'crit' ? 1.95 : 1.5;

    sprite.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.4,
      worldPos.y + 0.35,
      worldPos.z + (Math.random() - 0.5) * 0.4
    );
    sprite.scale.set(slot.baseScale, slot.baseScale * 0.375, 1);
    material.opacity = 1;
    sprite.visible = true;
  }

  public update(dt: number) {
    for (const slot of this.pool) {
      if (!slot.active) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.sprite.visible = false;
        continue;
      }
      const t = slot.life / slot.maxLife;
      slot.sprite.position.x += slot.vx * dt;
      slot.sprite.position.y += slot.vy * dt * (1 - t * 0.5);
      slot.sprite.position.z += slot.vz * dt;
      const pop = t < 0.14 ? 0.8 + (t / 0.14) * 0.35 : 1.15 - t * 0.25;
      slot.sprite.scale.set(slot.baseScale * pop, slot.baseScale * 0.375 * pop, 1);
      slot.material.opacity = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
    }
  }

  public dispose() {
    for (const slot of this.pool) {
      this.parent.remove(slot.sprite);
      slot.texture.dispose();
      slot.material.dispose();
    }
    this.pool = [];
  }
}
