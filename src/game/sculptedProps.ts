import * as THREE from 'three';
import { applyTriplanarWorldUVs, TILE_METERS } from './uvTiling';
import { bakeVerticalAO } from './vertexAO';

/**
 * Shared procedural sculpting geometry kit.
 * Replaces raw BoxGeometry placeholders with chamfered/beveled extrusions,
 * lathed ribbed drums & turned columns, draped catenary cloth awnings,
 * hollow sandstone basins, parabolic canyon arches, and organic stratified rocks.
 */

const _geoCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = _geoCache.get(key);
  if (!geo) {
    geo = build();
    _geoCache.set(key, geo);
  }
  return geo;
}

/**
 * Creates a rounded-rectangle 2D THREE.Shape centered on (0, 0).
 */
export function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/**
 * Beveled, chamfered industrial plasteel block centered on (0, 0, 0).
 * Catches Xbox 360 rim lights and golden specular glints along every edge.
 */
export function createBeveledBoxGeo(
  w: number,
  h: number,
  d: number,
  radius = 0.08,
  bevelSize = 0.04,
  bevelSegments = 2,
  uvTile: number = TILE_METERS.METAL
): THREE.BufferGeometry {
  const key = `bbox:${w.toFixed(2)}:${h.toFixed(2)}:${d.toFixed(2)}:${radius.toFixed(2)}:${bevelSize.toFixed(2)}:${bevelSegments}:${uvTile.toFixed(2)}`;
  return cached(key, () => {
    const bt = Math.min(bevelSize, Math.min(w, h, d) * 0.2);
    const coreW = Math.max(0.05, w - bt * 2);
    const coreD = Math.max(0.05, d - bt * 2);
    const coreH = Math.max(0.05, h - bt * 2);
    const shape = makeRoundedRectShape(coreW, coreD, Math.max(0.01, radius));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: coreH,
      bevelEnabled: true,
      bevelThickness: bt,
      bevelSize: bt,
      bevelSegments,
      curveSegments: 4,
    });
    // Rotate so extruded axis is Y, then center on origin
    geo.rotateX(-Math.PI / 2);
    geo.center();
    geo.computeVertexNormals();
    applyTriplanarWorldUVs(geo, uvTile);
    return geo;
  });
}

/**
 * Ribbed industrial Star Wars fuel/oil drum using LatheGeometry with rolled rims.
 * Bottom sits flush at y = 0.
 */
