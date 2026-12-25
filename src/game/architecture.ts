import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
} from './uvTiling';
import {
  createBeveledBoxGeo,
  createBrassLanternGeo,
  createDrapedAwningGeo,
  createTurnedPostGeo,
} from './sculptedProps';

function makeSandstoneMat(tex: TextureLibrary, tint = 0xf29f54) {
  return new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: tint,
    vertexColors: true,
  });
}

function makeMetalMat(tex: TextureLibrary, tint = 0x8d887e, roughness = 0.42, metalness = 0.78) {
  return new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: tint,
    specular: metalness > 0.6 ? 0x94a3b8 : 0x5c554c,
    shininess: Math.round(Math.max(12, Math.min(72, (1 - roughness) * 68))),
  });
}

function createArchFrameGeometry(
  bayW: number,
  bayH: number,
  depth: number,
  archW: number,
  archH: number
): THREE.BufferGeometry {
  const hw = bayW / 2;
  const ahw = archW / 2;
  const straightH = Math.max(0.2, archH - ahw);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-ahw, 0);
  shape.lineTo(-ahw, straightH);
  shape.absarc(0, straightH, ahw, Math.PI, 0, true);
  shape.lineTo(ahw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, bayH);
  shape.lineTo(-hw, bayH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth / 2);
  applyTriplanarWorldUVs(geo, TILE_METERS.STONE_WALL);
  return bakeVerticalAO(geo, 0, bayH, 0.62, 1.05);
}

/**
 * Composite weathered Outer Rim exterior blast door (local front faces +Z, bottom pivot at y = 0).
 * Replaces flat un-textured planes and raw slab boxes with proper world-UV PBR metal panels,
 * beveled durasteel frame, twin armored leaves, bronze ribs, seam glow, and access keypad.
 */
export function buildExteriorBlastDoor(
  width: number,
  height: number,
  tex: TextureLibrary,
  opts?: {
    leafTint?: number;
    frameTint?: number;
    trimTint?: number;
    seamColor?: number;
    keypadColor?: number;
    showKeypad?: boolean;
    ribs?: number;
  }
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'exterior_blast_door';

  const frameMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: opts?.frameTint ?? 0x4f5864,
    specular: 0x64748b,
    shininess: 32,
  });
  const leafMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: opts?.leafTint ?? 0x737d89,
    specular: 0x85909d,
    shininess: 38,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: opts?.trimTint ?? 0xb88d4f,
    specular: 0xd4aa6a,
    shininess: 54,
  });
  const backingMat = new THREE.MeshBasicMaterial({ color: 0x0b0907 });

  const frameW = Math.min(0.42, Math.max(0.24, width * 0.1));
  const frameH = Math.min(0.4, Math.max(0.24, height * 0.08));
  const frameD = 0.46;
  const innerW = Math.max(0.8, width - frameW * 0.4);
  const innerH = Math.max(1.2, height - frameH * 0.4);

  // Dark backing slab behind leaves so no bright wall/cylinder bleeds through the seam
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(innerW + 0.12, innerH + 0.08, 0.12),
    backingMat
  );
  backing.position.set(0, innerH * 0.5, 0.06);
  g.add(backing);

  // Beveled perimeter frame posts, header & threshold plate
  const postGeo = applyWorldBoxUVs(
    new THREE.BoxGeometry(frameW, height + frameH * 0.3, frameD),
    frameW,
    height + frameH * 0.3,
    frameD,
    TILE_METERS.METAL
  );
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(sx * (width * 0.5 + frameW * 0.25), (height + frameH * 0.3) * 0.5, frameD * 0.5);
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);
  }

  const headerW = width + frameW * 1.6;
  const header = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(headerW, frameH, frameD + 0.08), headerW, frameH, frameD + 0.08, TILE_METERS.METAL),
    frameMat
  );
  header.position.set(0, height + frameH * 0.25, (frameD + 0.08) * 0.5);
  header.castShadow = true;
  header.receiveShadow = true;
  g.add(header);

  const headerTrim = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(innerW + 0.3, 0.1, frameD + 0.14), innerW + 0.3, 0.1, frameD + 0.14, TILE_METERS.METAL),
    trimMat
  );
  headerTrim.position.set(0, height - 0.02, (frameD + 0.14) * 0.5);
  g.add(headerTrim);

  const sill = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(width + frameW * 1.3, 0.14, frameD + 0.16), width + frameW * 1.3, 0.14, frameD + 0.16, TILE_METERS.METAL),
    frameMat
  );
  sill.position.set(0, 0.07, (frameD + 0.16) * 0.5);
  sill.receiveShadow = true;
  g.add(sill);

  // Twin armored blast door leaves with central seam, ribs & vertical armor straps
  const seamGap = Math.max(0.06, Math.min(0.14, width * 0.025));
  const leafW = (innerW - seamGap) * 0.5;
  const leafH = innerH - 0.12;
  const leafGeo = applyWorldBoxUVs(
    new THREE.BoxGeometry(leafW, leafH, 0.18),
    leafW,
    leafH,
    0.18,
    TILE_METERS.METAL
  );
  const ribCount = opts?.ribs ?? 3;
  const ribGeo = applyWorldBoxUVs(
    new THREE.BoxGeometry(leafW * 0.88, Math.max(0.12, leafH * 0.045), 0.24),
    leafW * 0.88,
    Math.max(0.12, leafH * 0.045),
    0.24,
    TILE_METERS.METAL
  );
  const kickGeo = applyWorldBoxUVs(
    new THREE.BoxGeometry(leafW * 0.92, Math.max(0.28, leafH * 0.14), 0.22),
    leafW * 0.92,
    Math.max(0.28, leafH * 0.14),
    0.22,
    TILE_METERS.METAL
  );

  for (const sx of [-1, 1]) {
    const lx = sx * (leafW * 0.5 + seamGap * 0.5);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(lx, 0.14 + leafH * 0.5, 0.2);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    g.add(leaf);

    const kick = new THREE.Mesh(kickGeo, frameMat);
    kick.position.set(lx, 0.14 + Math.max(0.28, leafH * 0.14) * 0.52, 0.21);
    g.add(kick);

    for (let r = 0; r < ribCount; r++) {
      const ry = 0.14 + leafH * (0.28 + (r / Math.max(1, ribCount - 1)) * 0.54);
      const rib = new THREE.Mesh(ribGeo, trimMat);
      rib.position.set(lx, ry, 0.22);
      g.add(rib);
    }

    // Center-edge locking chevron bar
    const strap = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(0.12, leafH * 0.92, 0.25), 0.12, leafH * 0.92, 0.25, TILE_METERS.METAL),
      frameMat
    );
    strap.position.set(sx * (seamGap * 0.5 + 0.08), 0.14 + leafH * 0.5, 0.22);
    g.add(strap);
  }

  // Subtle glowing seam strip between the twin blast door leaves
  if (opts?.seamColor !== undefined) {
    const seamGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(seamGap * 0.85, leafH - 0.08),
      new THREE.MeshBasicMaterial({
        color: opts.seamColor,
        transparent: true,
        opacity: 0.72,
      })
    );
    seamGlow.position.set(0, 0.14 + leafH * 0.5, 0.16);
    g.add(seamGlow);
  }

  // Side access keypad with glowing status indicator
  if (opts?.showKeypad !== false) {
    const kpX = width * 0.5 + frameW * 0.36;
    const kp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.14), frameMat);
    kp.position.set(kpX, Math.min(1.48, height * 0.42), frameD + 0.06);
    g.add(kp);
    const kpLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.1, 0.04),
      new THREE.MeshBasicMaterial({ color: opts?.keypadColor ?? 0x38bdf8 })
    );
    kpLed.position.set(kpX, Math.min(1.58, height * 0.45), frameD + 0.13);
    g.add(kpLed);
  }

  return g;
}

