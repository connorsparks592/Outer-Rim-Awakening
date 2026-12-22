import React, { useMemo } from 'react';
import { ITEMS, getMaxTradeableQty } from '../game/items';
import type { TradeItemEntry, TradeSessionDTO } from '../game/socialTypes';

export interface TradeModalProps {
  session: TradeSessionDTO;
  selfId: string;
  myCredits: number;
  myInventory: { id: string; qty: number }[];
  onUpdateOffer: (tradeId: string, credits: number, items: TradeItemEntry[]) => void;
  onSetLocked: (tradeId: string, locked: boolean) => void;
  onConfirm: (tradeId: string) => void;
  onCancel: (tradeId: string) => void;
}

export function TradeModal({
  session,
  selfId,
  myCredits,
  myInventory,
  onUpdateOffer,
  onSetLocked,
  onConfirm,
  onCancel,
}: TradeModalProps) {
  const isSideA = session.a.playerId === selfId;
  const myOffer = isSideA ? session.a : session.b;
  const partnerOffer = isSideA ? session.b : session.a;

  const tradeableOwned = useMemo(() => {
    return myInventory
      .map((entry) => ({
        id: entry.id,
        def: ITEMS[entry.id],
        maxTradeable: getMaxTradeableQty(entry.id, entry.qty),
      }))
      .filter((row) => row.def && row.maxTradeable > 0);
  }, [myInventory]);

  const offeredQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    myOffer.items.forEach((i) => map.set(i.id, i.qty));
    return map;
  }, [myOffer.items]);

  const setItemQty = (itemId: string, nextQty: number) => {
    const clamped = Math.max(0, nextQty);
    const nextItems: TradeItemEntry[] = [];
    let found = false;
    for (const item of myOffer.items) {
      if (item.id === itemId) {
        found = true;
        if (clamped > 0) nextItems.push({ id: itemId, qty: clamped });
      } else {
        nextItems.push(item);
      }
    }
    if (!found && clamped > 0) {
      nextItems.push({ id: itemId, qty: clamped });
    }
    onUpdateOffer(session.tradeId, myOffer.credits, nextItems);
  };

  const setCreditsOffer = (nextCredits: number) => {
    const clamped = Math.max(0, Math.min(myCredits, Math.round(nextCredits)));
    onUpdateOffer(session.tradeId, clamped, myOffer.items);
  };

  const bothLocked = myOffer.locked && partnerOffer.locked;
  const totalOffered =
    myOffer.credits +
    partnerOffer.credits +
    myOffer.items.length +
    partnerOffer.items.length;

  const statusText = (locked: boolean, confirmed: boolean) => {
    if (confirmed) return 'Confirmed';
    if (locked) return 'Locked';
    return 'Unlocked';
  };

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label={`Trade with ${partnerOffer.playerName}`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-[660px] max-h-full flex flex-col bg-[#140d09]/98 border border-amber-600/85 text-amber-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-amber-800/60 bg-[#0e0906]">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-amber-100">
              Trade Escrow · {partnerOffer.playerName}
            </h2>
            <p className="text-[11px] font-hud-mono text-amber-300/75">
              Editing either offer unlocks both trays. Lock both sides before confirming.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCancel(session.tradeId)}
            className="min-h-[38px] px-3 bg-[#241710] hover:bg-red-950/75 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
          {/* LEFT: YOUR OFFER */}
          <div className="bg-[#1b120c] border border-amber-700/65 p-3 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-amber-800/50">
                <span className="text-xs font-bold text-amber-100">
                  Your Offer ({myOffer.playerName})
                </span>
                <span
                  className={`text-[10px] font-hud-mono font-bold uppercase ${
                    myOffer.confirmed
                      ? 'text-emerald-300'
                      : myOffer.locked
                      ? 'text-sky-300'
                      : 'text-amber-300'
                  }`}
                >
                  {statusText(myOffer.locked, myOffer.confirmed)}
                </span>
              </div>

              {/* Credits Stepper */}
              <div className="mb-3">
                <div className="flex items-center justify-between text-[11px] font-hud-mono text-amber-200/80 mb-1">
                  <span>Credits Offered</span>
                  <span className="tabular-nums">Owned: {myCredits} CR</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={myCredits}
                    value={myOffer.credits}
                    onChange={(e) => setCreditsOffer(Number(e.target.value) || 0)}
                    aria-label="Credits to offer"
                    className="w-24 min-h-[36px] bg-[#100906] border border-amber-700/70 px-2 text-xs font-hud-mono tabular-nums text-amber-100 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setCreditsOffer(myOffer.credits + 10)}
                    disabled={myCredits <= myOffer.credits}
                    className="min-h-[36px] px-2 bg-[#281b12] hover:bg-amber-900/60 disabled:opacity-40 border border-amber-700/60 text-[11px] font-hud-mono text-amber-100 cursor-pointer"
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreditsOffer(myOffer.credits + 50)}
                    disabled={myCredits <= myOffer.credits}
                    className="min-h-[36px] px-2 bg-[#281b12] hover:bg-amber-900/60 disabled:opacity-40 border border-amber-700/60 text-[11px] font-hud-mono text-amber-100 cursor-pointer"
                  >
                    +50
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreditsOffer(0)}
                    disabled={myOffer.credits === 0}
                    className="min-h-[36px] px-2 bg-[#281b12] hover:bg-amber-900/60 disabled:opacity-40 border border-amber-700/60 text-[11px] font-hud-mono text-amber-200 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Tradeable Inventory Rows */}
              <div className="text-[11px] font-hud-mono text-amber-200/80 mb-1.5">
                Tradeable Items ({tradeableOwned.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {tradeableOwned.length === 0 ? (
                  <div className="text-xs text-amber-300/65 py-3 text-center border border-amber-800/40 bg-[#140d09]">
                    No tradeable gear or stims in pack.
                  </div>
                ) : (
                  tradeableOwned.map((row) => {
                    const offered = offeredQtyMap.get(row.id) ?? 0;
                    return (
                      <div
                        key={row.id}
                        className="flex items-center justify-between gap-2 bg-[#140d09] border border-amber-800/50 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-amber-100 truncate">
                            {row.def.name}
                          </div>
                          <div className="text-[10px] font-hud-mono text-amber-300/75 tabular-nums">
                            Available: {row.maxTradeable} · Offering: {offered}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={offered <= 0}
                            onClick={() => setItemQty(row.id, offered - 1)}
                            className="w-8 h-8 bg-[#241710] hover:bg-amber-900/60 disabled:opacity-35 border border-amber-700/60 text-xs font-bold text-amber-100 cursor-pointer"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            disabled={offered >= row.maxTradeable}
                            onClick={() => setItemQty(row.id, offered + 1)}
                            className="w-8 h-8 bg-[#241710] hover:bg-amber-900/60 disabled:opacity-35 border border-amber-700/60 text-xs font-bold text-amber-100 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: PARTNER OFFER */}
          <div className="bg-[#1b120c] border border-amber-700/65 p-3 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-amber-800/50">
                <span className="text-xs font-bold text-amber-100">
                  {partnerOffer.playerName}&apos;s Offer
                </span>
                <span
                  className={`text-[10px] font-hud-mono font-bold uppercase ${
                    partnerOffer.confirmed
                      ? 'text-emerald-300'
                      : partnerOffer.locked
                      ? 'text-sky-300'
                      : 'text-amber-300'
                  }`}
                >
                  {statusText(partnerOffer.locked, partnerOffer.confirmed)}
                </span>
              </div>

              <div className="bg-[#140d09] border border-amber-800/50 px-3 py-2 mb-3 flex items-center justify-between">
                <span className="text-xs text-amber-200/80">Credits</span>
                <span className="text-sm font-hud-mono font-bold text-amber-300 tabular-nums">
                  {partnerOffer.credits} CR
                </span>
              </div>

              <div className="text-[11px] font-hud-mono text-amber-200/80 mb-1.5">
                Offered Gear ({partnerOffer.items.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {partnerOffer.items.length === 0 ? (
                  <div className="text-xs text-amber-300/65 py-3 text-center border border-amber-800/40 bg-[#140d09]">
                    No items offered yet.
                  </div>
                ) : (
                  partnerOffer.items.map((entry) => {
                    const def = ITEMS[entry.id];
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 bg-[#140d09] border border-amber-800/50 px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-amber-100 truncate">
                            {def ? def.name : entry.id}
                          </div>
                          {def && (
                            <div className="text-[10px] text-amber-200/70 truncate">
                              {def.description}
                            </div>
                          )}
                        </div>
                        <span className="text-xs font-hud-mono font-bold text-emerald-300 tabular-nums shrink-0">
                          x{entry.qty}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="shrink-0 px-4 py-3 border-t border-amber-800/60 bg-[#0e0906] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-hud-mono text-amber-200/80">
            {bothLocked
              ? myOffer.confirmed
                ? `Confirmed — waiting for ${partnerOffer.playerName} to confirm.`
                : 'Both offers locked. Click Confirm Trade to complete swap.'
              : 'Lock your offer once you are satisfied.'}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => onSetLocked(session.tradeId, !myOffer.locked)}
              className={`min-h-[40px] px-4 text-xs font-bold border cursor-pointer whitespace-nowrap ${
                myOffer.locked
                  ? 'bg-sky-800 hover:bg-sky-700 border-sky-400 text-white'
                  : 'bg-[#281b12] hover:bg-amber-900/60 border-amber-600/80 text-amber-100'
              }`}
            >
              {myOffer.locked ? 'Unlock Offer' : 'Lock Offer'}
            </button>
            <button
              type="button"
              disabled={!bothLocked || myOffer.confirmed || totalOffered === 0}
              onClick={() => onConfirm(session.tradeId)}
              className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 border border-emerald-300/75 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {myOffer.confirmed ? 'Confirmed...' : 'Confirm Trade'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
