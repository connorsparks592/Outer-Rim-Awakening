import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import { createRustCanyonSandMaterial, type RustSandMaterialHandle } from './desertSand';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
} from './uvTiling';
import { createPodraceTrackCurve } from './podrace';
import {
  MOS_ESPA_SEATS,
  SEAT_SLOT_SPACING,
  getSeatSlotTransform,
  type SeatAnchorDef,
} from './seats';
import {
  buildArcadeBuilding,
  buildBalustradeRun,
  buildFoliageTree,
  buildMarketStall,
  buildMesaButte,
  buildMosEisleyGateArch,
  buildOrnateStreetlamp,
  buildSkylineBackdrop,
  buildSpeederModel,
  buildStreetCanopy,
  buildVaporator,
} from './architecture';
import { buildCitizenNPC, buildRaiderModel, type CitizenActor, type JointedActorRig } from './actors';
import { buildStarWarsAircraft } from './starWarsAircraft';
import { buildSpeederGaragePad } from './vehicles';
import { buildTimeTrialTrackVisuals, TIME_TRIAL_PYLON_POS, type TimeTrialWorldRig } from './timeTrial';
import {
  createBeveledBoxGeo,
  createDrapedAwningGeo,
  createSculptedArchGeo,
  createSkiffHullGeo,
  createStratifiedRockGeo,
  createTurnedPostGeo,
} from './sculptedProps';

export { MOS_ESPA_SEATS, type SeatAnchorDef };

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WastesCrate {
  id: string;
  mesh: THREE.Mesh;
  x: number;
  z: number;
  hp: number;
  looted: boolean;
  reward: 'credits' | 'bacta';
}

export interface WastesEnemy {
  id: string;
  name: string;
  isDroid: boolean;
  rig: JointedActorRig;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldown: number;
  hitFlash: number;
  stridePhase: number;
  dropReward: 'credits' | 'bacta';
}

export interface SarlaccTentacle {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
  baseYaw: number;
  phase: number;
}

export interface SarlaccPitRig {
  group: THREE.Group;
  tentacles: SarlaccTentacle[];
  beaks: THREE.Mesh[];
  mawLight: THREE.PointLight;
  x: number;
  z: number;
}

export interface CarkoonStrongboxRig {
  group: THREE.Group;
  beaconPillar: THREE.Mesh;
  light: THREE.PointLight;
  x: number;
  z: number;
}

export interface JabbaBlastDoorRig {
  doorPivot: THREE.Group;
  eyeGroup: THREE.Group;
  doorLight: THREE.PointLight;
  portalPos: { x: number; y: number; z: number };
}

// SeatAnchorDef & MOS_ESPA_SEATS moved to ./seats to share cleanly across engine & multiplayer protocol

/**
 * Procedural Rogue Security / Assassin Droid Model for Jundland Wastes encounters.
 */
export function buildRogueDroidModel(tex: TextureLibrary): JointedActorRig {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x4b5563,
    specular: 0x94a3b8,
    shininess: 56,
  });
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x7c2d12,
    shininess: 28,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 12),
    new THREE.MeshBasicMaterial({ map: tex.blobShadow, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const torso = new THREE.Group();
  torso.position.y = 0.96;
  group.add(torso);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.34), metalMat);
  chassis.position.y = 0.28;
  chassis.castShadow = true;
  torso.add(chassis);

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 8), eyeMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.34, 0.02);
  torso.add(chestCore);

  const pauldrons = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.32), rustMat);
  pauldrons.position.y = 0.56;
  torso.add(pauldrons);

  const head = new THREE.Group();
  head.position.y = 0.72;
  torso.add(head);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.32, 8), metalMat);
  dome.position.y = 0.14;
  head.add(dome);

  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.1), eyeMat);
  optic.position.set(0, 0.18, 0.16);
  head.add(optic);

  const makeLimb = (sx: number, isLeg: boolean) => {
    const g = new THREE.Group();
    if (isLeg) {
      g.position.set(sx * 0.16, 0.88, 0);
      group.add(g);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.44, 6), metalMat);
      upper.position.y = -0.22;
      g.add(upper);
      const shin = new THREE.Group();
      shin.position.y = -0.44;
      g.add(shin);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.16), rustMat);
      lower.position.y = -0.21;
      shin.add(lower);
      return { limb: g, sub: shin };
    }
    g.position.set(sx * 0.38, 0.54, 0);
    torso.add(g);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.38, 6), metalMat);
    arm.position.y = -0.18;
    g.add(arm);
    const forearm = new THREE.Group();
    forearm.position.y = -0.36;
    g.add(forearm);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.34), rustMat);
    gun.position.set(0, -0.06, 0.12);
    forearm.add(gun);
    return { limb: g, sub: forearm };
  };

  const lLeg = makeLimb(-1, true);
  const rLeg = makeLimb(1, true);
  const lArm = makeLimb(-1, false);
  const rArm = makeLimb(1, false);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.06, 0.3);
  rArm.sub.add(muzzlePoint);

  return {
    group,
    torso,
    head,
    leftArm: lArm.limb,
    rightArm: rArm.limb,
    leftForearm: lArm.sub,
    rightForearm: rArm.sub,
    leftLeg: lLeg.limb,
    rightLeg: rLeg.limb,
    leftShin: lLeg.sub,
    rightShin: rLeg.sub,
    blobShadow: shadow,
    muzzlePoint,
  };
}

/**
 * Speeder Taxi Stand & Gate Archway + Dispatch Holo-Terminal + Parked Repulsor Taxi.
 */
export function buildTaxiStand(
  tex: TextureLibrary,
  opts?: { withArchway?: boolean; beaconHex?: number }
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x565f6b,
    shininess: 46,
  });
  const beaconHex = opts?.beaconHex ?? 0x38bdf8;

  // Beveled sandstone platform pad
  const pad = new THREE.Mesh(
    createBeveledBoxGeo(6.8, 0.24, 5.4, 0.35, 0.08, 2, TILE_METERS.STONE_WALL),
    stoneMat
  );
  pad.position.y = 0.12;
  pad.receiveShadow = true;
  g.add(pad);

  // Parked Speeder Taxi on right side of pad
  const taxi = buildSpeederModel(tex);
  taxi.scale.setScalar(0.95);
  taxi.position.set(1.25, 0.24, 0.2);
  taxi.rotation.y = Math.PI * 0.08;
  g.add(taxi);

  // Striped Taxi Canopy Awning
  const awning = buildStreetCanopy(4.2, 3.2, tex, 0xf29f54);
  awning.position.set(-1.3, 3.6, 0);
  g.add(awning);

  // Turned Dispatch Terminal Console (left front of pad)
  const kioskBase = new THREE.Mesh(createTurnedPostGeo(0.42, 1.18, 12), metalMat);
  kioskBase.position.set(-1.6, 0.22, -0.7);
  kioskBase.castShadow = true;
  g.add(kioskBase);

  const screenFrame = new THREE.Mesh(
    createBeveledBoxGeo(0.86, 0.56, 0.16, 0.08, 0.03, 2, TILE_METERS.METAL),
    metalMat
  );
  screenFrame.position.set(-1.6, 1.48, -0.66);
  screenFrame.rotation.x = -0.35;
  g.add(screenFrame);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.42),
    new THREE.MeshPhongMaterial({
      map: tex.holoScreen,
      emissive: beaconHex,
      emissiveIntensity: 0.95,
    })
  );
  screen.position.set(-1.6, 1.48, -0.57);
  screen.rotation.x = -0.35;
  g.add(screen);

  // Taxi Driver NPC standing beside terminal
  const driver = buildCitizenNPC(tex, 'merchant_sand');
  driver.group.position.set(-1.8, 0.2, 0.7);
  driver.group.rotation.y = Math.PI * 0.2;
  g.add(driver.group);

  // Glowing Aurebesh TAXI Sign Post
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), metalMat);
  signPost.position.set(-2.5, 1.8, -1.6);
  g.add(signPost);

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.75, 0.18),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: beaconHex,
      emissiveIntensity: 1.1,
    })
  );
  signBoard.position.set(-1.5, 3.45, -1.6);
  g.add(signBoard);

  if (opts?.withArchway) {
    for (const sz of [-2.4, 2.4]) {
      const pylon = new THREE.Mesh(
        applyWorldCylinderUVs(
          bakeVerticalAO(new THREE.CylinderGeometry(0.65, 0.95, 5.2, 8), -2.6, 2.6, 0.56, 1.04),
          0.8,
          5.2,
          TILE_METERS.STONE_WALL
        ),
        stoneMat
      );
      pylon.position.set(2.9, 2.6, sz);
      pylon.castShadow = true;
      g.add(pylon);
    }
    const lintel = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(1.3, 1.1, 6.4), -0.55, 0.55, 0.72, 1.05),
        1.3,
        1.1,
        6.4,
        TILE_METERS.STONE_WALL
      ),
      stoneMat
    );
    lintel.position.set(2.9, 4.9, 0);
    g.add(lintel);
  }

  addGroundContactShadow(g, tex.blobShadow, 3.6, 2.9, 0.45, 0.02);
  return g;
}

/**
 * Carved Desert Sandstone Rock Arch spanning canyon trails or podrace turns.
 */
function buildRockArch(spanWidth: number, height: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xcc6528,
    vertexColors: true,
  });

  // Single continuous parabolic sculpted canyon arch with beveled erosion & strata
  const archMesh = new THREE.Mesh(
    createSculptedArchGeo(spanWidth, height, 4.4, Math.max(1.8, height * 0.22)),
    stoneMat
  );
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  g.add(archMesh);

  // Wind-carved stratified sandstone crest outcrops seated along arch shoulders
  for (const [cx, cy, r, sy, seed] of [
    [-spanWidth * 0.36, height * 0.78, 1.9, 0.85, 2],
    [spanWidth * 0.34, height * 0.8, 1.75, 0.9, 5],
    [0.4, height * 1.04, 1.55, 0.55, 8],
  ] as [number, number, number, number, number][]) {
    const outcrop = new THREE.Mesh(createStratifiedRockGeo(r, sy, seed, 2), stoneMat);
    outcrop.position.set(cx, cy, 0);
    outcrop.castShadow = true;
    outcrop.receiveShadow = true;
    g.add(outcrop);
  }

  return g;
}

/**
 * Wrecked Tatooine Sky-Skiff half-buried in Jundland sand for combat cover & looting.
 */
function buildWreckedSkiff(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x78563f,
    shininess: 26,
  });
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0x9a3412,
    shininess: 18,
  });
  const railMat = new THREE.MeshPhongMaterial({ color: 0x3f3f46, shininess: 48, specular: 0x94a3b8 });

  // Tilted curved hull wrapper
  const hullWrap = new THREE.Group();
  hullWrap.rotation.set(0.18, 0.25, -0.32);
  hullWrap.position.y = 0.65;

  const hull = new THREE.Mesh(createSkiffHullGeo(3.2, 6.8, 1.08), hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  hullWrap.add(hull);

  // Recessed deck plank inset & beveled steering vane
  const deck = new THREE.Mesh(
    createBeveledBoxGeo(2.35, 0.14, 4.9, 0.28, 0.04, 2, TILE_METERS.METAL),
    rustMat
  );
  deck.position.set(0, 0.56, 0.2);
  hullWrap.add(deck);

  // Bent tubular side deck railing
  for (const sx of [-1, 1]) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.18, 0.62, -2.0),
      new THREE.Vector3(sx * 1.24, 1.22, -1.6),
      new THREE.Vector3(sx * 1.28, 1.15, 0.4),
      new THREE.Vector3(sx * 1.12, 1.2, 2.3),
      new THREE.Vector3(sx * 1.02, 0.62, 2.65),
    ]);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 12, 0.055, 6, false), railMat);
    hullWrap.add(rail);
  }

  // Beveled rudder fin on port stern
  const fin = new THREE.Mesh(
    createBeveledBoxGeo(0.18, 1.55, 2.2, 0.06, 0.04, 2, TILE_METERS.METAL),
    rustMat
  );
  fin.position.set(-1.18, 0.85, 1.9);
  fin.rotation.z = 0.45;
  fin.castShadow = true;
  hullWrap.add(fin);

  // Exposed curved bow ribs where hull armor peeled off
  for (const rz of [-1.4, -0.8, -0.2]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 6, 12, Math.PI),
      railMat
    );
    rib.position.set(0, 0.42, rz);
    rib.rotation.x = Math.PI * 0.1;
    hullWrap.add(rib);
  }

  const emberPanel = new THREE.Mesh(
    createBeveledBoxGeo(0.12, 0.48, 0.82, 0.04, 0.02, 1),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  emberPanel.position.set(1.22, 0.25, -0.9);
  hullWrap.add(emberPanel);

  g.add(hullWrap);
  addGroundContactShadow(g, tex.blobShadow, 2.25, 3.85, 0.58);
  return g;
}

// ============================================================================
// ZONE 3: JUNDLAND WASTES (canyon trail connecting Mos Eisley <-> Mos Espa)
// ============================================================================

export interface JundlandGaragePadDef {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface JundlandLandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
}

export const JABBA_COURTYARD_POS = { x: -135.5, z: 61.5 };
export const JABBA_WARDEN_POS = { x: -134.8, z: 64.2 };
export const JABBA_PALACE_DOOR_POS = { x: -140.4, y: 9.2, z: 67.7 };
export const CARKOON_PIT_POS = { x: -138.0, z: -75.0 };
export const CARKOON_STRONGBOX_POS = { x: -125.0, z: -70.5 };

export const JUNDLAND_LANDMARKS: JundlandLandmarkDef[] = [
  { id: 'jabba_palace', name: "Jabba's Palace Courtyard", subtitle: 'Outer Gatehouse · Hutt Cartel Citadel', x: -135.5, z: 61.5, radius: 22 },
  { id: 'sandcrawler', name: 'Jawa Sandcrawler Depot', subtitle: 'Clan Hetnik Salvage & Barter', x: -110, z: 18, radius: 24 },
  { id: 'moisture_farm', name: 'Sunken Moisture Farm', subtitle: 'Dune Sea Homestead', x: -68, z: -12, radius: 18 },
  { id: 'carkoon', name: 'Great Pit of Carkoon', subtitle: 'Living Sarlacc Nesting Crater', x: -138, z: -75, radius: 18 },
  { id: 'krayt_bones', name: 'Krayt Dragon Graveyard', subtitle: 'Ancient Leviathan Ribcage', x: 68, z: -25, radius: 20 },
  { id: 'kenobi_hut', name: "Ben Kenobi's Hermitage", subtitle: 'Highland Overlook Dwelling', x: 58, z: -72, radius: 12 },
  { id: 'crashed_pod', name: 'Crashed Escape Pod', subtitle: 'Salvage Wreckage Trench', x: 88, z: -55, radius: 14 },
  { id: 'tusken_camp', name: 'Tusken Raider Encampment', subtitle: 'Hostile Canyon Outpost', x: 96, z: 22, radius: 18 },
];