/**
 * Mos Eisley Sun-Baked Adobe Parapet & Carved Sandstone Railing
 */
export function buildBalustradeRun(
  length: number,
  tex: TextureLibrary,
  stoneTint = 0xe07b34
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, stoneTint);
  const pipeMat = makeMetalMat(tex, 0x5c5349);

  const plinthGeo = applyWorldBoxUVs(
    bakeVerticalAO(new THREE.BoxGeometry(length, 0.42, 0.48), -0.21, 0.21, 0.58, 0.98),
    length,
    0.42,
    0.48,
    TILE_METERS.STONE_WALL
  );
  const plinth = new THREE.Mesh(plinthGeo, stoneMat);
  plinth.position.y = 0.21;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const railGeo = applyWorldBoxUVs(
    bakeVerticalAO(new THREE.BoxGeometry(length + 0.1, 0.16, 0.5), -0.08, 0.08, 0.82, 1.06),
    length + 0.1,
    0.16,
    0.5,
    TILE_METERS.STONE_WALL
  );
  const rail = new THREE.Mesh(railGeo, stoneMat);
  rail.position.y = 1.04;
  rail.castShadow = true;
  g.add(rail);

  // Horizontal durasteel pipe bars inside parapet gaps
  for (const py of [0.58, 0.8]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, length, 6), pipeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = py;
    g.add(bar);
  }

  // Squat tapered Tatooine sandstone piers
  const pierCount = Math.max(2, Math.round(length / 3.4) + 1);
  const pierGeo = applyWorldCylinderUVs(
    bakeVerticalAO(new THREE.CylinderGeometry(0.24, 0.34, 1.24, 4), -0.62, 0.62, 0.58, 1.04),
    0.29,
    1.24,
    TILE_METERS.STONE_WALL
  );
  for (let i = 0; i < pierCount; i++) {
    const px = -length / 2 + (i / (pierCount - 1)) * length;
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.rotation.y = Math.PI / 4;
    pier.position.set(px, 0.62, 0);
    pier.castShadow = true;
    g.add(pier);
  }

  return g;
}

/**
 * Weathered Sandstone Stairway ascending onto Rooftop Terraces
 */
export function buildStoneStaircase(
  width: number,
  height: number,
  runLength: number,
  steps: number,
  tex: TextureLibrary
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, 0xe07b34);
  const stepH = height / steps;
  const stepD = runLength / steps;

  for (let i = 0; i < steps; i++) {
    const curH = stepH * (i + 1);
    const geo = applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(width, curH, stepD + 0.04), -curH / 2, curH / 2, 0.58, 1.05),
      width,
      curH,
      stepD + 0.04,
      TILE_METERS.STONE_WALL
    );
    const step = new THREE.Mesh(geo, stoneMat);
    step.position.set(0, curH / 2, -runLength / 2 + (i + 0.5) * stepD);
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }

  const slopeAngle = Math.atan2(height, runLength);
  const diagLen = Math.hypot(runLength, height);
  for (const side of [-1, 1]) {
    const stringer = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(0.45, 0.85, diagLen), -0.42, 0.42, 0.6, 1.04),
        0.45,
        0.85,
        diagLen,
        TILE_METERS.STONE_WALL
      ),
      stoneMat
    );
    stringer.position.set(side * (width / 2 + 0.22), height / 2 + 0.35, 0);
    stringer.rotation.x = -slopeAngle;
    stringer.castShadow = true;
    g.add(stringer);
  }

  return g;
}

