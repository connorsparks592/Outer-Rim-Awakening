import React, { useMemo, useRef, useState } from 'react';
import {
  encodeExternalClipRef,
  GLB_CHARACTER_SLOT_LABELS,
  type CanonicalModelSlot,
  type GlbAssetMeta,
  type GlbCategory,
  type GlbCharacterSlot,
  type GlbClipRole,
  type GlbManifest,
  type GlbSlotAssignment,
  type GlbZonePlacement,
  type PermanentDiskStatus,
} from '../game/glbStore';

export interface ModelUploadWireTarget {
  slot: GlbCharacterSlot;
  role: GlbClipRole | 'auto';
}

export interface ModelManagerModalProps {
  open: boolean;
  onClose: () => void;
  currentZone: string;
  currentZoneLabel: string;
  assets: GlbAssetMeta[];
  manifest: GlbManifest;
  uploading: boolean;
  uploadStatus?: string | null;
  errorText: string | null;
  onUploadFile: (files: File | File[], category: GlbCategory, wireTarget?: ModelUploadWireTarget) => void;
  onChangeAssetCategory: (assetId: string, category: GlbCategory) => void;
  onDeleteAsset: (assetId: string) => void;
  onUpdateSlot: (slot: GlbCharacterSlot, assignment: GlbSlotAssignment | null) => void;
  onPlaceInCurrentZone: (assetId: string) => void;
  onUpdatePlacement: (id: string, patch: Partial<GlbZonePlacement>) => void;
  onDuplicatePlacement: (id: string) => void;
  onDeletePlacement: (id: string) => void;
  onSnapPlacementToGround: (id: string) => void;
  customCharacterName?: string | null;
  onResetCharacterToDefault?: () => void;
  diskStatus?: PermanentDiskStatus | null;
  onUploadCanonical?: (files: File | File[], slot: CanonicalModelSlot) => void;
}

const CLIP_ROLES: Array<{ key: GlbClipRole; label: string }> = [
  { key: 'idle', label: 'Idle' },
  { key: 'aim', label: 'Aim (Idle)' },
  { key: 'walk', label: 'Walk Forward' },
  { key: 'walk_left', label: 'Walk Left' },
  { key: 'walk_right', label: 'Walk Right' },
  { key: 'walk_back', label: 'Walk / Run Back' },
  { key: 'run', label: 'Sprint Forward' },
  { key: 'run_left', label: 'Sprint Left' },
  { key: 'run_right', label: 'Sprint Right' },
  { key: 'crouch_idle', label: 'Crouch Idle' },
  { key: 'crouch_aim', label: 'Crouch Aim' },
  { key: 'crouch_walk', label: 'Crouch Walk' },
  { key: 'jump', label: 'Jump Loop' },
  { key: 'death', label: 'Death / Downed' },
  { key: 'fire', label: 'Firing Recoil' },
  { key: 'start_run', label: 'Start Run' },
  { key: 'walk_to_stop', label: 'Walk To Stop' },
  { key: 'aim_to_down', label: 'Aim To Down' },
  { key: 'talk', label: 'Talk / Wave' },
];

const ALL_SLOTS: GlbCharacterSlot[] = [
  'player',
  'npc_bounty_hunter',
  'npc_merchant',
  'npc_dockworker',
  'npc_spacer',
  'npc_guard',
  'npc_droid',
];