export function getJundlandHeight(x: number, z: number): number {
  // 1. Outer perimeter containment cliffs (natural mesa boundaries)
  const distFromBoundsX = Math.max(0, Math.abs(x) - 152);
  const distFromBoundsZ = Math.max(0, Math.max(-z - 155, z - 84));
  const outerWall = Math.pow(distFromBoundsX * 0.45, 1.6) + Math.pow(distFromBoundsZ * 0.45, 1.6);

  // 2. Jabba's Palace Courtyard Terrace & Switchback Approach Causeway (Southwest Mesa)
  const dCourt = Math.hypot(x - (-135.5), z - 61.5);
  const courtBlend = 1.0 - THREE.MathUtils.smoothstep(dCourt, 12.5, 22.0);
  // Switchback causeway from (-116, 36) up to (-131, 53)
  const rDx = -15.0;
  const rDz = 17.0;
  const rLenSq = rDx * rDx + rDz * rDz;
  const rampT = THREE.MathUtils.clamp(((x - (-116)) * rDx + (z - 36) * rDz) / rLenSq, 0, 1);
  const rNearX = -116 + rampT * rDx;
  const rNearZ = 36 + rampT * rDz;
  const rampDist = Math.hypot(x - rNearX, z - rNearZ);
  const rampMask = 1.0 - THREE.MathUtils.smoothstep(rampDist, 4.8, 9.8);
  const rampElev = 2.0 + rampT * 7.2;

  // Rear Citadel Bluff behind the Outer Gatehouse (x=-150, z=86)
  const dCitadel = Math.hypot(x - (-150), z - 86);
  const citadelMesa = dCitadel < 22 ? THREE.MathUtils.smoothstep(dCitadel, 22, 12) * 14.0 : 0;

  if (courtBlend > 0.96) {
    return 9.2 + citadelMesa + outerWall;
  }

  // 3. Central Canyon Highway Corridor
  const trailCenterX = Math.sin(z * 0.055) * 4.2;
  const distFromTrail = Math.abs(x - trailCenterX);

  // Pass cuts connecting Canyon Highway to West Dunes (z around 16 and -24)
  const westPass1 = Math.exp(-Math.pow((z - 16) / 12, 2) - Math.pow((x - -14) / 14, 2));
  const westPass2 = Math.exp(-Math.pow((z - -24) / 14, 2) - Math.pow((x - -15) / 15, 2));
  const westPassCut = Math.max(westPass1, westPass2);

  // Pass cuts connecting Canyon Highway to East Gorges (z around 24, -14, and -48)
  const eastPass1 = Math.exp(-Math.pow((z - 24) / 12, 2) - Math.pow((x - 14) / 14, 2));
  const eastPass2 = Math.exp(-Math.pow((z - -14) / 12, 2) - Math.pow((x - 14) / 14, 2));
  const eastPass3 = Math.exp(-Math.pow((z - -48) / 14, 2) - Math.pow((x - 15) / 15, 2));
  const eastPassCut = Math.max(eastPass1, eastPass2, eastPass3);

  // Canyon ridge flank height
  let canyonRidge = 0;
  if (x < 0) {
    const ridgeDist = Math.max(0, distFromTrail - 12.5);
    canyonRidge = Math.pow(Math.min(10.0, ridgeDist), 1.25) * 0.62 * (1.0 - westPassCut * 0.88);
  } else {
    const ridgeDist = Math.max(0, distFromTrail - 12.5);
    canyonRidge = Math.pow(Math.min(10.0, ridgeDist), 1.25) * 0.62 * (1.0 - eastPassCut * 0.88);
  }

  // 4. West Open Basin / Dune Sea (x < -14)
  let westDunes = 0;
  if (x < -14) {
    const westBlend = THREE.MathUtils.smoothstep(-x, 14, 34);
    const warpW = Math.sin(z * 0.042 + x * 0.018) * 6.5;
    const ridgePhase = (x * 0.88 + (z + warpW) * 0.47) * 0.055;
    const knifeRidge = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin(ridgePhase))), 1.45) * 3.1;
    const rollingDunes =
      Math.sin(x * 0.038 + z * 0.028) * 1.9 +
      Math.cos(x * 0.024 - z * 0.032) * 1.7 +
      knifeRidge +
      1.35;

    // Sunken Moisture Farm basin at (-68, -12)
    const dFarm = Math.hypot(x - (-68), z - (-12));
    let farmDepression = 0;
    if (dFarm < 18) {
      farmDepression = (1.0 - THREE.MathUtils.smoothstep(dFarm, 6, 18)) * 3.2;
    }

    // Jawa Sandcrawler staging flat at (-110, 18)
    const dJawa = Math.hypot(x - (-110), z - 18);
    const jawaFlat = THREE.MathUtils.smoothstep(dJawa, 10, 24);

    // Great Pit of Carkoon sarlacc funnel at (-138, -75)
    const dCarkoon = Math.hypot(x - (-138), z - (-75));
    let carkoonFunnel = 0;
    if (dCarkoon < 20) {
      carkoonFunnel = (1.0 - THREE.MathUtils.smoothstep(dCarkoon, 3, 20)) * 4.6;
    }

    westDunes = (rollingDunes * jawaFlat - farmDepression - carkoonFunnel) * westBlend;
  }

  // 5. East Highland Gorges (x > 14)
  let eastHighlands = 0;
  if (x > 14) {
    const eastBlend = THREE.MathUtils.smoothstep(x, 14, 32);
    const plateau = Math.sin(x * 0.045 - z * 0.035) * 2.2 + Math.cos(x * 0.03 + z * 0.025) * 1.8 + 3.8;

    // Krayt Dragon skeletal trench at (68, -25)
    const dKrayt = Math.hypot(x - 68, z - (-25));
    let kraytGulch = 0;
    if (dKrayt < 22) {
      kraytGulch = (1.0 - THREE.MathUtils.smoothstep(dKrayt, 5, 22)) * 2.6;
    }

    // Crashed escape pod crater at (88, -55)
    const dPod = Math.hypot(x - 88, z - (-55));
    let podCrater = 0;
    if (dPod < 15) {
      podCrater = (1.0 - THREE.MathUtils.smoothstep(dPod, 4, 15)) * 1.8;
    }

    eastHighlands = (plateau - kraytGulch - podCrater) * eastBlend;
  }

  // Central corridor gentle sand ripples
  const trailBlend = (1.0 - THREE.MathUtils.smoothstep(distFromTrail, 4, 16));
  const ripple = (Math.sin(x * 0.16 + z * 0.12) * 0.28 + Math.cos(x * 0.09 - z * 0.14) * 0.32) * trailBlend;

  const baseTerrain = Math.max(0, ripple + canyonRidge + westDunes + eastHighlands);
  const rampAndCourt = Math.max(baseTerrain, baseTerrain * (1 - rampMask) + rampElev * rampMask);
  const finalMesa = rampAndCourt * (1 - courtBlend) + 9.2 * courtBlend;

  return Math.max(0, finalMesa + citadelMesa + outerWall);
}

export const DROID_SHIPMENT_POS = { x: 8.5, z: 27.5 };

