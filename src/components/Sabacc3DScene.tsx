import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { SabaccCard, SabaccSeatDTO, SabaccTableDTO } from '../game/sabaccEngine';
import { getSuitVisualMeta, type SabaccCameraMode } from '../game/sabaccPresentation';

export interface Sabacc3DSceneProps {
  table: SabaccTableDTO;
  selfPlayerId: string | null;
  swapMode: boolean;
  selectedCardIdx: number | null;
  onSelectCard: (idx: number) => void;
  shiftFlashSeq: number;
  cameraMode?: SabaccCameraMode;
  victoryBurstSeq?: number;
}

// ============================================================================
// Procedural Art Deco CanvasTexture Factories (Canto Bight Obsidian & Brass)
// ============================================================================

function makeRand(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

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

  // Deep emerald-teal casino baize matching the redesigned Art Deco hall
  const grad = ctx.createRadialGradient(cx, cy, 14, cx, cy, size * 0.52);
  grad.addColorStop(0, '#165245');
  grad.addColorStop(0.5, '#0f3d33');
  grad.addColorStop(0.86, '#092821');
  grad.addColorStop(1, '#051914');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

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
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, 256, 256);

  const rand = makeRand(9143);
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(232,216,180,0.025)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(x, y, 2, 1);
  }
  for (let i = 0; i < 5400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const g = 112 + Math.floor(rand() * 34);
    bCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.fillRect(x, y, 2, 2);
    const rg = 205 + Math.floor(rand() * 34);
    rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
    rCtx.fillRect(x, y, 2, 2);
  }

  ctx.save();
  ctx.translate(cx, cy);

  // Outer stepped octagon brass inlays
  for (const [radius, lw, alpha] of [
    [238, 3, 0.55],
    [228, 1.2, 0.3],
  ] as const) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rx = Math.cos(a) * radius;
      const ry = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(218, 184, 112, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  // Playing ellipse ring & inner filigree
  ctx.beginPath();
  ctx.arc(0, 0, 178, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(218, 184, 112, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 166, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(218, 184, 112, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Art Deco starburst lines radiating from stasis vault
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const isMajor = i % 4 === 0;
    const inner = isMajor ? 82 : 168;
    const outer = isMajor ? 178 : 178;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.strokeStyle = isMajor ? 'rgba(222, 188, 114, 0.42)' : 'rgba(222, 188, 114, 0.22)';
    ctx.lineWidth = isMajor ? 1.6 : 1;
    ctx.stroke();
  }

  // Corner Art Deco seat arcs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.arc(0, 152, 42, Math.PI * 1.16, Math.PI * 1.84);
    ctx.strokeStyle = 'rgba(225, 192, 120, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Small diamond crest
    ctx.translate(0, 108);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(225, 192, 120, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.restore();
  }

  // Center stasis vault rings
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(218, 184, 112, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(84, 196, 166, 0.5)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Subtle brass typography
  ctx.font = '600 13px Georgia, serif';
  ctx.fillStyle = 'rgba(232, 200, 126, 0.52)';
  ctx.textAlign = 'center';
  ctx.fillText('K R A Y T \u2019 S   L U C K', 0, -90);
  ctx.font = '500 10px Georgia, serif';
  ctx.fillStyle = 'rgba(232, 200, 126, 0.36)';
  ctx.fillText('C O R E L L I A N   S P I K E', 0, 99);

  ctx.restore();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAniso;

  return { map, bumpMap, roughnessMap };
}

function makeMarbleFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#121419';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle geometric Nero Marquina tile grid with brass grout
  ctx.strokeStyle = 'rgba(201, 163, 90, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Diagonal Art Deco brass diamond inlays
  ctx.strokeStyle = 'rgba(201, 163, 90, 0.14)';
  ctx.lineWidth = 1.2;
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const cx = col * 128 + 64;
      const cy = r * 128 + 64;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 38);
      ctx.lineTo(cx + 38, cy);
      ctx.lineTo(cx, cy + 38);
      ctx.lineTo(cx - 38, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Veining
  const rand = makeRand(3117);
  for (let v = 0; v < 26; v++) {
    ctx.beginPath();
    let x = rand() * 512;
    let y = rand() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += (rand() - 0.35) * 48;
      y += (rand() - 0.45) * 42;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle =
      v % 3 === 0 ? 'rgba(201, 163, 90, 0.16)' : 'rgba(180, 190, 200, 0.08)';
    ctx.lineWidth = v % 3 === 0 ? 1.1 : 0.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeWalnutTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#261710';
  ctx.fillRect(0, 0, 256, 256);

  const rand = makeRand(1993);
  for (let y = 0; y < 256; y += 2) {
    const shade = 20 + Math.floor(Math.sin(y * 0.14) * 10 + rand() * 14);
    ctx.fillStyle = `rgb(${shade + 22}, ${Math.floor(shade * 0.66)}, ${Math.floor(shade * 0.42)})`;
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeQuiltedLeatherTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#43151d';
  ctx.fillRect(0, 0, 256, 256);

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bCtx = b.getContext('2d')!;
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, 256, 256);

  const step = 32;
  ctx.strokeStyle = 'rgba(20, 4, 8, 0.55)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 3;

  for (let i = -256; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 256);
    ctx.lineTo(i + 256, 0);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + 256, 256);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i, 256);
    bCtx.lineTo(i + 256, 0);
    bCtx.stroke();
  }

  // Subtle brass tufting pins at intersections
  for (let y = 0; y <= 256; y += step) {
    for (let x = 0; x <= 256; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(218, 184, 112, 0.25)';
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 1);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 1);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function makeChipTexture(maxAniso: number, baseColor: string, accentColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const cx = 64;
  const cy = 64;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);

  // Edge ceramic notches
  ctx.fillStyle = accentColor;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.fillRect(-6, -64, 12, 16);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Center diamond mark
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = accentColor;
  ctx.fillRect(-8, -8, 16, 16);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function drawSuitEmblem(
  ctx: CanvasRenderingContext2D,
  suit: SabaccCard['suit'],
  x: number,
  y: number,
  size: number,
  stroke: string,
  fill: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = stroke;
  ctx.fillStyle = fill;
  ctx.lineWidth = Math.max(2, size * 0.065);
  ctx.lineJoin = 'round';

  if (suit === 'Sand') {
    // Ornate crystalline hourglass / double diamond
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.68, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.68, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -size * 0.56);
    ctx.lineTo(size * 0.34, 0);
    ctx.lineTo(0, size * 0.56);
    ctx.lineTo(-size * 0.34, 0);
    ctx.closePath();
    ctx.stroke();
  } else if (suit === 'Flask') {
    // Ceremonial decanter chalice
    ctx.beginPath();
    ctx.moveTo(-size * 0.24, -size);
    ctx.lineTo(size * 0.24, -size);
    ctx.lineTo(size * 0.2, -size * 0.42);
    ctx.lineTo(size * 0.68, size * 0.5);
    ctx.quadraticCurveTo(size * 0.7, size * 0.94, 0, size * 0.96);
    ctx.quadraticCurveTo(-size * 0.7, size * 0.94, -size * 0.68, size * 0.5);
    ctx.lineTo(-size * 0.2, -size * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-size * 0.4, size * 0.35);
    ctx.lineTo(size * 0.4, size * 0.35);
    ctx.stroke();
  } else if (suit === 'Saber') {
    // Twin-guard starblade
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.16, -size * 0.12);
    ctx.lineTo(size * 0.56, -size * 0.12);
    ctx.lineTo(size * 0.16, size * 0.14);
    ctx.lineTo(size * 0.16, size * 0.92);
    ctx.lineTo(-size * 0.16, size * 0.92);
    ctx.lineTo(-size * 0.16, size * 0.14);
    ctx.lineTo(-size * 0.56, -size * 0.12);
    ctx.lineTo(-size * 0.16, -size * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (suit === 'Stave') {
    // Imperial crescent staff spire
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.98);
    ctx.lineTo(size * 0.32, -size * 0.48);
    ctx.lineTo(size * 0.12, -size * 0.16);
    ctx.lineTo(size * 0.14, size * 0.92);
    ctx.lineTo(-size * 0.14, size * 0.92);
    ctx.lineTo(-size * 0.12, -size * 0.16);
    ctx.lineTo(-size * 0.32, -size * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -size * 0.48, size * 0.48, Math.PI * 0.12, Math.PI * 0.88, true);
    ctx.stroke();
  } else if (suit === 'Coin') {
    // Notched imperial credit medallion
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-size * 0.3, 0);
    ctx.lineTo(size * 0.3, 0);
    ctx.moveTo(0, -size * 0.3);
    ctx.lineTo(0, size * 0.3);
    ctx.stroke();
  } else {
    // Sylop: radiant 8-point wild star
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? size : size * 0.38;
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function makeCardBackTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 384;
  const h = 576;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f161b');
  grad.addColorStop(0.5, '#0b2a24');
  grad.addColorStop(1, '#0d1217');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Double stepped champagne-brass border
  ctx.strokeStyle = '#c9a35a';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(232, 200, 126, 0.52)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(34, 34, w - 68, h - 68);

  // Corner Art Deco brackets
  ctx.strokeStyle = '#e5c16c';
  ctx.lineWidth = 3;
  for (const [cx, cy, sx, sy] of [
    [34, 34, 1, 1],
    [w - 34, 34, -1, 1],
    [34, h - 34, 1, -1],
    [w - 34, h - 34, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 26, cy);
    ctx.lineTo(cx, cy + sy * 26);
    ctx.stroke();
  }

  // Geometric sunburst & lattice
  ctx.save();
  ctx.translate(w / 2, h / 2);

  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i / 12) * Math.PI * 2);
    ctx.strokeStyle = 'rgba(201, 163, 90, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -172);
    ctx.lineTo(24, -120);
    ctx.lineTo(0, -68);
    ctx.lineTo(-24, -120);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.strokeStyle = '#d4af65';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(78, 155, 134, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Center Sylop-inspired emblem
  drawSuitEmblem(ctx, 'Sylop', 0, 0, 52, '#e8c87e', 'rgba(201, 163, 90, 0.2)');

  ctx.restore();

  ctx.font = '600 18px Georgia, serif';
  ctx.fillStyle = 'rgba(232, 200, 126, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('S A B A C C', w / 2, 82);
  ctx.fillText('K R A Y T', w / 2, h - 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeCardFaceTexture(card: SabaccCard, maxAniso: number): THREE.CanvasTexture {
  const w = 384;
  const h = 576;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const meta = getSuitVisualMeta(card.suit);

  // Lacquered Art Deco card surface
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, meta.bgTop);
  grad.addColorStop(1, meta.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle foil diagonal sheen
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.6, 'rgba(232,200,126,0.08)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Double stepped Art Deco brass frame
  ctx.strokeStyle = meta.frame;
  ctx.lineWidth = 11;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  ctx.strokeStyle = meta.polarity === 'positive' ? 'rgba(45, 28, 12, 0.28)' : 'rgba(232, 200, 126, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  // Corner Art Deco diamonds
  for (const [cx, cy] of [
    [32, 32],
    [w - 32, 32],
    [32, h - 32],
    [w - 32, h - 32],
  ]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = meta.frame;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }

  // Subtle center medallion ring
  ctx.save();
  ctx.translate(w / 2, h / 2 + 12);
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.strokeStyle =
    meta.polarity === 'positive' ? 'rgba(181, 141, 70, 0.35)' : 'rgba(229, 193, 108, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const emblemFill =
    meta.polarity === 'positive'
      ? 'rgba(181, 141, 70, 0.22)'
      : meta.polarity === 'wild'
      ? 'rgba(232, 200, 126, 0.26)'
      : 'rgba(130, 175, 200, 0.2)';
  drawSuitEmblem(ctx, card.suit, 0, -28, 72, meta.frame, emblemFill);
  ctx.restore();

  // Corner labels (upright top-left, inverted bottom-right like real playing cards)
  ctx.fillStyle = meta.ink;
  ctx.textAlign = 'left';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText(card.label, 48, 96);
  drawSuitEmblem(ctx, card.suit, 74, 134, 18, meta.frame, emblemFill);

  ctx.save();
  ctx.translate(w, h);
  ctx.rotate(Math.PI);
  ctx.fillStyle = meta.ink;
  ctx.textAlign = 'left';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText(card.label, 48, 96);
  drawSuitEmblem(ctx, card.suit, 74, 134, 18, meta.frame, emblemFill);
  ctx.restore();

  // Bold center serif numeral
  ctx.fillStyle = meta.ink;
  ctx.textAlign = 'center';
  ctx.font = 'bold 116px Georgia, serif';
  ctx.fillText(card.label, w / 2, h / 2 + 124);

  // Suit title
  ctx.font = '600 22px Georgia, serif';
  ctx.fillStyle = meta.frame;
  ctx.fillText(card.suit.toUpperCase(), w / 2, h - 78);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeDieFaceTexture(n: number, maxAniso: number): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d4b36d';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#1b1610';
  ctx.fillRect(8, 8, s - 16, s - 16);
  ctx.strokeStyle = '#e8c87e';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, s - 24, s - 24);

  const pips: Record<number, [number, number][]> = {
    1: [[64, 64]],
    2: [
      [38, 38],
      [90, 90],
    ],
    3: [
      [38, 38],
      [64, 64],
      [90, 90],
    ],
    4: [
      [38, 38],
      [90, 38],
      [38, 90],
      [90, 90],
    ],
    5: [
      [38, 38],
      [90, 38],
      [64, 64],
      [38, 90],
      [90, 90],
    ],
    6: [
      [38, 34],
      [90, 34],
      [38, 64],
      [90, 64],
      [38, 94],
      [90, 94],
    ],
  };

  ctx.fillStyle = '#f2d99a';
  for (const [px, py] of pips[n] || pips[1]) {
    ctx.beginPath();
    ctx.arc(px, py, 10, 0, Math.PI * 2);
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
  isTurn: boolean,
  isWinner: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 68;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = isWinner ? '#0d3127' : isTurn ? '#2a1d0b' : '#141519';
  ctx.fillRect(0, 0, 256, 68);
  ctx.strokeStyle = isWinner ? '#60c7a8' : isTurn ? '#e8c87e' : accent;
  ctx.lineWidth = isTurn || isWinner ? 4 : 2.5;
  ctx.strokeRect(3, 3, 250, 62);

  ctx.fillStyle = '#f3ead8';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(name.slice(0, 18), 128, 30);

  ctx.fillStyle = isWinner ? '#8ce0c5' : '#c9a35a';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(subtitle.slice(0, 24).toUpperCase(), 128, 52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function dieRotationForValue(value: number): { x: number; z: number } {
  // BoxGeometry materials: 0:+X(3), 1:-X(4), 2:+Y(1), 3:-Y(6), 4:+Z(2), 5:-Z(5)
  switch (value) {
    case 1:
      return { x: 0, z: 0 };
    case 2:
      return { x: -Math.PI / 2, z: 0 };
    case 3:
      return { x: 0, z: Math.PI / 2 };
    case 4:
      return { x: 0, z: -Math.PI / 2 };
    case 5:
      return { x: Math.PI / 2, z: 0 };
    case 6:
      return { x: Math.PI, z: 0 };
    default:
      return { x: 0, z: 0 };
  }
}

// ============================================================================
// Sculpted Bust & Furniture Builders
// ============================================================================

function buildCharacterBust(
  kind: 'noble' | 'pilot' | 'droid',
  coatHex: number,
  brassMat: THREE.MeshStandardMaterial
): { root: THREE.Group; head: THREE.Group } {
  const root = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, 1.38, 0);

  if (kind === 'noble') {
    const coatMat = new THREE.MeshStandardMaterial({
      color: coatHex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xc89a78,
      roughness: 0.62,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x3a322d, roughness: 0.78 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.62, 14), coatMat);
    torso.position.y = 0.96;
    root.add(torso);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.14, 14), brassMat);
    collar.position.y = 1.25;
    root.add(collar);

    for (const sx of [-1, 1]) {
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.18), brassMat);
      ep.position.set(sx * 0.24, 1.22, 0.02);
      ep.rotation.z = sx * -0.18;
      root.add(ep);
    }

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
    skull.scale.set(0.92, 1.1, 0.96);
    head.add(skull);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.152, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 0.02, -0.015);
    head.add(hair);

    // Sculpted beard trim
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.1, 12), hairMat);
    beard.position.set(0, -0.11, 0.05);
    head.add(beard);

    // Brass monocle catching chandelier light
    const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 16), brassMat);
    monocle.position.set(0.052, 0.018, 0.136);
    head.add(monocle);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 12),
      new THREE.MeshStandardMaterial({
        color: 0x3ea893,
        emissive: 0x164c40,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.8,
      })
    );
    lens.position.set(0.052, 0.018, 0.138);
    head.add(lens);
  } else if (kind === 'pilot') {
    const jacketMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.65, metalness: 0.1 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xb68666, roughness: 0.6 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x261914, roughness: 0.75 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xc99c4e,
      emissive: 0x5c3e12,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.85,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.6, 14), jacketMat);
    torso.position.y = 0.95;
    root.add(torso);

    // Cross-body brass flight harness
    for (const sx of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.25), brassMat);
      strap.position.set(sx * 0.1, 1.0, 0.03);
      strap.rotation.z = sx * 0.22;
      root.add(strap);
    }

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 14), skinMat);
    skull.scale.set(0.92, 1.08, 0.95);
    head.add(skull);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64), hairMat);
    hair.position.set(0, 0.015, -0.02);
    head.add(hair);

    // Flight visor band
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.055, 0.08), visorMat);
    visor.position.set(0, 0.075, 0.11);
    head.add(visor);
  } else {
    // BOBB-9 luxury brass & gunmetal protocol droid
    const chassisMat = new THREE.MeshStandardMaterial({
      color: coatHex,
      roughness: 0.34,
      metalness: 0.82,
    });
    const opticMat = new THREE.MeshStandardMaterial({
      color: 0x62d2b4,
      emissive: 0x2f9b7e,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.58, 12), chassisMat);
    torso.position.y = 0.95;
    root.add(torso);

    const core = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), opticMat);
    core.position.set(0, 1.02, 0.225);
    root.add(core);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 10), brassMat);
    neck.position.y = 1.26;
    root.add(neck);

    const cranium = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.132, 0.24, 12), chassisMat);
    head.add(cranium);

    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.23), brassMat);
    crest.position.set(0, 0.125, 0);
    head.add(crest);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 12), opticMat);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(sx * 0.048, 0.02, 0.125);
      head.add(eye);
    }
  }

  root.add(head);
  return { root, head };
}

