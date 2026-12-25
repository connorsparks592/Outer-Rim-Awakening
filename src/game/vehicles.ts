import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { applyWorldCylinderUVs, TILE_METERS } from './uvTiling';
import { createBeveledBoxGeo } from './sculptedProps';

export type VehicleKind = 'landspeeder' | 'swoop';

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  description: string;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  drag: number;
  turnSpeed: number;
  hoverHeight: number;
  boostMultiplier: number;
  boostDurationSec: number;
  boostRechargeSec: number;
  collisionRadius: number;
  bounceRestitution: number;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  landspeeder: {
    kind: 'landspeeder',
    name: 'X-34 Repulsorcraft',
    description: 'Sturdy twin-seat civilian landspeeder with three high-thrust turbine nacelles.',
    maxSpeed: 23.5,
    reverseSpeed: 7.5,
    accel: 20.0,
    drag: 3.2,
    turnSpeed: 2.35,
    hoverHeight: 0.82,
    boostMultiplier: 1.5,
    boostDurationSec: 3.5,
    boostRechargeSec: 5.0,
    collisionRadius: 1.75,
    bounceRestitution: 0.65,
  },
  swoop: {
    kind: 'swoop',
    name: 'Zephyr-G Swoop Bike',
    description: 'High-velocity stripped-down racer with forward control vanes and raw ion acceleration.',
    maxSpeed: 30.5,
    reverseSpeed: 8.5,
    accel: 28.0,
    drag: 2.8,
    turnSpeed: 3.15,
    hoverHeight: 0.95,
    boostMultiplier: 1.6,
    boostDurationSec: 2.8,
    boostRechargeSec: 4.5,
    collisionRadius: 1.35,
    bounceRestitution: 0.72,
  },
};

export interface VehiclePhysicsState {
  kind: VehicleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  boostEnergy: number; // 0 to 1
  isBoosting: boolean;
  mounted: boolean;
  collidedRecent: boolean;
}

export function createInitialVehicleState(
  kind: VehicleKind = 'landspeeder',
  x = 0,
  y = 0,
  z = 0,
  yaw = 0
): VehiclePhysicsState {
  return {
    kind,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    boostEnergy: 1.0,
    isBoosting: false,
    mounted: false,
    collidedRecent: false,
  };
}

// ============================================================================
// 3D PROCEDURAL VEHICLE MODELS
// ============================================================================

/**
 * Builds an authentic X-34 style Landspeeder composite THREE.Group
 */