export function createRibbedDrumGeo(radius = 0.3, height = 1.0, segs = 14): THREE.BufferGeometry {
  const key = `drum:${radius.toFixed(2)}:${height.toFixed(2)}:${segs}`;
  return cached(key, () => {
    const r = radius;
    const h = height;
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r * 0.94, 0),
      new THREE.Vector2(r * 1.04, h * 0.03),
      new THREE.Vector2(r * 1.04, h * 0.07),
      new THREE.Vector2(r * 0.96, h * 0.09),
      new THREE.Vector2(r * 0.96, h * 0.3),
      new THREE.Vector2(r * 1.06, h * 0.33),
      new THREE.Vector2(r * 1.06, h * 0.37),
      new THREE.Vector2(r * 0.96, h * 0.4),
      new THREE.Vector2(r * 0.96, h * 0.6),
      new THREE.Vector2(r * 1.06, h * 0.63),
      new THREE.Vector2(r * 1.06, h * 0.67),
      new THREE.Vector2(r * 0.96, h * 0.7),
      new THREE.Vector2(r * 0.96, h * 0.91),
      new THREE.Vector2(r * 1.05, h * 0.93),
      new THREE.Vector2(r * 1.05, h * 0.97),
      new THREE.Vector2(r * 0.9, h * 0.97),
      new THREE.Vector2(r * 0.88, h * 0.94),
      new THREE.Vector2(0.001, h * 0.94),
    ];
    const geo = new THREE.LatheGeometry(pts, segs);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Turned timber/sandstone column with flared plinth base & carved capital.
 * Bottom sits flush at y = 0.
 */
export function createTurnedPostGeo(radius = 0.12, height = 3.0, segs = 12): THREE.BufferGeometry {
  const key = `post:${radius.toFixed(2)}:${height.toFixed(2)}:${segs}`;
  return cached(key, () => {
    const r = radius;
    const h = height;
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r * 1.55, 0),
      new THREE.Vector2(r * 1.5, h * 0.05),
      new THREE.Vector2(r * 1.2, h * 0.08),
      new THREE.Vector2(r * 1.08, h * 0.13),
      new THREE.Vector2(r * 0.96, h * 0.48),
      new THREE.Vector2(r * 1.16, h * 0.52),
      new THREE.Vector2(r * 0.94, h * 0.56),
      new THREE.Vector2(r * 0.88, h * 0.86),
      new THREE.Vector2(r * 1.14, h * 0.9),
      new THREE.Vector2(r * 1.38, h * 0.95),
      new THREE.Vector2(r * 1.35, h),
      new THREE.Vector2(0.001, h),
    ];
    const geo = new THREE.LatheGeometry(pts, segs);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Draped catenary cloth awning / canopy with gentle sagging wave and front valance droop.
 * Centered on X/Z, highest edges near y = 0.
 */
export function createDrapedAwningGeo(
  width: number,
  depth: number,
  sag = 0.24,
  scallop = 0.09,
  segsX = 14,
  segsZ = 8
): THREE.BufferGeometry {
  const key = `awning:${width.toFixed(2)}:${depth.toFixed(2)}:${sag.toFixed(2)}:${scallop.toFixed(2)}`;
  return cached(key, () => {
    const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = x / (width * 0.5); // -1..1
      const nz = z / (depth * 0.5); // -1..1
      // Catenary sag across span & front-to-back belly
      const sagX = (1 - nx * nx) * sag * 0.65;
      const sagZ = (1 - nz * nz) * sag * 0.55;
      const fabricRipples = Math.sin(nx * Math.PI * 3.0) * 0.025 * (1 - Math.abs(nz) * 0.4);
      // Slight scalloped overhang drape along front/back edges
      const edgeDroop = Math.abs(nz) > 0.88 ? -scallop * (0.6 + 0.4 * Math.cos(nx * Math.PI * 4.0)) : 0;
      pos.setY(i, -sagX - sagZ + fabricRipples + edgeDroop);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Hollow carved sandstone basin / watering trough built from an extruded outer shell
 * with a rectangular interior cutout sitting on a stepped plinth. Bottom at y = 0.
 */
export function createHollowTroughGeo(
  outerW = 2.6,
  outerD = 1.2,
  height = 0.72,
  wall = 0.2
): THREE.BufferGeometry {
  const key = `trough:${outerW.toFixed(2)}:${outerD.toFixed(2)}:${height.toFixed(2)}:${wall.toFixed(2)}`;
  return cached(key, () => {
    const shape = makeRoundedRectShape(outerW, outerD, 0.22);
    const hole = makeRoundedRectShape(outerW - wall * 2, outerD - wall * 2, 0.14);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height - 0.1,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
      curveSegments: 5,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.05, 0);
    geo.computeVertexNormals();
    applyTriplanarWorldUVs(geo, TILE_METERS.STONE_WALL);
    bakeVerticalAO(geo, 0, height, 0.56, 1.06);
    return geo;
  });
}

/**
 * Organic sculpted sandstone boulder/spire cluster using layered displaced icosahedron
 * with horizontal desert strata ridges for authentic Tatooine geology.
 */
export function createStratifiedRockGeo(
  radius = 1.8,
  heightScale = 1.4,
  seed = 1,
  detail = 2
): THREE.BufferGeometry {
  const key = `rock:${radius.toFixed(2)}:${heightScale.toFixed(2)}:${seed}:${detail}`;
  return cached(key, () => {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i) * heightScale;
      let z = pos.getZ(i);
      const ny = y / (radius * heightScale); // -1..1
      // Horizontal wind-carved sandstone strata ledges
      const strata = 0.88 + 0.14 * Math.sin(ny * 10.5 + seed * 1.7) + 0.06 * Math.cos(ny * 22.0);
      // Organic angular asymmetry
      const n1 = Math.sin(x * 1.15 + seed * 3.1) * Math.cos(z * 1.25 - seed * 2.3) * 0.18;
      const n2 = Math.cos((x + z) * 0.8 + y * 0.6 + seed) * 0.12;
      // Flatten underside so rock seats cleanly into dunes
      if (y < -radius * heightScale * 0.45) {
        y = -radius * heightScale * 0.45 + (y + radius * heightScale * 0.45) * 0.18;
      }
      // Subtle mesa crown flattening at top
      const crown = ny > 0.55 ? 0.82 : 1.0;
      const mult = (strata + n1 + n2) * crown;
      x *= mult;
      z *= mult;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    applyTriplanarWorldUVs(geo, TILE_METERS.STONE_WALL * 1.6);
    bakeVerticalAO(geo, -radius * heightScale * 0.45, radius * heightScale, 0.48, 1.08);
    return geo;
  });
}

/**
 * Parabolic sandstone canyon arch extruded from a true curved arch profile
 * with beveled wind-worn edges and horizontal strata flare. Bottom flush at y = 0.
 */
export function createSculptedArchGeo(
  spanWidth: number,
  height: number,
  depth = 3.8,
  thickness = 2.1
): THREE.BufferGeometry {
  const key = `arch:${spanWidth.toFixed(1)}:${height.toFixed(1)}:${depth.toFixed(1)}:${thickness.toFixed(1)}`;
  return cached(key, () => {
    const hw = spanWidth * 0.5;
    const outer = new THREE.Shape();
    const legFlare = hw + thickness * 1.45;
    outer.moveTo(-legFlare, 0);
    outer.bezierCurveTo(-legFlare * 0.96, height * 0.68, -hw * 0.72, height * 1.08, 0, height * 1.06);
    outer.bezierCurveTo(hw * 0.72, height * 1.08, legFlare * 0.96, height * 0.68, legFlare, 0);

    // Cut curved underside arch opening
    const innerR = Math.max(2.0, hw - thickness * 0.35);
    const innerH = height - thickness * 0.92;
    outer.lineTo(innerR, 0);
    outer.bezierCurveTo(innerR * 0.98, innerH * 0.62, innerR * 0.55, innerH * 1.02, 0, innerH);
    outer.bezierCurveTo(-innerR * 0.55, innerH * 1.02, -innerR * 0.98, innerH * 0.62, -innerR, 0);
    outer.closePath();

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: depth - 0.6,
      bevelEnabled: true,
      bevelThickness: 0.42,
      bevelSize: 0.36,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.translate(0, 0, -(depth - 0.6) * 0.5);

    // Subtle desert erosion bump on outer vertices
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const erode =
        (Math.sin(vy * 0.85 + vx * 0.45) * 0.18 + Math.cos(vz * 1.1 + vy * 0.6) * 0.14) *
        THREE.MathUtils.smoothstep(vy, 0.2, 2.2);
      pos.setXYZ(i, vx + erode * 0.5, vy + Math.max(0, erode * 0.25), vz + erode * 0.7);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    applyTriplanarWorldUVs(geo, TILE_METERS.STONE_WALL * 1.6);
    bakeVerticalAO(geo, 0, height * 1.1, 0.48, 1.08);
    return geo;
  });
}

/**
 * Tapered curved desert sky-skiff hull profile (Jabba/Tatooine style).
 * Centered vertically around mid-hull, pointing forward along -Z.
 */
export function createSkiffHullGeo(width = 3.2, length = 6.8, height = 1.05): THREE.BufferGeometry {
  const key = `skiff:${width.toFixed(2)}:${length.toFixed(2)}:${height.toFixed(2)}`;
  return cached(key, () => {
    const hw = width * 0.5;
    const hl = length * 0.5;
    const s = new THREE.Shape();
    s.moveTo(0, -hl); // Pointed bow
    s.quadraticCurveTo(hw * 0.92, -hl * 0.55, hw, 0);
    s.quadraticCurveTo(hw * 0.94, hl * 0.62, hw * 0.58, hl);
    s.lineTo(-hw * 0.58, hl);
    s.quadraticCurveTo(-hw * 0.94, hl * 0.62, -hw, 0);
    s.quadraticCurveTo(-hw * 0.92, -hl * 0.55, 0, -hl);

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: height * 0.72,
      bevelEnabled: true,
      bevelThickness: height * 0.18,
      bevelSize: 0.14,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.rotateX(-Math.PI / 2);
    // Slightly flare gunwales outward toward the deck for authentic skiff silhouette
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const flare = 0.86 + THREE.MathUtils.clamp(y / height, 0, 1) * 0.22;
      pos.setX(i, pos.getX(i) * flare);
    }
    pos.needsUpdate = true;
    geo.center();
    geo.computeVertexNormals();
    applyTriplanarWorldUVs(geo, TILE_METERS.METAL);
    return geo;
  });
}

/**
 * Curved ornamental desert brass lantern cage using LatheGeometry.
 * Centered vertically around y = 0.
 */
export function createBrassLanternGeo(radius = 0.16, height = 0.44): THREE.BufferGeometry {
  const key = `lantern:${radius.toFixed(2)}:${height.toFixed(2)}`;
  return cached(key, () => {
    const r = radius;
    const h = height;
    const pts = [
      new THREE.Vector2(0.001, -h * 0.5),
      new THREE.Vector2(r * 0.42, -h * 0.42),
      new THREE.Vector2(r * 0.68, -h * 0.28),
      new THREE.Vector2(r * 1.0, 0),
      new THREE.Vector2(r * 0.72, h * 0.26),
      new THREE.Vector2(r * 0.92, h * 0.34),
      new THREE.Vector2(r * 0.38, h * 0.44),
      new THREE.Vector2(r * 0.22, h * 0.5),
      new THREE.Vector2(0.001, h * 0.5),
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Sculpted multi-part Star Wars industrial cargo crate with beveled body,
 * recessed top lid, reinforced corner straps, and carry handles.
 * Bottom sits flush at y = 0.
 */
export function buildSculptedCargoCrate(
  w: number,
  h: number,
  d: number,
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
  latchMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(
    createBeveledBoxGeo(w, h * 0.84, d, 0.08, 0.045, 2, TILE_METERS.METAL),
    bodyMat
  );
  body.position.y = h * 0.42;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Overhanging chamfered lid with seam
  const lid = new THREE.Mesh(
    createBeveledBoxGeo(w * 1.03, h * 0.22, d * 1.03, 0.07, 0.035, 2, TILE_METERS.METAL),
    trimMat
  );
  lid.position.y = h * 0.89;
  lid.castShadow = true;
  lid.receiveShadow = true;
  g.add(lid);

  // Side reinforcement ribs
  for (const sx of [-1, 1]) {
    const rib = new THREE.Mesh(
      createBeveledBoxGeo(0.07, h * 0.72, d * 0.82, 0.02, 0.015, 1),
      trimMat
    );
    rib.position.set(sx * (w * 0.49), h * 0.42, 0);
    g.add(rib);

    // Front/back latch clasps
    const clasp = new THREE.Mesh(
      createBeveledBoxGeo(0.14, h * 0.2, 0.06, 0.02, 0.01, 1),
      latchMat
    );
    clasp.position.set(sx * (w * 0.28), h * 0.78, d * 0.51);
    g.add(clasp);

    // Tubular carry handles on ends
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (w * 0.52), h * 0.56, -d * 0.16),
      new THREE.Vector3(sx * (w * 0.58), h * 0.56, -d * 0.1),
      new THREE.Vector3(sx * (w * 0.58), h * 0.56, d * 0.1),
      new THREE.Vector3(sx * (w * 0.52), h * 0.56, d * 0.16),
    ]);
    const handle = new THREE.Mesh(
      new THREE.TubeGeometry(handleCurve, 6, 0.024, 6, false),
      latchMat
    );
    g.add(handle);
  }

  return g;
}

/**
 * Curved slot-machine cabinet profile extruded cleanly with beveled chrome trim.
 */
export function createSlotCabinetGeo(w = 0.72, h = 1.65, d = 0.68): THREE.BufferGeometry {
  const key = `slot:${w.toFixed(2)}:${h.toFixed(2)}:${d.toFixed(2)}`;
  return cached(key, () => {
    const s = new THREE.Shape();
    s.moveTo(-d * 0.48, 0);
    s.lineTo(d * 0.48, 0);
    s.lineTo(d * 0.5, h * 0.42);
    // Slanted player console lip
    s.lineTo(d * 0.32, h * 0.48);
    s.lineTo(d * 0.24, h * 0.84);
    // Curved rounded marquee top
    s.quadraticCurveTo(d * 0.18, h, -d * 0.08, h);
    s.lineTo(-d * 0.42, h * 0.94);
    s.quadraticCurveTo(-d * 0.52, h * 0.55, -d * 0.48, 0);
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: w - 0.08,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 6,
    });
    // Orient cabinet facing +Z with bottom at y = 0
    geo.rotateY(Math.PI / 2);
    geo.translate(-(w - 0.08) * 0.5, 0, 0);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Rounded desert adobe amphora / moisture jar using LatheGeometry. Bottom at y = 0.
 */
export function createDesertJarGeo(radius = 0.26, height = 0.72): THREE.BufferGeometry {
  const key = `jar:${radius.toFixed(2)}:${height.toFixed(2)}`;
  return cached(key, () => {
    const r = radius;
    const h = height;
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r * 0.58, 0),
      new THREE.Vector2(r * 0.96, h * 0.26),
      new THREE.Vector2(r * 1.0, h * 0.48),
      new THREE.Vector2(r * 0.62, h * 0.74),
      new THREE.Vector2(r * 0.44, h * 0.86),
      new THREE.Vector2(r * 0.58, h * 0.95),
      new THREE.Vector2(r * 0.52, h),
      new THREE.Vector2(r * 0.34, h * 0.94),
      new THREE.Vector2(0.001, h * 0.88),
    ];
    const geo = new THREE.LatheGeometry(pts, 12);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Sculpted rounded sandstone dome arch bench / booth seat cushion profile.
 */
export function createRoundedBenchCushionGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  return createBeveledBoxGeo(w, h, d, Math.min(w, d) * 0.24, Math.min(h * 0.3, 0.07), 2, TILE_METERS.CLOTH);
}
