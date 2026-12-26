import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
} from './uvTiling';
import { buildGonkDroid, buildMarketStall } from './architecture';
import { animateAircraftLights, buildStarWarsAircraft } from './starWarsAircraft';
import type { BoxCollider, CircleCollider } from './wastesAndArena';

interface RovingDroid {
  group: THREE.Group;
  dome?: THREE.Object3D;
  waypoints: [number, number][];
  wpIdx: number;
  speed: number;
  pauseTimer: number;
  bobPhase: number;
  isGonk: boolean;
}

interface LowSpeeder {
  group: THREE.Group;
  axis: 'x' | 'z';
  fixedCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  speed: number;
  dir: 1 | -1;
  baseY: number;
  phase: number;
}

interface FanHandle {
  rotor: THREE.Group;
  speed: number;
}

interface SandSheet {
  mesh: THREE.Mesh;
  originX: number;
  originZ: number;
  dirX: number;
  dirZ: number;
  span: number;
  speed: number;
  phase: number;
}

export interface MosEisleyExpansion2Handle {
  dynamicExclude: THREE.Object3D[];
  batchableGroups: THREE.Group[];
  rovingDroids: RovingDroid[];
  fans: FanHandle[];
  lowSpeeders: LowSpeeder[];
  sandSheets: SandSheet[];
  heatPlanes: THREE.Mesh[];
  update: (dt: number, elapsed: number, px: number, pz: number) => void;
  hidePropsOverBoxes: (boxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>) => void;
}

function buildStratifiedMesaWall(
  w: number,
  h: number,
  d: number,
  tex: TextureLibrary,
  tint: number
): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: tint,
    vertexColors: true,
  });

  // 3 tapered sandstone strata tiers creating an authentic Tatooine mesa horizon silhouette
  const tiers = [
    { sy: 0.42, sc: 1.0, yOff: 0.21 },
    { sy: 0.34, sc: 0.82, yOff: 0.56 },
    { sy: 0.26, sc: 0.62, yOff: 0.84 },
  ];
  tiers.forEach((tr) => {
    const geo = new THREE.CylinderGeometry(
      Math.max(w, d) * 0.44 * tr.sc,
      Math.max(w, d) * 0.54 * tr.sc,
      h * tr.sy,
      8
    );
    geo.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
    applyWorldCylinderUVs(geo, Math.max(w, d) * 0.49 * tr.sc, h * tr.sy, TILE_METERS.STONE_WALL * 2.4);
    bakeVerticalAO(geo, -h * tr.sy * 0.5, h * tr.sy * 0.5, 0.58, 1.02);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = h * tr.yOff;
    mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}

function buildDistantOutskirtHomestead(tex: TextureLibrary, tint = 0xe07b34): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: tint,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.0, 2.2, 10), mat);
  base.position.y = 1.1;
  g.add(base);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.5, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mat
  );
  dome.position.y = 2.05;
  g.add(dome);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 5.6, 8), mat);
  tower.position.set(4.5, 2.8, 1.2);
  g.add(tower);
  return g;
}

function buildOverheadSkybridge(span: number, width: number, height: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
  });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x1c150f });

  const deck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(span, 1.45, width), -0.72, 0.72, 0.65, 1.04),
      span,
      1.45,
      width,
      TILE_METERS.STONE_WALL
    ),
    stoneMat
  );
  deck.position.y = height + 0.72;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  for (const sz of [-1, 1]) {
    const parapet = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(span + 0.2, 0.78, 0.34), span + 0.2, 0.78, 0.34, TILE_METERS.STONE_WALL),
      stoneMat
    );
    parapet.position.set(0, height + 1.82, sz * (width * 0.5 - 0.17));
    g.add(parapet);

    // Subtle slit windows along the enclosed bridge gallery
    const slits = Math.max(2, Math.floor(span / 2.8));
    for (let i = 0; i < slits; i++) {
      const x = -span * 0.32 + (i / Math.max(1, slits - 1)) * span * 0.64;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.12), darkMat);
      win.position.set(x, height + 0.85, sz * (width * 0.5 + 0.02));
      g.add(win);
    }
  }
  return g;
}