export function buildLandspeederModel(tex: TextureLibrary): {
  group: THREE.Group;
  thrusterGlowLeft: THREE.PointLight;
  thrusterGlowRight: THREE.PointLight;
  thrusterGlowTop: THREE.PointLight;
  leftJetMesh: THREE.Mesh;
  rightJetMesh: THREE.Mesh;
  topJetMesh: THREE.Mesh;
} {
  const g = new THREE.Group();

  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.hunterArmor,
    color: 0xc27a4d,
    shininess: 38,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x475569,
    shininess: 48,
  });
  const darkMetalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x334155,
    shininess: 64,
  });
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.55,
    shininess: 90,
  });
  const exhaustGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Sculpted Aerodynamic Beveled Hull
  const hullGeo = createBeveledBoxGeo(2.34, 0.48, 3.84, 0.42, 0.1, 2, TILE_METERS.STONE_WALL);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 0.28;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  g.add(hullMesh);

  // Curved tapered nose hood
  const noseGeo = createBeveledBoxGeo(1.94, 0.38, 1.32, 0.48, 0.1, 2, TILE_METERS.STONE_WALL);
  const noseMesh = new THREE.Mesh(noseGeo, hullMat);
  noseMesh.position.set(0, 0.24, -2.1);
  noseMesh.castShadow = true;
  g.add(noseMesh);

  // Front Repulsor intake vent grill
  const grillGeo = new THREE.PlaneGeometry(1.48, 0.2);
  const grillMesh = new THREE.Mesh(grillGeo, new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  grillMesh.position.set(0, 0.24, -2.76);
  g.add(grillMesh);

  // Cockpit Recess / Twin Seater Well
  const cockpitGeo = createBeveledBoxGeo(1.66, 0.26, 1.72, 0.28, 0.05, 2, TILE_METERS.STONE_WALL);
  const cockpitMesh = new THREE.Mesh(cockpitGeo, darkMetalMat);
  cockpitMesh.position.set(0, 0.42, 0.1);
  g.add(cockpitMesh);

  // Left & Right Sculpted Bolstered Pilot Seats
  [-0.45, 0.45].forEach((sx) => {
    const seatGeo = createBeveledBoxGeo(0.56, 0.48, 0.54, 0.14, 0.05, 2);
    const seatMesh = new THREE.Mesh(seatGeo, darkMetalMat);
    seatMesh.position.set(sx, 0.58, 0.2);
    seatMesh.castShadow = true;
    g.add(seatMesh);

    const headrest = new THREE.Mesh(createBeveledBoxGeo(0.38, 0.22, 0.16, 0.08, 0.03, 2), darkMetalMat);
    headrest.position.set(sx, 0.9, 0.42);
    g.add(headrest);
  });

  // Curved Windscreen Canopy
  const screenGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.45, 16, 1, true, 0, Math.PI);
  const windscreen = new THREE.Mesh(screenGeo, glassMat);
  windscreen.rotation.x = Math.PI / 2;
  windscreen.rotation.z = Math.PI;
  windscreen.position.set(0, 0.65, -0.6);
  windscreen.scale.set(1.0, 0.35, 1.0);
  g.add(windscreen);

  // Dashboard & Steering Yoke
  const dash = new THREE.Mesh(createBeveledBoxGeo(1.22, 0.16, 0.32, 0.07, 0.03, 2), darkMetalMat);
  dash.position.set(0, 0.58, -0.62);
  g.add(dash);

  // Three Turbine Jet Nacelles (Left Pod, Right Pod, Top Pod)
  const jetGeo = applyWorldCylinderUVs(new THREE.CylinderGeometry(0.32, 0.34, 2.1, 14), 0.33, 2.1, TILE_METERS.METAL);

  // Left Nacelle
  const leftNacelle = new THREE.Mesh(jetGeo, trimMat);
  leftNacelle.rotation.x = Math.PI / 2;
  leftNacelle.position.set(-1.32, 0.42, 0.3);
  leftNacelle.castShadow = true;
  g.add(leftNacelle);

  const leftPylon = new THREE.Mesh(createBeveledBoxGeo(0.38, 0.12, 0.82, 0.06, 0.025, 2), darkMetalMat);
  leftPylon.position.set(-1.05, 0.38, 0.3);
  g.add(leftPylon);

  const leftJetMesh = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), exhaustGlowMat);
  leftJetMesh.position.set(-1.32, 0.42, 1.36);
  g.add(leftJetMesh);

  // Right Nacelle
  const rightNacelle = new THREE.Mesh(jetGeo, trimMat);
  rightNacelle.rotation.x = Math.PI / 2;
  rightNacelle.position.set(1.32, 0.42, 0.3);
  rightNacelle.castShadow = true;
  g.add(rightNacelle);

  const rightPylon = new THREE.Mesh(createBeveledBoxGeo(0.38, 0.12, 0.82, 0.06, 0.025, 2), darkMetalMat);
  rightPylon.position.set(1.05, 0.38, 0.3);
  g.add(rightPylon);

  const rightJetMesh = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), exhaustGlowMat);
  rightJetMesh.position.set(1.32, 0.42, 1.36);
  g.add(rightJetMesh);

  // Top Center Nacelle
  const topNacelle = new THREE.Mesh(jetGeo, trimMat);
  topNacelle.rotation.x = Math.PI / 2;
  topNacelle.position.set(0, 0.98, 1.0);
  topNacelle.castShadow = true;
  g.add(topNacelle);

  const topPylon = new THREE.Mesh(createBeveledBoxGeo(0.16, 0.46, 0.92, 0.05, 0.025, 2), darkMetalMat);
  topPylon.position.set(0, 0.68, 1.0);
  g.add(topPylon);

  const topJetMesh = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), exhaustGlowMat);
  topJetMesh.position.set(0, 0.98, 2.06);
  g.add(topJetMesh);

  // Real-time blue thruster point lights
  const thrusterGlowLeft = new THREE.PointLight(0x38bdf8, 2.5, 6, 2.0);
  thrusterGlowLeft.position.set(-1.32, 0.42, 1.7);
  g.add(thrusterGlowLeft);

  const thrusterGlowRight = new THREE.PointLight(0x38bdf8, 2.5, 6, 2.0);
  thrusterGlowRight.position.set(1.32, 0.42, 1.7);
  g.add(thrusterGlowRight);

  const thrusterGlowTop = new THREE.PointLight(0x38bdf8, 2.5, 6, 2.0);
  thrusterGlowTop.position.set(0, 0.98, 2.3);
  g.add(thrusterGlowTop);

  // Soft contact blob shadow beneath speeder
  const shadowGeo = new THREE.PlaneGeometry(2.8, 4.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMesh = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: tex.blobShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  shadowMesh.position.y = -0.55;
  g.add(shadowMesh);

  return {
    group: g,
    thrusterGlowLeft,
    thrusterGlowRight,
    thrusterGlowTop,
    leftJetMesh,
    rightJetMesh,
    topJetMesh,
  };
}

