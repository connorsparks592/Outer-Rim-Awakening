import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import type { BoxCollider, CircleCollider } from './wastesAndArena';
import { buildCitizenNPC, buildRaiderModel } from './actors';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
} from './uvTiling';
import {
  buildSculptedCargoCrate,
  createBeveledBoxGeo,
  createDesertJarGeo,
} from './sculptedProps';

export const PALACE_EXIT_PORTAL_POS = { x: 0, y: 0, z: 31.0 };
export const PALACE_PIT_GRATE_POS = { x: 0, y: 0, z: -1.5 };
export const PALACE_GRATE_CONSOLE_POS = { x: -4.2, y: 0, z: 1.0 };
export const PALACE_PIT_LIFT_POS = { x: -14.2, y: -11.0, z: 11.2 };
export const PALACE_GATE_SWITCH_POS = { x: 6.4, y: -11.0, z: -10.8 };
export const PALACE_GATE_CRUSH_POS = { x: 0, y: -11.0, z: -13.2 };
export const PALACE_HAN_CARBONITE_POS = { x: 16.4, y: 0, z: -3.5 };
export const PALACE_DUNGEON_CRATE_POS = { x: -20.5, y: 0, z: 15.0 };

export const PALACE_JABBA_NPC_POS = { x: 0, y: 0.9, z: -13.0 };
export const PALACE_BIB_NPC_POS = { x: 4.5, y: 0.9, z: -11.5 };
export const PALACE_EV9D9_NPC_POS = { x: -14.5, y: 0, z: 19.0 };

export function getPalaceInteriorHeight(x: number, z: number, currentY = 0): number {
  // Underground Rancor Pit Cavern floor
  if (currentY < -3.5) {
    // Pit lift pad slightly raised
    if (Math.hypot(x - PALACE_PIT_LIFT_POS.x, z - PALACE_PIT_LIFT_POS.z) < 2.2) {
      return -10.84;
    }
    return -11.0;
  }

  // Max Rebo Band Stage (west throne alcove)
  if (x >= -17.5 && x <= -11.2 && z >= -7.2 && z <= 2.2) {
    return 0.55;
  }

  // Jabba's Raised Stone Dais & Front Steps
  if (x >= -7.6 && x <= 7.6 && z <= -10.0 && z >= -17.2) {
    return 0.9;
  }
  if (x >= -5.5 && x <= 5.5 && z > -10.0 && z <= -8.4) {
    const t = THREE.MathUtils.clamp((-8.4 - z) / 1.6, 0, 1);
    return t * 0.9;
  }

  return 0;
}

export interface BomarrWalkerRig {
  group: THREE.Group;
  legs: THREE.Group[];
  brainMesh: THREE.Mesh;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  speed: number;
  phase: number;
}

export interface RancorRig {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tail: THREE.Group;
  shadow: THREE.Mesh;
  hitFlashMats: THREE.MeshPhongMaterial[];
}

export interface JabbaPalaceInteriorData {
  group: THREE.Group;
  upperCircles: CircleCollider[];
  upperBoxes: BoxCollider[];
  pitCircles: CircleCollider[];
  pitBoxes: BoxCollider[];
  jabbaBodyGroup: THREE.Group;
  jabbaTail: THREE.Group;
  crumbGroup: THREE.Group;
  maxReboGroup: THREE.Group;
  sySnootlesGroup: THREE.Group;
  droopyGroup: THREE.Group;
  bomarrWalkers: BomarrWalkerRig[];
  tortureRackGroup: THREE.Group;
  gonkGroup: THREE.Group;
  dungeonCrateMesh: THREE.Group;
  pitGateGroup: THREE.Group;
  gateSwitchLight: THREE.PointLight;
  gateSwitchBeaconMat: THREE.MeshBasicMaterial;
  rancorRig: RancorRig;
  rancorTelegraphRing: THREE.Mesh;
  rancorTelegraphMat: THREE.MeshBasicMaterial;
  torchLights: THREE.PointLight[];
  excludeFromBatch: THREE.Object3D[];
}

function buildBomarrWalker(tex: TextureLibrary): BomarrWalkerRig {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x333942,
    specular: 0x94a3b8,
    shininess: 54,
  });
  const jarMat = new THREE.MeshPhongMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.42,
    shininess: 88,
    depthWrite: false,
  });
  const brainMat = new THREE.MeshPhongMaterial({
    color: 0xf472b6,
    emissive: 0x9d174d,
    emissiveIntensity: 0.45,
    shininess: 38,
  });

  // Central Spider Chassis Ring & Glass Nutrient Jar
  const chassis = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.24, 8), ironMat);
  chassis.position.y = 0.85;
  group.add(chassis);

  const brainMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), brainMat);
  brainMesh.scale.set(1.0, 0.82, 1.15);
  brainMesh.position.y = 1.14;
  group.add(brainMesh);

  const jarMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.58, 12), jarMat);
  jarMesh.position.y = 1.18;
  group.add(jarMesh);

  const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.12, 10), ironMat);
  capMesh.position.y = 1.5;
  group.add(capMesh);

  // 4 Articulated Mechanical Spider Legs
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const legRoot = new THREE.Group();
    legRoot.position.set(Math.cos(angle) * 0.42, 0.84, Math.sin(angle) * 0.42);
    legRoot.rotation.y = -angle;

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.09, 0.09), ironMat);
    upper.position.set(0.28, 0.12, 0);
    upper.rotation.z = 0.45;
    legRoot.add(upper);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 1.08, 6), ironMat);
    lower.position.set(0.62, -0.34, 0);
    lower.rotation.z = -0.18;
    legRoot.add(lower);

    group.add(legRoot);
    legs.push(legRoot);
  }

  addGroundContactShadow(group, tex.blobShadow, 0.82, 0.82, 0.48, 0.02);

  return {
    group,
    legs,
    brainMesh,
    startX: 0,
    startZ: 15,
    endX: 0,
    endZ: 25,
    speed: 1.5,
    phase: 0,
  };
}

