import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { HOUSE_ITEMS, HOUSE_ITEM_MAP, HouseItemDef, buildHouseItemMesh, PlayerHousingState } from '../game/playerHousing';
import { STORE_CATALOGS, getItemRarity, RARITY_COLORS } from '../game/decorCatalog';
import { createProceduralTextures } from '../game/textures';

export interface FurnitureStoreModalProps {
  open: boolean;
  storeId: 'spaceport' | 'jundland' | 'mos_espa';
  credits: number;
  housing: PlayerHousingState;
  onBuyItem: (itemId: string, cost: number) => void;
  onClose: () => void;
}

const STORE_TITLES: Record<string, { name: string; subtitle: string }> = {
  spaceport: { name: 'Eisley Emporium', subtitle: 'Cantina booths, bar counters & spacer lounges' },
  jundland: { name: 'Scavenger Post', subtitle: 'Rugged trophies, campfires & krayt relics' },
  mos_espa: { name: 'Espa Bazaar', subtitle: 'Holo-tables, droid bays, flora & luxury decor' },
};

export function FurnitureStoreModal({
  open,
  storeId,
  credits,
  housing,
  onBuyItem,
  onClose,
}: FurnitureStoreModalProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>(
    STORE_CATALOGS[storeId]?.[0]?.itemId || 'stool_pair'
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync default selection when store changes
  useEffect(() => {
    const first = STORE_CATALOGS[storeId]?.[0]?.itemId;
    if (first) setSelectedItemId(first);
  }, [storeId]);

  // 3D Preview Canvas Render loop
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const width = canvas.clientWidth || 280;
    const height = canvas.clientHeight || 240;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 2.2, 4.6);
    camera.lookAt(0, 0.7, 0);

    const ambient = new THREE.AmbientLight(0xfff0d4, 1.8);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffe2b5, 2.5);
    dir.position.set(4, 6, 4);
    scene.add(dir);
    const fill = new THREE.DirectionalLight(0x38bdf8, 1.2);
    fill.position.set(-4, 2, -3);
    scene.add(fill);

    const textures = createProceduralTextures(2);
    const itemGroup = new THREE.Group();
    const mesh = buildHouseItemMesh(selectedItemId, textures);
    itemGroup.add(mesh);
    scene.add(itemGroup);

    let rafId = 0;
    const animate = () => {
      itemGroup.rotation.y += 0.012;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.dispose();
    };
  }, [open, selectedItemId]);

  if (!open) return null;

  const catalogEntries = STORE_CATALOGS[storeId] || [];
  const selectedDef = HOUSE_ITEM_MAP[selectedItemId] || HOUSE_ITEMS[0];
  const rarity = getItemRarity(selectedItemId);
  const rarityStyle = RARITY_COLORS[rarity];
  const ownedCount = housing.ownedItems[selectedItemId] ?? 0;
  const canAfford = credits >= selectedDef.cost;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 safe-modal-inset"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-[94vw] max-w-[880px] h-[84vh] max-h-[620px] bg-[#140d09]/98 border-2 border-amber-600/90 text-amber-50 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#1b120c] border-b border-amber-800/70 flex items-center justify-between shrink-0">
          <div>
            <div className="text-[10px] font-hud-mono uppercase tracking-widest text-cyan-400">
              Outer Rim Furniture Bazaar
            </div>
            <h2 className="text-lg font-bold text-amber-100">{STORE_TITLES[storeId]?.name}</h2>
            <p className="text-xs text-amber-200/70">{STORE_TITLES[storeId]?.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 bg-[#241710] border border-amber-600/60 text-xs font-hud-mono font-bold text-amber-300">
              {credits} cr
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-amber-700 hover:bg-amber-600 text-xs font-bold text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Skyrim-Style Split View */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0">
          {/* Left: Item Catalog List */}
          <div className="md:col-span-7 p-3.5 flex flex-col gap-1.5 overflow-y-auto border-r border-amber-900/60 bg-[#120a06]/90">
            <div className="text-[10px] font-hud-mono uppercase text-amber-400/80 mb-1">
              Catalog Stock ({catalogEntries.length} Items)
            </div>
            {catalogEntries.map((entry) => {
              const def = HOUSE_ITEM_MAP[entry.itemId];
              if (!def) return null;
              const isSelected = entry.itemId === selectedItemId;
              const rStyle = RARITY_COLORS[entry.rarity];
              const owned = housing.ownedItems[entry.itemId] ?? 0;

              return (
                <button
                  key={entry.itemId}
                  type="button"
                  onClick={() => setSelectedItemId(entry.itemId)}
                  className={`w-full text-left p-2.5 border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-amber-950/80 border-amber-400 shadow-lg'
                      : 'bg-[#18100a] hover:bg-[#20150e] border-amber-900/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: def.accentColor }}
                    />
                    <div className="truncate">
                      <div className="text-xs font-bold text-amber-100 truncate">{def.name}</div>
                      <div className="text-[10px] font-hud-mono flex items-center gap-2 mt-0.5">
                        <span className={rStyle.text}>{rStyle.label}</span>
                        {owned > 0 && <span className="text-cyan-300">· Owned: {owned}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-hud-mono font-bold text-amber-300 shrink-0">
                    {def.cost} cr
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: 3D Preview + Details & Buy */}
          <div className="md:col-span-5 p-4 flex flex-col justify-between bg-[#160f0a] overflow-y-auto">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-hud-mono uppercase px-2 py-0.5 border ${rarityStyle.bg} ${rarityStyle.border} ${rarityStyle.text}`}>
                  {rarityStyle.label} Decor
                </span>
                <span className="text-xs font-hud-mono text-amber-300">
                  Owned in Stash: <strong className="text-white">{ownedCount}</strong>
                </span>
              </div>

              <h3 className="text-base font-bold text-amber-100">{selectedDef.name}</h3>
              <p className="text-xs text-amber-200/80 leading-relaxed">{selectedDef.description}</p>

              {/* 3D Preview Canvas */}
              <div className="relative w-full h-[200px] bg-[#0c0806] border border-amber-900/70 rounded flex items-center justify-center overflow-hidden">
                <canvas ref={canvasRef} className="w-full h-full cursor-grab" />
                <div className="absolute bottom-1.5 right-2 text-[9px] font-hud-mono text-amber-400/60 pointer-events-none">
                  Live 3D Render
                </div>
              </div>
            </div>

            {/* Purchase Action */}
            <div className="mt-4 pt-3 border-t border-amber-900/60 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-hud-mono text-amber-300/80">Price</div>
                <div className="text-sm font-bold text-amber-100 font-hud-mono">{selectedDef.cost} cr</div>
              </div>
              <button
                type="button"
                disabled={!canAfford}
                onClick={() => onBuyItem(selectedDef.id, selectedDef.cost)}
                className={`px-5 py-2.5 border text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  canAfford
                    ? 'bg-amber-600 hover:bg-amber-500 border-amber-300 text-white shadow-md'
                    : 'bg-[#1c1410] border-amber-900/40 text-amber-400/45 cursor-not-allowed'
                }`}
              >
                {canAfford ? 'Purchase Item' : 'Need Credits'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