function buildSeatChair(
  leatherMat: THREE.MeshStandardMaterial,
  walnutMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.58), leatherMat);
  cushion.position.y = 0.48;
  g.add(cushion);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.1), leatherMat);
  back.position.set(0, 0.88, 0.24);
  back.rotation.x = 0.1;
  g.add(back);

  const brassArch = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.12), brassMat);
  brassArch.position.set(0, 1.24, 0.275);
  g.add(brassArch);

  const legGeo = new THREE.CylinderGeometry(0.03, 0.024, 0.48, 8);
  for (const [lx, lz] of [
    [-0.25, -0.22],
    [0.25, -0.22],
    [-0.25, 0.22],
    [0.25, 0.22],
  ]) {
    const leg = new THREE.Mesh(legGeo, walnutMat);
    leg.position.set(lx, 0.24, lz);
    g.add(leg);
  }
  return g;
}

// ============================================================================
// Main 3D First-Person Sabacc Scene Component
// ============================================================================

interface SeatVisual {
  seatIndex: number;
  nameplateMat: THREE.MeshBasicMaterial;
  turnRingMat: THREE.MeshBasicMaterial;
  chipGroup: THREE.Group;
  chipMeshes: THREE.Mesh[];
  rivalBust: { root: THREE.Group; head: THREE.Group } | null;
  lastKey: string;
}

