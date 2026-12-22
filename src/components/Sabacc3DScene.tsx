import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { SabaccCard, SabaccSeatDTO, SabaccTableDTO } from '../game/sabaccEngine';

export interface Sabacc3DSceneProps {
  table: SabaccTableDTO;
  selfPlayerId: string | null;
  swapMode: boolean;
  selectedCardIdx: number | null;
  onSelectCard: (idx: number) => void;
  shiftFlashSeq: number;
}

// ============================================================================
// Procedural 512px PBR CanvasTexture Factories
// ============================================================================

function makeFeltTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Deep radial emerald baize felt
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.52);
  grad.addColorStop(0, '#0f5c43');
  grad.addColorStop(0.55, '#0a4332');
  grad.addColorStop(0.88, '#062c22');
  grad.addColorStop(1, '#041c16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven noise micro-grain
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, 256, 256);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 2, 1);
  }
  for (let i = 0; i < 5000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const g = 110 + Math.floor(rand() * 38);
    bCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.fillRect(x, y, 2, 2);
    const rg = 198 + Math.floor(rand() * 40);
    rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Ornate brass geometric Sabacc inlay lines
  ctx.save();
  ctx.translate(cx, cy);

  // Outer octagon hairline
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rx = Math.cos(a) * 236;
    const ry = Math.sin(a) * 236;
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(217, 173, 74, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner playing ring
  ctx.beginPath();
  ctx.arc(0, 0, 174, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(245, 200, 96, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Center stasis vault ring
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Outer brass compass ticks
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const inner = i % 3 === 0 ? 156 : 166;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * 174, Math.sin(a) * 174);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(245, 200, 96, 0.6)' : 'rgba(245, 200, 96, 0.28)';
    ctx.lineWidth = i % 3 === 0 ? 2 : 1;
    ctx.stroke();
  }

  // Stylized radial card mat arcs for 4 player stations
  for (let s = 0; s < 4; s++) {
    const baseAngle = Math.PI / 2 + s * (Math.PI / 2);
    ctx.beginPath();
    ctx.arc(0, 0, 146, baseAngle - 0.58, baseAngle + 0.58);
    ctx.strokeStyle = 'rgba(245, 200, 96, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Center emblem star
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const r = 46;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(245, 208, 120, 0.42)';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SABACC', 0, -24);
  ctx.font = '10px monospace';
  ctx.fillStyle = 'rgba(167, 243, 208, 0.55)';
  ctx.fillText('ZERO WINS ALL', 0, 24);
  ctx.restore();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);

  return { map, bumpMap, roughnessMap };
}

function makeWoodTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3c1e12';
  ctx.fillRect(0, 0, 256, 256);
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bCtx = bc.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const wave = Math.sin(y * 0.14) * 10 + Math.sin(y * 0.05) * 18;
    const tone = Math.max(0, Math.min(255, Math.floor(48 + wave + ((y * 37) % 13))));
    ctx.fillStyle = `rgb(${tone + 20}, ${Math.floor(tone * 0.56)}, ${Math.floor(tone * 0.34)})`;
    ctx.fillRect(0, y, 256, 1);
    const b = 116 + Math.floor((wave + 28) * 0.6);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(0, y, 256, 1);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 1);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1);
  return { map, bumpMap };
}

function makeCardBackTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 256, 384);
  g.addColorStop(0, '#0f3329');
  g.addColorStop(0.5, '#071b16');
  g.addColorStop(1, '#102f25');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 384);

  // Outer brass frame
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 364);

  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, 208, 336);

  // Ornamental diagonal diamond lattice
  ctx.strokeStyle = 'rgba(217, 164, 65, 0.22)';
  ctx.lineWidth = 2;
  for (let i = -256; i < 640; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 24);
    ctx.lineTo(i + 208, 360);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 208, 24);
    ctx.lineTo(i, 360);
    ctx.stroke();
  }

  // Center crest medallion
  ctx.save();
  ctx.translate(128, 192);
  ctx.fillStyle = '#071915';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * 62;
    const y = Math.sin(a) * 62;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('0', 0, 1);
  ctx.restore();

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('KRAYT\'S LUCK', 128, 62);
  ctx.fillText('SABACC', 128, 326);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function drawSuitIcon(ctx: CanvasRenderingContext2D, suit: SabaccCard['suit'], r: number) {
  ctx.beginPath();
  switch (suit) {
    case 'Sand':
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.45);
      ctx.lineTo(r * 0.38, 0);
      ctx.lineTo(0, r * 0.45);
      ctx.lineTo(-r * 0.38, 0);
      ctx.closePath();
      ctx.fill();
      break;
    case 'Flask':
      ctx.moveTo(-r * 0.25, -r * 0.9);
      ctx.lineTo(r * 0.25, -r * 0.9);
      ctx.lineTo(r * 0.25, -r * 0.35);
      ctx.lineTo(r * 0.78, r * 0.78);
      ctx.lineTo(-r * 0.78, r * 0.78);
      ctx.lineTo(-r * 0.25, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      break;
    case 'Saber':
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.26, -r * 0.26);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.26, r * 0.26);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.26, r * 0.26);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.26, -r * 0.26);
      ctx.closePath();
      ctx.fill();
      break;
    case 'Stave':
      ctx.fillRect(-r * 0.2, -r * 0.92, r * 0.4, r * 1.84);
      ctx.fillRect(-r * 0.58, -r * 0.48, r * 1.16, r * 0.22);
      ctx.fillRect(-r * 0.58, r * 0.26, r * 1.16, r * 0.22);
      break;
    case 'Coin':
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      break;
    default: // Sylop
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.48;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
}