export function buildHangingVines(width: number, height: number, tex: TextureLibrary): THREE.Mesh {
  const geo = bakeVerticalAO(new THREE.PlaneGeometry(width, height, 4, 4), -height / 2, height / 2, 0.62, 1.05, 0xe8edd0, 0.06);
  const mat = new THREE.MeshLambertMaterial({
    map: tex.hangingVines,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Authentic Mos Eisley Domed Mud-Plaster Compound Building:
 * Tapered sun-baked adobe block, bulbous mud-plaster domes, rounded corner buttresses,
 * recessed sandstone arches with vented iron grates, external copper/steel moisture pipes,
 * striped canvas window awnings, and parapet rooftop terrace.
 */
export function buildArcadeBuilding(
  w: number,
  h: number,
  d: number,
  tex: TextureLibrary,
  opts?: {
    wallTint?: number;
    roofTint?: number;
    hasBanners?: boolean;
    domeCount?: number;
  }
): THREE.Group {
  const g = new THREE.Group();
  const wallTint = opts?.wallTint ?? 0xe07b34;
  const wallMat = makeSandstoneMat(tex, wallTint);
  const trimMat = makeSandstoneMat(tex, 0xf29f54);
  const pipeMat = makeMetalMat(tex, 0x62584d);
  const awningMat = new THREE.MeshLambertMaterial({
    map: tex.tarpStriped,
    color: 0xf29f54,
    side: THREE.DoubleSide,
  });
  const winMat = new THREE.MeshPhongMaterial({
    map: tex.stainedLatticeWindow,
    emissiveMap: tex.stainedLatticeEmissive,
    emissive: 0xffaa44,
    emissiveIntensity: 0.85,
    shininess: 48,
  });

  // Main mud-plaster compound block with world-space proportional sandstone UVs
  const bodyGeo = applyWorldBoxUVs(
    bakeVerticalAO(new THREE.BoxGeometry(w, h, d), -h / 2, h / 2, 0.56, 1.04),
    w,
    h,
    d,
    TILE_METERS.STONE_WALL
  );
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Thick sand-drifted base foundation collar
  const plinthGeo = applyWorldBoxUVs(
    bakeVerticalAO(new THREE.BoxGeometry(w + 0.5, 0.72, d + 0.5), -0.36, 0.36, 0.52, 0.96),
    w + 0.5,
    0.72,
    d + 0.5,
    TILE_METERS.STONE_WALL
  );
  const plinth = new THREE.Mesh(plinthGeo, trimMat);
  plinth.position.y = 0.36;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Rounded Adobe Corner Buttresses (classic Tatooine thick mud-brick silhouette)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const buttress = new THREE.Mesh(
        applyWorldCylinderUVs(
          bakeVerticalAO(new THREE.CylinderGeometry(0.45, 0.68, h, 8), -h / 2, h / 2, 0.56, 1.04),
          0.56,
          h,
          TILE_METERS.STONE_WALL
        ),
        trimMat
      );
      buttress.position.set(sx * (w / 2), h / 2, sz * (d / 2));
      buttress.castShadow = true;
      g.add(buttress);
    }
  }

  // Stepped Rooftop Parapet Rim (flat Tatooine rooftop!)
  const rimH = 0.55;
  const parapetTop = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(w + 0.32, rimH, d + 0.32), -rimH / 2, rimH / 2, 0.78, 1.06),
      w + 0.32,
      rimH,
      d + 0.32,
      TILE_METERS.STONE_WALL
    ),
    trimMat
  );
  parapetTop.position.y = h + rimH * 0.5;
  parapetTop.castShadow = true;
  g.add(parapetTop);

  // Iconic Bulbous Mos Eisley Mud-Plaster Domes + Rooftop Exhaust Stacks
  const domes = opts?.domeCount ?? (w > 9 ? 2 : 1);
  for (let i = 0; i < domes; i++) {
    const dx = domes === 1 ? 0 : (i === 0 ? -w * 0.22 : w * 0.22);
    const r = Math.min(w, d) * (domes === 1 ? 0.38 : 0.28);
    const domeCollar = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(new THREE.CylinderGeometry(r * 1.04, r * 1.08, 0.45, 14), -0.22, 0.22, 0.75, 1.04),
        r * 1.06,
        0.45,
        TILE_METERS.STONE_WALL
      ),
      trimMat
    );
    domeCollar.position.set(dx, h + rimH + 0.15, 0);
    g.add(domeCollar);

    const dome = new THREE.Mesh(
      applyTriplanarWorldUVs(
        bakeVerticalAO(new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, r, 0.78, 1.06),
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    dome.scale.set(1, 0.85, 1);
    dome.position.set(dx, h + rimH + 0.3, 0);
    dome.castShadow = true;
    g.add(dome);
  }

  // External Rooftop Condenser Tanks & Moisture Pipes running down the facade
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.4, 8), pipeMat);
  tank.position.set(w * 0.32, h + rimH + 0.7, -d * 0.28);
  g.add(tank);

  const downPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h, 6), pipeMat);
  downPipe.position.set(w * 0.42, h / 2, d / 2 + 0.16);
  g.add(downPipe);

  // Recessed Sandstone Arches, Slatted Vents & Sun Awnings along facades
  const midH = h * 0.5;
  const addDesertFace = (faceLength: number, faceDepth: number, rotY: number) => {
    const fg = new THREE.Group();
    fg.rotation.y = rotY;
    g.add(fg);

    const bays = Math.max(1, Math.floor((faceLength - 1.2) / 3.2));
    const spacing = (faceLength - 1.0) / bays;
    const archGeoG = createArchFrameGeometry(spacing, 3.2, 0.32, Math.min(1.65, spacing * 0.62), 2.55);

    for (let i = 0; i < bays; i++) {
      const bx = -(faceLength - 1.0) / 2 + (i + 0.5) * spacing;
      const gWin = new THREE.Mesh(new THREE.PlaneGeometry(spacing * 0.66, 2.45), winMat);
      gWin.position.set(bx, 1.9, faceDepth / 2 + 0.03);
      fg.add(gWin);

      const gArch = new THREE.Mesh(archGeoG, trimMat);
      gArch.position.set(bx, 0.72, faceDepth / 2 + 0.12);
      gArch.castShadow = true;
      fg.add(gArch);

      // Sloped striped sun awning over alternate ground bays
      if ((i + Math.round(rotY)) % 2 === 0) {
        const awning = new THREE.Mesh(
          applyWorldPlaneUVs(new THREE.PlaneGeometry(spacing * 0.85, 1.25), spacing * 0.85, 1.25, TILE_METERS.CANOPY),
          awningMat
        );
        awning.position.set(bx, 3.3, faceDepth / 2 + 0.72);
        awning.rotation.x = -0.95;
        awning.castShadow = true;
        fg.add(awning);
      }

      // Small upper-story recessed desert vent slits
      if (h > 5.5) {
        const vent = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), winMat);
        vent.position.set(bx, midH + 1.4, faceDepth / 2 + 0.04);
        fg.add(vent);
      }
    }
  };

  addDesertFace(w, d, 0);
  addDesertFace(w, d, Math.PI);
  addDesertFace(d, w, Math.PI / 2);
  addDesertFace(d, w, -Math.PI / 2);

  if (opts?.hasBanners) {
    const bannerMat = new THREE.MeshLambertMaterial({
      map: tex.tapestryBanner,
      side: THREE.DoubleSide,
    });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.1), bannerMat);
    ban.position.set(-w * 0.34, midH, d / 2 + 0.34);
    g.add(ban);
  }

  return g;
}

/**
 * Overhead Mos Eisley Bazaar Canopy Tarp stretched across market lanes between wooden poles
 */
export function buildStreetCanopy(
  width: number,
  length: number,
  tex: TextureLibrary,
  tint = 0xe07b34,
  poleHeight = 4.4,
  omitPoles = false
): THREE.Group {
  const g = new THREE.Group();
  const tarpMat = new THREE.MeshLambertMaterial({
    map: tex.tarpStriped,
    color: tint,
    side: THREE.DoubleSide,
  });
  const poleMat = makeMetalMat(tex, 0x5c4a38);
  const plinthMat = makeSandstoneMat(tex, 0xcc6528);

  const geo = createDrapedAwningGeo(width, length, 0.38, 0.14, 14, 8);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uvs.setXY(i, (pos.getX(i) + width * 0.5) / TILE_METERS.CANOPY, (pos.getZ(i) + length * 0.5) / TILE_METERS.CANOPY);
  }
  uvs.needsUpdate = true;
  const tarp = new THREE.Mesh(geo, tarpMat);
  tarp.castShadow = true;
  tarp.receiveShadow = true;
  g.add(tarp);

  if (!omitPoles) {
    const postGeo = createTurnedPostGeo(0.085, poleHeight, 10);
    for (const px of [-width / 2, width / 2]) {
      for (const pz of [-length / 2 + 0.2, length / 2 - 0.2]) {
        const pole = new THREE.Mesh(postGeo, poleMat);
        pole.position.set(px, -poleHeight, pz);
        pole.castShadow = true;
        pole.receiveShadow = true;
        g.add(pole);

        const collar = new THREE.Mesh(
          createBeveledBoxGeo(0.32, 0.14, 0.32, 0.06, 0.025, 1, TILE_METERS.STONE_WALL),
          plinthMat
        );
        collar.position.set(px, -poleHeight + 0.07, pz);
        collar.receiveShadow = true;
        g.add(collar);
      }
    }
    // Cross-beams tying front and back posts together under tarp edges
    for (const px of [-width / 2, width / 2]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, length - 0.2, 8), poleMat);
      beam.rotation.x = Math.PI * 0.5;
      beam.position.set(px, -0.06, 0);
      g.add(beam);
    }
  }
  return g;
}

