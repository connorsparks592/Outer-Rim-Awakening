import React from 'react';

export interface JawaBarterItem {
  id: string;
  name: string;
  description: string;
  creditCost: number;
  scrapCost: number;
  type: 'bacta' | 'boost_upgrade' | 'speed_upgrade' | 'radar_upgrade' | 'scrap_sell';
  value: number;
}

export const JAWA_CATALOG: JawaBarterItem[] = [
  {
    id: 'jawa_bacta_pack',
    name: 'Restored Bacta Vial Trio',
    description: 'Cleaned and pressurized military bacta injectors recovered from desert wrecks. (+3 Bacta)',
    creditCost: 45,
    scrapCost: 2,
    type: 'bacta',
    value: 3,
  },
  {
    id: 'jawa_boost_tuner',
    name: 'Salvaged Repulsor Overcharger',
    description: 'Bypasses the safety governor on your speeder thruster matrix for longer turbo burn. (+25% Boost Duration)',
    creditCost: 85,
    scrapCost: 3,
    type: 'boost_upgrade',
    value: 1,
  },
  {
    id: 'jawa_speed_injector',
    name: 'Swoop Ion Bypass Relay',
    description: 'Polished turbine injectors yielding higher top cruising velocity across dunes. (+12% Max Speed)',
    creditCost: 110,
    scrapCost: 4,
    type: 'speed_upgrade',
    value: 1,
  },
  {
    id: 'jawa_radar_booster',
    name: 'Sandcrawler Long-Range Transponder',
    description: 'Modulates radar sweeps to highlight distant crashed escape pods, crates, and outposts. (+40m Radar Range)',
    creditCost: 70,
    scrapCost: 3,
    type: 'radar_upgrade',
    value: 1,
  },
  {
    id: 'jawa_scrap_sell',
    name: 'Exchange Salvaged Scrap Metal',
    description: 'Jawas eagerly trade fresh Republic Credits for any refined scrap salvaged from droids or wrecks. (Sell 1 Scrap -> +25 CR)',
    creditCost: 0,
    scrapCost: 1,
    type: 'scrap_sell',
    value: 25,
  },
];

export interface JawaShopModalProps {
  credits: number;
  scrapCount: number;
  bactaCount: number;
  hasBoostUpgrade: boolean;
  hasSpeedUpgrade: boolean;
  hasRadarUpgrade: boolean;
  onBuyWithCredits: (item: JawaBarterItem) => void;
  onBarterWithScrap: (item: JawaBarterItem) => void;
  onClose: () => void;
}

export const JawaTradeModal: React.FC<JawaShopModalProps> = ({
  credits,
  scrapCount,
  bactaCount,
  hasBoostUpgrade,
  hasSpeedUpgrade,
  hasRadarUpgrade,
  onBuyWithCredits,
  onBarterWithScrap,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 select-none">
      <div className="relative w-full max-w-xl rounded-xl border-2 border-amber-500/60 bg-stone-950 p-6 shadow-2xl text-amber-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-500/30 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/50 bg-amber-950/40 text-lg font-bold text-amber-400">
              JW
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-wide text-amber-400">
                Sandcrawler Salvage Depot
              </h2>
              <p className="text-xs text-amber-200/70">
                Clan Hetnik Jawas · Scrap Barter &amp; Speed Parts · Dune Sea
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-stone-900 text-amber-300 hover:bg-amber-900/40 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Currency Bar */}
        <div className="my-4 flex items-center justify-between rounded-lg border border-amber-500/20 bg-stone-900/80 px-4 py-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-amber-400 font-semibold">Credits:</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {credits.toLocaleString()} CR
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-amber-400 font-semibold">Salvaged Scrap:</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {scrapCount} Units
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-amber-400 font-semibold">Bacta Stims:</span>
            <span className="font-mono text-cyan-300 font-bold tabular-nums">
              {bactaCount}
            </span>
          </div>
        </div>

        {/* Utini Greeting Banner */}
        <div className="mb-4 rounded-lg border border-amber-600/30 bg-amber-950/20 px-3 py-2 text-xs text-amber-300/90 italic">
          &ldquo;Utinni! Good metal, bright sparks! You bring speeder scrap, Clan Hetnik trade good parts, yes!&rdquo;
        </div>

        {/* Catalog List */}
        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
          {JAWA_CATALOG.map((item) => {
            const isOwned =
              (item.type === 'boost_upgrade' && hasBoostUpgrade) ||
              (item.type === 'speed_upgrade' && hasSpeedUpgrade) ||
              (item.type === 'radar_upgrade' && hasRadarUpgrade);

            const canAffordCredits = item.creditCost > 0 && credits >= item.creditCost;
            const canAffordScrap = scrapCount >= item.scrapCost;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-amber-500/25 bg-stone-900/60 p-3 hover:border-amber-400/50 transition-colors"
              >
                <div className="flex-1 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-300 text-sm">{item.name}</span>
                    {isOwned && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        INSTALLED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-400 mt-0.5">{item.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOwned ? (
                    <span className="text-xs font-semibold text-emerald-400 px-3 py-1.5 border border-emerald-500/30 rounded bg-emerald-950/20">
                      Equipped
                    </span>
                  ) : item.type === 'scrap_sell' ? (
                    <button
                      onClick={() => onBarterWithScrap(item)}
                      disabled={!canAffordScrap}
                      className="px-3 py-1.5 text-xs font-bold rounded border border-emerald-500/60 bg-emerald-900/40 text-emerald-300 hover:bg-emerald-800/60 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                    >
                      Sell 1 Scrap (+25 CR)
                    </button>
                  ) : (
                    <>
                      {item.creditCost > 0 && (
                        <button
                          onClick={() => onBuyWithCredits(item)}
                          disabled={!canAffordCredits}
                          className="px-3 py-1.5 text-xs font-bold rounded border border-amber-500/60 bg-amber-900/30 text-amber-200 hover:bg-amber-800/50 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                        >
                          {item.creditCost} CR
                        </button>
                      )}
                      {item.scrapCost > 0 && (
                        <button
                          onClick={() => onBarterWithScrap(item)}
                          disabled={!canAffordScrap}
                          className="px-3 py-1.5 text-xs font-bold rounded border border-amber-600/60 bg-stone-800 text-amber-300 hover:bg-amber-950/60 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                        >
                          {item.scrapCost} Scrap
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-amber-500/20 flex items-center justify-between text-xs text-stone-400">
          <span>Tip: Destroy droids or loot desert caches to gather Salvaged Scrap.</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold rounded border border-amber-500/40 bg-stone-900 text-amber-300 hover:bg-stone-800 transition-colors"
          >
            Leave Depot
          </button>
        </div>
      </div>
    </div>
  );
};