interface CardSlot {
  mesh: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshBasicMaterial;
  cardId: number | null;
  dealProgress: number; // 0 = at dealer shoe, 1 = arrived in hand/table
  seatIndex: number;
  handIndex: number;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
}

const SEAT_LAYOUT: {
  x: number;
  z: number;
  angle: number;
  cardBaseX: number;
  cardBaseZ: number;
  chipX: number;
  chipZ: number;
  bustKind: 'noble' | 'pilot' | 'droid';
  bustColor: number;
}[] = [
  // Seat 0: South (YOUR first-person seat — you look straight North across the table!)
  {
    x: 0,
    z: 1.98,
    angle: 0,
    cardBaseX: 0,
    cardBaseZ: 1.12,
    chipX: 0.46,
    chipZ: 1.12,
    bustKind: 'pilot',
    bustColor: 0x2f251f,
  },
  // Seat 1: West
  {
    x: -2.02,
    z: 0,
    angle: -Math.PI / 2,
    cardBaseX: -1.16,
    cardBaseZ: 0,
    chipX: -1.06,
    chipZ: 0.44,
    bustKind: 'pilot',
    bustColor: 0x2b201c,
  },
  // Seat 2: North (opposite you)
  {
    x: 0,
    z: -1.98,
    angle: Math.PI,
    cardBaseX: 0,
    cardBaseZ: -1.06,
    chipX: -0.46,
    chipZ: -1.08,
    bustKind: 'noble',
    bustColor: 0x4b151d,
  },
  // Seat 3: East
  {
    x: 2.02,
    z: 0,
    angle: Math.PI / 2,
    cardBaseX: 1.16,
    cardBaseZ: 0,
    chipX: 1.06,
    chipZ: -0.44,
    bustKind: 'droid',
    bustColor: 0x424a54,
  },
];

const CARD_W = 0.255;
const CARD_H = 0.375;
const CARD_T = 0.0085;
const DEALER_SHOE_POS = new THREE.Vector3(0.76, 0.9, -1.02);

