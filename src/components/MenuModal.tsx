import React, { useEffect, useState } from 'react';
import { CLASS_ORDER, PLAYER_CLASSES, getClassDef, type ClassId } from '../game/classes';
import {
  normalizeRoomCode,
  type RemotePlayerState,
} from '../game/multiplayerProtocol';
import type { ConnectionStatus, MpHostMode } from '../game/multiplayerClient';
import type { CloudAccountSummary } from '../game/firebaseClient';
import { useModalTouchScroll } from './modalTouchScroll';

interface InventoryEntry {
  id: string;
  qty: number;
}

interface ItemMeta {
  id: string;
  name: string;
  category: 'weapon' | 'consumable' | 'quest' | 'gear';
  description: string;
  value: number;
}

export interface MenuModalProps {
  menuTab: 'gear' | 'class' | 'multiplayer';
  onTabChange: (tab: 'gear' | 'class' | 'multiplayer') => void;
  zoneName: string;
  credits: number;
  inventory: InventoryEntry[];
  itemsCatalog: Record<string, ItemMeta>;
  hasSaveFile: boolean;
  saveFeedback: string | null;
  selectedClass: ClassId;
  playerName: string;
  roomCode: string;
  mpStatus: ConnectionStatus;
  mpSelfId: string;
  mpHostId: string;
  mpMode?: MpHostMode;
  mpPlayers: RemotePlayerState[];
  mpFeedback: string | null;
  partyId?: string | null;
  pendingPartyInvite?: { fromId: string; fromName: string } | null;
  zoneNames: Record<string, string>;
  onClose: () => void;
  onUseBacta: () => void;
  onSaveGame: () => void;
  onLoadGame: () => void;
  onResetGame: () => void;
  isFullViewport?: boolean;
  isCssRotatedLandscape?: boolean;
  gamepadConnected?: boolean;
  onExitFullscreen?: () => void;
  onSelectClass: (classId: ClassId) => void;
  onUpdateName: (name: string) => void;
  onJoinRoom: (code: string) => void;
  onCreateNewRoom: () => void;
  onHostRoom?: () => void;
  onInviteToParty?: (targetId: string) => void;
  onRespondPartyInvite?: (fromId: string, accept: boolean) => void;
  onLeaveParty?: () => void;
  onInspectPlayer?: (targetId: string) => void;
  onTradePlayer?: (targetId: string) => void;
  crtEnabled?: boolean;
  onToggleCrt?: () => void;
  xbox360LightingEnabled?: boolean;
  onToggleXbox360Lighting?: () => void;
  muted?: boolean;
  onToggleMute?: () => void;
  musicVolume?: number;
  onChangeMusicVolume?: (vol: number) => void;
  apkMeta?: { available: boolean; filename: string; sizeBytes?: number } | null;
  cloudUser?: CloudAccountSummary | null;
  cloudSyncStatus?: 'idle' | 'loading' | 'saving' | 'synced' | 'offline' | 'error';
  cloudLastSavedAt?: string | null;
  cloudAuthBusy?: boolean;
  cloudAuthError?: string | null;
  isNativeWebView?: boolean;
  localSaveSavedAt?: string | null;
  onExportSaveFile?: () => void;
  onGetSaveCode?: () => string | null;
  onImportSaveRaw?: (raw: string) => boolean;
  currentZone?: string;
  discoveredMosEspa?: boolean;
  onQuickTravel?: (dest: 'spaceport' | 'jundland' | 'mos_espa') => void;
  onOpenTaxi?: () => void;
  onSignInCloud?: () => void;
  onSignOutCloud?: () => void;
}