export function buildJundlandWastesGroup(tex: TextureLibrary): {
  group: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  vaporatorVanes: THREE.Group[];
  crates: WastesCrate[];
  enemies: WastesEnemy[];
  skySkiffs: { group: THREE.Group; baseZ: number; baseY: number; speed: number; dir: number }[];
  shipmentBeacon: THREE.Group;
  garagePads: JundlandGaragePadDef[];
  jawaShopTrigger: { x: number; y: number; z: number; radius: number };
  sarlaccRig: SarlaccPitRig;
  carkoonStrongbox: CarkoonStrongboxRig;
  timeTrialRig: TimeTrialWorldRig;
  jabbaDoorRig: JabbaBlastDoorRig;
  sandMaterial: RustSandMaterialHandle;
} {
  const group = new THREE.Group();
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const vaporatorVanes: THREE.Group[] = [];
  const crates: WastesCrate[] = [];
  const enemies: WastesEnemy[] = [];
  const garagePads: JundlandGaragePadDef[] = [];

  // ==========================================================================
  // 1. EXPANDED OPEN-WORLD TERRAIN MESH (340m x 360m)
  // ==========================================================================
  const terrainGeo = applyWorldPlaneUVs(
    new THREE.PlaneGeometry(340, 360, 110, 110),
    340,
    360,
    TILE_METERS.SAND
  );
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i) - 35; // centers terrain covering z = -215 to +145
    pos.setZ(i, vz);
    const vy = getJundlandHeight(vx, vz);
    pos.setY(i, vy);

    // Dynamic vertex color shading: highlight sunlit dune peaks, darken canyon trails
    const trailDist = Math.abs(vx - Math.sin(vz * 0.055) * 4.2);
    const isTrail = trailDist < 5.0 && vz > -65 && vz < 45 ? 0.88 : 1.0;
    const peakHighlight = Math.min(1.22, 0.86 + vy * 0.024);
    const shade = THREE.MathUtils.clamp(peakHighlight * isTrail, 0.72, 1.15);

    // Warm terracotta gradient
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.94;
    colors[i * 3 + 2] = shade * 0.86;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const sandMaterial = createRustCanyonSandMaterial(tex.desertSand, {
    baseColor: 0xffffff,
    vertexColorStrength: 0.68,
    rippleStrength: 1.15,
    sparkleStrength: 1.0,
  });
  const terrain = new THREE.Mesh(terrainGeo, sandMaterial.material);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Distant Skyline Backdrop
  group.add(buildSkylineBackdrop(tex));

  // High-altitude patrol skiff
  const skySkiffs = [
    { group: buildStarWarsAircraft('xwing', tex, 1.1), baseZ: -45, baseY: 28, speed: 14.0, dir: 1 },
  ];
  skySkiffs.forEach((sk, idx) => {
    sk.group.position.set(-60 + idx * 55, sk.baseY, sk.baseZ);
    sk.group.rotation.y = sk.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(sk.group);
  });

  // ==========================================================================
  // 2. SPEEDER GARAGE OUTPOST BAYS
  // ==========================================================================
  // Outpost 1: Mos Eisley South Outpost Gate (entrance from city)
  const southPad = buildSpeederGaragePad(tex, { beaconHex: 0x38bdf8 });
  const southY = getJundlandHeight(-12.5, 38.5);
  southPad.group.position.set(-12.5, southY, 38.5);
  southPad.group.rotation.y = Math.PI * 0.15;
  group.add(southPad.group);
  circles.push({ x: -12.5, z: 38.5, r: 4.5 });
  garagePads.push({ id: 'garage_south', name: 'Mos Eisley South Outpost Garage', x: -12.5, y: southY, z: 38.5, yaw: Math.PI * 0.15 });

  // Outpost 2: Mos Espa Canyon Gate (north exit)
  const northPad = buildSpeederGaragePad(tex, { beaconHex: 0xf59e0b });
  const northY = getJundlandHeight(14.5, -58.5);
  northPad.group.position.set(14.5, northY, -58.5);
  northPad.group.rotation.y = -Math.PI * 0.65;
  group.add(northPad.group);
  circles.push({ x: 14.5, z: -58.5, r: 4.5 });
  garagePads.push({ id: 'garage_north', name: 'Mos Espa Canyon Gate Garage', x: 14.5, y: northY, z: -58.5, yaw: -Math.PI * 0.65 });

  // Outpost 3: Jawa Sandcrawler Depot (West Dune Sea)
  const jawaPad = buildSpeederGaragePad(tex, { beaconHex: 0xeab308 });
  const jawaY = getJundlandHeight(-98.0, 26.0);
  jawaPad.group.position.set(-98.0, jawaY, 26.0);
  jawaPad.group.rotation.y = Math.PI * 0.45;
  group.add(jawaPad.group);
  circles.push({ x: -98.0, z: 26.0, r: 4.5 });
  garagePads.push({ id: 'garage_jawa', name: 'Sandcrawler Trade Outpost Garage', x: -98.0, y: jawaY, z: 26.0, yaw: Math.PI * 0.45 });

  // Outpost 4: Sunken Moisture Farm (Central Basin)
  const farmPad = buildSpeederGaragePad(tex, { beaconHex: 0x10b981 });
  const farmPadY = getJundlandHeight(-58.0, -4.0);
  farmPad.group.position.set(-58.0, farmPadY, -4.0);
  farmPad.group.rotation.y = Math.PI * 0.85;
  group.add(farmPad.group);
  circles.push({ x: -58.0, z: -4.0, r: 4.5 });
  garagePads.push({ id: 'garage_farm', name: 'Moisture Farm Service Garage', x: -58.0, y: farmPadY, z: -4.0, yaw: Math.PI * 0.85 });

  // Existing South Outpost Taxi Stand (continuity with fast-travel)
  const southTaxi = buildTaxiStand(tex, { withArchway: false, beaconHex: 0x38bdf8 });
  southTaxi.position.set(-6.5, getJundlandHeight(-6.5, 40.5), 40.5);
  southTaxi.rotation.y = Math.PI * 0.25;
  group.add(southTaxi);
  circles.push({ x: -6.5, z: 40.5, r: 2.8 });

  // Marked Trail Cairns & Amber Lanterns guiding the main Canyon Highway
  const lanternCoords = [34, 20, 4, -12, -28, -44, -58];
  lanternCoords.forEach((lz) => {
    const trailX = Math.sin(lz * 0.055) * 4.2 + (lz % 4 === 0 ? -4.2 : 4.2);
    const ly = getJundlandHeight(trailX, lz);
    const lamp = buildOrnateStreetlamp(tex);
    lamp.scale.setScalar(0.85);
    lamp.position.set(trailX, ly, lz);
    group.add(lamp);
    circles.push({ x: trailX, z: lz, r: 0.5 });
  });

  // Dramatic Beggar's Canyon Rock Arches spanning the road
  [
    { z: 14, span: 15.5, h: 10.5 },
    { z: -28, span: 16.5, h: 11.2 },
    { x: 52, z: -15, span: 14.0, h: 9.8, yaw: Math.PI * 0.25 },
  ].forEach((a) => {
    const cx = a.x ?? Math.sin(a.z * 0.055) * 4.2;
    const arch = buildRockArch(a.span, a.h, tex);
    arch.position.set(cx, getJundlandHeight(cx, a.z) - 0.3, a.z);
    if (a.yaw) arch.rotation.y = a.yaw;
    group.add(arch);
    circles.push({ x: cx - a.span / 2, z: a.z, r: 2.6 });
    circles.push({ x: cx + a.span / 2, z: a.z, r: 2.6 });
  });

  // Moisture Vaporators along canyon shelves and trails
  [
    [-12.5, 24],
    [12.8, -6],
    [-12.8, -42],
    [-76.0, -18],
    [-60.0, -22],
    [64.0, 10],
  ].forEach(([vx, vz]) => {
    const vy = getJundlandHeight(vx, vz);
    const vap = buildVaporator(tex);
    vap.group.position.set(vx, vy, vz);
    group.add(vap.group);
    vaporatorVanes.push(vap.vane);
    circles.push({ x: vx, z: vz, r: 1.35 });
  });

  // Flanking Mesa Buttes and Canyon Pillars
  [
    { x: -26, z: 30, sx: 10, sy: 15, sz: 10 },
    { x: 27, z: 24, sx: 11, sy: 16, sz: 10 },
    { x: -28, z: -8, sx: 12, sy: 17, sz: 12 },
    { x: 28, z: -18, sx: 11, sy: 16, sz: 11 },
    { x: -27, z: -50, sx: 12, sy: 18, sz: 12 },
    { x: 27, z: -52, sx: 12, sy: 17, sz: 12 },
    { x: -85, z: 42, sx: 14, sy: 20, sz: 14 },
    { x: 115, z: -10, sx: 15, sy: 22, sz: 15 },
  ].forEach((m) => {
    const mesa = buildMesaButte(m.sx, m.sy, m.sz, tex);
    mesa.position.set(m.x, getJundlandHeight(m.x, m.z) - 1.0, m.z);
    group.add(mesa);
    circles.push({ x: m.x, z: m.z, r: Math.min(m.sx, m.sz) * 0.75 });
  });

  // Tactical Boulders for Cover
  const boulderMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xcc6528,
  });
  [
    [-4.8, 22, 1.7],
    [5.2, 6, 1.9],
    [-6.2, -16, 2.1],
    [5.8, -36, 1.8],
    [-4.0, -52, 1.7],
    [-45.0, 10, 2.4],
    [75.0, -32, 2.2],
  ].forEach(([bx, bz, br]) => {
    const by = getJundlandHeight(bx, bz);
    const rockGeo = applyTriplanarWorldUVs(new THREE.DodecahedronGeometry(br, 0), TILE_METERS.STONE_WALL);
    const rock = new THREE.Mesh(rockGeo, boulderMat);
    rock.position.set(bx, by + br * 0.42, bz);
    rock.scale.set(1.25, 0.8, 1.0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    addGroundContactShadow(group, tex.blobShadow, br * 1.18, br * 0.96, 0.52, 0.026).position.set(bx, by + 0.03, bz);
    circles.push({ x: bx, z: bz, r: br * 0.88 });
  });

  // North Mos Espa Canyon Gate Archway
  const northGate = buildMosEisleyGateArch(tex);
  northGate.position.set(0, getJundlandHeight(0, -64.5), -64.5);
  group.add(northGate);
  boxes.push({ minX: -28, maxX: -3.9, minZ: -65.8, maxZ: -63.0 });
  boxes.push({ minX: 3.9, maxX: 28, minZ: -65.8, maxZ: -63.0 });

  const northSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.95, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
    })
  );
  northSign.position.set(0, 4.9, -63.3);
  group.add(northSign);

  const gateTaxi = buildTaxiStand(tex, { withArchway: false, beaconHex: 0xf59e0b });
  gateTaxi.position.set(8.2, getJundlandHeight(8.2, -57.5), -57.5);
  gateTaxi.rotation.y = -Math.PI * 0.35;
  group.add(gateTaxi);
  circles.push({ x: 8.2, z: -57.5, r: 2.7 });

  // Smuggler Ambush Camp & Stolen Droid Shipment Crate (purple quest marker)
  const sx = DROID_SHIPMENT_POS.x;
  const sz = DROID_SHIPMENT_POS.z;
  const sy = getJundlandHeight(sx, sz);
  const shipmentBeacon = new THREE.Group();
  shipmentBeacon.position.set(sx, sy, sz);
  group.add(shipmentBeacon);

  const shipCrate = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.55, 1.05, 1.15), 1.55, 1.05, 1.15, TILE_METERS.CARGO),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xd8b4fe,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.42,
      shininess: 38,
    })
  );
  shipCrate.position.y = 0.54;
  shipCrate.castShadow = true;
  shipCrate.receiveShadow = true;
  shipmentBeacon.add(shipCrate);
  addGroundContactShadow(shipmentBeacon, tex.blobShadow, 1.25, 1.0, 0.58, 0.03);

  const shipTrim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.22), new THREE.MeshBasicMaterial({ color: 0xc084fc }));
  shipTrim.position.y = 0.96;
  shipmentBeacon.add(shipTrim);

  const shipPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.42, 4.2, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shipPillar.position.y = 2.6;
  shipmentBeacon.add(shipPillar);

  const shipLight = new THREE.PointLight(0xa855f7, 7, 10, 1.7);
  shipLight.position.set(0, 1.8, 0);
  shipmentBeacon.add(shipLight);

  // ==========================================================================
  // 3. ICONIC TATOOINE LANDMARKS
  // ==========================================================================

  // A. MASSIVE MOVIE-ACCURATE JABBA'S PALACE (B'omarr Monastery Citadel & Tilting Blast Door)
  const jabbaAnchorX = -147.0;
  const jabbaAnchorZ = 76.0;
  const jabbaYaw = Math.atan2(JABBA_COURTYARD_POS.x - jabbaAnchorX, JABBA_COURTYARD_POS.z - jabbaAnchorZ);
  const jabbaGroup = new THREE.Group();
  jabbaGroup.position.set(jabbaAnchorX, 9.2, jabbaAnchorZ);
  jabbaGroup.rotation.y = jabbaYaw;

  const palaceStoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0x9c7250,
  });
  const palaceLowerMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0x6f4d35,
  });
  const ironGateMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x3b2c25,
    specular: 0x785d4c,
    shininess: 38,
  });
  const rustedDoorMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x5c3626,
    specular: 0x9a6f56,
    shininess: 46,
  });
  const bannerCrimsonMat = new THREE.MeshLambertMaterial({
    map: tex.cargoStripe,
    color: 0x991b1b,
  });
  const darkRecessMat = new THREE.MeshBasicMaterial({ color: 0x0b0705 });

  // Grounded deep cliff/monastery foundation plinth extending below the mesa slope
  const foundationPlinth = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(54, 11.0, 34), 54, 11.0, 34, TILE_METERS.STONE_WALL),
    palaceLowerMat
  );
  foundationPlinth.position.set(0, -4.5, -5.5);
  foundationPlinth.receiveShadow = true;
  jabbaGroup.add(foundationPlinth);

  // Monumental Stepped Lower Keep (46m wide x 14m tall x 28m deep)
  const citadelBase = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(46, 14.0, 28), 46, 14.0, 28, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  citadelBase.position.set(0, 7.0, -5.8);
  citadelBase.castShadow = true;
  citadelBase.receiveShadow = true;
  jabbaGroup.add(citadelBase);

  // Upper Tiered Citadel Terrace Drum (32m x 7.5m x 20m)
  const citadelUpper = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(32, 7.5, 20), 32, 7.5, 20, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  citadelUpper.position.set(-2.0, 17.5, -6.5);
  citadelUpper.castShadow = true;
  jabbaGroup.add(citadelUpper);

  // Sloped Tapered B'omarr Buttress Piers across the monumental facade
  [-18.5, -12.0, 12.0, 18.5].forEach((bx) => {
    const buttress = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(3.4, 15.2, 5.2), 3.4, 15.2, 5.2, TILE_METERS.STONE_WALL),
      palaceLowerMat
    );
    buttress.position.set(bx, 7.4, 8.6);
    buttress.rotation.x = -0.14;
    buttress.castShadow = true;
    jabbaGroup.add(buttress);
  });

  // Colossal Central Rotunda Dome (14.5m radius iconic spherical crown)
  const throneDome = new THREE.Mesh(
    new THREE.SphereGeometry(14.5, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    palaceStoneMat
  );
  throneDome.position.set(-2.5, 20.6, -6.5);
  throneDome.castShadow = true;
  jabbaGroup.add(throneDome);

  // Ribbed Dome Iron Crown Collar & Sensor Array Mast
  const domeCollar = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(3.8, 4.4, 2.8, 12), 4.1, 2.8, TILE_METERS.METAL),
    ironGateMat
  );
  domeCollar.position.set(-2.5, 34.8, -6.5);
  jabbaGroup.add(domeCollar);

  const domeMast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 7.2, 8), ironGateMat);
  domeMast.position.set(-2.5, 39.2, -6.5);
  jabbaGroup.add(domeMast);

  // West Flank Bastion & Secondary Half-Dome
  const westWing = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(15.0, 16.5, 19.0), 15.0, 16.5, 19.0, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  westWing.position.set(-22.0, 8.25, -2.5);
  westWing.castShadow = true;
  jabbaGroup.add(westWing);

  const westDome = new THREE.Mesh(
    new THREE.SphereGeometry(6.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    palaceStoneMat
  );
  westDome.position.set(-22.0, 16.5, -2.5);
  jabbaGroup.add(westDome);

  // Soaring Crooked East Watchtower Minaret (34m tall + cupola + crooked spire)
  const watchtower = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(4.2, 5.8, 34.0, 14), 5.0, 34.0, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  watchtower.position.set(19.5, 17.0, -4.5);
  watchtower.castShadow = true;
  jabbaGroup.add(watchtower);

  const watchCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(4.7, 4.4, 1.6, 14),
    ironGateMat
  );
  watchCollar.position.set(19.5, 33.4, -4.5);
  jabbaGroup.add(watchCollar);

  const watchDome = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    palaceStoneMat
  );
  watchDome.position.set(19.5, 34.0, -4.5);
  jabbaGroup.add(watchDome);

  const palaceSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.48, 10.5, 8), ironGateMat);
  palaceSpire.position.set(19.5, 42.2, -4.5);
  palaceSpire.rotation.z = 0.04;
  jabbaGroup.add(palaceSpire);

  // Monumental Stepped Proscenium Gatehouse (jutting forward toward the courtyard)
  [-5.2, 5.2].forEach((px) => {
    const pier = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(3.8, 11.4, 6.0), 3.8, 11.4, 6.0, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    pier.position.set(px, 5.7, 9.2);
    pier.castShadow = true;
    pier.receiveShadow = true;
    jabbaGroup.add(pier);
  });

  const gateLintel = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(14.2, 3.6, 6.2), 14.2, 3.6, 6.2, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  gateLintel.position.set(0, 10.2, 9.2);
  gateLintel.castShadow = true;
  jabbaGroup.add(gateLintel);

  // Deep Shadowed Entry Vestibule Cavern Behind Blast Door
  const entryRecessBack = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.6), darkRecessMat);
  entryRecessBack.position.set(0, 4.3, 6.6);
  jabbaGroup.add(entryRecessBack);

  const entryFloor = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(7.2, 0.3, 5.8), 7.2, 0.3, 5.8, TILE_METERS.STONE_WALL),
    palaceLowerMat
  );
  entryFloor.position.set(0, 0.12, 9.2);
  entryFloor.receiveShadow = true;
  jabbaGroup.add(entryFloor);

  // HUGE TILTING RUSTED IRON GREAT BLAST DOOR (hinged from top lintel, groaning open!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0, 8.4, 11.4);
  doorPivot.rotation.x = -0.34; // Tilts outward & upward ~20 degrees leaving glowing entry passage beneath
  jabbaGroup.add(doorPivot);

  const blastDoorSlab = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(6.8, 8.2, 0.72), 6.8, 8.2, 0.72, TILE_METERS.METAL),
    rustedDoorMat
  );
  blastDoorSlab.position.set(0, -4.1, 0);
  blastDoorSlab.castShadow = true;
  doorPivot.add(blastDoorSlab);

  // Heavy Horizontal Steel Ribs & Armored Bolt Gussets on the Blast Door
  [-1.6, -3.6, -5.6, -7.4].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.42, 0.92), ironGateMat);
    rib.position.set(0, ry, 0);
    doorPivot.add(rib);
  });

  // Hydraulic Side Strut Pistons flanking the Blast Door
  [-3.55, 3.55].forEach((sx) => {
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 7.6, 8), ironGateMat);
    piston.position.set(sx, 4.3, 11.2);
    piston.rotation.x = -0.22;
    jabbaGroup.add(piston);
  });

  // TT-8L Mechanical Spider-Eye Intercom Stalk projecting from left gate jamb
  const eyeGroup = new THREE.Group();
  eyeGroup.position.set(-2.55, 3.05, 12.1);
  jabbaGroup.add(eyeGroup);

  const gateEyeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.48), ironGateMat);
  eyeGroup.add(gateEyeHousing);

  const gateEyeStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.65, 8), ironGateMat);
  gateEyeStalk.rotation.x = Math.PI / 2;
  gateEyeStalk.position.set(0, 0, 0.35);
  eyeGroup.add(gateEyeStalk);

  const gateEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  gateEye.position.set(0, 0, 0.72);
  eyeGroup.add(gateEye);

  // Warm Amber-Crimson Interior Light spilling from under the tilted Great Blast Door
  const doorLight = new THREE.PointLight(0xf97316, 9.5, 24, 1.5);
  doorLight.position.set(0, 2.2, 8.8);
  jabbaGroup.add(doorLight);

  // Walkable Stone-Flagged Outer Courtyard Terrace Pad (around (-135.5, 61.5))
  const courtyardGroup = new THREE.Group();
  const courtY = getJundlandHeight(JABBA_COURTYARD_POS.x, JABBA_COURTYARD_POS.z);
  courtyardGroup.position.set(JABBA_COURTYARD_POS.x, courtY, JABBA_COURTYARD_POS.z);
  courtyardGroup.rotation.y = jabbaYaw;

  const courtDeck = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(24, 0.24, 20), 24, 0.24, 20, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  courtDeck.position.set(0, 0.08, 0);
  courtDeck.receiveShadow = true;
  courtyardGroup.add(courtDeck);

  // Flanking Fortified Courtyard Battlement Wings + Braziers + Cartel Banners
  [-11.4, 11.4].forEach((wx) => {
    const wingWall = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.0, 3.8, 17.5), 2.0, 3.8, 17.5, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    wingWall.position.set(wx, 1.9, -0.5);
    wingWall.castShadow = true;
    wingWall.receiveShadow = true;
    courtyardGroup.add(wingWall);

    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 1.6), bannerCrimsonMat);
    banner.position.set(wx + (wx < 0 ? 1.1 : -1.1), 2.5, 2.8);
    courtyardGroup.add(banner);

    const brazierBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.32, 0.62, 8), ironGateMat);
    brazierBowl.position.set(wx + (wx < 0 ? 1.8 : -1.8), 1.2, -5.2);
    courtyardGroup.add(brazierBowl);

    const brazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    brazierFlame.position.set(wx + (wx < 0 ? 1.8 : -1.8), 1.8, -5.2);
    courtyardGroup.add(brazierFlame);
  });

  const courtWarmLight = new THREE.PointLight(0xf59e0b, 7.2, 26, 1.5);
  courtWarmLight.position.set(0, 4.4, -2.0);
  courtyardGroup.add(courtWarmLight);

  // Gorgath (Jabba's Gate Warden NPC)
  const wardenActor = buildCitizenNPC(tex, 'merchant_sand');
  const wyLocal = getJundlandHeight(JABBA_WARDEN_POS.x, JABBA_WARDEN_POS.z);
  wardenActor.group.position.set(JABBA_WARDEN_POS.x, wyLocal, JABBA_WARDEN_POS.z);
  wardenActor.group.rotation.y = Math.PI * 0.78;
  group.add(wardenActor.group);

  // Two Gamorrean-armored Courtyard Sentinels flanking the Great Blast Door threshold
  [
    { x: -143.6, z: 65.2, yaw: jabbaYaw },
    { x: -137.2, z: 70.1, yaw: jabbaYaw },
  ].forEach((gd) => {
    const guardRig = buildRaiderModel(tex, true);
    guardRig.group.scale.set(1.18, 0.96, 1.2);
    guardRig.group.position.set(gd.x, getJundlandHeight(gd.x, gd.z), gd.z);
    guardRig.group.rotation.y = gd.yaw;
    group.add(guardRig.group);
    circles.push({ x: gd.x, z: gd.z, r: 0.95 });
  });

  group.add(courtyardGroup);
  group.add(jabbaGroup);
  // Colliders around the massive fortress core while keeping the central blast-door threshold open for entry
  circles.push({ x: -147.0, z: 76.0, r: 7.4 });
  circles.push({ x: -156.5, z: 68.5, r: 7.2 });
  circles.push({ x: -137.5, z: 83.5, r: 7.2 });
  circles.push({ x: JABBA_WARDEN_POS.x, z: JABBA_WARDEN_POS.z, r: 0.85 });

  const jabbaDoorRig: JabbaBlastDoorRig = {
    doorPivot,
    eyeGroup,
    doorLight,
    portalPos: { ...JABBA_PALACE_DOOR_POS },
  };

  // B. MASSIVE PARKED JAWA SANDCRAWLER (West Dune Sea at x = -110, z = 18)
  const crawlerGroup = new THREE.Group();
  const crawlerY = getJundlandHeight(-110, 18);
  crawlerGroup.position.set(-110, crawlerY, 18);
  crawlerGroup.rotation.y = Math.PI * 0.05;

  const rustHullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x8a3c1b, // Rusted oxidized brown-orange
    shininess: 24,
  });
  const treadMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x27272a,
    shininess: 32,
  });

  // Main Sloping Wedge Hull (24m long, 9.2m wide, 11.5m tall)
  const hullMain = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(9.2, 8.5, 22.0), 9.2, 8.5, 22.0, TILE_METERS.METAL), rustHullMat);
  hullMain.position.y = 7.0;
  hullMain.castShadow = true;
  crawlerGroup.add(hullMain);

  // Sloping Prow Wedge Front
  const prowGeo = applyWorldBoxUVs(new THREE.BoxGeometry(8.8, 6.8, 7.5), 8.8, 6.8, 7.5, TILE_METERS.METAL);
  const prow = new THREE.Mesh(prowGeo, rustHullMat);
  prow.position.set(0, 6.2, -13.5);
  prow.rotation.x = -Math.PI * 0.08;
  prow.castShadow = true;
  crawlerGroup.add(prow);

  // Twin Glowing Yellow Cockpit Eye Slits
  const eyeSlitGeo = new THREE.BoxGeometry(2.4, 0.42, 0.25);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  [-1.8, 1.8].forEach((ex) => {
    const eye = new THREE.Mesh(eyeSlitGeo, eyeMat);
    eye.position.set(ex, 8.6, -17.2);
    crawlerGroup.add(eye);
  });
  const eyeLight = new THREE.PointLight(0xfacc15, 6.0, 15, 1.8);
  eyeLight.position.set(0, 8.6, -18.0);
  crawlerGroup.add(eyeLight);

  // Quad Heavy Crawler Tread Assemblies
  [-4.8, 4.8].forEach((tx) => {
    [-6.5, 6.5].forEach((tz) => {
      const treadPod = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.9, 7.2), treadMat);
      treadPod.position.set(tx, 1.45, tz);
      treadPod.castShadow = true;
      crawlerGroup.add(treadPod);
    });
  });

  // Drop-Down Front Loading Ramp (sloping to the sand!)
  const rampGeo = applyWorldBoxUVs(new THREE.BoxGeometry(4.8, 0.25, 8.5), 4.8, 0.25, 8.5, TILE_METERS.METAL);
  const ramp = new THREE.Mesh(rampGeo, treadMat);
  ramp.position.set(0, 1.25, -17.8);
  ramp.rotation.x = Math.PI * 0.16;
  ramp.receiveShadow = true;
  crawlerGroup.add(ramp);

  // Jawa Scrapper NPC & Trading Console Terminal at base of ramp
  const jawaTerminal = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.7), ironGateMat);
  jawaTerminal.position.set(2.8, 0.55, -21.8);
  crawlerGroup.add(jawaTerminal);

  const jawaScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), new THREE.MeshBasicMaterial({ map: tex.aurebeshSignAmber }));
  jawaScreen.position.set(2.8, 0.9, -21.44);
  crawlerGroup.add(jawaScreen);

  // Jawa NPC Model in brown robe
  const jawaNpc = buildCitizenNPC(tex, 'merchant_sand');
  jawaNpc.group.position.set(1.5, 0, -21.8);
  jawaNpc.group.scale.setScalar(0.72); // Jawas are small!
  crawlerGroup.add(jawaNpc.group);

  // Glowing yellow eyes for Jawa
  const jawaEyes = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeMat);
  jawaEyes.position.set(1.44, 1.05, -21.6);
  crawlerGroup.add(jawaEyes);

  group.add(crawlerGroup);
  boxes.push({ minX: -116, maxX: -104, minZ: 6, maxZ: 30 });
  circles.push({ x: -110, z: -3.5, r: 4.0 });

  const jawaShopTrigger = { x: -110.5, y: crawlerY, z: -4.0, radius: 5.2 };

  // C. SUNKEN MOISTURE FARM (Central Basin at x = -68, z = -12)
  const farmGroup = new THREE.Group();
  const farmCenterY = getJundlandHeight(-68, -12);
  farmGroup.position.set(-68, farmCenterY, -12);

  const adobeMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xecd5b7,
  });

  // Surface Entrance Dome (Lars homestead classic igloo dome)
  const surfaceDome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), adobeMat);
  surfaceDome.position.set(9.5, 3.2, 8.5);
  surfaceDome.castShadow = true;
  farmGroup.add(surfaceDome);

  const domeEntry = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(2.2, 2.4, 3.5), 2.2, 2.4, 3.5, TILE_METERS.STONE_WALL), adobeMat);
  domeEntry.position.set(9.5, 1.2, 11.5);
  farmGroup.add(domeEntry);

  // Sunken Pit Courtyard Wall Ring (14m diameter circular sunken pit)
  const pitWall = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(8.2, 8.2, 3.4, 16, 1, true), 8.2, 3.4, TILE_METERS.STONE_WALL),
    adobeMat
  );
  pitWall.position.y = 1.7;
  pitWall.material.side = THREE.DoubleSide;
  farmGroup.add(pitWall);

  // Courtyard Central Pit Subterranean Entry Arches
  [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((angle) => {
    const archBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 1.2), ironGateMat);
    archBox.position.set(Math.cos(angle) * 7.6, 1.1, Math.sin(angle) * 7.6);
    archBox.rotation.y = -angle;
    farmGroup.add(archBox);
  });

  // Courtyard Power Generator & Droid Diagnostic Rack
  const genMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 1.8, 8), ironGateMat);
  genMesh.position.set(0, 0.9, 0);
  farmGroup.add(genMesh);

  group.add(farmGroup);
  circles.push({ x: -68, z: -12, r: 8.5 });

  // D. GIANT KRAYT DRAGON SKELETON HIGHWAY (East Canyon Gulch at x = 68, z = -25)
  const boneGroup = new THREE.Group();
  const boneY = getJundlandHeight(68, -25);
  boneGroup.position.set(68, boneY, -25);
  boneGroup.rotation.y = Math.PI * 0.12;

  const boneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xfef3c7, // Sun-bleached calcified bone
  });

  // 8 Pairs of Huge Rib Bones creating a natural speeder drive-through tunnel!
  for (let r = 0; r < 8; r++) {
    const ribZ = (r - 3.5) * 4.2;
    const ribWidth = 6.8 + Math.sin((r / 7) * Math.PI) * 2.2;
    const ribHeight = 7.0 + Math.sin((r / 7) * Math.PI) * 2.0;

    [-1, 1].forEach((side) => {
      const ribCurve = new THREE.CylinderGeometry(0.38, 0.55, ribHeight, 8);
      const rib = new THREE.Mesh(ribCurve, boneMat);
      rib.position.set(side * (ribWidth * 0.5), ribHeight * 0.45, ribZ);
      rib.rotation.z = side * 0.42;
      rib.castShadow = true;
      boneGroup.add(rib);
    });
  }

  // Giant Horned Krayt Skull half-buried in the sand at south mouth
  const skullMesh = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.5, 6), boneMat);
  skullMesh.position.set(0, 1.5, 17.5);
  skullMesh.rotation.x = Math.PI * 0.55;
  skullMesh.castShadow = true;
  boneGroup.add(skullMesh);

  // Massive Curved Horns
  [-1.6, 1.6].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.6, 4.2, 6), boneMat);
    horn.position.set(hx, 3.2, 17.0);
    horn.rotation.z = (hx > 0 ? 1 : -1) * 0.65;
    horn.rotation.x = -0.35;
    boneGroup.add(horn);
  });

  group.add(boneGroup);
  circles.push({ x: 68, z: -8, r: 3.2 });
  circles.push({ x: 68, z: -42, r: 3.2 });

  // E. BEN KENOBI'S SECLUDED CLIFFSIDE HUT (Northeast Ridge at x = 58, z = -72)
  const kenobiGroup = new THREE.Group();
  const kenobiY = getJundlandHeight(58, -72);
  kenobiGroup.position.set(58, kenobiY, -72);
  kenobiGroup.rotation.y = Math.PI * 0.85;

  // Adobe Hermitage Dome Hut
  const kenobiHut = new THREE.Mesh(new THREE.SphereGeometry(3.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), adobeMat);
  kenobiHut.position.y = 0;
  kenobiHut.castShadow = true;
  kenobiGroup.add(kenobiHut);

  const hutDoor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 1.8), adobeMat);
  hutDoor.position.set(0, 1.1, 3.2);
  kenobiGroup.add(hutDoor);

  const hutCurtain = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.8), new THREE.MeshLambertMaterial({ color: 0x92400e }));
  hutCurtain.position.set(0, 1.0, 4.12);
  kenobiGroup.add(hutCurtain);

  // Exterior moisture vaporator & observation meditation bench
  const hutVap = buildVaporator(tex);
  hutVap.group.position.set(-4.5, 0, 1.2);
  kenobiGroup.add(hutVap.group);
  vaporatorVanes.push(hutVap.vane);

  const stoneBench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.65), palaceStoneMat);
  stoneBench.position.set(3.8, 0.22, 2.5);
  kenobiGroup.add(stoneBench);

  // Amber interior hut light
  const hutLight = new THREE.PointLight(0xf59e0b, 3.5, 8, 1.6);
  hutLight.position.set(0, 1.8, 1.0);
  kenobiGroup.add(hutLight);

  group.add(kenobiGroup);
  circles.push({ x: 58, z: -72, r: 4.8 });

  // F. CRASHED FREIGHTER / ESCAPE POD WRECK (Impact Trench at x = 88, z = -55)
  const wreckGroup = new THREE.Group();
  const wreckY = getJundlandHeight(88, -55);
  wreckGroup.position.set(88, wreckY, -55);
  wreckGroup.rotation.y = Math.PI * 0.35;

  const podMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x64748b,
    shininess: 48,
  });

  // Cylindrical escape pod embedded at 35 degree angle into the sand
  const podCylinder = new THREE.Mesh(applyWorldCylinderUVs(new THREE.CylinderGeometry(1.6, 1.8, 5.2, 12), 1.7, 5.2, TILE_METERS.METAL), podMat);
  podCylinder.position.set(0, 1.4, 0);
  podCylinder.rotation.x = Math.PI * 0.35;
  podCylinder.castShadow = true;
  wreckGroup.add(podCylinder);

  // Blown off hatch door lying in the sand
  const hatch = new THREE.Mesh(new THREE.CircleGeometry(0.9, 10), ironGateMat);
  hatch.position.set(2.4, 0.12, 1.8);
  hatch.rotation.x = -Math.PI / 2;
  wreckGroup.add(hatch);

  // Flashing red emergency distress beacon
  const podBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  podBeacon.position.set(0, 3.1, -1.8);
  wreckGroup.add(podBeacon);

  const podBeaconLight = new THREE.PointLight(0xef4444, 4.0, 12, 1.8);
  podBeaconLight.position.set(0, 3.2, -1.8);
  wreckGroup.add(podBeaconLight);

  group.add(wreckGroup);
  circles.push({ x: 88, z: -55, r: 3.5 });

  // G. GREAT PIT OF CARKOON — LIVING ANIMATED SARLACC & HUTT STRONGBOX (x = -138, z = -75)
  const pitGroup = new THREE.Group();
  const pitY = getJundlandHeight(-138, -75);
  pitGroup.position.set(-138, pitY, -75);

  const mawMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
  const fleshMat = new THREE.MeshPhongMaterial({ color: 0x6b2714, shininess: 32 });
  const beakMat = new THREE.MeshPhongMaterial({ color: 0x1c1917, shininess: 65 });

  // Concentric sandy funnel steps
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 2.2, 4.4, 18, 1, true), mawMat);
  funnel.position.y = 2.1;
  pitGroup.add(funnel);

  const throatCore = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.4, 1.8, 12), fleshMat);
  throatCore.position.y = 0.9;
  pitGroup.add(throatCore);

  // Center toothy snapping beak jaws
  const sarlaccBeaks: THREE.Mesh[] = [];
  for (let b = 0; b < 6; b++) {
    const bAngle = (b * Math.PI) / 3;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.5, 5), beakMat);
    beak.position.set(Math.cos(bAngle) * 1.75, 1.15, Math.sin(bAngle) * 1.75);
    beak.rotation.z = Math.cos(bAngle) * 0.42;
    beak.rotation.x = Math.sin(bAngle) * 0.42;
    pitGroup.add(beak);
    sarlaccBeaks.push(beak);
  }

  // 8 Articulated Writhing Sarlacc Tentacles
  const sarlaccTentacles: SarlaccTentacle[] = [];
  for (let t = 0; t < 8; t++) {
    const angle = (t / 8) * Math.PI * 2;
    const base = new THREE.Group();
    base.position.set(Math.cos(angle) * 2.6, 1.1, Math.sin(angle) * 2.6);
    base.rotation.y = -angle;

    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.6, 6), fleshMat);
    seg1.position.y = 1.3;
    seg1.castShadow = true;
    base.add(seg1);

    const mid = new THREE.Group();
    mid.position.y = 2.5;
    base.add(mid);

    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 6), fleshMat);
    seg2.position.y = 1.1;
    mid.add(seg2);

    const tip = new THREE.Group();
    tip.position.y = 2.15;
    mid.add(tip);

    const seg3 = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.6, 5), beakMat);
    seg3.position.y = 0.8;
    tip.add(seg3);

    pitGroup.add(base);
    sarlaccTentacles.push({
      base,
      mid,
      tip,
      baseYaw: -angle,
      phase: t * 0.82,
    });
  }

  const mawLight = new THREE.PointLight(0xea580c, 5.5, 16, 1.6);
  mawLight.position.set(0, 2.2, 0);
  pitGroup.add(mawLight);

  // Warning Skull Cairn on the crater edge
  const cairn = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.4, 5), palaceStoneMat);
  cairn.position.set(0, 4.8, 9.6);
  pitGroup.add(cairn);

  group.add(pitGroup);
  // Inner throat collider only (r = 3.2) so players/vehicles can ride onto the crater funnel & trigger tentacle lashes
  circles.push({ x: -138, z: -75, r: 3.2 });

  const sarlaccRig: SarlaccPitRig = {
    group: pitGroup,
    tentacles: sarlaccTentacles,
    beaks: sarlaccBeaks,
    mawLight,
    x: -138,
    z: -75,
  };

  // Acid-Scarred Hutt Strongbox on Carkoon Rim (unlocks during Leviathan of Carkoon bounty)
  const strongboxY = getJundlandHeight(CARKOON_STRONGBOX_POS.x, CARKOON_STRONGBOX_POS.z);
  const strongboxGroup = new THREE.Group();
  strongboxGroup.position.set(CARKOON_STRONGBOX_POS.x, strongboxY, CARKOON_STRONGBOX_POS.z);

  const strongboxChest = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.5, 0.95, 1.05), 1.5, 0.95, 1.05, TILE_METERS.CARGO),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.4,
      shininess: 44,
    })
  );
  strongboxChest.position.y = 0.48;
  strongboxChest.castShadow = true;
  strongboxGroup.add(strongboxChest);
  addGroundContactShadow(strongboxGroup, tex.blobShadow, 1.25, 0.95, 0.56, 0.03);

  const strongboxPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.38, 3.8, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  strongboxPillar.position.y = 2.35;
  strongboxGroup.add(strongboxPillar);

  const strongboxLight = new THREE.PointLight(0xf59e0b, 6.0, 11, 1.6);
  strongboxLight.position.set(0, 1.7, 0);
  strongboxGroup.add(strongboxLight);
  strongboxGroup.visible = false;
  group.add(strongboxGroup);

  const carkoonStrongbox: CarkoonStrongboxRig = {
    group: strongboxGroup,
    beaconPillar: strongboxPillar,
    light: strongboxLight,
    x: CARKOON_STRONGBOX_POS.x,
    z: CARKOON_STRONGBOX_POS.z,
  };

  // H. RAIDABLE TUSKEN RAIDER CAMP (East Highlands at x = 96, z = 22)
  const tuskenGroup = new THREE.Group();
  const tuskenY = getJundlandHeight(96, 22);
  tuskenGroup.position.set(96, tuskenY, 22);

  const tentMat = new THREE.MeshLambertMaterial({ color: 0x78350f });

  // 3 Hide Tents
  [-4.2, 4.5].forEach((tx, idx) => {
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 6), tentMat);
    tent.position.set(tx, 1.6, idx * 3.5 - 1.5);
    tent.castShadow = true;
    tuskenGroup.add(tent);
  });

  // Central Campfire with embers & smoke
  const firePit = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 0.35, 8), palaceStoneMat);
  firePit.position.set(0, 0.18, 0);
  tuskenGroup.add(firePit);

  const embers = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  embers.rotation.x = -Math.PI / 2;
  embers.position.set(0, 0.36, 0);
  tuskenGroup.add(embers);

  const fireLight = new THREE.PointLight(0xf97316, 5.0, 10, 1.8);
  fireLight.position.set(0, 0.85, 0);
  tuskenGroup.add(fireLight);

  group.add(tuskenGroup);
  circles.push({ x: 96, z: 22, r: 6.5 });

  // I. WEATHERED DESERT RUINS & TUSKEN SNIPER PERCH (Northeast Gorge at x = 44, z = -34)
  const ruinsGroup = new THREE.Group();
  const ruinsY = getJundlandHeight(44, -34);
  ruinsGroup.position.set(44, ruinsY, -34);
  [
    { x: -3.4, z: -2.2, h: 4.6, rot: 0.12 },
    { x: 3.6, z: -1.8, h: 5.4, rot: -0.08 },
    { x: -2.8, z: 3.1, h: 3.2, rot: 0.25 },
  ].forEach((col) => {
    const pillar = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(1.5, col.h, 1.5), 1.5, col.h, 1.5, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    pillar.position.set(col.x, col.h * 0.5, col.z);
    pillar.rotation.z = col.rot;
    pillar.castShadow = true;
    ruinsGroup.add(pillar);
  });
  const brokenLintel = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(8.2, 0.95, 1.6), 8.2, 0.95, 1.6, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  brokenLintel.position.set(0.1, 4.9, -2.0);
  brokenLintel.rotation.z = -0.07;
  brokenLintel.castShadow = true;
  ruinsGroup.add(brokenLintel);
  group.add(ruinsGroup);
  circles.push({ x: 44, z: -34, r: 4.5 });

  // J. INSTANCED DESERT BOULDER & SCREE SCATTER (single draw call across 340m x 360m)
  const screeGeo = applyTriplanarWorldUVs(new THREE.DodecahedronGeometry(0.95, 0), TILE_METERS.STONE_WALL);
  const screeMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xc97036,
  });
  const screeCount = 84;
  const screeInstanced = new THREE.InstancedMesh(screeGeo, screeMat, screeCount);
  screeInstanced.castShadow = false;
  screeInstanced.receiveShadow = true;
  const dummyObj = new THREE.Object3D();
  const screeColor = new THREE.Color();
  for (let i = 0; i < screeCount; i++) {
    const angle = i * 2.39996;
    const rad = 24 + ((i * 19) % 124);
    let rx = Math.cos(angle) * rad;
    let rz = Math.sin(angle) * rad - 28;
    // Keep clear of central highway roadbed
    const roadX = Math.sin(rz * 0.055) * 4.2;
    if (Math.abs(rx - roadX) < 12) rx += rx >= roadX ? 14 : -14;
    const ry = getJundlandHeight(rx, rz);
    const sc = 0.7 + ((i * 17) % 100) / 85;
    dummyObj.position.set(rx, ry + sc * 0.28, rz);
    dummyObj.rotation.set((i % 5) * 0.2, (i * 1.1) % (Math.PI * 2), (i % 3) * 0.15);
    dummyObj.scale.set(sc * 1.25, sc * 0.75, sc);
    dummyObj.updateMatrix();
    screeInstanced.setMatrixAt(i, dummyObj.matrix);
    const tint = 0.85 + ((i * 13) % 30) / 100;
    screeColor.setRGB(tint, tint * 0.94, tint * 0.88);
    screeInstanced.setColorAt(i, screeColor);
  }
  screeInstanced.instanceMatrix.needsUpdate = true;
  if (screeInstanced.instanceColor) screeInstanced.instanceColor.needsUpdate = true;
  screeInstanced.computeBoundingSphere();
  group.add(screeInstanced);

  // ==========================================================================
  // 4. LOOTABLE CRATES & ENCOUNTER REGISTRIES
  // ==========================================================================
  const crateMat = new THREE.MeshPhongMaterial({ map: tex.cargoStripe, shininess: 24 });
  const jundlandCrateGeo = applyWorldBoxUVs(new THREE.BoxGeometry(1.15, 1.15, 1.15), 1.15, 1.15, 1.15, TILE_METERS.CARGO);

  [
    { id: 'wastes_crate_1', x: 2.2, z: -9.5, reward: 'credits' as const },
    { id: 'wastes_crate_2', x: 2.9, z: -13.5, reward: 'bacta' as const },
    { id: 'wastes_crate_3', x: -8.2, z: -38.0, reward: 'credits' as const },
    { id: 'wastes_crate_pod_1', x: 89.5, z: -53.5, reward: 'credits' as const },
    { id: 'wastes_crate_pod_2', x: 86.0, z: -56.5, reward: 'bacta' as const },
    { id: 'wastes_crate_tusken', x: 95.5, z: 25.5, reward: 'credits' as const },
    { id: 'wastes_crate_moisture', x: -65.0, z: -14.0, reward: 'bacta' as const },
    { id: 'wastes_crate_jabba', x: -128.5, z: 65.5, reward: 'credits' as const },
  ].forEach((c) => {
    const mesh = new THREE.Mesh(jundlandCrateGeo, crateMat.clone());
    mesh.position.set(c.x, getJundlandHeight(c.x, c.z) + 0.58, c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addGroundContactShadow(mesh, tex.blobShadow, 0.92, 0.92, 0.56, -0.54);
    group.add(mesh);
    circles.push({ x: c.x, z: c.z, r: 0.85 });
    crates.push({ ...c, mesh, hp: 20, looted: false });
  });

  // Combat encounters across Canyon, Gorges, Dunes, and Carkoon Rim
  [
    { id: 'wastes_raider_1', name: 'Canyon Marauder', isDroid: false, x: -4.8, z: 3.5, hp: 55, reward: 'bacta' as const },
    { id: 'wastes_droid_1', name: 'Rogue Assassin Droid', isDroid: true, x: 5.2, z: -21.0, hp: 65, reward: 'credits' as const },
    { id: 'wastes_raider_2', name: 'Dune Path Ambusher', isDroid: false, x: -3.8, z: -44.5, hp: 60, reward: 'bacta' as const },
    { id: 'smuggler_guard_1', name: 'Spice Smuggler Enforcer', isDroid: false, x: sx - 2.3, z: sz + 2.2, hp: 52, reward: 'credits' as const },
    { id: 'smuggler_guard_2', name: 'Droid Hijacker', isDroid: false, x: sx + 2.4, z: sz - 1.8, hp: 58, reward: 'bacta' as const },
    { id: 'tusken_sniper_1', name: 'Tusken Ridge Marksman', isDroid: false, x: 74.0, z: -16.0, hp: 62, reward: 'bacta' as const },
    { id: 'tusken_chieftain', name: 'Tusken Clan Chieftain', isDroid: false, x: 94.5, z: 23.5, hp: 85, reward: 'credits' as const },
    { id: 'salvage_droid_pod', name: 'Scavenger Combat Droid', isDroid: true, x: 86.5, z: -53.0, hp: 68, reward: 'credits' as const },
    { id: 'dune_marauder_west', name: 'Dune Sea Outlaw', isDroid: false, x: -92.0, z: 12.0, hp: 58, reward: 'bacta' as const },
    { id: 'carkoon_skiffmaster', name: 'Vekkar the Skiffmaster', isDroid: false, x: -126.5, z: -73.0, hp: 115, reward: 'credits' as const },
    { id: 'carkoon_hijacker_1', name: 'Carkoon Skiff Gunner', isDroid: false, x: -122.0, z: -68.0, hp: 64, reward: 'bacta' as const },
    { id: 'carkoon_hijacker_2', name: 'Carkoon Deck Bruiser', isDroid: false, x: -129.0, z: -65.0, hp: 68, reward: 'credits' as const },
  ].forEach((e) => {
    const rig = e.isDroid ? buildRogueDroidModel(tex) : buildRaiderModel(tex, e.id.includes('chieftain') || e.id.includes('skiffmaster') || e.id.startsWith('smuggler_guard_2'));
    const ey = getJundlandHeight(e.x, e.z);
    rig.group.position.set(e.x, ey, e.z);
    group.add(rig.group);
    enemies.push({
      id: e.id,
      name: e.name,
      isDroid: e.isDroid,
      rig,
      homeX: e.x,
      homeZ: e.z,
      x: e.x,
      y: ey,
      z: e.z,
      yaw: 0,
      hp: e.hp,
      maxHp: e.hp,
      alive: true,
      fireCooldown: 1.1 + Math.random() * 0.8,
      hitFlash: 0,
      stridePhase: Math.random() * Math.PI * 2,
      dropReward: e.reward,
    });
  });

  // ==========================================================================
  // 5. CANYON SPEEDER TIME TRIAL CIRCUIT & STARTING PYLON
  // ==========================================================================
  const timeTrialRig = buildTimeTrialTrackVisuals(tex, getJundlandHeight);
  group.add(timeTrialRig.group);
  circles.push({ x: TIME_TRIAL_PYLON_POS.x, z: TIME_TRIAL_PYLON_POS.z, r: 0.95 });

  return {
    group,
    circles,
    boxes,
    vaporatorVanes,
    crates,
    enemies,
    skySkiffs,
    shipmentBeacon,
    garagePads,
    jawaShopTrigger,
    sarlaccRig,
    carkoonStrongbox,
    timeTrialRig,
    jabbaDoorRig,
    sandMaterial,
  };
}

