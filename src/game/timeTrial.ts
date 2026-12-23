import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import type { VehicleKind } from './vehicles';
import { TILE_METERS, applyWorldBoxUVs, applyWorldCylinderUVs } from './uvTiling';

export interface TimeTrialGateDef {
  index: number;
  label: string;
  x: number;
  z: number;
  yaw: number;
  radius: number;
}

export const TIME_TRIAL_PYLON_POS = { x: -8.6, z: 29.8 };

export const TIME_TRIAL_MEDAL_TARGETS: Record<
  VehicleKind,
  { goldMs: number; silverMs: number; bronzeMs: number }
> = {
  landspeeder: {
    goldMs: 28000,
    silverMs: 35000,
    bronzeMs: 46000,
  },
  swoop: {
    goldMs: 23000,
    silverMs: 29000,
    bronzeMs: 38000,
  },
};

export const TIME_TRIAL_GATES: TimeTrialGateDef[] = [
  {
    index: 0,
    label: "Beggar's Canyon Arch",
    x: Math.sin(14 * 0.055) * 4.2,
    z: 14.0,
    yaw: 0,
    radius: 7.5,
  },
  {
    index: 1,
    label: 'North Gorge Bend',
    x: Math.sin(-28 * 0.055) * 4.2,
    z: -28.0,
    yaw: 0,
    radius: 7.5,
  },
  {
    index: 2,
    label: 'East Pass Threshold',
    x: 24.0,
    z: -46.0,
    yaw: -Math.PI * 0.42,
    radius: 8.2,
  },
  {
    index: 3,
    label: 'Krayt Ribcage Tunnel',
    x: 68.0,
    z: -25.0,
    yaw: Math.PI * 0.12,
    radius: 8.2,
  },
  {
    index: 4,
    label: 'Highland Return Cut',
    x: 32.0,
    z: -14.0,
    yaw: Math.PI * 0.5,
    radius: 8.2,
  },
  {
    index: 5,
    label: 'Moisture Basin Rim',
    x: -58.0,
    z: -28.0,
    yaw: Math.PI * 0.55,
    radius: 8.5,
  },
  {
    index: 6,
    label: 'Sandcrawler Dune Turn',
    x: -90.0,
    z: 14.0,
    yaw: -Math.PI * 0.55,
    radius: 8.5,
  },
  {
    index: 7,
    label: 'Outpost Finish Arch',
    x: -3.2,
    z: 29.0,
    yaw: 0,
    radius: 8.5,
  },
];

export type TimeTrialMedal = 'GOLD' | 'SILVER' | 'BRONZE' | 'CLEAR';

export function getMedalForTime(kind: VehicleKind, timeMs: number): TimeTrialMedal {
  const t = TIME_TRIAL_MEDAL_TARGETS[kind];
  if (timeMs <= t.goldMs) return 'GOLD';
  if (timeMs <= t.silverMs) return 'SILVER';
  if (timeMs <= t.bronzeMs) return 'BRONZE';
  return 'CLEAR';
}

export function formatRaceTimeMs(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((clamped % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export interface TimeTrialGateVisual {
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  chevronMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
}

export interface TimeTrialWorldRig {
  group: THREE.Group;
  pylonGroup: THREE.Group;
  pylonLight: THREE.PointLight;
  gates: TimeTrialGateVisual[];
}

export function buildTimeTrialTrackVisuals(
  tex: TextureLibrary,
  getHeight: (x: number, z: number) => number
): TimeTrialWorldRig {
  const group = new THREE.Group();

  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x475569,
    specular: 0x94a3b8,
    shininess: 52,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0xf59e0b,
    shininess: 35,
  });

  // 1. Starting Console Pylon beside the Outpost Trailhead
  const pylonGroup = new THREE.Group();
  const py = getHeight(TIME_TRIAL_PYLON_POS.x, TIME_TRIAL_PYLON_POS.z);
  pylonGroup.position.set(TIME_TRIAL_PYLON_POS.x, py, TIME_TRIAL_PYLON_POS.z);
  pylonGroup.rotation.y = Math.PI * 0.15;

  const plinth = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(0.65, 0.85, 0.4, 8), 0.75, 0.4, TILE_METERS.METAL),
    metalMat
  );
  plinth.position.y = 0.2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  pylonGroup.add(plinth);

  const column = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(0.58, 1.55, 0.46), 0.58, 1.55, 0.46, TILE_METERS.METAL),
    metalMat
  );
  column.position.y = 1.15;
  column.castShadow = true;
  pylonGroup.add(column);

  const holoScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.52, 0.12),
    new THREE.MeshPhongMaterial({
      map: tex.holoScreen,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
    })
  );
  holoScreen.position.set(0, 1.9, 0.14);
  holoScreen.rotation.x = -0.25;
  pylonGroup.add(holoScreen);

  const bannerCap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.3), trimMat);
  bannerCap.position.y = 2.55;
  pylonGroup.add(bannerCap);

  const holoMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })
  );
  holoMarker.position.y = 3.25;
  pylonGroup.add(holoMarker);

  const pylonLight = new THREE.PointLight(0x38bdf8, 5.5, 11, 1.6);
  pylonLight.position.set(0, 2.3, 0.4);
  pylonGroup.add(pylonLight);

  group.add(pylonGroup);

  // 2. 8 Holographic Canyon Time Trial Checkpoints
  const gates: TimeTrialGateVisual[] = [];
  for (let i = 0; i < TIME_TRIAL_GATES.length; i++) {
    const def = TIME_TRIAL_GATES[i];
    const gateGroup = new THREE.Group();
    const gy = getHeight(def.x, def.z);
    gateGroup.position.set(def.x, gy, def.z);
    gateGroup.rotation.y = def.yaw;

    const halfSpan = Math.min(7.2, def.radius * 0.85);
    [-1, 1].forEach((side) => {
      const post = new THREE.Mesh(
        applyWorldCylinderUVs(new THREE.CylinderGeometry(0.22, 0.36, 4.4, 6), 0.3, 4.4, TILE_METERS.METAL),
        metalMat
      );
      post.position.set(side * halfSpan, 2.2, 0);
      gateGroup.add(post);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.55), trimMat);
      cap.position.set(side * halfSpan, 4.45, 0);
      gateGroup.add(cap);
    });

    const ringMat = new THREE.MeshBasicMaterial({
      color: i === 7 ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.2, 8, 24), ringMat);
    ringMesh.position.set(0, 4.0, 0);
    gateGroup.add(ringMesh);

    const chevronMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.35, 4), chevronMat);
    chevron.position.set(0, 6.2, 0);
    chevron.rotation.x = Math.PI;
    gateGroup.add(chevron);

    gateGroup.visible = false;
    group.add(gateGroup);
    gates.push({ group: gateGroup, ringMat, chevronMat, ringMesh });
  }

  return { group, pylonGroup, pylonLight, gates };
}
