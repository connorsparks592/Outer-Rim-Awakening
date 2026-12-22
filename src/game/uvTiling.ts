import * as THREE from 'three';

/**
 * World-space proportional tile sizes (meters per 1 full texture repeat)
 * so plazas, walls, arches, canopies, sand, and cargo read at crisp, uniform
 * late-PS2 texel density across every mesh regardless of dimensions.
 */
export const TILE_METERS = {
  STONE_WALL: 4.2,
  PAVING: 3.6,
  CANOPY: 2.2,
  CLOTH: 2.0,
  SAND: 10.0,
  CARGO: 1.5,
  METAL: 2.6,
  CANTINA_TILE: 3.4,
  CEILING: 3.8,
} as const;

const _shadowGeoCache = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
const _unitShadowPlane = new THREE.PlaneGeometry(2, 2);
_unitShadowPlane.rotateX(-Math.PI / 2);

/**
 * Adds a grounded soft contact/blob shadow decal slightly above y=0 under
 * stationary props, stalls, speeders, starships, and cantina furniture.
 */
export function addGroundContactShadow(
  parent: THREE.Object3D,
  shadowTex: THREE.Texture,
  radiusX: number,
  radiusZ = radiusX,
  opacity = 0.56,
  yOffset = 0.026
): THREE.Mesh {
  let baseMat = _shadowGeoCache.get(shadowTex);
  if (!baseMat || Math.abs(baseMat.opacity - opacity) > 0.02) {
    baseMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    if (Math.abs(opacity - 0.56) < 0.02) {
      _shadowGeoCache.set(shadowTex, baseMat);
    }
  }
  const mesh = new THREE.Mesh(_unitShadowPlane, baseMat);
  mesh.scale.set(radiusX, 1, radiusZ);
  mesh.position.y = yOffset;
  mesh.renderOrder = 1;
  mesh.userData.dynamic = true; // Keep out of opaque static batching
  parent.add(mesh);
  return mesh;
}

/**
 * Rewrites BoxGeometry UVs proportionally to actual box dimensions (w, h, d)
 * in world meters so neither 1.6m piers nor 180m slabs stretch or band.
 */
export function applyWorldBoxUVs<T extends THREE.BufferGeometry>(
  geo: T,
  width: number,
  height: number,
  depth: number,
  tileU: number,
  tileV = tileU
): T {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  if (!pos || !norm || !uv) return geo;

  const invU = 1 / Math.max(0.01, tileU);
  const invV = 1 / Math.max(0.01, tileV);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));

    let u: number;
    let v: number;
    if (nx >= 0.5) {
      // ±X faces: Z across horizontal, Y vertical
      u = (z + depth * 0.5) * invU;
      v = (y + height * 0.5) * invV;
    } else if (ny >= 0.5) {
      // ±Y faces: X across horizontal, Z across depth
      u = (x + width * 0.5) * invU;
      v = (z + depth * 0.5) * invV;
    } else {
      // ±Z faces: X across horizontal, Y vertical
      u = (x + width * 0.5) * invU;
      v = (y + height * 0.5) * invV;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Scales PlaneGeometry / CircleGeometry / RingGeometry UVs by real world width/height
 * so canopies, roads, terraces, and circular floors share consistent texel scale.
 */
export function applyWorldPlaneUVs<T extends THREE.BufferGeometry>(
  geo: T,
  width: number,
  height: number,
  tileU: number,
  tileV = tileU
): T {
  const uv = geo.getAttribute('uv');
  if (!uv) return geo;
  const scaleU = width / Math.max(0.01, tileU);
  const scaleV = height / Math.max(0.01, tileV);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Applies world-proportional UVs to CylinderGeometry/ConeGeometry side walls
 * (by circumference 2*pi*r and height) and planar world projection on top/bottom caps.
 */
export function applyWorldCylinderUVs<T extends THREE.BufferGeometry>(
  geo: T,
  radius: number,
  height: number,
  tileU: number,
  tileV = tileU
): T {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  if (!pos || !norm || !uv) return geo;

  const invU = 1 / Math.max(0.01, tileU);
  const invV = 1 / Math.max(0.01, tileV);
  const circum = Math.PI * 2 * Math.max(0.05, radius);

  for (let i = 0; i < pos.count; i++) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.72) {
      uv.setXY(i, (pos.getX(i) + radius) * invU, (pos.getZ(i) + radius) * invU);
    } else {
      uv.setXY(i, uv.getX(i) * circum * invU, uv.getY(i) * height * invV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Triplanar local/world-space UV projection for extruded archways, sculpted dunes,
 * buttresses, domes, and wedges without planar distortion or pinched seams.
 */
export function applyTriplanarWorldUVs<T extends THREE.BufferGeometry>(
  geo: T,
  tileU: number,
  tileV = tileU
): T {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const norm = geo.getAttribute('normal');
  let uv = geo.getAttribute('uv');
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute('uv', uv);
  }
  if (!geo.boundingBox) geo.computeBoundingBox();
  const minY = geo.boundingBox ? geo.boundingBox.min.y : 0;

  const invU = 1 / Math.max(0.01, tileU);
  const invV = 1 / Math.max(0.01, tileV);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - minY;
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uv.setXY(i, x * invU, z * invU);
    } else if (az >= ax) {
      uv.setXY(i, x * invU, y * invV);
    } else {
      uv.setXY(i, z * invU, y * invV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Projects crisp planar facial UVs onto the front (+X before -PI/2 Y-rotation)
 * hemisphere of a humanoid head SphereGeometry while clamping back-of-head vertices
 * into clean skin-tone margin so eyes/lips never smear or wrap across poles.
 */
export function projectFrontHemisphereFaceUVs<T extends THREE.BufferGeometry>(
  geo: T,
  halfSpanZ = 0.115,
  halfSpanY = 0.125
): T {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return geo;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (x > 0.004) {
      // Front face hemisphere: map Z across horizontal face width and Y across height
      // Feature window in getFaceTexture sits comfortably inside [0.22..0.78]
      const u = THREE.MathUtils.clamp(0.5 - (z / (halfSpanZ * 2)) * 0.62, 0.06, 0.94);
      const v = THREE.MathUtils.clamp(0.5 + (y / (halfSpanY * 2)) * 0.68, 0.06, 0.94);
      uv.setXY(i, u, v);
    } else {
      // Back & crown of head: clean uniform upper-skin sample away from eyes/lips
      const edgeU = z >= 0 ? 0.07 : 0.93;
      const edgeV = THREE.MathUtils.clamp(0.5 + (y / (halfSpanY * 2)) * 0.38, 0.25, 0.85);
      uv.setXY(i, edgeU, edgeV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}