// ============================================================================
// ZONE 4: MOS ESPA GRAND ARENA (Concourse, Bookie, VIP/Bleacher Stands, Bowl)
// ============================================================================

/**
 * Rounded white/sandstone domed VIP & control tower with recessed viewport slits and spire.
 */
function buildDomedArenaTower(
  scale: number,
  tex: TextureLibrary,
  bodyTint = 0xf29f54
): THREE.Group {
  const g = new THREE.Group();
  const plasterMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: bodyTint,
    vertexColors: true,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x5c636e,
    shininess: 42,
  });
  const slitMat = new THREE.MeshBasicMaterial({ color: 0x1b1713 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });

  // Stepped base drum
  const baseDrum = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(3.8, 4.3, 6.2, 14), -3.1, 3.1, 0.58, 1.02),
    plasterMat
  );
  baseDrum.position.y = 3.1;
  baseDrum.castShadow = true;
  baseDrum.receiveShadow = true;
  g.add(baseDrum);

  // Recessed dark observation window ring (sized cleanly outside tapered baseDrum to prevent Z-fighting)
  const obsRing = new THREE.Mesh(
    new THREE.CylinderGeometry(4.02, 4.02, 0.78, 14),
    slitMat
  );
  obsRing.position.y = 4.65;
  g.add(obsRing);

  for (const sy of [4.2, 5.1]) {
    const sill = new THREE.Mesh(new THREE.CylinderGeometry(4.12, 4.12, 0.16, 14), plasterMat);
    sill.position.y = sy;
    g.add(sill);
  }

  // Vertical exterior buttress ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.65, 5.4, 0.9), -2.7, 2.7, 0.65, 1.04),
      plasterMat
    );
    rib.position.set(Math.sin(a) * 3.85, 2.7, Math.cos(a) * 3.85);
    rib.rotation.y = a;
    g.add(rib);
  }

  // Cornice collar
  const collar = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(4.15, 3.95, 0.6, 14), -0.3, 0.3, 0.72, 1.05),
    plasterMat
  );
  collar.position.y = 6.35;
  g.add(collar);

  // Ribbed Dome
  const dome = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(3.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 3.75, 0.72, 1.06),
    plasterMat
  );
  dome.position.y = 6.5;
  dome.castShadow = true;
  g.add(dome);

  // Cap finial + communication mast
  const cap = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.75, 1.15, 0.8, 10), -0.4, 0.4, 0.76, 1.05),
    plasterMat
  );
  cap.position.y = 10.25;
  g.add(cap);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 3.2, 6), trimMat);
  spire.position.y = 12.1;
  g.add(spire);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), glowMat);
  beacon.position.y = 13.75;
  g.add(beacon);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Craggy sandstone cliff outcrop jutting violently between seating sections.
 */
