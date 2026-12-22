import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

function installMockDomCanvas() {
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    roundRect: noop,
    fillText: noop,
    createLinearGradient: grad,
    createRadialGradient: grad,
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    putImageData: noop,
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => ctx,
    }),
  };
}

function makeMockTextureLibrary() {
  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  return {
    blasterGlow: dummyTex,
    blobShadow: dummyTex,
    tapestryBanner: dummyTex,
    barkNormal: dummyTex,
    metalPlating: dummyTex,
    metalPlatingMetalness: dummyTex,
    metalPlatingNormal: dummyTex,
    metalPlatingRoughness: dummyTex,
  } as unknown as Parameters<typeof import('./actors').buildClassPlayerModel>[1];
}

test('all playable classes build valid articulated rigs with visible base torso, joints, and fitted poncho', async () => {
  installMockDomCanvas();
  const { buildClassPlayerModel, buildCitizenNPC, validateCharacterRig } = await import('./actors');
  const tex = makeMockTextureLibrary();

  for (const classId of ['bounty_hunter', 'smuggler', 'heavy_trooper', 'shadow_scout'] as const) {
    const rig = buildClassPlayerModel(classId, tex);
    const report = validateCharacterRig(classId, rig);
    assert.equal(report.ok, true, `${classId} failed validateCharacterRig`);
    assert.equal(report.hiddenCount, 0, `${classId} has hidden meshes`);
    assert.equal(report.hasElbows, true, `${classId} missing elbow pivots`);
    assert.equal(report.hasKnees, true, `${classId} missing knee pivots`);

    const names = new Set<string>();
    rig.group.traverse((obj) => {
      if (obj.name) names.add(obj.name);
    });
    for (const req of [
      'torso',
      'torsoMesh',
      'belt',
      'belt_buckle',
      'head',
      'shoulderPivotL',
      'shoulderPivotR',
      'elbowPivotL',
      'elbowPivotR',
      'hipPivotL',
      'hipPivotR',
      'kneePivotL',
      'kneePivotR',
    ]) {
      assert.ok(names.has(req), `${classId} missing required joint/part "${req}"`);
    }
  }

  // Smuggler wears a poncho: verify fitted yoke/tabards instead of wide flared cone (> 0.28m radius)
  const smuggler = buildClassPlayerModel('smuggler', tex);
  const ponchoObj = smuggler.group.getObjectByName('poncho');
  assert.ok(ponchoObj, 'smuggler should include fitted poncho group');
  const ponchoBox = new THREE.Box3().setFromObject(ponchoObj);
  const ponchoSize = new THREE.Vector3();
  ponchoBox.getSize(ponchoSize);
  assert.ok(ponchoSize.x < 0.52, `Poncho width (${ponchoSize.x.toFixed(2)}m) should hug shoulders rather than flare wide`);

  // Verify head mesh proportions & bounded front-hemisphere facial UVs
  const smugglerHead = smuggler.group.getObjectByName('headMesh') as THREE.Mesh | undefined;
  assert.ok(smugglerHead && smugglerHead.geometry, 'smuggler should have sculpted headMesh');
  const headBox = new THREE.Box3().setFromBufferAttribute(
    smugglerHead.geometry.getAttribute('position') as THREE.BufferAttribute
  );
  const headSize = new THREE.Vector3();
  headBox.getSize(headSize);
  assert.ok(headSize.y / headSize.x <= 1.15, `Skull height/width ratio too stretched: ${(headSize.y / headSize.x).toFixed(2)}`);

  const lady = buildCitizenNPC(tex, 'lady_teal');
  const ladyHead = lady.group.getObjectByName('headMesh') as THREE.Mesh | undefined;
  assert.ok(ladyHead && ladyHead.geometry, 'citizen_lady should have sculpted headMesh');
  const uv = ladyHead.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    assert.ok(u >= 0.05 && u <= 0.95 && v >= 0.05 && v <= 0.95, `Face UV out of bounds: ${u},${v}`);
  }
});