/**
 * Builds an authentic Swoop Bike composite THREE.Group
 */
export function buildSwoopBikeModel(tex: TextureLibrary): {
  group: THREE.Group;
  thrusterGlow: THREE.PointLight;
  jetMesh: THREE.Mesh;
} {
  const g = new THREE.Group();

  const chromeMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x94a3b8,
    shininess: 72,
  });
  const engineMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x334155,
    shininess: 55,
  });
  const paintMat = new THREE.MeshPhongMaterial({
    map: tex.hunterArmor,
    color: 0xd97706, // Amber gold racing stripe
    shininess: 45,
  });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 30 });
  const exhaustGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  // Sculpted Narrow Aerodynamic Fuselage Chassis
  const chassisGeo = createBeveledBoxGeo(0.74, 0.44, 2.64, 0.24, 0.08, 2, TILE_METERS.METAL);
  const chassis = new THREE.Mesh(chassisGeo, paintMat);
  chassis.position.y = 0.38;
  chassis.castShadow = true;
  g.add(chassis);

  // Front Extended Outrigger Vane Struts (twin sleek tubes)
  [-0.32, 0.32].forEach((sx) => {
    const strutGeo = applyWorldCylinderUVs(new THREE.CylinderGeometry(0.048, 0.048, 2.2, 8), 0.048, 2.2, TILE_METERS.METAL);
    const strut = new THREE.Mesh(strutGeo, chromeMat);
    strut.rotation.x = Math.PI / 2;
    strut.position.set(sx, 0.32, -2.1);
    strut.castShadow = true;
    g.add(strut);
  });

  // Front Aerodynamic Cross Vane / Stabilizer
  const frontWing = new THREE.Mesh(createBeveledBoxGeo(1.52, 0.07, 0.44, 0.08, 0.02, 2), chromeMat);
  frontWing.position.set(0, 0.34, -3.15);
  frontWing.castShadow = true;
  g.add(frontWing);

  // Front Vertical Steering Fins
  [-0.7, 0.7].forEach((fx) => {
    const fin = new THREE.Mesh(createBeveledBoxGeo(0.05, 0.42, 0.36, 0.02, 0.012, 1), paintMat);
    fin.position.set(fx, 0.46, -3.15);
    g.add(fin);
  });

  // Sculpted Bolstered Saddle
  const saddle = new THREE.Mesh(createBeveledBoxGeo(0.5, 0.16, 0.84, 0.16, 0.04, 2), darkMat);
  saddle.position.set(0, 0.62, 0.2);
  g.add(saddle);

  const handlebars = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 6), chromeMat);
  handlebars.rotation.z = Math.PI / 2;
  handlebars.position.set(0, 0.82, -0.4);
  g.add(handlebars);

  // Big Heavy Rear Ion Engine Turbine
  const engineGeo = applyWorldCylinderUVs(new THREE.CylinderGeometry(0.38, 0.42, 1.6, 12), 0.4, 1.6, TILE_METERS.METAL);
  const engine = new THREE.Mesh(engineGeo, engineMat);
  engine.rotation.x = Math.PI / 2;
  engine.position.set(0, 0.42, 1.35);
  engine.castShadow = true;
  g.add(engine);

  // Engine Exhaust Bell
  const jetMesh = new THREE.Mesh(new THREE.CircleGeometry(0.36, 10), exhaustGlowMat);
  jetMesh.position.set(0, 0.42, 2.16);
  g.add(jetMesh);

  // Point light for engine glow
  const thrusterGlow = new THREE.PointLight(0xf59e0b, 3.2, 7, 2.0);
  thrusterGlow.position.set(0, 0.42, 2.5);
  g.add(thrusterGlow);

  // Contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.6, 5.0);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMesh = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: tex.blobShadow,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );
  shadowMesh.position.y = -0.65;
  g.add(shadowMesh);

  return {
    group: g,
    thrusterGlow,
    jetMesh,
  };
}