/**
 * Iconic Mos Eisley Circular Docking Bay 94 / 7 Blast Wall & Control Tower Ring!
 */
export function buildDockingBayRing(radius: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const wallMat = makeSandstoneMat(tex, 0xe07b34);
  const trimMat = makeSandstoneMat(tex, 0xf29f54);
  const steelMat = makeMetalMat(tex, 0x5d6268);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const floodMat = new THREE.MeshBasicMaterial({ color: 0xffe09a });

  const segs = 16;
  const segArc = (Math.PI * 2) / segs;
  const segW = 2 * radius * Math.sin(segArc * 0.5) + 0.35;

  // Leave West gate open (angle around Math.PI, i.e., segments 7 & 8) for walking right into Docking Bay 7!
  for (let i = 0; i < segs; i++) {
    const ang = i * segArc;
    // Gate opens along -X (sin(ang) ~ -1, i.e. ang ~ 1.5*PI -> let's map angle cleanly: x = cos(a)*R, z = sin(a)*R)
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const isWestGate = dirX < -0.78 && Math.abs(dirZ) < 0.55;
    if (isWestGate) continue;

    const segGroup = new THREE.Group();
    segGroup.position.set(dirX * radius, 0, dirZ * radius);
    segGroup.rotation.y = -ang + Math.PI / 2;
    g.add(segGroup);

    const wallGeo = applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(segW, 5.4, 1.35), -2.7, 2.7, 0.54, 1.04),
      segW,
      5.4,
      1.35,
      TILE_METERS.STONE_WALL
    );
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.y = 2.7;
    wall.castShadow = true;
    wall.receiveShadow = true;
    segGroup.add(wall);

    // Sloped inner/outer blast buttress pilaster
    const pil = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(0.7, 5.8, 1.9), -2.9, 2.9, 0.56, 1.05),
        0.7,
        5.8,
        1.9,
        TILE_METERS.STONE_WALL
      ),
      trimMat
    );
    pil.position.set(segW * 0.45, 2.9, 0);
    segGroup.add(pil);

    // Steel blast conduit & floodlight on every 3rd bay wall segment
    if (i % 3 === 0) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), steelMat);
      pylon.position.set(0, 3.8, -0.4);
      segGroup.add(pylon);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.3), floodMat);
      lamp.position.set(0, 7.3, -0.65);
      lamp.rotation.x = 0.35;
      segGroup.add(lamp);
    }
  }

  // Heavy Durasteel Blast Arch Gateway at West entrance (-X side of docking bay)
  const gateX = -radius + 0.4;
  for (const gz of [-3.4, 3.4]) {
    const gateTower = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(2.2, 6.8, 1.8), -3.4, 3.4, 0.55, 1.05),
        2.2,
        6.8,
        1.8,
        TILE_METERS.STONE_WALL
      ),
      trimMat
    );
    gateTower.position.set(gateX, 3.4, gz);
    gateTower.castShadow = true;
    g.add(gateTower);
  }
  const gateLintel = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(2.4, 1.6, 8.8), -0.8, 0.8, 0.72, 1.06),
      2.4,
      1.6,
      8.8,
      TILE_METERS.METAL
    ),
    steelMat
  );
  gateLintel.position.set(gateX, 6.0, 0);
  g.add(gateLintel);

  const baySign = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 1.0, 3.6),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
      shininess: 48,
    })
  );
  baySign.position.set(gateX - 1.25, 5.8, 0);
  g.add(baySign);

  // Control Tower & Comms Dish overlooking East rim of Docking Bay
  const tower = new THREE.Mesh(
    applyWorldCylinderUVs(
      bakeVerticalAO(new THREE.CylinderGeometry(2.2, 2.8, 9.5, 8), -4.75, 4.75, 0.56, 1.05),
      2.5,
      9.5,
      TILE_METERS.STONE_WALL
    ),
    trimMat
  );
  tower.position.set(radius * 0.78, 4.75, -radius * 0.65);
  tower.castShadow = true;
  g.add(tower);

  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.7, 10, 1, true), steelMat);
  dish.rotation.x = Math.PI * 0.65;
  dish.position.set(radius * 0.78, 10.4, -radius * 0.65);
  g.add(dish);

  const towerLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), beaconMat);
  towerLight.position.set(radius * 0.78, 11.2, -radius * 0.65);
  g.add(towerLight);

  return g;
}

/**
 * Mos Eisley Central Condenser Spire / Water Fountain Monument (ANH/Special Edition Landmark!)
 */
