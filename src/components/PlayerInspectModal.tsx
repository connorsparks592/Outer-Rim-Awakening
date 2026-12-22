import React from 'react';
import { getClassDef } from '../game/classes';
import { DROID_TYPES } from '../game/droids';
import type { RemotePlayerState } from '../game/multiplayerProtocol';

export interface PlayerInspectModalProps {
  target: RemotePlayerState;
  zoneName: string;
  myPartyId: string | null;
  onOfferTrade: (targetId: string) => void;
  onInviteParty: (targetId: string) => void;
  onWaveAtPlayer: () => void;
  onClose: () => void;
}

export function PlayerInspectModal({
  target,
  zoneName,
  myPartyId,
  onOfferTrade,
  onInviteParty,
  onWaveAtPlayer,
  onClose,
}: PlayerInspectModalProps) {
  const cls = getClassDef(target.classId);
  const inMyParty = Boolean(myPartyId && target.partyId === myPartyId);
  const droidName = target.companion ? DROID_TYPES[target.companion.type]?.name ?? 'Companion Droid' : 'None';

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${target.name}`}
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-[420px] bg-[#140d09]/96 border border-amber-600/80 p-4 text-amber-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-amber-800/60">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-amber-100 truncate">{target.name}</h2>
            <p className="text-[11px] font-hud-mono text-amber-300/80 truncate">
              {cls.name} · {zoneName}
              {inMyParty ? ' · In Your Party' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 py-3 text-xs">
          <div className="bg-[#1c130d] border border-amber-800/50 p-2.5">
            <div className="text-[10px] font-hud-mono text-amber-400/85 uppercase">Vitality</div>
            <div className="text-sm font-hud-mono font-bold text-emerald-300 tabular-nums mt-0.5">
              {target.hp} / {target.maxHp} HP
            </div>
          </div>
          <div className="bg-[#1c130d] border border-amber-800/50 p-2.5">
            <div className="text-[10px] font-hud-mono text-amber-400/85 uppercase">Armament</div>
            <div className="text-xs font-semibold text-amber-100 truncate mt-1">
              {cls.weaponLabel}
            </div>
          </div>
          <div className="bg-[#1c130d] border border-amber-800/50 p-2.5">
            <div className="text-[10px] font-hud-mono text-amber-400/85 uppercase">Companion</div>
            <div className="text-xs font-semibold text-amber-100 truncate mt-1">
              {droidName}
            </div>
          </div>
          <div className="bg-[#1c130d] border border-amber-800/50 p-2.5">
            <div className="text-[10px] font-hud-mono text-amber-400/85 uppercase">Standing</div>
            <div className="text-xs font-semibold text-amber-100 truncate mt-1">
              {(target.questStage ?? 0) >= 3 ? 'Bounty Veteran' : 'Outer Rim Spacer'}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-amber-800/60 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOfferTrade(target.id)}
            className="flex-1 min-h-[40px] px-3 bg-amber-600 hover:bg-amber-500 border border-amber-300/70 text-xs font-bold text-[#140d07] cursor-pointer whitespace-nowrap"
          >
            Offer Trade
          </button>
          {!inMyParty && (
            <button
              type="button"
              onClick={() => onInviteParty(target.id)}
              className="min-h-[40px] px-3 bg-purple-700 hover:bg-purple-600 border border-purple-400/70 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              Invite Party
            </button>
          )}
          <button
            type="button"
            onClick={onWaveAtPlayer}
            className="min-h-[40px] px-3 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-semibold text-amber-100 cursor-pointer whitespace-nowrap"
          >
            Wave
          </button>
        </div>
      </div>
    </div>
  );
}