function makeCardFaceTexture(card: SabaccCard, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  const isSylop = card.value === 0;
  const isPos = card.value > 0;

  const grad = ctx.createLinearGradient(0, 0, 256, 384);
  if (isSylop) {
    grad.addColorStop(0, '#0f5c43');
    grad.addColorStop(0.5, '#133d38');
    grad.addColorStop(1, '#1d2738');
  } else if (isPos) {
    grad.addColorStop(0, '#44260a');
    grad.addColorStop(0.5, '#2b1607');
    grad.addColorStop(1, '#1c0e05');
  } else {
    grad.addColorStop(0, '#0d2c42');
    grad.addColorStop(0.5, '#0b1e2e');
    grad.addColorStop(1, '#08121c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  // Subtle metallic vignette border
  const borderCol = isSylop ? '#6ee7b7' : isPos ? '#fbbf24' : '#38bdf8';
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 368);
  ctx.strokeStyle = 'rgba(255, 232, 165, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(20, 20, 216, 344);

  // Center hexagonal emblem plate
  ctx.save();
  ctx.translate(128, 198);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * 68;
    const y = Math.sin(a) * 68;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fill();
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -10);
  ctx.fillStyle = isSylop ? '#a7f3d0' : isPos ? '#fde68a' : '#bae6fd';
  drawSuitIcon(ctx, card.suit, 36);
  ctx.restore();

  ctx.font = 'bold 17px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = borderCol;
  ctx.fillText(isSylop ? 'SYLOP' : card.suit.toUpperCase(), 0, 42);
  ctx.restore();

  // Top big value
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(card.label, 128, 82);

  // Corners
  ctx.fillStyle = borderCol;
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(card.label, 30, 50);
  ctx.textAlign = 'right';
  ctx.fillText(card.label, 226, 336);

  // Footer
  ctx.fillStyle = 'rgba(248, 250, 252, 0.52)';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isSylop ? 'WILD ZERO' : isPos ? 'POSITIVE' : 'NEGATIVE', 128, 302);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeDieFaceTexture(pips: number, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 52, 8, 64, 64, 86);
  g.addColorStop(0, '#fde68a');
  g.addColorStop(0.7, '#d99e26');
  g.addColorStop(1, '#925d08');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#783f04';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  const spots: Record<number, [number, number][]> = {
    1: [[64, 64]],
    2: [[36, 36], [92, 92]],
    3: [[36, 36], [64, 64], [92, 92]],
    4: [[36, 36], [92, 36], [36, 92], [92, 92]],
    5: [[36, 36], [92, 36], [64, 64], [36, 92], [92, 92]],
    6: [[36, 32], [92, 32], [36, 64], [92, 64], [36, 96], [92, 96]],
  };
  for (const [x, y] of spots[pips] || spots[1]) {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#291504';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 2, y - 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeNameplateTexture(
  name: string,
  subtitle: string,
  accent: string,
  isTurn: boolean
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 84);

  // Dark rounded plaque
  ctx.fillStyle = isTurn ? 'rgba(42, 24, 6, 0.94)' : 'rgba(14, 18, 16, 0.88)';
  ctx.strokeStyle = isTurn ? '#fbbf24' : accent;
  ctx.lineWidth = isTurn ? 5 : 3;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 72, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 128, 32);

  ctx.fillStyle = isTurn ? '#fde68a' : '#cbd5e1';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(subtitle.slice(0, 22), 128, 60);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// Composite 3D Character Builders
// ============================================================================

function buildDealerBust(kind: 'noble' | 'pilot' | 'droid', accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const torsoMat = new THREE.MeshStandardMaterial({
    color: kind === 'droid' ? 0x22302d : kind === 'pilot' ? 0x3a261c : 0x2d1424,
    roughness: kind === 'droid' ? 0.3 : 0.72,
    metalness: kind === 'droid' ? 0.82 : 0.14,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: kind === 'noble' ? 0x45121d : kind === 'pilot' ? 0x1e293b : 0x1c2524,
    roughness: 0.82,
    metalness: 0.06,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accent,
    roughness: 0.24,
    metalness: 0.88,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: kind === 'droid' ? 0x51635f : kind === 'pilot' ? 0xcf9b72 : 0x8f9aa8,
    roughness: kind === 'droid' ? 0.28 : 0.62,
    metalness: kind === 'droid' ? 0.84 : 0.06,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.32,
    metalness: 0.85,
  });

  // High-backed dealer chair silhouette behind bust
  const chairBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 1.85, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x291114, roughness: 0.82 })
  );
  chairBack.position.set(0, 0.92, -0.45);
  g.add(chairBack);
  const chairTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.2), trimMat);
  chairTrim.position.set(0, 1.84, -0.45);
  g.add(chairTrim);

  // Chest / tailored tunic & outer cloak mantle
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 1.05, 12), torsoMat);
  torso.position.y = 0.52;
  g.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.32), capeMat);
  chestPlate.position.set(0, 0.72, 0.28);
  g.add(chestPlate);

  // Glowing chest emblem / syndicate medallion
  const emblem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    new THREE.MeshBasicMaterial({ color: kind === 'droid' ? 0x34d399 : accentHex })
  );
  emblem.position.set(0, 0.78, 0.46);
  g.add(emblem);

  // Ornate swept shoulder mantle & collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 16), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.02;
  g.add(collar);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), trimMat);
    pad.scale.set(1.15, 0.62, 0.92);
    pad.position.set(side * 0.48, 0.92, 0.02);
    g.add(pad);
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), trimMat);
    lapel.position.set(side * 0.18, 0.7, 0.38);
    lapel.rotation.z = side * -0.22;
    g.add(lapel);
  }

  // Neck stalk
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.24, 10), kind === 'droid' ? darkMetalMat : skinMat);
  neck.position.y = 1.12;
  g.add(neck);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.4, 0);
  headPivot.name = 'headPivot';
  const head = new THREE.Mesh(
    kind === 'droid'
      ? new THREE.CylinderGeometry(0.2, 0.24, 0.46, 8)
      : new THREE.SphereGeometry(0.28, 16, 14),
    skinMat
  );
  head.scale.set(0.95, 1.08, 1.0);
  headPivot.add(head);

  if (kind === 'noble') {
    // Sculpted syndicate nobleman crest, cybernetic monocle & jaw beard
    const helmBand = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.14, 12), darkMetalMat);
    helmBand.position.y = 0.2;
    headPivot.add(helmBand);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 8, 16), trimMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.y = 0.18;
    headPivot.add(crest);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), darkMetalMat);
    jaw.position.set(0, -0.17, 0.12);
    headPivot.add(jaw);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
    eyeL.position.set(-0.1, 0.04, 0.25);
    headPivot.add(eyeL);
    const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 8, 12), trimMat);
    monocle.position.set(0.1, 0.04, 0.255);
    headPivot.add(monocle);
    const eyeR = new THREE.Mesh(new THREE.CircleGeometry(0.052, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    eyeR.position.set(0.1, 0.04, 0.256);
    headPivot.add(eyeR);
  } else if (kind === 'pilot') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.13, 0.22), darkMetalMat);
    visor.position.set(0, 0.09, 0.2);
    headPivot.add(visor);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), capeMat);
    cap.position.y = 0.04;
    headPivot.add(cap);
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.05), darkMetalMat);
    smile.position.set(0, -0.1, 0.25);
    headPivot.add(smile);
  } else {
    const opticMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), opticMat);
      eye.position.set(side * 0.1, 0.05, 0.23);
      headPivot.add(eye);
    }
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.36), trimMat);
    fin.position.set(0, 0.24, 0);
    headPivot.add(fin);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.06), darkMetalMat);
    grille.position.set(0, -0.12, 0.22);
    headPivot.add(grille);
  }
  g.add(headPivot);

  return g;
}

