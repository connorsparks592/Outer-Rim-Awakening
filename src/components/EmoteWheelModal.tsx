import React, { useEffect } from 'react';
import { EMOTE_DEFS, EMOTE_ORDER, type EmoteId } from '../game/socialTypes';

export interface EmoteWheelModalProps {
  onSelectEmote: (emoteId: EmoteId) => void;
  onClose: () => void;
}

export function EmoteWheelModal({ onSelectEmote, onClose }: EmoteWheelModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.code === 'KeyB') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const match = EMOTE_ORDER.find((id) => EMOTE_DEFS[id].hotkey === e.key);
      if (match) {
        e.preventDefault();
        e.stopPropagation();
        onSelectEmote(match);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onSelectEmote, onClose]);

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Emote Wheel"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-[400px] bg-[#140d09]/96 border border-amber-600/80 p-4 text-amber-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-amber-800/60">
          <div>
            <h2 className="text-sm font-bold text-amber-200">Character Emotes</h2>
            <p className="text-[11px] font-hud-mono text-amber-300/75">
              Press [1-5] or choose an action
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {EMOTE_ORDER.map((id) => {
            const def = EMOTE_DEFS[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectEmote(id)}
                className={`min-h-[44px] px-3 py-2 bg-[#1e130d] hover:bg-amber-900/60 border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${def.accentCss}`}
              >
                <span className="text-xs font-bold text-amber-100">{def.label}</span>
                <span className="text-[11px] font-hud-mono text-amber-300/85">[{def.hotkey}]</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
