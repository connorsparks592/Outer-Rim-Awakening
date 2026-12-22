import * as THREE from 'three';

export interface CharPBRMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function shadeHex(hex: number, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`;
}

function rgbaHex(hex: number, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

let charAnisotropy = 4;

export function setCharacterTextureAnisotropy(aniso: number) {
  charAnisotropy = Math.max(1, aniso);
}

function finalizeCharTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = charAnisotropy;
  t.needsUpdate = true;
  return t;
}

function buildCharNormalFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [nC, nCtx] = makeCanvas(w);
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sample = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);
  return finalizeCharTex(nC, repeatX, repeatY, false);
}

const cache = new Map<string, THREE.CanvasTexture>();
const pbrCache = new Map<string, CharPBRMaps>();

export function disposeCharacterTextureCache() {
  cache.forEach((t) => t.dispose());
  cache.clear();
  pbrCache.forEach((bundle) => {
    bundle.map.dispose();
    bundle.normalMap.dispose();
    bundle.roughnessMap.dispose();
    bundle.metalnessMap?.dispose();
  });
  pbrCache.clear();
}

/**
 * 512x512 procedural late-PS2 / OG Xbox Star Wars armor plate PBR bundle:
 * Panel seams, bevel highlights, rivets, edge-wear chipping, carbon scoring,
 * lower-leg Tatooine sand dust gradient, plus matching normal, roughness, and metalness maps.
 */
export function getArmorPBR(
  baseHex: number,
  accentHex: number,
  dustAmount = 0.28,
  withMarking = false
): CharPBRMaps {
  const key = `armor_${baseHex.toString(16)}_${accentHex.toString(16)}_${dustAmount.toFixed(2)}_${withMarking ? 1 : 0}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const S = 512;
  const DS = 256;
  const kScale = DS / S;

  const [c, ctx] = makeCanvas(S);
  const [hc, hCtx] = makeCanvas(DS);
  const [rc, rCtx] = makeCanvas(DS);
  const [mc, mCtx] = makeCanvas(DS);
  const rand = makeRng(hashStr(key));

  // Brushed directional metallic base gradient (classic PS2 top-down AO baked into armor)
  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0.0, shadeHex(baseHex, 1.18));
  bg.addColorStop(0.45, shadeHex(baseHex, 1.0));
  bg.addColorStop(0.82, shadeHex(baseHex, 0.78));
  bg.addColorStop(1.0, shadeHex(baseHex, 0.62));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  hCtx.fillStyle = '#9c9c9c';
  hCtx.fillRect(0, 0, DS, DS);
  rCtx.fillStyle = '#5c5c5c'; // Bare brushed beskar/durasteel roughness ~0.36
  rCtx.fillRect(0, 0, DS, DS);
  mCtx.fillStyle = '#dcdcdc'; // High metalness ~0.86 on bare armor plates
  mCtx.fillRect(0, 0, DS, DS);

  // Fine brushed metal horizontal micro-grain
  for (let y = 0; y < S; y += 2) {
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, S, 1);
  }
  for (let y = 0; y < DS; y += 2) {
    rCtx.fillStyle = rand() > 0.5 ? 'rgba(72,72,72,0.34)' : 'rgba(118,118,118,0.3)';
    rCtx.fillRect(0, y, DS, 1);
  }

  // Painted armor panel grid seams with bright bevel edge & dark shadow groove
  const panels: [number, number, number, number][] = [
    [20, 20, 228, 216],
    [264, 20, 228, 216],
    [20, 256, 472, 112],
    [20, 388, 220, 104],
    [260, 388, 232, 104],
  ];
  panels.forEach(([x, y, w, h]) => {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.84)';
    ctx.lineWidth = 5.5;
    ctx.strokeRect(x, y, w, h);

    // Top-left specular bevel edge
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.32)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + h - 4);
    ctx.lineTo(x + 4, y + 4);
    ctx.lineTo(x + w - 4, y + 4);
    ctx.stroke();

    const dx = x * kScale;
    const dy = y * kScale;
    const dw = w * kScale;
    const dh = h * kScale;
    hCtx.strokeStyle = '#303030';
    hCtx.lineWidth = 3;
    hCtx.strokeRect(dx, dy, dw, dh);
    rCtx.strokeStyle = '#c8c8c8'; // Grime seam is matte
    rCtx.lineWidth = 3;
    rCtx.strokeRect(dx, dy, dw, dh);
    mCtx.strokeStyle = '#484848'; // Non-metallic grime seam
    mCtx.lineWidth = 3;
    mCtx.strokeRect(dx, dy, dw, dh);

    // Corner rivets
    for (const [rx, ry] of [
      [x + 16, y + 16],
      [x + w - 16, y + 16],
      [x + 16, y + h - 16],
      [x + w - 16, y + h - 16],
    ]) {
      ctx.fillStyle = 'rgba(20, 20, 24, 0.68)';
      ctx.beginPath();
      ctx.arc(rx + 1.5, ry + 1.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 240, 248, 0.5)';
      ctx.beginPath();
      ctx.arc(rx, ry, 3.4, 0, Math.PI * 2);
      ctx.fill();

      hCtx.fillStyle = '#efefef';
      hCtx.beginPath();
      hCtx.arc(rx * kScale, ry * kScale, 2.2, 0, Math.PI * 2);
      hCtx.fill();
      rCtx.fillStyle = '#323232';
      rCtx.beginPath();
      rCtx.arc(rx * kScale, ry * kScale, 2.2, 0, Math.PI * 2);
      rCtx.fill();
      mCtx.fillStyle = '#f5f5f5';
      mCtx.beginPath();
      mCtx.arc(rx * kScale, ry * kScale, 2.2, 0, Math.PI * 2);
      mCtx.fill();
    }
  });

  // Optional painted squad stripe / geometric shoulder marking (painted enamel is slightly higher roughness than bare metal)
  if (withMarking) {
    ctx.fillStyle = rgbaHex(accentHex, 0.9);
    ctx.fillRect(0, 88, S, 44);
    ctx.fillStyle = rgbaHex(accentHex, 0.72);
    ctx.beginPath();
    ctx.moveTo(212, 268);
    ctx.lineTo(300, 268);
    ctx.lineTo(328, 356);
    ctx.lineTo(184, 356);
    ctx.closePath();
    ctx.fill();

    rCtx.fillStyle = '#8e8e8e';
    rCtx.fillRect(0, 44, DS, 22);
    mCtx.fillStyle = '#686868';
    mCtx.fillRect(0, 44, DS, 22);

    // Chip marks revealing bare metal under paint
    for (let i = 0; i < 48; i++) {
      const cx = rand() * S;
      const cy = 88 + rand() * 44;
      const cw = 4 + rand() * 10;
      const ch = 2 + rand() * 4;
      ctx.fillStyle = shadeHex(baseHex, 1.18);
      ctx.fillRect(cx, cy, cw, ch);
      rCtx.fillStyle = '#404040';
      rCtx.fillRect(cx * kScale, cy * kScale, cw * kScale, ch * kScale);
      mCtx.fillStyle = '#ebebeb';
      mCtx.fillRect(cx * kScale, cy * kScale, cw * kScale, ch * kScale);
    }
  }

  // Carbon-scoring blaster grazes & metallic edge-wear scratches
  for (let i = 0; i < 14; i++) {
    const sx = rand() * (S - 48) + 24;
    const sy = rand() * (S - 64) + 24;
    const r = 8 + rand() * 28;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    sg.addColorStop(0, 'rgba(18, 16, 14, 0.44)');
    sg.addColorStop(1, 'rgba(18, 16, 14, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

    const dsx = sx * kScale;
    const dsy = sy * kScale;
    const dr = r * kScale;
    const rsg = rCtx.createRadialGradient(dsx, dsy, 0, dsx, dsy, dr);
    rsg.addColorStop(0, 'rgba(218, 218, 218, 0.72)');
    rsg.addColorStop(1, 'rgba(218, 218, 218, 0)');
    rCtx.fillStyle = rsg;
    rCtx.fillRect(dsx - dr, dsy - dr, dr * 2, dr * 2);
  }

  ctx.strokeStyle = 'rgba(235, 240, 246, 0.52)';
  ctx.lineWidth = 1.6;
  rCtx.strokeStyle = '#2e2e2e';
  rCtx.lineWidth = 1;
  mCtx.strokeStyle = '#f6f6f6';
  mCtx.lineWidth = 1;
  for (let i = 0; i < 34; i++) {
    const x1 = rand() * S;
    const y1 = rand() * S;
    const len = 12 + rand() * 40;
    const ang = (rand() - 0.5) * 1.4;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(x1 * kScale, y1 * kScale);
    rCtx.lineTo(x2 * kScale, y2 * kScale);
    rCtx.stroke();

    mCtx.beginPath();
    mCtx.moveTo(x1 * kScale, y1 * kScale);
    mCtx.lineTo(x2 * kScale, y2 * kScale);
    mCtx.stroke();
  }

  // Tatooine sandstone dust accumulating near lower armor plates / greaves
  if (dustAmount > 0.01) {
    const dust = ctx.createLinearGradient(0, 290, 0, S);
    dust.addColorStop(0, 'rgba(196, 152, 98, 0)');
    dust.addColorStop(0.65, `rgba(196, 152, 98, ${dustAmount * 0.65})`);
    dust.addColorStop(1, `rgba(176, 128, 76, ${dustAmount})`);
    ctx.fillStyle = dust;
    ctx.fillRect(0, 290, S, S - 290);

    const rdust = rCtx.createLinearGradient(0, 145, 0, DS);
    rdust.addColorStop(0, 'rgba(235, 235, 235, 0)');
    rdust.addColorStop(1, `rgba(235, 235, 235, ${Math.min(0.95, dustAmount * 2.2)})`);
    rCtx.fillStyle = rdust;
    rCtx.fillRect(0, 145, DS, DS - 145);

    const mdust = mCtx.createLinearGradient(0, 145, 0, DS);
    mdust.addColorStop(0, 'rgba(30, 30, 30, 0)');
    mdust.addColorStop(1, `rgba(30, 30, 30, ${Math.min(0.9, dustAmount * 2.1)})`);
    mCtx.fillStyle = mdust;
    mCtx.fillRect(0, 145, DS, DS - 145);
  }

  const bundle: CharPBRMaps = {
    map: finalizeCharTex(c, 1, 1, true),
    normalMap: buildCharNormalFromHeight(hc, 1.35, 1, 1),
    roughnessMap: finalizeCharTex(rc, 1, 1, false),
    metalnessMap: finalizeCharTex(mc, 1, 1, false),
  };
  pbrCache.set(key, bundle);
  return bundle;
}