export function buildDowagerSpire(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, 0xf29f54);
  const trimStoneMat = makeSandstoneMat(tex, 0xe07b34);
  const steelMat = makeMetalMat(tex, 0xa8aeb6, 0.36, 0.82);
  const darkSteelMat = makeMetalMat(tex, 0x5a636e, 0.46, 0.74);
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xc99c52, specular: 0xfde68a, shininess: 64 });
  const copperMat = new THREE.MeshPhongMaterial({ color: 0xb06b42, specular: 0xfdba74, shininess: 56 });
  const waterMat = new THREE.MeshPhongMaterial({
    color: 0x1c7ea0,
    emissive: 0x0b3a4f,
    emissiveIntensity: 0.5,
    specular: 0x7dd3fc,
    shininess: 88,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

  // Stepped octagonal sandstone basin with recessed condenser water trough
  const basinOuter = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(3.35, 3.65, 0.52, 8), -0.26, 0.26, 0.58, 1.03),
    stoneMat
  );
  basinOuter.position.y = 0.26;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  g.add(basinOuter);

  const basinRim = new THREE.Mesh(
    bakeVerticalAO(new THREE.TorusGeometry(3.22, 0.22, 8, 8), -0.22, 0.22, 0.72, 1.04),
    trimStoneMat
  );
  basinRim.rotation.x = Math.PI / 2;
  basinRim.rotation.z = Math.PI / 8;
  basinRim.position.y = 0.54;
  basinRim.castShadow = true;
  basinRim.receiveShadow = true;
  g.add(basinRim);

  const waterSurface = new THREE.Mesh(new THREE.CylinderGeometry(3.02, 3.02, 0.08, 16), waterMat);
  waterSurface.position.y = 0.52;
  g.add(waterSurface);

  // Stepped plinth pedestal
  const plinth = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(1.45, 1.85, 0.85, 8), -0.42, 0.42, 0.62, 1.02),
    darkSteelMat
  );
  plinth.position.y = 0.88;
  plinth.castShadow = true;
  g.add(plinth);

  // Main weathered brushed-durasteel condenser column
  const corePts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.22, 0),
    new THREE.Vector2(1.08, 1.5),
    new THREE.Vector2(0.92, 3.4),
    new THREE.Vector2(0.84, 5.2),
    new THREE.Vector2(0.68, 6.7),
    new THREE.Vector2(0.01, 6.75),
  ];
  const core = new THREE.Mesh(new THREE.LatheGeometry(corePts, 16), steelMat);
  core.position.y = 1.25;
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  // Bolted flange rings & brass accent collars hugging the tapered core cleanly
  for (const [fy, fr, isBrass] of [
    [2.1, 1.13, false],
    [3.55, 1.01, true],
    [5.05, 0.92, false],
    [6.4, 0.84, true],
    [7.55, 0.74, false],
  ] as [number, number, boolean][]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(fr, isBrass ? 0.085 : 0.1, 8, 16),
      isBrass ? brassMat : darkSteelMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = fy;
    ring.castShadow = true;
    g.add(ring);
  }

  // 4 vertical cooling fins / buttresses + copper conduit pipes + glowing pressure gauges
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.1, 0.44), darkSteelMat);
    fin.position.set(Math.cos(ang) * 1.08, 3.35, Math.sin(ang) * 1.08);
    fin.rotation.y = -ang + Math.PI / 2;
    fin.castShadow = true;
    g.add(fin);

    const pipeAng = (i * Math.PI) / 2;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.6, 8), copperMat);
    pipe.position.set(Math.cos(pipeAng) * 1.03, 3.6, Math.sin(pipeAng) * 1.03);
    g.add(pipe);

    const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.35, 0.055), glowMat);
    gauge.position.set(Math.cos(pipeAng) * 1.09, 4.15, Math.sin(pipeAng) * 1.09);
    gauge.rotation.y = -pipeAng + Math.PI / 2;
    g.add(gauge);
  }

  // Sculpted sandstone & brass cupola cap
  const domeCap = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(0.88, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), -0.2, 0.88, 0.72, 1.06),
    stoneMat
  );
  domeCap.position.y = 7.9;
  domeCap.castShadow = true;
  g.add(domeCap);

  const dishRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 16), brassMat);
  dishRing.rotation.x = Math.PI / 2 - 0.35;
  dishRing.position.set(0.32, 9.25, 0);
  g.add(dishRing);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.11, 3.1, 8), brassMat);
  antenna.position.y = 9.95;
  g.add(antenna);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat);
  tip.position.y = 11.55;
  g.add(tip);

  return g;
}

/**
 * Mos Eisley North City Wall & Twin-Pylon Dune Gate separating city streets from open Dune Sea
 */
export function buildMosEisleyGateArch(
  tex: TextureLibrary,
  opts?: { omitWalls?: boolean }
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = makeSandstoneMat(tex, 0xe07b34);
  const trimMat = makeSandstoneMat(tex, 0xf29f54);
  const steelMat = makeMetalMat(tex, 0x55524d);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });

  // Flanking city perimeter walls (extending west and east from the central dune gate)
  for (const side of [-1, 1]) {
    if (!opts?.omitWalls) {
      const wallSeg = new THREE.Mesh(
        applyWorldBoxUVs(
          bakeVerticalAO(new THREE.BoxGeometry(16, 4.4, 2.2), -2.2, 2.2, 0.56, 1.04),
          16,
          4.4,
          2.2,
          TILE_METERS.STONE_WALL
        ),
        wallMat
      );
      wallSeg.position.set(side * 12.2, 2.2, 0);
      wallSeg.castShadow = true;
      wallSeg.receiveShadow = true;
      g.add(wallSeg);
    }

    // Gate Guard Pylon Tower
    const pylon = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(new THREE.CylinderGeometry(1.5, 2.1, 7.2, 8), -3.6, 3.6, 0.56, 1.05),
        1.8,
        7.2,
        TILE_METERS.STONE_WALL
      ),
      trimMat
    );
    pylon.position.set(side * 4.4, 3.6, 0);
    pylon.castShadow = true;
    g.add(pylon);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), beaconMat);
    lamp.position.set(side * 4.4, 7.45, 0);
    g.add(lamp);
  }

  // Overhead Gate Bridge Arch
  const lintel = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(9.2, 1.65, 2.1), -0.82, 0.82, 0.72, 1.06),
      9.2,
      1.65,
      2.1,
      TILE_METERS.STONE_WALL
    ),
    trimMat
  );
  lintel.position.set(0, 5.4, 0);
  lintel.castShadow = true;
  g.add(lintel);

  const girder = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(8.8, 0.35, 2.35), 8.8, 0.35, 2.35, TILE_METERS.METAL),
    steelMat
  );
  girder.position.set(0, 4.55, 0);
  g.add(girder);

  return g;
}

/**
 * Stratified Tatooine Sandstone Mesa Butte framing the Dune Sea
 */
export function buildMesaButte(sx: number, sy: number, sz: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const mat = makeSandstoneMat(tex, 0xcc6528);

  const base = new THREE.Mesh(
    applyWorldCylinderUVs(
      bakeVerticalAO(new THREE.CylinderGeometry(sx * 0.78, sx, sy * 0.55, 7), -sy * 0.27, sy * 0.27, 0.58, 1.02),
      sx * 0.89,
      sy * 0.55,
      TILE_METERS.STONE_WALL * 2.2
    ),
    mat
  );
  base.scale.set(1, 1, sz / sx);
  base.position.y = sy * 0.27;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const cap = new THREE.Mesh(
    applyWorldCylinderUVs(
      bakeVerticalAO(new THREE.CylinderGeometry(sx * 0.56, sx * 0.74, sy * 0.48, 7), -sy * 0.24, sy * 0.24, 0.72, 1.06),
      sx * 0.65,
      sy * 0.48,
      TILE_METERS.STONE_WALL * 2.2
    ),
    mat
  );
  cap.scale.set(1, 1, sz / sx);
  cap.position.set(sx * 0.08, sy * 0.72, 0);
  cap.castShadow = true;
  g.add(cap);

  return g;
}

/**
 * GNK Power Droid / Tatooine Street Utility Droid prop
 */