function buildSeatChair(brassMat: THREE.Material): THREE.Group {
  const chair = new THREE.Group();
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x3b151a,
    roughness: 0.82,
    metalness: 0.05,
  });
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.2, 12), cushionMat);
  seat.position.y = -0.18;
  chair.add(seat);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.035, 6, 16), brassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.09;
  chair.add(rim);

  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.68, 12, 1, true, Math.PI * 0.72, Math.PI * 0.56), cushionMat);
  back.material.side = THREE.DoubleSide;
  back.position.y = 0.22;
  chair.add(back);

  return chair;
}

// ============================================================================
// Relative Seat Placement Helper (Viewer ALWAYS sits at South / Slot 0)
// ============================================================================

interface RelativeSlotPose {
  seatPos: THREE.Vector3;
  cardCenter: THREE.Vector3;
  chipPos: THREE.Vector3;
  namePos: THREE.Vector3;
  arcAngle: number;
  yawToCenter: number;
}

// 4 slots rotated so local viewer is always Slot 0 (bottom-front, close to camera)
const REL_SLOTS: RelativeSlotPose[] = [
  {
    seatPos: new THREE.Vector3(0, 0.0, 3.85),
    cardCenter: new THREE.Vector3(0, 0.28, 1.82),
    chipPos: new THREE.Vector3(1.22, 0.04, 1.24),
    namePos: new THREE.Vector3(0, 0.9, 3.0),
    arcAngle: Math.PI / 2,
    yawToCenter: Math.PI,
  },
  {
    seatPos: new THREE.Vector3(-3.6, 0.0, 0.1),
    cardCenter: new THREE.Vector3(-1.82, 0.12, 0.1),
    chipPos: new THREE.Vector3(-1.26, 0.04, -0.78),
    namePos: new THREE.Vector3(-2.75, 1.48, 0.25),
    arcAngle: Math.PI,
    yawToCenter: Math.PI / 2,
  },
  {
    seatPos: new THREE.Vector3(0, 0.0, -3.55),
    cardCenter: new THREE.Vector3(0, 0.12, -1.76),
    chipPos: new THREE.Vector3(-1.16, 0.04, -1.28),
    namePos: new THREE.Vector3(1.38, 1.24, -2.95),
    arcAngle: -Math.PI / 2,
    yawToCenter: 0,
  },
  {
    seatPos: new THREE.Vector3(3.6, 0.0, 0.1),
    cardCenter: new THREE.Vector3(1.82, 0.12, 0.1),
    chipPos: new THREE.Vector3(1.26, 0.04, -0.78),
    namePos: new THREE.Vector3(2.75, 1.48, 0.25),
    arcAngle: 0,
    yawToCenter: -Math.PI / 2,
  },
];

// Rotation euler to put die pip value (1..6) on TOP (+Y) face
function getDieTopEuler(val: number): THREE.Euler {
  // BoxGeometry material order: +X(3), -X(4), +Y(1), -Y(6), +Z(2), -Z(5)
  switch (val) {
    case 1:
      return new THREE.Euler(0, 0, 0);
    case 6:
      return new THREE.Euler(Math.PI, 0, 0);
    case 2:
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 5:
      return new THREE.Euler(Math.PI / 2, 0, 0);
    case 3:
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 4:
      return new THREE.Euler(0, 0, -Math.PI / 2);
    default:
      return new THREE.Euler(0, 0, 0);
  }
}

interface CardSlotMesh {
  group: THREE.Group;
  cardMesh: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  highlightRim: THREE.Mesh;
  cardKey: string;
  targetPos: THREE.Vector3;
  targetRot: THREE.Euler;
  targetScale: number;
  visible: boolean;
  cardIndex: number;
  relSlot: number;
}

