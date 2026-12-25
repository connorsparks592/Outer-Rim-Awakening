import { unzip, type UnzipFileInfo } from 'fflate';

export interface ExtractedModelEntry {
  name: string;
  buffer: ArrayBuffer;
}

export interface ExtractZipPackResult {
  entries: ExtractedModelEntry[];
  skippedNonModelCount: number;
  skippedTooLargeCount: number;
}

const MAX_SINGLE_ENTRY_BYTES = 80 * 1024 * 1024;
const MAX_TOTAL_PACK_BYTES = 512 * 1024 * 1024;

export function isZipArchiveFile(file: File, headBytes?: Uint8Array): boolean {
  if (/\.zip$/i.test(file.name)) return true;
  if (headBytes && headBytes.length >= 4) {
    // Standard ZIP local file header (PK\x03\x04) or empty archive (PK\x05\x06)
    return (
      headBytes[0] === 0x50 &&
      headBytes[1] === 0x4b &&
      ((headBytes[2] === 0x03 && headBytes[3] === 0x04) ||
        (headBytes[2] === 0x05 && headBytes[3] === 0x06))
    );
  }
  return false;
}

function sanitizePackEntryParts(rawPath: string): { folder: string; file: string; fullSafe: string } {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== '.' && p !== '..');
  const file = parts[parts.length - 1] || 'model.fbx';
  const parent = parts.length >= 2 ? parts[parts.length - 2] : '';
  const cleanFolder = parent.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '');
  const fullSafe = cleanFolder ? `${cleanFolder}_${file}` : file;
  return { folder: cleanFolder, file, fullSafe };
}

export async function extractModelFilesFromZip(
  zipBuffer: ArrayBuffer
): Promise<ExtractZipPackResult> {
  const bytes = new Uint8Array(zipBuffer);
  if (bytes.length < 4) {
    throw new Error('Archive is empty or truncated.');
  }

  let skippedNonModelCount = 0;
  let skippedTooLargeCount = 0;
  let totalDecompressed = 0;

  const rawFiles = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(
      bytes,
      {
        filter: (info: UnzipFileInfo) => {
          const norm = info.name.replace(/\\/g, '/');
          const base = norm.split('/').pop() || '';
          if (
            !base ||
            norm.endsWith('/') ||
            norm.includes('__MACOSX/') ||
            base.startsWith('._') ||
            base === '.DS_Store'
          ) {
            return false;
          }
          if (!/\.(fbx|glb)$/i.test(base)) {
            skippedNonModelCount += 1;
            return false;
          }
          if (info.originalSize > MAX_SINGLE_ENTRY_BYTES) {
            skippedTooLargeCount += 1;
            return false;
          }
          if (totalDecompressed + info.originalSize > MAX_TOTAL_PACK_BYTES) {
            skippedTooLargeCount += 1;
            return false;
          }
          totalDecompressed += info.originalSize;
          return true;
        },
      },
      (err, unzipped) => {
        if (err) reject(err);
        else resolve(unzipped);
      }
    );
  });

  // Count basename occurrences so duplicate filenames in different subfolders keep parent folder context
  const rawKeys = Object.keys(rawFiles).sort((a, b) => a.localeCompare(b));
  const baseCounts = new Map<string, number>();
  for (const key of rawKeys) {
    const { file } = sanitizePackEntryParts(key);
    const lower = file.toLowerCase();
    baseCounts.set(lower, (baseCounts.get(lower) ?? 0) + 1);
  }

  const usedNames = new Set<string>();
  const entries: ExtractedModelEntry[] = [];

  for (const key of rawKeys) {
    const data = rawFiles[key];
    if (!data || data.byteLength < 16) continue;
    const { file, fullSafe } = sanitizePackEntryParts(key);
    const hasDuplicateBase = (baseCounts.get(file.toLowerCase()) ?? 0) > 1;
    let chosenName = hasDuplicateBase ? fullSafe : file;
    if (usedNames.has(chosenName.toLowerCase())) {
      const extMatch = chosenName.match(/\.(fbx|glb)$/i);
      const ext = extMatch ? extMatch[0] : '.fbx';
      const stem = chosenName.slice(0, chosenName.length - ext.length);
      let idx = 2;
      while (usedNames.has(`${stem}_${idx}${ext}`.toLowerCase())) idx += 1;
      chosenName = `${stem}_${idx}${ext}`;
    }
    usedNames.add(chosenName.toLowerCase());

    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    entries.push({
      name: chosenName,
      buffer: copy.buffer,
    });
  }

  return { entries, skippedNonModelCount, skippedTooLargeCount };
}
