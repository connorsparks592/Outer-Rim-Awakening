import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  TILE_METERS,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
  projectFrontHemisphereFaceUVs,
} from './uvTiling';

function getUVRange(geo: THREE.BufferGeometry): { minU: number; maxU: number; minV: number; maxV: number } {
  const uv = geo.getAttribute('uv');
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  return { minU, maxU, minV, maxV };
}

test('applyWorldBoxUVs preserves exact texels-per-meter density across 2m and 180m slabs', () => {
  const smallWall = applyWorldBoxUVs(new THREE.BoxGeometry(4.2, 4.2, 1.0), 4.2, 4.2, 1.0, TILE_METERS.STONE_WALL);
  const largeWall = applyWorldBoxUVs(new THREE.BoxGeometry(42, 8.4, 2.0), 42, 8.4, 2.0, TILE_METERS.STONE_WALL);

  const smallRange = getUVRange(smallWall);
  const largeRange = getUVRange(largeWall);

  // Small 4.2m wall spans exactly 1 tile across width & height; 42m wall spans exactly 10 tiles
  assert.ok(Math.abs((smallRange.maxU - smallRange.minU) - 1.0) < 1e-4);
  assert.ok(Math.abs((smallRange.maxV - smallRange.minV) - 1.0) < 1e-4);
  assert.ok(Math.abs((largeRange.maxU - largeRange.minU) - 10.0) < 1e-4);
  assert.ok(Math.abs((largeRange.maxV - largeRange.minV) - 2.0) < 1e-4);
});

test('applyWorldPlaneUVs tiles canopies & road strips proportionally to dimensions', () => {
  const shortRoad = applyWorldPlaneUVs(new THREE.PlaneGeometry(7.2, 18), 7.2, 18, TILE_METERS.PAVING);
  const longRoad = applyWorldPlaneUVs(new THREE.PlaneGeometry(7.2, 90), 7.2, 90, TILE_METERS.PAVING);

  const shortR = getUVRange(shortRoad);
  const longR = getUVRange(longRoad);

  assert.ok(Math.abs((shortR.maxU - shortR.minU) - 2.0) < 1e-4);
  assert.ok(Math.abs((shortR.maxV - shortR.minV) - 5.0) < 1e-4);
  assert.ok(Math.abs((longR.maxU - longR.minU) - 2.0) < 1e-4);
  assert.ok(Math.abs((longR.maxV - longR.minV) - 25.0) < 1e-4);
});

test('applyWorldCylinderUVs scales side circumference and circular plaza cap in meters', () => {
  const radius = 7.2;
  const height = 0.28;
  const plaza = applyWorldCylinderUVs(new THREE.CylinderGeometry(radius, radius, height, 24), radius, height, TILE_METERS.PAVING);
  const r = getUVRange(plaza);
  const circumTiles = (Math.PI * 2 * radius) / TILE_METERS.PAVING;

  assert.ok(r.maxU >= circumTiles - 0.1, `Expected circumference tiles ~${circumTiles}, got ${r.maxU}`);
  assert.ok(Number.isFinite(r.minU) && Number.isFinite(r.maxV));
});

test('applyTriplanarWorldUVs assigns finite non-degenerate UVs on extruded arch geometry', () => {
  const shape = new THREE.Shape();
  shape.moveTo(-3, 0);
  shape.lineTo(3, 0);
  shape.lineTo(3, 5);
  shape.lineTo(-3, 5);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 1.8, 0, Math.PI, false);
  shape.holes.push(hole);

  const extrude = applyTriplanarWorldUVs(
    new THREE.ExtrudeGeometry(shape, { depth: 1.5, bevelEnabled: false }),
    TILE_METERS.STONE_WALL
  );
  const uv = extrude.getAttribute('uv');
  assert.ok(uv.count > 0);
  const r = getUVRange(extrude);
  assert.ok(r.maxU - r.minU > 1.2 && r.maxV - r.minV > 1.0);
});

test('projectFrontHemisphereFaceUVs keeps facial features bounded on +X hemisphere without polar wraparound', () => {
  const sphere = projectFrontHemisphereFaceUVs(new THREE.SphereGeometry(0.112, 18, 14), 0.115, 0.125);
  const pos = sphere.getAttribute('position');
  const uv = sphere.getAttribute('uv');

  let noseU = -1;
  let noseV = -1;
  let backCenterU = -1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    assert.ok(u >= 0.05 && u <= 0.95 && v >= 0.05 && v <= 0.95, `UV out of bounds: ${u},${v}`);
    if (x > 0.105 && Math.abs(y) < 0.03 && Math.abs(z) < 0.03) {
      noseU = u;
      noseV = v;
    }
    if (x < -0.105 && Math.abs(y) < 0.03) {
      backCenterU = u;
    }
  }
  assert.ok(Math.abs(noseU - 0.5) < 0.15, `Front center nose U should sit near 0.5, got ${noseU}`);
  assert.ok(Math.abs(noseV - 0.5) < 0.18, `Front center nose V should sit near 0.5, got ${noseV}`);
  assert.ok(backCenterU < 0.1 || backCenterU > 0.9, `Back of head should clamp to safe skin edge, got ${backCenterU}`);
});