function buildJabbaModel(tex: TextureLibrary): { bodyGroup: THREE.Group; tail: THREE.Group } {
  const bodyGroup = new THREE.Group();
  const huttSkinMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0x767a3f, // Mottled swamp-olive Hutt hide
    specular: 0xa3a668,
    shininess: 32,
  });
  const bellyMat = new THREE.MeshPhongMaterial({
    color: 0xb7a75e,
    specular: 0xd9cb82,
    shininess: 24,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

  // Massive Lower Torso Slug Mound
  const lowerBody = new THREE.Mesh(new THREE.SphereGeometry(1.75, 16, 12), huttSkinMat);
  lowerBody.scale.set(1.28, 0.78, 1.45);
  lowerBody.position.set(0, 0.95, 0);
  lowerBody.castShadow = true;
  bodyGroup.add(lowerBody);

  const bellyRoll = new THREE.Mesh(new THREE.SphereGeometry(1.32, 14, 10), bellyMat);
  bellyRoll.scale.set(1.18, 0.7, 0.95);
  bellyRoll.position.set(0, 0.82, 0.78);
  bodyGroup.add(bellyRoll);

  // Broad Chest & Shoulder Roll
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 12), huttSkinMat);
  chest.scale.set(1.15, 0.92, 1.0);
  chest.position.set(0, 1.9, 0.35);
  chest.castShadow = true;
  bodyGroup.add(chest);

  // Wide Jowled Hutt Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), huttSkinMat);
  head.scale.set(1.22, 0.88, 1.05);
  head.position.set(0, 2.75, 0.58);
  bodyGroup.add(head);

  // Wide Grinning Mouth Slit & Slit Amber Eyes
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.28), new THREE.MeshBasicMaterial({ color: 0x2b1410 }));
  mouth.position.set(0, 2.52, 1.48);
  bodyGroup.add(mouth);

  [-0.42, 0.42].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), eyeMat);
    eye.position.set(ex, 2.95, 1.38);
    bodyGroup.add(eye);

    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.06), pupilMat);
    pupil.position.set(ex, 2.95, 1.52);
    bodyGroup.add(pupil);
  });

  // Stubby Hutt Arms
  [-1.25, 1.25].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 1.15, 8), huttSkinMat);
    arm.position.set(ax, 1.65, 0.85);
    arm.rotation.z = ax < 0 ? 0.55 : -0.55;
    arm.rotation.x = 0.6;
    bodyGroup.add(arm);
  });

  // Heavy Sweeping Hutt Tail curving left across the dais
  const tail = new THREE.Group();
  tail.position.set(-1.35, 0.45, -0.45);
  const tSeg1 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.9, 10), huttSkinMat);
  tSeg1.rotation.z = Math.PI * 0.48;
  tSeg1.rotation.y = -0.35;
  tSeg1.position.set(-1.25, 0.18, 0.2);
  tail.add(tSeg1);
  bodyGroup.add(tail);

  return { bodyGroup, tail };
}

function buildRancorModel(tex: TextureLibrary): RancorRig {
  const group = new THREE.Group();
  const hideMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0x5c3e2b,
    specular: 0x856046,
    shininess: 26,
  });
  const bellyMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0x78553d,
    specular: 0x946b50,
    shininess: 22,
  });
  const clawMat = new THREE.MeshPhongMaterial({
    color: 0xe7dcc8,
    specular: 0xffffff,
    shininess: 50,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  const torso = new THREE.Group();
  torso.position.y = 2.05;
  group.add(torso);

  const chestMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), hideMat);
  chestMesh.scale.set(1.22, 1.08, 0.95);
  chestMesh.position.y = 0.65;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  const gutMesh = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), bellyMat);
  gutMesh.scale.set(1.1, 1.0, 0.95);
  gutMesh.position.set(0, -0.22, 0.25);
  torso.add(gutMesh);

  // Dorsal Back Spines
  for (let i = 0; i < 4; i++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 5), clawMat);
    spine.position.set(0, 1.35 - i * 0.42, -0.95 - i * 0.14);
    spine.rotation.x = -0.65;
    torso.add(spine);
  }

  // Oversized Jawed Head
  const head = new THREE.Group();
  head.position.set(0, 1.45, 1.05);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.98, 1.28), hideMat);
  cranium.position.set(0, 0.22, 0.2);
  head.add(cranium);

  const browRidge = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 0.42), hideMat);
  browRidge.position.set(0, 0.56, 0.72);
  head.add(browRidge);

  [-0.38, 0.38].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
    eye.position.set(ex, 0.34, 0.85);
    head.add(eye);
  });

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.18, 0.2);
  head.add(jaw);

  const jawBox = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 1.22), hideMat);
  jawBox.position.set(0, -0.14, 0.26);
  jaw.add(jawBox);

  [-0.44, -0.15, 0.15, 0.44].forEach((tx) => {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 5), clawMat);
    fang.position.set(tx, 0.18, 0.75);
    jaw.add(fang);
  });

  // Massive Long Sweeping Arms & Curved Claws
  const buildArm = (side: -1 | 1) => {
    const armRoot = new THREE.Group();
    armRoot.position.set(side * 1.55, 0.95, 0.2);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 1.55, 8), hideMat);
    upperArm.position.set(side * 0.16, -0.68, 0.12);
    upperArm.rotation.z = side * -0.18;
    upperArm.castShadow = true;
    armRoot.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.62, 8), hideMat);
    forearm.position.set(side * 0.24, -1.95, 0.42);
    forearm.rotation.x = -0.35;
    armRoot.add(forearm);

    [-0.18, 0, 0.18].forEach((cx) => {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.56, 5), clawMat);
      claw.position.set(side * 0.24 + cx, -2.8, 0.72);
      claw.rotation.x = Math.PI * 0.85;
      armRoot.add(claw);
    });

    torso.add(armRoot);
    return armRoot;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Heavy Muscular Legs
  const buildLeg = (side: -1 | 1) => {
    const legRoot = new THREE.Group();
    legRoot.position.set(side * 0.86, 1.65, -0.1);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 1.15, 8), hideMat);
    thigh.position.y = -0.52;
    legRoot.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.95, 8), hideMat);
    shin.position.y = -1.25;
    legRoot.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.95), hideMat);
    foot.position.set(0, -1.55, 0.22);
    legRoot.add(foot);
    group.add(legRoot);
    return legRoot;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const tail = new THREE.Group();
  tail.position.set(0, 1.35, -1.15);
  const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.5, 8), hideMat);
  tailMesh.rotation.x = -Math.PI * 0.42;
  tailMesh.position.set(0, -0.25, -1.1);
  tail.add(tailMesh);
  torso.add(tail);

  const shadow = addGroundContactShadow(group, tex.blobShadow, 2.4, 2.4, 0.62, 0.03);

  return {
    group,
    torso,
    head,
    jaw,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail,
    shadow,
    hitFlashMats: [hideMat, bellyMat],
  };
}