export function buildGonkDroid(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const shellMat = makeMetalMat(tex, 0x8e99a4, 0.38, 0.74);
  const trimMat = makeMetalMat(tex, 0x525c68, 0.44, 0.8);
  const copperMat = new THREE.MeshPhongMaterial({ color: 0xa67048, specular: 0xfdba74, shininess: 52 });
  const housingMat = new THREE.MeshPhongMaterial({ color: 0x1e252e, specular: 0x64748b, shininess: 36 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Lower chassis (beveled armored hull) + waist seam collar + chamfered upper power housing
  const body = new THREE.Mesh(
    createBeveledBoxGeo(0.64, 0.52, 0.54, 0.07, 0.04, 2, TILE_METERS.METAL),
    shellMat
  );
  body.position.y = 0.68;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const seamCollar = new THREE.Mesh(
    createBeveledBoxGeo(0.69, 0.09, 0.59, 0.06, 0.02, 2, TILE_METERS.METAL),
    trimMat
  );
  seamCollar.position.y = 0.96;
  seamCollar.castShadow = true;
  g.add(seamCollar);

  const top = new THREE.Mesh(
    createBeveledBoxGeo(0.58, 0.32, 0.48, 0.07, 0.035, 2, TILE_METERS.METAL),
    shellMat
  );
  top.position.y = 1.16;
  top.castShadow = true;
  g.add(top);

  const topCap = new THREE.Mesh(
    createBeveledBoxGeo(0.44, 0.07, 0.34, 0.05, 0.02, 1, TILE_METERS.METAL),
    trimMat
  );
  topCap.position.y = 1.35;
  g.add(topCap);

  // Dorsal vent & comms stub
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.18, 8), copperMat);
  stub.position.set(0.14, 1.44, -0.06);
  g.add(stub);

  // Side battery packs & curved copper power conduits
  for (const sx of [-1, 1]) {
    const pack = new THREE.Mesh(
      createBeveledBoxGeo(0.09, 0.36, 0.28, 0.025, 0.015, 1, TILE_METERS.METAL),
      trimMat
    );
    pack.position.set(sx * 0.35, 0.72, -0.04);
    pack.castShadow = true;
    g.add(pack);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.36, 0.88, 0.06),
      new THREE.Vector3(sx * 0.41, 1.0, 0.1),
      new THREE.Vector3(sx * 0.32, 1.16, 0.08),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 8, 0.024, 6, false), copperMat);
    g.add(hose);
  }

  // Recessed front viewport bezel + glowing amber slit
  const bezel = new THREE.Mesh(
    createBeveledBoxGeo(0.38, 0.15, 0.05, 0.025, 0.01, 1),
    housingMat
  );
  bezel.position.set(0, 0.8, 0.265);
  g.add(bezel);
  const slit = new THREE.Mesh(
    createBeveledBoxGeo(0.28, 0.065, 0.028, 0.015, 0.008, 1),
    eyeMat
  );
  slit.position.set(0, 0.8, 0.29);
  g.add(slit);

  // Articulated piston legs & flanged beveled feet
  for (const sx of [-0.19, 0.19]) {
    const leg = new THREE.Mesh(
      createBeveledBoxGeo(0.14, 0.36, 0.2, 0.03, 0.018, 1, TILE_METERS.METAL),
      trimMat
    );
    leg.position.set(sx, 0.24, 0);
    leg.castShadow = true;
    g.add(leg);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), copperMat);
    piston.position.set(sx, 0.28, -0.07);
    g.add(piston);
    const foot = new THREE.Mesh(
      createBeveledBoxGeo(0.2, 0.1, 0.3, 0.04, 0.02, 2, TILE_METERS.METAL),
      housingMat
    );
    foot.position.set(sx, 0.05, 0.02);
    foot.castShadow = true;
    g.add(foot);
  }

  addGroundContactShadow(g, tex.blobShadow, 0.52, 0.48, 0.52);
  return g;
}

/**
 * Arid Tatooine Scrub-Palm / Desert Oasis Shrub
 */
export function buildFoliageTree(scale: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshLambertMaterial({
    map: tex.barkWood,
    color: 0x826546,
    vertexColors: true,
  });
  const leafCoolMat = new THREE.MeshLambertMaterial({
    map: tex.foliageCanopy,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const leafWarmMat = new THREE.MeshLambertMaterial({
    map: tex.foliageCanopyWarm,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const trunkPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.36, 0),
    new THREE.Vector2(0.2, 0.65),
    new THREE.Vector2(0.15, 2.2),
    new THREE.Vector2(0.1, 3.0),
    new THREE.Vector2(0.001, 3.05),
  ];
  const trunkGeo = bakeVerticalAO(new THREE.LatheGeometry(trunkPts, 8), 0, 3.05, 0.55, 0.98);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  g.add(trunk);

  const cardGeoBase = new THREE.PlaneGeometry(1.9, 1.9);
  for (let i = 0; i < 18; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const rad = i < 10 ? 0.85 : 0.4;
    const cy = i < 10 ? 3.0 : 3.55;
    const cardGeo = bakeVerticalAO(cardGeoBase.clone(), -0.95, 0.95, 0.72, 1.06, 0xd8d0a8, 0.08);
    const card = new THREE.Mesh(cardGeo, i >= 10 ? leafWarmMat : leafCoolMat);
    card.position.set(Math.cos(angle) * rad, cy, Math.sin(angle) * rad);
    card.rotation.set(((i % 4) - 1.5) * 0.35, angle, ((i * 1.2) % 1) - 0.5);
    card.castShadow = true;
    g.add(card);
  }

  addGroundContactShadow(g, tex.blobShadow, 1.28, 1.28, 0.46);
  g.scale.setScalar(scale);
  return g;
}

/**
 * Mos Eisley Iron-Pole Desert Street Lantern
 */
export function buildOrnateStreetlamp(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const plinthMat = makeSandstoneMat(tex, 0xf29f54);
  const poleMat = makeMetalMat(tex, 0x6b645c, 0.44, 0.76);
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xc89e55, specular: 0xfde68a, shininess: 64 });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });

  const base = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.32, 0.45, 0.85, 6), -0.42, 0.42, 0.56, 1.0),
    plinthMat
  );
  base.position.y = 0.42;
  base.castShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 3.6, 8), poleMat);
  pole.position.y = 2.6;
  pole.castShadow = true;
  g.add(pole);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 6), glassMat);
  lantern.position.y = 4.55;
  g.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 6), brassMat);
  cap.position.y = 4.92;
  g.add(cap);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.blasterGlow,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.setScalar(2.3);
  halo.position.y = 4.55;
  g.add(halo);

  addGroundContactShadow(g, tex.blobShadow, 0.62, 0.62, 0.48);
  return g;
}

/**
 * Tatooine Bazaar Market Stall (Striped Canvas Awning, Adobe Counter, Glowing Spice Jars & Scrap)
 */