function buildFloodlightTower(height: number, tex: TextureLibrary, glowHex = 0xffc86b): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x454d57, shininess: 38 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.65, 6), metalMat);
  base.position.y = 0.32;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, height, 6), metalMat);
  pole.position.y = height * 0.5;
  pole.castShadow = true;
  g.add(pole);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 0.55), metalMat);
  head.position.set(0, height + 0.1, 0.25);
  head.rotation.x = 0.48;
  g.add(head);
  const lamp = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 0.3),
    new THREE.MeshBasicMaterial({ color: glowHex, side: THREE.DoubleSide })
  );
  lamp.position.set(0, height - 0.06, 0.48);
  lamp.rotation.x = 0.48;
  g.add(lamp);
  return g;
}

function buildExhaustFan(tex: TextureLibrary): { group: THREE.Group; rotor: THREE.Group } {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x3f464f, shininess: 36 });
  const housing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.16, 6, 14), frameMat);
  g.add(housing);
  const back = new THREE.Mesh(
    new THREE.CircleGeometry(0.86, 12),
    new THREE.MeshBasicMaterial({ color: 0x15171a, side: THREE.DoubleSide })
  );
  back.position.z = -0.06;
  g.add(back);

  const rotor = new THREE.Group();
  rotor.userData.dynamic = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 8), frameMat);
  hub.rotation.x = Math.PI * 0.5;
  rotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 0.05), frameMat);
    blade.rotation.z = (i / 4) * Math.PI;
    rotor.add(blade);
  }
  g.add(rotor);
  return { group: g, rotor };
}

function buildPipeRack(len: number, height: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x5c646f, shininess: 40 });
  const rustMat = new THREE.MeshPhongMaterial({ map: tex.cargoStripe, color: 0x8d5232, shininess: 18 });

  const posts = Math.max(2, Math.round(len / 4.5) + 1);
  for (let i = 0; i < posts; i++) {
    const x = -len * 0.5 + (i / (posts - 1)) * len;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, height, 0.24), metalMat);
    p.position.set(x, height * 0.5, 0);
    g.add(p);
  }
  for (const [py, r, mat] of [
    [height, 0.2, metalMat],
    [height - 0.52, 0.15, rustMat],
  ] as const) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len + 0.5, 8), mat);
    pipe.rotation.z = Math.PI * 0.5;
    pipe.position.y = py;
    g.add(pipe);
  }
  return g;
}

function buildRovingAstromech(tex: TextureLibrary, accentHex: number): { group: THREE.Group; dome: THREE.Object3D } {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  const whiteMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0xe5e1d8, shininess: 44 });
  const accentMat = new THREE.MeshPhongMaterial({ color: accentHex, shininess: 46 });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x374151, shininess: 35 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 10), whiteMat);
  body.position.y = 0.58;
  body.castShadow = true;
  g.add(body);

  const domeGroup = new THREE.Group();
  domeGroup.position.y = 0.94;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), accentMat);
  domeGroup.add(dome);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  eye.position.set(0, 0.13, 0.28);
  domeGroup.add(eye);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  led.position.set(0.11, 0.1, 0.26);
  domeGroup.add(led);
  g.add(domeGroup);

  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.2), whiteMat);
    leg.position.set(sx * 0.36, 0.44, 0);
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.34), darkMat);
    foot.position.set(sx * 0.36, 0.07, 0);
    g.add(foot);
  }
  const cFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), darkMat);
  cFoot.position.set(0, 0.06, 0.22);
  g.add(cFoot);
  addGroundContactShadow(g, tex.blobShadow, 0.55, 0.55, 0.48);
  return { group: g, dome: domeGroup };
}

function buildLowSpeederTraffic(variant: number, tex: TextureLibrary): THREE.Group {
  return buildStarWarsAircraft(variant % 2 === 0 ? 'skyhopper' : 'skyhopper', tex, 0.92);
}

function buildStoneBench(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
  });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.68), stoneMat);
  seat.position.y = 0.52;
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);
  for (const sx of [-0.88, 0.88]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.58), stoneMat);
    leg.position.set(sx, 0.23, 0);
    g.add(leg);
  }
  return g;
}