export const Sabacc3DScene: React.FC<Sabacc3DSceneProps> = (props) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef<Sabacc3DSceneProps>(props);
  propsRef.current = props;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initW = Math.max(container.clientWidth || 640, 200);
    const initH = Math.max(container.clientHeight || 420, 180);

    // 1. Single-mount WebGLRenderer (no throwaway WebGL2 probe!)
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        isSoftwareGl = /swiftshader|llvmpipe|software|angle.*swift/i.test(str);
      }
    } catch {
      isSoftwareGl = false;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      renderer.setSize(
        Math.max(container.clientWidth || 640, 200),
        Math.max(container.clientHeight || 420, 180),
        false
      );
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    // 2. Scene, Fog & Studio PMREM Environment
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0806);
    scene.fog = new THREE.FogExp2(0x120a07, 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.2, 65);
    camera.position.set(0, 4.95, 6.75);
    camera.lookAt(0, 0.2, -0.35);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 3. Three-point Warm Casino Lighting
    const hemi = new THREE.HemisphereLight(0xfde8c8, 0x1e2c26, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6bd, 2.1);
    keyLight.position.set(2.5, 8.5, 4.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -5.5;
      keyLight.shadow.camera.right = 5.5;
      keyLight.shadow.camera.top = 5.5;
      keyLight.shadow.camera.bottom = -5.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const chandelierLight = new THREE.PointLight(0xffcf87, 26, 18, 1.35);
    chandelierLight.position.set(0, 4.8, 0);
    scene.add(chandelierLight);

    const potGlowLight = new THREE.PointLight(0x10b981, 10, 9, 1.6);
    potGlowLight.position.set(0, 0.65, 0);
    scene.add(potGlowLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 8, 14, 1.5);
    rimLight.position.set(-4.2, 3.2, -4.5);
    scene.add(rimLight);

    const turnSpotLight = new THREE.PointLight(0xfbbf24, 0, 8, 1.5);
    turnSpotLight.position.set(0, 2.4, 2.0);
    scene.add(turnSpotLight);

    // 4. Shared Procedural Textures & Materials
    const feltTex = makeFeltTextures(maxAniso);
    const woodTex = makeWoodTexture(maxAniso);
    const cardBackTex = makeCardBackTexture(maxAniso);
    const cardFaceCache = new Map<string, THREE.CanvasTexture>();
    const getCardFaceTex = (card: SabaccCard) => {
      const key = `${card.suit}_${card.value}`;
      let t = cardFaceCache.get(key);
      if (!t) {
        t = makeCardFaceTexture(card, maxAniso);
        cardFaceCache.set(key, t);
      }
      return t;
    };

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      roughness: 0.26,
      metalness: 0.88,
    });
    const darkBrassMat = new THREE.MeshStandardMaterial({
      color: 0x8f621e,
      roughness: 0.36,
      metalness: 0.82,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.42,
      metalness: 0.08,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x3b1512,
      roughness: 0.56,
      metalness: 0.06,
    });
    const feltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: feltTex.map,
      bumpMap: feltTex.bumpMap,
      bumpScale: 0.015,
      roughnessMap: feltTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xd4b26a,
      roughness: 0.4,
      metalness: 0.55,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cardBackTex,
      roughness: 0.44,
      metalness: 0.14,
    });

    // 5. Octagonal Luxury Sabacc Table
    const tableGroup = new THREE.Group();
    scene.add(tableGroup);

    // Pedestal base
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 2.15, 2.2, 8),
      woodMat
    );
    pedestal.position.y = -1.42;
    tableGroup.add(pedestal);

    const floorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(18, 32),
      new THREE.MeshStandardMaterial({ color: 0x160e0a, roughness: 0.78, metalness: 0.1 })
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -2.5;
    floorDisc.receiveShadow = true;
    tableGroup.add(floorDisc);

    // Apron hull
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(3.48, 3.22, 0.56, 8), woodMat);
    apron.position.y = -0.32;
    tableGroup.add(apron);

    // Brass mid-trim
    const midTrim = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.055, 8, 8), brassMat);
    midTrim.rotation.x = Math.PI / 2;
    midTrim.rotation.z = Math.PI / 8;
    midTrim.position.y = -0.05;
    tableGroup.add(midTrim);

    // Quilted leather padded rail bolster
    const bolster = new THREE.Mesh(new THREE.TorusGeometry(3.16, 0.27, 14, 8), leatherMat);
    bolster.rotation.x = Math.PI / 2;
    bolster.rotation.z = Math.PI / 8;
    bolster.position.y = 0.06;
    bolster.receiveShadow = true;
    tableGroup.add(bolster);

    // Inner brass inlay ring around felt
    const innerBrass = new THREE.Mesh(new THREE.TorusGeometry(2.91, 0.045, 8, 8), brassMat);
    innerBrass.rotation.x = Math.PI / 2;
    innerBrass.rotation.z = Math.PI / 8;
    innerBrass.position.y = 0.04;
    tableGroup.add(innerBrass);

    // Main emerald playing felt surface
    const feltMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.92, 2.92, 0.12, 8), feltMat);
    feltMesh.rotation.y = Math.PI / 8;
    feltMesh.position.y = -0.06;
    feltMesh.receiveShadow = true;
    tableGroup.add(feltMesh);

    // Center glowing holographic Sabacc stasis vault (recessed dark gunmetal + crisp emerald rim)
    const holoBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.74, 0.045, 24),
      new THREE.MeshStandardMaterial({ color: 0x0b1a16, roughness: 0.25, metalness: 0.85 })
    );
    holoBase.position.y = 0.016;
    tableGroup.add(holoBase);

    const holoBrassRim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.025, 8, 32), brassMat);
    holoBrassRim.rotation.x = Math.PI / 2;
    holoBrassRim.position.y = 0.042;
    tableGroup.add(holoBrassRim);

    const holoRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.018, 8, 32), holoRingMat);
    holoRing.rotation.x = Math.PI / 2;
    holoRing.position.y = 0.055;
    tableGroup.add(holoRing);

    const holoCoreMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const holoCore = new THREE.Mesh(new THREE.CircleGeometry(0.56, 24), holoCoreMat);
    holoCore.rotation.x = -Math.PI / 2;
    holoCore.position.y = 0.045;
    tableGroup.add(holoCore);

    // Subtle rising vertical halo ring (pulses on Sabacc Shift / Pure Sabacc)
    const shiftRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shiftRing = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.05, 8, 32), shiftRingMat);
    shiftRing.rotation.x = Math.PI / 2;
    shiftRing.position.y = 0.14;
    tableGroup.add(shiftRing);

    // 6. Card Shoe & Discard Cradle
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(1.52, 0.02, -1.62);
    shoeGroup.rotation.y = -0.58;
    const shoeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.96), woodMat);
    shoeFrame.position.y = 0.16;
    shoeGroup.add(shoeFrame);
    const shoeBrass = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 1.0), brassMat);
    shoeBrass.position.y = 0.02;
    shoeGroup.add(shoeBrass);
    const deckBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.26, 0.72),
      [edgeMat, edgeMat, backMat, edgeMat, edgeMat, edgeMat]
    );
    deckBlock.position.set(0, 0.2, 0.06);
    shoeGroup.add(deckBlock);
    tableGroup.add(shoeGroup);

    // 7. Ambient Casino Architecture & Chandelier
    const chandelierGroup = new THREE.Group();
    chandelierGroup.position.y = 4.6;
    const chanOuter = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.08, 8, 24), brassMat);
    chanOuter.rotation.x = Math.PI / 2;
    chandelierGroup.add(chanOuter);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe4a3 })
      );
      bulb.position.set(Math.cos(a) * 2.8, -0.08, Math.sin(a) * 2.8);
      chandelierGroup.add(bulb);
    }
    scene.add(chandelierGroup);

    // Luxury VIP cantina room rotunda backdrop (curved paneled wall + glowing arched alcoves!)
    const rotundaMat = new THREE.MeshStandardMaterial({
      color: 0x1a0f0a,
      roughness: 0.85,
      metalness: 0.08,
      side: THREE.BackSide,
    });
    const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 9.5, 16, 1, true), rotundaMat);
    rotunda.position.y = 2.0;
    scene.add(rotunda);

    const wainscot = new THREE.Mesh(
      new THREE.CylinderGeometry(11.35, 11.35, 2.2, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x2a140d, roughness: 0.65, side: THREE.BackSide })
    );
    wainscot.position.y = -1.4;
    scene.add(wainscot);

    const wallTrim = new THREE.Mesh(new THREE.TorusGeometry(11.2, 0.08, 6, 32), darkBrassMat);
    wallTrim.rotation.x = Math.PI / 2;
    wallTrim.position.y = -0.3;
    scene.add(wallTrim);

    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.5, 9.2, 8);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2c1810, roughness: 0.68, metalness: 0.14 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * 10.6;
      const pz = Math.sin(a) * 10.6;
      if (pz > 5.0) continue; // Keep behind camera open
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(px, 2.0, pz);
      scene.add(p);

      // Brushed brass pillar collar
      const pRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 6, 12), brassMat);
      pRing.rotation.x = Math.PI / 2;
      pRing.position.set(px, 0.6, pz);
      scene.add(pRing);

      // Warm backlit amber/emerald cantina alcove light bar
      const sconce = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.85, 0.12),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf59e0b : 0x10b981 })
      );
      sconce.position.set(px * 0.94, 2.15, pz * 0.94);
      sconce.lookAt(0, 2.15, 0);
      scene.add(sconce);
    }

    // Distant illuminated cantina bar counter glow directly behind dealer
    const vipArch = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.12, 8, 24, Math.PI),
      brassMat
    );
    vipArch.position.set(0, 0.0, -9.8);
    scene.add(vipArch);
    const vipHalo = new THREE.Mesh(
      new THREE.CircleGeometry(3.48, 24, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x0f3b2e, transparent: true, opacity: 0.48 })
    );
    vipHalo.position.set(0, 0.0, -9.9);
    scene.add(vipHalo);

    // Floating dust motes (zero-GC preallocated Points)
    const moteCount = 48;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 9;
      motePos[i * 3 + 1] = 0.5 + Math.random() * 4.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 7;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.055,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // 8. House Dealer / Croupier behind the far edge
    let activeDealerKind = propsRef.current.table.dealerKind;
    let dealerGroup = buildDealerBust(activeDealerKind, propsRef.current.table.dealerAccent);
    dealerGroup.position.set(0, -0.55, -3.95);
    scene.add(dealerGroup);

    // 9. Multi-Player Seat Stations (chairs, avatars, glowing arcs, nameplates, chip stacks)
    const chipGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.042, 16);
    const chipGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.72 });
    const chipTealMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35, metalness: 0.45 });
    const chipCrimsonMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4, metalness: 0.35 });
    const chipBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.45 });

    const centerChipGroup = new THREE.Group();
    tableGroup.add(centerChipGroup);
    const centerChips: THREE.Mesh[] = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(chipGeo, i % 3 === 0 ? chipGoldMat : i % 3 === 1 ? chipTealMat : chipCrimsonMat);
      m.visible = false;
      centerChipGroup.add(m);
      centerChips.push(m);
    }

    interface SeatVisual {
      chair: THREE.Group;
      avatar: THREE.Group;
      bodyMat: THREE.MeshStandardMaterial;
      headMat: THREE.MeshStandardMaterial;
      trimMat: THREE.MeshStandardMaterial;
      arcMesh: THREE.Mesh;
      arcMat: THREE.MeshBasicMaterial;
      plateSprite: THREE.Sprite;
      plateMat: THREE.SpriteMaterial;
      plateKey: string;
      chipMeshes: THREE.Mesh[];
    }
    const seatVisuals: SeatVisual[] = REL_SLOTS.map((slot, relIdx) => {
      const chair = buildSeatChair(brassMat);
      chair.position.copy(slot.seatPos);
      chair.position.y = -0.35;
      chair.rotation.y = slot.yawToCenter;
      chair.visible = relIdx !== 0; // Don't block camera with local player chair
      tableGroup.add(chair);

      const avatar = new THREE.Group();
      avatar.position.copy(slot.seatPos);
      avatar.position.y = -0.25;
      avatar.rotation.y = slot.yawToCenter;
      avatar.visible = false;

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.15 });
      const headMat = new THREE.MeshStandardMaterial({ color: 0xcba07e, roughness: 0.62, metalness: 0.05 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.78 });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.92, 10), bodyMat);
      torso.position.y = 0.46;
      avatar.add(torso);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 12), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.9;
      avatar.add(collar);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), headMat);
      head.position.y = 1.18;
      avatar.add(head);
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.085, 0.16),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.85 })
      );
      visor.position.set(0, 1.2, 0.17);
      avatar.add(visor);
      for (const side of [-1, 1]) {
        const sh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), trimMat);
        sh.scale.set(1.1, 0.65, 0.9);
        sh.position.set(side * 0.36, 0.84, 0);
        avatar.add(sh);
      }
      tableGroup.add(avatar);

      // Glowing turn arc inlaid on felt
      const arcMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const arcGeo = new THREE.RingGeometry(2.58, 2.74, 18, 1, slot.arcAngle - 0.56, 1.12);
      const arcMesh = new THREE.Mesh(arcGeo, arcMat);
      arcMesh.rotation.x = -Math.PI / 2;
      arcMesh.position.y = 0.02;
      tableGroup.add(arcMesh);

      const plateMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
      const plateSprite = new THREE.Sprite(plateMat);
      plateSprite.position.copy(slot.namePos);
      plateSprite.scale.set(1.42, 0.46, 1);
      plateSprite.visible = false;
      tableGroup.add(plateSprite);

      const chipMeshes: THREE.Mesh[] = [];
      for (let c = 0; c < 10; c++) {
        const cm = new THREE.Mesh(chipGeo, relIdx === 0 ? chipGoldMat : c % 2 === 0 ? chipBlueMat : chipGoldMat);
        cm.visible = false;
        tableGroup.add(cm);
        chipMeshes.push(cm);
      }

      return {
        chair,
        avatar,
        bodyMat,
        headMat,
        trimMat,
        arcMesh,
        arcMat,
        plateSprite,
        plateMat,
        plateKey: '',
        chipMeshes,
      };
    });

    // 10. Pre-allocated Card Slot Pool (4 seats x 5 cards = 20 cards)
    const cardGeo = new THREE.BoxGeometry(0.68, 0.022, 1.02);
    const rimGeo = new THREE.PlaneGeometry(0.75, 1.09);
    const cardSlots: CardSlotMesh[][] = [];
    const clickableCardMeshes: THREE.Object3D[] = [];

    for (let r = 0; r < 4; r++) {
      const seatCards: CardSlotMesh[] = [];
      for (let i = 0; i < 5; i++) {
        const group = new THREE.Group();
        group.visible = false;
        group.position.copy(shoeGroup.position);

        const faceMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: cardBackTex,
          roughness: 0.36,
          metalness: 0.14,
        });
        const cardMesh = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, faceMat, backMat, edgeMat, edgeMat]);
        cardMesh.castShadow = !isSoftwareGl;
        cardMesh.userData = { relSlot: r, cardIndex: i };
        group.add(cardMesh);

        const highlightRim = new THREE.Mesh(
          rimGeo,
          new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        highlightRim.rotation.x = -Math.PI / 2;
        highlightRim.position.y = -0.015;
        group.add(highlightRim);

        tableGroup.add(group);
        if (r === 0) clickableCardMeshes.push(cardMesh);

        seatCards.push({
          group,
          cardMesh,
          faceMat,
          highlightRim,
          cardKey: '',
          targetPos: shoeGroup.position.clone(),
          targetRot: new THREE.Euler(0, 0, Math.PI),
          targetScale: 1,
          visible: false,
          cardIndex: i,
          relSlot: r,
        });
      }
      cardSlots.push(seatCards);
    }

    // 11. Tumbling Golden Chance Cubes (sleek tabletop scale!)
    const dieGeo = new THREE.BoxGeometry(0.23, 0.23, 0.23);
    const dieMats = [3, 4, 1, 6, 2, 5].map(
      (n) =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: makeDieFaceTexture(n, maxAniso),
          roughness: 0.25,
          metalness: 0.72,
        })
    );
    const die1 = new THREE.Mesh(dieGeo, dieMats);
    die1.position.set(-1.18, 0.14, 0.62);
    die1.castShadow = !isSoftwareGl;
    tableGroup.add(die1);
    const die2 = new THREE.Mesh(dieGeo, dieMats);
    die2.position.set(-0.84, 0.14, 0.74);
    die2.castShadow = !isSoftwareGl;
    tableGroup.add(die2);

    let lastRollSeq = propsRef.current.table.cubesRollSeq;
    let rollTimer = 0;
    let lastShiftFlash = propsRef.current.shiftFlashSeq;
    let shiftAnim = 0;

    // 12. Pointer Parallax & Raycast Card Picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerParallaxX = 0;
    let pointerParallaxY = 0;
    let hoveredCardIdx: number | null = null;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      pointerNdc.set(nx, ny);
      pointerParallaxX = nx * 0.55;
      pointerParallaxY = ny * 0.26;

      if (propsRef.current.swapMode) {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(clickableCardMeshes, false);
        if (hits.length > 0) {
          const hit = hits[0].object;
          const idx = hit.userData.cardIndex as number;
          hoveredCardIdx = Number.isInteger(idx) ? idx : null;
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      hoveredCardIdx = null;
      renderer.domElement.style.cursor = 'default';
    };

    const handlePointerDown = (ev: PointerEvent) => {
      if (!propsRef.current.swapMode) return;
      updatePointer(ev);
      if (hoveredCardIdx !== null) {
        propsRef.current.onSelectCard(hoveredCardIdx);
      }
    };

    renderer.domElement.addEventListener('pointermove', updatePointer);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // 13. ResizeObserver
    const resize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth || 640, 200);
      const h = Math.max(container.clientHeight || 420, 180);
      camera.aspect = w / h;
      // Slightly pull back on narrow portrait viewports so all 4 seats stay framed!
      const isPortrait = w / h < 0.95;
      camera.fov = isPortrait ? 56 : 42;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    // 14. Reusable scratch math objects (zero allocations in RAF)
    const _vLook = new THREE.Vector3(0, 0.16, -0.25);
    const _vCamTarget = new THREE.Vector3();
    const _vDie1Home = new THREE.Vector3(-1.18, 0.13, 0.62);
    const _vDie2Home = new THREE.Vector3(-0.84, 0.13, 0.74);
    const _qTmp = new THREE.Quaternion();
    const _eulerTmp = new THREE.Euler();

    let disposed = false;
    let rafId = 0;
    let timerId: number | null = null;
    let lastMs = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(cb);
        return;
      }
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const st = sync ? gl2.clientWaitSync(sync, 0, 0) : gl2.ALREADY_SIGNALED;
          if (st === gl2.TIMEOUT_EXPIRED) {
            timerId = window.setTimeout(poll, 16);
          } else {
            if (sync) gl2.deleteSync(sync);
            timerId = window.setTimeout(cb, 65);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(cb, 65);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastMs) / 1000, 0.001), 0.05);
      lastMs = now;
      elapsed += dt;

      const cur = propsRef.current;
      const { table, selfPlayerId, swapMode, selectedCardIdx, shiftFlashSeq } = cur;

      // Rebuild dealer bust only if table switched
      if (table.dealerKind !== activeDealerKind) {
        scene.remove(dealerGroup);
        activeDealerKind = table.dealerKind;
        dealerGroup = buildDealerBust(activeDealerKind, table.dealerAccent);
        dealerGroup.position.set(0, -0.55, -3.95);
        scene.add(dealerGroup);
      }

      // Compute viewer rotation offset so local player is always RelSlot 0
      const selfSeatIdx = selfPlayerId
        ? Math.max(
            0,
            table.seats.findIndex((s) => s.playerId === selfPlayerId)
          )
        : 0;
      const seatByRel: (SabaccSeatDTO | undefined)[] = [
        table.seats[selfSeatIdx % 4],
        table.seats[(selfSeatIdx + 1) % 4],
        table.seats[(selfSeatIdx + 2) % 4],
        table.seats[(selfSeatIdx + 3) % 4],
      ];

      // Trigger Chance Cube roll animation on new seq
      if (table.cubesRollSeq !== lastRollSeq) {
        lastRollSeq = table.cubesRollSeq;
        rollTimer = 1.05;
      }

      // Trigger Sabacc Shift flash ring
      if (shiftFlashSeq !== lastShiftFlash) {
        lastShiftFlash = shiftFlashSeq;
        shiftAnim = 1.0;
      }

      // Dealer subtle breathing & head turn toward active player
      const dealerHead = dealerGroup.getObjectByName('headPivot');
      if (dealerHead) {
        let targetHeadYaw = 0;
        if (table.turnSeatIndex !== null) {
          const relTurn = (table.turnSeatIndex - selfSeatIdx + 4) % 4;
          targetHeadYaw = relTurn === 1 ? -0.45 : relTurn === 3 ? 0.45 : 0;
        } else {
          targetHeadYaw = Math.sin(elapsed * 0.45) * 0.16;
        }
        dealerHead.rotation.y += (targetHeadYaw - dealerHead.rotation.y) * (1 - Math.exp(-5 * dt));
      }

      // Update holo rings & shift shockwave
      holoRing.rotation.z = elapsed * 0.55;
      holoRingMat.opacity = 0.45 + Math.sin(elapsed * 2.5) * 0.12;
      holoCoreMat.opacity = table.phase === 'RESULT' ? 0.34 : 0.18 + Math.sin(elapsed * 2.1) * 0.06;

      if (shiftAnim > 0) {
        shiftAnim = Math.max(0, shiftAnim - dt * 0.9);
        const s = 1 + (1 - shiftAnim) * 2.4;
        shiftRing.scale.set(s, s, 1);
        shiftRing.position.y = 0.14 + (1 - shiftAnim) * 1.1;
        shiftRingMat.opacity = shiftAnim * 0.85;
        shiftRingMat.color.setHex(0xfbbf24);
        potGlowLight.color.setHex(0xfbbf24);
        potGlowLight.intensity = 10 + shiftAnim * 24;
      } else {
        shiftRingMat.opacity = 0;
        potGlowLight.color.setHex(table.phase === 'RESULT' ? 0x34d399 : 0x10b981);
        potGlowLight.intensity = 9 + Math.sin(elapsed * 2.0) * 1.5;
      }

      // Update drifting dust motes
      const mAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let my = mAttr.getY(i) + dt * 0.08;
        if (my > 5.0) my = 0.5;
        mAttr.setY(i, my);
      }
      mAttr.needsUpdate = true;

      // Update seats, arcs, avatars, nameplates, chip stacks & cards
      let activeTurnLightPos: THREE.Vector3 | null = null;
      const damp = 1 - Math.exp(-9.5 * dt);

      // Show remote human avatars (hide slot 0 so camera isn't blocked,
      // and hide generic avatar when seat.isBot so the sculpted dealerGroup shines!)
      const rel2Seat = seatByRel[2];
      const targetDealerZ = rel2Seat && rel2Seat.playerId && !rel2Seat.isBot ? -4.55 : -3.62;
      dealerGroup.position.z += (targetDealerZ - dealerGroup.position.z) * damp;
      dealerGroup.position.y = -0.5 + Math.sin(elapsed * 1.4) * 0.025;

      for (let rel = 0; rel < 4; rel++) {
        const seat = seatByRel[rel];
        const vis = seatVisuals[rel];
        const pose = REL_SLOTS[rel];
        const occupied = Boolean(seat && seat.playerId !== null);

        vis.avatar.visible = occupied && rel !== 0 && !seat?.isBot;
        if (occupied && seat) {
          vis.bodyMat.color.set(seat.isBot ? '#263332' : '#1e293b');
          vis.trimMat.color.set(seat.accentColor);
          vis.avatar.position.y = -0.25 + Math.sin(elapsed * 1.7 + rel * 1.3) * 0.02;

          // Turn arc glow state
          if (seat.isTurn) {
            vis.arcMat.color.setHex(0xfbbf24);
            vis.arcMat.opacity = 0.78 + Math.sin(elapsed * 5.0) * 0.16;
            activeTurnLightPos = pose.cardCenter;
          } else if (seat.isWinner && table.phase === 'RESULT') {
            vis.arcMat.color.setHex(0x34d399);
            vis.arcMat.opacity = 0.85;
          } else if (seat.status === 'folded') {
            vis.arcMat.color.setHex(0x475569);
            vis.arcMat.opacity = 0.16;
          } else if (seat.status === 'stood' || seat.isReady) {
            vis.arcMat.color.setHex(0x34d399);
            vis.arcMat.opacity = 0.36;
          } else {
            vis.arcMat.color.set(seat.accentColor);
            vis.arcMat.opacity = 0.28;
          }

          // Nameplate sprite for remote seats
          if (rel !== 0) {
            const statusText = seat.isWinner && table.phase === 'RESULT'
              ? seat.isPureSabacc ? 'PURE SABACC!' : `WON +${seat.lastPayout}`
              : seat.isTurn
              ? `TURN · ${table.turnTimerSec}s`
              : seat.status === 'folded'
              ? 'FOLDED'
              : seat.status === 'stood'
              ? `STOOD · ${seat.bet} CR`
              : seat.status === 'playing'
              ? `${seat.cardCount} CARDS · ${seat.bet} CR`
              : seat.isReady
              ? 'READY'
              : 'WAITING';
            const nextKey = `${seat.name}|${statusText}|${seat.accentColor}|${seat.isTurn ? 1 : 0}`;
            if (nextKey !== vis.plateKey) {
              vis.plateKey = nextKey;
              if (vis.plateMat.map) vis.plateMat.map.dispose();
              vis.plateMat.map = makeNameplateTexture(
                seat.name,
                statusText,
                seat.accentColor,
                seat.isTurn
              );
              vis.plateMat.needsUpdate = true;
            }
            vis.plateSprite.visible = true;
          } else {
            vis.plateSprite.visible = false;
          }

          // Per-seat bet chip stack
          const stackCount = seat.bet > 0 ? Math.min(10, Math.max(1, Math.round(seat.bet / 15))) : 0;
          for (let c = 0; c < vis.chipMeshes.length; c++) {
            const cm = vis.chipMeshes[c];
            cm.visible = c < stackCount;
            if (cm.visible) {
              cm.position.set(
                pose.chipPos.x + (c % 2) * 0.02 - 0.01,
                0.025 + c * 0.044,
                pose.chipPos.z + (c % 3) * 0.015 - 0.015
              );
            }
          }

          // Update card pool for this seat
          const cards = seat.hand;
          const totalCount = seat.cardCount;
          const revealFaces = cards.length > 0 && (rel === 0 || table.phase === 'RESULT');

          for (let i = 0; i < 5; i++) {
            const slotObj = cardSlots[rel][i];
            if (i >= totalCount) {
              slotObj.visible = false;
              slotObj.group.visible = false;
              slotObj.group.position.copy(shoeGroup.position);
              continue;
            }
            const wasHidden = !slotObj.group.visible;
            slotObj.visible = true;
            slotObj.group.visible = true;

            const card = revealFaces ? cards[i] : undefined;
            const desiredKey = card ? `${card.suit}_${card.value}` : 'BACK';
            if (slotObj.cardKey !== desiredKey) {
              slotObj.cardKey = desiredKey;
              slotObj.faceMat.map = card ? getCardFaceTex(card) : cardBackTex;
              slotObj.faceMat.needsUpdate = true;
            }

            // Compute fanned layout around seat's card anchor
            const spread = rel === 0 ? 0.88 : 0.52;
            const offset = (i - (totalCount - 1) / 2) * spread;
            const fanAngle = (i - (totalCount - 1) / 2) * (rel === 0 ? -0.065 : -0.08);
            const isPlayerHighlight =
              rel === 0 && (selectedCardIdx === i || (swapMode && hoveredCardIdx === i));

            let tx = pose.cardCenter.x;
            let ty = pose.cardCenter.y + i * 0.012;
            let tz = pose.cardCenter.z;
            let rx = 0;
            let ry = 0;
            let rz = 0;

            if (rel === 0) {
              tx += offset;
              tz += Math.abs(i - (totalCount - 1) / 2) * 0.05;
              ty = isPlayerHighlight ? 0.58 : swapMode ? 0.38 : 0.32;
              rx = isPlayerHighlight ? 0.62 : 0.52;
              ry = fanAngle * 0.7;
              rz = fanAngle;
              slotObj.targetScale = isPlayerHighlight ? 1.24 : 1.16;
            } else if (rel === 2) {
              tx -= offset;
              rx = revealFaces ? -0.18 : 0;
              ry = Math.PI + fanAngle * 0.5;
              rz = revealFaces ? 0 : Math.PI;
              ty = revealFaces ? 0.24 : 0.1 + i * 0.008;
              slotObj.targetScale = revealFaces ? 0.94 : 0.82;
            } else {
              // Left (1) / Right (3) seats
              tz += rel === 1 ? offset : -offset;
              rx = 0;
              ry = rel === 1 ? Math.PI / 2 : -Math.PI / 2;
              rz = revealFaces ? 0 : Math.PI;
              ty = revealFaces ? 0.22 : 0.1 + i * 0.008;
              slotObj.targetScale = revealFaces ? 0.88 : 0.76;
            }

            slotObj.targetPos.set(tx, ty, tz);
            slotObj.targetRot.set(rx, ry, rz);

            if (wasHidden && isSoftwareGl) {
              // On slow software WebGL, snap directly to resting position for crisp readability
              slotObj.group.position.copy(slotObj.targetPos);
              _qTmp.setFromEuler(_eulerTmp.copy(slotObj.targetRot));
              slotObj.group.quaternion.copy(_qTmp);
              slotObj.group.scale.setScalar(slotObj.targetScale);
            } else {
              const cardDamp = 1 - Math.exp(-14 * dt);
              slotObj.group.position.lerp(slotObj.targetPos, cardDamp);
              _qTmp.setFromEuler(_eulerTmp.copy(slotObj.targetRot));
              slotObj.group.quaternion.slerp(_qTmp, cardDamp);
              const curScale = slotObj.group.scale.x + (slotObj.targetScale - slotObj.group.scale.x) * cardDamp;
              slotObj.group.scale.setScalar(curScale);
            }

            const rimMat = slotObj.highlightRim.material as THREE.MeshBasicMaterial;
            if (isPlayerHighlight) {
              rimMat.opacity = 0.88;
              rimMat.color.setHex(0xfbbf24);
            } else if (rel === 0 && swapMode) {
              rimMat.opacity = 0.38 + Math.sin(elapsed * 5 + i) * 0.12;
              rimMat.color.setHex(0x38bdf8);
            } else {
              rimMat.opacity = 0;
            }
          }
        } else {
          // Empty seat
          vis.arcMat.color.setHex(0x334155);
          vis.arcMat.opacity = 0.1;
          vis.plateSprite.visible = false;
          for (const cm of vis.chipMeshes) cm.visible = false;
          for (const cardSlot of cardSlots[rel]) {
            cardSlot.group.visible = false;
            cardSlot.visible = false;
          }
        }
      }

      // Smooth active-turn spotlight over current seat
      if (activeTurnLightPos) {
        turnSpotLight.intensity += (18 - turnSpotLight.intensity) * damp;
        turnSpotLight.position.x += (activeTurnLightPos.x - turnSpotLight.position.x) * damp;
        turnSpotLight.position.z += (activeTurnLightPos.z - turnSpotLight.position.z) * damp;
      } else {
        turnSpotLight.intensity += (0 - turnSpotLight.intensity) * damp;
      }

      // Central main pot chip pyramid
      const potChips = table.mainPot > 0 ? Math.min(24, Math.max(2, Math.round(table.mainPot / 18))) : 0;
      for (let i = 0; i < centerChips.length; i++) {
        const cm = centerChips[i];
        cm.visible = i < potChips;
        if (cm.visible) {
          const stack = i % 3;
          const level = Math.floor(i / 3);
          const sx = (stack - 1) * 0.32;
          const sz = stack === 1 ? -0.14 : 0.08;
          cm.position.set(sx, 0.078 + level * 0.044, sz);
        }
      }

      // Chance cubes tumbling & settling
      if (rollTimer > 0) {
        rollTimer = Math.max(0, rollTimer - dt);
        const hop = Math.sin(rollTimer * Math.PI * 3.0) * rollTimer * 0.45;
        die1.position.set(-1.18 + Math.sin(elapsed * 14) * rollTimer * 0.1, 0.16 + Math.abs(hop), 0.62);
        die2.position.set(-0.84 + Math.cos(elapsed * 12) * rollTimer * 0.1, 0.16 + Math.abs(hop * 0.9), 0.74);
        die1.rotation.x += dt * 16;
        die1.rotation.z += dt * 12;
        die2.rotation.x -= dt * 14;
        die2.rotation.y += dt * 18;
      } else {
        const e1 = getDieTopEuler(table.cubes[0]);
        const e2 = getDieTopEuler(table.cubes[1]);
        die1.position.lerp(_vDie1Home, damp);
        die2.position.lerp(_vDie2Home, damp);
        _qTmp.setFromEuler(e1);
        die1.quaternion.slerp(_qTmp, damp);
        _qTmp.setFromEuler(e2);
        die2.quaternion.slerp(_qTmp, damp);
      }

      // Subtle damped camera sway & framing
      const w = Math.max(container.clientWidth || 640, 200);
      const h = Math.max(container.clientHeight || 420, 180);
      const isPortrait = w / h < 0.95;
      const baseZ = isPortrait ? 8.3 : 6.75;
      const baseY = isPortrait ? 5.6 : 4.85;
      _vCamTarget.set(
        pointerParallaxX + Math.sin(elapsed * 0.28) * 0.08,
        baseY - pointerParallaxY * 0.45,
        baseZ
      );
      camera.position.lerp(_vCamTarget, 1 - Math.exp(-3.5 * dt));
      camera.lookAt(_vLook);

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', updatePointer);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      // Clean GPU resource disposal
      cardFaceCache.forEach((t) => t.dispose());
      feltTex.map.dispose();
      feltTex.bumpMap.dispose();
      feltTex.roughnessMap.dispose();
      woodTex.map.dispose();
      woodTex.bumpMap.dispose();
      cardBackTex.dispose();
      dieMats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
      seatVisuals.forEach((sv) => {
        if (sv.plateMat.map) sv.plateMat.map.dispose();
        sv.plateMat.dispose();
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 w-full h-full overflow-hidden"
      style={{ touchAction: 'none' }}
      aria-label="3D Sabacc Table"
    />
  );
};