export const Sabacc3DScene: React.FC<Sabacc3DSceneProps> = ({
  table,
  selfPlayerId,
  swapMode,
  selectedCardIdx,
  onSelectCard,
  shiftFlashSeq,
  cameraMode = 'firstPerson',
  victoryBurstSeq = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<SabaccTableDTO>(table);
  const selfIdRef = useRef<string | null>(selfPlayerId);
  const swapModeRef = useRef<boolean>(swapMode);
  const selectedIdxRef = useRef<number | null>(selectedCardIdx);
  const onSelectRef = useRef(onSelectCard);
  const cameraModeRef = useRef<SabaccCameraMode>(cameraMode);
  const shiftSeqRef = useRef<number>(shiftFlashSeq);
  const victorySeqRef = useRef<number>(victoryBurstSeq);
  const lastRollSeqRef = useRef<number>(table.cubesRollSeq);

  tableRef.current = table;
  selfIdRef.current = selfPlayerId;
  swapModeRef.current = swapMode;
  selectedIdxRef.current = selectedCardIdx;
  onSelectRef.current = onSelectCard;
  cameraModeRef.current = cameraMode;
  shiftSeqRef.current = shiftFlashSeq;
  victorySeqRef.current = victoryBurstSeq;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rstr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rstr);
    } catch {
      isSoftwareGl = false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1217);
    scene.fog = new THREE.FogExp2(0x101319, 0.085);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.06, 30);
    camera.position.set(0, 1.44, 1.88);
    camera.lookAt(0, 0.88, -0.35);

    // ------------------------------------------------------------------
    // Materials & Textures (Canto Bight Obsidian, Brass, Oxblood, Emerald)
    // ------------------------------------------------------------------
    const felt = makeFeltTextures(maxAniso);
    const marbleFloorTex = makeMarbleFloorTexture(maxAniso);
    const walnutTex = makeWalnutTexture(maxAniso);
    const leather = makeQuiltedLeatherTexture(maxAniso);
    const cardBackTex = makeCardBackTexture(maxAniso);

    const chipTexGold = makeChipTexture(maxAniso, '#8c6928', '#f0d28b');
    const chipTexEmerald = makeChipTexture(maxAniso, '#0f4739', '#d4af65');
    const chipTexOxblood = makeChipTexture(maxAniso, '#5c1a24', '#e8c87e');
    const chipTexObsidian = makeChipTexture(maxAniso, '#1a1d24', '#c9a35a');

    const dieTextures = [3, 4, 1, 6, 2, 5].map((n) => makeDieFaceTexture(n, maxAniso));
    const dieMats = dieTextures.map(
      (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.65 })
    );

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a35a,
      roughness: 0.26,
      metalness: 0.88,
    });
    const brightBrassMat = new THREE.MeshStandardMaterial({
      color: 0xe5c16c,
      roughness: 0.2,
      metalness: 0.92,
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      map: walnutTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      map: leather.map,
      bumpMap: leather.bumpMap,
      bumpScale: 0.014,
      roughness: 0.62,
      metalness: 0.08,
    });
    const slateWallMat = new THREE.MeshStandardMaterial({
      color: 0x1a1d24,
      roughness: 0.82,
      metalness: 0.12,
    });
    const alcoveGlowMat = new THREE.MeshStandardMaterial({
      color: 0x0f3b32,
      emissive: 0x165949,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });

    const cardFaceCache = new Map<string, THREE.CanvasTexture>();
    const getCardFaceTex = (card: SabaccCard): THREE.CanvasTexture => {
      const key = `${card.suit}:${card.value}`;
      let tex = cardFaceCache.get(key);
      if (!tex) {
        tex = makeCardFaceTexture(card, maxAniso);
        cardFaceCache.set(key, tex);
      }
      return tex;
    };

    // ------------------------------------------------------------------
    // Lighting (Warm Champagne Chandelier + Soft Emerald Stasis Glow)
    // ------------------------------------------------------------------
    const hemi = new THREE.HemisphereLight(0xf3e4c3, 0x14171f, 0.82);
    scene.add(hemi);

    const keySpot = new THREE.SpotLight(0xffe6b8, 28, 12, Math.PI * 0.42, 0.56, 1.35);
    keySpot.position.set(0, 3.65, 0.45);
    keySpot.target.position.set(0, 0.82, 0);
    if (!isSoftwareGl) {
      keySpot.castShadow = true;
      keySpot.shadow.mapSize.set(1024, 1024);
      keySpot.shadow.bias = -0.0005;
    }
    scene.add(keySpot);
    scene.add(keySpot.target);

    // Subtle rim light framing the dealer & cards
    const dealerRim = new THREE.PointLight(0x3ea893, 3.4, 5.2, 1.8);
    dealerRim.position.set(0, 1.95, -2.55);
    scene.add(dealerRim);

    // Warm player hand fill light (so held first-person foil cards gleam softly!)
    const handFill = new THREE.PointLight(0xf5dfc0, 1.8, 3.2, 1.6);
    handFill.position.set(0, 1.55, 1.75);
    scene.add(handFill);

    const vaultLight = new THREE.PointLight(0x45c2a0, 1.8, 2.4, 2);
    vaultLight.position.set(0, 0.96, 0);
    scene.add(vaultLight);

    // ------------------------------------------------------------------
    // Luxury Art Deco Rotunda Salon
    // ------------------------------------------------------------------
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 32),
      new THREE.MeshStandardMaterial({
        map: marbleFloorTex,
        roughness: 0.24,
        metalness: 0.22,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const rotunda = new THREE.Mesh(
      new THREE.CylinderGeometry(6.6, 6.6, 5.4, 24, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x161920,
        roughness: 0.86,
        metalness: 0.14,
        side: THREE.BackSide,
      })
    );
    rotunda.position.y = 2.7;
    scene.add(rotunda);

    // Fluted brass pilasters & warm alabaster vertical Art Deco sconces
    const alabasterMat = new THREE.MeshStandardMaterial({
      color: 0xf7e7c5,
      emissive: 0xd9a857,
      emissiveIntensity: 0.95,
      roughness: 0.3,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const pilaster = new THREE.Group();
      pilaster.position.set(Math.sin(a) * 6.3, 0, Math.cos(a) * 6.3);
      pilaster.lookAt(0, 0, 0);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.2, 0.18), slateWallMat);
      shaft.position.y = 2.6;
      pilaster.add(shaft);

      for (const sx of [-0.14, 0.14]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 5.1, 0.22), brassMat);
        trim.position.set(sx, 2.6, 0.02);
        pilaster.add(trim);
      }

      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.35, 0.08), alabasterMat);
      sconce.position.set(0, 2.2, 0.14);
      pilaster.add(sconce);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.14), brightBrassMat);
      cap.position.set(0, 2.9, 0.14);
      pilaster.add(cap);
      const base = cap.clone();
      base.position.set(0, 1.5, 0.14);
      pilaster.add(base);

      scene.add(pilaster);
    }

    // Arched emerald backlit Art Deco alcove directly behind the dealer
    const alcove = new THREE.Group();
    alcove.position.set(0, 0, -5.85);
    const alcovePanel = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.8), alcoveGlowMat);
    alcovePanel.position.y = 2.0;
    alcove.add(alcovePanel);
    const alcoveArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.3, 0.08, 10, 28, Math.PI),
      brightBrassMat
    );
    alcoveArch.position.set(0, 2.6, 0.04);
    alcove.add(alcoveArch);
    for (const sx of [-1.3, 1.3]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.8, 0.12), brightBrassMat);
      sideBar.position.set(sx, 1.9, 0.04);
      alcove.add(sideBar);
    }
    scene.add(alcove);

    // ------------------------------------------------------------------
    // Cascading 3-Tier Brass & Frosted-Crystal Chandelier
    // ------------------------------------------------------------------
    const chandelier = new THREE.Group();
    chandelier.position.set(0, 3.55, 0);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.6, 8), brassMat);
    chain.position.y = 0.85;
    chandelier.add(chain);

    for (const [radius, yOff, count] of [
      [1.35, -0.1, 14],
      [0.92, -0.38, 10],
      [0.52, -0.62, 6],
    ] as const) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.032, 10, 32), brightBrassMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = yOff;
      chandelier.add(hoop);

      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const drop = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.012, 0.22, 6),
          alabasterMat
        );
        drop.position.set(Math.cos(ang) * radius, yOff - 0.11, Math.sin(ang) * radius);
        chandelier.add(drop);
      }
    }
    scene.add(chandelier);

    // ------------------------------------------------------------------
    // Octagonal Sabacc Table (Walnut Apron, Quilted Oxblood Bolster, Baize)
    // ------------------------------------------------------------------
    const tableGroup = new THREE.Group();
    scene.add(tableGroup);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 1.05, 0.72, 8), walnutMat);
    pedestal.position.y = 0.36;
    pedestal.castShadow = !isSoftwareGl;
    pedestal.receiveShadow = true;
    tableGroup.add(pedestal);

    const plinthRing = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.09, 8), brassMat);
    plinthRing.position.y = 0.045;
    tableGroup.add(plinthRing);

    const apron = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.56, 0.18, 8), walnutMat);
    apron.position.y = 0.73;
    apron.rotation.y = Math.PI / 8;
    apron.receiveShadow = true;
    tableGroup.add(apron);

    const brassBelt = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.024, 10, 8), brightBrassMat);
    brassBelt.rotation.x = Math.PI / 2;
    brassBelt.rotation.z = Math.PI / 8;
    brassBelt.position.y = 0.79;
    tableGroup.add(brassBelt);

    const bolster = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.115, 16, 48), leatherMat);
    bolster.rotation.x = Math.PI / 2;
    bolster.position.y = 0.85;
    bolster.receiveShadow = true;
    tableGroup.add(bolster);

    const innerBrassLip = new THREE.Mesh(new THREE.TorusGeometry(1.445, 0.018, 8, 48), brassMat);
    innerBrassLip.rotation.x = Math.PI / 2;
    innerBrassLip.position.y = 0.84;
    tableGroup.add(innerBrassLip);

    const feltMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.445, 48),
      new THREE.MeshStandardMaterial({
        map: felt.map,
        bumpMap: felt.bumpMap,
        bumpScale: 0.008,
        roughnessMap: felt.roughnessMap,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0.822;
    feltMesh.receiveShadow = true;
    tableGroup.add(feltMesh);

    // Center Stasis Vault with Counter-Rotating Concentric Brass Gimbal Rings
    const vaultFrame = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 10, 32), brightBrassMat);
    vaultFrame.rotation.x = Math.PI / 2;
    vaultFrame.position.y = 0.828;
    tableGroup.add(vaultFrame);

    const vaultCoreMat = new THREE.MeshStandardMaterial({
      color: 0x0f4739,
      emissive: 0x268f75,
      emissiveIntensity: 0.6,
      roughness: 0.25,
      metalness: 0.55,
    });
    const vaultCore = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.012, 32), vaultCoreMat);
    vaultCore.position.y = 0.823;
    tableGroup.add(vaultCore);

    const gimbalOuter = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.01, 8, 32), brightBrassMat);
    gimbalOuter.rotation.x = Math.PI / 2;
    gimbalOuter.position.y = 0.835;
    tableGroup.add(gimbalOuter);

    const gimbalInner = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.008, 8, 28), brassMat);
    gimbalInner.rotation.x = Math.PI / 2;
    gimbalInner.position.y = 0.839;
    tableGroup.add(gimbalInner);

    // Brass Dealer Card Shoe on table edge
    const shoeGroup = new THREE.Group();
    shoeGroup.position.copy(DEALER_SHOE_POS);
    shoeGroup.rotation.y = -0.35;
    const shoeBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.42), walnutMat);
    shoeGroup.add(shoeBase);
    const shoeRim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.018, 0.44), brightBrassMat);
    shoeRim.position.y = 0.04;
    shoeGroup.add(shoeRim);
    const shoeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.34),
      new THREE.MeshStandardMaterial({
        map: cardBackTex,
        roughness: 0.45,
        metalness: 0.18,
      })
    );
    shoeDeck.position.set(0, 0.1, -0.02);
    shoeGroup.add(shoeDeck);
    tableGroup.add(shoeGroup);

    // Expanding Sabacc Shift Shockwave Ring
    const shockwaveMat = new THREE.MeshBasicMaterial({
      color: 0xe8c87e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shockwaveRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 48), shockwaveMat);
    shockwaveRing.rotation.x = -Math.PI / 2;
    shockwaveRing.position.y = 0.848;
    tableGroup.add(shockwaveRing);

    // ------------------------------------------------------------------
    // Dealer & Chairs & Seat Visuals
    // ------------------------------------------------------------------
    const dealerRoot = new THREE.Group();
    dealerRoot.position.set(0, 0, -2.55);
    scene.add(dealerRoot);
    let currentDealerKind = '';
    let dealerBustObj: { root: THREE.Group; head: THREE.Group } | null = null;
    const rebuildDealer = (kind: 'noble' | 'pilot' | 'droid') => {
      if (currentDealerKind === kind) return;
      currentDealerKind = kind;
      while (dealerRoot.children.length > 0) dealerRoot.remove(dealerRoot.children[0]);
      const coatHex = kind === 'noble' ? 0x4b151d : kind === 'pilot' ? 0x2c2019 : 0x3b424c;
      dealerBustObj = buildCharacterBust(kind, coatHex, brightBrassMat);
      dealerRoot.add(dealerBustObj.root);
    };
    rebuildDealer(table.dealerKind);

    const chipMats = [
      new THREE.MeshStandardMaterial({ map: chipTexGold, roughness: 0.3, metalness: 0.35 }),
      new THREE.MeshStandardMaterial({ map: chipTexEmerald, roughness: 0.32, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ map: chipTexOxblood, roughness: 0.32, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ map: chipTexObsidian, roughness: 0.34, metalness: 0.3 }),
    ];
    const chipGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.017, 20);

    // Center Pot Pyramid Chips
    const potChipGroup = new THREE.Group();
    potChipGroup.position.set(0, 0.834, 0);
    tableGroup.add(potChipGroup);
    const potChipMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(chipGeo, chipMats[i % chipMats.length]);
      const col = Math.floor(i / 6);
      const row = i % 6;
      const ang = (col / 3) * Math.PI * 2 + 0.4;
      const dist = 0.075 + (col === 1 ? 0.01 : 0);
      m.position.set(Math.cos(ang) * dist, 0.0085 + row * 0.018, Math.sin(ang) * dist);
      m.rotation.y = i * 0.7;
      m.visible = false;
      potChipGroup.add(m);
      potChipMeshes.push(m);
    }

    const seatVisuals: SeatVisual[] = [];
    for (let i = 0; i < 4; i++) {
      const cfg = SEAT_LAYOUT[i];
      // Do not obstruct camera eye inside Seat 0 with a tall chair back in front
      if (i !== 0) {
        const chair = buildSeatChair(leatherMat, walnutMat, brassMat);
        chair.position.set(cfg.x, 0, cfg.z);
        chair.rotation.y = cfg.angle;
        scene.add(chair);
      }

      // Nameplate plaque on the felt edge
      const npMat = new THREE.MeshBasicMaterial({
        map: makeNameplateTexture('OPEN SEAT', '', '#6a5d48', false, false, maxAniso),
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.145), npMat);
      const nx = Math.sin(cfg.angle) * 1.29;
      const nz = Math.cos(cfg.angle) * 1.29;
      plate.position.set(nx, 0.834, nz);
      plate.rotation.x = -Math.PI / 2;
      plate.rotation.z = cfg.angle;
      // Don't place giant plate under player's chin in seat 0
      plate.visible = i !== 0;
      tableGroup.add(plate);

      // Subtle turn halo ring on the felt
      const turnRingMat = new THREE.MeshBasicMaterial({
        color: 0xe8c87e,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const turnRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.275, 28), turnRingMat);
      turnRing.rotation.x = -Math.PI / 2;
      turnRing.position.set(cfg.chipX, 0.829, cfg.chipZ);
      tableGroup.add(turnRing);

      // Personal bet chip stack
      const chipGroup = new THREE.Group();
      chipGroup.position.set(cfg.chipX, 0.83, cfg.chipZ);
      tableGroup.add(chipGroup);
      const chipMeshes: THREE.Mesh[] = [];
      for (let c = 0; c < 10; c++) {
        const cm = new THREE.Mesh(chipGeo, chipMats[(i + c) % chipMats.length]);
        cm.position.set((c % 2 === 0 ? -1 : 1) * 0.012, 0.0085 + c * 0.018, 0);
        cm.rotation.y = c * 0.45;
        cm.visible = false;
        chipGroup.add(cm);
        chipMeshes.push(cm);
      }

      // Rival seated bust (West & East occupied non-dealer seats)
      let rivalBust: { root: THREE.Group; head: THREE.Group } | null = null;
      if (i === 1 || i === 3) {
        rivalBust = buildCharacterBust(cfg.bustKind, cfg.bustColor, brassMat);
        rivalBust.root.position.set(cfg.x * 0.94, 0.04, cfg.z);
        rivalBust.root.rotation.y = cfg.angle + Math.PI;
        rivalBust.root.visible = false;
        scene.add(rivalBust.root);
      }

      seatVisuals.push({
        seatIndex: i,
        nameplateMat: npMat,
        turnRingMat,
        chipGroup,
        chipMeshes,
        rivalBust,
        lastKey: '',
      });
    }

    // ------------------------------------------------------------------
    // Tumbling Brass-Inlaid Chance Cubes
    // ------------------------------------------------------------------
    const dieGeo = new THREE.BoxGeometry(0.088, 0.088, 0.088);
    const dieA = new THREE.Mesh(dieGeo, dieMats);
    const dieB = new THREE.Mesh(dieGeo, dieMats);
    dieA.position.set(-0.11, 0.868, -0.32);
    dieB.position.set(0.11, 0.868, -0.28);
    dieA.castShadow = !isSoftwareGl;
    dieB.castShadow = !isSoftwareGl;
    tableGroup.add(dieA);
    tableGroup.add(dieB);

    let dieRollTimer = 0;
    let dieTargetA = dieRotationForValue(table.cubes[0]);
    let dieTargetB = dieRotationForValue(table.cubes[1]);

    // ------------------------------------------------------------------
    // Card Slot Pool (4 seats × 5 cards = 20 reusable foil meshes)
    // ------------------------------------------------------------------
    const cardGeo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T);
    const cardEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xc9a35a,
      roughness: 0.28,
      metalness: 0.86,
    });
    const cardBackMat = new THREE.MeshStandardMaterial({
      map: cardBackTex,
      roughness: 0.4,
      metalness: 0.2,
    });
    const cardSlots: CardSlot[] = [];
    const pickableCards: THREE.Mesh[] = [];
    const rimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(CARD_W + 0.012, CARD_H + 0.012, CARD_T + 0.008));

    for (let s = 0; s < 4; s++) {
      for (let h = 0; h < 5; h++) {
        const faceMat = new THREE.MeshStandardMaterial({
          map: cardBackTex,
          roughness: 0.32,
          metalness: 0.16,
        });
        const mats = [
          cardEdgeMat,
          cardEdgeMat,
          cardEdgeMat,
          cardEdgeMat,
          faceMat, // +Z face
          cardBackMat, // -Z back
        ];
        const mesh = new THREE.Mesh(cardGeo, mats);
        mesh.visible = false;
        mesh.userData = { seatIndex: s, handIndex: h };
        mesh.castShadow = !isSoftwareGl;

        const rimMat = new THREE.LineBasicMaterial({
          color: 0xf2d99a,
          transparent: true,
          opacity: 0,
        }) as unknown as THREE.MeshBasicMaterial;
        const rim = new THREE.LineSegments(rimGeo, rimMat as unknown as THREE.LineBasicMaterial);
        mesh.add(rim);

        scene.add(mesh);
        cardSlots.push({
          mesh,
          faceMat,
          rimMat,
          cardId: null,
          dealProgress: 1,
          seatIndex: s,
          handIndex: h,
          targetPos: new THREE.Vector3(),
          targetQuat: new THREE.Quaternion(),
        });
        pickableCards.push(mesh);
      }
    }

    // ------------------------------------------------------------------
    // Zero-GC Dust Motes & Burst Spark Particle Pools
    // ------------------------------------------------------------------
    const dustCount = 64;
    const dustPos = new Float32Array(dustCount * 3);
    const dustRand = makeRand(7727);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (dustRand() - 0.5) * 6.5;
      dustPos[i * 3 + 1] = 0.9 + dustRand() * 2.8;
      dustPos[i * 3 + 2] = (dustRand() - 0.5) * 6.5;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xe8c87e,
      size: 0.025,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    const sparkCount = 90;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkVel = new Float32Array(sparkCount * 3);
    const sparkLife = new Float32Array(sparkCount);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xf2d99a,
      size: 0.048,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    scene.add(sparkPoints);

    const triggerSparkBurst = (colorHex: number, power = 1) => {
      sparkMat.color.setHex(colorHex);
      for (let i = 0; i < sparkCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.45 + Math.random() * 1.15) * power;
        sparkPos[i * 3] = (Math.random() - 0.5) * 0.28;
        sparkPos[i * 3 + 1] = 0.88;
        sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
        sparkVel[i * 3] = Math.cos(ang) * spd;
        sparkVel[i * 3 + 1] = (1.1 + Math.random() * 1.9) * power;
        sparkVel[i * 3 + 2] = Math.sin(ang) * spd;
        sparkLife[i] = 0.9 + Math.random() * 0.7;
      }
      sparkGeo.attributes.position.needsUpdate = true;
    };

    // ------------------------------------------------------------------
    // First-Person Head-Look Parallax, Drag-to-Look & Raycast Picking
    // ------------------------------------------------------------------
    const pointer = new THREE.Vector2(99, 99);
    const lookTarget = new THREE.Vector2(0, 0); // subtle mouse parallax
    const dragOffset = new THREE.Vector2(0, 0); // extra free-look yaw/pitch
    let isDragging = false;
    let dragMoved = false;
    let lastPX = 0;
    let lastPY = 0;
    let hoveredCardIdx: number | null = null;
    const raycaster = new THREE.Raycaster();

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointer.set(nx, ny);
      lookTarget.set(THREE.MathUtils.clamp(nx, -1, 1), THREE.MathUtils.clamp(ny, -1, 1));

      if (isDragging) {
        const dx = e.clientX - lastPX;
        const dy = e.clientY - lastPY;
        if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
        dragOffset.x = THREE.MathUtils.clamp(dragOffset.x - dx * 0.0032, -0.58, 0.58);
        dragOffset.y = THREE.MathUtils.clamp(dragOffset.y - dy * 0.0024, -0.34, 0.28);
        lastPX = e.clientX;
        lastPY = e.clientY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragMoved = false;
      lastPX = e.clientX;
      lastPY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasDrag = dragMoved;
      isDragging = false;
      dragMoved = false;
      if (wasDrag || !swapModeRef.current) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const hits = raycaster.intersectObjects(pickableCards, false);
      for (const hit of hits) {
        const ud = hit.object.userData as { seatIndex: number; handIndex: number };
        if (ud.seatIndex === 0) {
          onSelectRef.current(ud.handIndex);
          break;
        }
      }
    };

    const onPointerLeave = () => {
      isDragging = false;
      lookTarget.set(0, 0);
      pointer.set(99, 99);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // ResizeObserver for crisp native resolution
    const handleResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // ------------------------------------------------------------------
    // Zero-Allocation Animation Loop
    // ------------------------------------------------------------------
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastShiftHandled = shiftSeqRef.current;
    let lastVictoryHandled = victorySeqRef.current;
    let shockwaveTimer = 0;

    const camTargetPos = new THREE.Vector3();
    const camTargetLook = new THREE.Vector3();
    const currentLook = new THREE.Vector3(0, 0.88, -0.35);
    const tmpForward = new THREE.Vector3();
    const tmpRight = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const tmpArcPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const smoothLook = new THREE.Vector2(0, 0);

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const curTable = tableRef.current;
      const curSelfId = selfIdRef.current;
      const mode = cameraModeRef.current;
      const swapping = swapModeRef.current;

      // Sync dealer bust if table switched
      rebuildDealer(curTable.dealerKind);

      // Update FX triggers
      if (curTable.cubesRollSeq !== lastRollSeqRef.current) {
        lastRollSeqRef.current = curTable.cubesRollSeq;
        dieRollTimer = 0.85;
        dieTargetA = dieRotationForValue(curTable.cubes[0]);
        dieTargetB = dieRotationForValue(curTable.cubes[1]);
      }
      if (shiftSeqRef.current !== lastShiftHandled) {
        lastShiftHandled = shiftSeqRef.current;
        shockwaveTimer = 1.0;
        triggerSparkBurst(0xe8c87e, 1.0);
      }
      if (victorySeqRef.current !== lastVictoryHandled) {
        lastVictoryHandled = victorySeqRef.current;
        triggerSparkBurst(0x52cca5, 1.25);
      }

      // Smoothly recenter free-look drag softly when not dragging
      if (!isDragging) {
        dragOffset.lerp(new THREE.Vector2(0, 0), Math.min(1, dt * 1.4));
      }
      smoothLook.lerp(lookTarget, Math.min(1, dt * 4.5));

      // Compute camera target pose by mode
      if (mode === 'overhead') {
        camTargetPos.set(smoothLook.x * 0.25, 3.22, 1.42 - smoothLook.y * 0.16);
        camTargetLook.set(0, 0.82, 0.02);
      } else if (mode === 'cinematic') {
        const orbit = Math.sin(elapsed * 0.22) * 0.85;
        const showdownPull = curTable.phase === 'RESULT' ? -0.45 : 0;
        camTargetPos.set(orbit, 1.62 + Math.sin(elapsed * 0.45) * 0.05, 2.38 + showdownPull);
        camTargetLook.set(0, 0.94, -0.22);
      } else {
        // DEFAULT: TRUE FIRST-PERSON SEATED AT SOUTH SEAT
        const swayX = Math.sin(elapsed * 0.65) * 0.012;
        const swayY = Math.sin(elapsed * 1.15) * 0.008;
        const dipForSwap = swapping ? -0.07 : 0;
        const leanForSwap = swapping ? -0.14 : 0;
        const yaw = smoothLook.x * 0.22 + dragOffset.x;
        const pitch = smoothLook.y * 0.16 + dragOffset.y + (swapping ? -0.16 : 0);

        camTargetPos.set(swayX + smoothLook.x * 0.06, 1.44 + swayY + dipForSwap, 1.88 + leanForSwap);
        const lookDist = 2.6;
        camTargetLook.set(
          camTargetPos.x - Math.sin(yaw) * lookDist,
          camTargetPos.y - 0.56 + Math.sin(pitch) * 1.45,
          camTargetPos.z - Math.cos(yaw) * lookDist
        );
      }

      const camLerp = Math.min(1, dt * 5.2);
      camera.position.lerp(camTargetPos, camLerp);
      currentLook.lerp(camTargetLook, camLerp);
      camera.lookAt(currentLook);

      // Update camera-basis vectors for first-person held card fan
      camera.getWorldDirection(tmpForward).normalize();
      tmpRight.crossVectors(tmpForward, worldUp).normalize();
      tmpUp.crossVectors(tmpRight, tmpForward).normalize();

      // Rotate stasis gimbal rings & chandelier gentle drift
      gimbalOuter.rotation.z = elapsed * 0.35;
      gimbalInner.rotation.z = -elapsed * 0.58;
      chandelier.rotation.y = Math.sin(elapsed * 0.16) * 0.04;
      vaultCoreMat.emissiveIntensity =
        0.55 + Math.sin(elapsed * 2.2) * 0.12 + (shockwaveTimer > 0 ? shockwaveTimer * 1.1 : 0);
      vaultLight.intensity = 1.7 + Math.sin(elapsed * 2.2) * 0.25 + shockwaveTimer * 3.0;

      // Animate dealer idle breathing & gaze toward active seat
      if (dealerBustObj) {
        dealerBustObj.root.position.y = Math.sin(elapsed * 1.6) * 0.012;
        const turnSeat = curTable.turnSeatIndex ?? 0;
        const turnCfg = SEAT_LAYOUT[turnSeat] || SEAT_LAYOUT[0];
        const targetYaw = Math.atan2(turnCfg.x, turnCfg.z + 2.55) * 0.35;
        dealerBustObj.head.rotation.y = THREE.MathUtils.lerp(
          dealerBustObj.head.rotation.y,
          targetYaw + Math.sin(elapsed * 0.7) * 0.04,
          Math.min(1, dt * 3.2)
        );
      }

      // Animate Chance Cubes tumbling across the baize
      if (dieRollTimer > 0) {
        dieRollTimer = Math.max(0, dieRollTimer - dt);
        const t = dieRollTimer / 0.85;
        const bounce = Math.abs(Math.sin(t * Math.PI * 3.5)) * 0.22 * t;
        dieA.position.set(-0.11 - t * 0.06, 0.868 + bounce, -0.32 - t * 0.24);
        dieB.position.set(0.11 + t * 0.06, 0.868 + bounce * 0.9, -0.28 - t * 0.22);
        dieA.rotation.x += dt * 15 * t;
        dieA.rotation.y += dt * 11 * t;
        dieB.rotation.x -= dt * 13 * t;
        dieB.rotation.z += dt * 12 * t;
      } else {
        dieA.position.lerp(new THREE.Vector3(-0.11, 0.868, -0.32), Math.min(1, dt * 7));
        dieB.position.lerp(new THREE.Vector3(0.11, 0.868, -0.28), Math.min(1, dt * 7));
        dieA.rotation.x = THREE.MathUtils.lerp(dieA.rotation.x, dieTargetA.x, Math.min(1, dt * 7));
        dieA.rotation.z = THREE.MathUtils.lerp(dieA.rotation.z, dieTargetA.z, Math.min(1, dt * 7));
        dieB.rotation.x = THREE.MathUtils.lerp(dieB.rotation.x, dieTargetB.x, Math.min(1, dt * 7));
        dieB.rotation.z = THREE.MathUtils.lerp(dieB.rotation.z, dieTargetB.z, Math.min(1, dt * 7));
      }

      // Sabacc Shift expanding shockwave ring
      if (shockwaveTimer > 0) {
        shockwaveTimer = Math.max(0, shockwaveTimer - dt * 1.1);
        const prog = 1 - shockwaveTimer;
        const scale = 1 + prog * 3.6;
        shockwaveRing.scale.set(scale, scale, 1);
        shockwaveMat.opacity = shockwaveTimer * 0.82;
      } else {
        shockwaveMat.opacity = 0;
      }

      // Dust motes drift
      const dAttr = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        let y = dAttr.getY(i) + dt * 0.03;
        if (y > 3.7) y = 0.9;
        dAttr.setY(i, y);
      }
      dAttr.needsUpdate = true;

      // Burst sparks physics
      let aliveSparks = 0;
      const sAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sparkCount; i++) {
        if (sparkLife[i] > 0) {
          sparkLife[i] -= dt;
          sparkVel[i * 3 + 1] -= 2.6 * dt;
          const nx = sAttr.getX(i) + sparkVel[i * 3] * dt;
          const ny = sAttr.getY(i) + sparkVel[i * 3 + 1] * dt;
          const nz = sAttr.getZ(i) + sparkVel[i * 3 + 2] * dt;
          sAttr.setXYZ(i, nx, Math.max(0.83, ny), nz);
          aliveSparks++;
        } else {
          sAttr.setY(i, -10);
        }
      }
      if (aliveSparks > 0) {
        sAttr.needsUpdate = true;
      }

      // Center pot chip pyramid scaled to total pot
      const potChipCount = Math.min(potChipMeshes.length, Math.max(0, Math.ceil(curTable.mainPot / 25)));
      for (let i = 0; i < potChipMeshes.length; i++) {
        potChipMeshes[i].visible = i < potChipCount;
      }

      // Rotate viewer seat into Seat 0 (South) so YOU are always sitting in first-person
      const viewerSeatIdx = Math.max(
        0,
        curTable.seats.findIndex((s) => s.playerId === curSelfId)
      );
      const getOrderedSeat = (visualIdx: number): SabaccSeatDTO | null => {
        const realIdx = (viewerSeatIdx + visualIdx) % curTable.seats.length;
        return curTable.seats[realIdx] ?? null;
      };

      // Update seat plates, turn rings, chip stacks & rival busts
      for (let v = 0; v < 4; v++) {
        const sv = seatVisuals[v];
        const seat = getOrderedSeat(v);
        const occupied = Boolean(seat && seat.playerId !== null);

        if (sv.rivalBust) {
          sv.rivalBust.root.visible = occupied;
          if (occupied) {
            sv.rivalBust.root.position.y = 0.04 + Math.sin(elapsed * 1.8 + v * 1.5) * 0.01;
            const headLook = seat?.isTurn ? 0.14 : Math.sin(elapsed * 0.6 + v) * 0.08;
            sv.rivalBust.head.rotation.y = THREE.MathUtils.lerp(
              sv.rivalBust.head.rotation.y,
              headLook,
              Math.min(1, dt * 3)
            );
          }
        }

        const sub =
          !occupied || !seat
            ? 'Open Seat'
            : curTable.phase === 'RESULT' && seat.isWinner
            ? seat.isPureSabacc
              ? 'PURE SABACC'
              : `WON +${seat.lastPayout}`
            : seat.status === 'folded'
            ? 'FOLDED'
            : seat.status === 'stood'
            ? 'STOOD'
            : seat.isTurn
            ? 'ACTIVE TURN'
            : `${seat.cardCount} CARDS`;
        const key = `${seat?.name ?? 'EMPTY'}|${sub}|${Boolean(seat?.isTurn)}|${Boolean(seat?.isWinner)}`;
        if (key !== sv.lastKey) {
          sv.lastKey = key;
          const oldMap = sv.nameplateMat.map;
          sv.nameplateMat.map = makeNameplateTexture(
            occupied && seat ? seat.name : 'OPEN SEAT',
            sub,
            seat?.accentColor || '#70634d',
            Boolean(seat?.isTurn),
            Boolean(curTable.phase === 'RESULT' && seat?.isWinner),
            maxAniso
          );
          sv.nameplateMat.needsUpdate = true;
          oldMap?.dispose();
        }

        sv.turnRingMat.opacity =
          occupied && seat?.isTurn
            ? 0.48 + Math.sin(elapsed * 5.2) * 0.24
            : occupied && curTable.phase === 'RESULT' && seat?.isWinner
            ? 0.62
            : 0;

        const seatChips =
          occupied && seat ? Math.min(sv.chipMeshes.length, Math.max(0, Math.ceil(seat.bet / 25))) : 0;
        for (let c = 0; c < sv.chipMeshes.length; c++) {
          sv.chipMeshes[c].visible = c < seatChips;
        }
      }

      // Raycast hover detection on player's own cards (seat 0)
      hoveredCardIdx = null;
      if (pointer.x >= -1 && pointer.x <= 1) {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickableCards, false);
        for (const hit of hits) {
          const ud = hit.object.userData as { seatIndex: number; handIndex: number };
          if (ud.seatIndex === 0 && hit.object.visible) {
            hoveredCardIdx = ud.handIndex;
            break;
          }
        }
      }

      // Update all 20 card slots
      const isShowdown = curTable.phase === 'RESULT';
      const firstPersonHeld = mode === 'firstPerson' && !isShowdown && curTable.phase === 'PLAYING';

      for (let v = 0; v < 4; v++) {
        const seat = getOrderedSeat(v);
        const layout = SEAT_LAYOUT[v];
        const count = seat ? Math.min(5, seat.cardCount) : 0;

        for (let h = 0; h < 5; h++) {
          const slot = cardSlots[v * 5 + h];
          if (!seat || h >= count || seat.status === 'waiting') {
            slot.mesh.visible = false;
            slot.cardId = null;
            continue;
          }
          slot.mesh.visible = true;

          const cardData = seat.hand[h] ?? null;
          const revealFace = Boolean(cardData && (v === 0 || isShowdown));

          // Detect newly dealt/swapped card to launch parabolic deal arc!
          const nextId = cardData ? cardData.id : 10000 + v * 10 + h;
          if (slot.cardId !== nextId) {
            slot.cardId = nextId;
            slot.dealProgress = 0;
            const desiredTex = revealFace && cardData ? getCardFaceTex(cardData) : cardBackTex;
            if (slot.faceMat.map !== desiredTex) {
              slot.faceMat.map = desiredTex;
              slot.faceMat.needsUpdate = true;
            }
          } else {
            const desiredTex = revealFace && cardData ? getCardFaceTex(cardData) : cardBackTex;
            if (slot.faceMat.map !== desiredTex) {
              slot.faceMat.map = desiredTex;
              slot.faceMat.needsUpdate = true;
            }
          }

          if (slot.dealProgress < 1) {
            slot.dealProgress = Math.min(1, slot.dealProgress + dt * 2.5);
          }

          const spread = (h - (count - 1) / 2);
          const isHovered = v === 0 && hoveredCardIdx === h;
          const isSelected = v === 0 && selectedIdxRef.current === h;

          if (v === 0 && firstPersonHeld) {
            // TRUE FIRST-PERSON HELD CARD FAN — held right in front of your camera gaze!
            const fanX = spread * (swapping ? 0.235 : 0.205);
            const fanArchY = -Math.abs(spread) * 0.022;
            const liftY = isHovered ? 0.068 : isSelected ? 0.088 : swapping ? 0.028 : 0;
            const forwardDist = swapping ? 0.94 : 1.06;
            const downOffset = swapping ? -0.22 : -0.3;
            const breath = Math.sin(elapsed * 1.65 + h * 0.4) * 0.004;

            slot.targetPos
              .copy(camera.position)
              .addScaledVector(tmpForward, forwardDist - Math.abs(spread) * 0.015)
              .addScaledVector(tmpRight, fanX)
              .addScaledVector(tmpUp, downOffset + fanArchY + liftY + breath);

            // Face cards straight toward camera with gentle fan tilt
            tmpEuler.set(-0.2 + (swapping ? 0.14 : 0), 0, -spread * 0.085, 'YXZ');
            tmpQuat.setFromEuler(tmpEuler);
            slot.targetQuat.copy(camera.quaternion).multiply(tmpQuat);
            slot.mesh.scale.setScalar(0.92);
          } else {
            // On-table placement (rivals during play, or all hands fanned flat on showdown!)
            const rowSpread = spread * (v === 0 ? 0.28 : 0.22);
            let tx = layout.cardBaseX;
            let tz = layout.cardBaseZ;
            if (v === 0 || v === 2) {
              tx += rowSpread;
            } else {
              tz += rowSpread;
            }
            const showUprightRival = v !== 0 && !isShowdown && seat.status !== 'folded';
            const ty = showUprightRival
              ? 0.99 + Math.sin(elapsed * 1.8 + v + h) * 0.004
              : 0.842 + h * 0.004 + (isHovered || isSelected ? 0.075 : 0);

            slot.targetPos.set(tx, ty, tz);

            if (showUprightRival) {
              // Rivals hold cards upright facing inward so you feel across from real players!
              tmpEuler.set(-0.22, layout.angle + Math.PI, -spread * 0.06, 'YXZ');
            } else if (revealFace) {
              // Laid face-up toward YOU on showdown or overhead
              tmpEuler.set(-Math.PI / 2, layout.angle, 0, 'YXZ');
            } else {
              // Face-down folded cards
              tmpEuler.set(Math.PI / 2, layout.angle, 0, 'YXZ');
            }
            slot.targetQuat.setFromEuler(tmpEuler);
            slot.mesh.scale.setScalar(v === 0 ? 1.0 : 0.92);
          }

          // Smooth arrival or parabolic arc from dealer shoe
          if (slot.dealProgress < 0.999) {
            const p = 1 - Math.pow(1 - slot.dealProgress, 3);
            tmpArcPos.lerpVectors(DEALER_SHOE_POS, slot.targetPos, p);
            tmpArcPos.y += Math.sin(p * Math.PI) * 0.36;
            slot.mesh.position.copy(tmpArcPos);
            slot.mesh.quaternion.slerp(slot.targetQuat, Math.min(1, p * 1.15));
          } else {
            slot.mesh.position.lerp(slot.targetPos, Math.min(1, dt * 11));
            slot.mesh.quaternion.slerp(slot.targetQuat, Math.min(1, dt * 11));
          }

          // Crisp brass rim highlight on hover / selection / swap mode
          const rimLineMat = slot.rimMat as unknown as THREE.LineBasicMaterial;
          if (v === 0 && (isSelected || isHovered)) {
            rimLineMat.color.setHex(isSelected ? 0x62d2b4 : 0xf2d99a);
            rimLineMat.opacity = 0.95;
          } else if (v === 0 && swapping) {
            rimLineMat.color.setHex(0xe8c87e);
            rimLineMat.opacity = 0.45 + Math.sin(elapsed * 6 + h) * 0.22;
          } else {
            rimLineMat.opacity = 0;
          }
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);

      felt.map.dispose();
      felt.bumpMap.dispose();
      felt.roughnessMap.dispose();
      marbleFloorTex.dispose();
      walnutTex.dispose();
      leather.map.dispose();
      leather.bumpMap.dispose();
      cardBackTex.dispose();
      chipTexGold.dispose();
      chipTexEmerald.dispose();
      chipTexOxblood.dispose();
      chipTexObsidian.dispose();
      dieTextures.forEach((t) => t.dispose());
      cardFaceCache.forEach((t) => t.dispose());
      seatVisuals.forEach((sv) => sv.nameplateMat.map?.dispose());
      envRT.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />;
};