function buildSalvageTurbine(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const rustMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x7c5032, shininess: 22 });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x2c2f36, shininess: 30 });
  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 3.6, 12, 1, true), rustMat);
  cowling.rotation.z = Math.PI * 0.5;
  cowling.position.y = 1.1;
  cowling.castShadow = true;
  g.add(cowling);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 3.9, 10), darkMat);
  core.rotation.z = Math.PI * 0.5;
  core.position.y = 1.1;
  g.add(core);
  addGroundContactShadow(g, tex.blobShadow, 2.2, 1.6, 0.55);
  return g;
}

/**
 * Second expansion pass for Mos Eisley:
 * Adds stratified desert canyon/mesa horizon walls, distant outskirts, overhead skybridges,
 * denser Cantina Courtyard & bazaar stalls, industrial pipe racks, floodlight towers,
 * spinning exhaust fans, Jawa salvage piles, instanced rooftop clutter (cisterns, chimneys,
 * solar fins, pergolas), roving astromech & Gonk droids, low repulsor speeder traffic,
 * blowing sand sheets, and heat-shaze shimmer planes.
 */
export function buildMosEisleyExpansion2(
  spaceportGroup: THREE.Group,
  tex: TextureLibrary,
  spaceCircles: CircleCollider[],
  spaceBoxes: BoxCollider[]
): MosEisleyExpansion2Handle {
  const dynamicExclude: THREE.Object3D[] = [];
  const rovingDroids: RovingDroid[] = [];
  const fans: FanHandle[] = [];
  const lowSpeeders: LowSpeeder[] = [];
  const sandSheets: SandSheet[] = [];
  const heatPlanes: THREE.Mesh[] = [];

  // Keep static pass-2 groups organized and preserved during batchStaticGroup if needed
  const mesaGroup = new THREE.Group();
  mesaGroup.name = 'horizon_mesa_ring';
  spaceportGroup.add(mesaGroup);
  dynamicExclude.push(mesaGroup);
  const batchableGroups: THREE.Group[] = [mesaGroup];

  // --------------------------------------------------------------------------
  // 1. OUTER STRATIFIED MESA CLIFF RING & DISTANT OUTSKIRT HOMESTEADS
  // --------------------------------------------------------------------------
  const mesaSpots: [number, number, number, number, number, number][] = [
    // [x, z, w, h, d, tint] — framing West, East, South & far corners (North stays open to Dune Gate!)
    [-128, -32, 34, 28, 28, 0xcc6528],
    [-136, 12, 38, 34, 34, 0xb24f20],
    [-130, 62, 36, 30, 32, 0xe07b34],
    [-118, 118, 42, 32, 30, 0xcc6528],
    [-70, 140, 46, 26, 30, 0xe07b34],
    [-14, 148, 42, 34, 32, 0xb24f20],
    [48, 144, 44, 28, 30, 0xe07b34],
    [108, 126, 40, 36, 34, 0xcc6528],
    [134, 72, 36, 32, 34, 0xb24f20],
    [136, 18, 38, 35, 32, 0xe07b34],
    [126, -34, 34, 29, 28, 0xcc6528],
    [76, -68, 40, 26, 26, 0xe07b34],
    [-78, -68, 42, 27, 26, 0xb24f20],
  ];
  mesaSpots.forEach(([x, z, w, h, d, tint]) => {
    const mesa = buildStratifiedMesaWall(w, h, d, tex, tint);
    mesa.position.set(x, -1.2, z);
    mesa.rotation.y = (x * 0.03 + z * 0.02) % Math.PI;
    mesaGroup.add(mesa);
  });

  // Distant domed Tatooine outskirts & moisture farms beyond the outer city walls
  [
    [-106, 46, 0.3],
    [-104, 88, 1.4],
    [106, 36, -0.5],
    [108, 86, 2.1],
    [-46, 122, 0.8],
    [46, 122, -1.1],
  ].forEach(([ox, oz, yaw]) => {
    const farm = buildDistantOutskirtHomestead(tex, 0xe07b34);
    farm.position.set(ox, -0.2, oz);
    farm.rotation.y = yaw;
    mesaGroup.add(farm);
  });

  // --------------------------------------------------------------------------
  // 2. OVERHEAD ADOBE SKYBRIDGES SPANNING ALLEYS & SIDE LANES
  // --------------------------------------------------------------------------
  const bridgesGroup = new THREE.Group();
  bridgesGroup.name = 'mos_eisley_skybridges';
  spaceportGroup.add(bridgesGroup);
  dynamicExclude.push(bridgesGroup);
  batchableGroups.push(bridgesGroup);

  [
    // Over open Smuggler's Alley gap between NW alley houses (embeds cleanly into both walls)
    { x: -57.0, z: -9.2, span: 6.8, width: 2.8, h: 4.8, rot: Math.PI * 0.5 },
    // Over Wuher's Spice Souk side corridor (connects soukDeck to SW compound flush at y=4.2)
    { x: -34.0, z: 65.8, span: 13.2, width: 3.2, h: 4.2, rot: Math.PI * 0.5 },
  ].forEach((b) => {
    const br = buildOverheadSkybridge(b.span, b.width, b.h, tex);
    br.position.set(b.x, 0, b.z);
    br.rotation.y = b.rot;
    bridgesGroup.add(br);
  });

  // --------------------------------------------------------------------------
  // 3. CROWDED CANTINA COURTYARD, BAZAAR STALL ROWS & STONE BENCHES
  // --------------------------------------------------------------------------
  const bazaarGroup = new THREE.Group();
  bazaarGroup.name = 'mos_eisley_bazaar_extra';
  spaceportGroup.add(bazaarGroup);
  dynamicExclude.push(bazaarGroup);
  batchableGroups.push(bazaarGroup);

  // Additional market stalls tucked strictly off main road curbs & clear of all NPCs/doors/lamps
  [
    { x: -19.2, z: 29.0, yaw: 0, col: 0xa64b2a },
    { x: -27.8, z: 29.0, yaw: 0.08, col: 0x3b635c },
    { x: 25.4, z: 29.0, yaw: -0.05, col: 0xc27d38 },
    { x: -21.8, z: 41.5, yaw: Math.PI * 0.5, col: 0x7c3e26 },
    { x: -18.5, z: 86.2, yaw: 0.15, col: 0xb45309 },
    { x: 18.5, z: 86.2, yaw: -0.15, col: 0x3b635c },
    { x: -53.2, z: 54.0, yaw: Math.PI * 0.5, col: 0xc27d38 },
    { x: 52.8, z: 59.5, yaw: -Math.PI * 0.5, col: 0xa64b2a },
  ].forEach((st) => {
    const stall = buildMarketStall(tex, st.col);
    stall.position.set(st.x, 0, st.z);
    stall.rotation.y = st.yaw;
    bazaarGroup.add(stall);
    spaceCircles.push({ x: st.x, z: st.z, r: 1.35 });
  });

  // Stone benches framing Cantina Courtyard flanks, Grand Fountain Square & South Gate
  [
    { x: -8.0, z: 8.5, yaw: Math.PI * 0.5 },
    { x: 13.8, z: 6.2, yaw: -Math.PI * 0.5 },
    { x: -6.8, z: 73.2, yaw: Math.PI * 0.25 },
    { x: 6.8, z: 73.2, yaw: -Math.PI * 0.25 },
    { x: -12.5, z: 97.0, yaw: 0 },
    { x: 12.5, z: 97.0, yaw: 0 },
  ].forEach((bn) => {
    const bench = buildStoneBench(tex);
    bench.position.set(bn.x, 0, bn.z);
    bench.rotation.y = bn.yaw;
    bazaarGroup.add(bench);
    spaceCircles.push({ x: bn.x, z: bn.z, r: 0.95 });
  });

  // --------------------------------------------------------------------------
  // 4. DOCKING BAY INDUSTRIAL DEPTH: PIPE RACKS, FLOODLIGHTS, FANS & SALVAGE
  // --------------------------------------------------------------------------
  const dockGroup = new THREE.Group();
  dockGroup.name = 'mos_eisley_dock_industrial';
  spaceportGroup.add(dockGroup);
  dynamicExclude.push(dockGroup);
  batchableGroups.push(dockGroup);

  // Welded overhead pipe racks tying Docking Bays & repair aprons together (clear of roads & gantries!)
  [
    { x: 56.2, z: -5.5, len: 6.8, h: 4.5, yaw: Math.PI * 0.5 },
    { x: 68.5, z: -8.5, len: 14.0, h: 4.8, yaw: Math.PI * 0.5 },
    { x: 56.8, z: 43.2, len: 6.4, h: 4.6, yaw: Math.PI * 0.5 },
    { x: 20.8, z: 46.5, len: 6.4, h: 4.2, yaw: Math.PI * 0.5 },
  ].forEach((pr) => {
    const rack = buildPipeRack(pr.len, pr.h, tex);
    rack.position.set(pr.x, 0, pr.z);
    rack.rotation.y = pr.yaw;
    dockGroup.add(rack);
  });

  // Landing pad floodlight towers illuminating Bays 7, 94, and 95 (clear of gantries & tanks!)
  [
    { x: 35.5, z: -2.0, yaw: -2.3, col: 0xffc86b },
    { x: 51.8, z: 12.2, yaw: 2.3, col: 0x38bdf8 },
    { x: 72.5, z: -12.8, yaw: -0.7, col: 0xffc86b },
    { x: 61.5, z: 57.5, yaw: 0.7, col: 0xffc86b },
    { x: 82.0, z: 73.0, yaw: -2.4, col: 0x38bdf8 },
  ].forEach((fl) => {
    const tower = buildFloodlightTower(8.2, tex, fl.col);
    tower.position.set(fl.x, 0, fl.z);
    tower.rotation.y = fl.yaw;
    dockGroup.add(tower);
    spaceCircles.push({ x: fl.x, z: fl.z, r: 0.65 });
  });

  // Spinning industrial exhaust turbines mounted on Garrison, Bay 94 & Bay 95 flanks
  const fanAnchors: Array<{ x: number; z: number; group: THREE.Group }> = [];
  [
    { x: -14.0, y: 4.5, z: 41.0, yaw: Math.PI, spd: 3.4 },
    { x: 58.2, y: 3.8, z: -13.9, yaw: 0, spd: -2.8 },
    { x: 56.5, y: 3.6, z: 80.8, yaw: Math.PI, spd: 4.0 },
  ].forEach((fn) => {
    const fan = buildExhaustFan(tex);
    fan.group.position.set(fn.x, fn.y, fn.z);
    fan.group.rotation.y = fn.yaw;
    spaceportGroup.add(fan.group);
    dynamicExclude.push(fan.group);
    fans.push({ rotor: fan.rotor, speed: fn.spd });
    fanAnchors.push({ x: fn.x, z: fn.z, group: fan.group });
  });

  // Jawa Scrapyard salvage repulsor turbines & twisted fuselage scrap (outside Sandcrawler bounds!)
  [
    { x: -57.6, z: 12.2, yaw: 0.55 },
    { x: -79.6, z: 16.5, yaw: 1.8 },
    { x: -57.6, z: 26.8, yaw: -0.4 },
  ].forEach((sv) => {
    const turb = buildSalvageTurbine(tex);
    turb.position.set(sv.x, 0, sv.z);
    turb.rotation.y = sv.yaw;
    dockGroup.add(turb);
    spaceBoxes.push({ minX: sv.x - 1.9, maxX: sv.x + 1.9, minZ: sv.z - 1.5, maxZ: sv.z + 1.5 });
  });

  // --------------------------------------------------------------------------
  // 5. INSTANCED ROOFTOP CLUTTER: WATER CISTERNS, CHIMNEYS & SOLAR FINS
  // --------------------------------------------------------------------------
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();

  // Water cistern tanks on rooftops across all districts (matched to actual terrace/building heights!)
  const cisternSpots: [number, number, number, number][] = [
    [-37.5, 3.8, 25.0, 0.8], [-68.5, 7.6, -11.5, 1.15], [-69.5, 8.2, 50.5, 1.1],
    [-69.5, 8.8, 79.0, 1.0], [69.5, 7.4, 22.5, 1.15], [69.5, 7.8, 80.5, 1.05],
    [-37.5, 4.2, 53.2, 0.78], [-34.2, 7.6, 74.8, 1.0], [34.2, 8.0, 74.8, 1.1],
    [-11.5, 7.0, 82.8, 0.85], [11.5, 7.2, 82.8, 0.88], [-24.5, 7.6, 100.3, 1.1],
    [24.5, 7.8, 100.3, 1.0], [-57.5, 6.2, -15.5, 0.82], [-81.5, 7.0, 35.0, 0.9],
    [83.5, 7.2, -12.5, 0.92], [83.0, 7.6, 81.5, 0.95], [-57.8, 6.0, 85.0, 0.84],
  ];
  const cisternGeo = new THREE.CylinderGeometry(0.95, 1.0, 1.45, 10);
  const cisternMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    specular: 0x64748b,
    shininess: 32,
  });
  const instCisterns = new THREE.InstancedMesh(cisternGeo, cisternMat, cisternSpots.length);
  const cisternCols = [0xe07b34, 0x7c8691, 0xcc6528, 0x6b7c75];
  cisternSpots.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y + 0.72 * s, z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    instCisterns.setMatrixAt(i, dummy.matrix);
    instCisterns.setColorAt(i, cColor.setHex(cisternCols[i % cisternCols.length]));
  });
  instCisterns.instanceMatrix.needsUpdate = true;
  if (instCisterns.instanceColor) instCisterns.instanceColor.needsUpdate = true;
  instCisterns.computeBoundingSphere();
  spaceportGroup.add(instCisterns);
  dynamicExclude.push(instCisterns);

  // Rooftop angled solar collector panels / moisture vanes
  const solarSpots: [number, number, number, number][] = [
    [-26.5, 3.8, -10.5, 0.3], [-21.5, 3.8, 2.0, -0.4], [-36.5, 3.8, 24.5, 0.6],
    [37.2, 3.8, 23.5, 2.5], [-66.0, 7.6, -13.5, 0.2], [-73.0, 8.2, 48.0, 1.2],
    [-66.5, 8.8, 76.5, -0.5], [66.5, 7.4, 24.5, 2.1], [66.0, 7.8, 78.5, -1.3],
    [-31.0, 4.2, 53.5, 0.8], [31.5, 8.0, 73.2, -0.9], [-14.0, 7.0, 81.5, 0.1],
    [14.0, 7.2, 81.5, -0.2], [58.0, 6.4, -18.2, 1.8], [-58.0, 6.6, 74.0, -1.5],
  ];
  const solarGeo = new THREE.BoxGeometry(2.1, 0.12, 1.25);
  const solarMat = new THREE.MeshPhongMaterial({
    color: 0x22384f,
    specular: 0x94a3b8,
    shininess: 64,
  });
  const instSolar = new THREE.InstancedMesh(solarGeo, solarMat, solarSpots.length);
  solarSpots.forEach(([x, y, z, yaw], i) => {
    dummy.position.set(x, y + 0.26, z);
    dummy.rotation.set(0.42, yaw, 0);
    dummy.scale.setScalar(1.0);
    dummy.updateMatrix();
    instSolar.setMatrixAt(i, dummy.matrix);
  });
  instSolar.instanceMatrix.needsUpdate = true;
  instSolar.computeBoundingSphere();
  spaceportGroup.add(instSolar);
  dynamicExclude.push(instSolar);

  // Adobe rooftop chimney vents
  const chimneySpots: [number, number, number][] = [
    [-22.5, 3.8, -16.2], [-37.0, 3.8, 17.5], [33.5, 3.8, 17.2], [-36.2, 4.2, 57.5],
    [-64.5, 7.6, -8.2], [-74.0, 8.2, 54.2], [-74.2, 8.8, 82.0], [74.2, 7.4, 20.5],
    [74.0, 7.8, 83.2], [-38.0, 7.6, 76.2], [38.0, 8.0, 76.2], [-28.5, 7.6, 99.5],
    [28.5, 7.8, 99.5], [-66.5, 7.6, 99.5], [66.5, 7.8, 99.5],
  ];
  const chimneyGeo = new THREE.CylinderGeometry(0.32, 0.44, 1.55, 7);
  const chimneyMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xcc6528,
  });
  const instChimneys = new THREE.InstancedMesh(chimneyGeo, chimneyMat, chimneySpots.length);
  chimneySpots.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 0.72, z);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.scale.setScalar(0.9 + (i % 3) * 0.16);
    dummy.updateMatrix();
    instChimneys.setMatrixAt(i, dummy.matrix);
  });
  instChimneys.instanceMatrix.needsUpdate = true;
  instChimneys.computeBoundingSphere();
  spaceportGroup.add(instChimneys);
  dynamicExclude.push(instChimneys);

  // --------------------------------------------------------------------------
  // 6. ROVING AUTONOMOUS ASTROMECH & GONK POWER DROIDS
  // --------------------------------------------------------------------------
  const droidRoutes: { isGonk: boolean; accent: number; speed: number; waypoints: [number, number][] }[] = [
    { isGonk: false, accent: 0x2563eb, speed: 1.55, waypoints: [[-8.5, 18.5], [8.5, 18.5], [8.5, 29.5], [-8.5, 29.5]] },
    { isGonk: false, accent: 0xd97706, speed: 1.4, waypoints: [[48.5, 2.0], [56.5, 2.0], [56.5, 10.0], [48.5, 10.0]] },
    { isGonk: false, accent: 0x059669, speed: 1.48, waypoints: [[-54.5, 14.0], [-54.5, 26.0], [-48.5, 26.0], [-48.5, 14.0]] },
    { isGonk: true, accent: 0x64748b, speed: 0.78, waypoints: [[50.0, 62.0], [50.0, 71.0], [59.0, 71.0], [59.0, 62.0]] },
    { isGonk: true, accent: 0x64748b, speed: 0.72, waypoints: [[-6.5, 62.5], [6.5, 62.5], [6.5, 69.5], [-6.5, 69.5]] },
  ];
  droidRoutes.forEach((dr, idx) => {
    let group: THREE.Group;
    let dome: THREE.Object3D | undefined;
    if (dr.isGonk) {
      group = buildGonkDroid(tex);
      group.userData.dynamic = true;
    } else {
      const built = buildRovingAstromech(tex, dr.accent);
      group = built.group;
      dome = built.dome;
    }
    const start = dr.waypoints[0];
    group.position.set(start[0], 0, start[1]);
    spaceportGroup.add(group);
    dynamicExclude.push(group);
    rovingDroids.push({
      group,
      dome,
      waypoints: dr.waypoints,
      wpIdx: 1,
      speed: dr.speed,
      pauseTimer: idx * 0.5,
      bobPhase: idx * 1.4,
      isGonk: dr.isGonk,
    });
  });

  // --------------------------------------------------------------------------
  // 7. LOW-ALTITUDE TRAFFIC (trimmed to keep sky uncluttered; hero fleet lives in mosEisleyDetails)
  // --------------------------------------------------------------------------
  ([] as { axis: 'x' | 'z'; fixed: number; min: number; max: number; speed: number; dir: 1 | -1; y: number }[]).forEach((cfg, idx) => {
    const ship = buildLowSpeederTraffic(idx, tex);
    const startPos = cfg.min + ((idx + 1) / 5) * (cfg.max - cfg.min);
    if (cfg.axis === 'x') {
      ship.position.set(startPos, cfg.y, cfg.fixed);
      ship.rotation.y = cfg.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else {
      ship.position.set(cfg.fixed, cfg.y, startPos);
      ship.rotation.y = cfg.dir > 0 ? 0 : Math.PI;
    }
    spaceportGroup.add(ship);
    dynamicExclude.push(ship);
    lowSpeeders.push({
      group: ship,
      axis: cfg.axis,
      fixedCoord: cfg.fixed,
      pos: startPos,
      minPos: cfg.min,
      maxPos: cfg.max,
      speed: cfg.speed,
      dir: cfg.dir,
      baseY: cfg.y,
      phase: idx * 1.7,
    });
  });

  // --------------------------------------------------------------------------
  // 9. PER-FRAME UPDATE (DISTANCE-THROTTLED)
  // --------------------------------------------------------------------------
  const update = (dt: number, elapsed: number, px: number, pz: number) => {
    // Roving astromech & Gonk droids (distance visibility culling with hysteresis)
    for (const d of rovingDroids) {
      const dist = Math.hypot(d.group.position.x - px, d.group.position.z - pz);
      const show = d.group.visible ? dist <= 62 : dist <= 54;
      if (d.group.visible !== show) d.group.visible = show;
      if (!show) continue;

      if (d.pauseTimer > 0) {
        d.pauseTimer -= dt;
        if (d.dome) d.dome.rotation.y = Math.sin(elapsed * 2.2 + d.bobPhase) * 0.95;
        continue;
      }
      const target = d.waypoints[d.wpIdx];
      const dx = target[0] - d.group.position.x;
      const dz = target[1] - d.group.position.z;
      const dd = Math.hypot(dx, dz);
      if (dd < 0.38) {
        d.wpIdx = (d.wpIdx + 1) % d.waypoints.length;
        d.pauseTimer = 0.8 + (d.bobPhase % 1.4);
        continue;
      }
      const step = Math.min(dd, d.speed * dt);
      d.group.position.x += (dx / dd) * step;
      d.group.position.z += (dz / dd) * step;
      const targetYaw = Math.atan2(dx, dz);
      let dyaw = targetYaw - d.group.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      d.group.rotation.y += dyaw * Math.min(1, dt * 6);
      if (d.isGonk) {
        d.group.rotation.z = Math.sin(elapsed * 6.5 + d.bobPhase) * 0.08;
        d.group.position.y = Math.abs(Math.sin(elapsed * 6.5 + d.bobPhase)) * 0.05;
      } else if (d.dome) {
        d.dome.rotation.y = Math.sin(elapsed * 1.4 + d.bobPhase) * 0.35;
      }
    }

    // Spinning exhaust turbines (skip when distant)
    for (const f of fans) {
      const fp = f.rotor.parent?.position;
      if (fp && Math.hypot(fp.x - px, fp.z - pz) > 72) continue;
      f.rotor.rotation.z += dt * f.speed;
    }

    // T-16 Skyhopper air traffic
    for (const sk of lowSpeeders) {
      sk.pos += sk.speed * sk.dir * dt;
      if (sk.dir > 0 && sk.pos > sk.maxPos) sk.pos = sk.minPos;
      if (sk.dir < 0 && sk.pos < sk.minPos) sk.pos = sk.maxPos;
      const bobY = sk.baseY + Math.sin(elapsed * 1.4 + sk.phase) * 0.48;
      if (sk.axis === 'x') sk.group.position.set(sk.pos, bobY, sk.fixedCoord);
      else sk.group.position.set(sk.fixedCoord, bobY, sk.pos);
      sk.group.rotation.z = Math.sin(elapsed * 0.9 + sk.phase) * 0.1;
      animateAircraftLights(sk.group, elapsed, sk.phase);
    }
  };

  const hidePropsOverBoxes = (
    boxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>
  ) => {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const hideMatching = (
      mesh: THREE.InstancedMesh,
      spots: Array<readonly [number, number, number, ...number[]]>
    ) => {
      let changed = false;
      spots.forEach(([x, , z], i) => {
        const hit = boxes.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
        if (hit) {
          mesh.setMatrixAt(i, zeroMat);
          changed = true;
        }
      });
      if (changed) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    };
    hideMatching(instCisterns, cisternSpots);
    hideMatching(instSolar, solarSpots);
    hideMatching(instChimneys, chimneySpots);
    for (const fa of fanAnchors) {
      if (boxes.some((b) => fa.x >= b.minX && fa.x <= b.maxX && fa.z >= b.minZ && fa.z <= b.maxZ)) {
        fa.group.visible = false;
      }
    }
  };

  return {
    dynamicExclude,
    batchableGroups,
    rovingDroids,
    fans,
    lowSpeeders,
    sandSheets,
    heatPlanes,
    update,
    hidePropsOverBoxes,
  };
}