export function buildMarketStall(tex: TextureLibrary, awningTint: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMetalMat(tex, 0x6b513b);
  const awningMat = new THREE.MeshLambertMaterial({
    map: tex.tarpStriped,
    color: awningTint,
    side: THREE.DoubleSide,
  });
  const counterMat = makeSandstoneMat(tex, 0xe07b34);

  // Beveled sandstone counter with recessed kick plinth and overhanging polished counter slab
  const plinth = new THREE.Mesh(
    createBeveledBoxGeo(3.05, 0.14, 1.22, 0.08, 0.03, 1, TILE_METERS.STONE_WALL),
    makeSandstoneMat(tex, 0xb25420)
  );
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  g.add(plinth);

  const counterGeo = createBeveledBoxGeo(3.16, 0.78, 1.28, 0.1, 0.045, 2, TILE_METERS.STONE_WALL);
  bakeVerticalAO(counterGeo, -0.39, 0.39, 0.62, 1.02);
  const counter = new THREE.Mesh(counterGeo, counterMat);
  counter.position.y = 0.5;
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const slab = new THREE.Mesh(
    createBeveledBoxGeo(3.32, 0.09, 1.44, 0.08, 0.025, 2, TILE_METERS.METAL),
    makeMetalMat(tex, 0x7c5c42, 0.5, 0.45)
  );
  slab.position.y = 0.91;
  slab.castShadow = true;
  slab.receiveShadow = true;
  g.add(slab);

  const postGeo = createTurnedPostGeo(0.068, 2.75, 10);
  for (const px of [-1.48, 1.48]) {
    for (const pz of [-0.58, 0.58]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, 0, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  // Horizontal canopy ridge poles
  for (const pz of [-0.58, 0.58]) {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.16, 8), woodMat);
    ridge.rotation.z = Math.PI * 0.5;
    ridge.position.set(0, 2.72 + (pz < 0 ? 0.1 : -0.14), pz);
    g.add(ridge);
  }

  // Draped catenary scalloped cloth awning
  const canopyGeo = createDrapedAwningGeo(3.68, 2.32, 0.18, 0.11, 12, 8);
  const cPos = canopyGeo.attributes.position;
  const cUvs = canopyGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    cUvs.setXY(i, (cPos.getX(i) + 1.84) / TILE_METERS.CANOPY, (cPos.getZ(i) + 1.16) / TILE_METERS.CANOPY);
  }
  cUvs.needsUpdate = true;
  const canopy = new THREE.Mesh(canopyGeo, awningMat);
  canopy.position.set(0, 2.86, 0.15);
  canopy.rotation.x = 0.22;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);

  // Hanging brass desert lantern on the front right corner post
  const lantern = new THREE.Mesh(
    createBrassLanternGeo(0.11, 0.28),
    new THREE.MeshPhongMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      specular: 0xfef08a,
      shininess: 85,
    })
  );
  lantern.position.set(1.48, 2.32, 0.76);
  g.add(lantern);

  const stopperMat = new THREE.MeshLambertMaterial({ color: 0x5c3c24 });
  const amphoraPts = [
    new THREE.Vector2(0.004, 0),
    new THREE.Vector2(0.105, 0),
    new THREE.Vector2(0.145, 0.12),
    new THREE.Vector2(0.125, 0.24),
    new THREE.Vector2(0.055, 0.31),
    new THREE.Vector2(0.068, 0.38),
    new THREE.Vector2(0.004, 0.38),
  ];
  const amphoraGeo = new THREE.LatheGeometry(amphoraPts, 10);
  for (const [jx, col, scaleY] of [
    [-0.92, 0xc27b26, 1.0],
    [-0.36, 0x3b8ea5, 1.15],
    [0.44, 0x3f7d58, 0.92],
    [0.98, 0xa2463a, 1.08],
  ] as [number, number, number][]) {
    const jar = new THREE.Mesh(
      amphoraGeo,
      new THREE.MeshPhongMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.12,
        specular: 0xfde68a,
        shininess: 68,
      })
    );
    jar.position.set(jx, 0.94, 0.18);
    jar.scale.set(1, scaleY, 1);
    jar.castShadow = true;
    g.add(jar);

    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.07, 8), stopperMat);
    cork.position.set(jx, 0.94 + 0.38 * scaleY + 0.02, 0.18);
    g.add(cork);
  }

  addGroundContactShadow(g, tex.blobShadow, 1.9, 1.1, 0.52);
  return g;
}

/**
 * Dense 360° Mos Eisley Background City Skyline:
 * Clustered mud-plaster domes, sunken docking-bay rings, moisture towers, & distant flat-top mesas!
 */
export function buildSkylineBackdrop(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, 0xe07b34);
  const doubleStoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe07b34,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const mesaMat = makeSandstoneMat(tex, 0xb24f20);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf7c96e });

  // Distant Outer Rim City Skyline strictly OUTSIDE the walled playable city (x in [-89,91], z in [-24,104.5])
  const compounds: [number, number, number, number, number, boolean][] = [
    [-112, -18, 20, 14, 18, true],
    [-114, 34, 22, 16, 18, false],
    [-108, 86, 20, 14, 18, true],
    [114, -14, 22, 15, 18, true],
    [116, 40, 24, 17, 20, false],
    [112, 88, 20, 15, 18, true],
    [-64, -68, 24, 18, 18, false],
    [64, -68, 24, 16, 18, false],
    [-46, 128, 26, 16, 18, true],
    [46, 128, 26, 15, 18, true],
    [0, 134, 28, 18, 18, true],
  ];

  compounds.forEach(([x, z, w, h, d, hasDome]) => {
    const tGeo = applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(w, h, d), -h / 2, h / 2, 0.56, 1.02),
      w,
      h,
      d,
      TILE_METERS.STONE_WALL * 1.6
    );
    const tower = new THREE.Mesh(tGeo, stoneMat);
    tower.position.set(x, h / 2 - 0.8, z);
    g.add(tower);

    if (hasDome) {
      const r = Math.min(w, d) * 0.42;
      const dome = new THREE.Mesh(
        applyTriplanarWorldUVs(
          bakeVerticalAO(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, r, 0.78, 1.04),
          TILE_METERS.STONE_WALL * 1.6
        ),
        stoneMat
      );
      dome.position.set(x, h - 0.9, z);
      g.add(dome);
    } else {
      // Distant circular Docking Bay rim ring!
      const bayRing = new THREE.Mesh(
        applyWorldCylinderUVs(
          bakeVerticalAO(new THREE.CylinderGeometry(w * 0.56, w * 0.62, 5.5, 14, 1, true), -2.75, 2.75, 0.65, 1.02),
          w * 0.59,
          5.5,
          TILE_METERS.STONE_WALL * 1.6
        ),
        doubleStoneMat
      );
      bayRing.position.set(x, h + 1.5, z);
      g.add(bayRing);
    }

    for (let wy = 4; wy < h - 2; wy += 4.5) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, 0.9), winMat);
      strip.position.set(x, wy, z + (z < 0 ? d / 2 + 0.14 : -d / 2 - 0.14));
      if (z >= 0) strip.rotation.y = Math.PI;
      g.add(strip);
    }
  });

  // Distant Tatooine Horizon Mesas
  const mesaRing: [number, number, number, number, number][] = [
    [-85, -92, 26, 22, 18],
    [82, -96, 30, 24, 20],
    [0, -108, 36, 19, 16],
    [-96, 4, 24, 20, 26],
    [98, 8, 26, 22, 24],
  ];
  mesaRing.forEach(([mx, mz, sx, sy, sz]) => {
    const mesa = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(sx * 0.72, sx, sy, 7), -sy / 2, sy / 2, 0.6, 1.0),
      mesaMat
    );
    mesa.scale.set(1, 1, sz / sx);
    mesa.position.set(mx, sy * 0.45, mz);
    g.add(mesa);
  });

  return g;
}

