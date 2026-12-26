import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearGlbModel,
  clearSavedCharacterGlb,
  loadGlbModel,
  loadSavedCharacterGlbRecord,
  storeGlbModel,
} from './glbIndexedDb';
import {
  DEFAULT_BUNDLED_MANIFEST,
  DEFAULT_CANTINA_GLB_ASSET_ID,
  DEFAULT_CANTINA_PLACEMENT_ID,
  DEFAULT_PLAYER_GLB_ASSET_ID,
  isCantinaShellReplacementPlacement,
  loadGlbManifest,
  PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS,
  PERMANENT_DEFAULT_BLASTER_URL,
  PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS,
  PERMANENT_DEFAULT_CANTINA_URL,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
  PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS,
  PERMANENT_DEFAULT_STORMTROOPER_URL,
  resolveModelUrl,
} from './glbStore';

function installMockIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();

  const makeReq = <T>(exec: () => T) => {
    const req: {
      result?: T;
      error?: Error;
      onsuccess?: () => void;
      onerror?: () => void;
      onupgradeneeded?: () => void;
      onblocked?: () => void;
    } = {};
    queueMicrotask(() => {
      try {
        req.result = exec();
        req.onsuccess?.();
      } catch (err) {
        req.error = err instanceof Error ? err : new Error(String(err));
        req.onerror?.();
      }
    });
    return req;
  };

  const makeDb = (storeMap: Map<string, unknown>) => ({
    objectStoreNames: {
      contains: (name: string) => stores.has(name),
    },
    createObjectStore: (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
    },
    transaction: (storeName: string) => {
      const tx: {
        oncomplete?: () => void;
        onerror?: () => void;
        onabort?: () => void;
        objectStore: (name: string) => {
          put: (value: { slot: string }) => unknown;
          get: (key: string) => unknown;
          delete: (key: string) => unknown;
        };
      } = {
        objectStore: () => {
          const target = stores.get(storeName) ?? storeMap;
          return {
            put: (value: { slot: string }) => {
              target.set(value.slot, value);
              queueMicrotask(() => tx.oncomplete?.());
              return {};
            },
            get: (key: string) => makeReq(() => target.get(key)),
            delete: (key: string) => {
              target.delete(key);
              queueMicrotask(() => tx.oncomplete?.());
              return {};
            },
          };
        },
      };
      return tx;
    },
    close: () => {},
  });

  (globalThis as Record<string, unknown>).indexedDB = {
    open: () => {
      const req: {
        result?: ReturnType<typeof makeDb>;
        onsuccess?: () => void;
        onerror?: () => void;
        onupgradeneeded?: () => void;
        onblocked?: () => void;
      } = {};
      queueMicrotask(() => {
        if (!stores.has('glb_models')) {
          stores.set('glb_models', new Map());
        }
        const db = makeDb(stores.get('glb_models')!);
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

test('IndexedDB binary GLB persistence stores, loads, and clears ArrayBuffers cleanly', async () => {
  installMockIndexedDb();

  // Confirm empty on fresh launch / APK install
  assert.equal(await loadGlbModel(ACTIVE_CHARACTER_IDB_SLOT), null);
  assert.equal(await loadSavedCharacterGlbRecord(), null);

  // Store minimal valid GLB header (magic 'glTF', version 2, length 16)
  const sample = new Uint8Array(24);
  new DataView(sample.buffer).setUint32(0, 0x46546c67, true);
  new DataView(sample.buffer).setUint32(4, 2, true);
  new DataView(sample.buffer).setUint32(8, 24, true);
  sample[12] = 42;

  await storeGlbModel(ACTIVE_CHARACTER_IDB_SLOT, sample.buffer, {
    filename: 'custom_mandalorian.glb',
    name: 'Custom Mandalorian',
  });

  const loaded = await loadGlbModel(ACTIVE_CHARACTER_IDB_SLOT);
  assert.ok(loaded instanceof ArrayBuffer);
  assert.equal(loaded.byteLength, 24);
  assert.equal(new Uint8Array(loaded)[12], 42);

  const rec = await loadSavedCharacterGlbRecord();
  assert.ok(rec);
  assert.equal(rec.meta.filename, 'custom_mandalorian.glb');

  await clearGlbModel(ACTIVE_CHARACTER_IDB_SLOT);
  assert.equal(await loadGlbModel(ACTIVE_CHARACTER_IDB_SLOT), null);

  await storeGlbModel('player', sample.buffer);
  await clearSavedCharacterGlb();
  assert.equal(await loadSavedCharacterGlbRecord(), null);
});

test('Permanent Stormtrooper & Cantina defaults are present in bundled manifest', () => {
  assert.equal(
    DEFAULT_BUNDLED_MANIFEST.slots.player?.assetId,
    DEFAULT_PLAYER_GLB_ASSET_ID
  );
  assert.ok(PERMANENT_DEFAULT_STORMTROOPER_URL.endsWith('.glb'));
  assert.ok(PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS.includes('./models/stormtrooper.glb'));

  const cantinaAsset = DEFAULT_BUNDLED_MANIFEST.assets.find(
    (a) => a.id === DEFAULT_CANTINA_GLB_ASSET_ID
  );
  assert.ok(cantinaAsset);
  assert.equal(cantinaAsset.category, 'building');
  assert.equal(cantinaAsset.url, './models/mos_eisley_cantina_star_wars.glb');

  const manifest = loadGlbManifest();
  const cantinaPlacement = manifest.placements.find(
    (p) => p.id === DEFAULT_CANTINA_PLACEMENT_ID
  );
  assert.ok(cantinaPlacement);
  assert.equal(cantinaPlacement.zone, 'cantina');
  assert.equal(cantinaPlacement.hidden, false);
  assert.equal(PERMANENT_DEFAULT_CANTINA_URL, './models/mos_eisley_cantina_star_wars.glb');
  assert.ok(PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS.includes(PERMANENT_DEFAULT_CANTINA_URL));
  assert.equal(isCantinaShellReplacementPlacement(cantinaPlacement), true);
  assert.equal(isCantinaShellReplacementPlacement({ ...cantinaPlacement, hidden: true }), false);
  assert.equal(isCantinaShellReplacementPlacement({ ...cantinaPlacement, zone: 'spaceport' }), false);

  assert.equal(PERMANENT_DEFAULT_BLASTER_URL, './models/star_wars_blaster_e-11_free.glb');
  assert.ok(PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS.includes(PERMANENT_DEFAULT_BLASTER_URL));
  assert.equal(
    PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
    './models/mos_eisley_buildings_props.glb'
  );
  assert.ok(
    PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS.includes(
      PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL
    )
  );
  assert.equal(
    resolveModelUrl('./models/ue4_storm_trooper_rigged__game_ready.glb'),
    './models/ue4_storm_trooper_rigged__game_ready.glb'
  );
  assert.equal(
    resolveModelUrl('https://example.com/model.glb'),
    'https://example.com/model.glb'
  );
});