export function buildJabbasPalaceInteriorGroup(tex: TextureLibrary): JabbaPalaceInteriorData {
  const group = new THREE.Group();
  const upperCircles: CircleCollider[] = [];
  const upperBoxes: BoxCollider[] = [];
  const pitCircles: CircleCollider[] = [];
  const pitBoxes: BoxCollider[] = [];
  const torchLights: THREE.PointLight[] = [];
  const excludeFromBatch: THREE.Object3D[] = [];

  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0x865d42,
  });
  const darkStoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0x4d3426,
  });
  const floorMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0x6b4b35,
  });
  const ironMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x2f2a29,
    specular: 0x78716c,
    shininess: 46,
  });
  const brassMat = new THREE.MeshPhongMaterial({
    color: 0xc28e46,
    specular: 0xfde68a,
    shininess: 68,
  });
  const bannerMat = new THREE.MeshLambertMaterial({
    map: tex.cargoStripe,
    color: 0x8b1c1c,
  });
  const cushionMat = new THREE.MeshLambertMaterial({
    map: tex.clothFabric,
    color: 0x7f1d1d,
  });

  // ==========================================================================
  // 1. UPPER LEVEL FLOORING (Entry Hall, EV-9D9 Dungeon Wing, Grand Throne Room)
  // ==========================================================================
  // Entry Hall Floor (x: -5.5..5.5, z: 12..33)
  const hallFloor = new THREE.Mesh(
    applyWorldPlaneUVs(new THREE.PlaneGeometry(11.4, 22), 11.4, 22, TILE_METERS.PAVING),
    floorMat
  );
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(0, 0, 22.5);
  hallFloor.receiveShadow = true;
  group.add(hallFloor);

  // EV-9D9 Dungeon Floor (x: -24..-5.5, z: 12..26)
  const dungeonFloor = new THREE.Mesh(
    applyWorldPlaneUVs(new THREE.PlaneGeometry(19, 14.5), 19, 14.5, TILE_METERS.METAL),
    ironMat
  );
  dungeonFloor.rotation.x = -Math.PI / 2;
  dungeonFloor.position.set(-14.8, 0, 19.0);
  dungeonFloor.receiveShadow = true;
  group.add(dungeonFloor);

  // Throne Room Perimeter Floor Panels around the central Rancor Pit Grate Opening (radius 3.8 at (0, -1.5))
  [
    { x: 0, z: -10.7, w: 36.4, d: 11.4 }, // North behind grate
    { x: 0, z: 7.5, w: 36.4, d: 10.4 }, // South before grate
    { x: -10.9, z: -1.6, w: 14.6, d: 7.8 }, // West flank
    { x: 10.9, z: -1.6, w: 14.6, d: 7.8 }, // East flank
  ].forEach((p) => {
    const slab = new THREE.Mesh(
      applyWorldPlaneUVs(new THREE.PlaneGeometry(p.w, p.d), p.w, p.d, TILE_METERS.PAVING),
      floorMat
    );
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(p.x, 0, p.z);
    slab.receiveShadow = true;
    group.add(slab);
  });

  // Central Iron Rancor Pit Floor Grate (at (0, 0, -1.5)) with Pit Rim Collar
  const grateCollar = new THREE.Mesh(new THREE.RingGeometry(3.45, 4.15, 24), ironMat);
  grateCollar.rotation.x = -Math.PI / 2;
  grateCollar.position.set(0, 0.03, -1.5);
  group.add(grateCollar);

  for (let b = -3; b <= 3; b++) {
    const barX = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 6.8), ironMat);
    barX.position.set(b * 0.92, -0.04, -1.5);
    group.add(barX);

    const barZ = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.14, 0.14), ironMat);
    barZ.position.set(0, -0.04, -1.5 + b * 0.92);
    group.add(barZ);
  }

  // ==========================================================================
  // 2. VAULTED ENTRY HALL & INTERIOR GREAT BLAST DOOR EXIT
  // ==========================================================================
  // Exit Blast Door at z = 32.8
  const exitDoorSlab = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(7.2, 8.2, 0.9), 7.2, 8.2, 0.9, TILE_METERS.METAL),
    ironMat
  );
  exitDoorSlab.position.set(0, 4.6, 33.0);
  exitDoorSlab.rotation.x = 0.28; // Tilted slightly inward at bottom matching exterior hinge
  group.add(exitDoorSlab);

  const exitPortalLight = new THREE.PointLight(0xf59e0b, 6.5, 16, 1.5);
  exitPortalLight.position.set(0, 2.5, 31.0);
  group.add(exitPortalLight);

  // Entry Hall East Wall & West Wall (with arched doorway cut into EV-9D9 Dungeon at z: 16..22)
  const hallEastWall = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.2, 7.6, 22), 1.2, 7.6, 22, TILE_METERS.STONE_WALL),
    stoneMat
  );
  hallEastWall.position.set(5.9, 3.8, 22.5);
  group.add(hallEastWall);

  [
    { z: 27.8, d: 11.4 },
    { z: 13.8, d: 4.0 },
  ].forEach((seg) => {
    const wWall = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(1.2, 7.6, seg.d), 1.2, 7.6, seg.d, TILE_METERS.STONE_WALL),
      stoneMat
    );
    wWall.position.set(-5.9, 3.8, seg.z);
    group.add(wWall);
  });

  // Lintel above EV-9D9 Dungeon Side Archway
  const dungeonArchLintel = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.4, 3.0, 6.6), 1.4, 3.0, 6.6, TILE_METERS.STONE_WALL),
    stoneMat
  );
  dungeonArchLintel.position.set(-5.9, 6.1, 19.0);
  group.add(dungeonArchLintel);

  // Ribbed Entry Corridor Vault Arches & Wall Torches
  [29.5, 24.5, 19.5, 14.5].forEach((az, i) => {
    const archTop = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(11.4, 1.3, 1.2), 11.4, 1.3, 1.2, TILE_METERS.STONE_WALL),
      darkStoneMat
    );
    archTop.position.set(0, 7.2, az);
    group.add(archTop);

    const torchMesh = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 6), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
    const tx = i % 2 === 0 ? 5.0 : -5.0;
    torchMesh.position.set(tx, 3.4, az);
    group.add(torchMesh);

    if (i % 2 === 0) {
      const tLight = new THREE.PointLight(0xf97316, 6.8, 16, 1.5);
      tLight.position.set(tx * 0.78, 3.6, az);
      group.add(tLight);
      torchLights.push(tLight);
    }
  });

  const hallCeiling = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(13.0, 1.0, 22.5), 13.0, 1.0, 22.5, TILE_METERS.STONE_WALL),
    darkStoneMat
  );
  hallCeiling.position.set(0, 8.0, 22.5);
  group.add(hallCeiling);

  // Upper Hall Colliders
  upperBoxes.push({ minX: 5.2, maxX: 7.5, minZ: 11.5, maxZ: 34.0 }); // Hall East
  upperBoxes.push({ minX: -7.5, maxX: -5.2, minZ: 22.2, maxZ: 34.0 }); // Hall West South
  upperBoxes.push({ minX: -7.5, maxX: -5.2, minZ: 11.5, maxZ: 15.8 }); // Hall West North
  upperBoxes.push({ minX: -6.5, maxX: 6.5, minZ: 32.2, maxZ: 34.5 }); // South Blast Door Wall

  // 2 Patrolling B'omarr Brain-Jar Walkers
  const bomarr1 = buildBomarrWalker(tex);
  bomarr1.startX = -2.2;
  bomarr1.startZ = 14.0;
  bomarr1.endX = 2.2;
  bomarr1.endZ = 27.0;
  bomarr1.speed = 1.65;
  bomarr1.group.position.set(-2.2, 0, 14.0);
  group.add(bomarr1.group);
  excludeFromBatch.push(bomarr1.group);

  const bomarr2 = buildBomarrWalker(tex);
  bomarr2.startX = 9.5;
  bomarr2.startZ = 7.5;
  bomarr2.endX = -9.5;
  bomarr2.endZ = 7.5;
  bomarr2.speed = 1.45;
  bomarr2.phase = Math.PI;
  bomarr2.group.position.set(9.5, 0, 7.5);
  group.add(bomarr2.group);
  excludeFromBatch.push(bomarr2.group);

  // ==========================================================================
  // 3. EV-9D9 DROID DUNGEON & BOILER WING (x: -24..-6, z: 12..26)
  // ==========================================================================
  // Perimeter walls around Dungeon
  [
    { x: -24.2, z: 19.0, w: 1.2, h: 7.2, d: 14.5 },
    { x: -15.0, z: 11.8, w: 18.6, h: 7.2, d: 1.2 },
    { x: -15.0, z: 26.2, w: 18.6, h: 7.2, d: 1.2 },
  ].forEach((dw) => {
    const wall = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(dw.w, dw.h, dw.d), dw.w, dw.h, dw.d, TILE_METERS.STONE_WALL), darkStoneMat);
    wall.position.set(dw.x, dw.h * 0.5, dw.z);
    group.add(wall);
  });
  const dungeonCeil = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(19.5, 1.0, 15.0), 19.5, 1.0, 15.0, TILE_METERS.METAL),
    ironMat
  );
  dungeonCeil.position.set(-15.0, 7.5, 19.0);
  group.add(dungeonCeil);

  upperBoxes.push({ minX: -25.0, maxX: -23.4, minZ: 11.0, maxZ: 27.0 });
  upperBoxes.push({ minX: -25.0, maxX: -5.5, minZ: 11.0, maxZ: 12.6 });
  upperBoxes.push({ minX: -25.0, maxX: -5.5, minZ: 25.4, maxZ: 27.0 });

  // EV-9D9 Interactive Torture Supervisor Droid
  const ev9d9Rig = buildCitizenNPC(tex, 'merchant_sand');
  ev9d9Rig.group.position.set(PALACE_EV9D9_NPC_POS.x, PALACE_EV9D9_NPC_POS.y, PALACE_EV9D9_NPC_POS.z);
  ev9d9Rig.group.rotation.y = Math.PI * 0.5;
  group.add(ev9d9Rig.group);
  excludeFromBatch.push(ev9d9Rig.group);
  upperCircles.push({ x: PALACE_EV9D9_NPC_POS.x, z: PALACE_EV9D9_NPC_POS.z, r: 0.75 });

  // EV-9D9 Diagnostic Desk & Boiler Vats
  const dungeonDesk = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.4, 1.05, 2.8), 1.4, 1.05, 2.8, TILE_METERS.METAL),
    ironMat
  );
  dungeonDesk.position.set(-13.2, 0.52, 19.0);
  group.add(dungeonDesk);
  upperCircles.push({ x: -13.2, z: 19.0, r: 1.3 });

  const boilerVat = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(1.4, 1.5, 5.2, 12), 1.45, 5.2, TILE_METERS.METAL),
    ironMat
  );
  boilerVat.position.set(-21.8, 2.6, 23.2);
  group.add(boilerVat);
  upperCircles.push({ x: -21.8, z: 23.2, r: 1.65 });

  // Suspended Swaying Droid Torture Rack
  const tortureRackGroup = new THREE.Group();
  tortureRackGroup.position.set(-18.2, 5.8, 16.2);
  const rackChain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), ironMat);
  rackChain.position.y = -1.3;
  tortureRackGroup.add(rackChain);
  const rackDroid = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.25, 0.48), brassMat);
  rackDroid.position.y = -3.0;
  tortureRackGroup.add(rackDroid);
  group.add(tortureRackGroup);
  excludeFromBatch.push(tortureRackGroup);

  // Captive GNK ("Gonk") Power Droid (beveled armored hull)
  const gonkGroup = new THREE.Group();
  gonkGroup.position.set(-19.5, 0, 22.0);
  const gonkBody = new THREE.Mesh(
    createBeveledBoxGeo(0.75, 1.05, 0.65, 0.08, 0.045, 2, TILE_METERS.METAL),
    ironMat
  );
  gonkBody.position.y = 0.92;
  gonkGroup.add(gonkBody);
  const gonkCollar = new THREE.Mesh(
    createBeveledBoxGeo(0.8, 0.1, 0.7, 0.07, 0.02, 1, TILE_METERS.METAL),
    brassMat
  );
  gonkCollar.position.y = 0.96;
  gonkGroup.add(gonkCollar);
  [-0.2, 0.2].forEach((gx) => {
    const leg = new THREE.Mesh(
      createBeveledBoxGeo(0.18, 0.45, 0.26, 0.03, 0.02, 1, TILE_METERS.METAL),
      ironMat
    );
    leg.position.set(gx, 0.22, 0);
    gonkGroup.add(leg);
  });
  addGroundContactShadow(gonkGroup, tex.blobShadow, 0.65, 0.65, 0.48, 0.02);
  group.add(gonkGroup);
  excludeFromBatch.push(gonkGroup);
  upperCircles.push({ x: -19.5, z: 22.0, r: 0.7 });

  // Dungeon Salvage Crate (sculpted multi-part cargo crate)
  const dungeonCrateMesh = buildSculptedCargoCrate(
    1.32,
    0.96,
    1.05,
    new THREE.MeshPhongMaterial({ map: tex.cargoStripe, color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
    ironMat,
    brassMat
  );
  dungeonCrateMesh.position.set(PALACE_DUNGEON_CRATE_POS.x, 0, PALACE_DUNGEON_CRATE_POS.z);
  group.add(dungeonCrateMesh);
  excludeFromBatch.push(dungeonCrateMesh);

  const dungeonLight = new THREE.PointLight(0x34d399, 7.0, 20, 1.5);
  dungeonLight.position.set(-16.5, 4.8, 19.0);
  group.add(dungeonLight);

  // ==========================================================================
  // 4. GRAND THRONE ROOM (x: -18..18, z: -18..12)
  // ==========================================================================
  // Outer Throne Room Perimeter Stone Walls & Giant Vaulted Ribbed Dome Ceiling
  [
    { x: 0, z: -18.2, w: 37.6, h: 11.5, d: 1.4 }, // North behind Jabba
    { x: -18.4, z: -3.0, w: 1.4, h: 11.5, d: 31.2 }, // West behind Max Rebo stage
    { x: 18.4, z: -3.0, w: 1.4, h: 11.5, d: 31.2 }, // East behind Han Carbonite
    { x: -11.8, z: 12.2, w: 13.6, h: 11.5, d: 1.4 }, // South-West return wall
    { x: 11.8, z: 12.2, w: 13.6, h: 11.5, d: 1.4 }, // South-East return wall
  ].forEach((tw) => {
    const wall = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(tw.w, tw.h, tw.d), tw.w, tw.h, tw.d, TILE_METERS.STONE_WALL),
      stoneMat
    );
    wall.position.set(tw.x, tw.h * 0.5, tw.z);
    wall.receiveShadow = true;
    group.add(wall);
  });

  // Domed Rotunda Ceiling (18m radius)
  const throneCeiling = new THREE.Mesh(
    new THREE.SphereGeometry(22, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
    darkStoneMat
  );
  throneCeiling.material.side = THREE.BackSide;
  throneCeiling.position.set(0, 7.5, -3.0);
  group.add(throneCeiling);

  // Throne Room Perimeter Colliders (leaving z = 12.2 center [-5.2..+5.2] open to Entry Hall)
  upperBoxes.push({ minX: -19.2, maxX: 19.2, minZ: -19.2, maxZ: -17.3 });
  upperBoxes.push({ minX: -19.2, maxX: -17.4, minZ: -19.2, maxZ: 13.2 });
  upperBoxes.push({ minX: 17.4, maxX: 19.2, minZ: -19.2, maxZ: 13.2 });
  upperBoxes.push({ minX: -19.2, maxX: -5.2, minZ: 11.4, maxZ: 13.2 });
  upperBoxes.push({ minX: 5.2, maxX: 19.2, minZ: 11.4, maxZ: 13.2 });

  // Buttress Pillars & Crimson Cartel Tapestries around Throne Room
  [
    [-16.8, -12.0],
    [16.8, -12.0],
    [-16.8, 5.5],
    [16.8, 5.5],
  ].forEach(([px, pz]) => {
    const col = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(1.6, 10.5, 1.6), 1.6, 10.5, 1.6, TILE_METERS.STONE_WALL),
      darkStoneMat
    );
    col.position.set(px, 5.25, pz);
    group.add(col);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.2, 1.8), bannerMat);
    banner.position.set(px + (px < 0 ? 0.92 : -0.92), 5.6, pz);
    group.add(banner);
    upperCircles.push({ x: px, z: pz, r: 1.0 });
  });

  // Jabba's Raised Stone Dais & Steps (beveled stone slabs)
  const daisDeck = new THREE.Mesh(
    createBeveledBoxGeo(15.2, 0.9, 7.4, 0.28, 0.09, 2, TILE_METERS.STONE_WALL),
    darkStoneMat
  );
  daisDeck.position.set(0, 0.45, -13.7);
  daisDeck.receiveShadow = true;
  group.add(daisDeck);

  const daisRug = new THREE.Mesh(
    createBeveledBoxGeo(10.5, 0.1, 4.6, 0.22, 0.03, 1, TILE_METERS.CLOTH),
    cushionMat
  );
  daisRug.position.set(0, 0.93, -13.2);
  group.add(daisRug);

  const daisSteps = new THREE.Mesh(
    createBeveledBoxGeo(11.0, 0.45, 1.8, 0.16, 0.06, 2, TILE_METERS.STONE_WALL),
    stoneMat
  );
  daisSteps.position.set(0, 0.22, -9.2);
  group.add(daisSteps);

  // Jabba the Hutt Model on Dais
  const jabbaVisual = buildJabbaModel(tex);
  jabbaVisual.bodyGroup.position.set(PALACE_JABBA_NPC_POS.x, PALACE_JABBA_NPC_POS.y, PALACE_JABBA_NPC_POS.z);
  group.add(jabbaVisual.bodyGroup);
  excludeFromBatch.push(jabbaVisual.bodyGroup);
  upperCircles.push({ x: PALACE_JABBA_NPC_POS.x, z: PALACE_JABBA_NPC_POS.z, r: 2.3 });

  // Hookah Pipe & Frog Chuba Bowl beside Jabba (lathed brass urn)
  const hookahBase = new THREE.Mesh(createDesertJarGeo(0.5, 0.72), brassMat);
  hookahBase.position.set(2.4, 0.9, -11.4);
  group.add(hookahBase);
  const hookahTank = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 14, 12),
    new THREE.MeshPhongMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.45, transparent: true, opacity: 0.78 })
  );
  hookahTank.position.set(2.4, 1.82, -11.4);
  group.add(hookahTank);

  // Salacious B. Crumb perched beside Jabba
  const crumbGroup = new THREE.Group();
  crumbGroup.position.set(-2.35, 1.0, -12.3);
  const crumbBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshLambertMaterial({ color: 0x92400e }));
  crumbBody.position.y = 0.28;
  crumbGroup.add(crumbBody);
  const crumbHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshLambertMaterial({ color: 0xb45309 }));
  crumbHead.position.set(0, 0.62, 0.08);
  crumbGroup.add(crumbHead);
  [-0.25, 0.25].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 5), new THREE.MeshLambertMaterial({ color: 0x92400e }));
    ear.position.set(ex, 0.68, 0);
    ear.rotation.z = ex < 0 ? 1.1 : -1.1;
    crumbGroup.add(ear);
  });
  group.add(crumbGroup);
  excludeFromBatch.push(crumbGroup);

  // Bib Fortuna Interactive Majordomo on Dais Right
  const bibRig = buildCitizenNPC(tex, 'noble_teal');
  bibRig.group.position.set(PALACE_BIB_NPC_POS.x, PALACE_BIB_NPC_POS.y, PALACE_BIB_NPC_POS.z);
  bibRig.group.rotation.y = -0.35;
  group.add(bibRig.group);
  excludeFromBatch.push(bibRig.group);
  upperCircles.push({ x: PALACE_BIB_NPC_POS.x, z: PALACE_BIB_NPC_POS.z, r: 0.72 });

  // Gamorrean Throne Guards flanking Dais Steps
  [
    { x: -6.8, z: -9.5, yaw: 0.25 },
    { x: 6.8, z: -9.5, yaw: -0.25 },
  ].forEach((gg) => {
    const gRig = buildRaiderModel(tex, true);
    gRig.group.scale.set(1.18, 0.96, 1.2);
    gRig.group.position.set(gg.x, 0, gg.z);
    gRig.group.rotation.y = gg.yaw;
    group.add(gRig.group);
    upperCircles.push({ x: gg.x, z: gg.z, r: 0.9 });
  });

  const daisSpotlight = new THREE.PointLight(0xf59e0b, 10.0, 22, 1.4);
  daisSpotlight.position.set(0, 6.8, -11.5);
  group.add(daisSpotlight);

  // HAN SOLO IN CARBONITE WALL ALCOVE (East Wall at x = 16.8, z = -3.5)
  const carboniteFrame = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(0.9, 4.4, 3.2), 0.9, 4.4, 3.2, TILE_METERS.STONE_WALL),
    darkStoneMat
  );
  carboniteFrame.position.set(17.3, 2.2, -3.5);
  group.add(carboniteFrame);

  const carboniteMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x64748b,
    specular: 0xcbd5e1,
    shininess: 78,
  });
  const carboniteSlab = new THREE.Mesh(
    createBeveledBoxGeo(0.58, 3.3, 1.68, 0.1, 0.05, 2, TILE_METERS.METAL),
    carboniteMat
  );
  carboniteSlab.position.set(16.95, 2.05, -3.5);
  carboniteSlab.rotation.z = 0.08;
  group.add(carboniteSlab);

  // Sculpted Bas-Relief Solo Figure Frozen in the Slab
  const reliefHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), carboniteMat);
  reliefHead.position.set(16.65, 2.95, -3.5);
  group.add(reliefHead);
  const reliefTorso = new THREE.Mesh(
    createBeveledBoxGeo(0.3, 1.05, 0.62, 0.12, 0.04, 2),
    carboniteMat
  );
  reliefTorso.position.set(16.68, 2.2, -3.5);
  group.add(reliefTorso);
  [-0.36, 0.36].forEach((hz) => {
    const hand = new THREE.Mesh(
      createBeveledBoxGeo(0.24, 0.42, 0.16, 0.06, 0.025, 1),
      carboniteMat
    );
    hand.position.set(16.58, 2.75, -3.5 + hz);
    group.add(hand);
  });

  // Glowing Carbonite Control Bars & Eerie Red-Amber Spotlight
  const carbStrip = new THREE.Mesh(
    createBeveledBoxGeo(0.1, 1.2, 0.2, 0.03, 0.015, 1),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  carbStrip.position.set(16.68, 1.85, -4.52);
  group.add(carbStrip);

  const carboniteLight = new THREE.PointLight(0xef4444, 7.5, 11, 1.5);
  carboniteLight.position.set(15.2, 3.2, -3.5);
  group.add(carboniteLight);
  upperCircles.push({ x: 16.9, z: -3.5, r: 1.2 });

  // MAX REBO BAND ALCOVE STAGE (West Wall at x = -14.2, z = -2.5, y = 0.55)
  const stageDeck = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(4.4, 4.8, 0.55, 16), 4.6, 0.55, TILE_METERS.STONE_WALL),
    darkStoneMat
  );
  stageDeck.position.set(-14.2, 0.275, -2.5);
  stageDeck.receiveShadow = true;
  group.add(stageDeck);

  // Max Rebo (Blue Ortolan inside Crimson Circular Nalargon Organ)
  const maxReboGroup = new THREE.Group();
  maxReboGroup.position.set(-14.6, 0.55, -2.5);
  maxReboGroup.rotation.y = Math.PI * 0.5;
  const organRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 8, 18), new THREE.MeshPhongMaterial({ color: 0xb91c1c, shininess: 48 }));
  organRing.rotation.x = Math.PI / 2;
  organRing.position.y = 0.85;
  maxReboGroup.add(organRing);
  const reboBody = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), new THREE.MeshLambertMaterial({ color: 0x3b82f6 }));
  reboBody.position.y = 0.82;
  maxReboGroup.add(reboBody);
  const reboHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), new THREE.MeshLambertMaterial({ color: 0x60a5fa }));
  reboHead.position.set(0, 1.52, 0.08);
  maxReboGroup.add(reboHead);
  [-0.38, 0.38].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.28), new THREE.MeshLambertMaterial({ color: 0x3b82f6 }));
    ear.position.set(ex, 1.38, 0);
    ear.rotation.z = ex < 0 ? 0.35 : -0.35;
    maxReboGroup.add(ear);
  });
  group.add(maxReboGroup);
  excludeFromBatch.push(maxReboGroup);

  // Sy Snootles (Tall Lanky Singer at Mic Stand)
  const sySnootlesGroup = new THREE.Group();
  sySnootlesGroup.position.set(-12.6, 0.55, -0.4);
  sySnootlesGroup.rotation.y = Math.PI * 0.4;
  const syBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.35, 8), new THREE.MeshLambertMaterial({ color: 0xd6b48c }));
  syBody.position.y = 0.88;
  sySnootlesGroup.add(syBody);
  const syShawl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.42, 8), cushionMat);
  syShawl.position.y = 1.1;
  sySnootlesGroup.add(syShawl);
  const syHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshLambertMaterial({ color: 0xd6b48c }));
  syHead.position.y = 1.72;
  sySnootlesGroup.add(syHead);
  const sySnout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.42, 6), new THREE.MeshLambertMaterial({ color: 0xd6b48c }));
  sySnout.rotation.x = Math.PI / 2;
  sySnout.position.set(0, 1.68, 0.3);
  sySnootlesGroup.add(sySnout);
  const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 6), brassMat);
  micStand.position.set(0, 0.78, 0.62);
  sySnootlesGroup.add(micStand);
  group.add(sySnootlesGroup);
  excludeFromBatch.push(sySnootlesGroup);

  // Droopy McCool (Horn Player)
  const droopyGroup = new THREE.Group();
  droopyGroup.position.set(-13.2, 0.55, -4.6);
  droopyGroup.rotation.y = Math.PI * 0.55;
  const droopyBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.15, 8), new THREE.MeshLambertMaterial({ color: 0xa16207 }));
  droopyBody.position.y = 0.62;
  droopyGroup.add(droopyBody);
  const droopyHead = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshLambertMaterial({ color: 0xca8a04 }));
  droopyHead.position.y = 1.32;
  droopyGroup.add(droopyHead);
  const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.1, 6), brassMat);
  flute.rotation.x = Math.PI * 0.45;
  flute.position.set(0, 1.18, 0.52);
  droopyGroup.add(flute);
  group.add(droopyGroup);
  excludeFromBatch.push(droopyGroup);

  const stageSpotlight = new THREE.PointLight(0xe879f9, 7.5, 14, 1.5);
  stageSpotlight.position.set(-12.5, 4.4, -2.5);
  group.add(stageSpotlight);
  upperCircles.push({ x: -14.2, z: -2.5, r: 4.1 });

  // Rancor Pit Drop Control Console on Upper Floor beside Grate
  const grateConsole = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.25, 0.7), ironMat);
  grateConsole.position.set(PALACE_GRATE_CONSOLE_POS.x, 0.62, PALACE_GRATE_CONSOLE_POS.z);
  group.add(grateConsole);
  const grateConsoleBtn = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.28), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  grateConsoleBtn.position.set(PALACE_GRATE_CONSOLE_POS.x, 1.28, PALACE_GRATE_CONSOLE_POS.z);
  group.add(grateConsoleBtn);
  upperCircles.push({ x: PALACE_GRATE_CONSOLE_POS.x, z: PALACE_GRATE_CONSOLE_POS.z, r: 0.75 });

  // ==========================================================================
  // 5. UNDERGROUND RANCOR PIT CAVERN (y = -11.0, x: -18..18, z: -18..18)
  // ==========================================================================
  const pitFloor = new THREE.Mesh(
    applyWorldPlaneUVs(new THREE.PlaneGeometry(36, 36), 36, 36, TILE_METERS.SAND),
    new THREE.MeshLambertMaterial({ map: tex.desertSand, color: 0x4d3726 })
  );
  pitFloor.rotation.x = -Math.PI / 2;
  pitFloor.position.set(0, -11.0, 0);
  pitFloor.receiveShadow = true;
  group.add(pitFloor);

  // Cavern Stone Ceiling framing the Open Shaft beneath the Throne Room Grate
  [
    { x: 0, z: -11.5, w: 36, d: 13.0 },
    { x: 0, z: 9.8, w: 36, d: 15.6 },
    { x: -10.8, z: -1.5, w: 14.4, d: 7.0 },
    { x: 10.8, z: -1.5, w: 14.4, d: 7.0 },
  ].forEach((c) => {
    const slab = new THREE.Mesh(
      applyWorldPlaneUVs(new THREE.PlaneGeometry(c.w, c.d), c.w, c.d, TILE_METERS.STONE_WALL),
      darkStoneMat
    );
    slab.rotation.x = Math.PI / 2;
    slab.position.set(c.x, -2.4, c.z);
    group.add(slab);
  });

  // Shaft Collar Walls connecting Throne Room Grate (y = 0) down to Cavern Ceiling (y = -2.4)
  [
    { x: 0, z: -5.0, w: 7.2, d: 0.25 },
    { x: 0, z: 2.0, w: 7.2, d: 0.25 },
    { x: -3.6, z: -1.5, w: 0.25, d: 7.2 },
    { x: 3.6, z: -1.5, w: 0.25, d: 7.2 },
  ].forEach((sw) => {
    const shaftWall = new THREE.Mesh(new THREE.BoxGeometry(sw.w, 2.45, sw.d), darkStoneMat);
    shaftWall.position.set(sw.x, -1.22, sw.z);
    group.add(shaftWall);
  });

  // Deep Crimson Alcove Glow behind the Spiked Rancor Cavern Gate
  const pitAlcoveLight = new THREE.PointLight(0xdc2626, 6.5, 16, 1.5);
  pitAlcoveLight.position.set(0, -7.4, -14.8);
  group.add(pitAlcoveLight);

  // Cavern Rock Perimeter Walls (y = -11..-2)
  [
    { x: 0, z: -16.8, w: 35.0, h: 9.2, d: 2.0 },
    { x: 0, z: 16.8, w: 35.0, h: 9.2, d: 2.0 },
    { x: -16.8, z: 0, w: 2.0, h: 9.2, d: 35.0 },
    { x: 16.8, z: 0, w: 2.0, h: 9.2, d: 35.0 },
  ].forEach((pw) => {
    const wall = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(pw.w, pw.h, pw.d), pw.w, pw.h, pw.d, TILE_METERS.STONE_WALL), darkStoneMat);
    wall.position.set(pw.x, -6.5, pw.z);
    group.add(wall);
  });

  pitBoxes.push({ minX: -18.0, maxX: 18.0, minZ: -18.0, maxZ: -15.6 });
  pitBoxes.push({ minX: -18.0, maxX: 18.0, minZ: 15.6, maxZ: 18.0 });
  pitBoxes.push({ minX: -18.0, maxX: -15.6, minZ: -18.0, maxZ: 18.0 });
  pitBoxes.push({ minX: 15.6, maxX: 18.0, minZ: -18.0, maxZ: 18.0 });

  // Overhead Shaft Spotlight pouring through Throne Room Grate onto Pit Center
  const pitGrateLight = new THREE.PointLight(0xf59e0b, 14.0, 28, 1.3);
  pitGrateLight.position.set(0, -3.5, -1.5);
  group.add(pitGrateLight);

  // Scattered Sunless Bones & Skull Trophies on Cavern Sand
  const boneMat = new THREE.MeshLambertMaterial({ color: 0xe7dcc8 });
  [
    [-6.2, 4.5, 0.4],
    [8.2, -3.5, -0.8],
    [4.4, 9.2, 1.1],
    [-9.2, -6.8, 0.2],
  ].forEach(([bx, bz, rot]) => {
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), boneMat);
    bone.position.set(bx, -10.85, bz);
    bone.rotation.z = Math.PI / 2;
    bone.rotation.y = rot;
    group.add(bone);
  });

  // Heavy Spiked Cavern Gate Alcove on North Cavern Wall (x = 0, z = -14.2)
  [-3.8, 3.8].forEach((gx) => {
    const framePier = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(1.6, 8.2, 2.4), 1.6, 8.2, 2.4, TILE_METERS.STONE_WALL), darkStoneMat);
    framePier.position.set(gx, -6.9, -13.6);
    group.add(framePier);
    pitCircles.push({ x: gx, z: -13.6, r: 1.25 });
  });

  const gateTopArch = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(9.2, 2.2, 2.6), 9.2, 2.2, 2.6, TILE_METERS.STONE_WALL), darkStoneMat);
  gateTopArch.position.set(0, -3.6, -13.6);
  group.add(gateTopArch);

  // Animated Heavy Spiked Iron Cavern Gate (slams down from y = -6.8 to y = -11.0!)
  const pitGateGroup = new THREE.Group();
  pitGateGroup.position.set(0, -6.6, -13.2);
  const gateBars = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(6.2, 5.2, 0.48), 6.2, 5.2, 0.48, TILE_METERS.METAL),
    ironMat
  );
  gateBars.position.y = 2.6;
  pitGateGroup.add(gateBars);
  for (let s = -2.4; s <= 2.4; s += 0.8) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 5), ironMat);
    spike.rotation.x = Math.PI;
    spike.position.set(s, -0.35, 0);
    pitGateGroup.add(spike);
  }
  group.add(pitGateGroup);
  excludeFromBatch.push(pitGateGroup);

  // Interactive Cavern Gate Crush Switch Panel (x = 6.4, z = -10.8)
  const switchPedestal = new THREE.Mesh(
    createBeveledBoxGeo(0.95, 1.35, 0.8, 0.12, 0.04, 2, TILE_METERS.METAL),
    ironMat
  );
  switchPedestal.position.set(PALACE_GATE_SWITCH_POS.x, -10.32, PALACE_GATE_SWITCH_POS.z);
  group.add(switchPedestal);

  const gateSwitchBeaconMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const switchBtn = new THREE.Mesh(
    createBeveledBoxGeo(0.42, 0.24, 0.36, 0.05, 0.02, 1),
    gateSwitchBeaconMat
  );
  switchBtn.position.set(PALACE_GATE_SWITCH_POS.x, -9.58, PALACE_GATE_SWITCH_POS.z);
  group.add(switchBtn);

  const gateSwitchLight = new THREE.PointLight(0x22c55e, 6.0, 10, 1.6);
  gateSwitchLight.position.set(PALACE_GATE_SWITCH_POS.x, -9.0, PALACE_GATE_SWITCH_POS.z);
  group.add(gateSwitchLight);
  excludeFromBatch.push(switchBtn, gateSwitchLight);
  pitCircles.push({ x: PALACE_GATE_SWITCH_POS.x, z: PALACE_GATE_SWITCH_POS.z, r: 0.85 });

  // Pit Maintenance Lift Pad back up to Throne Room (x = -14.2, z = 11.2)
  const liftPad = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 0.22, 16), ironMat);
  liftPad.position.set(PALACE_PIT_LIFT_POS.x, -10.9, PALACE_PIT_LIFT_POS.z);
  group.add(liftPad);
  const liftLever = new THREE.Mesh(
    createBeveledBoxGeo(0.7, 1.3, 0.6, 0.1, 0.035, 2, TILE_METERS.METAL),
    brassMat
  );
  liftLever.position.set(PALACE_PIT_LIFT_POS.x - 1.6, -10.35, PALACE_PIT_LIFT_POS.z);
  group.add(liftLever);
  const liftLight = new THREE.PointLight(0x38bdf8, 5.5, 11, 1.5);
  liftLight.position.set(PALACE_PIT_LIFT_POS.x, -8.8, PALACE_PIT_LIFT_POS.z);
  group.add(liftLight);

  // Towering Animated Bull Rancor Boss + Telegraph Ring
  const rancorRig = buildRancorModel(tex);
  rancorRig.group.position.set(0, -11.0, -9.0);
  group.add(rancorRig.group);
  excludeFromBatch.push(rancorRig.group);

  const rancorTelegraphMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rancorTelegraphRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.0, 32), rancorTelegraphMat);
  rancorTelegraphRing.rotation.x = -Math.PI / 2;
  rancorTelegraphRing.position.set(0, -10.95, -9.0);
  rancorTelegraphRing.visible = false;
  group.add(rancorTelegraphRing);
  excludeFromBatch.push(rancorTelegraphRing);

  return {
    group,
    upperCircles,
    upperBoxes,
    pitCircles,
    pitBoxes,
    jabbaBodyGroup: jabbaVisual.bodyGroup,
    jabbaTail: jabbaVisual.tail,
    crumbGroup,
    maxReboGroup,
    sySnootlesGroup,
    droopyGroup,
    bomarrWalkers: [bomarr1, bomarr2],
    tortureRackGroup,
    gonkGroup,
    dungeonCrateMesh,
    pitGateGroup,
    gateSwitchLight,
    gateSwitchBeaconMat,
    rancorRig,
    rancorTelegraphRing,
    rancorTelegraphMat,
    torchLights,
    excludeFromBatch,
  };
}