function formatBytes(bytes: number): string {
  if (bytes <= 0) return 'Bundled';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ModelManagerModal({
  open,
  onClose,
  currentZone,
  currentZoneLabel,
  assets,
  manifest,
  uploading,
  uploadStatus,
  errorText,
  onUploadFile,
  onChangeAssetCategory,
  onDeleteAsset,
  onUpdateSlot,
  onPlaceInCurrentZone,
  onUpdatePlacement,
  onDuplicatePlacement,
  onDeletePlacement,
  onSnapPlacementToGround,
  customCharacterName,
  onResetCharacterToDefault,
  diskStatus,
  onUploadCanonical,
}: ModelManagerModalProps) {
  const [tab, setTab] = useState<'library' | 'characters' | 'world'>('library');
  const [uploadCategory, setUploadCategory] = useState<GlbCategory>('character');
  const [dragActive, setDragActive] = useState(false);
  const [activeSlot, setActiveSlot] = useState<GlbCharacterSlot>('player');
  const [wireRole, setWireRole] = useState<GlbClipRole | 'auto'>('auto');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const animQuickInputRef = useRef<HTMLInputElement | null>(null);
  const animWireInputRef = useRef<HTMLInputElement | null>(null);
  const playerCanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const blasterCanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const cantinaCanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const mosEisleyPackInputRef = useRef<HTMLInputElement | null>(null);
  const mosEisleyBuildingsInputRef = useRef<HTMLInputElement | null>(null);

  const uniqueAssets = useMemo(() => {
    const seen = new Set<string>();
    return assets.filter((a) => {
      if (!a?.id || seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
  }, [assets]);

  const zonePlacements = useMemo(() => {
    const seen = new Set<string>();
    return manifest.placements.filter((p) => {
      if (!p?.id || p.zone !== currentZone || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [manifest.placements, currentZone]);

  if (!open) return null;

  const propOrBuildingAssets = uniqueAssets.filter(
    (a) => a.category === 'prop' || a.category === 'building'
  );
  const meshCharacterAssets = uniqueAssets.filter(
    (a) => a.category !== 'animation' || a.triangles > 0
  );
  const slotCfg = manifest.slots[activeSlot] ?? null;
  const slotAsset = slotCfg ? uniqueAssets.find((a) => a.id === slotCfg.assetId) ?? null : null;
  const externalAnimAssets = uniqueAssets.filter(
    (a) => a.id !== slotCfg?.assetId && a.clipNames.length > 0
  );

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(Array.from(files), uploadCategory);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleQuickAnimFile = (files: FileList | null, wire?: ModelUploadWireTarget) => {
    if (!files || files.length === 0) return;
    onUploadFile(Array.from(files), 'animation', wire);
    if (animQuickInputRef.current) animQuickInputRef.current.value = '';
    if (animWireInputRef.current) animWireInputRef.current.value = '';
  };

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-2 sm:p-4 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Models and Animations Manager"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[740px] max-h-[88%] flex flex-col bg-[#120b07]/97 border-2 border-amber-600/85 text-amber-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-amber-800/70 bg-[#0d0805]">
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-wide text-amber-300">
              Models &amp; Animations (.glb / .fbx)
            </div>
            <div className="text-[10px] font-hud-mono text-amber-400/75 truncate">
              Custom characters, FBX animations, NPCs &amp; props · Zone: {currentZoneLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs font-hud-mono border border-amber-600/70 bg-[#1e130c] hover:bg-amber-900/60 text-amber-200 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 flex border-b border-amber-800/60 bg-[#160e09]">
          {(
            [
              { id: 'library', label: `Library (${uniqueAssets.length})` },
              { id: 'characters', label: 'Characters & NPCs' },
              { id: 'world', label: `Props & Buildings (${zonePlacements.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2 px-2 text-[11px] sm:text-xs font-bold tracking-wide border-r border-amber-900/50 last:border-r-0 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-amber-700/80 text-white'
                  : 'text-amber-200/80 hover:bg-amber-900/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {uploadStatus && (
            <div className="px-3 py-2 text-xs font-hud-mono bg-cyan-950/80 border border-cyan-500/70 text-cyan-100">
              {uploadStatus}
            </div>
          )}
          {errorText && (
            <div className="px-3 py-2 text-xs bg-red-950/80 border border-red-500/70 text-red-100">
              {errorText}
            </div>
          )}

          {/* TAB 1: LIBRARY */}
          {tab === 'library' && (
            <div className="space-y-3">
              {onUploadCanonical && (
                <div className="p-3 border border-emerald-600/70 bg-[#0d1511]/95 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-200 tracking-wide">
                      Permanent Game Files (public/models/)
                    </div>
                    <div className="text-[10px] font-hud-mono text-emerald-200/75">
                      {diskStatus
                        ? 'Saves straight into repo files for GitHub Pages & APK'
                        : 'Read-only build — upload on Dev App to save permanently'}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        {
                          slot: 'player' as const,
                          label: 'Stormtrooper (Player)',
                          file: 'ue4_storm_trooper_rigged__game_ready.glb',
                          saved: diskStatus?.player ?? null,
                          ref: playerCanonicalInputRef,
                        },
                        {
                          slot: 'blaster' as const,
                          label: 'E-11 Blaster',
                          file: 'star_wars_blaster_e-11_free.glb',
                          saved: diskStatus?.blaster ?? null,
                          ref: blasterCanonicalInputRef,
                        },
                        {
                          slot: 'cantina' as const,
                          label: 'Mos Eisley Cantina',
                          file: 'mos_eisley_cantina_star_wars.glb',
                          saved: diskStatus?.cantina ?? null,
                          ref: cantinaCanonicalInputRef,
                          multiple: false,
                          uploadLabel: 'Upload .glb',
                          replaceLabel: 'Replace .glb',
                        },
                        {
                          slot: 'mos_eisley_pack' as const,
                          label: 'Mos Eisley Market & Props',
                          file:
                            diskStatus?.mosEisleyPackFiles && diskStatus.mosEisleyPackFiles.length > 0
                              ? `${diskStatus.mosEisleyPackFiles.length} saved: ${diskStatus.mosEisleyPackFiles
                                  .slice(0, 2)
                                  .join(', ')}${diskStatus.mosEisleyPackFiles.length > 2 ? '…' : ''}`
                              : 'mos_eisley_buildings_props.glb (or .zip / multiple .glb)',
                          saved: diskStatus ? Boolean(diskStatus.mosEisleyPack) : null,
                          ref: mosEisleyPackInputRef,
                          multiple: true,
                          uploadLabel: 'Upload Pack',
                          replaceLabel: 'Replace Pack',
                        },
                        {
                          slot: 'mos_eisley_buildings' as const,
                          label: 'Mos Eisley Buildings Pack',
                          file:
                            diskStatus?.mosEisleyBuildingsFiles &&
                            diskStatus.mosEisleyBuildingsFiles.length > 0
                              ? `${diskStatus.mosEisleyBuildingsFiles.length} saved: ${diskStatus.mosEisleyBuildingsFiles
                                  .slice(0, 2)
                                  .join(', ')}${
                                  diskStatus.mosEisleyBuildingsFiles.length > 2 ? '…' : ''
                                }`
                              : 'mos_eisley_buildings.glb (or .zip / multiple .glb)',
                          saved: diskStatus ? Boolean(diskStatus.mosEisleyBuildings) : null,
                          ref: mosEisleyBuildingsInputRef,
                          multiple: true,
                          uploadLabel: 'Upload Pack',
                          replaceLabel: 'Replace Pack',
                        },
                      ] as Array<{
                        slot: CanonicalModelSlot;
                        label: string;
                        file: string;
                        saved: boolean | null;
                        ref: React.RefObject<HTMLInputElement | null>;
                        multiple?: boolean;
                        uploadLabel?: string;
                        replaceLabel?: string;
                      }>
                    ).map((row) => (
                      <div
                        key={row.slot}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 border border-emerald-800/60 bg-[#090f0c]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-amber-50 truncate">
                              {row.label}
                            </span>
                            {row.saved === true ? (
                              <span className="text-[10px] font-hud-mono font-bold uppercase px-1.5 py-0.5 bg-emerald-900/90 border border-emerald-400/80 text-emerald-200">
                                SAVED
                              </span>
                            ) : row.saved === false ? (
                              <span className="text-[10px] font-hud-mono font-bold uppercase px-1.5 py-0.5 bg-red-950/90 border border-red-400/80 text-red-200">
                                MISSING
                              </span>
                            ) : (
                              <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-zinc-800 border border-zinc-500/70 text-zinc-200">
                                READ-ONLY
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-hud-mono text-amber-200/55 truncate mt-0.5">
                            {row.file}
                          </div>
                        </div>
                        <input
                          ref={row.ref}
                          type="file"
                          multiple={Boolean(row.multiple)}
                          className="hidden"
                          onChange={(e) => {
                            const selected = e.target.files ? Array.from(e.target.files) : [];
                            if (selected.length > 0) {
                              onUploadCanonical(row.multiple ? selected : selected[0], row.slot);
                            }
                            if (row.ref.current) row.ref.current.value = '';
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => row.ref.current?.click()}
                          className={`shrink-0 px-2.5 py-1.5 text-[11px] font-bold border disabled:opacity-50 cursor-pointer ${
                            row.saved === false
                              ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white'
                              : 'bg-[#172820] hover:bg-emerald-800/80 border-emerald-500/70 text-emerald-100'
                          }`}
                        >
                          {row.saved === true
                            ? row.replaceLabel || 'Replace .glb'
                            : row.uploadLabel || 'Upload .glb'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFiles(e.dataTransfer.files);
                }}
                className={`p-3 sm:p-4 border-2 border-dashed text-center transition-colors ${
                  dragActive
                    ? 'border-amber-300 bg-amber-900/35'
                    : 'border-amber-700/70 bg-[#1a110b]'
                }`}
              >
                <div className="text-xs font-bold text-amber-200 mb-2">
                  Add .glb, .fbx, or .zip animation packs permanently (public/models/)
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as GlbCategory)}
                    className="px-2 py-1.5 text-xs bg-[#0e0906] border border-amber-700/70 text-amber-100"
                  >
                    <option value="character">Category: Character / NPC</option>
                    <option value="animation">Category: Animation Clip / Pack (.fbx/.zip)</option>
                    <option value="prop">Category: Prop / Droid / Vehicle</option>
                    <option value="building">Category: Building / Architecture</option>
                  </select>
                  {/* Omit accept attribute so iOS/Android mobile file pickers allow .fbx and .zip selection */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={(e) => handleFiles(e.target.files)}
                    className="hidden"
                  />
                  <input
                    ref={animQuickInputRef}
                    type="file"
                    multiple
                    onChange={(e) => handleQuickAnimFile(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:opacity-50 border border-amber-300 text-white cursor-pointer"
                  >
                    {uploading ? 'Importing Files...' : 'Choose .glb / .fbx / .zip'}
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => animQuickInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-bold bg-cyan-800 hover:bg-cyan-700 disabled:opacity-50 border border-cyan-400/80 text-cyan-50 cursor-pointer"
                  >
                    Load .fbx / .zip Pack
                  </button>
                  {onResetCharacterToDefault && (
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={onResetCharacterToDefault}
                      className="px-3 py-1.5 text-xs font-bold bg-red-950/90 hover:bg-red-800 disabled:opacity-50 border border-red-400/80 text-red-100 cursor-pointer"
                    >
                      Reset to Default
                    </button>
                  )}
                </div>
                <div className="text-[10px] text-amber-200/75 mt-2">
                  {customCharacterName ? (
                    <span className="text-emerald-300 font-hud-mono">
                      Active IndexedDB Character Override: {customCharacterName} (persists across reloads)
                    </span>
                  ) : (
                    <span>
                      No upload limit · Character .glb uploads save to IndexedDB &amp; swap immediately. Default skin: Stormtrooper.
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-amber-200/60 mt-1">
                  Supports binary/ASCII .fbx, .glb, and .zip animation packs (Mixamo, UE4, Blender). Zips unpack automatically and wire cleanly in Characters &amp; NPCs.
                </div>
              </div>

              {uniqueAssets.length === 0 ? (
                <div className="py-6 text-center text-xs text-amber-200/65 border border-amber-900/50 bg-[#140d09]">
                  No custom models or animations added yet. Tap Choose .glb / .fbx above to get started.
                </div>
              ) : (
                <div className="space-y-2">
                  {uniqueAssets.map((asset) => {
                    const fmtLabel = (asset.format || (asset.filename?.toLowerCase().endsWith('.fbx') ? 'fbx' : 'glb')).toUpperCase();
                    return (
                      <div
                        key={asset.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-amber-800/70 bg-[#18100b]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-amber-100 truncate">
                              {asset.name}
                            </span>
                            <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-cyan-950/80 border border-cyan-600/60 text-cyan-200">
                              {fmtLabel}
                            </span>
                            <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-amber-900/60 border border-amber-700/60 text-amber-200">
                              {asset.category}
                            </span>
                          </div>
                          <div className="text-[10px] font-hud-mono text-amber-300/70 mt-0.5">
                            {formatBytes(asset.sizeBytes)} · {asset.triangles.toLocaleString()} tris ·{' '}
                            {asset.dimensions[0]}×{asset.dimensions[1]}×{asset.dimensions[2]}m ·{' '}
                            {asset.boneNames.length} bones · {asset.clipNames.length} clips
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={asset.category}
                            onChange={(e) =>
                              onChangeAssetCategory(asset.id, e.target.value as GlbCategory)
                            }
                            className="px-1.5 py-1 text-[10px] bg-[#0e0906] border border-amber-700/60 text-amber-100"
                          >
                            <option value="character">Character</option>
                            <option value="animation">Animation</option>
                            <option value="prop">Prop</option>
                            <option value="building">Building</option>
                          </select>
                          {(asset.category === 'prop' || asset.category === 'building') && (
                            <button
                              type="button"
                              onClick={() => {
                                onPlaceInCurrentZone(asset.id);
                                setTab('world');
                              }}
                              className="px-2 py-1 text-[10px] font-bold bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-400/70 text-emerald-50 cursor-pointer"
                            >
                              Place Here
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteAsset(asset.id)}
                            className="px-2 py-1 text-[10px] bg-red-950/80 hover:bg-red-800 border border-red-500/70 text-red-100 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CHARACTERS & NPCS */}
          {tab === 'characters' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {ALL_SLOTS.map((slot) => {
                  const hasCustom = Boolean(manifest.slots[slot]);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setActiveSlot(slot)}
                      className={`px-2 py-1 text-[10px] sm:text-[11px] font-hud-mono border cursor-pointer ${
                        activeSlot === slot
                          ? 'bg-amber-700 border-amber-300 text-white font-bold'
                          : hasCustom
                          ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200'
                          : 'bg-[#1a110b] border-amber-800/60 text-amber-200/85 hover:bg-amber-900/40'
                      }`}
                    >
                      {GLB_CHARACTER_SLOT_LABELS[slot]}
                      {hasCustom ? ' •' : ''}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 border border-amber-800/70 bg-[#18100b] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-200">
                    {GLB_CHARACTER_SLOT_LABELS[activeSlot]}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeSlot === 'player' && onResetCharacterToDefault && (
                      <button
                        type="button"
                        onClick={onResetCharacterToDefault}
                        className="px-2 py-1 text-[10px] bg-amber-900/80 hover:bg-amber-800 border border-amber-400/70 text-amber-100 cursor-pointer"
                      >
                        Reset to Default
                      </button>
                    )}
                    {slotCfg && (
                      <button
                        type="button"
                        onClick={() => onUpdateSlot(activeSlot, null)}
                        className="px-2 py-1 text-[10px] bg-red-950/80 hover:bg-red-800 border border-red-500/70 text-red-100 cursor-pointer"
                      >
                        Reset to Built-In Rig
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-hud-mono text-amber-300/80 mb-1">
                    Assigned Character Model (.glb / .fbx)
                  </label>
                  <select
                    value={slotCfg?.assetId ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        onUpdateSlot(activeSlot, null);
                      } else {
                        onUpdateSlot(activeSlot, {
                          assetId: val,
                          scale: slotCfg?.scale ?? 1,
                          yOffset: slotCfg?.yOffset ?? 0,
                          yawOffsetDeg: slotCfg?.yawOffsetDeg ?? 0,
                          clipMap: slotCfg?.clipMap ?? {},
                        });
                      }
                    }}
                    className="w-full px-2 py-1.5 text-xs bg-[#0e0906] border border-amber-700/70 text-amber-100"
                  >
                    <option value="">Built-In Procedural Character Rig</option>
                    {meshCharacterAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.category} · {a.clipNames.length} clips)
                      </option>
                    ))}
                  </select>
                </div>

                {slotCfg && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="block text-[10px] font-hud-mono text-amber-200/85">
                        Scale: {slotCfg.scale.toFixed(2)}×
                        <input
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.05}
                          value={slotCfg.scale}
                          onChange={(e) =>
                            onUpdateSlot(activeSlot, {
                              ...slotCfg,
                              scale: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 mt-1"
                        />
                      </label>
                      <label className="block text-[10px] font-hud-mono text-amber-200/85">
                        Ground Offset: {slotCfg.yOffset.toFixed(2)}m
                        <input
                          type="range"
                          min={-0.6}
                          max={0.6}
                          step={0.02}
                          value={slotCfg.yOffset}
                          onChange={(e) =>
                            onUpdateSlot(activeSlot, {
                              ...slotCfg,
                              yOffset: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 mt-1"
                        />
                      </label>
                      <div>
                        <div className="text-[10px] font-hud-mono text-amber-200/85 mb-1">
                          Facing Yaw: {slotCfg.yawOffsetDeg}°
                        </div>
                        <div className="flex gap-1">
                          {[0, 90, 180, 270].map((deg) => (
                            <button
                              key={deg}
                              type="button"
                              onClick={() =>
                                onUpdateSlot(activeSlot, {
                                  ...slotCfg,
                                  yawOffsetDeg: deg,
                                })
                              }
                              className={`flex-1 py-1 text-[10px] border cursor-pointer ${
                                slotCfg.yawOffsetDeg === deg
                                  ? 'bg-amber-600 border-amber-300 text-white'
                                  : 'bg-[#0e0906] border-amber-800/60 text-amber-200'
                              }`}
                            >
                              {deg}°
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-amber-900/60 pt-2.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[10px] font-hud-mono text-amber-300/85">
                          Animation Clip Mapping (embedded or retargeted .fbx)
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={wireRole}
                            onChange={(e) => setWireRole(e.target.value as GlbClipRole | 'auto')}
                            className="px-1.5 py-1 text-[10px] bg-[#0e0906] border border-cyan-700/70 text-cyan-100"
                          >
                            <option value="auto">Target: Auto-Detect</option>
                            {CLIP_ROLES.map((r) => (
                              <option key={r.key} value={r.key}>
                                Target: {r.label}
                              </option>
                            ))}
                          </select>
                          <input
                            ref={animWireInputRef}
                            type="file"
                            multiple
                            onChange={(e) =>
                              handleQuickAnimFile(e.target.files, {
                                slot: activeSlot,
                                role: wireRole,
                              })
                            }
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={() => animWireInputRef.current?.click()}
                            className="px-2.5 py-1 text-[10px] font-bold bg-cyan-800 hover:bg-cyan-700 disabled:opacity-50 border border-cyan-400/80 text-white cursor-pointer"
                          >
                            {uploading ? 'Loading Pack...' : '+ Upload & Wire .fbx / .zip'}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {CLIP_ROLES.map((r) => (
                          <label
                            key={r.key}
                            className="block text-[10px] font-hud-mono text-amber-200/80"
                          >
                            {r.label}
                            <select
                              value={slotCfg.clipMap[r.key] ?? ''}
                              onChange={(e) =>
                                onUpdateSlot(activeSlot, {
                                  ...slotCfg,
                                  clipMap: {
                                    ...slotCfg.clipMap,
                                    [r.key]: e.target.value || undefined,
                                  },
                                })
                              }
                              className="w-full mt-0.5 px-1.5 py-1 text-[10px] bg-[#0e0906] border border-amber-800/70 text-amber-100"
                            >
                              <option value="">Auto / Procedural</option>
                              {slotAsset && slotAsset.clipNames.length > 0 && (
                                <optgroup label="Embedded Clips">
                                  {slotAsset.clipNames.map((cn) => (
                                    <option key={cn} value={cn}>
                                      {cn}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {externalAnimAssets.length > 0 && (
                                <optgroup label="Uploaded .fbx / External Animations">
                                  {externalAnimAssets.flatMap((ext) =>
                                    ext.clipNames.map((cn, idx) => (
                                      <option
                                        key={`${ext.id}::${cn}::${idx}`}
                                        value={encodeExternalClipRef(ext.id, cn)}
                                      >
                                        {ext.name} ({cn})
                                      </option>
                                    ))
                                  )}
                                </optgroup>
                              )}
                            </select>
                          </label>
                        ))}
                      </div>
                      {(!slotAsset || slotAsset.clipNames.length === 0) &&
                        externalAnimAssets.length === 0 && (
                          <div className="text-[10px] text-amber-200/65">
                            No embedded or .fbx clips assigned yet — procedural humanoid animation runs automatically until you load an .fbx file.
                          </div>
                        )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PROPS & BUILDINGS */}
          {tab === 'world' && (
            <div className="space-y-3">
              <div className="p-2.5 border border-amber-800/70 bg-[#18100b] space-y-2">
                <div className="text-xs font-bold text-amber-200">
                  Spawn Prop / Building in {currentZoneLabel}
                </div>
                {propOrBuildingAssets.length === 0 ? (
                  <div className="text-[11px] text-amber-200/65">
                    Upload a model tagged as <strong>Prop</strong> or <strong>Building</strong> in the Library tab to place it here.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {propOrBuildingAssets.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onPlaceInCurrentZone(a.id)}
                        className="px-2.5 py-1.5 text-[11px] font-bold bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-400/70 text-emerald-50 cursor-pointer"
                      >
                        + {a.name} ({a.category})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {zonePlacements.length === 0 ? (
                <div className="py-6 text-center text-xs text-amber-200/65 border border-amber-900/50 bg-[#140d09]">
                  No custom GLB props or buildings placed in {currentZoneLabel} yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {zonePlacements.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 border border-amber-800/70 bg-[#18100b] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-amber-100">{p.label}</span>
                          <span className="ml-2 text-[10px] font-hud-mono text-amber-300/70">
                            ({p.x.toFixed(1)}, {p.y.toFixed(1)}, {p.z.toFixed(1)}) · {p.yawDeg}° ·{' '}
                            {p.scale.toFixed(2)}×
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdatePlacement(p.id, { collidable: !p.collidable })}
                            className={`px-1.5 py-0.5 text-[10px] font-hud-mono border cursor-pointer ${
                              p.collidable
                                ? 'bg-amber-700/80 border-amber-400 text-white'
                                : 'bg-[#0e0906] border-amber-800/70 text-amber-200/75'
                            }`}
                          >
                            Collide: {p.collidable ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdatePlacement(p.id, { hidden: !p.hidden })}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-amber-700/60 bg-[#0e0906] text-amber-200 cursor-pointer"
                          >
                            {p.hidden ? 'Show' : 'Hide'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSnapPlacementToGround(p.id)}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-sky-600/70 bg-sky-950/70 text-sky-200 cursor-pointer"
                          >
                            Ground
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicatePlacement(p.id)}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-amber-700/60 bg-[#0e0906] text-amber-200 cursor-pointer"
                          >
                            Dup
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePlacement(p.id)}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-red-500/70 bg-red-950/80 text-red-100 cursor-pointer"
                          >
                            Del
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-hud-mono">
                        <span className="text-amber-300/70">Move:</span>
                        {(
                          [
                            ['X-', { x: p.x - 1 }],
                            ['X+', { x: p.x + 1 }],
                            ['Z-', { z: p.z - 1 }],
                            ['Z+', { z: p.z + 1 }],
                            ['Y-', { y: p.y - 0.25, groundSnapped: false }],
                            ['Y+', { y: p.y + 0.25, groundSnapped: false }],
                          ] as Array<[string, Partial<GlbZonePlacement>]>
                        ).map(([lbl, patch]) => (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => onUpdatePlacement(p.id, patch)}
                            className="px-1.5 py-0.5 bg-[#0e0906] hover:bg-amber-900/50 border border-amber-800/70 text-amber-100 cursor-pointer"
                          >
                            {lbl}
                          </button>
                        ))}
                        <span className="text-amber-300/70 ml-1">Rot:</span>
                        {[-90, -15, 15, 90].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              onUpdatePlacement(p.id, {
                                yawDeg: ((p.yawDeg + d) % 360 + 360) % 360,
                              })
                            }
                            className="px-1.5 py-0.5 bg-[#0e0906] hover:bg-amber-900/50 border border-amber-800/70 text-amber-100 cursor-pointer"
                          >
                            {d > 0 ? `+${d}°` : `${d}°`}
                          </button>
                        ))}
                        <label className="flex items-center gap-1 ml-1 text-amber-200/80">
                          Scale
                          <input
                            type="range"
                            min={0.2}
                            max={6}
                            step={0.1}
                            value={p.scale}
                            onChange={(e) =>
                              onUpdatePlacement(p.id, { scale: Number(e.target.value) })
                            }
                            className="w-20 accent-amber-500"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
