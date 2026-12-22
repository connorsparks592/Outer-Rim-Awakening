import * as THREE from 'three';
import type { TextureLibrary } from './textures';

/**
 * Converts legacy MeshPhongMaterial / MeshLambertMaterial trees into calibrated
 * MeshStandardMaterial PBR materials so Three.js RoomEnvironment IBL reflections
 * give metals, brass, glass, stone, and cloth authentic PS2-remaster shading.
 * Preserves shared material instances via a WeakMap/Map cache and disposes
 * originals only when requested.
 */
export function upgradeTreeToPBR(
  root: THREE.Object3D,
  tex: TextureLibrary,
  cache = new Map<THREE.Material, THREE.Material>()
): Map<THREE.Material, THREE.Material> {
  const metalMaps = new Set<THREE.Texture>([tex.metalPlating]);
  const stoneMaps = new Set<THREE.Texture>([
    tex.stoneWallArcade,
    tex.cobblestonePaving,
    tex.cantinaMosaic,
    tex.desertSand,
    tex.ceilingPlaster,
  ]);
  const clothMaps = new Set<THREE.Texture>([
    tex.tarpStriped,
    tex.clothFabric,
    tex.tapestryBanner,
    tex.carpetMedallion,
    tex.foliageCanopy,
    tex.foliageCanopyWarm,
  ]);
  const woodMaps = new Set<THREE.Texture>([tex.barkWood]);

  const convertOne = (mat: THREE.Material): THREE.Material => {
    const cached = cache.get(mat);
    if (cached) return cached;

    if (
      (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
      (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial ||
      (mat as THREE.ShaderMaterial).isShaderMaterial ||
      (mat as THREE.SpriteMaterial).isSpriteMaterial ||
      (mat as THREE.PointsMaterial).isPointsMaterial
    ) {
      return mat;
    }

    const isPhong = (mat as THREE.MeshPhongMaterial).isMeshPhongMaterial;
    const isLambert = (mat as THREE.MeshLambertMaterial).isMeshLambertMaterial;
    if (!isPhong && !isLambert) return mat;

    const src = mat as THREE.MeshPhongMaterial & THREE.MeshLambertMaterial;
    const shininess = isPhong ? src.shininess ?? 30 : 4;
    const hasMap = Boolean(src.map);

    let roughness = 0.88;
    let metalness = 0.02;
    let roughnessMap: THREE.Texture | null = null;
    let metalnessMap: THREE.Texture | null = null;
    let normalMap: THREE.Texture | null = src.normalMap ?? null;

    if (src.map && metalMaps.has(src.map)) {
      roughnessMap = tex.metalPlatingRoughness;
      metalnessMap = tex.metalPlatingMetalness;
      normalMap = normalMap ?? tex.metalPlatingNormal;
      metalness = shininess >= 68 ? 1.0 : 0.84;
      roughness = shininess >= 68 ? 0.78 : 0.94;
    } else if (src.map && src.map === tex.cargoStripe) {
      // Satin/worn painted durasteel frames & shipping containers
      roughnessMap = tex.cargoRoughness;
      normalMap = normalMap ?? tex.cargoNormal;
      roughness = 0.88;
      metalness = 0.28;
    } else if (src.map && stoneMaps.has(src.map)) {
      metalness = src.map === tex.cantinaMosaic ? 0.04 : 0.01;
      if (src.map === tex.stoneWallArcade) {
        roughnessMap = tex.stoneWallRoughness;
        normalMap = normalMap ?? tex.stoneWallNormal;
        roughness = 1.0;
      } else if (src.map === tex.cobblestonePaving) {
        roughnessMap = tex.cobblestoneRoughness;
        normalMap = normalMap ?? tex.cobblestoneNormal;
        roughness = 1.0;
      } else if (src.map === tex.cantinaMosaic) {
        roughnessMap = tex.cantinaMosaicRoughness;
        normalMap = normalMap ?? tex.cantinaMosaicNormal;
        roughness = 1.0;
      } else if (src.map === tex.desertSand) {
        roughnessMap = tex.desertSandRoughness;
        normalMap = normalMap ?? tex.desertSandNormal;
        roughness = 1.0;
      } else {
        normalMap = normalMap ?? tex.ceilingNormal;
        roughness = 0.95;
      }
    } else if (src.map && clothMaps.has(src.map)) {
      // Crisp dry matte woven awnings, banners, robes, canopies
      metalness = 0.0;
      roughness = 0.95;
      if (src.map === tex.tarpStriped) {
        normalMap = normalMap ?? tex.tarpNormal;
      } else if (src.map === tex.clothFabric) {
        normalMap = normalMap ?? tex.clothNormal;
      }
    } else if (src.map && woodMaps.has(src.map)) {
      // Satin-oiled timber indoors vs sun-dried rough bark
      roughnessMap = tex.barkRoughness;
      normalMap = normalMap ?? tex.barkNormal;
      metalness = 0.03;
      roughness = isPhong && shininess >= 30 ? 0.56 : 1.0;
    } else if (src.transparent && src.opacity < 0.9) {
      // Clear/tinted glass, energy shields, visors
      metalness = 0.22;
      roughness = 0.09;
    } else if (isPhong && shininess >= 72) {
      // Polished metal trim, visors, droids & glowing fixtures
      const hasGlow = Boolean(src.emissive && src.emissive.getHex() !== 0 && src.emissiveIntensity > 0.2);
      metalness = hasGlow ? 0.25 : 0.96;
      roughness = hasGlow ? 0.14 : 0.16;
    } else if (isPhong && shininess >= 38) {
      // Weathered satin-worn metal frames & speeder cowls
      metalness = hasMap ? 0.65 : 0.78;
      roughness = hasMap ? 0.32 : 0.28;
    } else if (isPhong && shininess >= 18) {
      // Satin/worn leather upholstery, trims & painted frames
      metalness = 0.12;
      roughness = 0.44;
    } else {
      // Matte stone, sand, plaster, fabric
      metalness = 0.04;
      roughness = 0.76;
    }

    const ns = src.normalScale
      ? new THREE.Vector2(Math.min(1.15, src.normalScale.x * 1.35), Math.min(1.15, src.normalScale.y * 1.35))
      : normalMap
      ? new THREE.Vector2(0.85, 0.85)
      : undefined;

    // Slight calibration so dark untextured metals read with crisp IBL sheen instead of flat black
    const nextColor = src.color ? src.color.clone() : new THREE.Color(0xffffff);
    if (metalness >= 0.65 && !metalnessMap && nextColor.r < 0.18 && nextColor.g < 0.18 && nextColor.b < 0.18) {
      nextColor.lerp(new THREE.Color(0x525d6b), 0.32);
    }

    const std = new THREE.MeshStandardMaterial({
      name: src.name,
      color: nextColor,
      map: src.map ?? null,
      normalMap,
      normalScale: ns,
      roughnessMap,
      metalnessMap,
      emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0x000000),
      emissiveMap: src.emissiveMap ?? null,
      emissiveIntensity: src.emissiveIntensity ?? 1,
      roughness,
      metalness,
      side: src.side,
      transparent: src.transparent,
      opacity: src.opacity,
      alphaTest: src.alphaTest,
      depthWrite: src.depthWrite,
      depthTest: src.depthTest,
      vertexColors: src.vertexColors,
      fog: src.fog,
    });

    cache.set(mat, std);
    return std;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => convertOne(m));
    } else {
      mesh.material = convertOne(mesh.material);
    }
  });

  return cache;
}
