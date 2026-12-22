import * as THREE from 'three';
import type { JointedActorRig } from './actors';
import { getClassDef, type ClassId } from './classes';
import { EMOTE_DEFS, type EmoteId } from './socialTypes';

export interface SpeechBubbleVisual {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  expiresAt: number;
  createdAt: number;
  setText: (sender: string, text: string, classId: ClassId, channelTag?: string) => void;
  updateFade: (nowSec: number, baseY: number) => boolean;
  dispose: () => void;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, 26));
        current = '';
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const joined = lines.join(' ');
    if (joined.length < text.trim().length) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, last.length - 2)}..` : `${last}..`;
    }
  }
  return lines.slice(0, maxLines);
}

/**
 * Creates a crisp 3D overhead speech bubble sprite for local & remote players.
 */
export function buildSpeechBubbleSprite(): SpeechBubbleVisual {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    opacity: 0,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.75, 0.6, 1);
  sprite.visible = false;
  sprite.position.set(0, 2.7, 0);

  let createdAt = 0;
  let expiresAt = 0;

  const setText = (sender: string, text: string, classId: ClassId, channelTag?: string) => {
    if (!ctx) return;
    const cls = getClassDef(classId);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Warm dark slate outer frame with hairline accent
    ctx.fillStyle = 'rgba(16, 11, 8, 0.92)';
    ctx.strokeStyle = cls.boltColorCss;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(14, 10, 484, 134, 12);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle at bottom center
    ctx.fillStyle = 'rgba(16, 11, 8, 0.92)';
    ctx.beginPath();
    ctx.moveTo(240, 144);
    ctx.lineTo(256, 166);
    ctx.lineTo(272, 144);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = cls.boltColorCss;
    ctx.beginPath();
    ctx.moveTo(240, 144);
    ctx.lineTo(256, 166);
    ctx.lineTo(272, 144);
    ctx.stroke();

    // Header sender + optional channel tag
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cls.boltColorCss;
    ctx.font = 'bold 18px "Consolas", monospace';
    const header = channelTag ? `${sender.slice(0, 14)} · ${channelTag}` : sender.slice(0, 16);
    ctx.fillText(header, 32, 34);

    // Message body (up to 2 crisp wrapped lines)
    ctx.fillStyle = '#fffbeb';
    ctx.font = '600 24px "Trebuchet MS", sans-serif';
    const lines = wrapTextLines(ctx, text, 444, 2);
    if (lines.length === 1) {
      ctx.fillText(lines[0], 32, 86);
    } else if (lines.length >= 2) {
      ctx.fillText(lines[0], 32, 72);
      ctx.fillText(lines[1], 32, 106);
    }

    texture.needsUpdate = true;
    const nowSec = performance.now() / 1000;
    createdAt = nowSec;
    expiresAt = nowSec + 5.6;
    sprite.visible = true;
    material.opacity = 1;
  };

  const updateFade = (nowSec: number, baseY: number): boolean => {
    if (!sprite.visible) return false;
    const remaining = expiresAt - nowSec;
    if (remaining <= 0) {
      sprite.visible = false;
      material.opacity = 0;
      return false;
    }
    const age = nowSec - createdAt;
    const popOffset = age < 0.18 ? (1 - age / 0.18) * -0.1 : 0;
    sprite.position.y = baseY + popOffset;
    material.opacity = remaining < 0.85 ? Math.max(0, remaining / 0.85) : 1;
    return true;
  };

  const dispose = () => {
    texture.dispose();
    material.dispose();
  };

  return {
    sprite,
    texture,
    material,
    get expiresAt() {
      return expiresAt;
    },
    get createdAt() {
      return createdAt;
    },
    setText,
    updateFade,
    dispose,
  };
}

/**
 * Applies expressive procedural emote poses onto any 2-bone JointedActorRig
 * (works symmetrically for local player in 3rd-person and connected remote players).
 */
export function applyEmotePose(
  rig: JointedActorRig,
  emoteId: EmoteId,
  emoteElapsedSec: number,
  worldElapsedSec: number
): void {
  const def = EMOTE_DEFS[emoteId];
  const dur = def?.durationSec ?? 2.5;
  const p = Math.min(1, Math.max(0, emoteElapsedSec / dur));
  // Smooth ease-in / ease-out envelope
  const env = Math.sin(Math.min(1, p * 4.5) * (Math.PI * 0.5)) * Math.sin(Math.min(1, (1 - p) * 4.5) * (Math.PI * 0.5));

  if (emoteId === 'wave') {
    const waveOsc = Math.sin(emoteElapsedSec * 10.5);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -2.55, env);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0.42 + waveOsc * 0.28, env);
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -0.35 + waveOsc * 0.22, env);
    }
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, -0.1, env);
    rig.head.rotation.z = Math.sin(emoteElapsedSec * 3.5) * 0.08 * env;
    rig.head.rotation.y = Math.sin(emoteElapsedSec * 2.2) * 0.12 * env;
    return;
  }

  if (emoteId === 'salute') {
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -1.65, env);
    rig.rightArm.rotation.y = THREE.MathUtils.lerp(rig.rightArm.rotation.y, 0.35, env);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0.28, env);
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -1.78, env);
    }
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0.06, env);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, -0.04, env);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, -0.05, env);
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, -0.04, env);
    return;
  }

  if (emoteId === 'toast') {
    const raise = Math.sin(emoteElapsedSec * 3.2) * 0.12;
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -1.42 + raise, env);
    rig.rightArm.rotation.y = THREE.MathUtils.lerp(rig.rightArm.rotation.y, -0.18, env);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0.22, env);
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -0.82 + raise * 0.4, env);
    }
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0.18, env);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, -0.32, env);
    if (rig.leftForearm) {
      rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -0.95, env);
    }
    rig.head.rotation.x = Math.sin(emoteElapsedSec * 3.2) * 0.09 * env;
    return;
  }

  if (emoteId === 'dance') {
    const beat = worldElapsedSec * 7.2;
    const bounce = Math.abs(Math.sin(beat)) * 0.06 * env;
    rig.torso.position.y += bounce;
    rig.torso.rotation.y = Math.sin(beat * 0.5) * 0.28 * env;
    rig.torso.rotation.z = Math.cos(beat * 0.5) * 0.11 * env;
    rig.leftLeg.rotation.x = Math.sin(beat) * 0.28 * env;
    rig.rightLeg.rotation.x = -Math.sin(beat) * 0.28 * env;
    if (rig.leftShin) rig.leftShin.rotation.x = Math.max(0, Math.sin(beat)) * 0.42 * env;
    if (rig.rightShin) rig.rightShin.rotation.x = Math.max(0, -Math.sin(beat)) * 0.42 * env;
    rig.leftArm.rotation.x = -0.75 + Math.sin(beat) * 0.65 * env;
    rig.leftArm.rotation.z = -0.36 * env;
    rig.rightArm.rotation.x = -0.75 - Math.sin(beat) * 0.65 * env;
    rig.rightArm.rotation.z = 0.36 * env;
    if (rig.leftForearm) rig.leftForearm.rotation.x = -0.95 * env;
    if (rig.rightForearm) rig.rightForearm.rotation.x = -0.95 * env;
    rig.head.rotation.y = Math.sin(beat * 0.5) * 0.18 * env;
    return;
  }

  if (emoteId === 'holo') {
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.05, env);
    rig.leftArm.rotation.y = THREE.MathUtils.lerp(rig.leftArm.rotation.y, 0.32, env);
    if (rig.leftForearm) {
      rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -1.18, env);
    }
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.35, env);
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -0.7, env);
    }
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.24, env);
    rig.head.rotation.y = Math.sin(emoteElapsedSec * 2.5) * 0.12 * env;
  }
}
