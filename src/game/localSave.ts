export const LOCAL_SAVE_KEY = 'outer_rim_rpg_save_v1';
const SAVE_CODE_PREFIX = 'RIM1:';

const VALID_SAVE_ZONES = new Set([
  'cantina',
  'spaceport',
  'jundland',
  'mos_espa',
  'casino',
  'jabbas_palace',
  'player_house',
]);

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64ToUtf8(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSaveCode(save: unknown): string {
  const json = JSON.stringify(save);
  return `${SAVE_CODE_PREFIX}${utf8ToBase64(json)}`;
}

export function isValidSaveShape(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj.zone !== 'string' || !VALID_SAVE_ZONES.has(obj.zone)) return false;
  if (!Array.isArray(obj.playerPos) || obj.playerPos.length !== 3) return false;
  if (typeof obj.credits !== 'number' || !Number.isFinite(obj.credits)) return false;
  if (!Array.isArray(obj.inventory)) return false;
  return true;
}

export function decodeSaveInput<T = Record<string, unknown>>(raw: string): T | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const jsonText = trimmed.startsWith(SAVE_CODE_PREFIX)
      ? base64ToUtf8(trimmed.slice(SAVE_CODE_PREFIX.length))
      : trimmed;
    const parsed = JSON.parse(jsonText) as unknown;
    if (!isValidSaveShape(parsed)) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

export function readLocalSave<T = Record<string, unknown>>(key = LOCAL_SAVE_KEY): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return decodeSaveInput<T>(raw);
  } catch {
    return null;
  }
}

export function writeLocalSave(save: unknown, key = LOCAL_SAVE_KEY): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function downloadSaveJsonFile(save: unknown, filename = 'outer-rim-save.json'): void {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