// ============================================================================
// VEHICLE RENTAL / GARAGE OUTPOST PAD
// ============================================================================

export function buildSpeederGaragePad(
  tex: TextureLibrary,
  opts?: { beaconHex?: number }
): {
  group: THREE.Group;
  terminalMesh: THREE.Mesh;
} {
  const g = new THREE.Group();
  const beaconHex = opts?.beaconHex ?? 0x38bdf8;

  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.desertSand,
    color: 0x948270,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x475569,
    shininess: 45,
  });

  // Raised hexagonal stone docking platform
  const padGeo = applyWorldCylinderUVs(new THREE.CylinderGeometry(4.8, 5.2, 0.35, 6), 5.0, 0.35, TILE_METERS.STONE_WALL);
  const pad = new THREE.Mesh(padGeo, stoneMat);
  pad.position.y = 0.175;
  pad.receiveShadow = true;
  g.add(pad);

  // Yellow landing target cross lines
  const cross1 = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 6.5), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  cross1.rotation.x = -Math.PI / 2;
  cross1.position.y = 0.36;
  g.add(cross1);

  const cross2 = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 0.35), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  cross2.rotation.x = -Math.PI / 2;
  cross2.position.y = 0.36;
  g.add(cross2);

  // Outer Perimeter Warning Beacon Pylons
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const px = Math.cos(angle) * 4.7;
    const pz = Math.sin(angle) * 4.7;

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.85, 6), metalMat);
    pylon.position.set(px, 0.6, pz);
    pylon.castShadow = true;
    g.add(pylon);

    const light = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), new THREE.MeshBasicMaterial({ color: beaconHex }));
    light.position.set(px, 1.05, pz);
    g.add(light);
  }

  // Interactive Beveled Rental Console Terminal (front-left edge)
  const terminalGeo = createBeveledBoxGeo(0.86, 1.25, 0.56, 0.1, 0.04, 2, TILE_METERS.METAL);
  const terminalMesh = new THREE.Mesh(terminalGeo, metalMat);
  terminalMesh.position.set(-3.2, 0.8, -2.4);
  terminalMesh.rotation.y = Math.PI * 0.25;
  terminalMesh.castShadow = true;
  g.add(terminalMesh);

  // Aurebesh glowing terminal display
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.65, 0.42),
    new THREE.MeshBasicMaterial({
      map: tex.aurebeshSignCyan,
    })
  );
  screen.position.set(-3.05, 1.15, -2.25);
  screen.rotation.y = -Math.PI * 0.75;
  g.add(screen);

  // Display parked Landspeeder on pad (visual cue)
  const displayLandspeeder = buildLandspeederModel(tex);
  displayLandspeeder.group.position.set(0.6, 0.4, 0.2);
  displayLandspeeder.group.rotation.y = Math.PI * 0.15;
  displayLandspeeder.group.scale.setScalar(0.9);
  g.add(displayLandspeeder.group);

  return { group: g, terminalMesh };
}

// ============================================================================
// REALISTIC INERTIA & HOVER SUSPENSION STEPPER
// ============================================================================