function buildCliffSpire(width: number, height: number, depth: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const cliffMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xb24f20,
    vertexColors: true,
  });

  const lobes: [number, number, number, number, number, number, number, number][] = [
    [0, height * 0.42, 0, width * 0.5, height * 0.55, depth * 0.5, 0.12, 1],
    [-width * 0.24, height * 0.28, depth * 0.18, width * 0.36, height * 0.42, depth * 0.4, -0.25, 3],
    [width * 0.22, height * 0.31, -depth * 0.14, width * 0.38, height * 0.45, depth * 0.38, 0.22, 5],
    [0, height * 0.76, -depth * 0.08, width * 0.34, height * 0.3, depth * 0.34, -0.18, 7],
  ];
  lobes.forEach(([lx, ly, lz, sx, sy, sz, rot, seed]) => {
    const geo = createStratifiedRockGeo(1.0, 1.1, seed, 2);
    const mesh = new THREE.Mesh(geo, cliffMat);
    mesh.position.set(lx, ly, lz);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set(rot * 0.3, rot * 1.4, rot * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  });

  return g;
}

/**
 * Suspended cantilevered sail canopy hung over grandstand tiers (matches ILM miniature ref).
 */
function buildSailCanopy(spanW: number, spanD: number, tex: TextureLibrary, tint = 0xf29f54): THREE.Group {
  const g = new THREE.Group();
  const sailMat = new THREE.MeshLambertMaterial({
    map: tex.clothFabric,
    color: tint,
    side: THREE.DoubleSide,
  });
  const mastMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x5c5349, shininess: 35 });

  // Double-curved draped cloth sail canopy with scalloped overhangs
  const geo = createDrapedAwningGeo(spanW, spanD, 0.72, 0.28, 14, 8);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uvs.setXY(i, (pos.getX(i) + spanW * 0.5) / TILE_METERS.CLOTH, (pos.getZ(i) + spanD * 0.5) / TILE_METERS.CLOTH);
  }
  uvs.needsUpdate = true;
  const sail = new THREE.Mesh(geo, sailMat);
  sail.castShadow = true;
  sail.receiveShadow = true;
  g.add(sail);

  // Turned mast poles with finials (long enough to seat into sloped tiers)
  const mastGeo = createTurnedPostGeo(0.18, 7.6, 10);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.set(sx * spanW * 0.48, -7.0, sz * spanD * 0.48);
      mast.castShadow = true;
      g.add(mast);
    }
  }
  return g;
}

/**
 * Builds a steeply sloped cliff-carved sandstone grandstand section with stepped aisles,
 * optional inset VIP viewing alcoves, and populates InstancedMesh crowd matrices/colors.
 */
