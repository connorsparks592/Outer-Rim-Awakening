import React, { useState } from 'react';
import {
  HOUSING_PLOTS,
  HOUSE_ITEMS,
  HOUSE_ITEM_MAP,
  JUKEBOX_TRACKS,
  type HouseItemCategory,
  type HousingPlotId,
  type JukeboxTrackId,
  type PlayerHousingState,
  type PublishedHouseLayout,
} from '../game/playerHousing';
import type { ItemDef } from '../game/items';

export interface HomesteadDoorModalProps {
  open: boolean;
  doorPlotId: HousingPlotId;
  housing: PlayerHousingState;
  credits: number;
  friendHouses: PublishedHouseLayout[];
  onClaimOrEnter: (plotId: HousingPlotId) => void;
  onRelocate: (plotId: HousingPlotId) => void;
  onVisitFriend: (ownerId: string) => void;
  onToggleOpen: () => void;
  onClose: () => void;
}

export function HomesteadDoorModal({
  open,
  doorPlotId,
  housing,
  credits,
  friendHouses,
  onClaimOrEnter,
  onRelocate,
  onVisitFriend,
  onToggleOpen,
  onClose,
}: HomesteadDoorModalProps) {
  if (!open) return null;
  const plot = HOUSING_PLOTS[doorPlotId];
  const isMyPlot = housing.claimed && housing.plotId === doorPlotId;
  const canRelocate = housing.claimed && housing.plotId !== doorPlotId;
  const affordRelocate = credits >= plot.relocateCost;

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 safe-modal-inset"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-[440px] bg-[#140d09]/96 border-2 border-amber-600/80 text-amber-50 shadow-2xl p-4">
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-amber-800/60">
          <div>
            <div className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300">
              Tatooine Homestead Deed
            </div>
            <h2 className="text-base font-bold text-amber-100">{plot.name}</h2>
            <p className="text-xs text-amber-200/75 mt-0.5">{plot.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-hud-mono text-amber-300 hover:text-white px-2 py-1 border border-amber-800/60 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          {!housing.claimed ? (
            <button
              type="button"
              onClick={() => onClaimOrEnter(doorPlotId)}
              className="w-full min-h-[42px] bg-amber-600 hover:bg-amber-500 border border-amber-300 text-xs font-bold text-white cursor-pointer"
            >
              Claim Free Starter Homestead & Enter
            </button>
          ) : isMyPlot ? (
            <>
              <button
                type="button"
                onClick={() => onClaimOrEnter(doorPlotId)}
                className="w-full min-h-[42px] bg-amber-600 hover:bg-amber-500 border border-amber-300 text-xs font-bold text-white cursor-pointer"
              >
                Enter My Homestead
              </button>
              <button
                type="button"
                onClick={onToggleOpen}
                className="w-full min-h-[36px] bg-[#21150e] hover:bg-amber-950/70 border border-amber-700/60 text-xs font-hud-mono text-amber-200 flex items-center justify-between px-3 cursor-pointer"
              >
                <span>Room Visiting Access</span>
                <span className={housing.openToRoom ? 'text-emerald-300 font-bold' : 'text-amber-400'}>
                  {housing.openToRoom ? 'OPEN TO ROOM' : 'INVITE ONLY'}
                </span>
              </button>
            </>
          ) : canRelocate ? (
            <>
              <button
                type="button"
                onClick={() => onClaimOrEnter(housing.plotId)}
                className="w-full min-h-[40px] bg-cyan-800 hover:bg-cyan-700 border border-cyan-400/80 text-xs font-bold text-white cursor-pointer"
              >
                Enter My Current Home ({HOUSING_PLOTS[housing.plotId].name})
              </button>
              <button
                type="button"
                disabled={!affordRelocate}
                onClick={() => onRelocate(doorPlotId)}
                className={`w-full min-h-[40px] border text-xs font-bold cursor-pointer ${
                  affordRelocate
                    ? 'bg-amber-700 hover:bg-amber-600 border-amber-400 text-white'
                    : 'bg-[#1c1410] border-amber-900/40 text-amber-400/45 cursor-not-allowed'
                }`}
              >
                Move Homestead Here ({plot.relocateCost} cr · Keeps All Decor)
              </button>
            </>
          ) : null}
        </div>

        {friendHouses.length > 0 && (
          <div className="mt-4 pt-3 border-t border-amber-800/60">
            <div className="text-[10px] font-hud-mono uppercase text-cyan-300 mb-1.5">
              Open Friend Homes in Room ({friendHouses.length})
            </div>
            <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
              {friendHouses.map((fh) => (
                <button
                  key={fh.ownerId}
                  type="button"
                  onClick={() => onVisitFriend(fh.ownerId)}
                  className="w-full px-3 py-2 bg-[#1b120c] hover:bg-cyan-950/60 border border-cyan-700/55 text-xs flex items-center justify-between cursor-pointer"
                >
                  <span className="font-bold text-cyan-100">{fh.ownerName}&apos;s Home</span>
                  <span className="text-[10px] font-hud-mono text-amber-300">
                    {HOUSING_PLOTS[fh.plotId].id === 'spaceport'
                      ? 'Mos Eisley'
                      : HOUSING_PLOTS[fh.plotId].id === 'jundland'
                      ? 'Wastes'
                      : 'Mos Espa'}{' '}
                    · {fh.placedItems.length} items →
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export interface DecorateDockProps {
  open: boolean;
  housing: PlayerHousingState;
  credits: number;
  placingItemId: string | null;
  placingValid: boolean;
  placingMovingUid: string | null;
  placingYawDeg: number;
  selectedPlacedUid: string | null;
  onSelectCatalogItem: (itemId: string) => void;
  onRotate: (deltaRad: number) => void;
  onConfirmPlace: () => void;
  onCancelPlace: () => void;
  onStartMoveSelected: () => void;
  onStoreSelected: () => void;
  onClearSelected: () => void;
  onResetLayout: () => void;
  onToggleOpen: () => void;
  onClose: () => void;
}

const DECOR_TABS: { id: HouseItemCategory; label: string }[] = [
  { id: 'furniture', label: 'Furniture' },
  { id: 'trophies', label: 'Trophies' },
  { id: 'decor', label: 'Decor' },
  { id: 'functional', label: 'Stations' },
];

export function DecorateDock({
  open,
  housing,
  credits,
  placingItemId,
  placingValid,
  placingMovingUid,
  placingYawDeg,
  selectedPlacedUid,
  onSelectCatalogItem,
  onRotate,
  onConfirmPlace,
  onCancelPlace,
  onStartMoveSelected,
  onStoreSelected,
  onClearSelected,
  onResetLayout,
  onToggleOpen,
  onClose,
}: DecorateDockProps) {
  const [tab, setTab] = useState<HouseItemCategory>('furniture');
  if (!open) return null;

  const itemsInTab = HOUSE_ITEMS.filter((it) => it.category === tab);
  const placedCountMap: Record<string, number> = {};
  for (const p of housing.placedItems) {
    placedCountMap[p.itemId] = (placedCountMap[p.itemId] ?? 0) + 1;
  }
  const activePlaced = selectedPlacedUid
    ? housing.placedItems.find((p) => p.uid === selectedPlacedUid) ?? null
    : null;
  const activePlacedDef = activePlaced ? HOUSE_ITEM_MAP[activePlaced.itemId] : null;
  const placingDef = placingItemId ? HOUSE_ITEM_MAP[placingItemId] : null;

  return (
    <div
      className="pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 z-30 w-[96vw] max-w-[820px] bg-[#120c08]/95 border-2 border-amber-600/85 text-amber-50 shadow-2xl"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Active Placement Controls */}
      {placingDef ? (
        <div className="p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-hud-mono uppercase text-cyan-300">
              {placingMovingUid ? 'Moving Placed Item' : 'Placing Live Preview'} · {placingYawDeg}°
            </div>
            <div className="text-xs font-bold text-amber-100 flex items-center gap-2">
              <span>{placingDef.name}</span>
              <span
                className={`text-[10px] font-hud-mono px-1.5 py-0.5 border ${
                  placingValid
                    ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                    : 'bg-red-950/90 border-red-400 text-red-200'
                }`}
              >
                {placingValid ? 'VALID' : 'BLOCKED'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onRotate(-Math.PI / 12)}
              className="min-h-[34px] px-2.5 bg-[#241710] hover:bg-amber-900 border border-amber-700 text-xs font-hud-mono cursor-pointer"
            >
              ↺ Q
            </button>
            <button
              type="button"
              onClick={() => onRotate(Math.PI / 12)}
              className="min-h-[34px] px-2.5 bg-[#241710] hover:bg-amber-900 border border-amber-700 text-xs font-hud-mono cursor-pointer"
            >
              E ↻
            </button>
            <button
              type="button"
              disabled={!placingValid}
              onClick={onConfirmPlace}
              className={`min-h-[34px] px-3 border text-xs font-bold cursor-pointer ${
                placingValid
                  ? 'bg-emerald-700 hover:bg-emerald-600 border-emerald-300 text-white'
                  : 'bg-[#1c1410] border-amber-900/40 text-amber-300/40 cursor-not-allowed'
              }`}
            >
              Place (Space)
            </button>
            <button
              type="button"
              onClick={onCancelPlace}
              className="min-h-[34px] px-2.5 bg-[#2c1914] hover:bg-red-900 border border-red-700/70 text-xs font-hud-mono text-red-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="p-2 flex flex-col gap-2">
          {/* Top Bar: Tabs + Access + Close */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-amber-900/65">
            <div className="flex flex-wrap gap-1">
              {DECOR_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-2.5 py-1 text-[10px] font-hud-mono border cursor-pointer ${
                    tab === t.id
                      ? 'bg-amber-700 border-amber-300 text-white font-bold'
                      : 'bg-[#1e130c] border-amber-800/60 text-amber-200/80 hover:bg-amber-950/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-hud-mono text-amber-300">{credits} cr</span>
              <button
                type="button"
                onClick={onToggleOpen}
                className="px-2 py-1 text-[10px] font-hud-mono bg-[#1d140e] border border-amber-700/60 text-amber-100 cursor-pointer"
              >
                {housing.openToRoom ? 'Room: Open' : 'Room: Private'}
              </button>
              <button
                type="button"
                onClick={onResetLayout}
                title="Store all placed items back in house inventory"
                className="px-2 py-1 text-[10px] font-hud-mono bg-[#261510] hover:bg-red-950 border border-red-800/65 text-red-200 cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 text-[10px] font-bold bg-amber-700 hover:bg-amber-600 text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>

          {/* Selected Already-Placed Item Bar */}
          {activePlacedDef && (
            <div className="px-2 py-1.5 bg-[#1b242a] border border-cyan-500/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-cyan-100">Selected: {activePlacedDef.name}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onStartMoveSelected}
                  className="px-2.5 py-1 bg-cyan-800 hover:bg-cyan-700 border border-cyan-400/70 text-[10px] font-bold text-white cursor-pointer"
                >
                  Move / Rotate
                </button>
                <button
                  type="button"
                  onClick={onStoreSelected}
                  className="px-2.5 py-1 bg-amber-800 hover:bg-amber-700 border border-amber-400/70 text-[10px] font-bold text-white cursor-pointer"
                >
                  Store
                </button>
                <button
                  type="button"
                  onClick={onClearSelected}
                  className="px-2 py-1 text-[10px] font-hud-mono text-cyan-200 hover:text-white cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* Horizontal Item Catalog Strip */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {itemsInTab.map((it) => {
              const owned = housing.ownedItems[it.id] ?? 0;
              const placed = placedCountMap[it.id] ?? 0;
              const available = Math.max(0, owned - placed);
              const canBuy = credits >= it.cost;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelectCatalogItem(it.id)}
                  disabled={available === 0 && !canBuy}
                  className={`shrink-0 w-[142px] text-left p-2 border flex flex-col gap-1 transition-colors cursor-pointer ${
                    available > 0
                      ? 'bg-[#1f1812] hover:bg-emerald-950/60 border-emerald-500/70'
                      : canBuy
                      ? 'bg-[#1c120b] hover:bg-amber-950/70 border-amber-700/60'
                      : 'bg-[#120b07] border-amber-900/35 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: it.accentColor }}
                    />
                    <span className="text-[9px] font-hud-mono text-amber-200/85">
                      {available > 0 ? `${available} stored` : `${it.cost} cr`}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-amber-100 leading-tight truncate">
                    {it.name}
                  </div>
                  <div className="text-[9px] text-amber-200/65 leading-tight line-clamp-2">
                    {available > 0 ? 'Tap to place' : 'Buy & place'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export interface StashVaultModalProps {
  open: boolean;
  credits: number;
  inventory: { id: string; qty: number }[];
  stashCredits: number;
  stashItems: { id: string; qty: number }[];
  itemsCatalog: Record<string, ItemDef>;
  onDepositCredits: (amt: number) => void;
  onWithdrawCredits: (amt: number) => void;
  onDepositItem: (itemId: string) => void;
  onWithdrawItem: (itemId: string) => void;
  onClose: () => void;
}

export function StashVaultModal({
  open,
  credits,
  inventory,
  stashCredits,
  stashItems,
  itemsCatalog,
  onDepositCredits,
  onWithdrawCredits,
  onDepositItem,
  onWithdrawItem,
  onClose,
}: StashVaultModalProps) {
  if (!open) return null;
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 safe-modal-inset"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-[540px] max-h-[82vh] flex flex-col bg-[#140d09]/97 border-2 border-amber-600/85 text-amber-50 p-4 shadow-2xl">
        <div className="flex items-center justify-between pb-2 border-b border-amber-800/60">
          <div>
            <div className="text-[10px] font-hud-mono uppercase text-amber-400">Personal Vault</div>
            <h2 className="text-sm font-bold text-amber-100">Homestead Stash Chest</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-hud-mono text-amber-200 px-2.5 py-1 border border-amber-700 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Credits Vault Strip */}
        <div className="mt-3 p-2.5 bg-[#1b120c] border border-amber-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-amber-200/75">Carried:</span>{' '}
            <span className="font-bold text-amber-300">{credits} cr</span>
            <span className="mx-2 text-amber-700">|</span>
            <span className="text-amber-200/75">Vault:</span>{' '}
            <span className="font-bold text-emerald-300">{stashCredits} cr</span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={credits < 50}
              onClick={() => onDepositCredits(50)}
              className="px-2 py-1 bg-amber-800 disabled:opacity-40 border border-amber-500/70 text-[10px] font-hud-mono cursor-pointer"
            >
              +50 cr
            </button>
            <button
              type="button"
              disabled={stashCredits < 50}
              onClick={() => onWithdrawCredits(50)}
              className="px-2 py-1 bg-emerald-800 disabled:opacity-40 border border-emerald-500/70 text-[10px] font-hud-mono cursor-pointer"
            >
              Take 50
            </button>
          </div>
        </div>

        {/* Two Columns: Backpack vs Stash */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 min-h-0 flex-1 overflow-y-auto">
          <div className="bg-[#19100a] border border-amber-900/60 p-2">
            <div className="text-[10px] font-hud-mono uppercase text-amber-300 mb-1.5">
              Backpack (Tap to Store)
            </div>
            <div className="flex flex-col gap-1">
              {inventory.length === 0 && (
                <div className="text-[11px] text-amber-200/50 py-2">Backpack empty</div>
              )}
              {inventory.map((entry) => {
                const def = itemsCatalog[entry.id];
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onDepositItem(entry.id)}
                    className="w-full px-2 py-1.5 bg-[#241710] hover:bg-amber-900/70 border border-amber-800/55 text-xs flex justify-between cursor-pointer"
                  >
                    <span className="truncate">{def?.name ?? entry.id}</span>
                    <span className="font-hud-mono text-amber-300">×{entry.qty}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#121a16] border border-emerald-900/65 p-2">
            <div className="text-[10px] font-hud-mono uppercase text-emerald-300 mb-1.5">
              Stash Vault (Tap to Take)
            </div>
            <div className="flex flex-col gap-1">
              {stashItems.length === 0 && (
                <div className="text-[11px] text-emerald-200/50 py-2">Vault empty</div>
              )}
              {stashItems.map((entry) => {
                const def = itemsCatalog[entry.id];
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onWithdrawItem(entry.id)}
                    className="w-full px-2 py-1.5 bg-[#192821] hover:bg-emerald-900/70 border border-emerald-700/55 text-xs flex justify-between cursor-pointer"
                  >
                    <span className="truncate">{def?.name ?? entry.id}</span>
                    <span className="font-hud-mono text-emerald-300">×{entry.qty}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface JukeboxModalProps {
  open: boolean;
  currentTrack: JukeboxTrackId;
  onSelectTrack: (track: JukeboxTrackId) => void;
  onClose: () => void;
}

export function JukeboxModal({ open, currentTrack, onSelectTrack, onClose }: JukeboxModalProps) {
  if (!open) return null;
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 safe-modal-inset"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-[380px] bg-[#140d09]/96 border-2 border-cyan-500/80 text-amber-50 p-4 shadow-2xl">
        <div className="flex items-center justify-between pb-2 border-b border-cyan-900/70">
          <div>
            <div className="text-[10px] font-hud-mono uppercase text-cyan-300">Outer Rim Audio</div>
            <h2 className="text-sm font-bold text-amber-100">Homestead Jukebox</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-hud-mono text-cyan-200 px-2 py-1 border border-cyan-700/60 cursor-pointer"
          >
            Close
          </button>
        </div>
        <div className="mt-3 flex flex-col gap-1.5">
          {JUKEBOX_TRACKS.map((tr) => {
            const active = tr.id === currentTrack;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => onSelectTrack(tr.id)}
                className={`w-full px-3 py-2 border text-left cursor-pointer ${
                  active
                    ? 'bg-cyan-900/70 border-cyan-300 text-white'
                    : 'bg-[#1b120c] hover:bg-cyan-950/50 border-amber-800/55 text-amber-100'
                }`}
              >
                <div className="text-xs font-bold flex justify-between">
                  <span>{tr.label}</span>
                  {active && <span className="text-[10px] font-hud-mono text-cyan-200">PLAYING</span>}
                </div>
                <div className="text-[10px] text-amber-200/70">{tr.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
