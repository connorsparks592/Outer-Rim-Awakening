import * as THREE from 'three';

export interface TextureLibrary {
  cobblestonePaving: THREE.CanvasTexture;
  cobblestoneNormal: THREE.CanvasTexture;
  cobblestoneRoughness: THREE.CanvasTexture;
  cobblestoneSpecular: THREE.CanvasTexture;

  stoneWallArcade: THREE.CanvasTexture;
  stoneWallNormal: THREE.CanvasTexture;
  stoneWallRoughness: THREE.CanvasTexture;
  stoneWallSpecular: THREE.CanvasTexture;

  carvedBalustrade: THREE.CanvasTexture;
  stainedLatticeWindow: THREE.CanvasTexture;
  stainedLatticeEmissive: THREE.CanvasTexture;

  cantinaMosaic: THREE.CanvasTexture;
  cantinaMosaicNormal: THREE.CanvasTexture;
  cantinaMosaicRoughness: THREE.CanvasTexture;
  cantinaMosaicSpecular: THREE.CanvasTexture;
  carpetMedallion: THREE.CanvasTexture;

  desertSand: THREE.CanvasTexture;
  desertSandNormal: THREE.CanvasTexture;
  desertSandRoughness: THREE.CanvasTexture;

  metalPlating: THREE.CanvasTexture;
  metalPlatingNormal: THREE.CanvasTexture;
  metalPlatingRoughness: THREE.CanvasTexture;
  metalPlatingMetalness: THREE.CanvasTexture;
  metalPlatingSpecular: THREE.CanvasTexture;

  aurebeshSignAmber: THREE.CanvasTexture;
  aurebeshSignCyan: THREE.CanvasTexture;
  tapestryBanner: THREE.CanvasTexture;
  holoScreen: THREE.CanvasTexture;
  cargoStripe: THREE.CanvasTexture;
  cargoNormal: THREE.CanvasTexture;
  cargoRoughness: THREE.CanvasTexture;
  clothFabric: THREE.CanvasTexture;
  clothNormal: THREE.CanvasTexture;
  tarpStriped: THREE.CanvasTexture;
  tarpNormal: THREE.CanvasTexture;

  barkWood: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  barkRoughness: THREE.CanvasTexture;
  foliageCanopy: THREE.CanvasTexture;
  foliageCanopyWarm: THREE.CanvasTexture;
  hangingVines: THREE.CanvasTexture;

  blobShadow: THREE.CanvasTexture;
  blasterGlow: THREE.CanvasTexture;
  ceilingPlaster: THREE.CanvasTexture;
  ceilingNormal: THREE.CanvasTexture;

  faceScoundrel: THREE.CanvasTexture;
  faceCitizenWarm: THREE.CanvasTexture;
  faceMechanic: THREE.CanvasTexture;
  scoundrelTorso: THREE.CanvasTexture;
  scoundrelTrousers: THREE.CanvasTexture;
  citizenGownTeal: THREE.CanvasTexture;
  citizenGownOlive: THREE.CanvasTexture;
  citizenTunicSand: THREE.CanvasTexture;
  hairBlonde: THREE.CanvasTexture;
  hairChestnut: THREE.CanvasTexture;
  hunterArmor: THREE.CanvasTexture;
  skyDomePS2: THREE.CanvasTexture;
  crowdTier: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nC, nCtx] = makeCanvas(w, h);
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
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
  return finalizeTexture(nC, repeatX, repeatY, false, maxAnisotropy);
}