function buildSlopedGrandstandSection(
  opts: {
    width: number;
    depth: number;
    rise: number;
    pos: THREE.Vector3;
    rotY: number;
    crowdDensity?: number;
    addLoges?: boolean;
    addCanopy?: boolean;
    omitRimWall?: boolean;
  },
  tex: TextureLibrary,
  crowdMatrices: THREE.Matrix4[],
  crowdColors: THREE.Color[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(opts.pos);
  g.rotation.y = opts.rotY;

  const { width, depth, rise } = opts;
  const frontH = 0.7;
  const riseSpan = Math.max(0.5, rise - frontH);
  const slopeLen = Math.hypot(depth, riseSpan);
  const slopeAngle = Math.atan2(riseSpan, depth);
  const midY = (frontH + rise) * 0.5;

  const sandstoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });

  const crowdMat = new THREE.MeshLambertMaterial({
    map: tex.crowdTier,
    color: 0xf29f54,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const localCrowdTex = tex.crowdTier.clone();
  localCrowdTex.needsUpdate = true;
  localCrowdTex.repeat.set(Math.max(2, Math.round(width / 11)), Math.max(2, Math.round(slopeLen / 7)));
  crowdMat.map = localCrowdTex;

  // Solid sandstone sloped wedge backing (with proper world-space planar UVs and top sloped cap)
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const wedgeGeo = new THREE.BufferGeometry();
  const v = new Float32Array([
    // Left face (-X)
    -hw, 0, -hd, -hw, 0, hd, -hw, rise, hd,
    -hw, 0, -hd, -hw, rise, hd, -hw, frontH, -hd,
    // Right face (+X)
    hw, 0, -hd, hw, rise, hd, hw, 0, hd,
    hw, 0, -hd, hw, frontH, -hd, hw, rise, hd,
    // Back vertical wall (+Z)
    -hw, 0, hd, hw, 0, hd, hw, rise, hd,
    -hw, 0, hd, hw, rise, hd, -hw, rise, hd,
    // Front lip (-Z)
    -hw, 0, -hd, -hw, frontH, -hd, hw, frontH, -hd,
    -hw, 0, -hd, hw, frontH, -hd, hw, 0, -hd,
    // Top sloped stone base beneath crowd tier
    -hw, frontH, -hd, -hw, rise, hd, hw, rise, hd,
    -hw, frontH, -hd, hw, rise, hd, hw, frontH, -hd,
  ]);
  wedgeGeo.setAttribute('position', new THREE.BufferAttribute(v, 3));
  wedgeGeo.computeVertexNormals();
  applyTriplanarWorldUVs(wedgeGeo, TILE_METERS.STONE_WALL);
  bakeVerticalAO(wedgeGeo, 0, Math.max(1, rise), 0.52, 1.04);
  const wedgeMesh = new THREE.Mesh(wedgeGeo, sandstoneMat);
  wedgeMesh.castShadow = true;
  wedgeMesh.receiveShadow = true;
  g.add(wedgeMesh);

  // Sloped tiered crowd deck surface facing -Z & +Y (low at -Z front, high at +Z back!)
  const slopeGeo = new THREE.PlaneGeometry(width - 0.5, slopeLen);
  const sUv = slopeGeo.attributes.uv;
  for (let i = 0; i < sUv.count; i++) {
    sUv.setY(i, 1 - sUv.getY(i));
  }
  const slopeDeck = new THREE.Mesh(slopeGeo, crowdMat);
  slopeDeck.rotation.x = -Math.PI * 0.5 - slopeAngle;
  slopeDeck.position.set(0, midY + 0.06, 0);
  slopeDeck.receiveShadow = true;
  g.add(slopeDeck);

  // Stepped sandstone vertical stair aisles (every ~12m across width)
  const aisleCount = Math.max(2, Math.floor(width / 12) + 1);
  const aisleXs: number[] = [];
  for (let a = 0; a < aisleCount; a++) {
    const ax = -hw + 1.2 + (a / Math.max(1, aisleCount - 1)) * (width - 2.4);
    aisleXs.push(ax);
    const aisle = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.95, 0.28, slopeLen + 0.2), -0.14, 0.14, 0.85, 1.02),
      sandstoneMat
    );
    aisle.position.set(ax, midY + 0.14, 0);
    aisle.rotation.x = -slopeAngle;
    g.add(aisle);
  }

  // Upper rim parapet wall (omitted on Lower South slope so concourse overlook stays unobstructed)
  if (!opts.omitRimWall) {
    const rimWall = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(width + 0.4, 1.15, 0.9), -0.57, 0.57, 0.72, 1.04),
      sandstoneMat
    );
    rimWall.position.set(0, rise + 0.52, hd - 0.4);
    g.add(rimWall);
  }

  // Optional recessed VIP loge viewing boxes cut mid-stand
  if (opts.addLoges) {
    for (const lx of [-width * 0.22, width * 0.22]) {
      const loge = new THREE.Group();
      loge.position.set(lx, midY + 0.35, -0.35);
      const frame = new THREE.Mesh(
        bakeVerticalAO(new THREE.BoxGeometry(6.8, 2.5, 2.6), -1.25, 1.25, 0.65, 1.04),
        sandstoneMat
      );
      loge.add(frame);
      const recess = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 1.65, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x241910 })
      );
      recess.position.set(0, 0.1, -1.18);
      loge.add(recess);
      g.add(loge);
    }
  }

  // Optional suspended cantilevered sail canopy
  if (opts.addCanopy) {
    const canopy = buildSailCanopy(Math.min(18, width * 0.42), Math.min(12, depth * 0.48), tex);
    canopy.position.set(0, rise * 0.68 + 4.4, depth * 0.08);
    canopy.rotation.x = -slopeAngle * 0.55;
    g.add(canopy);
  }

  // Populate 3D instanced spectator coordinates flush on the bleachers (skipping aisles & VIP loges)
  g.updateMatrixWorld(true);
  const crowdPalette = [
    0xe2c799, 0x9c5530, 0x2f6a7a, 0xc97b2b, 0xded2bd,
    0x78402a, 0x3b4e6b, 0xd49a42, 0x5c6d4e, 0xa83e2f,
  ];
  const rows = Math.max(4, Math.floor(slopeLen / 1.55));
  const spacingX = opts.crowdDensity ?? 1.45;
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const euler = new THREE.Euler(0, opts.rotY, 0);
  dummyQuat.setFromEuler(euler);

  for (let r = 0; r < rows; r++) {
    const frac = (r + 0.5) / rows;
    const localZ = -hd + frac * depth;
    const localY = frontH + frac * riseSpan + 0.04;
    for (let lx = -hw + 2.0; lx <= hw - 2.0; lx += spacingX) {
      if (aisleXs.some((ax) => Math.abs(lx - ax) < 0.85)) continue;
      if (opts.addLoges && Math.abs(frac - 0.5) < 0.16 && (Math.abs(lx + width * 0.22) < 3.8 || Math.abs(lx - width * 0.22) < 3.8)) {
        continue;
      }
      if (Math.random() < 0.14) continue;
      const jitterX = lx + (Math.random() - 0.5) * 0.35;
      dummyPos.set(jitterX, localY, localZ).applyMatrix4(g.matrixWorld);
      const hScale = 0.85 + Math.random() * 0.32;
      dummyScale.set(0.95 + Math.random() * 0.18, hScale, 0.95);
      const m = new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale);
      crowdMatrices.push(m);
      crowdColors.push(new THREE.Color(crowdPalette[Math.floor(Math.random() * crowdPalette.length)]));
    }
  }

  return g;
}

/**
 * Wide Overhead Start/Finish Gantry Bridge flanked by twin domed control towers across straightaway.
 */
function buildOverheadStartGantry(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x525a66,
    shininess: 48,
  });
  const sandstoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });

  // North Domed Timing Tower (z = -12.4 -> cleanly clear of track curb) + Slender Open Steel Legs on South side
  const northTower = buildDomedArenaTower(0.88, tex, 0xf29f54);
  northTower.position.set(0, 0, -12.4);
  g.add(northTower);

  for (const lx of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.6, 0.55), metalMat);
    leg.position.set(lx, 4.3, 10.2);
    g.add(leg);
  }
  const footPlinth = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(2.8, 1.1, 1.6), -0.55, 0.55, 0.65, 1.0),
    sandstoneMat
  );
  footPlinth.position.set(0, 0.55, 10.2);
  g.add(footPlinth);

  // Heavy overhead lattice bridge beam spanning Z = -12.4 .. +10.2 at Y = 8.4
  const bridgeDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.35, 24.4), -0.68, 0.68, 0.62, 1.04),
    sandstoneMat
  );
  bridgeDeck.position.set(0, 8.4, -1.1);
  bridgeDeck.castShadow = true;
  g.add(bridgeDeck);

  const trussTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 23.8), metalMat);
  trussTop.position.set(0, 10.1, -1.1);
  g.add(trussTop);

  for (const sx of [-1.6, 1.6]) {
    for (let pz = -10; pz <= 8; pz += 4.5) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.7, 0.28), metalMat);
      strut.position.set(sx, 9.25, pz);
      g.add(strut);
    }
  }

  // Glowing Aurebesh Start/Finish Race Banner on West & East faces of bridge
  for (const faceX of [-2.0, 2.0]) {
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(14.5, 1.75),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.05,
        side: THREE.DoubleSide,
      })
    );
    banner.position.set(faceX, 8.4, -0.4);
    banner.rotation.y = Math.PI * 0.5;
    g.add(banner);
  }

  // Starting Grid Signal Pod Lamps underneath bridge
  for (const lz of [-4.2, -1.4, 1.4, 4.2]) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    lamp.position.set(-1.5, 7.5, lz);
    g.add(lamp);
  }

  // Checkered Dirt Start/Finish Strip on track surface (polygonOffset avoids track Z-fighting)
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 12.6),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xfef3c7,
      shininess: 14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, 0.11, 0);
  g.add(strip);

  return g;
}

export function getMosEspaHeight(_x: number, _z: number): number {
  // Ground-floor Mos Espa City Plaza and Arena Entrance Foyer sit cleanly at y = 0;
  // elevated spectator seats are reached via Ticket Vendor teleportation.
  return 0;
}

