import React from 'react';

export interface IOSFullscreenModalProps {
  open: boolean;
  onClose: () => void;
}

export function IOSFullscreenModal({ open, onClose }: IOSFullscreenModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 safe-modal-inset pointer-events-auto"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-[460px] bg-[#140d09]/98 border-2 border-amber-600/90 text-amber-50 p-5 shadow-2xl flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-amber-800/70 pb-3">
          <div>
            <div className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-400">
              Apple iOS Safari Navigation
            </div>
            <h2 className="text-base font-bold text-amber-100">Full-Screen on iPhone</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs font-hud-mono bg-[#241710] border border-amber-700/60 text-amber-200 hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Explanation */}
        <p className="text-xs text-amber-200/80 leading-relaxed">
          Apple does not allow web pages to hide Safari&apos;s search bar and tabs automatically. Use one of these two quick methods for a true borderless experience:
        </p>

        {/* Method 1: Add to Home Screen (Recommended) */}
        <div className="bg-[#1b120c] border border-amber-600/70 p-3 rounded flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-300">Method 1: Add to Home Screen</span>
            <span className="text-[9px] font-hud-mono bg-emerald-950 text-emerald-300 border border-emerald-600/60 px-1.5 py-0.5 rounded">
              Recommended (100% Borderless)
            </span>
          </div>
          <p className="text-[11px] text-amber-200/75 leading-relaxed">
            1. Tap Safari&apos;s <strong className="text-white">Share</strong> button (the square with arrow <span className="font-mono text-cyan-300">⎋ / [↑]</span>).<br />
            2. Scroll down and tap <strong className="text-white">&ldquo;Add to Home Screen&rdquo;</strong>.<br />
            3. Launch from your home screen — <strong className="text-emerald-300">tabs and search bar are completely removed</strong>!
          </p>
        </div>

        {/* Method 2: Hide Toolbar inside Safari */}
        <div className="bg-[#18110b] border border-amber-800/60 p-3 rounded flex flex-col gap-1.5">
          <span className="text-xs font-bold text-cyan-300">Method 2: In-Browser Toolbar Collapse</span>
          <p className="text-[11px] text-amber-200/75 leading-relaxed">
            In Safari&apos;s address bar, tap the <strong className="text-white">&ldquo;aA&rdquo;</strong> icon on the left &rarr; tap <strong className="text-white">&ldquo;Hide Toolbar&rdquo;</strong>.
          </p>
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 text-xs font-bold uppercase tracking-wider text-white border border-amber-400 cursor-pointer transition-colors shadow-lg"
        >
          Got It, Let&apos;s Play!
        </button>
      </div>
    </div>
  );
}