export function MenuModal({
  menuTab,
  onTabChange,
  zoneName,
  credits,
  inventory,
  itemsCatalog,
  hasSaveFile,
  saveFeedback,
  selectedClass,
  playerName,
  roomCode,
  mpStatus,
  mpSelfId,
  mpHostId: _mpHostId,
  mpMode = 'host',
  mpPlayers,
  mpFeedback,
  partyId = null,
  pendingPartyInvite = null,
  zoneNames,
  onClose,
  onUseBacta,
  onSaveGame,
  onLoadGame,
  onResetGame,
  isFullViewport = false,
  isCssRotatedLandscape = false,
  gamepadConnected = false,
  onExitFullscreen,
  onSelectClass,
  onUpdateName,
  onJoinRoom,
  onCreateNewRoom,
  onHostRoom,
  onInviteToParty,
  onRespondPartyInvite,
  onLeaveParty,
  onInspectPlayer,
  onTradePlayer,
  crtEnabled = false,
  onToggleCrt,
  xbox360LightingEnabled = true,
  onToggleXbox360Lighting,
  muted = false,
  onToggleMute,
  musicVolume = 1,
  onChangeMusicVolume,
  apkMeta = null,
  cloudUser = null,
  cloudSyncStatus = 'offline',
  cloudLastSavedAt = null,
  cloudAuthBusy = false,
  cloudAuthError = null,
  isNativeWebView = false,
  localSaveSavedAt = null,
  onExportSaveFile,
  onGetSaveCode,
  onImportSaveRaw,
  currentZone,
  discoveredMosEspa = false,
  onQuickTravel,
  onOpenTaxi,
  onSignInCloud,
  onSignOutCloud,
}: MenuModalProps) {
  const [joinInput, setJoinInput] = useState('');
  const [nameInput, setNameInput] = useState(playerName);
  const [copiedLabel, setCopiedLabel] = useState<'code' | 'link' | null>(null);
  const [saveCodeOpen, setSaveCodeOpen] = useState(false);
  const [saveCodeValue, setSaveCodeValue] = useState('');
  const [importDraft, setImportDraft] = useState('');
  const scrollTouchProps = useModalTouchScroll(isCssRotatedLandscape);

  useEffect(() => {
    setNameInput(playerName);
  }, [playerName]);

  const activeClass = getClassDef(selectedClass);
  const playerCount = Math.max(1, mpPlayers.length);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedLabel('code');
      window.setTimeout(() => setCopiedLabel(null), 1600);
    } catch {
      setCopiedLabel(null);
    }
  };

  const shareUrl = (() => {
    if (typeof window === 'undefined') return '';
    try {
      const url = new URL(window.location.href);
      if (url.hostname.startsWith('ais-dev-')) {
        url.hostname = url.hostname.replace(/^ais-dev-/, 'ais-pre-');
      }
      url.searchParams.set('room', roomCode);
      return url.toString();
    } catch {
      return '';
    }
  })();
  const isPrivateDevPreview =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl || window.location.href);
      setCopiedLabel('link');
      window.setTimeout(() => setCopiedLabel(null), 1600);
    } catch {
      setCopiedLabel(null);
    }
  };

  const submitJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeRoomCode(joinInput);
    if (!norm) return;
    onJoinRoom(norm);
    setJoinInput('');
  };

  const submitName = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateName(nameInput);
  };

  return (
    <div
      className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Datapad Menu"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-[580px] max-h-full flex flex-col bg-[#160e09] border-2 border-amber-600/80 text-amber-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Pinned Header + Persistent Room Code + Thumb-Sized Resume/Exit */}
        <div className="shrink-0 bg-[#160e09] px-3 sm:px-5 pt-2.5 sm:pt-4 pb-2 border-b border-amber-800/60">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-2.5">
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-amber-300">
                Datapad &amp; Comms
              </h2>
              <p className="text-[10px] sm:text-[11px] text-amber-400/85 font-hud-mono">
                {zoneName} · {credits} CR · {activeClass.shortName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="flex items-center gap-1.5 bg-[#241710] border border-amber-600/70 px-2 py-1">
                <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-amber-300/80 font-hud-mono">
                  Room
                </span>
                <span
                  className="text-xs sm:text-sm font-hud-mono font-bold tracking-[0.14em] text-cyan-300"
                  data-testid="menu-room-code"
                >
                  {roomCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="ml-0.5 px-1.5 py-0.5 bg-amber-800/80 hover:bg-amber-700 text-[10px] font-hud-mono text-amber-100 cursor-pointer"
                  aria-label="Copy room code"
                >
                  {copiedLabel === 'code' ? 'Copied' : 'Copy'}
                </button>
              </div>
              {isFullViewport && onExitFullscreen && (
                <button
                  type="button"
                  onClick={onExitFullscreen}
                  className="min-h-[38px] px-2.5 py-1 bg-amber-900/85 hover:bg-amber-800 border border-amber-500/70 text-[11px] font-hud-mono text-amber-100 cursor-pointer whitespace-nowrap"
                >
                  Exit Full-Screen
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-3.5 py-1 bg-amber-700 hover:bg-amber-600 text-xs font-bold text-white cursor-pointer"
              >
                Resume
              </button>
            </div>
          </div>

          {/* Sub-Tabs */}
          <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Menu sections">
            <button
              type="button"
              role="tab"
              aria-selected={menuTab === 'gear'}
              onClick={() => onTabChange('gear')}
              className={`min-h-[34px] px-2 py-1 text-xs font-bold border cursor-pointer transition-colors ${
                menuTab === 'gear'
                  ? 'bg-amber-700 border-amber-400 text-white'
                  : 'bg-[#21150e] border-amber-800/70 text-amber-200 hover:bg-amber-950/70'
              }`}
            >
              Gear &amp; Save
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={menuTab === 'class'}
              onClick={() => onTabChange('class')}
              className={`min-h-[34px] px-2 py-1 text-xs font-bold border cursor-pointer transition-colors ${
                menuTab === 'class'
                  ? 'bg-amber-700 border-amber-400 text-white'
                  : 'bg-[#21150e] border-amber-800/70 text-amber-200 hover:bg-amber-950/70'
              }`}
            >
              Class ({activeClass.shortName})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={menuTab === 'multiplayer'}
              onClick={() => onTabChange('multiplayer')}
              className={`min-h-[34px] px-2 py-1 text-xs font-bold border cursor-pointer transition-colors ${
                menuTab === 'multiplayer'
                  ? 'bg-cyan-800 border-cyan-400 text-white'
                  : 'bg-[#21150e] border-amber-800/70 text-amber-200 hover:bg-amber-950/70'
              }`}
            >
              Multiplayer ({playerCount})
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div
          className="flex-1 min-h-0 modal-scroll p-3 sm:p-5"
          {...scrollTouchProps}
        >
        {/* TAB 1: GEAR & SAVE */}
        {menuTab === 'gear' && (
          <div>
            <div className="mb-4">
              <div className="text-[11px] uppercase tracking-wider text-amber-400 mb-2 font-bold">
                Carried Gear ({inventory.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {inventory.map((entry) => {
                  const def = itemsCatalog[entry.id];
                  if (!def) return null;
                  return (
                    <div
                      key={entry.id}
                      className="bg-[#21150e] border border-amber-800/60 p-2 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between text-xs font-bold text-amber-200">
                          <span>{def.name}</span>
                          <span className="font-hud-mono text-amber-400">x{entry.qty}</span>
                        </div>
                        <p className="text-[11px] text-amber-100/70 mt-0.5">{def.description}</p>
                      </div>
                      {def.category === 'consumable' && (
                        <button
                          type="button"
                          onClick={onUseBacta}
                          className="mt-1.5 self-start px-2 py-0.5 bg-emerald-800/80 hover:bg-emerald-700 text-[11px] text-emerald-100 cursor-pointer"
                        >
                          Use Stim
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Device Save & Optional Cloud Sync Card */}
            <div className="mb-4 bg-[#1d130d] border border-amber-700/60 p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {cloudUser?.photoURL ? (
                  <img
                    src={cloudUser.photoURL}
                    alt={cloudUser.displayName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 object-cover border border-amber-500/60 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 flex items-center justify-center bg-[#281b12] border border-emerald-600/50 text-[10px] font-bold text-emerald-300 shrink-0">
                    {cloudUser ? cloudUser.displayName.slice(0, 2).toUpperCase() : 'SAV'}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-100 truncate">
                    {cloudUser ? cloudUser.displayName : 'Saved on This Device'}
                  </div>
                  <div className="text-[11px] font-hud-mono text-amber-200/75 truncate">
                    {cloudUser
                      ? `${cloudUser.email} · ${
                          cloudSyncStatus === 'saving'
                            ? 'Saving...'
                            : cloudSyncStatus === 'loading'
                            ? 'Syncing...'
                            : cloudSyncStatus === 'error'
                            ? 'Sync Attention Needed'
                            : cloudLastSavedAt
                            ? `Cloud Synced (${cloudLastSavedAt})`
                            : 'Cloud Connected'
                        }`
                      : localSaveSavedAt
                      ? `Auto-save active · Last saved ${localSaveSavedAt}`
                      : 'Progress auto-saves locally on this device.'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {cloudUser ? (
                  <button
                    type="button"
                    onClick={onSignOutCloud}
                    disabled={cloudAuthBusy}
                    className="min-h-[36px] px-3 bg-[#2a1c13] hover:bg-red-950/70 border border-amber-700/60 text-xs font-semibold text-amber-100 cursor-pointer disabled:opacity-50"
                  >
                    Sign Out
                  </button>
                ) : !isNativeWebView ? (
                  <button
                    type="button"
                    onClick={onSignInCloud}
                    disabled={cloudAuthBusy}
                    className="min-h-[36px] px-3 bg-[#2a1c13] hover:bg-amber-900/60 border border-amber-600/60 text-xs font-semibold text-amber-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {cloudAuthBusy ? 'Signing In...' : 'Cloud Sign-In'}
                  </button>
                ) : null}
              </div>
              {cloudAuthError && !cloudUser && (
                <div
                  role="alert"
                  className="w-full mt-1 px-2.5 py-1.5 bg-red-950/75 border border-red-500/70 text-[11px] font-hud-mono text-red-100 leading-snug break-words"
                >
                  {cloudAuthError}
                </div>
              )}
            </div>

            {onQuickTravel && (
              <div className="mb-4 bg-[#1d130d] border border-teal-700/60 p-3">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="text-[11px] uppercase tracking-wider text-teal-300 font-bold">
                    Quick Travel
                  </div>
                  {onOpenTaxi && (
                    <button
                      type="button"
                      onClick={onOpenTaxi}
                      className="text-[10px] font-hud-mono text-amber-300 hover:text-amber-100 underline cursor-pointer"
                    >
                      Taxi Dispatch
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={currentZone === 'jundland'}
                    onClick={() => onQuickTravel('jundland')}
                    className="min-h-[34px] px-3 bg-amber-700 hover:bg-amber-600 disabled:opacity-45 border border-amber-400/70 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                  >
                    {currentZone === 'jundland' ? 'In Jundland Wastes' : 'Go to Jundland Wastes'}
                  </button>
                  <button
                    type="button"
                    disabled={currentZone === 'spaceport'}
                    onClick={() => onQuickTravel('spaceport')}
                    className="min-h-[34px] px-3 bg-[#2a1c13] hover:bg-teal-950/70 disabled:opacity-45 border border-amber-700/60 text-xs text-amber-100 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {currentZone === 'spaceport' ? 'In Mos Eisley' : 'Mos Eisley Spaceport'}
                  </button>
                  <button
                    type="button"
                    disabled={currentZone === 'mos_espa' || !discoveredMosEspa}
                    onClick={() => onQuickTravel('mos_espa')}
                    className="min-h-[34px] px-3 bg-[#2a1c13] hover:bg-teal-950/70 disabled:opacity-45 border border-amber-700/60 text-xs text-amber-100 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {currentZone === 'mos_espa'
                      ? 'In Mos Espa'
                      : discoveredMosEspa
                      ? 'Mos Espa Arena'
                      : 'Mos Espa (Locked)'}
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-amber-800/60 pt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onSaveGame}
                  className="px-3 py-1.5 bg-amber-700 hover:bg-amber-600 text-xs font-bold text-white cursor-pointer"
                >
                  {cloudUser ? 'Save Device + Cloud' : 'Save to Device'}
                </button>
                <button
                  type="button"
                  onClick={onLoadGame}
                  disabled={!hasSaveFile}
                  className="px-3 py-1.5 bg-[#2a1c13] hover:bg-amber-900/60 disabled:opacity-40 border border-amber-700/60 text-xs text-amber-100 cursor-pointer"
                >
                  {cloudUser ? 'Load Save' : 'Load Save'}
                </button>
                {onExportSaveFile && (
                  <button
                    type="button"
                    onClick={onExportSaveFile}
                    className="px-3 py-1.5 bg-[#2a1c13] hover:bg-amber-900/60 border border-amber-700/60 text-xs text-amber-100 cursor-pointer"
                  >
                    Export File
                  </button>
                )}
                {(onGetSaveCode || onImportSaveRaw) && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !saveCodeOpen;
                      setSaveCodeOpen(next);
                      if (next && onGetSaveCode) {
                        const code = onGetSaveCode() ?? '';
                        setSaveCodeValue(code);
                        if (code && navigator.clipboard?.writeText) {
                          void navigator.clipboard.writeText(code).catch(() => {});
                        }
                      }
                    }}
                    className="px-3 py-1.5 bg-[#2a1c13] hover:bg-amber-900/60 border border-amber-700/60 text-xs text-amber-100 cursor-pointer"
                  >
                    Transfer Code
                  </button>
                )}
                <button
                  type="button"
                  onClick={onResetGame}
                  className="px-3 py-1.5 bg-red-950/70 hover:bg-red-900/80 border border-red-800/60 text-xs text-red-200 cursor-pointer"
                >
                  New Run
                </button>
              </div>
              {saveFeedback && (
                <span className="text-[11px] font-hud-mono text-amber-300">{saveFeedback}</span>
              )}
            </div>

            {saveCodeOpen && (
              <div className="mt-3 p-2.5 bg-[#150d08] border border-amber-700/60 flex flex-col gap-2">
                <div className="text-[10px] font-hud-mono text-amber-300/90">
                  Copy this code (or export file) to move your character between devices, GitHub Pages, and APK:
                </div>
                {saveCodeValue && (
                  <textarea
                    readOnly
                    value={saveCodeValue}
                    rows={2}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full bg-[#0d0805] border border-amber-800/70 p-1.5 text-[10px] font-hud-mono text-amber-100 break-all resize-none"
                  />
                )}
                {onImportSaveRaw && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={importDraft}
                      onChange={(e) => setImportDraft(e.target.value)}
                      placeholder="Paste RIM1:... code or JSON to restore"
                      className="flex-1 min-w-[160px] min-h-[32px] bg-[#0d0805] border border-amber-700/70 px-2 text-[11px] font-hud-mono text-amber-100 placeholder:text-amber-500/50"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (onImportSaveRaw(importDraft)) {
                          setImportDraft('');
                          setSaveCodeOpen(false);
                        }
                      }}
                      className="min-h-[32px] px-3 bg-amber-600 hover:bg-amber-500 text-xs font-bold text-[#150f08] cursor-pointer"
                    >
                      Restore
                    </button>
                    <label className="min-h-[32px] px-2.5 bg-[#2a1c13] hover:bg-amber-900/60 border border-amber-700/60 text-xs text-amber-100 cursor-pointer inline-flex items-center">
                      Import File
                      <input
                        type="file"
                        accept=".json,application/json,text/plain"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string' && onImportSaveRaw(reader.result)) {
                              setSaveCodeOpen(false);
                            }
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {(onToggleCrt || onToggleXbox360Lighting) && (
              <div className="mt-3 border-t border-amber-800/60 pt-3 flex flex-col gap-2.5">
                <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                  Display Settings
                </div>
                {onToggleXbox360Lighting && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-amber-100">Golden Hour Lighting</div>
                      <p className="text-[11px] text-amber-100/70">
                        Warm natural sunlight, rust-sand bounce, gentle haze, and soft shadows with no halos.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleXbox360Lighting}
                      aria-pressed={xbox360LightingEnabled}
                      className={`px-3 py-1.5 text-xs font-bold border cursor-pointer transition-colors ${
                        xbox360LightingEnabled
                          ? 'bg-amber-700 border-amber-400 text-white'
                          : 'bg-[#2a1c13] hover:bg-amber-900/60 border-amber-700/60 text-amber-100'
                      }`}
                    >
                      Golden Hour: {xbox360LightingEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                )}
                {onToggleCrt && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-amber-100">CRT Filter</div>
                      <p className="text-[11px] text-amber-100/70">
                        Off by default for crisp native output with sand haze.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleCrt}
                      aria-pressed={crtEnabled}
                      className={`px-3 py-1.5 text-xs font-bold border cursor-pointer transition-colors ${
                        crtEnabled
                          ? 'bg-amber-700 border-amber-400 text-white'
                          : 'bg-[#2a1c13] hover:bg-amber-900/60 border-amber-700/60 text-amber-100'
                      }`}
                    >
                      CRT Filter: {crtEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {(onToggleMute || onChangeMusicVolume) && (
              <div className="mt-3 border-t border-amber-800/60 pt-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                    Audio Options
                  </div>
                  {onToggleMute && (
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-pressed={!muted}
                      className={`px-3 py-1 text-xs font-bold border cursor-pointer transition-colors ${
                        !muted
                          ? 'bg-amber-700 border-amber-400 text-white'
                          : 'bg-[#2a1c13] hover:bg-amber-900/60 border-amber-700/60 text-amber-100'
                      }`}
                    >
                      Audio: {muted ? 'OFF' : 'ON'}
                    </button>
                  )}
                </div>
                {onChangeMusicVolume && (
                  <label className="flex flex-col gap-1 text-xs text-amber-100/90">
                    <span className="flex items-center justify-between">
                      <span>Music Volume</span>
                      <span className="font-mono text-amber-300">{Math.round(musicVolume * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(musicVolume * 100)}
                      onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </label>
                )}
              </div>
            )}

            {apkMeta?.available && (
              <div className="mt-3 border-t border-amber-800/60 pt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-amber-200/80">
                  Android / Retroid Pocket 5 Build
                  {typeof apkMeta.sizeBytes === 'number' && apkMeta.sizeBytes > 0
                    ? ` (${(apkMeta.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`
                    : ''}
                </span>
                <a
                  href={`./${apkMeta.filename}`}
                  download={apkMeta.filename}
                  className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/70 text-xs font-bold text-white cursor-pointer"
                >
                  Download Android APK
                </a>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PLAYABLE CLASSES */}
        {menuTab === 'class' && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-amber-200/80">
              Switching class updates your armor rig, blaster bolt color, health, energy, and speed immediately.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CLASS_ORDER.map((cid) => {
                const cls = PLAYER_CLASSES[cid];
                const isSelected = cid === selectedClass;
                return (
                  <button
                    key={cid}
                    type="button"
                    data-gp-selected={isSelected ? 'true' : undefined}
                    onClick={() => onSelectClass(cid)}
                    className={`text-left p-2.5 border transition-colors cursor-pointer ${
                      isSelected
                        ? `${cls.badgeBgCss} shadow-md`
                        : 'bg-[#21150e] border-amber-800/60 hover:border-amber-500/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-amber-100'}`}>
                        {cls.name}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/60"
                        style={{ backgroundColor: cls.boltColorCss }}
                        aria-hidden="true"
                      />
                    </div>
                    <div className={`text-[10px] font-hud-mono mt-0.5 ${cls.accentCss}`}>
                      {cls.tagline} · {cls.weaponLabel}
                    </div>
                    <p className="text-[11px] text-amber-100/75 mt-1 leading-snug">
                      {cls.description}
                    </p>
                    <div className="mt-2 grid grid-cols-4 gap-1 text-[10px] font-hud-mono text-amber-200/90 bg-black/35 px-1.5 py-1">
                      <span>HP {cls.baseMaxHp}</span>
                      <span>EN {cls.baseMaxEnergy}</span>
                      <span>DMG {cls.blasterDamage}</span>
                      <span>SPD {Math.round(cls.speedMultiplier * 100)}%</span>
                    </div>
                    <div className="mt-1.5 text-[10px] font-hud-mono font-bold uppercase tracking-wider text-amber-300">
                      {isSelected ? 'Active Loadout' : 'Equip Class'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: MULTIPLAYER & ROOM CODE */}
        {menuTab === 'multiplayer' && (
          <div className="space-y-3">
            {/* Share / Room Code Banner */}
            <div className="bg-[#1f140d] border border-cyan-700/70 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300/85">
                      Your Active Room Code
                    </span>
                    <span className="px-1.5 py-0.5 bg-emerald-950/90 border border-emerald-500/70 text-[9px] font-hud-mono font-bold text-emerald-300">
                      {mpMode === 'host'
                        ? 'HOST · P2P SERVER'
                        : mpMode === 'client'
                        ? 'JOINED HOST · P2P'
                        : 'SOLO · OFFLINE'}
                    </span>
                  </div>
                  <div className="text-xl font-hud-mono font-bold tracking-[0.22em] text-cyan-200 mt-0.5">
                    {roomCode}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-[36px] px-2.5 py-1.5 bg-cyan-800 hover:bg-cyan-700 border border-cyan-400/70 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {copiedLabel === 'code' ? 'Copied Code' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="min-h-[36px] px-2.5 py-1.5 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/70 text-[11px] font-bold text-amber-100 cursor-pointer"
                  >
                    {copiedLabel === 'link' ? 'Copied Share Link' : 'Copy Invite Link'}
                  </button>
                  <button
                    type="button"
                    onClick={onCreateNewRoom}
                    className="min-h-[36px] px-2.5 py-1.5 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/70 text-[11px] text-amber-200 cursor-pointer"
                  >
                    New Room
                  </button>
                  {mpMode !== 'host' && onHostRoom && (
                    <button
                      type="button"
                      onClick={onHostRoom}
                      className="min-h-[36px] px-2.5 py-1.5 bg-amber-700 hover:bg-amber-600 border border-amber-400/70 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Host Room {roomCode}
                    </button>
                  )}
                </div>
              </div>
              {isPrivateDevPreview && shareUrl && (
                <div className="text-[10px] font-hud-mono text-amber-200/90 bg-[#2a1a10] border border-amber-600/50 px-2 py-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Direct P2P Host-as-Server active — friends on GitHub Pages, Preview, or APK can join using your room code while you keep the game open.
                  </span>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-0.5 bg-cyan-800 hover:bg-cyan-700 text-white font-bold shrink-0"
                  >
                    Open Invite Link
                  </a>
                </div>
              )}
            </div>

            {/* Join Room by Code + Display Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <form onSubmit={submitJoin} className="bg-[#21150e] border border-amber-800/60 p-2.5">
                <label
                  htmlFor="join-room-code-input"
                  className="block text-[10px] font-hud-mono uppercase tracking-wider text-amber-300 mb-1"
                >
                  Join Friend&apos;s Room
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="join-room-code-input"
                    type="text"
                    value={joinInput}
                    onChange={(e) => setJoinInput(normalizeRoomCode(e.target.value))}
                    placeholder="CODE (e.g. MK49TX)"
                    maxLength={8}
                    className="flex-1 min-w-0 bg-[#120b07] border border-amber-700/70 px-2 py-1 text-xs font-hud-mono uppercase tracking-wider text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Join
                  </button>
                </div>
              </form>

              <form onSubmit={submitName} className="bg-[#21150e] border border-amber-800/60 p-2.5">
                <label
                  htmlFor="player-callsign-input"
                  className="block text-[10px] font-hud-mono uppercase tracking-wider text-amber-300 mb-1"
                >
                  Your Callsign
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="player-callsign-input"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value.slice(0, 16))}
                    placeholder="Callsign"
                    maxLength={16}
                    className="flex-1 min-w-0 bg-[#120b07] border border-amber-700/70 px-2 py-1 text-xs text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 bg-[#2a1c13] hover:bg-amber-900/70 border border-amber-600/70 text-xs font-bold text-amber-100 cursor-pointer"
                  >
                    Set
                  </button>
                </div>
              </form>
            </div>

            {pendingPartyInvite && (
              <div className="bg-[#281834] border border-purple-400 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-purple-100">
                  Party invite from <strong className="text-white">{pendingPartyInvite.fromName}</strong> (share mission credit)
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRespondPartyInvite?.(pendingPartyInvite.fromId, true)}
                    className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondPartyInvite?.(pendingPartyInvite.fromId, false)}
                    className="px-2.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/70 text-amber-100 cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {mpFeedback && (
              <div className="text-[11px] font-hud-mono text-cyan-200 bg-[#13191c] border border-cyan-800/60 px-2.5 py-1.5">
                {mpFeedback}
              </div>
            )}

            {/* Connected Crew List */}
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                    Squad in Room ({playerCount})
                  </span>
                  {partyId && (
                    <button
                      type="button"
                      onClick={onLeaveParty}
                      className="text-[9px] font-hud-mono px-1.5 py-0.5 bg-purple-900/80 hover:bg-purple-800 border border-purple-400/70 text-purple-100 cursor-pointer"
                    >
                      Leave Party
                    </button>
                  )}
                </div>
                <span className="text-[10px] font-hud-mono text-amber-200/75 uppercase">
                  {mpStatus}
                </span>
              </div>
              <div className="space-y-1.5">
                {mpPlayers.length === 0 ? (
                  <div className="bg-[#21150e] border border-amber-800/50 px-3 py-2 text-xs text-amber-200/80">
                    Waiting to sync with dedicated server room {roomCode}...
                  </div>
                ) : (
                  mpPlayers.map((p) => {
                    const cls = getClassDef(p.classId);
                    const isMe = p.id === mpSelfId;
                    const inMyParty = Boolean(partyId && p.partyId === partyId);
                    return (
                      <div
                        key={p.id}
                        className="bg-[#21150e] border border-amber-800/60 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cls.boltColorCss }}
                            aria-hidden="true"
                          />
                          <span className="font-bold text-amber-100 truncate">
                            {p.name}
                            {isMe ? ' (You)' : ''}
                          </span>
                          {inMyParty && (
                            <span className="text-[9px] font-hud-mono px-1 py-0.5 bg-purple-900/80 border border-purple-400/70 text-purple-100">
                              PARTY
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[10px] font-hud-mono text-amber-300/90">
                          <span className={cls.accentCss}>{cls.shortName}</span>
                          <span className="text-amber-200/70 hidden sm:inline">
                            {zoneNames[p.zone] ?? p.zone}
                          </span>
                          <span className="text-emerald-300">
                            {p.hp}/{p.maxHp}
                          </span>
                          {!isMe && onInspectPlayer && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectPlayer(p.id);
                              }}
                              className="px-2 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-600/70 text-[10px] text-amber-100 font-bold cursor-pointer"
                            >
                              Inspect
                            </button>
                          )}
                          {!isMe && onTradePlayer && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onTradePlayer(p.id);
                              }}
                              className="px-2 py-1 bg-amber-600 hover:bg-amber-500 border border-amber-300/70 text-[10px] text-[#140d07] font-bold cursor-pointer"
                            >
                              Trade
                            </button>
                          )}
                          {!isMe && !inMyParty && onInviteToParty && (
                            <button
                              type="button"
                              onClick={() => onInviteToParty(p.id)}
                              className="px-2 py-1 bg-purple-700 hover:bg-purple-600 border border-purple-300/70 text-[10px] text-white font-bold cursor-pointer"
                            >
                              Invite
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
        </div>
        {gamepadConnected && (
          <div className="shrink-0 px-3 sm:px-5 py-1.5 border-t border-amber-800/60 bg-[#100a06] text-[10px] font-hud-mono text-amber-300/85 text-center">
            D-Pad / L-Stick Navigate · R-Stick Scroll · LB/RB Tabs · A Select · B Close
          </div>
        )}
      </div>
    </div>
  );
}