export function buildMosEspaArenaGroup(tex: TextureLibrary): {
  group: THREE.Group;
  lobbyInteriorGroup: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  citizens: CitizenActor[];
  sandMaterial: RustSandMaterialHandle;
} {
  const group = new THREE.Group();
  const lobbyInteriorGroup = new THREE.Group();
  group.add(lobbyInteriorGroup);
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const citizens: CitizenActor[] = [];

  const sandstoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });
  const plazaMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0xf29f54,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x585f68,
    shininess: 44,
  });

  // Sample the Boonta Eve podrace circuit so canyon walls carve tightly around the entire track
  const trackCurve = createPodraceTrackCurve();
  const trackSamples = trackCurve.getSpacedPoints(320);

  // Expansive 1080x1080 Sculpted Canyon Valley, Stratified Mountain Massifs & Mos Espa Arena Basin
  const floorGeo = applyWorldPlaneUVs(
    new THREE.PlaneGeometry(1080, 1080, 118, 118),
    1080,
    1080,
    TILE_METERS.SAND
  );
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.attributes.position;
  const fCol = new Float32Array(fPos.count * 3);
  const cSand = new THREE.Color(0xf29f54);
  const cAmber = new THREE.Color(0xe07b34);
  const cTerracotta = new THREE.Color(0xb24f20);
  const cRidge = new THREE.Color(0xcc6528);
  const cTmp = new THREE.Color();

  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    const vz = fPos.getZ(i) - 180; // center around z = -180 covering z = -720..+360
    fPos.setZ(i, vz);

    // Distance to closest podrace track centerline point (coarse stride-4 then refine locally)
    let minD2 = Infinity;
    let bestIdx = 0;
    for (let s = 0; s < trackSamples.length; s += 4) {
      const sp = trackSamples[s];
      const dx = vx - sp.x;
      const dz = vz - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestIdx = s;
      }
    }
    const refineStart = Math.max(0, bestIdx - 4);
    const refineEnd = Math.min(trackSamples.length - 1, bestIdx + 4);
    for (let s = refineStart; s <= refineEnd; s++) {
      const sp = trackSamples[s];
      const dx = vx - sp.x;
      const dz = vz - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    const trackDist = Math.sqrt(minD2);

    // Keep Mos Espa City Plaza, Promenade, Arena Lobby, Grandstands & South Outer Area completely flat at y = 0.
    // NOTE: THREE.MathUtils.smoothstep(x, min, max) requires min < max, so invert via (1 - smoothstep).
    const cityClearX = THREE.MathUtils.smoothstep(Math.abs(vx), 98, 138);
    const cityClearNorth = 1 - THREE.MathUtils.smoothstep(vz, -54, -18);
    const cityClearSouth = THREE.MathUtils.smoothstep(vz, 138, 195);
    const southPlazaMask = Math.max(cityClearX, cityClearNorth, cityClearSouth);
    // Track corridor clearance keeps the dirt circuit completely flat & unobstructed
    const trackClearMask = THREE.MathUtils.smoothstep(trackDist, 12.2, 26.5);
    const arenaBowlMask =
      vx > -104 && vx < 104 && vz > -38 && vz < 145
        ? Math.min(southPlazaMask, THREE.MathUtils.smoothstep(Math.hypot(vx * 0.72, vz - 12), 70, 102))
        : southPlazaMask;
    const canyonMask = trackClearMask * arenaBowlMask;

    // Multi-frequency rocky canyon ridges & stratified mesa terraces
    const ridgeA = Math.sin(vx * 0.017 + vz * 0.013) * 0.5 + 0.5;
    const ridgeB = Math.cos(vx * 0.031 - vz * 0.026) * 0.5 + 0.5;
    const ridgeC = Math.sin(vx * 0.062 + vz * 0.054) * 0.5 + 0.5;
    const rawWall = Math.pow(THREE.MathUtils.clamp((trackDist - 12.5) / 56, 0, 1.35), 0.78);
    let canyonH = rawWall * (34 + ridgeA * 26 + ridgeB * 18 + ridgeC * 8);

    // Massive terraced Ben's Mesa mountain spine filling the interior loop between track legs
    const infieldDist = Math.hypot((vx - 8) * 0.78, (vz + 185) * 0.85);
    if (infieldDist < 126) {
      const infieldFrac = (126 - infieldDist) / 126;
      canyonH = Math.max(canyonH, Math.pow(infieldFrac, 0.88) * (58 + ridgeA * 18 + ridgeB * 10));
    }

    // Towering outer Tatooine mountain amphitheater rim framing the horizon (kept strictly out of Mos Espa south promenade!)
    const radialDist = Math.hypot(vx * 0.88, (vz + 175) * 0.82);
    if (radialDist > 260 && southPlazaMask > 0.001) {
      const rimFrac = THREE.MathUtils.clamp((radialDist - 260) / 195, 0, 1.2);
      canyonH = Math.max(canyonH, Math.pow(rimFrac, 1.15) * (64 + ridgeB * 30 + ridgeA * 20));
    }

    // Apply subtle horizontal sandstone strata stepping to canyon cliffs (authentic Episode I geology)
    const rawH = canyonH * canyonMask;
    const stepSize = 7.5;
    const strataStep = Math.floor(rawH / stepSize) * stepSize;
    const strataFrac = (rawH % stepSize) / stepSize;
    const steppedH =
      rawH > 2.5
        ? strataStep + THREE.MathUtils.smoothstep(strataFrac, 0.15, 0.78) * stepSize
        : rawH;

    // Slight smooth floor undulation far off-track only, keeping track & stadium crisp at 0
    const h = Math.max(0, steppedH);
    fPos.setY(i, h);

    // Stratified desert rock vertex color palette (sand floor -> amber cliffs -> terracotta strata -> bleached ridge)
    if (h < 1.5) {
      cTmp.copy(cSand).multiplyScalar(0.92 + Math.sin(vx * 0.08 + vz * 0.06) * 0.04);
    } else {
      const hNorm = THREE.MathUtils.clamp(h / 58, 0, 1);
      const band = Math.sin(h * 0.42 + ridgeC * 1.4) * 0.5 + 0.5;
      cTmp.copy(cAmber).lerp(cTerracotta, THREE.MathUtils.clamp(band * 0.72 + hNorm * 0.25, 0, 1));
      if (h > 38) {
        cTmp.lerp(cRidge, THREE.MathUtils.smoothstep(h, 38, 68) * 0.52);
      }
      // Subtle ambient occlusion near base of cliffs
      const cliffAO = 0.74 + THREE.MathUtils.smoothstep(h, 1.5, 16) * 0.28;
      cTmp.multiplyScalar(cliffAO);
    }
    fCol[i * 3] = cTmp.r;
    fCol[i * 3 + 1] = cTmp.g;
    fCol[i * 3 + 2] = cTmp.b;
  }
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  floorGeo.computeVertexNormals();
  const arenaSandMaterial = createRustCanyonSandMaterial(tex.desertSand, {
    baseColor: 0xffffff,
    vertexColorStrength: 0.88,
    rippleStrength: 0.92,
    sparkleStrength: 0.82,
  });
  const arenaFloor = new THREE.Mesh(floorGeo, arenaSandMaterial.material);
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);

  // Dynamic twin-sun day/night sky dome is managed globally by the engine

  // --------------------------------------------------------------------------
  // GROUND-FLOOR MOS ESPA CITY PLAZA (y = 0, z = 57..90) + ARENA FOYER (z = 40.5..57)
  // --------------------------------------------------------------------------
  // Cobblestone Mos Espa City Boulevard paving
  const cityStreet = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(48, 0.14, 34), -0.07, 0.07, 0.9, 1.02),
      48,
      0.14,
      34,
      TILE_METERS.PAVING
    ),
    plazaMat
  );
  cityStreet.position.set(0, 0.02, 73.5);
  cityStreet.receiveShadow = true;
  group.add(cityStreet);

  // Arena Foyer Paving leading straight under the South Arena Entrance Arch
  const lobbyFloor = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(16, 0.14, 17.5), -0.07, 0.07, 0.88, 1.02),
      16,
      0.14,
      17.5,
      TILE_METERS.PAVING
    ),
    plazaMat
  );
  lobbyFloor.position.set(0, 0.03, 48.8);
  lobbyFloor.receiveShadow = true;
  lobbyInteriorGroup.add(lobbyFloor);

  // Twin Massive South Stadium Piers flanking the 15m-wide Ground-Floor Arena Lobby
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(19.5, 7.5, 21.0), -3.75, 3.75, 0.52, 1.04),
        19.5,
        7.5,
        21.0,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    pier.position.set(sx * 17.25, 3.75, 46.5);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  }
  boxes.push({ minX: -27.5, maxX: -7.2, minZ: 36.0, maxZ: 57.2 });
  boxes.push({ minX: 7.2, maxX: 27.5, minZ: 36.0, maxZ: 57.2 });

  // Vaulted Ceiling Slab bridging above the Ground-Floor Lobby (supporting the y=7.6 Overlook Terrace)
  const terraceBridgeTop = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(51.6, 0.65, 21.2), -0.32, 0.32, 0.82, 1.02),
      51.6,
      0.65,
      21.2,
      TILE_METERS.PAVING
    ),
    plazaMat
  );
  terraceBridgeTop.position.set(0, 7.3, 46.5);
  terraceBridgeTop.receiveShadow = true;
  group.add(terraceBridgeTop);

  // North Pit Wall closing the Arena Lobby back at z = 40.3 + Dark Track-Pit Grille
  const lobbyBackWall = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(16.0, 7.3, 1.0), -3.65, 3.65, 0.56, 1.03),
      16.0,
      7.3,
      1.0,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  lobbyBackWall.position.set(0, 3.65, 40.1);
  lobbyBackWall.receiveShadow = true;
  lobbyInteriorGroup.add(lobbyBackWall);

  const pitArchFrame = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.6, 4.4, 0.6), -2.2, 2.2, 0.65, 1.0),
      5.6,
      4.4,
      0.6,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  pitArchFrame.position.set(0, 2.2, 40.65);
  lobbyInteriorGroup.add(pitArchFrame);

  const pitDarkGrille = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 3.6, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x18110c })
  );
  pitDarkGrille.position.set(0, 1.9, 40.88);
  lobbyInteriorGroup.add(pitDarkGrille);

  // Monumental South Arena Entrance Pylons & Glowing Aurebesh Marquee at z = 56.8
  for (const sx of [-7.8, 7.8]) {
    const pylon = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(1.1, 1.55, 8.2, 8), -4.1, 4.1, 0.56, 1.05),
      sandstoneMat
    );
    pylon.position.set(sx, 4.1, 56.9);
    pylon.castShadow = true;
    group.add(pylon);
    circles.push({ x: sx, z: 56.9, r: 1.4 });
  }
  const entryMarquee = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 1.45, 0.35),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.12,
    })
  );
  entryMarquee.position.set(0, 6.2, 57.1);
  group.add(entryMarquee);

  const lobbyLight = new THREE.PointLight(0xffb866, 18, 22, 1.5);
  lobbyLight.position.set(0, 6.1, 49.0);
  lobbyInteriorGroup.add(lobbyLight);

  // Sleek Low-Profile Safety Cable Guardrail at Front Concourse Overlook (y = 7.6, z = 36.05)
  const railCurb = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(50, 0.24, 0.42), -0.12, 0.12, 0.72, 1.0),
    sandstoneMat
  );
  railCurb.position.set(0, 7.72, 36.05);
  group.add(railCurb);
  for (let px = -24; px <= 24; px += 4) {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.62, 6), metalMat);
    stanchion.position.set(px, 8.02, 36.05);
    group.add(stanchion);
  }
  const safetyCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 48.5, 6), metalMat);
  safetyCable.rotation.z = Math.PI / 2;
  safetyCable.position.set(0, 8.26, 36.05);
  group.add(safetyCable);

  const terraceBackRail = buildBalustradeRun(50.0, tex, 0xe07b34);
  terraceBackRail.position.set(0, 7.72, 56.2);
  group.add(terraceBackRail);

  // Elevated Stepped Bleacher Viewing Risers (West, Center -> y = 9.0) + High Hutt VIP Box (y = 9.8)
  for (const bx of [-15.5, -7.2]) {
    const riserDeck = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(5.4, 1.4, 2.4), -0.7, 0.7, 0.68, 1.04),
        5.4,
        1.4,
        2.4,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    riserDeck.position.set(bx, 8.3, 37.4);
    riserDeck.receiveShadow = true;
    group.add(riserDeck);

    const bCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.2, 6), metalMat);
    bCable.rotation.z = Math.PI / 2;
    bCable.position.set(bx, 9.52, 36.25);
    group.add(bCable);
    for (const sx of [-2.4, 0, 2.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.56, 6), metalMat);
      post.position.set(bx + sx, 9.26, 36.25);
      group.add(post);
    }
  }

  // Hutt VIP Sky-Box Raised Platform (y = 9.8) + Canopy lifted cleanly above sightline
  const vipDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.6, 2.2, 2.6), -1.1, 1.1, 0.68, 1.05),
      5.6,
      2.2,
      2.6,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  vipDeck.position.set(5.5, 8.7, 37.5);
  group.add(vipDeck);

  const vipCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.4, 6), metalMat);
  vipCable.rotation.z = Math.PI / 2;
  vipCable.position.set(5.5, 10.32, 36.25);
  group.add(vipCable);

  const vipCanopy = buildStreetCanopy(6.2, 3.8, tex, 0xd97706);
  vipCanopy.position.set(5.5, 13.7, 37.8);
  group.add(vipCanopy);

  // Sky-Rim Crest Observation Box (Very Top of Arena, y = 18.2, widened for dual seats & podiums)
  const rimBoxDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 3.0, 3.4), -1.5, 1.5, 0.62, 1.05),
      5.4,
      3.0,
      3.4,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  rimBoxDeck.position.set(-34.5, 16.7, 41.8);
  rimBoxDeck.rotation.y = 0.28;
  group.add(rimBoxDeck);
  const rimCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  rimCable.rotation.z = Math.PI / 2;
  rimCable.position.set(-34.92, 18.75, 40.25);
  rimCable.rotation.y = 0.28;
  group.add(rimCable);

  // East Wing Terrace Balcony Box (Upper Wing, y = 13.2, widened for dual seats & podiums)
  const eastBoxDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 2.2, 3.2), -1.1, 1.1, 0.62, 1.05),
      5.4,
      2.2,
      3.2,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  eastBoxDeck.position.set(35.0, 12.1, 40.2);
  eastBoxDeck.rotation.y = -0.26;
  group.add(eastBoxDeck);
  const eastCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  eastCable.rotation.z = Math.PI / 2;
  eastCable.position.set(34.6, 13.74, 38.7);
  eastCable.rotation.y = -0.26;
  group.add(eastCable);

  // Front Row Trackside Pit-Rail Deck (y = 1.5, widened for dual seats & podiums)
  const frontRowDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 1.5, 2.6), -0.75, 0.75, 0.62, 1.04),
      5.4,
      1.5,
      2.6,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  frontRowDeck.position.set(6.0, 0.75, 24.0);
  frontRowDeck.receiveShadow = true;
  group.add(frontRowDeck);
  const frontRowCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  frontRowCable.rotation.z = Math.PI / 2;
  frontRowCable.position.set(6.0, 2.02, 22.8);
  group.add(frontRowCable);

  // Dual-Seat Luxury Spectator Booths across all 6 tiers (2 side-by-side non-overlapping seats!)
  const seatCushionMat = new THREE.MeshPhongMaterial({ color: 0x7c2d12, shininess: 22 });
  const seatFrameMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x3b3f46,
    shininess: 44,
  });
  const seatAccentAmber = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const seatAccentCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const seatAccentOrange = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  MOS_ESPA_SEATS.forEach((s) => {
    const booth = new THREE.Group();
    booth.position.set(s.x, s.y, s.z);
    booth.rotation.y = s.lookYaw;
    group.add(booth);

    // Wide structural bench plinth supporting both seats + center divider
    const totalW = SEAT_SLOT_SPACING + 1.15;
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.24, 0.88), seatFrameMat);
    basePlinth.position.set(0, 0.12, 0.08);
    booth.add(basePlinth);

    // Center dividing armrest console between Seat 1 and Seat 2
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.72), seatFrameMat);
    divider.position.set(0, 0.42, 0.1);
    booth.add(divider);

    const accentMat =
      s.id === 'seat_top_rim' || s.id === 'seat_vip_box'
        ? seatAccentAmber
        : s.id === 'seat_front_row'
        ? seatAccentOrange
        : seatAccentCyan;

    // Two distinct contoured bucket seats aligned with getSeatSlotTransform(s, 0/1)
    ([0, 1] as const).forEach((slotIdx) => {
      const tf = getSeatSlotTransform(s, slotIdx);
      const localX = slotIdx === 0 ? -SEAT_SLOT_SPACING * 0.5 : SEAT_SLOT_SPACING * 0.5;
      void tf;

      const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.64), seatCushionMat);
      seatPan.position.set(localX, 0.31, 0.02);
      booth.add(seatPan);

      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.14), seatCushionMat);
      seatBack.position.set(localX, 0.64, 0.32);
      seatBack.rotation.x = -0.14;
      booth.add(seatBack);

      // Subtle glowing seat-edge rim strip so both seat positions read clearly
      const slotGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.04, 0.06),
        slotIdx === 0 ? accentMat : seatAccentCyan
      );
      slotGlow.position.set(localX, 0.96, 0.36);
      booth.add(slotGlow);
    });
  });

  // Ground-Floor Podrace Bookie / Betting Terminal Kiosk inside Arena Lobby Left (-4.6, 0, 49.5)
  const bookieGroup = new THREE.Group();
  bookieGroup.position.set(-4.6, 0, 49.5);
  bookieGroup.rotation.y = 0.28;
  lobbyInteriorGroup.add(bookieGroup);

  const boothCounter = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.25, 2.0), -0.62, 0.62, 0.58, 1.02),
      3.8,
      1.25,
      2.0,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  boothCounter.position.y = 0.62;
  boothCounter.castShadow = true;
  bookieGroup.add(boothCounter);
  addGroundContactShadow(bookieGroup, tex.blobShadow, 2.25, 1.45, 0.54, 0.024);

  const oddsBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.35, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
    })
  );
  oddsBoard.position.set(0, 3.05, -0.45);
  bookieGroup.add(oddsBoard);

  const bookieCanopy = buildStreetCanopy(4.4, 3.0, tex, 0xb45309);
  bookieCanopy.position.set(0, 3.9, 0);
  bookieGroup.add(bookieCanopy);

  const bookieNpc = buildCitizenNPC(tex, 'noble_teal');
  bookieNpc.group.position.set(0, 0, -0.05);
  bookieGroup.add(bookieNpc.group);
  circles.push({ x: -4.6, z: 49.5, r: 2.15 });

  // Single Ground-Floor Arena Seat Ticket Vendor Booth inside Arena Lobby Right (+4.6, 0, 49.5)
  const ticketGroup = new THREE.Group();
  ticketGroup.position.set(4.6, 0, 49.5);
  ticketGroup.rotation.y = -0.28;
  lobbyInteriorGroup.add(ticketGroup);

  const ticketCounter = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.25, 2.0), -0.62, 0.62, 0.58, 1.02),
      3.8,
      1.25,
      2.0,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  ticketCounter.position.y = 0.62;
  ticketCounter.castShadow = true;
  ticketGroup.add(ticketCounter);
  addGroundContactShadow(ticketGroup, tex.blobShadow, 2.25, 1.45, 0.54, 0.024);

  const ticketSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.35, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
    })
  );
  ticketSign.position.set(0, 3.05, -0.45);
  ticketGroup.add(ticketSign);

  const ticketCanopy = buildStreetCanopy(4.4, 3.0, tex, 0xd97706);
  ticketCanopy.position.set(0, 3.9, 0);
  ticketGroup.add(ticketCanopy);

  const ticketNpc = buildCitizenNPC(tex, 'lady_teal');
  ticketNpc.group.position.set(0, 0, -0.05);
  ticketGroup.add(ticketNpc.group);
  circles.push({ x: 4.6, z: 49.5, r: 2.15 });

  // Underground Droid Fighting Pit Entrance Kiosk inside Arena Lobby Center (0, 0, 52.5)
  const droidPitGroup = new THREE.Group();
  droidPitGroup.position.set(0, 0, 52.5);
  droidPitGroup.rotation.y = 0;
  lobbyInteriorGroup.add(droidPitGroup);

  const pitCounter = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(4.2, 1.25, 2.0), -0.62, 0.62, 0.58, 1.02),
      4.2,
      1.25,
      2.0,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  pitCounter.position.y = 0.62;
  pitCounter.castShadow = true;
  droidPitGroup.add(pitCounter);
  addGroundContactShadow(droidPitGroup, tex.blobShadow, 2.4, 1.45, 0.54, 0.024);

  const pitSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 1.35, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.3,
    })
  );
  pitSign.position.set(0, 3.05, -0.45);
  droidPitGroup.add(pitSign);

  const pitCanopy = buildStreetCanopy(4.8, 3.0, tex, 0x1e3a8a);
  pitCanopy.position.set(0, 3.9, 0);
  droidPitGroup.add(pitCanopy);

  const pitNpc = buildCitizenNPC(tex, 'merchant_sand');
  pitNpc.group.position.set(0, 0, -0.05);
  droidPitGroup.add(pitNpc.group);
  circles.push({ x: 0, z: 52.5, r: 2.25 });

  // Ground-Floor Mos Espa City District Buildings flanking the Plaza Boulevard (clean open center sightline!)
  [
    { x: -20.0, z: 66.5, w: 12, h: 6.8, d: 11, yaw: 0, domes: 2, banners: true },
    { x: -19.5, z: 81.5, w: 11, h: 5.5, d: 10, yaw: 0, domes: 1, banners: false },
    { x: 20.0, z: 66.5, w: 12, h: 7.2, d: 11, yaw: Math.PI, domes: 2, banners: true },
    { x: 19.5, z: 81.5, w: 11, h: 5.6, d: 10, yaw: Math.PI, domes: 1, banners: false },
  ].forEach((b) => {
    const bldg = buildArcadeBuilding(b.w, b.h, b.d, tex, {
      domeCount: b.domes,
      hasBanners: b.banners,
    });
    bldg.position.set(b.x, 0, b.z);
    bldg.rotation.y = b.yaw;
    group.add(bldg);
    boxes.push({
      minX: b.x - b.w * 0.52,
      maxX: b.x + b.w * 0.52,
      minZ: b.z - b.d * 0.52,
      maxZ: b.z + b.d * 0.52,
    });
  });

  // City Plaza Market Vendor Stalls + Overhead Desert Tarps + Palms + Street Lamps (y = 0)
  [
    { x: -10.8, z: 66.5, yaw: Math.PI * 0.48, col: 0xb24f20 },
    { x: -10.8, z: 79.0, yaw: Math.PI * 0.48, col: 0x3b635c },
    { x: 10.8, z: 64.0, yaw: -Math.PI * 0.48, col: 0xe07b34 },
  ].forEach((st) => {
    const stall = buildMarketStall(tex, st.col);
    stall.position.set(st.x, 0, st.z);
    stall.rotation.y = st.yaw;
    group.add(stall);
    circles.push({ x: st.x, z: st.z, r: 1.55 });
  });

  const leftAlleyCanopy = buildStreetCanopy(5.0, 9.0, tex, 0xe07b34);
  leftAlleyCanopy.position.set(-11.2, 4.4, 72.5);
  group.add(leftAlleyCanopy);

  for (const [px, pz, sc] of [
    [-11.8, 60.5, 0.92],
    [11.8, 59.5, 0.95],
    [-11.5, 85.0, 0.88],
  ] as [number, number, number][]) {
    const palm = buildFoliageTree(sc, tex);
    palm.position.set(px, 0, pz);
    group.add(palm);
    circles.push({ x: px, z: pz, r: 0.7 });
  }

  [
    [-8.5, 0, 59.5],
    [8.5, 0, 59.5],
    [-8.5, 0, 72.5],
    [8.5, 0, 70.0],
    [-7.5, 0, 86.0],
    [7.5, 0, 86.0],
    [-3.2, 0, 44.0],
    [3.2, 0, 44.0],
  ].forEach(([lx, ly, lz]) => {
    const lamp = buildOrnateStreetlamp(tex);
    lamp.position.set(lx, ly, lz);
    if (lz < 56) lobbyInteriorGroup.add(lamp);
    else group.add(lamp);
    circles.push({ x: lx, z: lz, r: 0.45 });
  });

  // Mos Espa City Ground-Floor Speeder Taxi Stand at (10.5, 0, 75.5)
  const arenaTaxi = buildTaxiStand(tex, { withArchway: false, beaconHex: 0x38bdf8 });
  arenaTaxi.position.set(10.5, 0, 75.5);
  arenaTaxi.rotation.y = -Math.PI * 0.65;
  group.add(arenaTaxi);
  circles.push({ x: 10.5, z: 75.5, r: 2.7 });

  // Jundland Wastes Canyon Return Gate at South End of Mos Espa Plaza (0, 0, 89.5)
  const wastesGate = buildMosEisleyGateArch(tex, { omitWalls: true });
  wastesGate.position.set(0, 0, 89.5);
  group.add(wastesGate);
  boxes.push({ minX: -26.0, maxX: -3.9, minZ: 88.4, maxZ: 90.8 });
  boxes.push({ minX: 3.9, maxX: 26.0, minZ: 88.4, maxZ: 90.8 });

  const southBorderLeft = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(20.0, 3.6, 1.4), -1.8, 1.8, 0.6, 1.03),
      20.0,
      3.6,
      1.4,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  southBorderLeft.position.set(-14.2, 1.8, 89.5);
  group.add(southBorderLeft);
  const southBorderRight = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(20.0, 3.6, 1.4), -1.8, 1.8, 0.6, 1.03),
      20.0,
      3.6,
      1.4,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  southBorderRight.position.set(14.2, 1.8, 89.5);
  group.add(southBorderRight);

  const gateBanner = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.9, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
    })
  );
  gateBanner.position.set(0, 4.9, 88.3);
  group.add(gateBanner);

  // Mos Espa City & Arena Lobby Citizens strolling on Ground Floor (y = 0)
  [
    { variant: 'lady_teal' as const, x: -5.5, z: 68.0, yaw: 0.2, patrol: 1.4, inLobby: false },
    { variant: 'lady_olive' as const, x: 4.8, z: 63.5, yaw: -0.4, patrol: 1.1, inLobby: false },
    { variant: 'merchant_sand' as const, x: -3.5, z: 79.0, yaw: 0.5, patrol: 1.3, inLobby: false },
    { variant: 'noble_teal' as const, x: 0.0, z: 45.0, yaw: 0.0, patrol: 1.2, inLobby: true },
  ].forEach((p, idx) => {
    const c = buildCitizenNPC(tex, p.variant);
    c.group.position.set(p.x, 0, p.z);
    c.group.rotation.y = p.yaw;
    if (p.inLobby) lobbyInteriorGroup.add(c.group);
    else group.add(c.group);
    citizens.push({
      ...c,
      homeX: p.x,
      homeZ: p.z,
      patrolRadius: p.patrol,
      angle: idx * 1.6,
      speed: p.patrol > 0 ? 0.5 : 0,
      hasParasol: p.variant === 'lady_olive',
    });
  });

  // --------------------------------------------------------------------------
  // MASSIVE REFERENCE-DRIVEN GRANDSTAND TIERS + CLIFF SPIRES + DOMED TOWERS
  // --------------------------------------------------------------------------
  const crowdMatrices: THREE.Matrix4[] = [];
  const crowdColors: THREE.Color[] = [];

  // 1. Lower South Grandstand Slope (z = 24.4..35.6, cleanly 2.5m+ behind track curb & flush below y=7.6!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 54,
        depth: 11.2,
        rise: 6.7,
        pos: new THREE.Vector3(0, 0, 30.0),
        rotY: 0,
        crowdDensity: 1.55,
        omitRimWall: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 2. Flanking South-West & South-East High Grandstand Wings (cleanly outside Lower South & track!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 28,
        depth: 18,
        rise: 16.5,
        pos: new THREE.Vector3(-46, 0, 38),
        rotY: 0.26,
        crowdDensity: 1.6,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 28,
        depth: 18,
        rise: 16.5,
        pos: new THREE.Vector3(46, 0, 38),
        rotY: -0.26,
        crowdDensity: 1.6,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 3. Towering Opposite North Cliff-Carved Grandstand Sections (facing South toward player seats!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 44,
        depth: 22,
        rise: 19.5,
        pos: new THREE.Vector3(-35, 0, -10),
        rotY: Math.PI,
        crowdDensity: 1.55,
        addLoges: true,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 44,
        depth: 22,
        rise: 19.5,
        pos: new THREE.Vector3(23, 0, -10),
        rotY: Math.PI,
        crowdDensity: 1.55,
        addLoges: true,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 24,
        depth: 18,
        rise: 17.5,
        pos: new THREE.Vector3(66, 0, -23),
        rotY: Math.PI - 0.45,
        crowdDensity: 1.75,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 4. Rocky Sandstone Cliff Spires Cleaving the Grandstands
  const centerCliff = buildCliffSpire(15, 25, 16, tex);
  centerCliff.position.set(-6.5, 0, -12.5);
  group.add(centerCliff);

  const eastCliff = buildCliffSpire(14, 24, 15, tex);
  eastCliff.position.set(49, 0, -11);
  group.add(eastCliff);

  const westCliff = buildCliffSpire(16, 26, 16, tex);
  westCliff.position.set(-68, 0, -13);
  group.add(westCliff);

  for (const sx of [-31.5, 31.5]) {
    const shoulder = buildCliffSpire(9, 9.2, 10, tex);
    shoulder.position.set(sx, 0, 34.0);
    group.add(shoulder);
  }

  // 5. Rounded White/Sandstone Domed VIP & Control Towers seated solidly atop cliff peaks & stadium rim
  [
    { x: -6.5, y: 22.0, z: -13.5, s: 1.15 },
    { x: 0.5, y: 19.0, z: -14.5, s: 0.82 },
    { x: 49.0, y: 21.0, z: -12.0, s: 1.05 },
    { x: -38.0, y: 18.2, z: -20.5, s: 0.92 },
    { x: 24.0, y: 18.2, z: -20.5, s: 0.92 },
    { x: -52.5, y: 15.0, z: 45.5, s: 0.85 },
    { x: 52.5, y: 15.0, z: 45.5, s: 0.85 },
  ].forEach((t) => {
    const tower = buildDomedArenaTower(t.s, tex, 0xf29f54);
    tower.position.set(t.x, t.y, t.z);
    group.add(tower);
  });

  // 6. Wide Overhead Start/Finish Gantry Bridge spanning main dirt straightaway at (-2, 0, 14.5)
  const startGantry = buildOverheadStartGantry(tex);
  startGantry.position.set(-2, 0, 14.5);
  group.add(startGantry);

  // 7. Single-Draw-Call InstancedMesh Packing ~2,000 Animated-Color Spectators Across All Tiers
  if (crowdMatrices.length > 0) {
    const specGeo = new THREE.CylinderGeometry(0.16, 0.27, 0.92, 5);
    specGeo.translate(0, 0.46, 0);
    const specMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const crowdInst = new THREE.InstancedMesh(specGeo, specMat, crowdMatrices.length);
    crowdMatrices.forEach((mat, i) => {
      crowdInst.setMatrixAt(i, mat);
      crowdInst.setColorAt(i, crowdColors[i]);
    });
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    group.add(crowdInst);
  }

  // --------------------------------------------------------------------------
  // BOONTA EVE CLASSIC CANYON LANDMARKS (Episode I: Mushroom Mesa, Arch Canyon,
  // Beggar's Canyon, Service Ramp, Ben's Mesa & Towering Stratified Mountain Walls)
  // --------------------------------------------------------------------------
  const canyonRockMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xb24f20,
    vertexColors: true,
  });
  const canyonCapMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });

  // Helper: Iconic Mushroom Mesa bulbous rock pillar (narrow eroded column + wide overhanging cap)
  const buildMushroomPillar = (height: number, capRadius: number) => {
    const m = new THREE.Group();
    const stalk = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(
          new THREE.CylinderGeometry(capRadius * 0.36, capRadius * 0.56, height * 0.72, 8),
          -height * 0.36,
          height * 0.36,
          0.48,
          0.96
        ),
        capRadius * 0.46,
        height * 0.72,
        TILE_METERS.STONE_WALL
      ),
      canyonRockMat
    );
    stalk.position.y = height * 0.36;
    stalk.castShadow = true;
    stalk.receiveShadow = true;
    m.add(stalk);

    const cap = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(
          new THREE.CylinderGeometry(capRadius * 0.88, capRadius * 1.12, height * 0.28, 9),
          -height * 0.14,
          height * 0.14,
          0.66,
          1.08
        ),
        capRadius,
        height * 0.28,
        TILE_METERS.STONE_WALL
      ),
      canyonCapMat
    );
    cap.position.y = height * 0.78;
    cap.scale.set(1.06, 0.85, 0.94);
    cap.castShadow = true;
    cap.receiveShadow = true;
    m.add(cap);

    const crown = new THREE.Mesh(
      applyTriplanarWorldUVs(
        bakeVerticalAO(new THREE.DodecahedronGeometry(capRadius * 0.72, 0), -capRadius * 0.72, capRadius * 0.72, 0.72, 1.06),
        TILE_METERS.STONE_WALL
      ),
      canyonCapMat
    );
    crown.scale.set(1.2, 0.42, 1.1);
    crown.position.y = height * 0.92;
    m.add(crown);
    return m;
  };

  // Helper: Multi-tiered Jagged Canyon Mountain Peak with red-ochre strata
  const buildMountainPeak = (sx: number, sy: number, sz: number) => {
    const p = new THREE.Group();
    const tiers: [number, number, number, number][] = [
      [1.0, 0.34, 0.17, 0.78],
      [0.78, 0.32, 0.46, 0.62],
      [0.54, 0.28, 0.72, 0.46],
      [0.32, 0.24, 0.9, 0.28],
    ];
    tiers.forEach(([rScale, hFrac, yFrac, topScale], idx) => {
      const geo = applyWorldCylinderUVs(
        bakeVerticalAO(
          new THREE.CylinderGeometry(sx * topScale * 0.78, sx * rScale, sy * hFrac, 7),
          -sy * hFrac * 0.5,
          sy * hFrac * 0.5,
          0.52 + idx * 0.08,
          1.06
        ),
        sx * rScale * 0.88,
        sy * hFrac,
        TILE_METERS.STONE_WALL
      );
      const tier = new THREE.Mesh(geo, idx % 2 === 0 ? canyonRockMat : canyonCapMat);
      tier.position.set(idx % 2 === 0 ? 0 : sx * 0.07, sy * yFrac, idx % 2 === 0 ? 0 : -sz * 0.05);
      tier.scale.set(1, 1, sz / sx);
      tier.rotation.y = idx * 0.65;
      tier.castShadow = false;
      tier.receiveShadow = true;
      p.add(tier);
    });
    return p;
  };

  // 1. Arch Canyon & Natural Sandstone Bridges spanning cleanly perpendicular to the track
  [
    { t: 0.205, span: 28, h: 24 }, // Diablo Cut Arch
    { t: 0.255, span: 29, h: 26 }, // Arch Canyon North Bridge
    { t: 0.315, span: 27, h: 23 }, // Arch Canyon Twin Span
    { t: 0.37, span: 27, h: 24 },  // Beggar's Canyon Gorge Arch
    { t: 0.625, span: 29, h: 24 }, // Canyon Dune Turn Entry Arch
    { t: 0.78, span: 28, h: 22 },  // Jett's Chute Canyon Arch
  ].forEach((a) => {
    const pt = trackCurve.getPointAt(a.t);
    const tan = trackCurve.getTangentAt(a.t).normalize();
    const arch = buildRockArch(a.span, a.h, tex);
    arch.position.set(pt.x, 0, pt.z);
    arch.rotation.y = Math.atan2(tan.x, tan.z);
    group.add(arch);
  });

  // 2. Anakin's famous Episode I Service Ramp cliff shelf branching off Arch Canyon (t ≈ 0.275)
  {
    const pt = trackCurve.getPointAt(0.275);
    const tan = trackCurve.getTangentAt(0.275).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const ramp = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(5.2, 1.4, 24.0), -0.7, 0.7, 0.6, 1.05),
        5.2,
        1.4,
        24.0,
        TILE_METERS.STONE_WALL
      ),
      canyonCapMat
    );
    ramp.position.set(pt.x + rVec.x * 11.5, 4.2, pt.z + rVec.z * 11.5);
    ramp.rotation.y = Math.atan2(tan.x, tan.z);
    ramp.rotation.x = -0.34;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    group.add(ramp);
  }

  // Helper: ensure canyon rock pillars/spires never clip into Mos Espa promenade, grandstands, or south outer plaza
  const isInsidePromenadeKeepout = (px: number, pz: number, radiusPad: number) =>
    Math.abs(px) < 86 + radiusPad && pz > -24 - radiusPad && pz < 130 + radiusPad;

  // 3. Mushroom Mesa rock pillars flanking Turn 1 / Mushroom Mesa sector (t ≈ 0.08..0.16)
  [
    { t: 0.075, side: -1, dist: 19, h: 22, r: 7.2 },
    { t: 0.095, side: 1, dist: 21, h: 28, r: 8.8 },
    { t: 0.115, side: -1, dist: 20, h: 25, r: 7.6 },
    { t: 0.132, side: 1, dist: 23, h: 32, r: 9.4 },
    { t: 0.148, side: -1, dist: 24, h: 27, r: 8.1 },
    { t: 0.165, side: 1, dist: 22, h: 24, r: 7.4 },
    { t: 0.905, side: -1, dist: 22, h: 26, r: 7.8 },
  ].forEach((mp) => {
    const pt = trackCurve.getPointAt(mp.t);
    const tan = trackCurve.getTangentAt(mp.t).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const wx = pt.x + rVec.x * mp.side * mp.dist;
    const wz = pt.z + rVec.z * mp.side * mp.dist;
    if (isInsidePromenadeKeepout(wx, wz, mp.r + 4)) return;
    const pillar = buildMushroomPillar(mp.h, mp.r);
    pillar.position.set(wx, -0.5, wz);
    group.add(pillar);
  });

  // 4. Steep Canyon Cliff Spires hugging both sides of Beggar's Canyon, Jett's Chute, & Coil
  const canyonWallTs = [
    0.18, 0.22, 0.28, 0.34, 0.39, 0.43, 0.47, 0.61, 0.65, 0.70, 0.74, 0.79, 0.83, 0.92,
  ];
  canyonWallTs.forEach((ct, idx) => {
    const pt = trackCurve.getPointAt(ct);
    const tan = trackCurve.getTangentAt(ct).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    for (const side of [-1, 1] as const) {
      // Leave extra width on inner bend of Canyon Dune Turn for Tusken cliff ledges
      const extraDist = ct > 0.63 && ct < 0.72 ? 29 : 21 + ((idx + (side > 0 ? 1 : 0)) % 3) * 4.5;
      const sx = 12 + ((idx * 3) % 6);
      const sy = 28 + ((idx * 7 + (side > 0 ? 5 : 0)) % 24);
      const sz = 14 + ((idx * 5) % 8);
      const wx = pt.x + rVec.x * side * extraDist;
      const wz = pt.z + rVec.z * side * extraDist;
      if (isInsidePromenadeKeepout(wx, wz, Math.max(sx, sz) + 4)) continue;
      const peak = buildMountainPeak(sx, sy, sz);
      peak.position.set(wx, -1.0, wz);
      group.add(peak);
    }
  });

  // 5. Iconic Monumental Ben's Mesa massif & Distant Mountain Amphitheater Range
  [
    // Central Ben's Mesa towering canyon core
    { x: 18, z: -175, sx: 64, sy: 76, sz: 56 },
    { x: -38, z: -162, sx: 44, sy: 62, sz: 38 },
    { x: 74, z: -186, sx: 48, sy: 66, sz: 42 },
    { x: 14, z: -242, sx: 42, sy: 58, sz: 38 },
    // East / North / West outer towering canyon mountain backdrop
    { x: 312, z: -120, sx: 54, sy: 84, sz: 62 },
    { x: 324, z: -248, sx: 58, sy: 88, sz: 56 },
    { x: 245, z: -388, sx: 62, sy: 82, sz: 52 },
    { x: 118, z: -458, sx: 70, sy: 92, sz: 48 },
    { x: -32, z: -472, sx: 72, sy: 96, sz: 50 },
    { x: -175, z: -460, sx: 64, sy: 90, sz: 48 },
    { x: -292, z: -392, sx: 56, sy: 86, sz: 52 },
    { x: -316, z: -245, sx: 58, sy: 88, sz: 64 },
    { x: -298, z: -98, sx: 54, sy: 78, sz: 56 },
    { x: -236, z: 22, sx: 44, sy: 56, sz: 42 },
    // Frame the skyline behind the North Grandstands directly visible from every seat!
    { x: -112, z: -88, sx: 38, sy: 54, sz: 34 },
    { x: 128, z: -68, sx: 36, sy: 52, sz: 32 },
  ].forEach((m) => {
    const peak = m.sy > 60 ? buildMountainPeak(m.sx, m.sy, m.sz) : buildMesaButte(m.sx, m.sy, m.sz, tex);
    peak.position.set(m.x, -1.0, m.z);
    group.add(peak);
  });

  // Metal girder stadium floodlights flanking concourse overlook
  for (const fx of [-28.5, 28.5]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11.5, 0.65), metalMat);
    tower.position.set(fx, 5.75, 35.2);
    group.add(tower);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
    bulb.position.set(fx, 11.4, 34.8);
    group.add(bulb);
  }

  return { group, lobbyInteriorGroup, circles, boxes, citizens, sandMaterial: arenaSandMaterial };
}