export function getArmorTexture(
  baseHex: number,
  accentHex: number,
  dustAmount = 0.28,
  withMarking = false
): THREE.CanvasTexture {
  return getArmorPBR(baseHex, accentHex, dustAmount, withMarking).map;
}

/**
 * 512x512 procedural cloth/leather PBR bundle with woven grain, pebbled hide,
 * stitching lines, baked crease AO, weathered hems, plus normal & roughness maps.
 */
export function getClothPBR(
  baseHex: number,
  stitchHex: number,
  isLeather = false,
  dustAmount = 0.24
): CharPBRMaps {
  const key = `cloth_${baseHex.toString(16)}_${stitchHex.toString(16)}_${isLeather ? 1 : 0}_${dustAmount.toFixed(2)}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const S = 512;
  const DS = 256;
  const kScale = DS / S;

  const [c, ctx] = makeCanvas(S);
  const [hc, hCtx] = makeCanvas(DS);
  const [rc, rCtx] = makeCanvas(DS);
  const rand = makeRng(hashStr(key));

  // Top-lit -> bottom-dark AO gradient (classic PS2 hand-painted lighting depth)
  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, shadeHex(baseHex, 1.16));
  bg.addColorStop(0.55, shadeHex(baseHex, 0.98));
  bg.addColorStop(1, shadeHex(baseHex, 0.7));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  hCtx.fillStyle = '#848484';
  hCtx.fillRect(0, 0, DS, DS);
  rCtx.fillStyle = isLeather ? '#aeaeae' : '#e6e6e6'; // Leather ~0.68, matte wool/linen ~0.90
  rCtx.fillRect(0, 0, DS, DS);

  if (isLeather) {
    // Pebbled leather grain + sheen creases
    for (let i = 0; i < 1200; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const r = 1.6 + rand() * 3.6;
      const light = rand() > 0.5;
      ctx.fillStyle = light ? 'rgba(255,240,220,0.05)' : 'rgba(0,0,0,0.085)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      hCtx.fillStyle = light ? 'rgba(205,205,205,0.28)' : 'rgba(72,72,72,0.28)';
      hCtx.beginPath();
      hCtx.arc(x * kScale, y * kScale, Math.max(1, r * kScale), 0, Math.PI * 2);
      hCtx.fill();
    }
    // Worn crease highlights (burnished leather is smoother ~0.52 roughness)
    for (let i = 0; i < 20; i++) {
      const y = 32 + rand() * (S - 64);
      const cy1 = y + (rand() - 0.5) * 34;
      const cy2 = y + (rand() - 0.5) * 34;
      const isHi = rand() > 0.45;
      ctx.strokeStyle = isHi ? 'rgba(255,228,195,0.14)' : 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 3 + rand() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, cy1, 340, cy2, S, y);
      ctx.stroke();

      rCtx.strokeStyle = isHi ? 'rgba(132,132,132,0.45)' : 'rgba(202,202,202,0.4)';
      rCtx.lineWidth = 2.5;
      rCtx.beginPath();
      rCtx.moveTo(0, y * kScale);
      rCtx.bezierCurveTo(85, cy1 * kScale, 170, cy2 * kScale, DS, y * kScale);
      rCtx.stroke();
    }
  } else {
    // Tight woven linen/wool crosshatch
    for (let y = 0; y < S; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, S, 1.5);
    }
    for (let x = 0; x < S; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(x, 0, 1.5, S);
    }
    for (let y = 0; y < DS; y += 3) {
      hCtx.fillStyle = y % 6 === 0 ? '#a2a2a2' : '#686868';
      hCtx.fillRect(0, y, DS, 1);
    }
    for (let x = 0; x < DS; x += 4) {
      hCtx.fillStyle = x % 8 === 0 ? 'rgba(180,180,180,0.35)' : 'rgba(72,72,72,0.35)';
      hCtx.fillRect(x, 0, 1, DS);
    }
    // Soft vertical drape fold AO shadows & crest highlights (crisp in flat shade)
    for (let i = 0; i < 8; i++) {
      const fx = i * 64 + 24 + (rand() - 0.5) * 18;
      const fg = ctx.createLinearGradient(fx - 28, 0, fx + 28, 0);
      fg.addColorStop(0, 'rgba(255, 240, 215, 0.06)');
      fg.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)');
      fg.addColorStop(1, 'rgba(255, 240, 215, 0.05)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx - 28, 0, 56, S);
    }
  }

  // Tailored seam & dashed stitching borders
  ctx.strokeStyle = 'rgba(0,0,0,0.36)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(16, 16, S - 32, S - 32);
  ctx.strokeStyle = rgbaHex(stitchHex, 0.74);
  ctx.lineWidth = 2.6;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(28, 28, S - 56, S - 56);
  ctx.beginPath();
  ctx.moveTo(S / 2, 28);
  ctx.lineTo(S / 2, S - 28);
  ctx.stroke();
  ctx.setLineDash([]);

  hCtx.strokeStyle = '#383838';
  hCtx.lineWidth = 2.5;
  hCtx.strokeRect(8, 8, DS - 16, DS - 16);

  // Embroidered lower hem band
  ctx.fillStyle = rgbaHex(stitchHex, 0.52);
  ctx.fillRect(0, 452, S, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(0, 468, S, 8);

  // Subtle desert dust creeping up from hem
  if (dustAmount > 0.01) {
    const dust = ctx.createLinearGradient(0, 350, 0, S);
    dust.addColorStop(0, 'rgba(198, 155, 102, 0)');
    dust.addColorStop(1, `rgba(182, 134, 82, ${dustAmount})`);
    ctx.fillStyle = dust;
    ctx.fillRect(0, 350, S, S - 350);

    const rd = rCtx.createLinearGradient(0, 175, 0, DS);
    rd.addColorStop(0, 'rgba(242, 242, 242, 0)');
    rd.addColorStop(1, `rgba(242, 242, 242, ${Math.min(0.85, dustAmount * 2.0)})`);
    rCtx.fillStyle = rd;
    rCtx.fillRect(0, 175, DS, DS - 175);
  }

  const bundle: CharPBRMaps = {
    map: finalizeCharTex(c, 1, 1, true),
    normalMap: buildCharNormalFromHeight(hc, isLeather ? 1.15 : 1.0, 1, 1),
    roughnessMap: finalizeCharTex(rc, 1, 1, false),
  };
  pbrCache.set(key, bundle);
  return bundle;
}

export function getClothTexture(
  baseHex: number,
  stitchHex: number,
  isLeather = false,
  dustAmount = 0.24
): THREE.CanvasTexture {
  return getClothPBR(baseHex, stitchHex, isLeather, dustAmount).map;
}

/**
 * 512x512 painterly late-PS2 Star Wars character face texture:
 * Warm shading, sculpted brow shadow, nose bridge highlight, expressive irises + catchlights,
 * optional grizzled stubble, scar, or beauty mark/lip tint.
 */
export function getFaceTexture(opts: {
  skinHex: number;
  eyeHex: number;
  browHex: number;
  stubble?: boolean;
  scar?: boolean;
  feminine?: boolean;
  weathered?: boolean;
}): THREE.CanvasTexture {
  const key = `face512_${opts.skinHex.toString(16)}_${opts.eyeHex.toString(16)}_${opts.browHex.toString(16)}_${opts.stubble ? 1 : 0}_${opts.scar ? 1 : 0}_${opts.feminine ? 1 : 0}_${opts.weathered ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const S = 512;
  const [c, ctx] = makeCanvas(S);
  const rand = makeRng(hashStr(key));

  // Skin base with subtle vertical contour shading
  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, shadeHex(opts.skinHex, 0.92));
  bg.addColorStop(0.35, shadeHex(opts.skinHex, 1.08));
  bg.addColorStop(0.75, shadeHex(opts.skinHex, 0.96));
  bg.addColorStop(1, shadeHex(opts.skinHex, 0.72));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Subtle organic skin pore texture
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,244,230,0.035)' : 'rgba(90,48,30,0.04)';
    ctx.fillRect(140 + rand() * 232, 120 + rand() * 260, 2, 2);
  }

  const cheek = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  cheek(204, 276, 44, opts.feminine ? 'rgba(195, 92, 86, 0.28)' : 'rgba(170, 92, 74, 0.16)');
  cheek(308, 276, 44, opts.feminine ? 'rgba(195, 92, 86, 0.28)' : 'rgba(170, 92, 74, 0.16)');

  // Brow & orbital eye socket shadow
  cheek(216, 216, 44, 'rgba(62, 34, 22, 0.34)');
  cheek(296, 216, 44, 'rgba(62, 34, 22, 0.34)');

  // Nose bridge highlight & subtle nostril shadow
  ctx.fillStyle = 'rgba(255, 240, 220, 0.28)';
  ctx.beginPath();
  ctx.ellipse(256, 244, 12, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(68, 36, 22, 0.38)';
  ctx.beginPath();
  ctx.ellipse(256, 282, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive painted eyes + layered iris depth + crisp catchlights
  for (const ex of [216, 296]) {
    ctx.fillStyle = '#ede7de';
    ctx.beginPath();
    ctx.ellipse(ex, 220, 19, 10.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Limbal ring + radial iris depth
    const irisGrad = ctx.createRadialGradient(ex, 218, 2, ex, 220, 9.5);
    irisGrad.addColorStop(0, shadeHex(opts.eyeHex, 1.35));
    irisGrad.addColorStop(0.68, shadeHex(opts.eyeHex, 1.0));
    irisGrad.addColorStop(1, '#101824');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, 220, 9.2, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#0c0f16';
    ctx.beginPath();
    ctx.arc(ex, 220, 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Specular catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 3.5, 216.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash / lid shadow
    ctx.strokeStyle = opts.feminine ? '#1e1312' : '#2d1c14';
    ctx.lineWidth = opts.feminine ? 6.2 : 4.2;
    ctx.beginPath();
    ctx.ellipse(ex, 219, 20, 10.4, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }

  // Painted eyebrows
  ctx.strokeStyle = shadeHex(opts.browHex, 0.9);
  ctx.lineWidth = opts.feminine ? 5.6 : 8.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(190, 194);
  ctx.quadraticCurveTo(216, 184, 240, 192);
  ctx.moveTo(272, 192);
  ctx.quadraticCurveTo(296, 184, 322, 194);
  ctx.stroke();

  // Mouth / lips
  ctx.fillStyle = opts.feminine ? 'rgba(176, 82, 78, 0.78)' : 'rgba(132, 72, 62, 0.56)';
  ctx.beginPath();
  ctx.ellipse(256, 324, 24, opts.feminine ? 8.8 : 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58, 28, 22, 0.58)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(232, 324);
  ctx.quadraticCurveTo(256, 328, 280, 324);
  ctx.stroke();

  // Optional grizzled stubble across jaw
  if (opts.stubble) {
    for (let i = 0; i < 820; i++) {
      const x = 180 + rand() * 152;
      const y = 296 + rand() * 104;
      if (Math.hypot((x - 256) * 0.95, y - 332) < 84) {
        ctx.fillStyle = 'rgba(38, 28, 22, 0.28)';
        ctx.fillRect(x, y, 2.2, 3.4);
      }
    }
  }

  // Optional weathered cheek/eye lines
  if (opts.weathered) {
    ctx.strokeStyle = 'rgba(72, 42, 26, 0.24)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(208, 164);
    ctx.quadraticCurveTo(256, 158, 304, 164);
    ctx.moveTo(192, 252);
    ctx.lineTo(212, 292);
    ctx.moveTo(320, 252);
    ctx.lineTo(300, 292);
    ctx.stroke();
  }

  // Optional bounty hunter cheek scar
  if (opts.scar) {
    ctx.strokeStyle = 'rgba(130, 58, 48, 0.62)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(292, 188);
    ctx.lineTo(308, 268);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 228, 206, 0.35)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(296, 188);
    ctx.lineTo(312, 268);
    ctx.stroke();
  }

  const tex = finalizeCharTex(c, 1, 1, true);
  cache.set(key, tex);
  return tex;
}

/**
 * 512x512 brushed droid chassis PBR bundle with heat vents, circular joint collars,
 * oil grime streaks, plus normal, roughness, and metalness maps.
 */
export function getDroidPBR(baseHex: number, trimHex: number): CharPBRMaps {
  const key = `droid_${baseHex.toString(16)}_${trimHex.toString(16)}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const S = 512;
  const DS = 256;
  const kScale = DS / S;

  const [c, ctx] = makeCanvas(S);
  const [hc, hCtx] = makeCanvas(DS);
  const [rc, rCtx] = makeCanvas(DS);
  const [mc, mCtx] = makeCanvas(DS);
  const rand = makeRng(hashStr(key));

  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, shadeHex(baseHex, 1.25));
  bg.addColorStop(0.5, shadeHex(baseHex, 1.0));
  bg.addColorStop(1, shadeHex(baseHex, 0.68));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  hCtx.fillStyle = '#9e9e9e';
  hCtx.fillRect(0, 0, DS, DS);
  rCtx.fillStyle = '#484848'; // Sleek lacquered/brushed droid alloy (~0.28)
  rCtx.fillRect(0, 0, DS, DS);
  mCtx.fillStyle = '#e0e0e0'; // High metalness (~0.88)
  mCtx.fillRect(0, 0, DS, DS);

  // Horizontal lathe spin sheen lines
  for (let y = 0; y < S; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(0, y, S, 1.5);
  }
  for (let y = 0; y < DS; y += 2) {
    rCtx.fillStyle = rand() > 0.5 ? 'rgba(60,60,60,0.3)' : 'rgba(98,98,98,0.28)';
    rCtx.fillRect(0, y, DS, 1);
  }

  // Chassis plating seams
  ctx.strokeStyle = 'rgba(15, 16, 20, 0.68)';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(24, 32, 464, 184);
  ctx.strokeRect(24, 240, 220, 232);
  ctx.strokeRect(268, 240, 220, 232);

  hCtx.strokeStyle = '#323232';
  hCtx.lineWidth = 3;
  hCtx.strokeRect(12, 16, 232, 92);
  hCtx.strokeRect(12, 120, 110, 116);
  hCtx.strokeRect(134, 120, 110, 116);

  // Cooling vent louvers (dark recessed crevices)
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(15, 18, 22, 0.84)';
    ctx.fillRect(64, 280 + i * 26, 136, 12);
    ctx.fillStyle = rgbaHex(trimHex, 0.45);
    ctx.fillRect(64, 292 + i * 26, 136, 4);

    hCtx.fillStyle = '#222222';
    hCtx.fillRect(32, 140 + i * 13, 68, 6);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(32, 140 + i * 13, 68, 6);
    mCtx.fillStyle = '#505050';
    mCtx.fillRect(32, 140 + i * 13, 68, 6);
  }

  // Accent telemetry stripe + circular socket collar
  ctx.fillStyle = rgbaHex(trimHex, 0.85);
  ctx.fillRect(24, 108, 464, 24);
  ctx.strokeStyle = rgbaHex(trimHex, 0.9);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(378, 356, 48, 0, Math.PI * 2);
  ctx.stroke();

  hCtx.strokeStyle = '#dcdcdc';
  hCtx.lineWidth = 4;
  hCtx.beginPath();
  hCtx.arc(189, 178, 24, 0, Math.PI * 2);
  hCtx.stroke();

  // Subtle oil streak grime (higher roughness, reduced metalness)
  for (let i = 0; i < 12; i++) {
    const x = 36 + rand() * 440;
    const y = 40 + rand() * 280;
    const w = 4 + rand() * 6;
    const h = 48 + rand() * 110;
    ctx.fillStyle = 'rgba(22, 18, 12, 0.24)';
    ctx.fillRect(x, y, w, h);
    rCtx.fillStyle = 'rgba(205, 205, 205, 0.6)';
    rCtx.fillRect(x * kScale, y * kScale, w * kScale, h * kScale);
    mCtx.fillStyle = 'rgba(60, 60, 60, 0.6)';
    mCtx.fillRect(x * kScale, y * kScale, w * kScale, h * kScale);
  }

  const bundle: CharPBRMaps = {
    map: finalizeCharTex(c, 1, 1, true),
    normalMap: buildCharNormalFromHeight(hc, 1.35, 1, 1),
    roughnessMap: finalizeCharTex(rc, 1, 1, false),
    metalnessMap: finalizeCharTex(mc, 1, 1, false),
  };
  pbrCache.set(key, bundle);
  return bundle;
}

export function getDroidTexture(baseHex: number, trimHex: number): THREE.CanvasTexture {
  return getDroidPBR(baseHex, trimHex).map;
}

/**
 * 256x256 organic late-PS2 skin PBR bundle (human & alien epidermis):
 * Subtle warm/cool tonal variation, pores/reptilian scales, limb-crease AO,
 * and calibrated matte-organic normal + roughness maps.
 */
export function getSkinPBR(
  skinHex: number,
  roughness = 0.76,
  reptilian = false
): CharPBRMaps {
  const key = `skin_${skinHex.toString(16)}_${roughness.toFixed(2)}_${reptilian ? 1 : 0}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const S = 256;
  const [c, ctx] = makeCanvas(S);
  const [hc, hCtx] = makeCanvas(S);
  const [rc, rCtx] = makeCanvas(S);
  const rand = makeRng(hashStr(key));

  // Subtle baked limb-top highlight -> lower-edge AO shading
  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0.0, shadeHex(skinHex, 1.1));
  bg.addColorStop(0.55, shadeHex(skinHex, 1.0));
  bg.addColorStop(1.0, shadeHex(skinHex, 0.8));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  const baseRough = Math.max(80, Math.min(242, Math.round(roughness * 255)));
  rCtx.fillStyle = `rgb(${baseRough}, ${baseRough}, ${baseRough})`;
  rCtx.fillRect(0, 0, S, S);

  // Organic warm/cool mottled subsurface blush
  for (let i = 0; i < 24; i++) {
    const px = rand() * S;
    const py = rand() * S;
    const r = 18 + rand() * 34;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(255, 224, 200, 0.08)' : 'rgba(120, 56, 36, 0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  if (reptilian) {
    // Interlocking diamond scales for Rodian / Trandoshan skin
    for (let y = 0; y < S; y += 14) {
      for (let x = 0; x < S; x += 14) {
        const sx = x + ((y / 14) % 2) * 7;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 245, 200, 0.08)' : 'rgba(18, 28, 12, 0.14)';
        ctx.beginPath();
        ctx.arc(sx, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(12, 18, 8, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();

        hCtx.fillStyle = '#c4c4c4';
        hCtx.beginPath();
        hCtx.arc(sx, y, 4.5, 0, Math.PI * 2);
        hCtx.fill();
        rCtx.fillStyle = 'rgba(130, 130, 130, 0.35)';
        rCtx.beginPath();
        rCtx.arc(sx, y, 4.2, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  } else {
    // Fine skin pores & subtle freckling
    for (let i = 0; i < 900; i++) {
      const px = rand() * S;
      const py = rand() * S;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 242, 224, 0.04)' : 'rgba(92, 48, 28, 0.045)';
      ctx.fillRect(px, py, 2, 2);
      if (i % 3 === 0) {
        hCtx.fillStyle = rand() > 0.5 ? 'rgba(148,148,148,0.3)' : 'rgba(112,112,112,0.3)';
        hCtx.fillRect(px, py, 2, 2);
      }
    }
  }

  const bundle: CharPBRMaps = {
    map: finalizeCharTex(c, 1, 1, true),
    normalMap: buildCharNormalFromHeight(hc, reptilian ? 1.45 : 0.75, 1, 1),
    roughnessMap: finalizeCharTex(rc, 1, 1, false),
  };
  pbrCache.set(key, bundle);
  return bundle;
}