/**
 * Distant Outer Rim Freighter / Desert Skyhopper cruising over Mos Eisley skyline
 */
export function buildSkySkiff(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = makeMetalMat(tex, 0x8f8272);
  const accentMat = makeMetalMat(tex, 0x8c3c20);
  const engineGlow = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.8, 6), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.2, 1, 0.55);
  g.add(hull);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 1.1), accentMat);
    fin.position.set(side * 1.2, 0.05, -0.8);
    fin.rotation.z = side * 0.18;
    g.add(fin);
  }

  const thruster = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), engineGlow);
  thruster.position.set(0, 0, -2.9);
  g.add(thruster);

  return g;
}

export function buildShuttleModel(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    color: 0xd0c6b8,
    map: tex.metalPlating,
    specular: 0x94a3b8,
    shininess: 38,
  });
  const trimMat = makeMetalMat(tex, 0x9b4424, 0.42, 0.68);
  const darkMat = makeMetalMat(tex, 0x454d58, 0.46, 0.78);
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x0f172a,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.45,
    specular: 0x7dd3fc,
    shininess: 88,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.35, -0.8);
  hullShape.lineTo(1.35, -0.8);
  hullShape.lineTo(1.75, 0.0);
  hullShape.lineTo(1.25, 1.05);
  hullShape.lineTo(-1.25, 1.05);
  hullShape.lineTo(-1.75, 0.0);
  hullShape.closePath();

  const bodyGeo = applyTriplanarWorldUVs(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 6.8,
      bevelEnabled: true,
      bevelThickness: 0.35,
      bevelSize: 0.25,
      bevelSegments: 2,
    }),
    TILE_METERS.METAL
  );
  bodyGeo.translate(0, 1.8, -3.4);
  const body = new THREE.Mesh(bodyGeo, hullMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.4, 6), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(1.05, 1, 0.68);
  nose.position.set(0, 1.75, 5.2);
  nose.castShadow = true;
  g.add(nose);

  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.2, 6), glassMat);
  canopy.rotation.x = Math.PI / 2 + 0.22;
  canopy.scale.set(1.05, 1, 0.48);
  canopy.position.set(0, 2.75, 3.0);
  g.add(canopy);

  const finShape = new THREE.Shape();
  finShape.moveTo(-2.2, 0);
  finShape.lineTo(1.8, 0);
  finShape.lineTo(0.4, 3.6);
  finShape.lineTo(-1.6, 3.6);
  finShape.closePath();
  const dorsalGeo = applyTriplanarWorldUVs(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
    }),
    TILE_METERS.METAL
  );
  dorsalGeo.rotateY(Math.PI / 2);
  dorsalGeo.translate(-0.11, 2.85, -0.8);
  const dorsal = new THREE.Mesh(dorsalGeo, trimMat);
  dorsal.castShadow = true;
  g.add(dorsal);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(4.6, 0.18, 3.1), 4.6, 0.18, 3.1, TILE_METERS.METAL),
      hullMat
    );
    wing.position.set(side * 3.7, 2.35, -0.4);
    wing.rotation.z = side * 0.24;
    wing.castShadow = true;
    g.add(wing);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.5, 8), darkMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(side * 5.7, 2.85, 0.7);
    g.add(cannon);
  }

  for (const sx of [-1.05, 1.05]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 1.8, 10), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 1.75, -4.1);
    g.add(pod);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 10), glowMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(sx, 1.75, -5.02);
    g.add(core);
  }

  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-2.2, 2.4]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.05, 6), darkMat);
      strut.position.set(sx, 0.5, sz);
      g.add(strut);
    }
  }
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 2.65), trimMat);
  ramp.position.set(-2.25, 0.45, 1.8);
  ramp.rotation.y = -Math.PI / 2;
  ramp.rotation.x = 0.28;
  g.add(ramp);

  addGroundContactShadow(g, tex.blobShadow, 3.6, 4.8, 0.58);
  return g;
}

export function buildSpeederModel(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMetalMat(tex, 0xb25b36, 0.36, 0.7);
  const darkMat = makeMetalMat(tex, 0x434a54, 0.48, 0.74);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.88, 3.6, 12), bodyMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.15, 1, 0.42);
  hull.position.set(0, 0.72, 0);
  hull.castShadow = true;
  g.add(hull);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 10), bodyMat);
  nose.scale.set(1.12, 0.42, 1.35);
  nose.position.set(0, 0.72, 1.85);
  g.add(nose);

  const windshield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.72, 0.4, 12, 1, true, -Math.PI * 0.4, Math.PI * 0.8),
    new THREE.MeshPhongMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.56,
      specular: 0xbae6fd,
      shininess: 88,
      side: THREE.DoubleSide,
    })
  );
  windshield.position.set(0, 1.02, 0.55);
  windshield.rotation.x = -0.35;
  g.add(windshield);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 0.65), darkMat);
  seat.position.set(0, 0.98, -0.35);
  g.add(seat);

  for (const sx of [-0.95, 0.95]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.75, 10), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 0.72, -1.1);
    g.add(pod);

    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), glowMat);
    flame.position.set(sx, 0.72, -2.02);
    g.add(flame);
  }

  addGroundContactShadow(g, tex.blobShadow, 1.38, 2.4, 0.54);
  return g;
}

export function buildVaporator(tex: TextureLibrary): { group: THREE.Group; vane: THREE.Group } {
  const g = new THREE.Group();
  const mat = makeMetalMat(tex, 0x8c877c);
  const accentMat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.6, 8), mat);
  plinth.position.y = 0.3;
  plinth.castShadow = true;
  g.add(plinth);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 5.2, 10), mat);
  spire.position.y = 3.2;
  spire.castShadow = true;
  g.add(spire);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.65), accentMat);
    const angle = (i * Math.PI) / 2;
    fin.position.set(Math.cos(angle) * 0.48, 2.2, Math.sin(angle) * 0.48);
    fin.rotation.y = -angle;
    g.add(fin);
  }

  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.6, 8), accentMat);
  tank.position.set(0.55, 1.2, 0.25);
  g.add(tank);

  const vane = new THREE.Group();
  vane.position.y = 5.9;
  g.add(vane);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.18), accentMat);
    arm.rotation.y = (i * Math.PI) / 3;
    vane.add(arm);
  }

  addGroundContactShadow(g, tex.blobShadow, 1.35, 1.35, 0.5);
  return { group: g, vane };
}