export interface VehicleStepInputs {
  forward: number; // -1 to 1 (throttle/brake)
  turn: number; // -1 to 1 (steer left/right)
  boost: boolean; // afterburner
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  inputs: VehicleStepInputs,
  dt: number,
  getTerrainHeight: (x: number, z: number) => number,
  checkColliders: (x: number, z: number, radius: number) => { hit: boolean; normalX: number; normalZ: number } | null
): void {
  const spec = VEHICLE_SPECS[state.kind];
  const dtClamped = Math.min(0.08, Math.max(0.001, dt));

  // 1. Boost energy management
  if (inputs.boost && state.boostEnergy > 0.05 && inputs.forward > 0.1) {
    state.isBoosting = true;
    state.boostEnergy = Math.max(0, state.boostEnergy - dtClamped / spec.boostDurationSec);
  } else {
    state.isBoosting = false;
    state.boostEnergy = Math.min(1.0, state.boostEnergy + dtClamped / spec.boostRechargeSec);
  }

  // 2. Turning & Angular Drag
  const speedRatio = Math.min(1.0, Math.abs(state.speed) / spec.maxSpeed);
  const effectiveTurnSpeed = spec.turnSpeed * (0.35 + 0.65 * (1.0 - speedRatio * 0.35));
  if (Math.abs(inputs.turn) > 0.01) {
    state.yaw -= inputs.turn * effectiveTurnSpeed * dtClamped;
  }

  // Banking roll effect into turns
  const targetRoll = -inputs.turn * speedRatio * (state.kind === 'swoop' ? 0.38 : 0.22);
  state.roll = THREE.MathUtils.damp(state.roll, targetRoll, 7.5, dtClamped);

  // 3. Thrust & Acceleration
  const maxSpd = (inputs.forward >= 0 ? spec.maxSpeed : spec.reverseSpeed) * (state.isBoosting ? spec.boostMultiplier : 1.0);
  const accelRate = spec.accel * (state.isBoosting ? 1.6 : 1.0);

  // Forward unit vector in world space: Note in our system -Z is forward at yaw=0
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);

  // Apply throttle acceleration
  if (Math.abs(inputs.forward) > 0.05) {
    const thrust = inputs.forward * accelRate * dtClamped;
    state.vx += fwdX * thrust;
    state.vz += fwdZ * thrust;
  }

  // Apply air / sand drag friction (allows realistic drifting inertia!)
  const dragFactor = Math.max(0, 1.0 - spec.drag * dtClamped);
  state.vx *= dragFactor;
  state.vz *= dragFactor;

  // Cap top velocity
  const currentSpeedSq = state.vx * state.vx + state.vz * state.vz;
  if (currentSpeedSq > maxSpd * maxSpd) {
    const scale = maxSpd / Math.sqrt(currentSpeedSq);
    state.vx *= scale;
    state.vz *= scale;
  }
  state.speed = Math.sqrt(state.vx * state.vx + state.vz * state.vz);

  // 4. Proposed new position
  let newX = state.x + state.vx * dtClamped;
  let newZ = state.z + state.vz * dtClamped;

  // 5. Collision detection & elastic bounce reflection
  state.collidedRecent = false;
  const col = checkColliders(newX, newZ, spec.collisionRadius);
  if (col && col.hit) {
    state.collidedRecent = true;

    // Dot product between velocity and surface normal
    const dot = state.vx * col.normalX + state.vz * col.normalZ;

    if (dot < 0) {
      // Elastic bounce: reflect velocity vector
      const restitution = spec.bounceRestitution;
      state.vx = (state.vx - (1.0 + restitution) * dot * col.normalX) * 0.85;
      state.vz = (state.vz - (1.0 + restitution) * dot * col.normalZ) * 0.85;

      // Displace position outside collider
      newX = state.x + col.normalX * 0.25;
      newZ = state.z + col.normalZ * 0.25;
    }
  }

  state.x = newX;
  state.z = newZ;

  // 6. Hover Suspension Physics
  const groundY = getTerrainHeight(state.x, state.z);
  const targetHoverY = groundY + spec.hoverHeight;

  // Spring-damper force for floating suspension
  const displacement = targetHoverY - state.y;
  const springForce = displacement * 18.0;
  const dampingForce = state.vy * 6.5;
  const netForceY = springForce - dampingForce;

  state.vy += netForceY * dtClamped;
  state.y += state.vy * dtClamped;

  // Prevent digging underneath terrain
  if (state.y < groundY + 0.25) {
    state.y = groundY + 0.25;
    state.vy = Math.max(0, state.vy);
  }

  // 7. Terrain Pitch Adaptation (reading ground ahead vs behind)
  const probeDist = 1.8;
  const frontY = getTerrainHeight(state.x + fwdX * probeDist, state.z + fwdZ * probeDist);
  const backY = getTerrainHeight(state.x - fwdX * probeDist, state.z - fwdZ * probeDist);
  const targetPitch = Math.atan2(frontY - backY, probeDist * 2.0);
  state.pitch = THREE.MathUtils.damp(state.pitch, targetPitch, 8.0, dtClamped);
}