export function createProceduralTextures(maxAnisotropy: number): TextureLibrary {
  let seed = 7742;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // ==========================================================================
  // 1. MOS EISLEY SUN-BLEACHED SANDSTONE FLAGSTONE & DRIFTED SAND (512x512)
  // ==========================================================================
  const [cbC, cb] = makeCanvas(512, 512);
  const [cbHC, cbH] = makeCanvas(512, 512);
  const [cbRC, cbR] = makeCanvas(512, 512);
  const [cbSC, cbS] = makeCanvas(512, 512);

  // Warm orange-ochre windblown Tatooine sand filling joints cleanly
  cb.fillStyle = '#b85c24';
  cb.fillRect(0, 0, 512, 512);
  cbH.fillStyle = '#5c5c5c';
  cbH.fillRect(0, 0, 512, 512);
  cbR.fillStyle = '#f0f0f0';
  cbR.fillRect(0, 0, 512, 512);
  cbS.fillStyle = '#181818';
  cbS.fillRect(0, 0, 512, 512);

  // Varied orange-sandstone paving slabs (organic running-bond ashlar)
  const cbRows = 8;
  const cbRowH = 512 / cbRows;
  for (let r = 0; r < cbRows; r++) {
    const numCols = r % 3 === 0 ? 4 : r % 2 === 0 ? 5 : 6;
    let x = r % 2 === 0 ? 0 : -(rand() * 38);
    while (x < 512) {
      const w = 512 / numCols + (rand() - 0.5) * 32;
      const h = cbRowH - 4 - rand() * 3;
      const y = r * cbRowH + 2 + rand() * 1.5;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;

      // Sun-baked pale desert sandstone & warm limestone slab tones matching new GLB buildings
      const tone = (rand() - 0.5) * 18;
      const warm = rand() * 10;
      const baseR = Math.round(218 + tone * 0.5 + warm * 0.35);
      const baseG = Math.round(204 + tone * 0.45 + warm * 0.25);
      const baseB = Math.round(180 + tone * 0.4);

      const sg = cb.createLinearGradient(x, y, x + w, y + h);
      sg.addColorStop(0, `rgb(${Math.min(242, baseR + 12)}, ${Math.min(230, baseG + 12)}, ${Math.min(208, baseB + 10)})`);
      sg.addColorStop(0.55, `rgb(${baseR}, ${baseG}, ${baseB})`);
      sg.addColorStop(1, `rgb(${Math.max(168, baseR - 22)}, ${Math.max(154, baseG - 20)}, ${Math.max(132, baseB - 16)})`);

      const drawRoundedSlab = (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, rad: number) => {
        ctx.beginPath();
        ctx.moveTo(sx + rad, sy);
        ctx.lineTo(sx + sw - rad, sy);
        ctx.quadraticCurveTo(sx + sw, sy, sx + sw, sy + rad);
        ctx.lineTo(sx + sw, sy + sh - rad);
        ctx.quadraticCurveTo(sx + sw, sy + sh, sx + sw - rad, sy + sh);
        ctx.lineTo(sx + rad, sy + sh);
        ctx.quadraticCurveTo(sx, sy + sh, sx, sy + sh - rad);
        ctx.lineTo(sx, sy + rad);
        ctx.quadraticCurveTo(sx, sy, sx + rad, sy);
        ctx.closePath();
      };

      const pad = 2.5;
      const drawW = Math.max(18, w - pad * 2);
      const drawH = Math.max(16, h - pad);
      // Deepened mortar AO shadow around slab edge + beveled sunlit rim
      for (const ox of [0, x < 0 ? 512 : x + w > 512 ? -512 : 9999]) {
        if (ox === 9999) continue;
        cb.save();
        drawRoundedSlab(cb, x + pad + ox, y + 1, drawW, drawH, 5);
        cb.fillStyle = sg;
        cb.fill();
        cb.strokeStyle = 'rgba(66, 46, 26, 0.52)';
        cb.lineWidth = 2.2;
        cb.stroke();
        // Crisp sunlit top-left stone bevel highlight
        cb.strokeStyle = 'rgba(255, 242, 214, 0.26)';
        cb.lineWidth = 1.2;
        cb.beginPath();
        cb.moveTo(x + pad + ox + 4, y + drawH - 3);
        cb.lineTo(x + pad + ox + 4, y + 3);
        cb.lineTo(x + pad + ox + drawW - 4, y + 3);
        cb.stroke();
        cb.restore();

        const hVal = 172 + Math.floor(rand() * 38);
        cbH.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
        drawRoundedSlab(cbH, x + pad + ox, y + 1, drawW, drawH, 5);
        cbH.fill();

        // Foot-worn limestone center slightly smoother (0.72-0.84 roughness) than dusty joints
        const rVal = 184 + Math.floor(rand() * 32);
        cbR.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
        drawRoundedSlab(cbR, x + pad + ox, y + 1, drawW, drawH, 5);
        cbR.fill();

        const sVal = 40 + Math.floor(rand() * 38);
        cbS.fillStyle = `rgb(${sVal}, ${sVal}, ${sVal})`;
        drawRoundedSlab(cbS, x + pad + ox, y + 1, drawW, drawH, 5);
        cbS.fill();
      }

      // Soft sun-bleached blotch / dust drift on slab faces
      if (rand() > 0.45) {
        const dg = cb.createRadialGradient(cx, cy, 4, cx, cy, 24 + rand() * 24);
        const isDust = rand() > 0.35;
        dg.addColorStop(0, isDust ? 'rgba(246, 174, 102, 0.28)' : 'rgba(138, 66, 28, 0.18)');
        dg.addColorStop(1, 'rgba(0,0,0,0)');
        cb.fillStyle = dg;
        cb.fillRect(cx - 48, cy - 48, 96, 96);

        const rg = cbR.createRadialGradient(cx, cy, 4, cx, cy, 24 + rand() * 24);
        rg.addColorStop(0, isDust ? 'rgba(240, 240, 240, 0.5)' : 'rgba(165, 165, 165, 0.35)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        cbR.fillStyle = rg;
        cbR.fillRect(cx - 48, cy - 48, 96, 96);
      }

      // Occasional delicate sandstone fissure
      if (rand() > 0.68) {
        cb.strokeStyle = 'rgba(72, 50, 30, 0.34)';
        cb.lineWidth = 1.1;
        cb.beginPath();
        cb.moveTo(x + 10 + rand() * Math.max(8, drawW - 20), y + 4);
        cb.lineTo(cx + (rand() - 0.5) * 18, cy + (rand() - 0.5) * 12);
        cb.lineTo(x + 10 + rand() * Math.max(8, drawW - 20), y + drawH - 4);
        cb.stroke();
      }
      x += w;
    }
  }
  // Windblown pale sand streaks drifting diagonally across streetway
  for (let i = 0; i < 42; i++) {
    const sy = rand() * 512;
    const sw2 = 80 + rand() * 190;
    const sx = rand() * 512;
    const g = cb.createLinearGradient(sx, sy, sx + sw2, sy + 18);
    g.addColorStop(0, 'rgba(244, 166, 92, 0)');
    g.addColorStop(0.5, 'rgba(244, 166, 92, 0.22)');
    g.addColorStop(1, 'rgba(244, 166, 92, 0)');
    cb.fillStyle = g;
    cb.fillRect(sx, sy, sw2, 8 + rand() * 14);

    const gr = cbR.createLinearGradient(sx, sy, sx + sw2, sy + 18);
    gr.addColorStop(0, 'rgba(242, 242, 242, 0)');
    gr.addColorStop(0.5, 'rgba(242, 242, 242, 0.52)');
    gr.addColorStop(1, 'rgba(242, 242, 242, 0)');
    cbR.fillStyle = gr;
    cbR.fillRect(sx, sy, sw2, 8 + rand() * 14);
  }
  // Fine mineral sandstone speckle
  for (let i = 0; i < 7500; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    cb.fillStyle = rand() > 0.48 ? 'rgba(255, 206, 146, 0.14)' : 'rgba(142, 68, 28, 0.12)';
    cb.fillRect(px, py, 1.5 + rand() * 2.2, 1.5 + rand() * 1.4);
    if (i % 2 === 0) {
      cbR.fillStyle = rand() > 0.45 ? 'rgba(236, 236, 236, 0.25)' : 'rgba(170, 170, 170, 0.22)';
      cbR.fillRect(px, py, 2, 2);
    }
  }
  const cobblestonePaving = finalizeTexture(cbC, 1, 1, true, maxAnisotropy);
  const cobblestoneNormal = buildNormalFromHeightCanvas(cbHC, 1.45, 1, 1, maxAnisotropy);
  const cobblestoneRoughness = finalizeTexture(cbRC, 1, 1, false, maxAnisotropy);
  const cobblestoneSpecular = finalizeTexture(cbSC, 1, 1, false, maxAnisotropy);

  // ==========================================================================
  // 2. MOS EISLEY SUN-BAKED MUD PLASTER & LAYERED ADOBE (512x512)
  // ==========================================================================
  const [swC, sw] = makeCanvas(512, 512);
  const [swHC, swH] = makeCanvas(512, 512);
  const [swRC, swR] = makeCanvas(512, 512);
  const [swSC, swS] = makeCanvas(512, 512);

  const swGrad = sw.createLinearGradient(0, 0, 0, 512);
  swGrad.addColorStop(0.0, '#eae0cf'); // Pale sun-bleached upper parapet plaster
  swGrad.addColorStop(0.14, '#dfd3bf'); // Soft sand-beige cornice band
  swGrad.addColorStop(0.48, '#d6c8b2'); // Natural sun-baked Tatooine plaster
  swGrad.addColorStop(0.78, '#c8b8a0'); // Weathered warm desert stone mid wall
  swGrad.addColorStop(1.0, '#baa88e'); // Natural dusty sandstone plinth base
  sw.fillStyle = swGrad;
  sw.fillRect(0, 0, 512, 512);

  swH.fillStyle = '#a0a0a0';
  swH.fillRect(0, 0, 512, 512);
  // Dry matte mud-stucco base roughness (~0.88 upper -> ~0.96 dusty base)
  const swRGrad = swR.createLinearGradient(0, 0, 0, 512);
  swRGrad.addColorStop(0.0, '#dcdcdc');
  swRGrad.addColorStop(0.6, '#e5e5e5');
  swRGrad.addColorStop(1.0, '#f4f4f4');
  swR.fillStyle = swRGrad;
  swR.fillRect(0, 0, 512, 512);
  swS.fillStyle = '#242424';
  swS.fillRect(0, 0, 512, 512);

  // Broad soft plaster trowel mottling (eliminates flat untextured look!)
  for (let p = 0; p < 55; p++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const r = 24 + rand() * 68;
    const mg = sw.createRadialGradient(px, py, 2, px, py, r);
    const light = rand() > 0.45;
    mg.addColorStop(0, light ? 'rgba(245, 238, 224, 0.18)' : 'rgba(142, 126, 106, 0.16)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    sw.fillStyle = mg;
    sw.fillRect(px - r, py - r, r * 2, r * 2);

    const hv = light ? 185 : 130;
    const hg = swH.createRadialGradient(px, py, 2, px, py, r * 0.7);
    hg.addColorStop(0, `rgba(${hv},${hv},${hv},0.22)`);
    hg.addColorStop(1, 'rgba(160,160,160,0)');
    swH.fillStyle = hg;
    swH.fillRect(px - r, py - r, r * 2, r * 2);

    const rv = light ? 210 : 242;
    const rg = swR.createRadialGradient(px, py, 2, px, py, r * 0.75);
    rg.addColorStop(0, `rgba(${rv},${rv},${rv},0.35)`);
    rg.addColorStop(1, 'rgba(225,225,225,0)');
    swR.fillStyle = rg;
    swR.fillRect(px - r, py - r, r * 2, r * 2);
  }

  // Subtle horizontal adobe courses & carved seam AO grooves
  for (let y = 0; y < 512; y += 64) {
    sw.fillStyle = 'rgba(110, 96, 78, 0.18)';
    sw.fillRect(0, y, 512, 3);
    sw.fillStyle = 'rgba(252, 246, 236, 0.12)';
    sw.fillRect(0, y + 3, 512, 2);
    swH.fillStyle = '#7e7e7e';
    swH.fillRect(0, y, 512, 2);
  }

  // Subtle spalled masonry flecks (organic irregular ellipses instead of rectangles)
  for (let p = 0; p < 16; p++) {
    const px = 24 + rand() * 464;
    const py = 24 + rand() * 464;
    const rx = 14 + rand() * 32;
    const ry = 8 + rand() * 14;
    sw.fillStyle = 'rgba(148, 134, 114, 0.26)';
    sw.beginPath();
    sw.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
    sw.fill();
    swH.fillStyle = 'rgba(84,84,84,0.45)';
    swH.beginPath();
    swH.ellipse(px, py, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    swH.fill();
    swR.fillStyle = 'rgba(248,248,248,0.5)';
    swR.beginPath();
    swR.ellipse(px, py, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    swR.fill();
  }

  // Gentle vertical rainwater / dust patina streaks near upper rim
  for (let x = 18; x < 512; x += 38 + rand() * 32) {
    const len = 85 + rand() * 155;
    const drip = sw.createLinearGradient(0, 0, 0, len);
    drip.addColorStop(0, 'rgba(132, 118, 98, 0.24)');
    drip.addColorStop(1, 'rgba(132, 118, 98, 0)');
    sw.fillStyle = drip;
    sw.fillRect(x, 0, 8 + rand() * 14, len);
  }

  // Baked lower sand-splash gradient + fine stucco sand grain
  const dustWall = sw.createLinearGradient(0, 340, 0, 512);
  dustWall.addColorStop(0, 'rgba(216, 200, 178, 0)');
  dustWall.addColorStop(1, 'rgba(178, 160, 136, 0.32)');
  sw.fillStyle = dustWall;
  sw.fillRect(0, 340, 512, 172);

  for (let i = 0; i < 8500; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    sw.fillStyle = rand() > 0.48 ? 'rgba(245, 238, 224, 0.14)' : 'rgba(138, 122, 102, 0.12)';
    sw.fillRect(px, py, 1.5 + rand() * 2, 1.5 + rand() * 2);
    const hv = 128 + Math.floor(rand() * 75);
    swH.fillStyle = `rgba(${hv},${hv},${hv},0.28)`;
    swH.fillRect(px, py, 2, 2);
  }

  // Very subtle branching plaster cracks (soft, not harsh black wire!)
  sw.strokeStyle = 'rgba(84, 58, 36, 0.26)';
  sw.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    let cx = rand() * 512;
    let cy = rand() * 380;
    sw.beginPath();
    sw.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 18;
      cy += 10 + rand() * 16;
      sw.lineTo(cx, cy);
    }
    sw.stroke();
  }
  const stoneWallArcade = finalizeTexture(swC, 1, 1, true, maxAnisotropy);
  const stoneWallNormal = buildNormalFromHeightCanvas(swHC, 1.55, 1, 1, maxAnisotropy);
  const stoneWallRoughness = finalizeTexture(swRC, 1, 1, false, maxAnisotropy);
  const stoneWallSpecular = finalizeTexture(swSC, 1, 1, false, maxAnisotropy);

  // ==========================================================================
  // 3. CARVED ADOBE PARAPET & ORNATE CANTINA FILIGREE WINDOW (512px)
  // ==========================================================================
  const [blC, bl] = makeCanvas(256, 128);
  bl.fillStyle = '#d46e2c';
  bl.fillRect(0, 0, 256, 128);
  bl.fillStyle = '#f09a4e';
  bl.fillRect(0, 0, 256, 22);
  bl.fillStyle = '#7c3c1c';
  bl.fillRect(0, 22, 256, 6);
  bl.fillRect(0, 102, 256, 26);
  for (let x = 10; x < 256; x += 32) {
    bl.fillStyle = '#5a2b14';
    bl.fillRect(x, 30, 18, 68);
  }
  const carvedBalustrade = finalizeTexture(blC, 2, 1, true, maxAnisotropy);

  // Warm recessed Tatooine arched frosted amber skylight with bronze filigree
  const [wnC, wn] = makeCanvas(256, 512);
  const [wneC, wne] = makeCanvas(256, 512);
  const wnGrad = wn.createLinearGradient(0, 0, 0, 512);
  wnGrad.addColorStop(0.0, '#fff4cf');
  wnGrad.addColorStop(0.32, '#f5c06b');
  wnGrad.addColorStop(0.75, '#c77a32');
  wnGrad.addColorStop(1.0, '#4f2d14');
  for (const ctx of [wn, wne]) {
    ctx.fillStyle = wnGrad;
    ctx.fillRect(0, 0, 256, 512);
    // Soft glowing glass mottling
    for (let i = 0; i < 18; i++) {
      const gx = rand() * 256;
      const gy = rand() * 440;
      const rg = ctx.createRadialGradient(gx, gy, 4, gx, gy, 48 + rand() * 40);
      rg.addColorStop(0, 'rgba(255, 248, 220, 0.25)');
      rg.addColorStop(1, 'rgba(255, 200, 110, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(gx - 90, gy - 90, 180, 180);
    }
    // Delicate hammered bronze mullion arch & geometric lattice
    ctx.strokeStyle = ctx === wn ? '#3e2d1e' : '#120a04';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 492);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(128, 500);
    ctx.stroke();
    for (let y = 78; y < 480; y += 78) {
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(244, y);
      ctx.stroke();
      // Subtle angled diamond filigree inside each bay
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(12, y - 39);
      ctx.lineTo(70, y - 78);
      ctx.lineTo(128, y - 39);
      ctx.lineTo(186, y - 78);
      ctx.lineTo(244, y - 39);
      ctx.lineTo(186, y);
      ctx.lineTo(128, y - 39);
      ctx.lineTo(70, y);
      ctx.closePath();
      ctx.stroke();
    }
    // Outer thick stone/bronze arch vignette darkening upper corners
    ctx.fillStyle = ctx === wn ? '#4c3825' : '#0a0603';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(256, 0);
    ctx.lineTo(256, 128);
    ctx.arc(128, 128, 120, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
  }
  const stainedLatticeWindow = finalizeTexture(wnC, 1, 1, true, maxAnisotropy);
  const stainedLatticeEmissive = finalizeTexture(wneC, 1, 1, true, maxAnisotropy);

  // ==========================================================================
  // 4. CANTINA WORN TRAVERTINE & SLATE FLAGSTONES + WOVEN CORELLIAN RUG (512x512)
  // ==========================================================================
  const [cfC, cf] = makeCanvas(512, 512);
  const [cfHC, cfH] = makeCanvas(512, 512);
  const [cfRC, cfR] = makeCanvas(512, 512);
  const [cfSC, cfS] = makeCanvas(512, 512);
  cf.fillStyle = '#33281f';
  cf.fillRect(0, 0, 512, 512);
  cfH.fillStyle = '#323232';
  cfH.fillRect(0, 0, 512, 512);
  cfR.fillStyle = '#e2e2e2'; // Matte dusty mortar grout (~0.89)
  cfR.fillRect(0, 0, 512, 512);
  cfS.fillStyle = '#262626';
  cfS.fillRect(0, 0, 512, 512);

  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const tx = gx * 128 + 3;
      const ty = gy * 128 + 3;
      const isWarm = (gx + gy) % 2 === 0;
      const jitter = Math.floor((rand() - 0.5) * 16);
      const r0 = (isWarm ? 116 : 88) + jitter;
      const g0 = (isWarm ? 94 : 74) + jitter;
      const b0 = (isWarm ? 70 : 60) + jitter;
      const g = cf.createLinearGradient(tx, ty, tx + 122, ty + 122);
      g.addColorStop(0, `rgb(${r0 + 18}, ${g0 + 14}, ${b0 + 10})`);
      g.addColorStop(1, `rgb(${r0 - 16}, ${g0 - 14}, ${b0 - 12})`);
      cf.fillStyle = g;
      cf.fillRect(tx, ty, 122, 122);

      // Polished slate/travertine tile roughness variation (slate 0.48-0.56, warm travertine 0.58-0.66)
      const baseR = isWarm ? 152 + jitter : 128 + jitter;
      const rg = cfR.createRadialGradient(tx + 61, ty + 61, 8, tx + 61, ty + 61, 82);
      rg.addColorStop(0, `rgb(${baseR - 14}, ${baseR - 14}, ${baseR - 14})`);
      rg.addColorStop(1, `rgb(${baseR + 18}, ${baseR + 18}, ${baseR + 18})`);
      cfR.fillStyle = rg;
      cfR.fillRect(tx + 1, ty + 1, 120, 120);

      // Subtle mineral veining inside cantina travertine tile
      for (let v = 0; v < 5; v++) {
        cf.strokeStyle = isWarm ? 'rgba(232, 200, 152, 0.08)' : 'rgba(180, 165, 148, 0.07)';
        cf.lineWidth = 1.5 + rand() * 3;
        cf.beginPath();
        const x1 = tx + rand() * 122;
        const cx = tx + rand() * 122;
        const x2 = tx + rand() * 122;
        cf.moveTo(x1, ty);
        cf.quadraticCurveTo(cx, ty + 60, x2, ty + 122);
        cf.stroke();

        cfR.strokeStyle = 'rgba(205, 205, 205, 0.3)';
        cfR.lineWidth = 2;
        cfR.beginPath();
        cfR.moveTo(x1, ty);
        cfR.quadraticCurveTo(cx, ty + 60, x2, ty + 122);
        cfR.stroke();
      }
      // Subtle weathered chamfer edge + thin antique brass grout accent dots
      cf.strokeStyle = 'rgba(250, 224, 180, 0.14)';
      cf.lineWidth = 1.5;
      cf.strokeRect(tx + 2, ty + 2, 118, 118);
      cf.fillStyle = 'rgba(196, 154, 82, 0.32)';
      cf.fillRect(tx + 120, ty + 120, 6, 6);
      cfR.fillStyle = '#5c5c5c';
      cfR.fillRect(tx + 120, ty + 120, 6, 6);

      cfH.fillStyle = `rgb(${176 + jitter}, ${176 + jitter}, ${176 + jitter})`;
      cfH.fillRect(tx + 1, ty + 1, 120, 120);
      cfS.fillStyle = isWarm ? '#7c7c7c' : '#969696';
      cfS.fillRect(tx + 2, ty + 2, 118, 118);
    }
  }
  for (let i = 0; i < 4800; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    cf.fillStyle = rand() > 0.5 ? 'rgba(245, 220, 180, 0.06)' : 'rgba(20, 14, 10, 0.09)';
    cf.fillRect(px, py, 2, 2);
    if (i % 3 === 0) {
      cfR.fillStyle = rand() > 0.5 ? 'rgba(196, 196, 196, 0.25)' : 'rgba(105, 105, 105, 0.22)';
      cfR.fillRect(px, py, 2, 2);
    }
  }
  const cantinaMosaic = finalizeTexture(cfC, 1, 1, true, maxAnisotropy);
  const cantinaMosaicNormal = buildNormalFromHeightCanvas(cfHC, 1.25, 1, 1, maxAnisotropy);
  const cantinaMosaicRoughness = finalizeTexture(cfRC, 1, 1, false, maxAnisotropy);
  const cantinaMosaicSpecular = finalizeTexture(cfSC, 1, 1, false, maxAnisotropy);

  // Authentic Woven Corellian Circular Tapestry Carpet (no giant yellow gradient rings!)
  const [cmC, cm] = makeCanvas(512, 512);
  cm.fillStyle = '#3d1715';
  cm.fillRect(0, 0, 512, 512);
  const radG = cm.createRadialGradient(256, 256, 20, 256, 256, 254);
  radG.addColorStop(0.0, '#6e261f');
  radG.addColorStop(0.62, '#541d18');
  radG.addColorStop(0.82, '#2d2438'); // Deep Outer Rim indigo-plum border band
  radG.addColorStop(0.95, '#461a16');
  radG.addColorStop(1.0, '#24110f');
  cm.fillStyle = radG;
  cm.fillRect(0, 0, 512, 512);

  // Crisp woven horizontal & vertical tapestry fibers
  for (let y = 0; y < 512; y += 3) {
    cm.fillStyle = y % 6 === 0 ? 'rgba(255, 232, 198, 0.04)' : 'rgba(0, 0, 0, 0.08)';
    cm.fillRect(0, y, 512, 1.5);
  }
  for (let x = 0; x < 512; x += 4) {
    cm.fillStyle = x % 8 === 0 ? 'rgba(255, 224, 180, 0.035)' : 'rgba(0, 0, 0, 0.06)';
    cm.fillRect(x, 0, 1.5, 512);
  }

  // Refined antique-gold geometric borders & Corellian diamond medallions
  const ring = (r: number, lw: number, col: string) => {
    cm.strokeStyle = col;
    cm.lineWidth = lw;
    cm.beginPath();
    cm.arc(256, 256, r, 0, Math.PI * 2);
    cm.stroke();
  };
  ring(236, 4, '#b88f46');
  ring(226, 2, '#6d5027');
  ring(188, 3, '#c8a25a');
  ring(162, 1.5, '#927038');

  // Repeating geometric diamond motifs inside indigo outer border
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    cm.save();
    cm.translate(256 + Math.cos(a) * 207, 256 + Math.sin(a) * 207);
    cm.rotate(a + Math.PI / 4);
    cm.fillStyle = i % 2 === 0 ? '#c49b52' : '#7e362a';
    cm.fillRect(-7, -7, 14, 14);
    cm.strokeStyle = '#311a14';
    cm.lineWidth = 1.5;
    cm.strokeRect(-7, -7, 14, 14);
    cm.restore();
  }
  // Subtle aged dust & foot-traffic fade
  for (let i = 0; i < 2400; i++) {
    cm.fillStyle = rand() > 0.5 ? 'rgba(218, 182, 134, 0.05)' : 'rgba(18, 10, 8, 0.07)';
    cm.fillRect(rand() * 512, rand() * 512, 3, 2);
  }
  const carpetMedallion = finalizeTexture(cmC, 1, 1, true, maxAnisotropy);

  // ==========================================================================
  // 5. TATOOINE DUNE SEA SAND RIPPLES + NORMAL + ROUGHNESS MAPS (512x512)
  // ==========================================================================
  const [dsC, ds] = makeCanvas(512, 512);
  const [dsHC, dsH] = makeCanvas(512, 512);
  const [dsRC, dsR] = makeCanvas(512, 512);
  ds.fillStyle = '#e88438';
  ds.fillRect(0, 0, 512, 512);
  dsH.fillStyle = '#808080';
  dsH.fillRect(0, 0, 512, 512);
  dsR.fillStyle = '#ececec';
  dsR.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 10) {
    const isCrest = y % 20 === 0;
    ds.fillStyle = isCrest ? 'rgba(255, 196, 128, 0.24)' : 'rgba(162, 68, 22, 0.18)';
    dsH.fillStyle = isCrest ? '#c6c6c6' : '#4a4a4a';
    dsR.fillStyle = isCrest ? '#dedede' : '#f4f4f4';
    const phase = rand() * 0.4;
    for (const ctx of [ds, dsH, dsR]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 16) {
        ctx.lineTo(x, y + Math.sin((x / 512) * Math.PI * 2 + phase) * 5.2 + Math.cos((x / 256) * Math.PI * 2) * 1.8);
      }
      ctx.lineTo(512, y + 6.5);
      ctx.lineTo(0, y + 6.5);
      ctx.closePath();
      ctx.fill();
    }
  }
  for (let i = 0; i < 6500; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    ds.fillStyle = rand() > 0.45 ? 'rgba(255, 200, 134, 0.16)' : 'rgba(156, 66, 24, 0.12)';
    ds.fillRect(px, py, 2, 2);
    if (i % 3 === 0) {
      dsR.fillStyle = rand() > 0.3 ? 'rgba(218, 218, 218, 0.3)' : 'rgba(248, 248, 248, 0.3)';
      dsR.fillRect(px, py, 2, 2);
    }
  }
  const desertSand = finalizeTexture(dsC, 1, 1, true, maxAnisotropy);
  const desertSandNormal = buildNormalFromHeightCanvas(dsHC, 1.25, 1, 1, maxAnisotropy);
  const desertSandRoughness = finalizeTexture(dsRC, 1, 1, false, maxAnisotropy);

  // ==========================================================================
  // 6. BRUSHED WEATHERED OUTER RIM DURASTEEL PLATING + PBR DATA MAPS (512x512)
  // ==========================================================================
  const [mpC, mp] = makeCanvas(512, 512);
  const [mpHC, mpH] = makeCanvas(512, 512);
  const [mpRC, mpR] = makeCanvas(512, 512);
  const [mpMC, mpM] = makeCanvas(512, 512);
  const [mpSC, mpS] = makeCanvas(512, 512);
  const mpBg = mp.createLinearGradient(0, 0, 512, 512);
  mpBg.addColorStop(0.0, '#9ba4ad');
  mpBg.addColorStop(0.5, '#7e8690');
  mpBg.addColorStop(1.0, '#697079');
  mp.fillStyle = mpBg;
  mp.fillRect(0, 0, 512, 512);
  mpH.fillStyle = '#9c9c9c';
  mpH.fillRect(0, 0, 512, 512);
  mpR.fillStyle = '#5e5e5e'; // Brushed durasteel roughness (~0.37)
  mpR.fillRect(0, 0, 512, 512);
  mpM.fillStyle = '#dcdcdc'; // Bare metal plates (~0.86 metalness)
  mpM.fillRect(0, 0, 512, 512);
  mpS.fillStyle = '#909090';
  mpS.fillRect(0, 0, 512, 512);

  // Brushed anisotropic metal grain
  for (let y = 0; y < 512; y += 2) {
    const light = rand() > 0.5;
    mp.fillStyle = light ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.045)';
    mp.fillRect(0, y, 512, 1);
    mpR.fillStyle = light ? 'rgba(72,72,72,0.35)' : 'rgba(116,116,116,0.32)';
    mpR.fillRect(0, y, 512, 1);
  }

  // Multi-panel durasteel grid with dark seams & crisp metallic bevel highlights
  const mPanels: [number, number, number, number][] = [
    [6, 6, 246, 246],
    [260, 6, 246, 118],
    [260, 132, 246, 120],
    [6, 260, 500, 118],
    [6, 386, 162, 120],
    [176, 386, 330, 120],
  ];
  mPanels.forEach(([x, y, w, h]) => {
    const tone = rand() > 0.5;
    mp.fillStyle = tone ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.04)';
    mp.fillRect(x, y, w, h);
    mp.strokeStyle = '#30363e';
    mp.lineWidth = 4;
    mp.strokeRect(x, y, w, h);
    mp.strokeStyle = 'rgba(235, 242, 248, 0.34)';
    mp.lineWidth = 1.8;
    mp.beginPath();
    mp.moveTo(x + 3, y + h - 3);
    mp.lineTo(x + 3, y + 3);
    mp.lineTo(x + w - 3, y + 3);
    mp.stroke();

    mpH.strokeStyle = '#2d2d2d';
    mpH.lineWidth = 4;
    mpH.strokeRect(x, y, w, h);

    // Recessed grime seam: higher roughness (~0.78), lower metalness (~0.28)
    mpR.strokeStyle = '#c8c8c8';
    mpR.lineWidth = 4;
    mpR.strokeRect(x, y, w, h);
    mpM.strokeStyle = '#484848';
    mpM.lineWidth = 4;
    mpM.strokeRect(x, y, w, h);
    // Crisp gleaming chamfer highlight
    mpR.strokeStyle = '#363636';
    mpR.lineWidth = 2;
    mpR.beginPath();
    mpR.moveTo(x + 3, y + h - 3);
    mpR.lineTo(x + 3, y + 3);
    mpR.lineTo(x + w - 3, y + 3);
    mpR.stroke();

    // Corner rivets
    for (const [rx, ry] of [
      [x + 14, y + 14],
      [x + w - 14, y + 14],
      [x + 14, y + h - 14],
      [x + w - 14, y + h - 14],
    ]) {
      mp.fillStyle = '#293038';
      mp.beginPath();
      mp.arc(rx + 1, ry + 1, 3.6, 0, Math.PI * 2);
      mp.fill();
      mp.fillStyle = '#cdd6df';
      mp.beginPath();
      mp.arc(rx, ry, 2.8, 0, Math.PI * 2);
      mp.fill();
      mpH.fillStyle = '#f2f2f2';
      mpH.beginPath();
      mpH.arc(rx, ry, 3.2, 0, Math.PI * 2);
      mpH.fill();
      mpR.fillStyle = '#343434';
      mpR.beginPath();
      mpR.arc(rx, ry, 3.2, 0, Math.PI * 2);
      mpR.fill();
      mpM.fillStyle = '#f4f4f4';
      mpM.beginPath();
      mpM.arc(rx, ry, 3.2, 0, Math.PI * 2);
      mpM.fill();
      mpS.fillStyle = '#dedede';
      mpS.beginPath();
      mpS.arc(rx, ry, 3.2, 0, Math.PI * 2);
      mpS.fill();
    }
  });

  // Fine metallic micro-scratches (bright exposed metal, low roughness)
  mp.strokeStyle = 'rgba(225, 232, 240, 0.24)';
  mpR.strokeStyle = '#343434';
  mpM.strokeStyle = '#f2f2f2';
  for (let s = 0; s < 26; s++) {
    const sx = rand() * 480 + 16;
    const sy = rand() * 480 + 16;
    const len = 10 + rand() * 28;
    const ang = (rand() - 0.5) * 1.4;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;
    for (const ctx of [mp, mpR, mpM]) {
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  // Subtle Tatooine sand-dust & desert rust patina streaks (matte & non-metallic!)
  for (let r = 0; r < 10; r++) {
    const rx = rand() * 440 + 36;
    const ry = rand() * 440 + 36;
    const rad = 28 + rand() * 44;
    const rg = mp.createRadialGradient(rx, ry, 2, rx, ry, rad);
    rg.addColorStop(0, rand() > 0.4 ? 'rgba(154, 96, 48, 0.24)' : 'rgba(202, 174, 128, 0.2)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    mp.fillStyle = rg;
    mp.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);

    const rrg = mpR.createRadialGradient(rx, ry, 2, rx, ry, rad);
    rrg.addColorStop(0, 'rgba(222, 222, 222, 0.72)');
    rrg.addColorStop(1, 'rgba(222, 222, 222, 0)');
    mpR.fillStyle = rrg;
    mpR.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);

    const mrg = mpM.createRadialGradient(rx, ry, 2, rx, ry, rad);
    mrg.addColorStop(0, 'rgba(54, 54, 54, 0.76)');
    mrg.addColorStop(1, 'rgba(54, 54, 54, 0)');
    mpM.fillStyle = mrg;
    mpM.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }
  const metalPlating = finalizeTexture(mpC, 1, 1, true, maxAnisotropy);
  const metalPlatingNormal = buildNormalFromHeightCanvas(mpHC, 1.55, 1, 1, maxAnisotropy);
  const metalPlatingRoughness = finalizeTexture(mpRC, 1, 1, false, maxAnisotropy);
  const metalPlatingMetalness = finalizeTexture(mpMC, 1, 1, false, maxAnisotropy);
  const metalPlatingSpecular = finalizeTexture(mpSC, 1, 1, false, maxAnisotropy);

  // ==========================================================================
  // 7. AUREBESH SIGNS, TAPESTRIES, SUN-BLEACHED MARKET TARPS, SCRUB FOLIAGE
  // ==========================================================================
  const makeSign = (bg: string, fg: string, accent: string) => {
    const [c, ctx] = makeCanvas(512, 256);
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
    bgGrad.addColorStop(0, '#101216');
    bgGrad.addColorStop(0.5, bg);
    bgGrad.addColorStop(1, '#0c0d10');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle brushed durasteel housing rim & corner rivets
    ctx.strokeStyle = '#383d46';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 498, 242);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, 476, 220);

    for (const [rx, ry] of [
      [14, 14],
      [498, 14],
      [14, 242],
      [498, 242],
    ]) {
      ctx.fillStyle = '#7c8490';
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Side status indicator bars
    ctx.fillStyle = accent;
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(32, 42 + i * 38, 26, 18);
      ctx.fillRect(454, 42 + i * 38, 26, 18);
    }

    // Soft phosphor glow halo behind Aurebesh lettering
    ctx.save();
    ctx.shadowColor = fg;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = fg;
    ctx.fillStyle = fg;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const glyphs = [
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y + 72);
        ctx.lineTo(x + 24, y);
        ctx.lineTo(x + 48, y + 72);
        ctx.moveTo(x + 8, y + 44);
        ctx.lineTo(x + 44, y + 44);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 44, y);
        ctx.lineTo(x + 24, y + 36);
        ctx.lineTo(x + 44, y + 72);
        ctx.lineTo(x, y + 72);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + 8, y + 72);
        ctx.moveTo(x + 8, y + 24);
        ctx.lineTo(x + 44, y + 8);
        ctx.lineTo(x + 44, y + 72);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y + 16);
        ctx.lineTo(x + 44, y + 16);
        ctx.moveTo(x + 22, y + 16);
        ctx.lineTo(x + 22, y + 72);
        ctx.stroke();
        ctx.fillRect(x + 4, y + 56, 36, 12);
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 40, y + 36);
        ctx.lineTo(x, y + 72);
        ctx.moveTo(x + 36, y);
        ctx.lineTo(x + 36, y + 72);
        ctx.stroke();
      },
    ];
    for (let i = 0; i < 5; i++) glyphs[i](88 + i * 72, 92);
    ctx.restore();

    // Subtle CRT scanline striations + dusty wear
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 0; y < 256; y += 4) {
      ctx.fillRect(16, y, 480, 1.5);
    }
    return finalizeTexture(c, 1, 1, true, maxAnisotropy);
  };
  const aurebeshSignAmber = makeSign('#241810', '#ffd88a', '#d48735');
  const aurebeshSignCyan = makeSign('#101d24', '#86f3f8', '#2da0b5');

  const [tbC, tb] = makeCanvas(256, 512);
  const tbGrad = tb.createLinearGradient(0, 0, 0, 512);
  tbGrad.addColorStop(0, '#78442a');
  tbGrad.addColorStop(0.5, '#965736');
  tbGrad.addColorStop(1, '#4c2918');
  tb.fillStyle = tbGrad;
  tb.fillRect(0, 0, 256, 512);
  // Woven tapestry grain & soft vertical cloth fold shadows
  for (let x = 0; x < 256; x += 4) {
    const fold = Math.sin((x / 256) * Math.PI * 6) * 0.08;
    tb.fillStyle = fold > 0 ? `rgba(255, 232, 195, ${fold})` : `rgba(18, 10, 6, ${-fold * 1.4})`;
    tb.fillRect(x, 0, 4, 512);
  }
  for (let y = 0; y < 512; y += 3) {
    tb.fillStyle = y % 6 === 0 ? 'rgba(255, 224, 178, 0.05)' : 'rgba(24, 12, 6, 0.08)';
    tb.fillRect(0, y, 256, 1.5);
  }
  tb.strokeStyle = '#dcaf64';
  tb.lineWidth = 8;
  tb.strokeRect(20, 20, 216, 472);
  tb.strokeStyle = '#b48b48';
  tb.lineWidth = 3;
  tb.strokeRect(32, 32, 192, 448);
  tb.beginPath();
  tb.arc(128, 220, 64, 0, Math.PI * 2);
  tb.stroke();
  tb.fillStyle = '#e0b668';
  tb.beginPath();
  tb.moveTo(128, 116);
  tb.lineTo(164, 220);
  tb.lineTo(128, 324);
  tb.lineTo(92, 220);
  tb.closePath();
  tb.fill();
  // Bottom stitched fringe notches
  for (let x = 16; x < 240; x += 12) {
    tb.fillStyle = '#cfa052';
    tb.fillRect(x, 492, 6, 18);
  }
  const tapestryBanner = finalizeTexture(tbC, 1, 1, true, maxAnisotropy);

  // Sun-Bleached Mos Eisley Bazaar Striped Sailcloth Tarp (512x512 + normal map)
  const [tpC, tp] = makeCanvas(512, 512);
  const [tpHC, tpH] = makeCanvas(256, 256);
  tp.fillStyle = '#d87432';
  tp.fillRect(0, 0, 512, 512);
  tpH.fillStyle = '#848484';
  tpH.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 512; x += 64) {
    tp.fillStyle = (x / 64) % 2 === 0 ? '#9c3b1a' : '#f09e4e';
    tp.fillRect(x, 0, 64, 512);
    // Stitched seam dark thread AO + pale highlight thread along stripe border
    tp.fillStyle = 'rgba(28, 15, 8, 0.56)';
    tp.fillRect(x, 0, 3.5, 512);
    tp.fillStyle = 'rgba(255, 210, 160, 0.24)';
    tp.fillRect(x + 3.5, 0, 1.5, 512);
  }
  // Baked canopy sag fold shadow troughs so awnings sculpt cleanly even under overcast/shade
  for (let y = 0; y < 512; y += 2) {
    const sag = Math.sin((y / 512) * Math.PI * 6);
    if (sag < 0) {
      tp.fillStyle = `rgba(38, 22, 10, ${(-sag * 0.14).toFixed(3)})`;
      tp.fillRect(0, y, 512, 2);
    } else {
      tp.fillStyle = `rgba(255, 206, 152, ${(sag * 0.08).toFixed(3)})`;
      tp.fillRect(0, y, 512, 2);
    }
  }
  for (let x = 0; x < 256; x += 32) {
    tpH.fillStyle = '#525252';
    tpH.fillRect(x, 0, 2, 256);
  }
  // Diagonal canvas weave + desert dust bleaching
  for (let y = 0; y < 256; y += 2) {
    const foldWave = Math.sin((y / 256) * Math.PI * 6) * 26;
    tpH.fillStyle = `rgb(${Math.round(132 + foldWave)}, ${Math.round(132 + foldWave)}, ${Math.round(132 + foldWave)})`;
    tpH.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 4200; i++) {
    const tx = rand() * 512;
    const ty = rand() * 512;
    tp.fillStyle = rand() > 0.5 ? 'rgba(255,204,146,0.1)' : 'rgba(92,42,20,0.14)';
    tp.fillRect(tx, ty, 4, 2);
    tpH.fillStyle = rand() > 0.5 ? 'rgba(170,170,170,0.22)' : 'rgba(92,92,92,0.22)';
    tpH.fillRect(tx * 0.5, ty * 0.5, 2, 1);
  }
  const tarpStriped = finalizeTexture(tpC, 1, 1, true, maxAnisotropy);
  const tarpNormal = buildNormalFromHeightCanvas(tpHC, 1.45, 1, 1, maxAnisotropy);

  const [hcC, hc] = makeCanvas(256, 256);
  hc.fillStyle = '#061922';
  hc.fillRect(0, 0, 256, 256);
  hc.strokeStyle = 'rgba(34, 211, 238, 0.35)';
  hc.lineWidth = 1.5;
  for (let i = 0; i < 256; i += 24) {
    hc.beginPath();
    hc.moveTo(i, 0);
    hc.lineTo(i, 256);
    hc.moveTo(0, i);
    hc.lineTo(256, i);
    hc.stroke();
  }
  hc.strokeStyle = '#38bdf8';
  hc.lineWidth = 3;
  hc.beginPath();
  hc.arc(128, 128, 68, 0, Math.PI * 2);
  hc.stroke();
  hc.beginPath();
  hc.arc(128, 128, 42, 0.4, Math.PI * 1.7);
  hc.stroke();
  hc.fillStyle = '#f59e0b';
  hc.fillRect(154, 74, 18, 18);
  hc.fillStyle = 'rgba(56, 189, 248, 0.16)';
  for (let y = 0; y < 256; y += 6) hc.fillRect(0, y, 256, 2);
  const holoScreen = finalizeTexture(hcC, 1, 1, true, maxAnisotropy);

  // Industrial Durasteel Cargo Container (512x512 albedo + 256x256 normal + roughness)
  const [csC, cs] = makeCanvas(512, 512);
  const [csHC, csH] = makeCanvas(256, 256);
  const [csRC, csR] = makeCanvas(256, 256);
  cs.fillStyle = '#5c5349';
  cs.fillRect(0, 0, 512, 512);
  csH.fillStyle = '#929292';
  csH.fillRect(0, 0, 256, 256);
  csR.fillStyle = '#a4a4a4'; // ~0.64 painted industrial enamel
  csR.fillRect(0, 0, 256, 256);

  // Corrugated container ribs
  for (let y = 148; y < 448; y += 40) {
    cs.fillStyle = 'rgba(22, 18, 14, 0.34)';
    cs.fillRect(36, y, 440, 14);
    cs.fillStyle = 'rgba(218, 206, 190, 0.16)';
    cs.fillRect(36, y + 14, 440, 6);

    const hy = Math.round(y * 0.5);
    csH.fillStyle = '#4c4c4c';
    csH.fillRect(18, hy, 220, 7);
    csH.fillStyle = '#c4c4c4';
    csH.fillRect(18, hy + 7, 220, 3);
    csR.fillStyle = '#c8c8c8'; // dusty groove
    csR.fillRect(18, hy, 220, 7);
  }

  // Painted orange/black hazard band
  cs.fillStyle = '#cc8636';
  cs.fillRect(0, 56, 512, 72);
  cs.fillStyle = '#25211c';
  for (let x = -48; x < 560; x += 72) {
    cs.beginPath();
    cs.moveTo(x, 56);
    cs.lineTo(x + 36, 56);
    cs.lineTo(x + 6, 128);
    cs.lineTo(x - 30, 128);
    cs.closePath();
    cs.fill();
  }
  // Outer recessed steel frame + corner brackets + rivets
  cs.strokeStyle = '#302b25';
  cs.lineWidth = 14;
  cs.strokeRect(7, 7, 498, 498);
  csH.strokeStyle = '#d4d4d4';
  csH.lineWidth = 8;
  csH.strokeRect(4, 4, 248, 248);
  csR.strokeStyle = '#686868'; // scuffed metallic rim (~0.41)
  csR.lineWidth = 8;
  csR.strokeRect(4, 4, 248, 248);

  for (let i = 0; i < 650; i++) {
    const sx = rand() * 512;
    const sy = rand() * 512;
    const isChip = rand() > 0.65;
    cs.fillStyle = isChip ? 'rgba(176, 184, 194, 0.24)' : 'rgba(26, 20, 14, 0.16)';
    cs.fillRect(sx, sy, 2 + rand() * 8, 2 + rand() * 3);
    if (isChip) {
      csR.fillStyle = '#5c5c5c';
      csR.fillRect(sx * 0.5, sy * 0.5, 4, 2);
    }
  }
  // Baked bottom dust gradient + subtle rivet heads on cargo frame
  const csDust = cs.createLinearGradient(0, 330, 0, 512);
  csDust.addColorStop(0, 'rgba(180, 140, 92, 0)');
  csDust.addColorStop(1, 'rgba(164, 122, 74, 0.36)');
  cs.fillStyle = csDust;
  cs.fillRect(14, 330, 484, 168);
  for (const [rx, ry] of [[24, 24], [488, 24], [24, 488], [488, 488], [256, 24], [256, 488]]) {
    cs.fillStyle = 'rgba(15, 12, 10, 0.72)';
    cs.beginPath();
    cs.arc(rx + 1.5, ry + 1.5, 6, 0, Math.PI * 2);
    cs.fill();
    cs.fillStyle = '#aeb6bf';
    cs.beginPath();
    cs.arc(rx, ry, 4.8, 0, Math.PI * 2);
    cs.fill();
  }
  const cargoStripe = finalizeTexture(csC, 1, 1, true, maxAnisotropy);
  const cargoNormal = buildNormalFromHeightCanvas(csHC, 1.75, 1, 1, maxAnisotropy);
  const cargoRoughness = finalizeTexture(csRC, 1, 1, false, maxAnisotropy);

  // Heavy Woven Twill Cloth / Upholstery (256x256)
  const [clC, cl] = makeCanvas(256, 256);
  const [clHC, clH] = makeCanvas(256, 256);
  cl.fillStyle = '#735a44';
  cl.fillRect(0, 0, 256, 256);
  clH.fillStyle = '#808080';
  clH.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    cl.fillStyle = y % 8 === 0 ? 'rgba(245,220,185,0.09)' : 'rgba(20,12,6,0.14)';
    cl.fillRect(0, y, 256, 2);
    clH.fillStyle = y % 8 === 0 ? '#aeaeae' : '#525252';
    clH.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 6) {
    cl.fillStyle = x % 12 === 0 ? 'rgba(255,235,205,0.06)' : 'rgba(18,10,4,0.08)';
    cl.fillRect(x, 0, 2, 256);
    clH.fillStyle = x % 12 === 0 ? 'rgba(190,190,190,0.3)' : 'rgba(85,85,85,0.3)';
    clH.fillRect(x, 0, 2, 256);
  }
  const clothFabric = finalizeTexture(clC, 1, 1, true, maxAnisotropy);
  const clothNormal = buildNormalFromHeightCanvas(clHC, 1.4, 1, 1, maxAnisotropy);

  // Desert Scrub-Palm Bark (256x256 albedo + normal + roughness)
  const [bkC, bk] = makeCanvas(256, 256);
  const [bkHC, bkH] = makeCanvas(256, 256);
  const [bkRC, bkR] = makeCanvas(256, 256);
  bk.fillStyle = '#634b35';
  bk.fillRect(0, 0, 256, 256);
  bkH.fillStyle = '#787878';
  bkH.fillRect(0, 0, 256, 256);
  bkR.fillStyle = '#dedede'; // ~0.87 matte sun-dried bark
  bkR.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    const dark = rand() > 0.45;
    const w = 2 + rand() * 3;
    bk.fillStyle = dark ? 'rgba(28, 20, 12, 0.4)' : 'rgba(155, 128, 92, 0.24)';
    bk.fillRect(x, 0, w, 256);
    bkH.fillStyle = dark ? '#323232' : '#bdbdbd';
    bkH.fillRect(x, 0, w, 256);
    bkR.fillStyle = dark ? '#f0f0f0' : '#cccccc';
    bkR.fillRect(x, 0, w, 256);
  }
  for (let y = 0; y < 256; y += 18) {
    bk.fillStyle = 'rgba(32, 22, 12, 0.28)';
    bk.fillRect(0, y, 256, 3);
    bkH.fillStyle = '#282828';
    bkH.fillRect(0, y, 256, 3);
  }
  const barkWood = finalizeTexture(bkC, 1, 2, true, maxAnisotropy);
  const barkNormal = buildNormalFromHeightCanvas(bkHC, 2.2, 1, 2, maxAnisotropy);
  const barkRoughness = finalizeTexture(bkRC, 1, 2, false, maxAnisotropy);

  // Arid Tatooine Scrub Palm & Sun-Parched Desert Shrub Fronds
  const makeLeafTex = (warmShift: number) => {
    const [flC, fl] = makeCanvas(256, 256);
    fl.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 185; i++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 102;
      const lx = 128 + Math.cos(a) * dist;
      const ly = 128 + Math.sin(a) * dist;
      const rx = 12 + rand() * 14;
      const ry = 3.5 + rand() * 5;
      const heightRatio = 1 - ly / 256;
      const g = Math.floor(88 + heightRatio * 42 + (rand() - 0.5) * 24);
      const r = Math.floor(86 + warmShift + heightRatio * 44 + (rand() - 0.5) * 20);
      const b = Math.floor(38 + (rand() - 0.5) * 14);
      fl.save();
      fl.translate(lx, ly);
      fl.rotate(a + (rand() - 0.5) * 0.6);
      fl.fillStyle = `rgba(${r}, ${g}, ${b}, 0.94)`;
      fl.beginPath();
      fl.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      fl.fill();
      fl.restore();
    }
    const t = finalizeTexture(flC, 1, 1, true, maxAnisotropy);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  const foliageCanopy = makeLeafTex(0);
  const foliageCanopyWarm = makeLeafTex(24);

  const [hvC, hv] = makeCanvas(256, 256);
  hv.clearRect(0, 0, 256, 256);
  for (let vx = 10; vx < 250; vx += 14) {
    const strandLen = 120 + rand() * 115;
    hv.strokeStyle = '#5c4b2c';
    hv.lineWidth = 2.2;
    hv.beginPath();
    hv.moveTo(vx, 0);
    let cx = vx;
    for (let vy = 16; vy < strandLen; vy += 16) {
      cx += (rand() - 0.5) * 8;
      hv.lineTo(cx, vy);
    }
    hv.stroke();
    for (let vy = 10; vy < strandLen; vy += 12) {
      const lx = vx + (rand() - 0.5) * 14;
      hv.fillStyle = 'rgba(110, 118, 56, 0.9)';
      hv.beginPath();
      hv.ellipse(lx, vy, 7 + rand() * 4, 3.5 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
      hv.fill();
    }
  }
  const hangingVines = finalizeTexture(hvC, 1, 1, true, maxAnisotropy);
  hangingVines.wrapS = THREE.RepeatWrapping;
  hangingVines.wrapT = THREE.ClampToEdgeWrapping;

  // ==========================================================================
  // 8. BLOB SHADOW, BLASTER GLOW & CANTINA MUD-PLASTER CEILING
  // ==========================================================================
  const [bsC, bs] = makeCanvas(128, 128);
  const bsGrad = bs.createRadialGradient(64, 64, 8, 64, 64, 60);
  bsGrad.addColorStop(0, 'rgba(10, 8, 6, 0.72)');
  bsGrad.addColorStop(0.55, 'rgba(10, 8, 6, 0.34)');
  bsGrad.addColorStop(1, 'rgba(10, 8, 6, 0)');
  bs.fillStyle = bsGrad;
  bs.fillRect(0, 0, 128, 128);
  const blobShadow = finalizeTexture(bsC, 1, 1, true, 1);
  blobShadow.wrapS = THREE.ClampToEdgeWrapping;
  blobShadow.wrapT = THREE.ClampToEdgeWrapping;

  const [bgC, bg] = makeCanvas(64, 64);
  const bgGrad = bg.createRadialGradient(32, 32, 2, 32, 32, 30);
  bgGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  bgGrad.addColorStop(0.35, 'rgba(255, 210, 130, 0.85)');
  bgGrad.addColorStop(1, 'rgba(255, 140, 50, 0)');
  bg.fillStyle = bgGrad;
  bg.fillRect(0, 0, 64, 64);
  const blasterGlow = finalizeTexture(bgC, 1, 1, true, 1);
  blasterGlow.wrapS = THREE.ClampToEdgeWrapping;
  blasterGlow.wrapT = THREE.ClampToEdgeWrapping;

  const [cpC, cp] = makeCanvas(256, 256);
  const [cpHC, cpH] = makeCanvas(256, 256);
  cp.fillStyle = '#5c4632';
  cp.fillRect(0, 0, 256, 256);
  cpH.fillStyle = '#808080';
  cpH.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const lighter = rand() > 0.5;
    cp.fillStyle = lighter ? 'rgba(205, 166, 118, 0.1)' : 'rgba(24, 16, 10, 0.15)';
    cp.fillRect(px, py, 4, 4);
    cpH.fillStyle = lighter ? 'rgba(170, 170, 170, 0.3)' : 'rgba(82, 82, 82, 0.3)';
    cpH.fillRect(px, py, 4, 4);
  }
  const ceilingPlaster = finalizeTexture(cpC, 1, 1, true, maxAnisotropy);
  const ceilingNormal = buildNormalFromHeightCanvas(cpHC, 1.35, 1, 1, maxAnisotropy);

  // ==========================================================================
  // 9. HAND-PAINTED PS2 FACES & OUTFIT TEXTURES + TATOOINE TWIN-SUN SKY DOME
  // ==========================================================================
  const makePS2Face = (
    skinBase: string,
    skinShadow: string,
    eyeIris: string,
    hairTone: string,
    lipTone: string,
    scarsOrStubble: boolean
  ) => {
    const [fc, f] = makeCanvas(512, 512);
    const baseGrad = f.createRadialGradient(256, 248, 36, 256, 260, 236);
    baseGrad.addColorStop(0, skinBase);
    baseGrad.addColorStop(0.68, skinBase);
    baseGrad.addColorStop(1, skinShadow);
    f.fillStyle = baseGrad;
    f.fillRect(0, 0, 512, 512);

    const chinSh = f.createLinearGradient(0, 310, 0, 460);
    chinSh.addColorStop(0, 'rgba(110, 62, 38, 0)');
    chinSh.addColorStop(1, 'rgba(92, 48, 28, 0.34)');
    f.fillStyle = chinSh;
    f.fillRect(120, 310, 272, 150);

    for (const cx of [208, 304]) {
      const cheek = f.createRadialGradient(cx, 276, 4, cx, 276, 34);
      cheek.addColorStop(0, 'rgba(195, 104, 82, 0.22)');
      cheek.addColorStop(1, 'rgba(195, 104, 82, 0)');
      f.fillStyle = cheek;
      f.fillRect(cx - 44, 236, 88, 88);
    }

    f.fillStyle = hairTone;
    f.fillRect(0, 0, 140, 512);
    f.fillRect(372, 0, 140, 512);
    f.fillRect(0, 0, 512, 136);

    const drawEye = (ex: number, ey: number, flip: number) => {
      f.fillStyle = 'rgba(85, 48, 34, 0.26)';
      f.beginPath();
      f.ellipse(ex, ey - 4, 26, 17, 0, 0, Math.PI * 2);
      f.fill();
      f.fillStyle = '#faf6f0';
      f.beginPath();
      f.ellipse(ex, ey, 21, 12.4, 0, 0, Math.PI * 2);
      f.fill();
      const irisGrad = f.createRadialGradient(ex, ey - 2, 2, ex, ey, 10.4);
      irisGrad.addColorStop(0, '#ffffff');
      irisGrad.addColorStop(0.35, eyeIris);
      irisGrad.addColorStop(1, '#182436');
      f.fillStyle = irisGrad;
      f.beginPath();
      f.arc(ex, ey, 10.4, 0, Math.PI * 2);
      f.fill();
      f.fillStyle = '#101218';
      f.beginPath();
      f.arc(ex, ey, 4.6, 0, Math.PI * 2);
      f.fill();
      f.fillStyle = '#ffffff';
      f.beginPath();
      f.arc(ex - 3.4, ey - 3.4, 3, 0, Math.PI * 2);
      f.fill();
      f.strokeStyle = '#1e1410';
      f.lineWidth = 5.2;
      f.beginPath();
      f.moveTo(ex - 23, ey - 2);
      f.quadraticCurveTo(ex, ey - 16, ex + 23, ey - 2);
      f.stroke();
      f.strokeStyle = hairTone;
      f.lineWidth = 4.8;
      f.beginPath();
      f.moveTo(ex - 22 * flip, ey - 21);
      f.quadraticCurveTo(ex, ey - 29.6, ex + 20 * flip, ey - 19);
      f.stroke();
    };
    drawEye(212, 236, 1);
    drawEye(300, 236, -1);

    f.fillStyle = 'rgba(255, 240, 224, 0.28)';
    f.fillRect(253, 236, 6, 36);
    f.fillStyle = 'rgba(128, 72, 48, 0.34)';
    f.beginPath();
    f.moveTo(256, 236);
    f.lineTo(265, 278);
    f.lineTo(247, 280);
    f.closePath();
    f.fill();

    f.fillStyle = lipTone;
    f.beginPath();
    f.ellipse(256, 306, 19, 5.6, 0, 0, Math.PI * 2);
    f.fill();
    f.strokeStyle = '#75382e';
    f.lineWidth = 3.2;
    f.beginPath();
    f.moveTo(236, 306);
    f.quadraticCurveTo(256, 311, 276, 306);
    f.stroke();

    if (scarsOrStubble) {
      f.fillStyle = 'rgba(42, 32, 26, 0.16)';
      f.fillRect(176, 292, 160, 68);
    }

    const t = finalizeTexture(fc, 1, 1, true, maxAnisotropy);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  const faceScoundrel = makePS2Face('#eac2a2', '#b8825e', '#3b82f6', '#b8965c', '#c78874', false);
  const faceCitizenWarm = makePS2Face('#e9c2a0', '#b47f5a', '#4f6d5a', '#6d4e34', '#c97e72', false);
  const faceMechanic = makePS2Face('#d69c72', '#9a603c', '#7c4a21', '#2f2620', '#9f6552', true);

  const [stC, st] = makeCanvas(256, 256);
  const stSkin = st.createLinearGradient(0, 0, 0, 256);
  stSkin.addColorStop(0, '#dfb592');
  stSkin.addColorStop(0.55, '#cf9d78');
  stSkin.addColorStop(1, '#a97452');
  st.fillStyle = stSkin;
  st.fillRect(0, 0, 256, 256);
  for (const cx of [64, 192]) {
    const sh = st.createRadialGradient(cx, 84, 4, cx, 84, 44);
    sh.addColorStop(0, 'rgba(130, 74, 46, 0.3)');
    sh.addColorStop(1, 'rgba(130, 74, 46, 0)');
    st.fillStyle = sh;
    st.fillRect(cx - 48, 34, 96, 100);
  }
  st.fillStyle = 'rgba(116, 62, 38, 0.22)';
  st.fillRect(190, 24, 4, 128);
  st.fillRect(62, 50, 4, 96);

  const sashGrad = st.createLinearGradient(0, 168, 0, 256);
  sashGrad.addColorStop(0, '#a3281d');
  sashGrad.addColorStop(0.5, '#7c1a12');
  sashGrad.addColorStop(1, '#3d1d17');
  st.fillStyle = sashGrad;
  st.fillRect(0, 168, 256, 88);
  st.fillStyle = '#dcb266';
  st.fillRect(0, 172, 256, 5);
  st.fillRect(0, 226, 256, 4);
  for (let x = 8; x < 256; x += 28) {
    st.fillStyle = 'rgba(0,0,0,0.24)';
    st.fillRect(x, 178, 8, 48);
  }
  const scoundrelTorso = finalizeTexture(stC, 1, 1, true, maxAnisotropy);

  const [trC, tr] = makeCanvas(256, 256);
  tr.fillStyle = '#312924';
  tr.fillRect(0, 0, 256, 256);
  tr.fillStyle = '#298392';
  tr.fillRect(108, 0, 40, 88);
  tr.fillStyle = '#1b5561';
  for (let y = 10; y < 86; y += 14) tr.fillRect(112, y, 32, 4);
  tr.strokeStyle = '#7b6550';
  tr.lineWidth = 3;
  for (let y = 40; y < 240; y += 36) {
    tr.beginPath();
    tr.moveTo(0, y);
    tr.lineTo(256, y + 14);
    tr.stroke();
  }
  tr.fillStyle = '#4e545c';
  tr.fillRect(0, 145, 256, 111);
  for (let y = 154; y < 248; y += 22) {
    tr.fillStyle = 'rgba(20, 22, 26, 0.48)';
    tr.fillRect(0, y, 256, 4);
    tr.fillStyle = 'rgba(215, 222, 230, 0.16)';
    tr.fillRect(0, y + 4, 256, 2);
  }
  const scoundrelTrousers = finalizeTexture(trC, 1, 1, true, maxAnisotropy);

  const makeGownTexture = (bodiceCol: string, skirtTop: string, skirtBot: string, trimCol: string) => {
    const [gc, g] = makeCanvas(256, 256);
    g.fillStyle = '#e2ba96';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = bodiceCol;
    g.fillRect(0, 24, 256, 78);
    g.fillStyle = '#e2ba96';
    g.beginPath();
    g.moveTo(106, 20);
    g.lineTo(150, 20);
    g.lineTo(128, 72);
    g.closePath();
    g.fill();
    g.fillStyle = '#5f4534';
    g.fillRect(0, 88, 256, 24);
    g.fillStyle = '#e2d6bc';
    for (let x = 0; x < 256; x += 16) {
      g.beginPath();
      g.arc(x + 8, 112, 6, 0, Math.PI);
      g.fill();
    }
    g.strokeStyle = trimCol;
    g.lineWidth = 2.5;
    g.strokeRect(0, 88, 256, 22);
    const sg = g.createLinearGradient(0, 112, 0, 256);
    sg.addColorStop(0, skirtTop);
    sg.addColorStop(1, skirtBot);
    g.fillStyle = sg;
    g.fillRect(0, 112, 256, 144);
    for (let x = 10; x < 256; x += 22) {
      g.fillStyle = 'rgba(15, 20, 24, 0.16)';
      g.fillRect(x, 114, 6, 140);
      g.fillStyle = 'rgba(255, 250, 235, 0.08)';
      g.fillRect(x + 6, 114, 4, 140);
    }
    g.fillStyle = trimCol;
    g.fillRect(0, 236, 256, 14);
    g.strokeStyle = trimCol;
    for (let x = 12; x < 256; x += 24) {
      g.beginPath();
      g.arc(x, 230, 8, Math.PI, 0);
      g.stroke();
    }
    return finalizeTexture(gc, 1, 1, true, maxAnisotropy);
  };
  const citizenGownTeal = makeGownTexture('#9b7e58', '#687a78', '#425050', '#d8b468');
  const citizenGownOlive = makeGownTexture('#7c5238', '#8c6b4e', '#58422f', '#cca258');
  const citizenTunicSand = makeGownTexture('#b89b72', '#7d6952', '#4c3f30', '#c49d56');

  const makeHairTex = (c1: string, c2: string) => {
    const [hc2, h2] = makeCanvas(128, 128);
    const hg = h2.createLinearGradient(0, 0, 0, 128);
    hg.addColorStop(0, c1);
    hg.addColorStop(1, c2);
    h2.fillStyle = hg;
    h2.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 2.5) {
      h2.fillStyle = rand() > 0.45 ? 'rgba(255,245,215,0.2)' : 'rgba(25,18,12,0.22)';
      h2.fillRect(x, 0, 1.5, 128);
    }
    return finalizeTexture(hc2, 1, 1, true, maxAnisotropy);
  };
  const hairBlonde = makeHairTex('#dec082', '#9c7c44');
  const hairChestnut = makeHairTex('#725238', '#3d2a1b');

  const [haC, ha] = makeCanvas(512, 512);
  const haGrad = ha.createLinearGradient(0, 0, 512, 512);
  haGrad.addColorStop(0, '#464f5c');
  haGrad.addColorStop(0.5, '#2e3540');
  haGrad.addColorStop(1, '#1c2129');
  ha.fillStyle = haGrad;
  ha.fillRect(0, 0, 512, 512);
  ha.strokeStyle = '#aeb9c7';
  ha.lineWidth = 8;
  ha.strokeRect(20, 20, 472, 472);
  ha.strokeStyle = '#d4a853';
  ha.lineWidth = 5;
  ha.beginPath();
  ha.moveTo(256, 32);
  ha.lineTo(444, 256);
  ha.lineTo(256, 480);
  ha.lineTo(68, 256);
  ha.closePath();
  ha.stroke();
  for (let i = 0; i < 420; i++) {
    ha.fillStyle = rand() > 0.5 ? 'rgba(220, 228, 238, 0.08)' : 'rgba(10, 12, 16, 0.14)';
    ha.fillRect(rand() * 512, rand() * 512, 3 + rand() * 12, 2);
  }
  const hunterArmor = finalizeTexture(haC, 1, 1, true, maxAnisotropy);

  // Tatooine Binary-Sun Desert Horizon Sky Dome (warm blue-dust zenith -> sunlit gold-sand haze)
  const [skC, sk] = makeCanvas(256, 256);
  const skGrad = sk.createLinearGradient(0, 0, 0, 256);
  skGrad.addColorStop(0.0, '#4e6f8f');
  skGrad.addColorStop(0.24, '#8b999c');
  skGrad.addColorStop(0.44, '#e6914c');
  skGrad.addColorStop(0.58, '#f09d52');
  skGrad.addColorStop(1.0, '#c96528');
  sk.fillStyle = skGrad;
  sk.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const cx = rand() * 256;
    const cy = 54 + rand() * 76;
    const w = 30 + rand() * 68;
    const h = 3 + rand() * 8;
    sk.fillStyle = rand() > 0.4 ? 'rgba(255, 224, 176, 0.18)' : 'rgba(166, 98, 56, 0.12)';
    sk.beginPath();
    sk.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
    sk.fill();
  }
  const skyDomePS2 = finalizeTexture(skC, 1, 1, true, maxAnisotropy);
  skyDomePS2.wrapS = THREE.ClampToEdgeWrapping;
  skyDomePS2.wrapT = THREE.ClampToEdgeWrapping;

  // Mos Espa Grandstand Tiered Crowd Texture (512x512 stepped stone risers + packed spectators)
  const [crC, cr] = makeCanvas(512, 512);
  cr.fillStyle = '#b85c24';
  cr.fillRect(0, 0, 512, 512);
  const crowdPalette = [
    '#f29f54', '#8c5332', '#2f5d6b', '#d97706', '#e6843c',
    '#6b3c28', '#3e4e68', '#ea580c', '#526348', '#9e3e2f',
  ];
  const rowH = 32;
  for (let row = 0; row < 16; row++) {
    const ry = row * rowH;
    cr.fillStyle = '#7c3c1c';
    cr.fillRect(0, ry, 512, 8);
    cr.fillStyle = '#e0823c';
    cr.fillRect(0, ry + 8, 512, 4);
    cr.fillStyle = '#a24e1e';
    cr.fillRect(0, ry + 12, 512, rowH - 12);
    for (let sx = 4; sx < 508; sx += 10 + Math.floor(rand() * 6)) {
      const robe = crowdPalette[Math.floor(rand() * crowdPalette.length)];
      const headShade = rand() > 0.35 ? '#d98448' : '#7c482a';
      cr.fillStyle = robe;
      cr.fillRect(sx, ry + 14, 8, 16);
      cr.fillStyle = headShade;
      cr.fillRect(sx + 2, ry + 6, 5, 8);
    }
  }
  cr.fillStyle = '#e89048';
  cr.fillRect(0, 0, 12, 512);
  cr.fillRect(252, 0, 12, 512);
  const crowdTier = finalizeTexture(crC, 4, 3, true, maxAnisotropy);

  return {
    cobblestonePaving,
    cobblestoneNormal,
    cobblestoneRoughness,
    cobblestoneSpecular,
    stoneWallArcade,
    stoneWallNormal,
    stoneWallRoughness,
    stoneWallSpecular,
    carvedBalustrade,
    stainedLatticeWindow,
    stainedLatticeEmissive,
    cantinaMosaic,
    cantinaMosaicNormal,
    cantinaMosaicRoughness,
    cantinaMosaicSpecular,
    carpetMedallion,
    desertSand,
    desertSandNormal,
    desertSandRoughness,
    metalPlating,
    metalPlatingNormal,
    metalPlatingRoughness,
    metalPlatingMetalness,
    metalPlatingSpecular,
    aurebeshSignAmber,
    aurebeshSignCyan,
    tapestryBanner,
    holoScreen,
    cargoStripe,
    cargoNormal,
    cargoRoughness,
    clothFabric,
    clothNormal,
    tarpStriped,
    tarpNormal,
    barkWood,
    barkNormal,
    barkRoughness,
    foliageCanopy,
    foliageCanopyWarm,
    hangingVines,
    blobShadow,
    blasterGlow,
    ceilingPlaster,
    ceilingNormal,
    faceScoundrel,
    faceCitizenWarm,
    faceMechanic,
    scoundrelTorso,
    scoundrelTrousers,
    citizenGownTeal,
    citizenGownOlive,
    citizenTunicSand,
    hairBlonde,
    hairChestnut,
    hunterArmor,
    skyDomePS2,
    crowdTier,
  };
}
