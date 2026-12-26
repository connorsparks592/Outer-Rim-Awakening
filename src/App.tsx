import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { createProceduralTextures, type TextureLibrary } from './game/textures';
import { DroidPitController, DROID_FIGHTER_ROSTER, type DroidPitHudState } from './game/droidPit';
import type { ServerDroidPitSnapshotDTO, ServerDroidPitActiveBet, ServerDroidPitSettlement } from './game/serverDroidPitSim';
import { bakeGroundAO, bakeVerticalAO } from './game/vertexAO';
import { createXbox360LightingRig } from './game/xbox360Lighting';
import {
  DAY_NIGHT_DURATION_SEC,
  DEFAULT_DAY_TIME,
  createDayNightState,
  computeDayNightState,
  createDynamicSkyDome,
} from './game/dayNight';
import {
  createLivingDesertSandFX,
  createRustCanyonSandMaterial,
  resolveSandQualityTier,
  type SandQualityTier,
} from './game/desertSand';
import { batchStaticGroup } from './game/staticBatcher';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
} from './game/uvTiling';
import { disposeCharacterTextureCache, setCharacterTextureAnisotropy } from './game/characterTextures';
import {
  cameraYawForBodyYaw,
  createPerfGovernor,
  getEffectiveBroadcastIntervalSec,
  getPerfConfig,
  recordPerfSample,
  selectInitialPerfTier,
  shouldRenderPodraceBroadcast,
} from './game/perfOptimizer';
import {
  activateFocusedInOverlay,
  clearGamepadFocusHighlight,
  createGamepadEdgeState,
  ensureFocusInActiveOverlay,
  moveFocusInActiveOverlay,
  pollXboxGamepad,
  scrollActiveOverlay,
  type XboxGamepadInput,
} from './game/gamepad';
import {
  buildClassPlayerModel,
  buildPlayerNameplate,
  buildBartenderDroid,
  buildHoodedHunter,
  buildMechanicModel,
  buildRaiderModel,
  buildCitizenNPC,
  validateCharacterRig,
  type JointedActorRig,
  type CitizenActor,
} from './game/actors';
import {
  CLASS_ORDER,
  DEFAULT_CLASS_ID,
  PLAYER_CLASSES,
  computeClassStats,
  getClassDef,
  isValidClassId,
  type ClassId,
} from './game/classes';
import {
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  sanitizeDisplayName,
  type PartyQuestKey,
  type RemotePlayerState,
} from './game/multiplayerProtocol';
import { MultiplayerClient, type ConnectionStatus, type MpHostMode } from './game/multiplayerClient';
import {
  DROID_TYPES,
  computeDroidCreditReward,
  computeDroidPerks,
  computeTaxiFare,
  getDroidColorPreset,
  sanitizeCompanionDroid,
  type CompanionDroidConfig,
} from './game/droids';
import { buildFpvBlasterViewmodel } from './game/weapons';
import {
  createBeveledBoxGeo,
  createBrassLanternGeo,
  createRoundedBenchCushionGeo,
} from './game/sculptedProps';
import {
  buildCustomCompanionDroid,
  buildStarWarsDroid,
  buildAlienNPC,
  type AnimatedDroid,
  type AnimatedAlien,
  type AmbientVoiceEmitter,
  type AmbientVoiceKind,
} from './game/aliensAndDroids';
import {
  buildBalustradeRun,
  buildStoneStaircase,
  buildHangingVines,
  buildArcadeBuilding,
  buildDockingBayRing,
  buildDowagerSpire,
  buildExteriorBlastDoor,
  buildMosEisleyGateArch,
  buildStreetCanopy,
  buildMesaButte,
  buildGonkDroid,
  buildFoliageTree,
  buildOrnateStreetlamp,
  buildMarketStall,
  buildSkylineBackdrop,
  buildShuttleModel,
  buildSpeederModel,
  buildVaporator,
} from './game/architecture';
import { animateAircraftLights, buildStarWarsAircraft } from './game/starWarsAircraft';
import {
  PodraceController,
  PODRACER_ROSTER,
  type PodraceHudState,
} from './game/podrace';
import {
  CARKOON_PIT_POS,
  CARKOON_STRONGBOX_POS,
  DROID_SHIPMENT_POS,
  JABBA_PALACE_DOOR_POS,
  JABBA_WARDEN_POS,
  JUNDLAND_LANDMARKS,
  MOS_ESPA_SEATS,
  buildJundlandWastesGroup,
  buildMosEspaArenaGroup,
  buildRogueDroidModel,
  buildTaxiStand,
  getJundlandHeight,
  getMosEspaHeight,
  type BoxCollider,
  type CircleCollider,
  type SeatAnchorDef,
} from './game/wastesAndArena';
import {
  PALACE_BIB_NPC_POS,
  PALACE_DUNGEON_CRATE_POS,
  PALACE_EV9D9_NPC_POS,
  PALACE_EXIT_PORTAL_POS,
  PALACE_GATE_CRUSH_POS,
  PALACE_GATE_SWITCH_POS,
  PALACE_GRATE_CONSOLE_POS,
  PALACE_HAN_CARBONITE_POS,
  PALACE_JABBA_NPC_POS,
  PALACE_PIT_GRATE_POS,
  PALACE_PIT_LIFT_POS,
  buildJabbasPalaceInteriorGroup,
  getPalaceInteriorHeight,
} from './game/jabbasPalace';
import {
  TIME_TRIAL_GATES,
  TIME_TRIAL_MEDAL_TARGETS,
  TIME_TRIAL_PYLON_POS,
  formatRaceTimeMs,
  getMedalForTime,
  type TimeTrialMedal,
} from './game/timeTrial';
import {
  buildLandspeederModel,
  buildSwoopBikeModel,
  createInitialVehicleState,
  stepVehiclePhysics,
  VEHICLE_SPECS,
  type VehicleKind,
  type VehiclePhysicsState,
} from './game/vehicles';
import { JawaTradeModal, type JawaBarterItem } from './game/jawaShop';
import {
  CombatSimulation,
  type CombatPlayerProxy,
} from './game/combatEngine';
import type {
  CombatAoeBurstEvent,
  CombatCrateBrokenEvent,
  CombatDamageEvent,
  CombatEnemyDefeatedEvent,
  CombatLootClaimedEvent,
  CombatRevivedEvent,
  CombatSnapshotDTO,
  EnemyShotEvent,
  SyncLootDropDTO,
} from './game/combatTypes';
import {
  DamageNumberPool,
  buildBossTelegraphRing,
  buildDownedBeaconMesh,
  buildKraytBossModel,
  buildLootDropMesh,
  type DownedBeaconVisual,
  type LootDropVisual,
} from './game/combat3d';
import { buildMosEisleyExpansion, getMosEisleyDistrict } from './game/mosEisley';
import {
  MOS_EISLEY_DISTRICTS,
  resolveMosEisleyDistrict,
  sampleElevatedHeight,
  type MosEisleyDistrictId,
} from './game/mosEisleyDetails';
import {
  buildCasinoInteriorGroup,
  getCasinoHeight,
  resolveCasinoCollisions,
} from './game/casino';
import { SabaccGame } from './components/SabaccGame';
import type {
  SabaccActionKind,
  SabaccPayoutEvent,
  SabaccTableDTO,
  SabaccTableEvent,
} from './game/sabaccEngine';
import { MenuModal } from './components/MenuModal';
import { ModelManagerModal, type ModelUploadWireTarget } from './components/ModelManagerModal';
import {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearSavedCharacterGlb,
  DEFAULT_BUNDLED_MANIFEST,
  DEFAULT_CANTINA_GLB_ASSET_ID,
  DEFAULT_CANTINA_PLACEMENT_ID,
  DEFAULT_PLAYER_GLB_ASSET_ID,
  deleteGlbAsset,
  encodeExternalClipRef,
  fetchPermanentModels,
  INDEXEDDB_PLAYER_ASSET_ID,
  isCantinaShellReplacementPlacement,
  loadGlbManifest,
  loadSavedCharacterGlbRecord,
  makeGlbId,
  saveGlbManifest,
  storeGlbModel,
  updateGlbAssetCategory,
  uploadPermanentGlbAsset,
  type CanonicalModelSlot,
  type GlbAssetMeta,
  type GlbCategory,
  type GlbCharacterSlot,
  type GlbClipRole,
  type GlbManifest,
  type GlbSlotAssignment,
  type GlbZonePlacement,
  type PermanentDiskStatus,
  type PermanentModelsPayload,
} from './game/glbStore';
import {
  clearE11BlasterCache,
  clearGlbCache,
  createGlbCharacterRigInstance,
  createGlbStaticInstance,
  inspectModelFile,
  loadE11BlasterInstance,
  loadMosEisleyBuildingsDecor,
  loadMosEisleyKitbashDecor,
  loadMosEisleyPackDecor,
  revokeAllGlbObjectUrls,
  revokeSlotObjectUrl,
  type GlbBlasterInstance,
  type GlbCharacterInstance,
  type GlbStaticInstance,
  type MosEisleyBuildingSlotSpec,
  type MosEisleyBuildingsDecor,
  type MosEisleyKitbashDecor,
  type MosEisleyPackDecor,
} from './game/glbLoader';
import { extractModelFilesFromZip, isZipArchiveFile } from './game/modelPackUnzip';
import { SatMapModal } from './components/SatMapModal';
import {
  ZONE_MAP_BOUNDS,
  getSatelliteMapCanvas,
  projectMarkersToRadarBlips,
  type MapWaypoint,
  type RadarBlipView,
  type SatMapGeometryRegistry,
  type SatMapLivePodracer,
  type SatMapMarker,
  type SatMapTrailPoint,
} from './game/satMap';
import { DroidPickerModal } from './components/DroidPickerModal';
import { ChatOverlay } from './components/ChatOverlay';
import { EmoteWheelModal } from './components/EmoteWheelModal';
import { PlayerInspectModal } from './components/PlayerInspectModal';
import { TradeModal } from './components/TradeModal';
import {
  HOUSING_PLOTS,
  HOUSE_ITEM_MAP,
  PLAYER_HOUSE_EXIT_POS,
  PLAYER_HOUSE_RADIUS,
  buildHomesteadExteriorDome,
  buildHouseItemMesh,
  buildPlayerHouseInteriorGroup,
  createDefaultHousingState,
  isHousePlacementValid,
  normalizeHousingState,
  type HousingPlotId,
  type JukeboxTrackId,
  type PlacedHouseItem,
  type PlayerHousingState,
  type PublishedHouseLayout,
  FURNITURE_STORES,
  buildFurnitureStoreStallMesh,
} from './game/playerHousing';
import { FurnitureStoreModal } from './components/FurnitureStoreModal';
import { rollDecorLoot, getItemRarity, RARITY_COLORS } from './game/decorCatalog';
import {
  DecorateDock,
  HomesteadDoorModal,
  JukeboxModal,
  StashVaultModal,
} from './components/HousingModals';
import { IOSFullscreenModal } from './components/IOSFullscreenModal';
import { useModalTouchScroll } from './components/modalTouchScroll';
import { ITEMS, type ItemDef } from './game/items';
import { buildSpeechBubbleSprite, applyEmotePose, type SpeechBubbleVisual } from './game/social3d';
import {
  EMOTE_DEFS,
  type ChatChannel,
  type ChatMessagePayload,
  type EmoteId,
  type TradeCommittedPayload,
  type TradeItemEntry,
  type TradeSessionDTO,
} from './game/socialTypes';
import {
  SEAT_CAPACITY_PER_SECTION,
  SEAT_EYE_HEIGHT,
  getSeatSlotTransform,
  mapRotatedPointerDelta,
  mapRotatedStickVector,
  pickAvailableSeatSlot,
  type SeatSlotIndex,
} from './game/seats';
import {
  fetchTimeTrialLeaderboard,
  formatFirebaseAuthError,
  isEmbeddedWebView,
  loadCloudCharacterProfile,
  saveCloudCharacterProfile,
  signInWithGoogleAccount,
  signOutCloudAccount,
  submitTimeTrialRun,
  subscribeAuthState,
  syncPrivateAccountRecord,
  type CloudAccountSummary,
  type CloudSavePayload,
  type TimeTrialLeaderboardEntry,
} from './game/firebaseClient';
import {
  decodeSaveInput,
  downloadSaveJsonFile,
  encodeSaveCode,
  readLocalSave,
  writeLocalSave,
} from './game/localSave';

export { ITEMS, type ItemDef };

// ============================================================================
// 1. REGISTRIES: ZONES, ITEMS, NPCS, QUESTS
// ============================================================================

export type ZoneId = 'cantina' | 'spaceport' | 'jundland' | 'mos_espa' | 'casino' | 'jabbas_palace' | 'player_house';
export type SpectatorCamMode = 'stand' | 'trackside' | 'follow';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  spawnPos: [number, number, number];
  spawnYaw: number;
  skyColor: number;
  fogType: 'exp2' | 'linear';
  fogColor: number;
  fogDensity?: number;
  fogNear?: number;
  fogFar?: number;
  ambientStepType: 'stone' | 'sand';
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  cantina: {
    id: 'cantina',
    name: "Chalmun's Cantina",
    subtitle: 'Mos Eisley · Spacer Lounge',
    spawnPos: [-2.0, 0, -6.5],
    spawnYaw: 0,
    skyColor: 0x1e1610,
    fogType: 'exp2',
    fogColor: 0x221912,
    fogDensity: 0.009,
    ambientStepType: 'stone',
  },
  spaceport: {
    id: 'spaceport',
    name: 'Mos Eisley Spaceport',
    subtitle: 'Tatooine · Sector 4',
    spawnPos: [0, 0, 2.8],
    spawnYaw: Math.PI,
    skyColor: 0xe69448,
    fogType: 'linear',
    fogColor: 0xe69448,
    fogNear: 56,
    fogFar: 230,
    ambientStepType: 'sand',
  },
  jundland: {
    id: 'jundland',
    name: 'Jundland Wastes',
    subtitle: 'Tatooine · Dune Sea & Canyon',
    spawnPos: [0, 0, 38.0],
    spawnYaw: Math.PI,
    skyColor: 0xe0893e,
    fogType: 'linear',
    fogColor: 0xe0893e,
    fogNear: 68,
    fogFar: 270,
    ambientStepType: 'sand',
  },
  mos_espa: {
    id: 'mos_espa',
    name: 'Mos Espa Grand Arena',
    subtitle: 'Tatooine · City Plaza & Circuit',
    spawnPos: [0, 0, 78.5],
    spawnYaw: Math.PI,
    skyColor: 0xe8964a,
    fogType: 'linear',
    fogColor: 0xe8964a,
    fogNear: 145,
    fogFar: 590,
    ambientStepType: 'sand',
  },
  casino: {
    id: 'casino',
    name: "Krayt's Luck Casino",
    subtitle: 'Mos Eisley · High-Roller Salon',
    spawnPos: [0, 0, -24.0],
    spawnYaw: 0,
    skyColor: 0x0d0f14,
    fogType: 'exp2',
    fogColor: 0x111216,
    fogDensity: 0.0042,
    ambientStepType: 'stone',
  },
  jabbas_palace: {
    id: 'jabbas_palace',
    name: "Jabba's Palace",
    subtitle: "B'omarr Monastery · Throne Room & Rancor Pit",
    spawnPos: [0, 0, 29.0],
    spawnYaw: 0,
    skyColor: 0x100a07,
    fogType: 'exp2',
    fogColor: 0x140d09,
    fogDensity: 0.011,
    ambientStepType: 'stone',
  },
  player_house: {
    id: 'player_house',
    name: 'Personal Homestead',
    subtitle: 'Tatooine · Private Adobe Dome',
    spawnPos: [0, 0, 9.2],
    spawnYaw: Math.PI,
    skyColor: 0x1c120c,
    fogType: 'exp2',
    fogColor: 0x24170f,
    fogDensity: 0.008,
    ambientStepType: 'stone',
  },
};

// ITEMS registry imported & re-exported from ./game/items.ts

export interface DialogueNode {
  text: string;
  choices: {
    label: string;
    action:
      | 'close'
      | 'accept_bounty'
      | 'complete_bounty'
      | 'buy_bacta'
      | 'upgrade_blaster'
      | 'accept_courier'
      | 'accept_droid_quest'
      | 'open_droid_picker'
      | 'accept_carkoon_bounty'
      | 'complete_carkoon_bounty'
      | 'enter_rancor_pit'
      | 'claim_rancor_reward'
      | 'claim_ev9d9_gift'
      | 'goto';
    nextNode?: string;
  }[];
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  zone: ZoneId;
  pos: [number, number, number];
  yaw: number;
  voicePitch: number;
  interactRadius: number;
  nodes: Record<string, DialogueNode>;
}

export const NPCS: Record<string, NpcDef> = {
  bartender_droid: {
    id: 'bartender_droid',
    name: 'WA-7 "Copper"',
    title: 'Cantina Bartender Droid',
    zone: 'cantina',
    pos: [-2.0, 0, -3.6],
    yaw: Math.PI,
    voicePitch: 520,
    interactRadius: 4.2,
    nodes: {
      start_0: {
        text: 'Optical sensors detect a capable scoundrel. Dune Raiders led by Captain Skar hijacked my freighter shipment out past the moisture vaporators. Bring back my Hyperdrive Coil and 350 Credits are yours.',
        choices: [
          { label: 'Accept Bounty Contract', action: 'accept_bounty', nextNode: 'accepted' },
          { label: 'Ask about Mos Korr Spaceport', action: 'goto', nextNode: 'lore' },
          { label: 'Step back', action: 'close' },
        ],
      },
      accepted: {
        text: 'Contract uploaded to your radar. Head through the northern blast arch into the Spaceport, cross the vaporator ridge, and watch your blaster energy.',
        choices: [{ label: 'Understood', action: 'close' }],
      },
      in_progress: {
        text: 'Captain Skar and his Sand Raiders are camped in the northern dunes beyond the spaceport landing pad. Recover the Hyperdrive Coil and return here.',
        choices: [
          { label: 'Buy Bacta Stim (35 Cr)', action: 'buy_bacta' },
          { label: 'Back to the hunt', action: 'close' },
        ],
      },
      turn_in: {
        text: 'By the twin suns, the Hyperdrive Coil is intact! Transferring 350 Credits and bolting a Reinforced Durasteel Vest onto your rig.',
        choices: [
          { label: 'Collect 350 Credits & Vest', action: 'complete_bounty', nextNode: 'done' },
        ],
      },
      done: {
        text: 'Docking Bay 7 is clear thanks to you, spacer. Drinks are half-price whenever you pass through Mos Korr.',
        choices: [
          { label: 'Buy Bacta Stim (35 Cr)', action: 'buy_bacta' },
          { label: 'Move along', action: 'close' },
        ],
      },
      lore: {
        text: 'Mos Eisley is the wildest spaceport on Tatooine—bazaars to the west, Docking Bay 7 through the east blast gate, and the Dune Sea past the north wall.',
        choices: [
          { label: 'Accept Bounty Contract', action: 'accept_bounty', nextNode: 'accepted' },
          { label: 'Step back', action: 'close' },
        ],
      },
    },
  },
  hooded_hunter: {
    id: 'hooded_hunter',
    name: 'Vex Talon',
    title: 'Hooded Bounty Hunter',
    zone: 'cantina',
    pos: [-6.2, 0, -6.2],
    yaw: Math.PI * 0.25,
    voicePitch: 210,
    interactRadius: 3.4,
    nodes: {
      start: {
        text: 'Keep your blaster holstered in here, spacer. If you are chasing Skar past the North Dune Gate, use Q/E or drag to track flanking raiders, and tap [1] for Bacta if your armor cracks.',
        choices: [
          { label: 'Any weakness on Captain Skar?', action: 'goto', nextNode: 'tip' },
          { label: 'Leave him to his drink', action: 'close' },
        ],
      },
      tip: {
        text: 'Skar wears a crimson cape and carries heavy armor. Keep strafing between the sandstone boulders—his red bolts light up the sand before they hit.',
        choices: [{ label: 'Good advice', action: 'close' }],
      },
    },
  },
  holo_console: {
    id: 'holo_console',
    name: 'Sector Holo-Terminal',
    title: 'Mos Eisley Tactical Uplink',
    zone: 'cantina',
    pos: [5.2, 0, -6.2],
    yaw: -Math.PI * 0.35,
    voicePitch: 680,
    interactRadius: 3.4,
    nodes: {
      start: {
        text: 'HOLO-NET UPLINK ACTIVE // Docking Bay 7 shuttle status: FUELED. West Bazaar traffic: HEAVY. Hostile Raider signatures detected 45m north of the Mos Eisley Dune Gate.',
        choices: [
          { label: 'Log Tactical Telemetry', action: 'close' },
        ],
      },
    },
  },
  dock_mechanic: {
    id: 'dock_mechanic',
    name: 'Jek "Sparks"',
    title: 'Docking Bay 7 Mechanic',
    zone: 'spaceport',
    pos: [16.8, 0, -5.8],
    yaw: -Math.PI * 0.45,
    voicePitch: 360,
    interactRadius: 3.8,
    nodes: {
      start: {
        text: 'Watch the repulsorwash inside Docking Bay 7! Raiders have been poking around the moisture vaporators past the north city wall. Also, if you are heading out past the City Gate Taxi to the Jundland Wastes or Mos Espa, I can tag you as an official courier.',
        choices: [
          { label: 'Buy Bacta Stim (35 Cr)', action: 'buy_bacta' },
          { label: 'Tune Blaster Capacitor (75 Cr)', action: 'upgrade_blaster' },
          { label: 'Take Mos Espa Courier Marker (Free Taxi)', action: 'accept_courier', nextNode: 'courier_done' },
          { label: 'Keep working', action: 'close' },
        ],
      },
      courier_done: {
        text: 'Marker encoded onto your datapad. Show it to the Speeder Taxi Stand near the East City Gate—your 15 Cr fare to the Jundland Wastes is waived.',
        choices: [{ label: 'Appreciated, Jek', action: 'close' }],
      },
    },
  },
  droid_vendor: {
    id: 'droid_vendor',
    name: 'Orrik · Droid Outfitter',
    title: 'Purple-Banner Scrap & Companion Dealer',
    zone: 'spaceport',
    pos: [-7.1, 0, -7.2],
    yaw: Math.PI * 0.25,
    voicePitch: 300,
    interactRadius: 4.2,
    nodes: {
      start_0: {
        text: 'Looking for a loyal droid partner? Smugglers hijacked my Jundland shipment right past the trailhead! Bring back those crates and I will gift you a custom Astromech or Protocol companion—your pick of chassis and paint!',
        choices: [
          { label: 'Accept Shipment Recovery Contract', action: 'accept_droid_quest', nextNode: 'accepted' },
          { label: 'Maybe later', action: 'close' },
        ],
      },
      accepted: {
        text: 'Marked in purple on your radar. Take the East Gate Taxi (or walk) to the Jundland Wastes—the smugglers are camped just ahead-right of the trailhead.',
        choices: [{ label: 'On my way', action: 'close' }],
      },
      in_progress: {
        text: 'Still waiting on that droid shipment! Look for the glowing purple crate guarded by smugglers in Jundland Wastes.',
        choices: [{ label: 'Back to the hunt', action: 'close' }],
      },
      turn_in: {
        text: 'Every seal intact! You earned yourself a companion unit. Choose between an Astromech (repair pulse & energy regen) or Protocol (bonus credits, taxi discount & tactical surge), plus any paint finish.',
        choices: [
          { label: 'Choose Companion Droid & Color', action: 'open_droid_picker' },
          { label: 'Later', action: 'close' },
        ],
      },
      done: {
        text: 'How is your companion holding up? Bring it by anytime to repaint the chassis or swap between Astromech and Protocol loadouts free of charge.',
        choices: [
          { label: 'Swap Chassis / Repaint Droid', action: 'open_droid_picker' },
          { label: 'Catch you around', action: 'close' },
        ],
      },
    },
  },
  jabba_warden: {
    id: 'jabba_warden',
    name: 'Gorgath · Gate Warden',
    title: "Jabba's Palace Outer Gate",
    zone: 'jundland',
    pos: [
      JABBA_WARDEN_POS.x,
      getJundlandHeight(JABBA_WARDEN_POS.x, JABBA_WARDEN_POS.z),
      JABBA_WARDEN_POS.z,
    ],
    yaw: Math.PI * 0.78,
    voicePitch: 195,
    interactRadius: 4.0,
    nodes: {
      start_0: {
        text: 'Halt, spacer! The Hutt inner sanctum stays sealed, yet Jabba rewards cleaners who prove their nerve. Vekkar the Skiffmaster stole a tribute strongbox and fled toward the Great Pit of Carkoon out on the western dunes. Break his crew and bring that box back here.',
        choices: [
          { label: 'Accept Carkoon Bounty (420 Cr)', action: 'accept_carkoon_bounty', nextNode: 'accepted' },
          { label: 'Ask about the Palace Gate', action: 'goto', nextNode: 'courtyard_lore' },
          { label: 'Back away', action: 'close' },
        ],
      },
      accepted: {
        text: 'Wise choice. Ride southwest into the Dune Sea past the Jawa Sandcrawler until you smell sulfur and hear the Sarlacc thrash. Drop Vekkar and pry open the Hutt Strongbox—watch your footing near the crater rim.',
        choices: [{ label: 'On the hunt', action: 'close' }],
      },
      in_progress: {
        text: 'Vekkar and his skiff hijackers are still camping the Great Pit of Carkoon southwest of here. Slay the Skiffmaster, grab the Acid-Scarred Hutt Strongbox, and return to this terrace.',
        choices: [
          { label: 'Ask about the Palace Gate', action: 'goto', nextNode: 'courtyard_lore' },
          { label: 'Understood', action: 'close' },
        ],
      },
      turn_in: {
        text: 'The acid-etched Hutt crest is still legible—clean work at Carkoon, bounty hunter. Here is your 420 Credits, a Hutt Cartel Signet, and extra salvage from the gate armory.',
        choices: [
          { label: 'Collect 420 Cr & Hutt Signet', action: 'complete_carkoon_bounty', nextNode: 'done' },
        ],
      },
      done: {
        text: 'The TT-8L gatekeeper has logged your transponder as Cartel-cleared. Keep the dunes quiet—or test your speeder out on the Mos Eisley Canyon Time Trial.',
        choices: [
          { label: 'Ask about the Palace Gate', action: 'goto', nextNode: 'courtyard_lore' },
          { label: 'Move along', action: 'close' },
        ],
      },
      courtyard_lore: {
        text: 'Beyond these blast doors lie Jabba Desilijic Tiure’s audience halls, Gamorrean barracks, and the Rancor pit. Only accredited bounty hunters even get permission to stand on this sandstone landing.',
        choices: [{ label: 'Noted, Warden', action: 'close' }],
      },
    },
  },
  jabba_hutt: {
    id: 'jabba_hutt',
    name: 'Jabba the Hutt',
    title: 'Grand Mogul of Tatooine',
    zone: 'jabbas_palace',
    pos: [PALACE_JABBA_NPC_POS.x, PALACE_JABBA_NPC_POS.y, PALACE_JABBA_NPC_POS.z],
    yaw: 0,
    voicePitch: 110,
    interactRadius: 4.8,
    nodes: {
      start: {
        text: 'Ho ho ho... Boska, spacer. My court enjoys Max Rebo’s melodies, Solo decorates my east wall in carbonite, and my Bull Rancor hungers beneath the center floor grate. Survive the pit below and bring me a trophy if you dare!',
        choices: [
          { label: 'Drop into the Rancor Pit', action: 'enter_rancor_pit' },
          { label: 'Inspect Carbonite Trophy lore', action: 'goto', nextNode: 'carbonite' },
          { label: 'Bow and step back', action: 'close' },
        ],
      },
      turn_in: {
        text: 'Pateesa slain?! Ha ha ha! Even Malakili weeps... Yet Jabba honors true power. Take 500 Credits and the B’omarr Monastery Master Passcode—all wings of my fortress are yours.',
        choices: [
          { label: 'Claim 500 CR & Monastery Passcode', action: 'claim_rancor_reward', nextNode: 'done' },
        ],
      },
      done: {
        text: 'My court remembers the hunter who dropped the spiked cavern gate on my Bull Rancor. Drink, listen to the Rebo Band, or descend again whenever another beast is wheeled in.',
        choices: [
          { label: 'Enter Rancor Pit again', action: 'enter_rancor_pit' },
          { label: 'Step back', action: 'close' },
        ],
      },
      carbonite: {
        text: 'Captain Solo owes me forty thousand credits in dumped spice. Carbon-freezing keeps a smuggler quiet... and makes an exquisite mantelpiece beside my dais.',
        choices: [{ label: 'Step back', action: 'close' }],
      },
    },
  },
  bib_fortuna: {
    id: 'bib_fortuna',
    name: 'Bib Fortuna',
    title: 'Twi’lek Majordomo',
    zone: 'jabbas_palace',
    pos: [PALACE_BIB_NPC_POS.x, PALACE_BIB_NPC_POS.y, PALACE_BIB_NPC_POS.z],
    yaw: -0.35,
    voicePitch: 240,
    interactRadius: 3.8,
    nodes: {
      start: {
        text: 'De wanna wanga. Great Jabba watches every visitor. Beware the iron floor grate in the center of the Throne Room—and if you fall into the pit below, look for the green Gate Crush Switch near the north archway to slam the spiked door onto the Rancor!',
        choices: [
          { label: 'Ask about EV-9D9 Dungeon & Walkers', action: 'goto', nextNode: 'wings' },
          { label: 'Step back', action: 'close' },
        ],
      },
      wings: {
        text: 'The B’omarr brain-jar monks patrol freely through these vaults. West of the Entry Hall lies EV-9D9’s boiler dungeon; here in the Throne Room you will find Max Rebo’s stage and the Maintenance Lift switch down inside the cavern.',
        choices: [{ label: 'Understood', action: 'close' }],
      },
    },
  },
  ev9d9: {
    id: 'ev9d9',
    name: 'EV-9D9',
    title: 'Cybernetics & Droid Dungeon Supervisor',
    zone: 'jabbas_palace',
    pos: [PALACE_EV9D9_NPC_POS.x, PALACE_EV9D9_NPC_POS.y, PALACE_EV9D9_NPC_POS.z],
    yaw: Math.PI * 0.5,
    voicePitch: 560,
    interactRadius: 4.0,
    nodes: {
      start: {
        text: 'Ah, good—fresh visitors. I am EV-9D9, chief droid supervisor for the illustrious Jabba. Keep away from my torture rack and the Gonk power droid; I am short on spare servos, though I can trade two Bacta Stims and Scrap for your silence.',
        choices: [
          { label: 'Accept Dungeon Ration Gift', action: 'claim_ev9d9_gift', nextNode: 'done' },
          { label: 'Ask about B’omarr Walkers', action: 'goto', nextNode: 'walkers' },
          { label: 'Step away', action: 'close' },
        ],
      },
      done: {
        text: 'Do not disturb my boiler gauges again unless you wish to test the rack yourself, organic.',
        choices: [
          { label: 'Ask about B’omarr Walkers', action: 'goto', nextNode: 'walkers' },
          { label: 'Leave wing', action: 'close' },
        ],
      },
      walkers: {
        text: 'Before Jabba seized this citadel, the B’omarr monks shed their bodies and transferred their brains into nutrient-filled spider walkers. Quite tidy, really—zero complaints about oil leaks.',
        choices: [{ label: 'Creepy...', action: 'close' }],
      },
    },
  },
};

export interface QuestStageDef {
  stage: number;
  label: string;
  targetZone: ZoneId;
  targetLabel: string;
}

export const QUESTS = {
  bounty_coil: {
    id: 'bounty_coil',
    title: 'Outer Rim Bounty: Hyperdrive Coil',
    stages: [
      {
        stage: 0,
        label: 'Speak with WA-7 at the Cantina Bar',
        targetZone: 'cantina' as ZoneId,
        targetLabel: 'WA-7 Bartender',
      },
      {
        stage: 1,
        label: 'Defeat Raider Captain Skar in the Northern Dunes',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Captain Skar',
      },
      {
        stage: 2,
        label: 'Return the Hyperdrive Coil to WA-7 in the Cantina',
        targetZone: 'cantina' as ZoneId,
        targetLabel: 'WA-7 Bartender',
      },
      {
        stage: 3,
        label: 'Contract Complete — Explore Mos Eisley',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Docking Bay 7 Shuttle',
      },
    ] as QuestStageDef[],
  },
  droid_companion: {
    id: 'droid_companion',
    title: 'Smuggled Droid Shipment',
    stages: [
      {
        stage: 0,
        label: 'Visit Orrik (purple icon) in Mos Eisley',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Orrik · Droid Outfitter',
      },
      {
        stage: 1,
        label: 'Recover stolen droid shipment from smugglers in Jundland Wastes',
        targetZone: 'jundland' as ZoneId,
        targetLabel: 'Droid Shipment Crate',
      },
      {
        stage: 2,
        label: 'Return shipment to Orrik for your custom companion droid',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Orrik · Droid Outfitter',
      },
      {
        stage: 3,
        label: 'Companion Active — Visit Orrik anytime to repaint or swap',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Orrik · Droid Outfitter',
      },
    ] as QuestStageDef[],
  },
  carkoon_bounty: {
    id: 'carkoon_bounty',
    title: 'Leviathan of Carkoon',
    stages: [
      {
        stage: 0,
        label: "Climb Jabba's Outer Ramp & speak with Gorgath",
        targetZone: 'jundland' as ZoneId,
        targetLabel: 'Gorgath · Gate Warden',
      },
      {
        stage: 1,
        label: 'Defeat Vekkar the Skiffmaster & recover the Hutt Strongbox at Carkoon',
        targetZone: 'jundland' as ZoneId,
        targetLabel: 'Great Pit of Carkoon',
      },
      {
        stage: 2,
        label: "Return the Acid-Scarred Hutt Strongbox to Gorgath at Jabba's Gate",
        targetZone: 'jundland' as ZoneId,
        targetLabel: 'Gorgath · Gate Warden',
      },
      {
        stage: 3,
        label: 'Hutt Cartel Cleared — Bounty Complete',
        targetZone: 'jundland' as ZoneId,
        targetLabel: "Jabba's Courtyard",
      },
    ] as QuestStageDef[],
  },
};

// ============================================================================
// 2. SAVE STATE & TYPES
// ============================================================================

const SAVE_KEY = 'outer_rim_rpg_save_v1';

interface InventoryEntry {
  id: string;
  qty: number;
}

interface GameSaveState {
  zone: ZoneId;
  playerPos: [number, number, number];
  playerYaw: number;
  classId?: ClassId;
  playerName?: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  energyRegenBonus: number;
  credits: number;
  questStage: number; // 0..3
  droidQuestStage?: number; // 0..3
  carkoonBountyStage?: number; // 0..3
  companionDroid?: CompanionDroidConfig | null;
  discoveredMosEspa?: boolean;
  discoveredDistricts?: string[];
  discoveredJundlandLandmarks?: string[];
  scrapCount?: number;
  vehicleKind?: VehicleKind;
  hasBoostUpgrade?: boolean;
  hasSpeedUpgrade?: boolean;
  hasRadarUpgrade?: boolean;
  timeTrialBestMs?: { landspeeder?: number | null; swoop?: number | null };
  palaceBossDefeated?: boolean;
  jabbaRewardClaimed?: boolean;
  ev9d9RewardClaimed?: boolean;
  dayTime?: number;
  inventory: InventoryEntry[];
  defeatedEnemies: string[];
  lootedCrates: string[];
  housing?: PlayerHousingState;
  savedAt: string;
}

interface HudSnapshot {
  zone: ZoneId;
  zoneName: string;
  classId: ClassId;
  timeLabel: string;
  phaseLabel: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  credits: number;
  questStage: number;
  questTitle: string;
  questText: string;
  questSubtext: string | null;
  questDist: number;
  discoveredMosEspa: boolean;
  discoveredDistricts: MosEisleyDistrictId[];
  discoveredJundlandLandmarks: string[];
  districtBanner: { name: string; subtitle: string } | null;
  hasFreeTaxiPass: boolean;
  taxiFare: number;
  droidQuestStage: number;
  carkoonBountyStage: number;
  companionDroid: CompanionDroidConfig | null;
  companionCooldown: number;
  companionBuffSec: number;
  bactaCount: number;
  scrapCount: number;
  jawaUpgrades: {
    boost: boolean;
    speed: boolean;
    radar: boolean;
  };
  inventory: InventoryEntry[];
  radarBlips: RadarBlipView[];
  mapMarkers: SatMapMarker[];
  playerPos: [number, number, number];
  camYaw: number;
  radarRadius: number;
  playerTrail: SatMapTrailPoint[];
  livePodracers: SatMapLivePodracer[];
  vehicle: {
    mounted: boolean;
    kind: VehicleKind;
    name: string;
    speed: number;
    maxSpeed: number;
    boostEnergy: number;
    isBoosting: boolean;
  } | null;
  timeTrial: {
    active: boolean;
    countdown: number;
    elapsedMs: number;
    gateIndex: number;
    totalGates: number;
    nextGateLabel: string;
    vehicleKind: VehicleKind;
    bestLandspeederMs: number | null;
    bestSwoopMs: number | null;
    lastRun: {
      timeMs: number;
      medal: TimeTrialMedal;
      vehicleKind: VehicleKind;
      isNewBest: boolean;
    } | null;
  };
  gunDrawn: boolean;
  ads: boolean;
  lockReticle: {
    visible: boolean;
    x: number; // 0..100 %
    y: number; // 0..100 %
    label: string;
    prompt: string;
    isHostile: boolean;
  };
  speechBubbles: {
    id: string;
    x: number;
    y: number;
  }[];
  enemyLabels: {
    id: string;
    name: string;
    x: number;
    y: number;
    hpPct: number;
    aggroName: string | null;
    isBoss?: boolean;
  }[];
  raidBoss: {
    visible: boolean;
    name: string;
    alive: boolean;
    hp: number;
    maxHp: number;
    phase: 1 | 2;
    respawnSec: number;
    aggroName: string | null;
    aggroIsSelf: boolean;
    telegraphActive: boolean;
  };
  downed: {
    active: boolean;
    secondsLeft: number;
  };
  podrace: PodraceHudState | null;
  spectator: {
    seated: boolean;
    seatLabel: string;
    camMode: SpectatorCamMode;
    tracksideIdx: number;
    followName: string;
  };
  toast: string | null;
}

const TIME_TRIAL_PB_KEY = 'outer_rim_time_trial_pb_v1';

// Procedural texture library imported from ./game/textures.ts

// ============================================================================
// 4. PROCEDURAL WEB AUDIO SYNTHESIZER & TATOOINE BGM STREAMER
// ============================================================================

const EXTERIOR_BGM_URL =
  'https://archive.org/download/13BinarySunsetAlternate/04%20The%20Dune%20Sea%20Of%20Tatooine_Jawa%20Sandcrawler.mp3';

const CANTINA_BGM_URL =
  'https://archive.org/download/13BinarySunsetAlternate/11%20Cantina%20Band.mp3';

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cantinaGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private dockHumGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private bassPulseGain: GainNode | null = null;
  private bassPulseTimer = 0;
  private muted = false;
  private musicVolume = 1.0;
  private currentZone: ZoneId = 'cantina';
  private exteriorAudio: HTMLAudioElement | null = null;
  private exteriorGainNode: GainNode | null = null;
  private exteriorFadeRaf: number | null = null;
  private cantinaAudio: HTMLAudioElement | null = null;
  private cantinaBgmGainNode: GainNode | null = null;
  private cantinaFadeRaf: number | null = null;
  private hasAudioInitialized = false;

  public init() {
    this.hasAudioInitialized = true;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.setupExteriorBgm();
      this.setupCantinaBgm();
      const isExterior =
        this.currentZone === 'spaceport' ||
        this.currentZone === 'jundland' ||
        this.currentZone === 'mos_espa';
      this.fadeExteriorMusic(isExterior);
      this.fadeCantinaMusic(this.currentZone === 'cantina');
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.38;
    this.masterGain.connect(this.ctx.destination);

    // Cantina low generator hum
    this.cantinaGain = this.ctx.createGain();
    this.cantinaGain.gain.value = this.currentZone === 'cantina' ? 0.18 : 0.001;
    this.cantinaGain.connect(this.masterGain);

    const drone1 = this.ctx.createOscillator();
    drone1.type = 'sawtooth';
    drone1.frequency.value = 62;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 175;
    drone1.connect(droneFilter);
    droneFilter.connect(this.cantinaGain);
    drone1.start();

    const drone2 = this.ctx.createOscillator();
    drone2.type = 'triangle';
    drone2.frequency.value = 93;
    drone2.connect(droneFilter);
    drone2.start();

    // Desert wind filtered noise
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = this.currentZone === 'spaceport' ? 0.22 : 0.001;
    this.windGain.connect(this.masterGain);

    const bufLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + 0.04 * white) / 1.04;
      last = data[i];
    }
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 1.8;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.16;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    windSrc.start();
    this.windFilter = windFilter;

    // Docking bay distant thruster / generator sub-hum
    this.dockHumGain = this.ctx.createGain();
    this.dockHumGain.gain.value = 0.001;
    this.dockHumGain.connect(this.masterGain);
    const dockOsc = this.ctx.createOscillator();
    dockOsc.type = 'sawtooth';
    dockOsc.frequency.value = 48;
    const dockFilt = this.ctx.createBiquadFilter();
    dockFilt.type = 'lowpass';
    dockFilt.frequency.value = 115;
    dockOsc.connect(dockFilt);
    dockFilt.connect(this.dockHumGain);
    dockOsc.start();

    // Soft filtered crowd murmur bed for Bazaar / Fountain Square
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.001;
    this.crowdGain.connect(this.masterGain);
    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = noiseBuf;
    crowdSrc.loop = true;
    const crowdFilt = this.ctx.createBiquadFilter();
    crowdFilt.type = 'bandpass';
    crowdFilt.frequency.value = 680;
    crowdFilt.Q.value = 1.1;
    crowdSrc.connect(crowdFilt);
    crowdFilt.connect(this.crowdGain);
    crowdSrc.start();

    // Muffled exterior cantina bass bleed near doorway
    this.bassPulseGain = this.ctx.createGain();
    this.bassPulseGain.gain.value = 0.001;
    this.bassPulseGain.connect(this.masterGain);
    const bassOsc = this.ctx.createOscillator();
    bassOsc.type = 'triangle';
    bassOsc.frequency.value = 78;
    const bassFilt = this.ctx.createBiquadFilter();
    bassFilt.type = 'lowpass';
    bassFilt.frequency.value = 150;
    bassOsc.connect(bassFilt);
    bassFilt.connect(this.bassPulseGain);
    bassOsc.start();

    this.setupExteriorBgm();
    this.setupCantinaBgm();
    const isExterior =
      this.currentZone === 'spaceport' ||
      this.currentZone === 'jundland' ||
      this.currentZone === 'mos_espa';
    this.fadeExteriorMusic(isExterior);
    this.fadeCantinaMusic(this.currentZone === 'cantina');
  }

  private setupExteriorBgm() {
    if (this.exteriorAudio) {
      if (this.ctx && this.masterGain && !this.exteriorGainNode) {
        try {
          const source = this.ctx.createMediaElementSource(this.exteriorAudio);
          const gainNode = this.ctx.createGain();
          gainNode.gain.value = 0.0001;
          source.connect(gainNode);
          gainNode.connect(this.masterGain);
          this.exteriorGainNode = gainNode;
        } catch {
          this.exteriorGainNode = null;
        }
      }
      return;
    }

    try {
      const audio = new Audio();
      audio.src = EXTERIOR_BGM_URL;
      audio.loop = true;
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      this.exteriorAudio = audio;

      if (this.ctx && this.masterGain && !this.exteriorGainNode) {
        try {
          const source = this.ctx.createMediaElementSource(audio);
          const gainNode = this.ctx.createGain();
          gainNode.gain.value = 0.0001;
          source.connect(gainNode);
          gainNode.connect(this.masterGain);
          this.exteriorGainNode = gainNode;
        } catch {
          this.exteriorGainNode = null;
          audio.volume = 0;
        }
      } else {
        audio.volume = 0;
      }

      this.attemptPlayExterior();
    } catch (err) {
      console.warn('Error setting up exterior Tatooine BGM:', err);
    }
  }

  private attemptPlayExterior() {
    if (!this.exteriorAudio) return;
    const playPromise = this.exteriorAudio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        const unlock = () => {
          if (this.exteriorAudio) {
            void this.exteriorAudio.play().catch(() => {});
          }
          window.removeEventListener('pointerdown', unlock);
          window.removeEventListener('keydown', unlock);
          window.removeEventListener('touchstart', unlock);
        };
        window.addEventListener('pointerdown', unlock, { once: true });
        window.addEventListener('keydown', unlock, { once: true });
        window.addEventListener('touchstart', unlock, { once: true });
      });
    }
  }

  public fadeExteriorMusic(isExterior: boolean, fast = false) {
    if (!this.exteriorAudio && this.hasAudioInitialized) {
      this.setupExteriorBgm();
    }
    const audioEl = this.exteriorAudio;
    if (!audioEl) return;

    const scaledVol = 0.32 * this.musicVolume;
    const targetGain = !this.muted && isExterior && scaledVol > 0.0001 ? scaledVol : 0.0001;
    const targetElementVol = !this.muted && isExterior ? scaledVol : 0.0;

    // 1. Web Audio Gain Node path
    if (this.exteriorGainNode && this.ctx) {
      const t = this.ctx.currentTime;
      this.exteriorGainNode.gain.cancelScheduledValues(t);
      this.exteriorGainNode.gain.setTargetAtTime(targetGain, t, fast ? 0.05 : 0.45);
      audioEl.volume = 1;
    }

    // 2. Direct HTML5 Audio element fallback crossfade
    if (this.exteriorFadeRaf !== null) {
      cancelAnimationFrame(this.exteriorFadeRaf);
      this.exteriorFadeRaf = null;
    }

    if (!this.exteriorGainNode) {
      const startVol = audioEl.volume;
      const startTime = performance.now();
      const duration = fast ? 120 : 1200;
      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const ease = 0.5 - 0.5 * Math.cos(progress * Math.PI);
        audioEl.volume = Math.max(0, Math.min(1, startVol + (targetElementVol - startVol) * ease));
        if (progress < 1) {
          this.exteriorFadeRaf = requestAnimationFrame(step);
        } else {
          this.exteriorFadeRaf = null;
        }
      };
      this.exteriorFadeRaf = requestAnimationFrame(step);
    }

    if (isExterior && !this.muted && this.musicVolume > 0 && audioEl.paused) {
      this.attemptPlayExterior();
    }
  }

  private setupCantinaBgm() {
    if (this.cantinaAudio) {
      if (this.ctx && this.masterGain && !this.cantinaBgmGainNode) {
        try {
          const source = this.ctx.createMediaElementSource(this.cantinaAudio);
          const gainNode = this.ctx.createGain();
          gainNode.gain.value = 0.0001;
          source.connect(gainNode);
          gainNode.connect(this.masterGain);
          this.cantinaBgmGainNode = gainNode;
        } catch {
          this.cantinaBgmGainNode = null;
        }
      }
      return;
    }

    try {
      const audio = new Audio();
      audio.src = CANTINA_BGM_URL;
      audio.loop = true;
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      this.cantinaAudio = audio;

      if (this.ctx && this.masterGain && !this.cantinaBgmGainNode) {
        try {
          const source = this.ctx.createMediaElementSource(audio);
          const gainNode = this.ctx.createGain();
          gainNode.gain.value = 0.0001;
          source.connect(gainNode);
          gainNode.connect(this.masterGain);
          this.cantinaBgmGainNode = gainNode;
        } catch {
          this.cantinaBgmGainNode = null;
          audio.volume = 0;
        }
      } else {
        audio.volume = 0;
      }

      this.attemptPlayCantina();
    } catch (err) {
      console.warn('Error setting up Cantina Band BGM:', err);
    }
  }

  private attemptPlayCantina() {
    if (!this.cantinaAudio) return;
    const playPromise = this.cantinaAudio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        const unlock = () => {
          if (this.cantinaAudio) {
            void this.cantinaAudio.play().catch(() => {});
          }
          window.removeEventListener('pointerdown', unlock);
          window.removeEventListener('keydown', unlock);
          window.removeEventListener('touchstart', unlock);
        };
        window.addEventListener('pointerdown', unlock, { once: true });
        window.addEventListener('keydown', unlock, { once: true });
        window.addEventListener('touchstart', unlock, { once: true });
      });
    }
  }

  public fadeCantinaMusic(isCantina: boolean, fast = false) {
    if (!this.cantinaAudio && this.hasAudioInitialized) {
      this.setupCantinaBgm();
    }
    const audioEl = this.cantinaAudio;
    if (!audioEl) return;

    const scaledVol = 0.35 * this.musicVolume;
    const targetGain = !this.muted && isCantina && scaledVol > 0.0001 ? scaledVol : 0.0001;
    const targetElementVol = !this.muted && isCantina ? scaledVol : 0.0;

    // 1. Web Audio Gain Node path
    if (this.cantinaBgmGainNode && this.ctx) {
      const t = this.ctx.currentTime;
      this.cantinaBgmGainNode.gain.cancelScheduledValues(t);
      this.cantinaBgmGainNode.gain.setTargetAtTime(targetGain, t, fast ? 0.05 : 0.45);
      audioEl.volume = 1;
    }

    // 2. Direct HTML5 Audio element fallback crossfade
    if (this.cantinaFadeRaf !== null) {
      cancelAnimationFrame(this.cantinaFadeRaf);
      this.cantinaFadeRaf = null;
    }

    if (!this.cantinaBgmGainNode) {
      const startVol = audioEl.volume;
      const startTime = performance.now();
      const duration = fast ? 120 : 1200;
      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const ease = 0.5 - 0.5 * Math.cos(progress * Math.PI);
        audioEl.volume = Math.max(0, Math.min(1, startVol + (targetElementVol - startVol) * ease));
        if (progress < 1) {
          this.cantinaFadeRaf = requestAnimationFrame(step);
        } else {
          this.cantinaFadeRaf = null;
        }
      };
      this.cantinaFadeRaf = requestAnimationFrame(step);
    }

    if (isCantina && !this.muted && this.musicVolume > 0 && audioEl.paused) {
      this.attemptPlayCantina();
    }
  }

  public setMusicVolume(v: number) {
    this.musicVolume = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1));
    const isExterior =
      this.currentZone === 'spaceport' ||
      this.currentZone === 'jundland' ||
      this.currentZone === 'mos_espa';
    this.fadeExteriorMusic(isExterior, true);
    this.fadeCantinaMusic(this.currentZone === 'cantina', true);
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.38, this.ctx.currentTime, 0.04);
    }
    const isExterior =
      this.currentZone === 'spaceport' ||
      this.currentZone === 'jundland' ||
      this.currentZone === 'mos_espa';
    this.fadeExteriorMusic(isExterior, true);
    this.fadeCantinaMusic(this.currentZone === 'cantina', true);
  }

  public setZone(zone: ZoneId) {
    this.currentZone = zone;
    const isExterior = zone === 'spaceport' || zone === 'jundland' || zone === 'mos_espa';
    this.fadeExteriorMusic(isExterior);
    this.fadeCantinaMusic(zone === 'cantina');
    if (!this.ctx || !this.cantinaGain || !this.windGain) return;
    const t = this.ctx.currentTime;
    const isInterior = zone === 'cantina' || zone === 'casino' || zone === 'jabbas_palace' || zone === 'player_house';
    this.cantinaGain.gain.setTargetAtTime(isInterior ? 0.08 : 0.001, t, 0.35);
    this.windGain.gain.setTargetAtTime(!isInterior ? 0.16 : 0.001, t, 0.35);
    if (zone !== 'spaceport') {
      this.dockHumGain?.gain.setTargetAtTime(0.001, t, 0.35);
      this.crowdGain?.gain.setTargetAtTime(0.001, t, 0.35);
      this.bassPulseGain?.gain.setTargetAtTime(0.001, t, 0.25);
    }
  }

  public updateDistrictAudio(zone: ZoneId, px: number, pz: number, py: number, dt: number) {
    if (!this.ctx || !this.masterGain || this.muted || zone !== 'spaceport') return;
    const t = this.ctx.currentTime;

    // 1. Muffled cantina bass bleed right outside Chalmun's Cantina doors (0, 10.6)
    const dCantina = Math.hypot(px, pz - 10.6);
    const cantinaProx = Math.max(0, 1 - dCantina / 19);
    if (this.bassPulseGain) {
      this.bassPulseTimer += dt;
      const beat = 0.65 + 0.35 * Math.max(0, Math.sin(this.bassPulseTimer * 7.8));
      this.bassPulseGain.gain.setTargetAtTime(0.001 + cantinaProx * cantinaProx * 0.24 * beat, t, 0.08);
    }

    // 2. Docking bay thruster hum near Bays 7, 94, 95 & Tosche Garage
    const dBay = Math.min(
      Math.hypot(px - 26, pz + 10),
      Math.hypot(px - 66, pz - 4),
      Math.hypot(px - 72, pz - 66),
      Math.hypot(px - 13, pz - 44.8)
    );
    const bayProx = Math.max(0, 1 - dBay / 26);
    this.dockHumGain?.gain.setTargetAtTime(0.001 + bayProx * 0.16, t, 0.22);

    // 3. Crowd murmur in Bazaar, Fountain Square & Cantina Courtyard
    const dCrowd = Math.min(
      Math.hypot(px, pz - 66),
      Math.hypot(px, pz - 18),
      Math.hypot(px + 28, pz - 66),
      Math.hypot(px, pz - 35)
    );
    const crowdProx = Math.max(0, 1 - dCrowd / 24);
    this.crowdGain?.gain.setTargetAtTime(0.001 + crowdProx * 0.085, t, 0.25);

    // 4. Higher wind whistle in narrow Smuggler's Alleys & Upper Terraces
    const inAlley = px < -50 || (px > -42 && px < -19 && pz > 70 && pz < 90);
    const targetFreq = py >= 2.2 ? 640 : inAlley ? 560 : 400;
    const targetWind = py >= 2.2 ? 0.3 : inAlley ? 0.28 : 0.2;
    this.windFilter?.frequency.setTargetAtTime(targetFreq, t, 0.35);
    this.windGain?.gain.setTargetAtTime(targetWind, t, 0.35);
  }

  public playMetalClank(vol = 0.22) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(195 + Math.random() * 75, t);
    osc2.frequency.setValueAtTime(470 + Math.random() * 140, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.14);
    gain.gain.setValueAtTime(0.06 * vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.2);
    osc2.stop(t + 0.2);
  }

  public playFlybyWhoosh(vol = 0.28) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 1.4);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(520, t);
    bp.frequency.exponentialRampToValueAtTime(140, t + 1.35);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.095 * vol, t + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.38);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  /**
   * Movie-accurate Ben Burtt style Star Wars blaster synth:
   * 1) High-to-low metallic guy-wire FM twang
   * 2) Filtered resonant laser body ("PZHEW")
   * 3) Crisp transient attack snap
   * 4) Low punch + faint delayed canyon/cantina slapback bounce
   */
  private blasterSampleUrl = './assets/aistudio/w-e-11-blaster-rifle_a864a88b.mp3';
  private blasterAudioCache: HTMLAudioElement | null = null;

  public playBlaster(isEnemy = false, isHeavy = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (!isEnemy) {
      try {
        const snd = new Audio(this.blasterSampleUrl);
        snd.volume = 0.85;
        void snd.play().catch(() => {});
        return;
      } catch {
        // Fallback to synth if audio fails
      }
    }
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(isEnemy ? 0.25 : 0.38, t);
    out.connect(this.masterGain);

    const pVar = 0.96 + Math.random() * 0.08;
    const dur = isHeavy ? 0.28 : isEnemy ? 0.19 : 0.23;

    // Authentic E-11 Blaster Rifle Sound (High-pitched metallic wire zip + plasma snap + low bass punch)
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const carrier = this.ctx.createOscillator();
    const twangGain = this.ctx.createGain();
    mod.type = 'sine';
    carrier.type = 'sawtooth';
    const startF = (isEnemy ? 3850 : isHeavy ? 3100 : 3450) * pVar;
    const endF = (isEnemy ? 180 : isHeavy ? 110 : 135) * pVar;
    carrier.frequency.setValueAtTime(startF, t);
    carrier.frequency.exponentialRampToValueAtTime(endF, t + dur * 0.88);
    mod.frequency.setValueAtTime(startF * 1.75, t);
    mod.frequency.exponentialRampToValueAtTime(endF * 1.85, t + dur * 0.88);
    modGain.gain.setValueAtTime(isEnemy ? 1400 : 1850, t);
    modGain.gain.exponentialRampToValueAtTime(35, t + dur * 0.75);
    twangGain.gain.setValueAtTime(0.52, t);
    twangGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(twangGain);
    twangGain.connect(out);
    mod.start(t);
    carrier.start(t);
    mod.stop(t + dur + 0.02);
    carrier.stop(t + dur + 0.02);

    // Layer 2: Resonant E-11 plasma body sweep
    const body = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const bodyGain = this.ctx.createGain();
    body.type = 'square';
    body.frequency.setValueAtTime(1420 * pVar, t);
    body.frequency.exponentialRampToValueAtTime(110 * pVar, t + dur * 0.9);
    bp.type = 'bandpass';
    bp.Q.value = 6.4;
    bp.frequency.setValueAtTime(4200 * pVar, t);
    bp.frequency.exponentialRampToValueAtTime(340, t + dur * 0.9);
    bodyGain.gain.setValueAtTime(0.36, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    body.connect(bp);
    bp.connect(bodyGain);
    bodyGain.connect(out);
    body.start(t);
    body.stop(t + dur + 0.02);

    // Layer 3: Crisp high-frequency transient plasma spark snap
    const snapLen = Math.floor(this.ctx.sampleRate * 0.05);
    const snapBuf = this.ctx.createBuffer(1, snapLen, this.ctx.sampleRate);
    const sd = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) sd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / snapLen, 2.0);
    const snapSrc = this.ctx.createBufferSource();
    snapSrc.buffer = snapBuf;
    const snapFilt = this.ctx.createBiquadFilter();
    snapFilt.type = 'highpass';
    snapFilt.frequency.setValueAtTime(2600, t);
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.48, t);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    snapSrc.connect(snapFilt);
    snapFilt.connect(snapGain);
    snapGain.connect(out);
    snapSrc.start(t);

    // Layer 4: Deep E-11 rifle punch sub
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(220, t);
    sub.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    subGain.gain.setValueAtTime(0.44, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(t);
    sub.stop(t + 0.15);
    subGain.gain.setValueAtTime(isEnemy ? 0.25 : 0.45, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(t);
    sub.stop(t + 0.13);

    // Subtle canyon/wall slapback echo
    if (!isEnemy) {
      const echo = this.ctx.createOscillator();
      const echoGain = this.ctx.createGain();
      echo.type = 'triangle';
      echo.frequency.setValueAtTime(1600 * pVar, t + 0.09);
      echo.frequency.exponentialRampToValueAtTime(160, t + 0.22);
      echoGain.gain.setValueAtTime(0.055, t + 0.09);
      echoGain.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
      echo.connect(echoGain);
      echoGain.connect(out);
      echo.start(t + 0.09);
      echo.stop(t + 0.24);
    }
  }

  /** Playful Star Wars astromech binary beeps/whistles or sleek protocol chime. */
  public playDroidBeep(volume = 0.6, isProtocol = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const vol = Math.min(1, Math.max(0.04, volume));
    const t0 = this.ctx.currentTime;
    const noteCount = isProtocol ? 2 : 3 + Math.floor(Math.random() * 4);
    let cursor = t0;
    for (let i = 0; i < noteCount; i++) {
      const dur = isProtocol ? 0.075 : 0.045 + Math.random() * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isProtocol ? 'triangle' : i % 2 === 0 ? 'sine' : 'triangle';
      const f1 = isProtocol ? 520 + i * 210 + Math.random() * 60 : 620 + Math.random() * 2200;
      const f2 = isProtocol ? f1 * 0.94 : 420 + Math.random() * 2400;
      osc.frequency.setValueAtTime(f1, cursor);
      osc.frequency.exponentialRampToValueAtTime(f2, cursor + dur);
      gain.gain.setValueAtTime(0.001, cursor);
      gain.gain.linearRampToValueAtTime(0.068 * vol, cursor + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, cursor + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.01);
      cursor += dur + 0.02 + Math.random() * 0.035;
    }
  }

  /** Formant-filtered ambient alien dialogue bursts for Mos Eisley & Tatooine zones. */
  public playAlienChatter(kind: AmbientVoiceKind, volume = 0.5) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (kind === 'astromech') {
      this.playDroidBeep(volume, false);
      return;
    }
    if (kind === 'protocol') {
      this.playDroidBeep(volume * 0.85, true);
      return;
    }
    const vol = Math.min(1, Math.max(0.04, volume));
    let cursor = this.ctx.currentTime;
    const syllables =
      kind === 'tusken'
        ? 2 + Math.floor(Math.random() * 2)
        : kind === 'jawa'
        ? 3 + Math.floor(Math.random() * 3)
        : 3 + Math.floor(Math.random() * 4);
    const baseFreq =
      kind === 'jawa'
        ? 430
        : kind === 'rodian'
        ? 280
        : kind === 'twilek'
        ? 235
        : kind === 'trandoshan'
        ? 86
        : kind === 'ithorian'
        ? 98
        : kind === 'tusken'
        ? 150
        : kind === 'bith'
        ? 265
        : 118; // huttese

    for (let i = 0; i < syllables; i++) {
      const dur = kind === 'tusken' ? 0.14 + Math.random() * 0.12 : kind === 'jawa' ? 0.065 + Math.random() * 0.05 : 0.075 + Math.random() * 0.09;
      const osc = this.ctx.createOscillator();
      const formant = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = kind === 'twilek' || kind === 'bith' ? 'triangle' : 'sawtooth';
      const p1 = baseFreq * (0.82 + Math.random() * 0.44);
      const p2 = kind === 'tusken' ? p1 * (Math.random() > 0.4 ? 1.38 : 0.68) : p1 * (0.78 + Math.random() * 0.48);
      osc.frequency.setValueAtTime(p1, cursor);
      osc.frequency.exponentialRampToValueAtTime(Math.max(45, p2), cursor + dur);

      formant.type = 'bandpass';
      const fCenter =
        kind === 'jawa'
          ? 1650 + Math.random() * 1100
          : kind === 'rodian'
          ? 1100 + Math.random() * 900
          : kind === 'ithorian'
          ? 340 + Math.random() * 320
          : kind === 'trandoshan'
          ? 420 + Math.random() * 480
          : kind === 'tusken'
          ? 680 + Math.random() * 820
          : 520 + Math.random() * 950;
      formant.frequency.setValueAtTime(fCenter, cursor);
      formant.Q.value = kind === 'ithorian' ? 4.2 : 3.1;

      const peak = (kind === 'trandoshan' || kind === 'huttese' ? 0.095 : 0.068) * vol;
      gain.gain.setValueAtTime(0.001, cursor);
      gain.gain.linearRampToValueAtTime(peak, cursor + dur * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, cursor + dur);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.masterGain);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.015);
      cursor += dur + (kind === 'tusken' ? 0.09 : 0.025 + Math.random() * 0.055);
    }
  }

  public playHolster(drawing: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    if (drawing) {
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.065);
    } else {
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    }
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  public playVentCool() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const dur = 0.28;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2200, t);
    filt.frequency.exponentialRampToValueAtTime(750, t + dur);
    filt.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  public playFootstep(surface: 'stone' | 'sand') {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(surface === 'stone' ? 145 : 92, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.055);
    gain.gain.setValueAtTime(surface === 'stone' ? 0.08 : 0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playHit() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playExplosion(vol = 0.65) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const v = Math.min(1, Math.max(0.1, vol));

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.42);
    subGain.gain.setValueAtTime(0.36 * v, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 0.46);

    const dur = 0.38;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.5);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(720, t);
    lp.frequency.exponentialRampToValueAtTime(140, t + dur);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * v, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(t);
  }

  public playBlip(pitch = 440) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pitch + (Math.random() - 0.5) * 45, t);
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public playDoorTransition() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.28);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playQuestFanfare() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      gain.gain.setValueAtTime(0.14, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.3);
    });
  }

  public playRancorRoar() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(98, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.85);
    osc2.frequency.setValueAtTime(145, t);
    osc2.frequency.exponentialRampToValueAtTime(62, t + 0.82);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(520, t);
    filt.frequency.exponentialRampToValueAtTime(170, t + 0.85);
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.92);
    osc2.stop(t + 0.92);
  }

  public playGateCrash() {
    this.playMetalClank(1.1);
    this.playExplosion(0.85);
  }

  public dispose() {
    if (this.exteriorFadeRaf !== null) {
      cancelAnimationFrame(this.exteriorFadeRaf);
      this.exteriorFadeRaf = null;
    }
    if (this.cantinaFadeRaf !== null) {
      cancelAnimationFrame(this.cantinaFadeRaf);
      this.cantinaFadeRaf = null;
    }
    if (this.exteriorAudio) {
      try {
        this.exteriorAudio.pause();
        this.exteriorAudio.src = '';
      } catch {}
      this.exteriorAudio = null;
    }
    if (this.cantinaAudio) {
      try {
        this.cantinaAudio.pause();
        this.cantinaAudio.src = '';
      } catch {}
      this.cantinaAudio = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      try {
        void this.ctx.close();
      } catch {}
      this.ctx = null;
    }
  }
}

// ============================================================================
// 5. TERRAIN HEIGHT & COLLISION HELPERS
// ============================================================================

function getDesertHeight(x: number, z: number): number {
  // Keep expanded walled Mos Eisley city streets (x in [-92, 96], z in [-26, 108]) level at y = 0
  const plazaDistX = Math.max(0, Math.abs(x - 2) - 94);
  const plazaDistZ = Math.max(0, Math.abs(z - 41) - 67);
  const plazaDist = Math.hypot(plazaDistX, plazaDistZ);
  const blend = THREE.MathUtils.smoothstep(plazaDist, 0, 22);

  const dune1 = Math.sin(x * 0.075 + 0.6) * Math.cos(z * 0.068) * 2.4;
  const dune2 = Math.sin(x * 0.14 - z * 0.11) * 0.85;
  const ridge = Math.max(0, (Math.hypot(x - 2, z - 36) - 118) * 0.28);
  return Math.max(0, (dune1 + dune2 + 1.35) * blend + ridge);
}

function getLandingPadDeckHeight(x: number, z: number): number {
  // Docking Bay 7 pad centered at (26, -10), radius ~9.2m, deck y = 0.24m, West Blast Gate ramp x = 12..17.5, z = -13..-7
  const dx = x - 26;
  const dz = z + 10;
  if (Math.hypot(dx, dz) <= 9.2) return 0.24;
  if (x >= 12 && x <= 17.5 && z >= -13 && z <= -7) {
    return THREE.MathUtils.clamp((x - 12) / 5.5, 0, 1) * 0.24;
  }
  return -1;
}

function getSkyTerraceHeight(x: number, z: number): number {
  return sampleElevatedHeight(x, z);
}

function getGroundHeight(zone: ZoneId, x: number, z: number, currentY = 0): number {
  if (zone === 'cantina' || zone === 'player_house') return 0;
  if (zone === 'casino') return getCasinoHeight(x, z, currentY);
  if (zone === 'jabbas_palace') return getPalaceInteriorHeight(x, z, currentY);
  if (zone === 'jundland') return getJundlandHeight(x, z);
  if (zone === 'mos_espa') return getMosEspaHeight(x, z);
  const terraceY = getSkyTerraceHeight(x, z);
  if (terraceY >= 0) return terraceY;
  const padY = getLandingPadDeckHeight(x, z);
  const sandY = getDesertHeight(x, z);
  return padY >= 0 ? Math.max(padY, sandY) : sandY;
}

// Procedural FFXII/PS2 models imported from ./game/actors.ts and ./game/architecture.ts

// ============================================================================
// 7. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<RetroAudioEngine | null>(null);

  const [started, setStarted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('outer_rim_music_vol_v1');
      if (raw !== null) {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed)) return Math.max(0, Math.min(1, parsed));
      }
    } catch {
      // ignore storage errors
    }
    return 1.0;
  });
  const musicVolumeRef = useRef(musicVolume);
  const [menuTab, setMenuTab] = useState<'gear' | 'class' | 'multiplayer'>('gear');
  const [selectedClass, setSelectedClass] = useState<ClassId>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_class_v1');
      if (isValidClassId(stored)) return stored;
    } catch {
      // ignore storage errors
    }
    return DEFAULT_CLASS_ID;
  });
  const selectedClassRef = useRef<ClassId>(selectedClass);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_player_name_v1');
      if (stored) return sanitizeDisplayName(stored);
    } catch {
      // ignore storage errors
    }
    return `Spacer-${Math.floor(100 + Math.random() * 899)}`;
  });
  const playerNameRef = useRef<string>(playerName);
  const initialInviteRoomRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      Boolean(new URLSearchParams(window.location.search).get('room'))
  );
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('room');
      if (fromUrl && isValidRoomCode(fromUrl)) return normalizeRoomCode(fromUrl);
    }
    return generateRoomCode();
  });
  const roomCodeRef = useRef<string>(roomCode);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('connecting');
  const [mpMode, setMpMode] = useState<MpHostMode>(() =>
    initialInviteRoomRef.current ? 'client' : 'host'
  );
  const [mpSelfId, setMpSelfId] = useState('');
  const [mpHostId, setMpHostId] = useState('');
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerState[]>([]);
  const [mpFeedback, setMpFeedback] = useState<string | null>(null);
  const [partyId, setPartyId] = useState<string | null>(null);
  const [pendingPartyInvite, setPendingPartyInvite] = useState<{ fromId: string; fromName: string } | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessagePayload[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatFocusTrigger, setChatFocusTrigger] = useState(0);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [pendingTradeInvite, setPendingTradeInvite] = useState<{
    tradeId: string;
    fromId: string;
    fromName: string;
  } | null>(null);
  const [tradeSession, setTradeSession] = useState<TradeSessionDTO | null>(null);
  const processedTradeTxRef = useRef<Set<string>>(new Set());
  const [droidPickerOpen, setDroidPickerOpen] = useState(false);
  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<CloudAccountSummary | null>(null);
  const [cloudProfile, setCloudProfile] = useState<CloudSavePayload | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'loading' | 'saving' | 'synced' | 'offline' | 'error'
  >('offline');
  const [cloudAuthBusy, setCloudAuthBusy] = useState(false);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);
  const [cloudLastSavedAt, setCloudLastSavedAt] = useState<string | null>(null);
  const cloudUserRef = useRef<CloudAccountSummary | null>(null);
  const cloudProfileRef = useRef<CloudSavePayload | null>(null);
  const cloudExistsRef = useRef<boolean>(false);
  const cloudLastFingerprintRef = useRef<string>('');
  const cloudSavingRef = useRef<boolean>(false);
  const [titleNameDraft, setTitleNameDraft] = useState<string>(playerName);
  useEffect(() => {
    setTitleNameDraft(playerName);
  }, [playerName]);
  useEffect(() => {
    cloudUserRef.current = cloudUser;
  }, [cloudUser]);
  useEffect(() => {
    cloudProfileRef.current = cloudProfile;
  }, [cloudProfile]);
  const [gamepadConnected, setGamepadConnected] = useState(false);
  const gamepadConnectedRef = useRef(false);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches)
  );
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 720 }
  );
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wideLandscape, setWideLandscape] = useState<boolean>(false);
  const isHandheldWidescreen =
    !isPortrait &&
    (isTouchDevice ||
      gamepadConnected ||
      (viewportSize.w >= 680 && viewportSize.h <= 560));
  const isFullViewport = wideLandscape || isFullscreen || isHandheldWidescreen;
  const isCssRotatedLandscape = false;
  const cssRotatedRef = useRef(false);
  useEffect(() => {
    cssRotatedRef.current = false;
  }, []);
  const modalScrollTouch = useModalTouchScroll(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_touch_v1');
      if (stored !== null) return stored === '1';
    } catch {
      // ignore storage errors
    }
    return typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  });
  const [firstPerson, setFirstPerson] = useState<boolean>(() => {
    try {
      return localStorage.getItem('outer_rim_fpv_v1') === '1';
    } catch {
      return false;
    }
  });
  const [crtEnabled, setCrtEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('outer_rim_crt_v1') === '1';
    } catch {
      return false;
    }
  });
  const [xbox360LightingEnabled, setXbox360LightingEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_x360_lighting_v1');
      return stored === null ? true : stored === '1';
    } catch {
      return true;
    }
  });
  const xbox360LightingRef = useRef(xbox360LightingEnabled);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [glbAssets, setGlbAssets] = useState<GlbAssetMeta[]>([]);
  const [glbManifest, setGlbManifest] = useState<GlbManifest>(() => loadGlbManifest());
  const glbManifestRef = useRef(glbManifest);
  const [glbUploading, setGlbUploading] = useState(false);
  const [glbUploadStatus, setGlbUploadStatus] = useState<string | null>(null);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [glbDiskStatus, setGlbDiskStatus] = useState<PermanentDiskStatus | null>(null);
  const [customCharOverrideName, setCustomCharOverrideName] = useState<string | null>(null);
  const firstPersonRef = useRef(firstPerson);
  const [touchKnob, setTouchKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const touchAnalogRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [touchSprint, setTouchSprint] = useState(false);
  const touchSprintRef = useRef(false);
  const gpSprintToggleRef = useRef(false);
  const isSprintingNowRef = useRef(false);
  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [hud, setHud] = useState<HudSnapshot>({
    zone: 'cantina',
    zoneName: ZONES.cantina.name,
    classId: selectedClass,
    timeLabel: '5:18 PM',
    phaseLabel: 'DUSK',
    hp: PLAYER_CLASSES[selectedClass].baseMaxHp,
    maxHp: PLAYER_CLASSES[selectedClass].baseMaxHp,
    energy: PLAYER_CLASSES[selectedClass].baseMaxEnergy,
    maxEnergy: PLAYER_CLASSES[selectedClass].baseMaxEnergy,
    credits: 80 + PLAYER_CLASSES[selectedClass].starterCreditsBonus,
    questStage: 0,
    questTitle: 'Active Bounty',
    questText: QUESTS.bounty_coil.stages[0].label,
    questSubtext: null,
    questDist: 6,
    discoveredMosEspa: false,
    discoveredDistricts: ['cantina_courtyard'],
    discoveredJundlandLandmarks: [],
    districtBanner: null,
    hasFreeTaxiPass: false,
    taxiFare: 15,
    droidQuestStage: 0,
    carkoonBountyStage: 0,
    companionDroid: null,
    companionCooldown: 0,
    companionBuffSec: 0,
    bactaCount: 1,
    scrapCount: 0,
    jawaUpgrades: { boost: false, speed: false, radar: false },
    inventory: [
      { id: 'dl18_blaster', qty: 1 },
      { id: 'bacta_vial', qty: 1 },
    ],
    radarBlips: [],
    mapMarkers: [],
    playerPos: [0, 0, 10],
    camYaw: 0,
    radarRadius: 40,
    playerTrail: [],
    livePodracers: [],
    vehicle: null,
    timeTrial: {
      active: false,
      countdown: 0,
      elapsedMs: 0,
      gateIndex: 0,
      totalGates: TIME_TRIAL_GATES.length,
      nextGateLabel: TIME_TRIAL_GATES[0].label,
      vehicleKind: 'landspeeder',
      bestLandspeederMs: null,
      bestSwoopMs: null,
      lastRun: null,
    },
    gunDrawn: false,
    ads: false,
    lockReticle: {
      visible: false,
      x: 50,
      y: 50,
      label: '',
      prompt: '',
      isHostile: false,
    },
    speechBubbles: [],
    enemyLabels: [],
    raidBoss: {
      visible: false,
      name: 'Apex Dune Krayt',
      alive: true,
      hp: 720,
      maxHp: 720,
      phase: 1,
      respawnSec: 0,
      aggroName: null,
      aggroIsSelf: false,
      telegraphActive: false,
    },
    downed: {
      active: false,
      secondsLeft: 0,
    },
    podrace: null,
    spectator: {
      seated: false,
      seatLabel: '',
      camMode: 'stand',
      tracksideIdx: 0,
      followName: '',
    },
    toast: null,
  });

  const [dialogue, setDialogue] = useState<{
    npcId: string;
    speaker: string;
    title: string;
    nodeId: string;
    fullText: string;
    shownText: string;
    choices: DialogueNode['choices'];
  } | null>(null);

  const [taxiModalOpen, setTaxiModalOpen] = useState(false);
  const [bettingModalOpen, setBettingModalOpen] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [garageModalOpen, setGarageModalOpen] = useState(false);
  const [jawaModalOpen, setJawaModalOpen] = useState(false);
  const [timeTrialModalOpen, setTimeTrialModalOpen] = useState(false);
  const [leaderboardVehicleTab, setLeaderboardVehicleTab] = useState<VehicleKind>('landspeeder');
  const [leaderboardEntries, setLeaderboardEntries] = useState<TimeTrialLeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [activeGaragePad, setActiveGaragePad] = useState<{ id: string; name: string } | null>(null);
  const [sabaccModalOpen, setSabaccModalOpen] = useState(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('sabacc');
      return t === 'sabacc_center' || t === 'sabacc_west' || t === 'sabacc_east';
    } catch {
      return false;
    }
  });
  const [activeSabaccTableId, setActiveSabaccTableId] = useState<string>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('sabacc');
      if (t === 'sabacc_center' || t === 'sabacc_west' || t === 'sabacc_east') return t;
    } catch {
      // ignore
    }
    return 'sabacc_center';
  });
  const [sabaccTableDTO, setSabaccTableDTO] = useState<SabaccTableDTO | null>(null);
  const [sabaccLastEvent, setSabaccLastEvent] = useState<SabaccTableEvent | null>(null);
  const [sabaccOccupancy, setSabaccOccupancy] = useState<Record<string, number>>({});
  const sabaccOccupancyRef = useRef<Record<string, number>>({});
  const processedSabaccTxRef = useRef<Set<string>>(new Set());
  const [selectedRacerId, setSelectedRacerId] = useState<string>(PODRACER_ROSTER[0].id);
  const [wagerAmount, setWagerAmount] = useState<number>(25);
  const [betPending, setBetPending] = useState<boolean>(false);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [questOpen, setQuestOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(false);
  const [satMapOpen, setSatMapOpen] = useState(false);
  const [mapWaypoint, setMapWaypoint] = useState<MapWaypoint | null>(null);
  const [housing, setHousing] = useState<PlayerHousingState>(() => {
    try {
      const saved = readLocalSave<GameSaveState>(SAVE_KEY);
      return normalizeHousingState(saved?.housing);
    } catch {
      return createDefaultHousingState();
    }
  });
  const [friendHouses, setFriendHouses] = useState<PublishedHouseLayout[]>([]);
  const [houseDoorModalPlot, setHouseDoorModalPlot] = useState<HousingPlotId | null>(null);
  const [visitingOwnerId, setVisitingOwnerId] = useState<string | null>(null);
  const [decorateOpen, setDecorateOpen] = useState(false);
  const [placingItemId, setPlacingItemId] = useState<string | null>(null);
  const [placingMovingUid, setPlacingMovingUid] = useState<string | null>(null);
  const [placingYaw, setPlacingYaw] = useState(0);
  const [placingValid, setPlacingValid] = useState(true);
  const [selectedPlacedUid, setSelectedPlacedUid] = useState<string | null>(null);
  const [stashOpen, setStashOpen] = useState(false);
  const [jukeboxOpen, setJukeboxOpen] = useState(false);
  const [furnitureStoreOpenId, setFurnitureStoreOpenId] = useState<'spaceport' | 'jundland' | 'mos_espa' | null>(null);
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const satMapGeometryRef = useRef<SatMapGeometryRegistry>({});
  const playerTrailRef = useRef<SatMapTrailPoint[]>([]);
  const playerTrailZoneRef = useRef<ZoneId>('cantina');
  const radarLiveStateRef = useRef({
    zone: 'cantina' as ZoneId,
    playerPos: [0, 0, 10] as [number, number, number],
    camYaw: 0,
    radarRadius: 40,
    phaseLabel: 'DAY' as 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT',
    playerTrail: [] as SatMapTrailPoint[],
    livePodracers: [] as SatMapLivePodracer[],
  });
  const [standingsOpen, setStandingsOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [quickBarOpen, setQuickBarOpen] = useState(false);
  const [audioOptionsOpen, setAudioOptionsOpen] = useState(false);
  const [spectatorBarOpen, setSpectatorBarOpen] = useState(false);

  // Mutable ref bridge between React HUD and Three.js loop
  const engineBridgeRef = useRef<{
    triggerAction?: (action: DialogueNode['choices'][number]['action'], nextNode?: string) => void;
    useBacta?: () => void;
    interact?: () => void;
    fire?: () => void;
    saveGame?: () => void;
    loadGame?: () => void;
    resetGame?: () => void;
    setPausedFlag?: (p: boolean) => void;
    setModalLockFlag?: (m: boolean) => void;
    setFirstPersonFlag?: (fp: boolean) => void;
    restoreFirstPersonPreference?: (fp: boolean) => void;
    setXbox360Lighting?: (enabled: boolean) => void;
    syncGlbPlayer?: (cfg: GlbSlotAssignment | null, opts?: { forceReload?: boolean }) => void;
    syncGlbNpcRole?: (slot: GlbCharacterSlot, cfg: GlbSlotAssignment | null) => void;
    syncGlbPlacements?: (placements: GlbZonePlacement[]) => void;
    reloadBlasterGlb?: () => void;
    getPlayerFrontSpawn?: () => { x: number; y: number; z: number; yawDeg: number; zone: ZoneId };
    takeTaxiTo?: (dest: 'spaceport' | 'jundland' | 'mos_espa') => void;
    fastHopDistrict?: (id: MosEisleyDistrictId) => void;
    mountVehicle?: (kind?: VehicleKind) => void;
    dismountVehicle?: () => void;
    startTimeTrial?: (kind?: VehicleKind) => void;
    stopTimeTrial?: () => void;
    buyJawaItem?: (item: JawaBarterItem) => void;
    barterJawaScrap?: (item: JawaBarterItem) => void;
    placePodBet?: (racerId: string, amount: number) => void;
    cancelPodBet?: () => void;
    startPodraceNow?: () => void;
    buySeatTicket?: (seatId: string) => void;
    setSpectatorCamMode?: (mode: SpectatorCamMode) => void;
    cycleTracksideCam?: () => void;
    adjustSpectatorZoom?: (deltaFov: number) => void;
    lookAtPodium?: () => void;
    standUpSeat?: () => void;
    applyCreditsDelta?: (delta: number) => void;
    sabaccJoin?: (tableId: string, stake?: number) => boolean;
    sabaccLeave?: () => void;
    sabaccSetStake?: (stake: number) => void;
    sabaccSetReady?: (ready: boolean) => void;
    sabaccDeal?: (stake?: number) => void;
    sabaccAction?: (action: SabaccActionKind, opts?: { cardIndex?: number; amount?: number }) => void;
    sabaccNextHand?: () => void;
    setPlayerClass?: (classId: ClassId, silent?: boolean) => void;
    setPlayerDisplayName?: (name: string) => void;
    joinRoom?: (code: string) => void;
    createNewRoom?: () => void;
    hostCurrentRoom?: () => void;
    inviteToParty?: (targetId: string) => void;
    respondPartyInvite?: (fromId: string, accept: boolean) => void;
    leaveParty?: () => void;
    claimOrEnterHouse?: (plotId: HousingPlotId) => void;
    relocateHouse?: (plotId: HousingPlotId) => void;
    visitFriendHouse?: (ownerId: string) => void;
    exitHouse?: () => void;
    toggleHouseOpen?: () => void;
    selectHouseCatalogItem?: (itemId: string) => void;
    rotateHouseGhost?: (deltaRad: number) => void;
    confirmHousePlacement?: () => void;
    cancelHousePlacement?: () => void;
    startMoveSelectedHouseItem?: () => void;
    storeSelectedHouseItem?: () => void;
    clearSelectedHouseItem?: () => void;
    resetHouseLayout?: () => void;
    buyStoreItem?: (itemId: string, cost: number) => void;
    stashDepositCredits?: (amount: number) => void;
    stashWithdrawCredits?: (amount: number) => void;
    stashDepositItem?: (itemId: string) => void;
    stashWithdrawItem?: (itemId: string) => void;
    setJukeboxTrack?: (track: JukeboxTrackId) => void;
    selectCompanionDroid?: (cfg: CompanionDroidConfig) => void;
    useCompanionPerk?: () => void;
    sendChat?: (channel: ChatChannel, text: string) => void;
    triggerEmote?: (emoteId: EmoteId) => void;
    requestTrade?: (targetId: string) => void;
    respondTrade?: (tradeId: string, accept: boolean) => void;
    updateTradeOffer?: (tradeId: string, credits: number, items: TradeItemEntry[]) => void;
    setTradeLocked?: (tradeId: string, locked: boolean) => void;
    confirmTrade?: (tradeId: string) => void;
    cancelTrade?: (tradeId: string) => void;
    forceCantinaRespawn?: () => void;
    hasSave?: () => boolean;
    getSaveSnapshot?: () => GameSaveState;
    applyExternalSave?: (save: GameSaveState) => void;
  }>({});

  const refreshTimeTrialLeaderboard = useCallback(async (kind: VehicleKind) => {
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const rows = await fetchTimeTrialLeaderboard(kind, 15);
      setLeaderboardEntries(rows);
    } catch {
      setLeaderboardError('Galactic leaderboard offline — local times still saved.');
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);
  const refreshTimeTrialLeaderboardRef = useRef(refreshTimeTrialLeaderboard);
  useEffect(() => {
    refreshTimeTrialLeaderboardRef.current = refreshTimeTrialLeaderboard;
  }, [refreshTimeTrialLeaderboard]);

  const startedRef = useRef(started);
  const pausedStateRef = useRef(paused);
  const hasDialogueRef = useRef(false);
  const menuTabRef = useRef(menuTab);
  const droidPickerOpenRef = useRef(droidPickerOpen);
  const emoteWheelOpenRef = useRef(emoteWheelOpen);
  const inspectedPlayerIdRef = useRef(inspectedPlayerId);
  const tradeSessionRef = useRef(tradeSession);
  const chatOpenRef = useRef(chatOpen);
  const satMapOpenRef = useRef(satMapOpen);
  const mapWaypointRef = useRef<MapWaypoint | null>(mapWaypoint);
  const housingRef = useRef<PlayerHousingState>(housing);
  const friendHousesRef = useRef<PublishedHouseLayout[]>(friendHouses);
  const houseDoorModalPlotRef = useRef<HousingPlotId | null>(houseDoorModalPlot);
  const visitingOwnerIdRef = useRef<string | null>(visitingOwnerId);
  const decorateOpenRef = useRef(decorateOpen);
  const placingItemIdRef = useRef<string | null>(placingItemId);
  const placingMovingUidRef = useRef<string | null>(placingMovingUid);
  const placingYawRef = useRef(placingYaw);
  const placingPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 4 });
  const placingValidRef = useRef(placingValid);
  const selectedPlacedUidRef = useRef<string | null>(selectedPlacedUid);
  const stashOpenRef = useRef(stashOpen);
  const jukeboxOpenRef = useRef(jukeboxOpen);
  useEffect(() => { housingRef.current = housing; }, [housing]);
  useEffect(() => { friendHousesRef.current = friendHouses; }, [friendHouses]);
  useEffect(() => { houseDoorModalPlotRef.current = houseDoorModalPlot; }, [houseDoorModalPlot]);
  useEffect(() => { visitingOwnerIdRef.current = visitingOwnerId; }, [visitingOwnerId]);
  useEffect(() => { decorateOpenRef.current = decorateOpen; }, [decorateOpen]);
  useEffect(() => { placingItemIdRef.current = placingItemId; }, [placingItemId]);
  useEffect(() => { placingMovingUidRef.current = placingMovingUid; }, [placingMovingUid]);
  useEffect(() => { placingYawRef.current = placingYaw; }, [placingYaw]);
  useEffect(() => { placingValidRef.current = placingValid; }, [placingValid]);
  useEffect(() => { selectedPlacedUidRef.current = selectedPlacedUid; }, [selectedPlacedUid]);
  useEffect(() => { stashOpenRef.current = stashOpen; }, [stashOpen]);
  useEffect(() => { jukeboxOpenRef.current = jukeboxOpen; }, [jukeboxOpen]);
  useEffect(() => {
    startedRef.current = started;
  }, [started]);
  useEffect(() => {
    pausedStateRef.current = paused;
  }, [paused]);
  useEffect(() => {
    hasDialogueRef.current = Boolean(dialogue);
  }, [dialogue]);
  useEffect(() => {
    menuTabRef.current = menuTab;
  }, [menuTab]);
  useEffect(() => {
    droidPickerOpenRef.current = droidPickerOpen;
  }, [droidPickerOpen]);
  useEffect(() => {
    emoteWheelOpenRef.current = emoteWheelOpen;
  }, [emoteWheelOpen]);
  useEffect(() => {
    inspectedPlayerIdRef.current = inspectedPlayerId;
  }, [inspectedPlayerId]);
  useEffect(() => {
    tradeSessionRef.current = tradeSession;
  }, [tradeSession]);
  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);
  useEffect(() => {
    satMapOpenRef.current = satMapOpen;
  }, [satMapOpen]);
  useEffect(() => {
    mapWaypointRef.current = mapWaypoint;
  }, [mapWaypoint]);

  // Keep controller focus locked onto a visible element inside the topmost overlay
  // whenever menus, modals, dialogue, or menu tabs open/change.
  useEffect(() => {
    const anyOverlayOpen =
      !started ||
      paused ||
      Boolean(dialogue) ||
      taxiModalOpen ||
      bettingModalOpen ||
      ticketModalOpen ||
      sabaccModalOpen ||
      garageModalOpen ||
      jawaModalOpen ||
      timeTrialModalOpen ||
      satMapOpen ||
      droidPickerOpen ||
      emoteWheelOpen ||
      Boolean(houseDoorModalPlot) ||
      stashOpen ||
      jukeboxOpen ||
      Boolean(inspectedPlayerId) ||
      Boolean(tradeSession);
    if (!anyOverlayOpen || !gamepadConnected) {
      clearGamepadFocusHighlight();
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      if (!started) {
        ensureFocusInActiveOverlay('[data-start="true"]');
      } else if (droidPickerOpen) {
        ensureFocusInActiveOverlay('[data-gp-selected="true"]', true);
      } else if (dialogue) {
        ensureFocusInActiveOverlay('.modal-scroll button', true);
      } else if (paused) {
        ensureFocusInActiveOverlay(
          menuTab === 'class' ? '[data-gp-selected="true"]' : '.modal-scroll button, .modal-scroll input',
          true
        );
      } else {
        ensureFocusInActiveOverlay(undefined, true);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    started,
    paused,
    dialogue,
    taxiModalOpen,
    bettingModalOpen,
    ticketModalOpen,
    sabaccModalOpen,
    garageModalOpen,
    jawaModalOpen,
    timeTrialModalOpen,
    satMapOpen,
    droidPickerOpen,
    emoteWheelOpen,
    houseDoorModalPlot,
    stashOpen,
    jukeboxOpen,
    inspectedPlayerId,
    tradeSession,
    menuTab,
    gamepadConnected,
  ]);

  const [localSaveSummary, setLocalSaveSummary] = useState<GameSaveState | null>(() =>
    readLocalSave<GameSaveState>(SAVE_KEY)
  );
  const [hasSaveFile, setHasSaveFile] = useState<boolean>(() => Boolean(localSaveSummary));
  const [titleImportOpen, setTitleImportOpen] = useState(false);
  const [titleImportText, setTitleImportText] = useState('');
  const [titleImportMsg, setTitleImportMsg] = useState<string | null>(null);
  const isNativeWebView = useMemo(() => isEmbeddedWebView(), []);
  const localLastFingerprintRef = useRef<string>('');
  const lastCloudAutoSaveAtRef = useRef<number>(0);

  const [apkMeta, setApkMeta] = useState<{
    available: boolean;
    filename: string;
    sizeBytes?: number;
  } | null>(null);

  useEffect(() => {
    const isNativeCapacitor = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    if (isNativeCapacitor) return;
    let cancelled = false;
    fetch('./apk-meta.json', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return null;
        return (await res.json()) as { available?: boolean; filename?: string; sizeBytes?: number };
      })
      .then((data) => {
        if (!cancelled && data && data.available === true && typeof data.filename === 'string' && data.filename) {
          setApkMeta({
            available: true,
            filename: data.filename,
            sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined,
          });
        }
      })
      .catch(() => {
        // APK metadata optional in local/preview environments
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const computeSaveFingerprint = useCallback((p: GameSaveState) => {
    return `${p.zone}|${p.classId ?? ''}|${p.playerName ?? ''}|${p.credits}|${p.questStage}|${
      p.droidQuestStage ?? 0
    }|${p.carkoonBountyStage ?? 0}|${p.discoveredMosEspa ? 1 : 0}|${p.discoveredDistricts?.length ?? 0}|${
      p.inventory.map((i) => `${i.id}:${i.qty}`).join(',')
    }|${p.companionDroid ? `${p.companionDroid.type}:${p.companionDroid.colorId}` : 'none'}|${p.defeatedEnemies.length}|${p.lootedCrates.length}|${
      p.housing
        ? `${p.housing.claimed ? 1 : 0}:${p.housing.plotId}:${p.housing.openToRoom ? 1 : 0}:${p.housing.jukeboxTrack}:${p.housing.placedItems.map((it) => `${it.uid}@${it.x.toFixed(1)},${it.z.toFixed(1)},${it.yaw.toFixed(1)}`).join(';')}:${p.housing.stashCredits}:${p.housing.stashItems.map((s) => `${s.id}x${s.qty}`).join(',')}`
        : 'nohouse'
    }`;
  }, []);

  const persistToCloud = useCallback(
    async (uid: string, rawSave: GameSaveState, label?: string) => {
      if (cloudSavingRef.current) return false;
      cloudSavingRef.current = true;
      setCloudSyncStatus('saving');
      try {
        const cloudPayload: CloudSavePayload = {
          zone: rawSave.zone,
          playerPos: rawSave.playerPos,
          playerYaw: rawSave.playerYaw,
          classId: isValidClassId(rawSave.classId) ? rawSave.classId : DEFAULT_CLASS_ID,
          playerName: sanitizeDisplayName(rawSave.playerName || playerNameRef.current),
          hp: rawSave.hp,
          maxHp: rawSave.maxHp,
          energy: rawSave.energy,
          maxEnergy: rawSave.maxEnergy,
          energyRegenBonus: rawSave.energyRegenBonus,
          credits: rawSave.credits,
          questStage: rawSave.questStage,
          droidQuestStage: rawSave.droidQuestStage ?? 0,
          carkoonBountyStage: rawSave.carkoonBountyStage ?? 0,
          companionDroid: rawSave.companionDroid ?? null,
          discoveredMosEspa: Boolean(rawSave.discoveredMosEspa),
          discoveredDistricts: rawSave.discoveredDistricts ?? ['cantina_courtyard'],
          dayTime: typeof rawSave.dayTime === 'number' ? rawSave.dayTime : 0.35,
          inventory: rawSave.inventory,
          defeatedEnemies: rawSave.defeatedEnemies,
          lootedCrates: rawSave.lootedCrates,
          savedAt: rawSave.savedAt || new Date().toLocaleTimeString(),
        };
        await saveCloudCharacterProfile(uid, cloudPayload, cloudExistsRef.current);
        cloudExistsRef.current = true;
        cloudLastFingerprintRef.current = computeSaveFingerprint(rawSave);
        setCloudProfile(cloudPayload);
        setCloudLastSavedAt(cloudPayload.savedAt);
        setCloudSyncStatus('synced');
        setHasSaveFile(true);
        if (label) setSaveFeedback(label);
        return true;
      } catch (err) {
        setCloudSyncStatus('error');
        setSaveFeedback(err instanceof Error ? 'Cloud sync failed — local datapad kept' : 'Cloud sync error');
        return false;
      } finally {
        cloudSavingRef.current = false;
      }
    },
    [computeSaveFingerprint]
  );
  const persistToCloudRef = useRef(persistToCloud);
  useEffect(() => {
    persistToCloudRef.current = persistToCloud;
  }, [persistToCloud]);

  // Subscribe to Firebase Auth & hydrate Cloud Character Profile
  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      if (!user) {
        setCloudUser(null);
        setCloudProfile(null);
        cloudExistsRef.current = false;
        cloudLastFingerprintRef.current = '';
        setCloudSyncStatus('offline');
        setCloudLastSavedAt(null);
        return;
      }

      setCloudAuthError(null);
      const summary: CloudAccountSummary = {
        uid: user.uid,
        displayName: user.displayName || 'Outer Rim Spacer',
        email: user.email || '',
        photoURL: user.photoURL || null,
      };
      setCloudUser(summary);
      setCloudSyncStatus('loading');

      void (async () => {
        try {
          try {
            await syncPrivateAccountRecord(user);
          } catch {
            // Non-blocking: still hydrate character profile so cloudExistsRef stays accurate
          }
          const remote = await loadCloudCharacterProfile(user.uid);
          if (remote) {
            cloudExistsRef.current = true;
            cloudLastFingerprintRef.current = computeSaveFingerprint(remote);
            setCloudProfile(remote);
            setCloudLastSavedAt(remote.savedAt);
            setCloudSyncStatus('synced');
            setHasSaveFile(true);
            try {
              localStorage.setItem(SAVE_KEY, JSON.stringify(remote));
            } catch {
              // ignore quota errors
            }
            if (!startedRef.current) {
              engineBridgeRef.current.setPlayerClass?.(remote.classId, true);
              engineBridgeRef.current.setPlayerDisplayName?.(remote.playerName);
            }
          } else {
            cloudExistsRef.current = false;
            // Migrate existing localStorage run into cloud automatically on first sign-in
            let migrated = false;
            try {
              const rawLocal = localStorage.getItem(SAVE_KEY);
              if (rawLocal) {
                const parsed = JSON.parse(rawLocal) as GameSaveState;
                migrated = await persistToCloud(user.uid, parsed, 'Local save migrated to Cloud');
              }
            } catch {
              migrated = false;
            }
            if (!migrated) {
              setCloudSyncStatus('synced');
              const suggested = sanitizeDisplayName(user.displayName?.split(' ')[0] || playerNameRef.current);
              if (!startedRef.current) {
                engineBridgeRef.current.setPlayerDisplayName?.(suggested);
              }
            }
          }
        } catch {
          setCloudSyncStatus('error');
        }
      })();
    });
    return unsub;
  }, [computeSaveFingerprint, persistToCloud]);

  // Automatic Device Save (always active — works offline, GitHub Pages & APK without login)
  // Plus optional background Cloud Save every 15s when signed into Google on an authorized host.
  useEffect(() => {
    if (!started) return;
    const flushLocalSave = (allowCloud: boolean) => {
      const snap = engineBridgeRef.current.getSaveSnapshot?.();
      if (!snap) return;
      const fp = computeSaveFingerprint(snap);
      if (fp !== localLastFingerprintRef.current) {
        if (writeLocalSave(snap, SAVE_KEY)) {
          localLastFingerprintRef.current = fp;
          setHasSaveFile(true);
          setLocalSaveSummary(snap);
        }
      }
      if (
        allowCloud &&
        cloudUser &&
        !cloudSavingRef.current &&
        fp !== cloudLastFingerprintRef.current &&
        Date.now() - lastCloudAutoSaveAtRef.current >= 15000
      ) {
        lastCloudAutoSaveAtRef.current = Date.now();
        void persistToCloud(cloudUser.uid, snap);
      }
    };

    const timer = window.setInterval(() => flushLocalSave(true), 10000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushLocalSave(false);
    };
    const onPageHide = () => flushLocalSave(false);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [started, cloudUser, computeSaveFingerprint, persistToCloud]);

  const handleGetSaveSnapshot = useCallback((): GameSaveState | null => {
    const live = engineBridgeRef.current.getSaveSnapshot?.();
    if (live) {
      writeLocalSave(live, SAVE_KEY);
      localLastFingerprintRef.current = computeSaveFingerprint(live);
      setHasSaveFile(true);
      setLocalSaveSummary(live);
      return live;
    }
    return readLocalSave<GameSaveState>(SAVE_KEY);
  }, [computeSaveFingerprint]);

  const handleExportSaveFile = useCallback(() => {
    const snap = handleGetSaveSnapshot();
    if (!snap) {
      setSaveFeedback('No save data to export yet');
      return;
    }
    try {
      downloadSaveJsonFile(snap, 'outer-rim-save.json');
      setSaveFeedback(`Exported save (${snap.savedAt})`);
    } catch {
      setSaveFeedback('Download unavailable — use Copy Code');
    }
  }, [handleGetSaveSnapshot]);

  const handleGetSaveCode = useCallback((): string | null => {
    const snap = handleGetSaveSnapshot();
    if (!snap) return null;
    try {
      return encodeSaveCode(snap);
    } catch {
      return null;
    }
  }, [handleGetSaveSnapshot]);

  const handleImportSaveRaw = useCallback(
    (raw: string, autoStart = false): boolean => {
      const parsed = decodeSaveInput<GameSaveState>(raw);
      if (!parsed) {
        const msg = 'Invalid save file or code';
        setSaveFeedback(msg);
        setTitleImportMsg(msg);
        return false;
      }
      writeLocalSave(parsed, SAVE_KEY);
      localLastFingerprintRef.current = computeSaveFingerprint(parsed);
      setHasSaveFile(true);
      setLocalSaveSummary(parsed);
      engineBridgeRef.current.applyExternalSave?.(parsed);
      const okMsg = `Imported ${ZONES[parsed.zone]?.name ?? parsed.zone} (${parsed.credits} CR)`;
      setSaveFeedback(okMsg);
      setTitleImportMsg(okMsg);
      setTitleImportOpen(false);
      setTitleImportText('');
      if (autoStart) {
        setStarted(true);
      } else {
        setPaused(false);
      }
      return true;
    },
    [computeSaveFingerprint]
  );

  const handleCloudSignIn = useCallback(async () => {
    setCloudAuthBusy(true);
    setCloudAuthError(null);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setCloudAuthError(msg);
      setSaveFeedback(msg);
    } finally {
      setCloudAuthBusy(false);
    }
  }, []);

  const handleCloudSignOut = useCallback(async () => {
    setCloudAuthBusy(true);
    setCloudAuthError(null);
    try {
      await signOutCloudAccount();
      setSaveFeedback('Signed out · Local datapad active');
    } finally {
      setCloudAuthBusy(false);
    }
  }, []);

  useEffect(() => {
    document.body.dataset.state = !started ? 'title' : paused ? 'paused' : 'playing';
  }, [started, paused]);

  // Typewriter dialogue progression
  useEffect(() => {
    if (!dialogue) return;
    if (dialogue.shownText.length >= dialogue.fullText.length) return;
    const timer = window.setTimeout(() => {
      setDialogue((prev) => {
        if (!prev) return null;
        const nextLen = Math.min(prev.fullText.length, prev.shownText.length + 2);
        const npc = NPCS[prev.npcId];
        if (nextLen % 4 === 0) {
          audioRef.current?.playBlip(npc?.voicePitch ?? 440);
        }
        return { ...prev, shownText: prev.fullText.slice(0, nextLen) };
      });
    }, 22);
    return () => window.clearTimeout(timer);
  }, [dialogue]);

  // Sync paused and modal-lock state into engine loop
  useEffect(() => {
    engineBridgeRef.current.setPausedFlag?.(paused || Boolean(dialogue));
  }, [paused, dialogue]);

  useEffect(() => {
    engineBridgeRef.current.setModalLockFlag?.(
      taxiModalOpen ||
        bettingModalOpen ||
        ticketModalOpen ||
        sabaccModalOpen ||
        garageModalOpen ||
        jawaModalOpen ||
        timeTrialModalOpen ||
        satMapOpen ||
        droidPickerOpen ||
        emoteWheelOpen ||
        Boolean(houseDoorModalPlot) ||
        stashOpen ||
        jukeboxOpen ||
        Boolean(inspectedPlayerId) ||
        Boolean(tradeSession)
    );
  }, [
    taxiModalOpen,
    bettingModalOpen,
    ticketModalOpen,
    sabaccModalOpen,
    garageModalOpen,
    jawaModalOpen,
    timeTrialModalOpen,
    satMapOpen,
    droidPickerOpen,
    emoteWheelOpen,
    houseDoorModalPlot,
    stashOpen,
    jukeboxOpen,
    inspectedPlayerId,
    tradeSession,
  ]);

  // Keep live radar animation ref synchronized without restarting rAF
  radarLiveStateRef.current = {
    zone: hud.zone,
    playerPos: hud.playerPos,
    camYaw: hud.camYaw,
    radarRadius: hud.radarRadius,
    phaseLabel: hud.phaseLabel,
    playerTrail: hud.playerTrail,
    livePodracers: hud.livePodracers,
  };

  // Live animated orbital satellite terrain + sweep + trail behind the circular HUD radar
  useEffect(() => {
    if (!radarOpen || !started) return;
    let rafId = 0;

    const renderRadar = (nowMs: number) => {
      const canvas = radarCanvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const size = 96;
        if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
          canvas.width = size * dpr;
          canvas.height = size * dpr;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const s = radarLiveStateRef.current;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#090604';
          ctx.fillRect(0, 0, size, size);

          const floor: 'upper' | 'pit' = s.playerPos[1] < -3.5 ? 'pit' : 'upper';
          const satCanvas = getSatelliteMapCanvas(
            s.zone,
            getDesertHeight,
            floor,
            satMapGeometryRef.current
          );
          const bounds = ZONE_MAP_BOUNDS[s.zone];
          const pxPerMeter = (size * 0.46) / Math.max(1, s.radarRadius);
          const drawW = (bounds.maxX - bounds.minX) * pxPerMeter;
          const drawH = (bounds.maxZ - bounds.minZ) * pxPerMeter;
          const drawX = (bounds.minX - s.playerPos[0]) * pxPerMeter;
          const drawY = (bounds.minZ - s.playerPos[2]) * pxPerMeter;

          ctx.save();
          ctx.translate(size / 2, size / 2);
          ctx.rotate(s.camYaw);
          ctx.imageSmoothingEnabled = true;
          ctx.globalAlpha = 0.92;
          ctx.drawImage(satCanvas, drawX, drawY, drawW, drawH);

          // Live player breadcrumb trail drawn in exact rotated world space
          if (s.playerTrail.length > 1) {
            ctx.lineCap = 'round';
            for (let i = 1; i < s.playerTrail.length; i += 1) {
              const p0 = s.playerTrail[i - 1];
              const p1 = s.playerTrail[i];
              const alpha = (i / s.playerTrail.length) * 0.65;
              ctx.strokeStyle = `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo((p0.x - s.playerPos[0]) * pxPerMeter, (p0.z - s.playerPos[2]) * pxPerMeter);
              ctx.lineTo((p1.x - s.playerPos[0]) * pxPerMeter, (p1.z - s.playerPos[2]) * pxPerMeter);
              ctx.stroke();
            }
          }

          // Live podracers zooming near Arena inside circular radar
          if (s.zone === 'mos_espa' && s.livePodracers.length > 0) {
            for (const pod of s.livePodracers) {
              if (pod.dnf) continue;
              const rx = (pod.x - s.playerPos[0]) * pxPerMeter;
              const ry = (pod.z - s.playerPos[2]) * pxPerMeter;
              if (Math.hypot(rx, ry) > size * 0.5) continue;
              ctx.beginPath();
              ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
              ctx.fillStyle = pod.color;
              ctx.fill();
            }
          }
          ctx.restore();

          // Live Tatooine day/night tint
          if (s.phaseLabel === 'NIGHT') {
            ctx.fillStyle = 'rgba(14, 24, 58, 0.36)';
            ctx.fillRect(0, 0, size, size);
          } else if (s.phaseLabel === 'DUSK') {
            ctx.fillStyle = 'rgba(110, 38, 18, 0.18)';
            ctx.fillRect(0, 0, size, size);
          }

          // Rotating orbital radar sweep beam
          const sweepA = (nowMs * 0.0012) % (Math.PI * 2);
          ctx.save();
          ctx.translate(size / 2, size / 2);
          ctx.fillStyle = 'rgba(34, 211, 238, 0.11)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, size * 0.5, sweepA - 0.55, sweepA);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(sweepA) * size * 0.5, Math.sin(sweepA) * size * 0.5);
          ctx.stroke();
          ctx.restore();

          // Subtle amber edge vignette tying terrain into circular bezel
          const grad = ctx.createRadialGradient(
            size / 2,
            size / 2,
            size * 0.24,
            size / 2,
            size / 2,
            size * 0.5
          );
          grad.addColorStop(0, 'rgba(13, 8, 5, 0.03)');
          grad.addColorStop(1, 'rgba(13, 8, 5, 0.62)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, size, size);
        }
      }
      rafId = window.requestAnimationFrame(renderRadar);
    };

    rafId = window.requestAnimationFrame(renderRadar);
    return () => window.cancelAnimationFrame(rafId);
  }, [radarOpen, started]);

  const mutedRef = useRef(false);
  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleMusicVolumeChange = useCallback((nextRaw: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(nextRaw) ? nextRaw : 1));
    musicVolumeRef.current = clamped;
    setMusicVolume(clamped);
    audioRef.current?.setMusicVolume(clamped);
    try {
      localStorage.setItem('outer_rim_music_vol_v1', clamped.toFixed(2));
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTouchControls = useCallback(() => {
    setTouchEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('outer_rim_touch_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next) {
        touchAnalogRef.current = { x: 0, y: 0 };
        setTouchKnob({ x: 0, y: 0, active: false });
      }
      return next;
    });
  }, []);

  const toggleFirstPerson = useCallback(() => {
    setFirstPerson((prev) => {
      const next = !prev;
      firstPersonRef.current = next;
      try {
        localStorage.setItem('outer_rim_fpv_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      engineBridgeRef.current.setFirstPersonFlag?.(next);
      return next;
    });
  }, []);
  const toggleFirstPersonRef = useRef(toggleFirstPerson);
  useEffect(() => {
    toggleFirstPersonRef.current = toggleFirstPerson;
  }, [toggleFirstPerson]);

  const toggleCrtFilter = useCallback(() => {
    setCrtEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('outer_rim_crt_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleXbox360Lighting = useCallback(() => {
    setXbox360LightingEnabled((prev) => {
      const next = !prev;
      xbox360LightingRef.current = next;
      try {
        localStorage.setItem('outer_rim_x360_lighting_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      engineBridgeRef.current.setXbox360Lighting?.(next);
      return next;
    });
  }, []);

  // Load permanent project GLB models & check IndexedDB binary override on mount
  useEffect(() => {
    let active = true;
    void Promise.all([fetchPermanentModels(), loadSavedCharacterGlbRecord()]).then(
      ([payload, savedIdbRecord]) => {
        if (!active) return;
        let nextAssets = payload.assets;
        const nextSlots = { ...payload.slots };

        if (savedIdbRecord && savedIdbRecord.arrayBuffer.byteLength >= 12) {
          const overrideName =
            savedIdbRecord.meta.name ||
            savedIdbRecord.meta.filename?.replace(/\.(glb|fbx)$/i, '') ||
            'Custom Character';
          setCustomCharOverrideName(overrideName);

          const idbAsset: GlbAssetMeta = {
            id: INDEXEDDB_PLAYER_ASSET_ID,
            name: `${overrideName} (Saved in IndexedDB)`,
            category: 'character',
            format: savedIdbRecord.meta.format ?? 'glb',
            source: 'upload',
            filename: savedIdbRecord.meta.filename || 'custom_character.glb',
            sizeBytes: savedIdbRecord.arrayBuffer.byteLength,
            addedAt: savedIdbRecord.meta.updatedAt || Date.now(),
            triangles: savedIdbRecord.meta.triangles ?? 0,
            dimensions: savedIdbRecord.meta.dimensions ?? [1, 1.78, 1],
            boneNames: savedIdbRecord.meta.boneNames ?? [],
            clipNames: savedIdbRecord.meta.clipNames ?? [],
          };
          nextAssets = [idbAsset, ...nextAssets.filter((a) => a.id !== INDEXEDDB_PLAYER_ASSET_ID)];
          nextSlots.player = {
            assetId: INDEXEDDB_PLAYER_ASSET_ID,
            scale: 1,
            yOffset: 0,
            yawOffsetDeg: 0,
            clipMap: {},
          };
        } else {
          setCustomCharOverrideName(null);
        }

        setGlbAssets(nextAssets);
        if (payload.diskStatus) setGlbDiskStatus(payload.diskStatus);
        else setGlbDiskStatus(null);
        const nextManifest: GlbManifest = {
          slots: nextSlots,
          placements: payload.placements,
        };
        glbManifestRef.current = nextManifest;
        setGlbManifest(nextManifest);
        engineBridgeRef.current.syncGlbPlayer?.(nextManifest.slots.player ?? null);
        (Object.keys(nextManifest.slots) as GlbCharacterSlot[]).forEach((slot) => {
          if (slot !== 'player') {
            engineBridgeRef.current.syncGlbNpcRole?.(slot, nextManifest.slots[slot] ?? null);
          }
        });
        engineBridgeRef.current.syncGlbPlacements?.(nextManifest.placements);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // Lock camera/gameplay inputs while GLB Model Manager modal is open
  useEffect(() => {
    engineBridgeRef.current.setModalLockFlag?.(modelsOpen);
  }, [modelsOpen]);

  const commitGlbManifest = useCallback((next: GlbManifest) => {
    glbManifestRef.current = next;
    setGlbManifest(next);
    saveGlbManifest(next);
  }, []);

  const handleGlbUpload = useCallback(
    async (
      inputFiles: File | File[],
      category: GlbCategory,
      wireTarget?: ModelUploadWireTarget,
      canonicalSlot?: CanonicalModelSlot
    ) => {
      const files = Array.isArray(inputFiles) ? inputFiles : [inputFiles];
      if (files.length === 0) return;

      setGlbError(null);
      setGlbUploadStatus('Reading selected files...');
      setGlbUploading(true);
      try {
        const items: Array<{ name: string; data: Blob | ArrayBuffer; sizeBytes: number }> = [];
        const notes: string[] = [];

        for (const file of files) {
          const headBuf = await file.slice(0, Math.min(4, file.size)).arrayBuffer();
          const head = new Uint8Array(headBuf);
          if (isZipArchiveFile(file, head)) {
            setGlbUploadStatus(`Unzipping ${file.name}...`);
            const buffer = await file.arrayBuffer();
            const extracted = await extractModelFilesFromZip(buffer);
            for (const entry of extracted.entries) {
              items.push({ name: entry.name, data: entry.buffer, sizeBytes: entry.buffer.byteLength });
            }
            if (extracted.entries.length === 0) {
              notes.push(`No .fbx or .glb files found in ${file.name}`);
            } else if (extracted.skippedTooLargeCount > 0) {
              notes.push(
                `${extracted.skippedTooLargeCount} oversized entry skipped in ${file.name}`
              );
            }
          } else if (/\.(glb|fbx)$/i.test(file.name)) {
            items.push({ name: file.name, data: file, sizeBytes: file.size });
          } else {
            notes.push(`Skipped unsupported file ${file.name}`);
          }
        }

        if (items.length === 0) {
          setGlbError(
            notes[0] || 'Please choose .glb, .fbx, or a .zip archive containing .fbx/.glb files.'
          );
          setGlbUploadStatus(null);
          return;
        }

        const uploadedAssets: Array<{ asset: GlbAssetMeta; filename: string }> = [];
        let latestPayload: PermanentModelsPayload | null = null;
        let savedCharacterOverrideMeta: GlbAssetMeta | null = null;
        const failedItems: string[] = [];

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const prefix = items.length > 1 ? `[${i + 1}/${items.length}] ` : '';
          setGlbUploadStatus(`${prefix}Inspecting ${item.name}...`);
          try {
            const info = await inspectModelFile(item.data, item.name);
            const effectiveCategory: GlbCategory =
              category === 'animation'
                ? 'animation'
                : info.format === 'fbx' && info.triangles === 0 && info.clipNames.length > 0
                ? 'animation'
                : category;

            // Canonical permanent game-file upload (Stormtrooper / E-11 Blaster / Cantina / Market & Props / Buildings Pack)
            if (canonicalSlot) {
              const isPropsPackSlot = canonicalSlot === 'mos_eisley_pack';
              const isBuildingsPackSlot = canonicalSlot === 'mos_eisley_buildings';
              const isPackSlot = isPropsPackSlot || isBuildingsPackSlot;
              const isMultiPackUpload = isPackSlot && (items.length > 1 || info.format !== 'glb');
              if (!isPackSlot && info.format !== 'glb') {
                throw new Error('Please choose a valid .glb binary file for permanent default slots.');
              }
              const rawBuffer =
                item.data instanceof ArrayBuffer ? item.data : await item.data.arrayBuffer();
              const cleanTitle = item.name.replace(/\.(glb|fbx)$/i, '');
              const looksLikeProp = /crate|barrel|lamp|light|vaporator|table|chair|stool|stall|antenna|dish|droid|speeder|sign|debris|junk|prop|cargo|box|pipe|vent|tarp|banner|rock|boulder|pot|jar|canister/i.test(
                item.name
              );
              const slotCat: GlbCategory =
                canonicalSlot === 'player'
                  ? 'character'
                  : canonicalSlot === 'blaster'
                  ? 'prop'
                  : isPropsPackSlot && looksLikeProp
                  ? 'prop'
                  : 'building';
              setGlbUploadStatus(`${prefix}Saving ${item.name} permanently to public/models/...`);
              try {
                const res = await uploadPermanentGlbAsset(
                  {
                    name: cleanTitle,
                    category: slotCat,
                    format: info.format,
                    sizeBytes: rawBuffer.byteLength,
                    triangles: info.triangles,
                    dimensions: info.dimensions,
                    boneNames: info.boneNames,
                    clipNames: info.clipNames,
                  },
                  item.name,
                  rawBuffer,
                  (pct, loaded, total) => {
                    const totalMb = (total / (1024 * 1024)).toFixed(1);
                    const loadedMb = (loaded / (1024 * 1024)).toFixed(1);
                    setGlbUploadStatus(
                      total > 8 * 1024 * 1024
                        ? `${prefix}Saving permanently to public/models/... ${pct}% (${loadedMb} / ${totalMb} MB)`
                        : `${prefix}Saving permanently to public/models/... ${pct}%`
                    );
                  },
                  isMultiPackUpload ? undefined : canonicalSlot,
                  isMultiPackUpload
                    ? isBuildingsPackSlot
                      ? 'mos_eisley_buildings'
                      : 'mos_eisley_pack'
                    : undefined
                );
                clearGlbCache(res.asset.id);
                if (res.diskStatus) setGlbDiskStatus(res.diskStatus);
                latestPayload = res.payload;
                uploadedAssets.push({ asset: res.asset, filename: res.asset.filename || item.name });

                if (canonicalSlot === 'player') {
                  await clearSavedCharacterGlb();
                  revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
                  clearGlbCache(INDEXEDDB_PLAYER_ASSET_ID);
                  setCustomCharOverrideName(null);
                  const nextManifest: GlbManifest = {
                    slots: { ...res.payload.slots },
                    placements: res.payload.placements,
                  };
                  glbManifestRef.current = nextManifest;
                  setGlbManifest(nextManifest);
                  engineBridgeRef.current.syncGlbPlayer?.(nextManifest.slots.player ?? null, {
                    forceReload: true,
                  });
                } else if (canonicalSlot === 'blaster') {
                  clearE11BlasterCache();
                  engineBridgeRef.current.reloadBlasterGlb?.();
                } else if (canonicalSlot === 'cantina') {
                  const nextManifest: GlbManifest = {
                    slots: { ...res.payload.slots },
                    placements: res.payload.placements,
                  };
                  glbManifestRef.current = nextManifest;
                  setGlbManifest(nextManifest);
                  engineBridgeRef.current.syncGlbPlacements?.(nextManifest.placements);
                }
                continue;
              } catch (serverErr) {
                const msg =
                  serverErr instanceof Error ? serverErr.message : 'Server upload failed.';
                if (canonicalSlot === 'player') {
                  await storeGlbModel(ACTIVE_CHARACTER_IDB_SLOT, rawBuffer, {
                    filename: item.name,
                    name: cleanTitle,
                    format: 'glb',
                    triangles: info.triangles,
                    dimensions: info.dimensions,
                    boneNames: info.boneNames,
                    clipNames: info.clipNames,
                  });
                  clearGlbCache(INDEXEDDB_PLAYER_ASSET_ID);
                  setCustomCharOverrideName(cleanTitle);
                  savedCharacterOverrideMeta = {
                    id: INDEXEDDB_PLAYER_ASSET_ID,
                    name: `${cleanTitle} (Local Browser Only)`,
                    category: 'character',
                    format: 'glb',
                    source: 'upload',
                    filename: item.name,
                    sizeBytes: rawBuffer.byteLength,
                    addedAt: Date.now(),
                    triangles: info.triangles,
                    dimensions: info.dimensions,
                    boneNames: info.boneNames,
                    clipNames: info.clipNames,
                  };
                  const overridePlayerSlot: GlbSlotAssignment = {
                    assetId: INDEXEDDB_PLAYER_ASSET_ID,
                    scale: 1,
                    yOffset: 0,
                    yawOffsetDeg: 0,
                    clipMap: {},
                  };
                  const nextManifest: GlbManifest = {
                    ...glbManifestRef.current,
                    slots: { ...glbManifestRef.current.slots, player: overridePlayerSlot },
                  };
                  glbManifestRef.current = nextManifest;
                  setGlbManifest(nextManifest);
                  engineBridgeRef.current.syncGlbPlayer?.(overridePlayerSlot, { forceReload: true });
                  failedItems.push(
                    `NOT saved to public/models/ (${msg}). Saved locally on this device only — upload from the Dev App URL to bake it into the game.`
                  );
                } else {
                  failedItems.push(
                    `NOT saved to public/models/ (${msg}). Open the Dev App URL to upload permanently.`
                  );
                }
                continue;
              }
            }

            // When uploading a character .glb, persist its binary ArrayBuffer to IndexedDB and swap immediately
            if (effectiveCategory === 'character' && info.format === 'glb') {
              setGlbUploadStatus(`${prefix}Saving ${item.name} to IndexedDB...`);
              const rawBuffer =
                item.data instanceof ArrayBuffer ? item.data : await item.data.arrayBuffer();
              const cleanTitle = item.name.replace(/\.(glb|fbx)$/i, '');
              await storeGlbModel(ACTIVE_CHARACTER_IDB_SLOT, rawBuffer, {
                filename: item.name,
                name: cleanTitle,
                format: 'glb',
                triangles: info.triangles,
                dimensions: info.dimensions,
                boneNames: info.boneNames,
                clipNames: info.clipNames,
              });
              clearGlbCache(INDEXEDDB_PLAYER_ASSET_ID);
              setCustomCharOverrideName(cleanTitle);

              savedCharacterOverrideMeta = {
                id: INDEXEDDB_PLAYER_ASSET_ID,
                name: `${cleanTitle} (Saved in IndexedDB)`,
                category: 'character',
                format: 'glb',
                source: 'upload',
                filename: item.name,
                sizeBytes: rawBuffer.byteLength,
                addedAt: Date.now(),
                triangles: info.triangles,
                dimensions: info.dimensions,
                boneNames: info.boneNames,
                clipNames: info.clipNames,
              };

              const overridePlayerSlot: GlbSlotAssignment = {
                assetId: INDEXEDDB_PLAYER_ASSET_ID,
                scale: 1,
                yOffset: 0,
                yawOffsetDeg: 0,
                clipMap: {},
              };
              const curManifest = glbManifestRef.current;
              const nextManifest: GlbManifest = {
                ...curManifest,
                slots: {
                  ...curManifest.slots,
                  player: overridePlayerSlot,
                },
              };
              glbManifestRef.current = nextManifest;
              setGlbManifest(nextManifest);
              engineBridgeRef.current.syncGlbPlayer?.(overridePlayerSlot, { forceReload: true });

              // Also mirror to dev server disk library when running with Express backend
              try {
                const res = await uploadPermanentGlbAsset(
                  {
                    name: cleanTitle,
                    category: effectiveCategory,
                    format: info.format,
                    sizeBytes: item.sizeBytes,
                    triangles: info.triangles,
                    dimensions: info.dimensions,
                    boneNames: info.boneNames,
                    clipNames: info.clipNames,
                  },
                  item.name,
                  rawBuffer,
                  (pct, loaded, total) => {
                    const totalMb = (total / (1024 * 1024)).toFixed(1);
                    const loadedMb = (loaded / (1024 * 1024)).toFixed(1);
                    setGlbUploadStatus(
                      total > 8 * 1024 * 1024
                        ? `${prefix}Syncing ${item.name} to public/models/... ${pct}% (${loadedMb} / ${totalMb} MB)`
                        : `${prefix}Syncing ${item.name} to public/models/... ${pct}%`
                    );
                  }
                );
                clearGlbCache(res.asset.id);
                if (res.diskStatus) setGlbDiskStatus(res.diskStatus);
                latestPayload = res.payload;
              } catch (serverErr) {
                const msg =
                  serverErr instanceof Error ? serverErr.message : 'backend unavailable';
                failedItems.push(
                  `${item.name} saved locally on this device ONLY (could not write to public/models/: ${msg})`
                );
              }

              uploadedAssets.push({ asset: savedCharacterOverrideMeta, filename: item.name });
              continue;
            }

            const res = await uploadPermanentGlbAsset(
              {
                name: item.name.replace(/\.(glb|fbx)$/i, ''),
                category: effectiveCategory,
                format: info.format,
                sizeBytes: item.sizeBytes,
                triangles: info.triangles,
                dimensions: info.dimensions,
                boneNames: info.boneNames,
                clipNames: info.clipNames,
              },
              item.name,
              item.data,
              (pct, loaded, total) => {
                const totalMb = (total / (1024 * 1024)).toFixed(1);
                const loadedMb = (loaded / (1024 * 1024)).toFixed(1);
                setGlbUploadStatus(
                  total > 8 * 1024 * 1024
                    ? `${prefix}Uploading ${item.name}... ${pct}% (${loadedMb} / ${totalMb} MB)`
                    : `${prefix}Uploading ${item.name}... ${pct}%`
                );
              }
            );
            clearGlbCache(res.asset.id);
            if (res.diskStatus) setGlbDiskStatus(res.diskStatus);
            latestPayload = res.payload;
            uploadedAssets.push({ asset: res.asset, filename: item.name });
          } catch (itemErr) {
            failedItems.push(
              `${item.name} (${itemErr instanceof Error ? itemErr.message : 'invalid file'})`
            );
          }
        }

        if (latestPayload) {
          const mergedAssets = savedCharacterOverrideMeta
            ? [
                savedCharacterOverrideMeta,
                ...latestPayload.assets.filter((a) => a.id !== INDEXEDDB_PLAYER_ASSET_ID),
              ]
            : latestPayload.assets;
          setGlbAssets(mergedAssets);
          if (latestPayload.diskStatus) setGlbDiskStatus(latestPayload.diskStatus);
          const nextManifest: GlbManifest = {
            slots: savedCharacterOverrideMeta
              ? { ...latestPayload.slots, player: glbManifestRef.current.slots.player }
              : { ...latestPayload.slots },
            placements: latestPayload.placements,
          };

          // Optional one-tap auto-wire for mobile .fbx / .zip animation packs uploaded from Characters & NPCs
          if (wireTarget && uploadedAssets.length > 0) {
            const curSlot = nextManifest.slots[wireTarget.slot];
            if (curSlot) {
              const nextClipMap = { ...(curSlot.clipMap || {}) };
              const rolePatterns: Array<[GlbClipRole, RegExp]> = [
                ['start_run', /start[_\s-]*run/i],
                ['walk_to_stop', /walk[_\s-]*to[_\s-]*stop/i],
                ['aim_to_down', /aim[_\s-]*to[_\s-]*down/i],
                ['crouch_aim', /crouch(?:ing)?[_\s-]*aim(?:ing)?/i],
                ['crouch_walk', /(?:walk|move)[_\s-]*crouch(?:ing)?|crouch(?:ing)?[_\s-]*(?:walk|move)/i],
                ['crouch_idle', /(?:idle[_\s-]*crouch(?:ing)?|crouch(?:ing)?[_\s-]*idle|^crouch(?:ing)?$)/i],
                ['run_left', /(?:run|sprint)[_\s-]*left/i],
                ['run_right', /(?:run|sprint)[_\s-]*right/i],
                ['walk_left', /walk[_\s-]*left/i],
                ['walk_right', /walk[_\s-]*right/i],
                ['walk_back', /(?:walk|run|jog)[_\s-]*back(?:ward|wards)?/i],
                ['jump', /jump|leap|airborne/i],
                ['death', /death|die|downed|knockout|collapse/i],
                ['aim', /not[_\s-]*moving|stationary|idle[_\s-]*aim|aim(?:ing)?/i],
                ['fire', /firing|fire|shoot/i],
                ['run', /run|sprint|jog|dash/i],
                ['walk', /walk|stroll|stride|move/i],
                ['talk', /talk|speak|wave|greet|gesture/i],
                ['idle', /idle|stand|breathe|rest/i],
              ];
              let wiredCount = 0;

              if (wireTarget.role !== 'auto' && uploadedAssets.length === 1) {
                const single = uploadedAssets[0].asset;
                if (single.clipNames.length > 0) {
                  nextClipMap[wireTarget.role] = encodeExternalClipRef(
                    single.id,
                    single.clipNames[0]
                  );
                  wiredCount = 1;
                }
              } else {
                for (const { asset, filename } of uploadedAssets) {
                  for (const cn of asset.clipNames) {
                    const probe = `${filename} ${cn}`;
                    const matched = rolePatterns.find(([, rx]) => rx.test(probe));
                    if (matched) {
                      nextClipMap[matched[0]] = encodeExternalClipRef(asset.id, cn);
                      wiredCount += 1;
                    }
                  }
                }
                if (
                  wiredCount === 0 &&
                  uploadedAssets.length === 1 &&
                  uploadedAssets[0].asset.clipNames.length > 0
                ) {
                  nextClipMap.idle = encodeExternalClipRef(
                    uploadedAssets[0].asset.id,
                    uploadedAssets[0].asset.clipNames[0]
                  );
                  wiredCount = 1;
                }
              }

              if (wiredCount > 0) {
                const updatedSlot: GlbSlotAssignment = { ...curSlot, clipMap: nextClipMap };
                nextManifest.slots[wireTarget.slot] = updatedSlot;
                commitGlbManifest(nextManifest);
                if (wireTarget.slot === 'player') {
                  engineBridgeRef.current.syncGlbPlayer?.(updatedSlot);
                } else {
                  engineBridgeRef.current.syncGlbNpcRole?.(wireTarget.slot, updatedSlot);
                }
                setGlbUploadStatus(
                  `Imported ${uploadedAssets.length} file${uploadedAssets.length === 1 ? '' : 's'} & auto-wired ${wiredCount} animation slot${wiredCount === 1 ? '' : 's'}.`
                );
                if (failedItems.length > 0 || notes.length > 0) {
                  setGlbError([...notes, ...failedItems.slice(0, 3)].join(' · '));
                }
                return;
              }
            }
          }

          glbManifestRef.current = nextManifest;
          setGlbManifest(nextManifest);
          setGlbUploadStatus(
            canonicalSlot
              ? canonicalSlot === 'mos_eisley_buildings'
                ? `Saved Mos Eisley Buildings Pack (${uploadedAssets.length} file${
                    uploadedAssets.length === 1 ? '' : 's'
                  }) permanently into public/models/! Ready to replace city buildings.`
                : canonicalSlot === 'mos_eisley_pack'
                ? `Saved Mos Eisley Market & Props Pack (${uploadedAssets.length} file${
                    uploadedAssets.length === 1 ? '' : 's'
                  }) permanently into public/models/!`
                : `Saved ${
                    canonicalSlot === 'player'
                      ? 'Stormtrooper (Player)'
                      : canonicalSlot === 'blaster'
                      ? 'E-11 Blaster'
                      : 'Mos Eisley Cantina'
                  } permanently into public/models/! Ready for GitHub Pages & APK.`
              : savedCharacterOverrideMeta
              ? `Saved ${savedCharacterOverrideMeta.filename || 'character.glb'} in IndexedDB & swapped character.`
              : `Imported ${uploadedAssets.length} of ${items.length} file${items.length === 1 ? '' : 's'} into public/models/.`
          );
        } else if (savedCharacterOverrideMeta) {
          setGlbAssets((prev) => [
            savedCharacterOverrideMeta!,
            ...prev.filter((a) => a.id !== INDEXEDDB_PLAYER_ASSET_ID),
          ]);
          setGlbUploadStatus(
            `Saved ${savedCharacterOverrideMeta.filename || 'character.glb'} in IndexedDB & swapped character.`
          );
        } else {
          setGlbUploadStatus(null);
        }

        if (failedItems.length > 0 || notes.length > 0) {
          setGlbError(
            [...notes, ...failedItems.slice(0, 4).map((f) => `Failed: ${f}`)].join(' · ')
          );
        }
      } catch (err) {
        setGlbUploadStatus(null);
        setGlbError(
          err instanceof Error
            ? `Failed to import 3D files: ${err.message}`
            : 'Invalid .glb, .fbx, or .zip file.'
        );
      } finally {
        setGlbUploading(false);
      }
    },
    [commitGlbManifest]
  );

  const handleGlbCategoryChange = useCallback(async (assetId: string, category: GlbCategory) => {
    try {
      await updateGlbAssetCategory(assetId, category);
      setGlbAssets((prev) => prev.map((a) => (a.id === assetId ? { ...a, category } : a)));
    } catch (err) {
      setGlbError(err instanceof Error ? err.message : 'Failed to update category.');
    }
  }, []);

  const handleGlbDeleteAsset = useCallback(
    async (assetId: string) => {
      if (assetId === INDEXEDDB_PLAYER_ASSET_ID) {
        await handleResetCharacterToDefault();
        return;
      }
      try {
        const updated = await deleteGlbAsset(assetId);
        clearGlbCache(assetId);
        if (updated) {
          setGlbAssets(updated.assets);
          if (updated.diskStatus) setGlbDiskStatus(updated.diskStatus);
          const nextManifest: GlbManifest = {
            slots: updated.slots,
            placements: updated.placements,
          };
          glbManifestRef.current = nextManifest;
          setGlbManifest(nextManifest);
        } else {
          setGlbAssets((prev) => prev.filter((a) => a.id !== assetId));
        }
        engineBridgeRef.current.syncGlbPlayer?.(glbManifestRef.current.slots.player ?? null);
        (['npc_bounty_hunter', 'npc_merchant', 'npc_dockworker', 'npc_spacer', 'npc_guard', 'npc_droid'] as GlbCharacterSlot[]).forEach((slot) => {
          engineBridgeRef.current.syncGlbNpcRole?.(slot, glbManifestRef.current.slots[slot] ?? null);
        });
        engineBridgeRef.current.syncGlbPlacements?.(glbManifestRef.current.placements);
      } catch (err) {
        setGlbError(err instanceof Error ? err.message : 'Failed to delete model.');
      }
    },
    []
  );

  const handleGlbUpdateSlot = useCallback(
    (slot: GlbCharacterSlot, assignment: GlbSlotAssignment | null) => {
      if (slot === 'player' && (!assignment || assignment.assetId !== INDEXEDDB_PLAYER_ASSET_ID)) {
        void clearSavedCharacterGlb();
        revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
        clearGlbCache(INDEXEDDB_PLAYER_ASSET_ID);
        setCustomCharOverrideName(null);
      }
      const cur = glbManifestRef.current;
      const nextSlots = { ...cur.slots };
      if (assignment) nextSlots[slot] = assignment;
      else delete nextSlots[slot];
      const nextManifest: GlbManifest = { ...cur, slots: nextSlots };
      commitGlbManifest(nextManifest);
      if (slot === 'player') engineBridgeRef.current.syncGlbPlayer?.(assignment, { forceReload: true });
      else engineBridgeRef.current.syncGlbNpcRole?.(slot, assignment);
    },
    [commitGlbManifest]
  );

  const handleResetCharacterToDefault = useCallback(async () => {
    setGlbError(null);
    setGlbUploadStatus('Resetting character to permanent default Stormtrooper...');
    try {
      await clearSavedCharacterGlb();
      revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
      clearGlbCache(INDEXEDDB_PLAYER_ASSET_ID);
      clearGlbCache(DEFAULT_PLAYER_GLB_ASSET_ID);
      setCustomCharOverrideName(null);
      setGlbAssets((prev) => prev.filter((a) => a.id !== INDEXEDDB_PLAYER_ASSET_ID));

      const defaultSlot = DEFAULT_BUNDLED_MANIFEST.slots.player
        ? {
            ...DEFAULT_BUNDLED_MANIFEST.slots.player,
            clipMap: { ...DEFAULT_BUNDLED_MANIFEST.slots.player.clipMap },
          }
        : null;
      const cur = glbManifestRef.current;
      const nextSlots = { ...cur.slots };
      if (defaultSlot) nextSlots.player = defaultSlot;
      else delete nextSlots.player;
      const nextManifest: GlbManifest = { ...cur, slots: nextSlots };
      commitGlbManifest(nextManifest);
      engineBridgeRef.current.syncGlbPlayer?.(defaultSlot, { forceReload: true });
      setGlbUploadStatus('Reset to default Stormtrooper.');
    } catch (err) {
      setGlbUploadStatus(null);
      setGlbError(err instanceof Error ? err.message : 'Failed to reset default character.');
    }
  }, [commitGlbManifest]);

  const handleGlbPlaceInCurrentZone = useCallback(
    (assetId: string) => {
      const asset = glbAssets.find((a) => a.id === assetId);
      if (!asset) return;
      const spawn = engineBridgeRef.current.getPlayerFrontSpawn?.() ?? {
        x: 0,
        y: 0,
        z: 0,
        yawDeg: 0,
        zone: hud.zone,
      };
      const placement: GlbZonePlacement = {
        id: makeGlbId('place'),
        assetId,
        zone: spawn.zone,
        label: asset.name,
        x: Math.round(spawn.x * 10) / 10,
        y: Math.round(spawn.y * 100) / 100,
        z: Math.round(spawn.z * 10) / 10,
        yawDeg: Math.round(spawn.yawDeg),
        scale: 1,
        collidable: asset.category === 'building' || asset.category === 'prop',
        groundSnapped: true,
      };
      const cur = glbManifestRef.current;
      const nextPlacements = [...cur.placements, placement];
      commitGlbManifest({ ...cur, placements: nextPlacements });
      engineBridgeRef.current.syncGlbPlacements?.(nextPlacements);
    },
    [commitGlbManifest, glbAssets, hud.zone]
  );

  const handleGlbUpdatePlacement = useCallback(
    (id: string, patch: Partial<GlbZonePlacement>) => {
      const cur = glbManifestRef.current;
      const nextPlacements = cur.placements.map((p) => (p.id === id ? { ...p, ...patch } : p));
      commitGlbManifest({ ...cur, placements: nextPlacements });
      engineBridgeRef.current.syncGlbPlacements?.(nextPlacements);
    },
    [commitGlbManifest]
  );

  const handleGlbDuplicatePlacement = useCallback(
    (id: string) => {
      const cur = glbManifestRef.current;
      const src = cur.placements.find((p) => p.id === id);
      if (!src) return;
      const dup: GlbZonePlacement = {
        ...src,
        id: makeGlbId('place'),
        x: src.x + 2,
        z: src.z + 1.5,
      };
      const nextPlacements = [...cur.placements, dup];
      commitGlbManifest({ ...cur, placements: nextPlacements });
      engineBridgeRef.current.syncGlbPlacements?.(nextPlacements);
    },
    [commitGlbManifest]
  );

  const handleGlbDeletePlacement = useCallback(
    (id: string) => {
      const cur = glbManifestRef.current;
      const nextPlacements = cur.placements.filter((p) => p.id !== id);
      commitGlbManifest({ ...cur, placements: nextPlacements });
      engineBridgeRef.current.syncGlbPlacements?.(nextPlacements);
    },
    [commitGlbManifest]
  );

  const handleGlbSnapGround = useCallback(
    (id: string) => {
      handleGlbUpdatePlacement(id, { groundSnapped: true });
    },
    [handleGlbUpdatePlacement]
  );

  const toggleFullscreenHorizontal = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const fsElem = document.fullscreenElement || doc.webkitFullscreenElement;
    const currentlyActive = Boolean(fsElem) || wideLandscape;

    if (!currentlyActive) {
      const target = (viewportRef.current || document.documentElement) as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      setWideLandscape(true);
      setQuickBarOpen(false);
      if (isTouchDevice) setTouchEnabled(true);
      try {
        if (target.requestFullscreen) {
          await target.requestFullscreen();
        } else if (target.webkitRequestFullscreen) {
          await target.webkitRequestFullscreen();
        }
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
        };
        if (orient?.lock) {
          await orient.lock('landscape').catch(() => orient.lock?.('landscape-primary').catch(() => undefined));
        }
      } catch {
        // Fullscreen not permitted in iframe sandbox
      }

      const isIOSDevice =
        typeof navigator !== 'undefined' &&
        /iPad|iPhone|iPod/.test(navigator.userAgent || '');
      const isStandalone =
        typeof window !== 'undefined' &&
        (Boolean((navigator as unknown as { standalone?: boolean }).standalone) ||
          window.matchMedia('(display-mode: standalone)').matches);

      if (isIOSDevice && !isStandalone) {
        setIosModalOpen(true);
      }

      window.setTimeout(() => {
        setViewportSize({ w: window.innerWidth, h: window.innerHeight });
        setIsPortrait(window.innerHeight > window.innerWidth);
        window.dispatchEvent(new Event('resize'));
      }, 120);
    } else {
      setWideLandscape(false);
      if (fsElem) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
          const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
          orient?.unlock?.();
        } catch {
          // ignore
        }
      }
      window.setTimeout(() => {
        setViewportSize({ w: window.innerWidth, h: window.innerHeight });
        setIsPortrait(window.innerHeight > window.innerWidth);
        window.dispatchEvent(new Event('resize'));
      }, 120);
    }
  }, [isTouchDevice, wideLandscape]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    const onOrientResize = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
      setIsPortrait(window.innerHeight > window.innerWidth);
      if (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches) {
        setIsTouchDevice(true);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('resize', onOrientResize);
    window.addEventListener('orientationchange', onOrientResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('resize', onOrientResize);
      window.removeEventListener('orientationchange', onOrientResize);
    };
  }, []);

  // ==========================================================================
  // THREE.JS DREAMCAST / PS2 GAME ENGINE (640x480 WebGLRenderTarget)
  // ==========================================================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new RetroAudioEngine();
    audio.setMusicVolume(musicVolumeRef.current);
    audioRef.current = audio;

    // Crisp Native 4K 60fps Renderer (fast Lambert/Phong + dynamic sand haze, zero PBR bloat)
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        stencil: false,
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        failIfMajorPerformanceCaveat: false,
      });
    }
    const isSoftwareGl = (() => {
      try {
        const gl = renderer.getContext();
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();
    let contextLost = false;
    const onWebGlContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);
    const initPerfTier = selectInitialPerfTier({
      isSoftwareGl,
      isTouchDevice: navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches,
      hardwareConcurrency: navigator.hardwareConcurrency,
    });
    const perfGovernor = createPerfGovernor(initPerfTier);
    let perfCfg = getPerfConfig(perfGovernor.tier);
    const nativeDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const applyRendererPixelRatio = (cap: number) => {
      const targetPr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, Math.max(1.25, cap));
      if (Math.abs(renderer.getPixelRatio() - targetPr) > 0.01) {
        renderer.setPixelRatio(targetPr);
      }
    };
    const onWebGlContextRestored = () => {
      contextLost = false;
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
      const w = Math.max(1, container.clientWidth || window.innerWidth || 1280);
      const h = Math.max(1, container.clientHeight || window.innerHeight || 720);
      applyRendererPixelRatio(2.0);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      xbox360Rig.resize(w, h, renderer.getPixelRatio());
    };
    renderer.domElement.addEventListener('webglcontextlost', onWebGlContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onWebGlContextRestored, false);

    // Keep drawing buffer locked at crisp native Retina / 4K resolution (capped at 2.0 DPR)
    renderer.setPixelRatio(isSoftwareGl ? 1 : nativeDpr);
    renderer.setSize(initW, initH, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = !isSoftwareGl;
    renderer.shadowMap.type = xbox360LightingRef.current ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.imageRendering = 'auto';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lean Secondary Offscreen Broadcast RenderTarget (PiP feed for Arena Jumbotrons & Seat Monitors)
    const broadcastRt = new THREE.WebGLRenderTarget(isSoftwareGl ? 192 : 320, isSoftwareGl ? 144 : 240, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      generateMipmaps: false,
      depthBuffer: true,
    });
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const effectiveAniso = isSoftwareGl ? 2 : Math.min(16, maxAniso);
    setCharacterTextureAnisotropy(effectiveAniso);
    const tex = createProceduralTextures(effectiveAniso);

    // Main 3D Scene & Camera (near=0.22 / far=560 for crisp depth precision & zero road z-fighting)
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xe69448, 0.0034);
    const camera = new THREE.PerspectiveCamera(firstPersonRef.current ? 72 : 60, initW / Math.max(1, initH), 0.12, 560);
    scene.add(camera);
    const broadcastCam = new THREE.PerspectiveCamera(62, 4 / 3, 0.8, 560);
    scene.add(broadcastCam);

    // Global Dynamic Tatooine Twin-Sun Day/Night Sky Dome + Starfield (45-min full cycle)
    const dynamicSky = createDynamicSkyDome();
    scene.add(dynamicSky.group);
    const dayNight = createDayNightState();
    computeDayNightState(DEFAULT_DAY_TIME, dayNight);

    // Zone container groups
    const cantinaGroup = new THREE.Group();
    const spaceportGroup = new THREE.Group();
    scene.add(cantinaGroup);
    scene.add(spaceportGroup);

    const jundlandData = buildJundlandWastesGroup(tex);
    const jundlandGroup = jundlandData.group;
    scene.add(jundlandGroup);

    const mosEspaData = buildMosEspaArenaGroup(tex);
    const mosEspaGroup = mosEspaData.group;
    scene.add(mosEspaGroup);

    const casinoData = buildCasinoInteriorGroup(tex);
    const casinoGroup = casinoData.group;
    scene.add(casinoGroup);

    const palaceData = buildJabbasPalaceInteriorGroup(tex);
    const palaceGroup = palaceData.group;
    palaceGroup.visible = false;
    scene.add(palaceGroup);

    const houseData = buildPlayerHouseInteriorGroup(tex);
    const houseGroup = houseData.group;
    houseGroup.visible = false;
    scene.add(houseGroup);

    const housePlacedColliders: CircleCollider[] = [];
    const houseAnimatedProps: THREE.Object3D[] = [];
    const houseGhostRoot = new THREE.Group();
    houseGhostRoot.visible = false;
    const houseGhostMeshHost = new THREE.Group();
    const houseGhostRingGeo = new THREE.RingGeometry(0.95, 1.18, 28);
    houseGhostRingGeo.rotateX(-Math.PI / 2);
    const houseGhostRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const houseGhostRing = new THREE.Mesh(houseGhostRingGeo, houseGhostRingMat);
    houseGhostRing.position.y = 0.05;
    houseGhostRoot.add(houseGhostRing);
    houseGhostRoot.add(houseGhostMeshHost);
    houseGroup.add(houseGhostRoot);
    let houseGhostItemId: string | null = null;
    let houseSelectionRing: THREE.Mesh | null = null;
    {
      const srGeo = new THREE.RingGeometry(1.15, 1.38, 28);
      srGeo.rotateX(-Math.PI / 2);
      const srMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      houseSelectionRing = new THREE.Mesh(srGeo, srMat);
      houseSelectionRing.position.y = 0.06;
      houseSelectionRing.visible = false;
      houseGroup.add(houseSelectionRing);
    }

    const collectAnimatedProps = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        if (ch.name === 'spin_part' || ch.name === 'flicker_flame') {
          houseAnimatedProps.push(ch);
        }
      });
    };

    const getActiveHouseItems = (): PlacedHouseItem[] => {
      const visitId = visitingOwnerIdRef.current;
      if (visitId) {
        const remote = friendHousesRef.current.find((h) => h.ownerId === visitId);
        if (remote) return remote.placedItems;
      }
      return housingRef.current.placedItems;
    };

    const getActiveHousePlotId = (): HousingPlotId => {
      const visitId = visitingOwnerIdRef.current;
      if (visitId) {
        const remote = friendHousesRef.current.find((h) => h.ownerId === visitId);
        if (remote) return remote.plotId;
      }
      return housingRef.current.plotId;
    };

    const rebuildHouseItems = () => {
      while (houseData.itemsLayer.children.length > 0) {
        houseData.itemsLayer.remove(houseData.itemsLayer.children[0]);
      }
      housePlacedColliders.length = 0;
      houseAnimatedProps.length = 0;
      const activeItems = getActiveHouseItems();
      const selUid = selectedPlacedUidRef.current;
      const movingUid = placingMovingUidRef.current;
      let selFound = false;
      for (const it of activeItems) {
        if (movingUid && it.uid === movingUid) continue;
        const def = HOUSE_ITEM_MAP[it.itemId];
        if (!def) continue;
        const mesh = buildHouseItemMesh(it.itemId, tex);
        mesh.position.set(it.x, 0, it.z);
        mesh.rotation.y = it.yaw;
        mesh.userData.placedUid = it.uid;
        houseData.itemsLayer.add(mesh);
        collectAnimatedProps(mesh);
        if (!def.walkable) {
          housePlacedColliders.push({ x: it.x, z: it.z, r: Math.max(0.45, def.footprintRadius * 0.72) });
        }
        if (selUid && it.uid === selUid && houseSelectionRing) {
          const s = Math.max(0.85, def.footprintRadius * 0.92);
          houseSelectionRing.scale.set(s, 1, s);
          houseSelectionRing.position.set(it.x, 0.07, it.z);
          houseSelectionRing.visible = true;
          selFound = true;
        }
      }
      if (!selFound && houseSelectionRing) {
        houseSelectionRing.visible = false;
      }
    };

    const ensureHouseGhostMesh = (itemId: string | null) => {
      if (itemId === houseGhostItemId) return;
      while (houseGhostMeshHost.children.length > 0) {
        houseGhostMeshHost.remove(houseGhostMeshHost.children[0]);
      }
      houseGhostItemId = itemId;
      if (!itemId) {
        houseGhostRoot.visible = false;
        return;
      }
      const def = HOUSE_ITEM_MAP[itemId];
      if (!def) return;
      const mesh = buildHouseItemMesh(itemId, tex);
      mesh.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const m = ch as THREE.Mesh;
          if (m.material && !Array.isArray(m.material)) {
            const cloned = m.material.clone();
            cloned.transparent = true;
            cloned.opacity = 0.62;
            m.material = cloned;
          }
        }
      });
      houseGhostMeshHost.add(mesh);
      const r = Math.max(0.7, def.footprintRadius);
      houseGhostRing.scale.set(r, 1, r);
      houseGhostRoot.visible = true;
    };

    rebuildHouseItems();

    const podraceCtrl = new PodraceController(tex, broadcastRt.texture);
    mosEspaGroup.add(podraceCtrl.group);

    // Global Lighting Rig (Bright Tatooine desert sunlight + orange-sand bounce + cool sky fill)
    const hemiLight = new THREE.HemisphereLight(0xe8f6ff, 0xe07b34, 1.44);
    scene.add(hemiLight);

    const fillLight = new THREE.DirectionalLight(0xcce8ff, 0.56);
    fillLight.position.set(-22, 18, 28);
    scene.add(fillLight);

    let activeShadowMapSize = isSoftwareGl ? 512 : 1024;
    let activeShadowHalfExtent = xbox360LightingRef.current ? 26 : 28;
    const keySun = new THREE.DirectionalLight(0xfff4dc, 2.75);
    keySun.position.set(16, 36, 12);
    keySun.castShadow = !isSoftwareGl;
    keySun.shadow.mapSize.set(activeShadowMapSize, activeShadowMapSize);
    keySun.shadow.camera.near = 2;
    keySun.shadow.camera.far = 160;
    keySun.shadow.camera.left = -activeShadowHalfExtent;
    keySun.shadow.camera.right = activeShadowHalfExtent;
    keySun.shadow.camera.top = activeShadowHalfExtent;
    keySun.shadow.camera.bottom = -activeShadowHalfExtent;
    keySun.shadow.bias = -0.00018;
    keySun.shadow.normalBias = 0.028;
    scene.add(keySun);
    scene.add(keySun.target);

    // Xbox 360-era lighting rig: dynamic rim light + half-res golden HDR bloom + radial sun shafts
    const xbox360Rig = createXbox360LightingRig(
      renderer,
      scene,
      camera,
      initW,
      initH,
      isSoftwareGl
    );
    const isTouchHardware =
      navigator.maxTouchPoints > 0 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    let activeSandQuality: SandQualityTier = resolveSandQualityTier(
      perfGovernor.tier,
      isTouchHardware,
      isSoftwareGl
    );
    activeShadowMapSize = xbox360Rig.syncShadowSettings(
      renderer,
      keySun,
      xbox360LightingRef.current,
      isTouchHardware,
      activeSandQuality
    );
    let activeTexelWorldSize = (activeShadowHalfExtent * 2) / activeShadowMapSize;

    // Living desert sand FX (drifting low dune crest wisps + pooled footprints + speeder trails + dust puffs)
    const jundlandDesertFX = createLivingDesertSandFX([
      {
        getHeight: getJundlandHeight,
        minX: -145,
        maxX: 145,
        minZ: -165,
        maxZ: 105,
        minCrestHeight: 0.7,
        maxWisps: 42,
      },
    ]);
    jundlandDesertFX.group.visible = false;
    jundlandGroup.add(jundlandDesertFX.group);

    const spaceportDesertFX = createLivingDesertSandFX([
      {
        getHeight: getDesertHeight,
        minX: -160,
        maxX: 165,
        minZ: -135,
        maxZ: 185,
        minCrestHeight: 0.45,
        shouldSkip: (x, z) => x >= -96 && x <= 100 && z >= -30 && z <= 112,
        maxWisps: 30,
      },
    ]);
    spaceportDesertFX.group.visible = false;
    spaceportGroup.add(spaceportDesertFX.group);

    let footStepRight = false;
    const _sandHazeTint = new THREE.Color(0xc98c63);

    // ------------------------------------------------------------------------
    // BUILD ZONE 1: CANTINA INTERIOR (FFXII GRAND SPICE LOUNGE & MEZZANINE)
    // ------------------------------------------------------------------------
    const cantinaCircles: CircleCollider[] = [];
    const cantinaActorCircles: CircleCollider[] = [];
    const cantinaBoxes: BoxCollider[] = [];
    const cantinaGlbBarBoxes: BoxCollider[] = [
      { minX: -4.4, maxX: 0.4, minZ: -2.6, maxZ: 9.1 },
    ];
    const cantinaCitizens: CitizenActor[] = [];
    const cantinaShellGroup = new THREE.Group();
    cantinaGroup.add(cantinaShellGroup);
    let hasCustomCantinaGlb = glbManifestRef.current.placements.some(
      isCantinaShellReplacementPlacement
    );
    cantinaShellGroup.visible = !hasCustomCantinaGlb;

    const wallMat = new THREE.MeshLambertMaterial({
      map: tex.stoneWallArcade,
      color: 0xf29f54,
      vertexColors: true,
    });
    const floorMat = new THREE.MeshLambertMaterial({
      map: tex.cantinaMosaic,
      color: 0xe07b34,
      vertexColors: true,
    });
    const ceilingMat = new THREE.MeshLambertMaterial({
      map: tex.ceilingPlaster,
      color: 0x7c4a2a,
    });
    const woodMetalMat = new THREE.MeshPhongMaterial({
      map: tex.metalPlating,
      color: 0x8a6a4e,
      specular: 0x5c4c3c,
      shininess: 32,
    });
    const brassTrimMat = new THREE.MeshPhongMaterial({
      color: 0xd4a95e,
      specular: 0xfde68a,
      shininess: 72,
    });
    const darkSteelMat = new THREE.MeshPhongMaterial({
      map: tex.metalPlating,
      color: 0x5c6672,
      specular: 0x94a3b8,
      shininess: 60,
    });
    const boothPadMat = new THREE.MeshLambertMaterial({
      color: 0x7c3f32,
      map: tex.clothFabric,
    });
    const stainedWinMat = new THREE.MeshPhongMaterial({
      map: tex.stainedLatticeWindow,
      emissiveMap: tex.stainedLatticeEmissive,
      emissive: 0xffd27a,
      emissiveIntensity: 0.88,
      specular: 0xffe4a0,
      shininess: 56,
    });
    const bannerMat = new THREE.MeshLambertMaterial({
      map: tex.tapestryBanner,
      side: THREE.DoubleSide,
    });

    // Octagonal floor, inlaid medallion carpet & vaulted ceiling with baked AO + world-space UVs
    const cFloorGeo = applyWorldCylinderUVs(
      bakeGroundAO(
        new THREE.CylinderGeometry(15.2, 15.2, 0.2, 8).rotateY(Math.PI / 8),
        'cantina'
      ),
      15.2,
      0.2,
      TILE_METERS.CANTINA_TILE
    );
    const cFloor = new THREE.Mesh(cFloorGeo, floorMat);
    cFloor.position.y = -0.1;
    cFloor.receiveShadow = true;
    cantinaShellGroup.add(cFloor);

    const floorCarpet = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 5.8, 0.02, 24),
      new THREE.MeshLambertMaterial({
        map: tex.carpetMedallion,
      })
    );
    floorCarpet.position.y = 0.008;
    floorCarpet.receiveShadow = true;
    cantinaShellGroup.add(floorCarpet);

    const cCeiling = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(15.2, 15.2, 0.4, 8), 15.2, 0.4, TILE_METERS.CEILING),
      ceilingMat
    );
    cCeiling.position.y = 7.4;
    cCeiling.rotation.y = Math.PI / 8;
    cantinaShellGroup.add(cCeiling);

    // Vaulted ceiling cupola ring + 8 arched ceiling ribs meeting overhead
    const cupolaRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 8, 24), brassTrimMat);
    cupolaRing.rotation.x = Math.PI / 2;
    cupolaRing.position.y = 6.9;
    cantinaShellGroup.add(cupolaRing);

    const ribGeo = applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(0.45, 0.48, 10.6), -0.24, 0.24, 0.58, 1.04),
      0.45,
      0.48,
      10.6,
      TILE_METERS.STONE_WALL
    );
    for (let i = 0; i < 8; i++) {
      const rAng = (i * Math.PI) / 4 + Math.PI / 8;
      const rib = new THREE.Mesh(ribGeo, wallMat);
      rib.position.set(Math.sin(rAng) * 7.2, 6.75, Math.cos(rAng) * 7.2);
      rib.rotation.y = rAng;
      rib.rotation.x = 0.09;
      cantinaShellGroup.add(rib);
    }

    // 8 Octagonal Carved Travertine Walls + Glowing Stained-Glass Lattice Alcoves + Upper Mezzanine
    const wallRadius = 14.3;
    const wallWidth = 12.2;
    const cantinaWallGeo = applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(wallWidth, 7.4, 0.9), -3.7, 3.7, 0.52, 1.04),
      wallWidth,
      7.4,
      0.9,
      TILE_METERS.STONE_WALL
    );
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const wx = Math.sin(ang) * wallRadius;
      const wz = Math.cos(ang) * wallRadius;
      const isExitWall = i === 4;
      if (!isExitWall) {
        const wall = new THREE.Mesh(cantinaWallGeo, wallMat);
        wall.position.set(wx, 3.7, wz);
        wall.rotation.y = ang;
        wall.receiveShadow = true;
        cantinaShellGroup.add(wall);

        // Glowing arched stained-glass windows + tapestry banners on walls
        const bayGroup = new THREE.Group();
        bayGroup.position.set(Math.sin(ang) * 13.78, 0, Math.cos(ang) * 13.78);
        bayGroup.rotation.y = ang + Math.PI;
        cantinaShellGroup.add(bayGroup);

        for (const sx of [-2.8, 2.8]) {
          // Recessed beveled stone window frames, sills & bronze surrounds
          const win = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.75), stainedWinMat);
          win.position.set(sx, 2.35, 0.02);
          bayGroup.add(win);

          const sill = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.16, 0.28), brassTrimMat);
          sill.position.set(sx, 0.94, 0.12);
          bayGroup.add(sill);
          const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 0.22), darkSteelMat);
          frameL.position.set(sx - 0.92, 2.35, 0.08);
          bayGroup.add(frameL);
          const frameR = frameL.clone();
          frameR.position.x = sx + 0.92;
          bayGroup.add(frameR);
          const frameT = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.16, 0.24), darkSteelMat);
          frameT.position.set(sx, 3.76, 0.08);
          bayGroup.add(frameT);

          const upperWin = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 2.04), stainedWinMat);
          upperWin.position.set(sx, 5.45, 0.02);
          bayGroup.add(upperWin);
          const uSill = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 0.22), brassTrimMat);
          uSill.position.set(sx, 4.4, 0.08);
          bayGroup.add(uSill);
        }
        // Brass wall sconce lamp between window bays
        const sconceBracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.24), brassTrimMat);
        sconceBracket.position.set(0, 2.35, 0.12);
        bayGroup.add(sconceBracket);
        const sconceGlobe = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xffd894 })
        );
        sconceGlobe.position.set(0, 2.52, 0.24);
        bayGroup.add(sconceGlobe);

        const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.5), bannerMat);
        ban.position.set(0, 5.2, 0.08);
        bayGroup.add(ban);
      } else {
        const lGeo = applyWorldBoxUVs(
          bakeVerticalAO(new THREE.BoxGeometry(4.4, 7.4, 0.9), -3.7, 3.7, 0.56, 1.04),
          4.4,
          7.4,
          0.9,
          TILE_METERS.STONE_WALL
        );
        const leftSeg = new THREE.Mesh(lGeo, wallMat);
        leftSeg.position.set(-4.0, 3.7, wz);
        cantinaShellGroup.add(leftSeg);

        const rightSeg = new THREE.Mesh(lGeo, wallMat);
        rightSeg.position.set(4.0, 3.7, wz);
        cantinaShellGroup.add(rightSeg);

        const lintel = new THREE.Mesh(
          applyWorldBoxUVs(
            bakeVerticalAO(new THREE.BoxGeometry(3.8, 3.5, 0.95), -1.75, 1.75, 0.72, 1.05),
            3.8,
            3.5,
            0.95,
            TILE_METERS.STONE_WALL
          ),
          wallMat
        );
        lintel.position.set(0, 5.65, wz);
        cantinaShellGroup.add(lintel);

        // Heavy recessed durasteel blast doorway with twin ribbed leaves & golden exterior crack light
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.95, 1.24), darkSteelMat);
        postL.position.set(-1.86, 1.98, wz);
        cantinaShellGroup.add(postL);
        const postR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.95, 1.24), darkSteelMat);
        postR.position.set(1.86, 1.98, wz);
        cantinaShellGroup.add(postR);
        const header = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 1.32), darkSteelMat);
        header.position.set(0, 3.88, wz);
        cantinaShellGroup.add(header);
        const headerTrim = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.1, 1.38), brassTrimMat);
        headerTrim.position.set(0, 3.68, wz);
        cantinaShellGroup.add(headerTrim);

        // Twin blast door leaves with dark central seam & horizontal armor ribs
        for (const sx of [-1, 1]) {
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.56, 3.62, 0.18), darkSteelMat);
          leaf.position.set(sx * 0.84, 1.81, wz - 0.18);
          cantinaShellGroup.add(leaf);
          for (const ry of [0.85, 1.85, 2.85]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.24), brassTrimMat);
            rib.position.set(sx * 0.84, ry, wz - 0.16);
            cantinaShellGroup.add(rib);
          }
        }
        // Subtle warm desert sunlight seeping through the blast door seam
        const portalGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(0.18, 3.6),
          new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
        );
        portalGlow.position.set(0, 1.82, wz - 0.08);
        cantinaShellGroup.add(portalGlow);

        // Side access keypad panel with glowing status lights
        const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.12), darkSteelMat);
        keypad.position.set(2.38, 1.42, wz + 0.5);
        cantinaShellGroup.add(keypad);
        const kpGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.12, 0.04),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        kpGlow.position.set(2.38, 1.54, wz + 0.56);
        cantinaShellGroup.add(kpGlow);

        const exitSign = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.75, 0.18),
          new THREE.MeshPhongMaterial({
            map: tex.aurebeshSignAmber,
            emissiveMap: tex.aurebeshSignAmber,
            emissive: 0xffaa44,
            emissiveIntensity: 1.0,
            shininess: 48,
          })
        );
        exitSign.position.set(0, 4.48, wz + 0.58);
        cantinaShellGroup.add(exitSign);
      }

      // Carved corner columns with stepped stone plinth bases & brass collar capitals
      const pAng = ang + Math.PI / 8;
      const px = Math.sin(pAng) * 12.6;
      const pz = Math.cos(pAng) * 12.6;
      const pillarGeo = applyWorldCylinderUVs(
        bakeVerticalAO(new THREE.CylinderGeometry(0.54, 0.68, 7.2, 8), -3.6, 3.6, 0.58, 1.05),
        0.61,
        7.2,
        TILE_METERS.STONE_WALL
      );
      const pillar = new THREE.Mesh(pillarGeo, wallMat);
      pillar.position.set(px, 3.6, pz);
      pillar.castShadow = true;
      cantinaShellGroup.add(pillar);
      const plinth = new THREE.Mesh(
        applyWorldCylinderUVs(
          bakeVerticalAO(new THREE.CylinderGeometry(0.84, 0.94, 0.42, 8), -0.21, 0.21, 0.62, 1.0),
          0.89,
          0.42,
          TILE_METERS.STONE_WALL
        ),
        wallMat
      );
      plinth.position.set(px, 0.21, pz);
      plinth.receiveShadow = true;
      cantinaShellGroup.add(plinth);
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.07, 8, 8), brassTrimMat);
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.set(px, 3.55, pz);
      cantinaShellGroup.add(collarRing);
      const capital = new THREE.Mesh(
        applyWorldCylinderUVs(
          bakeVerticalAO(new THREE.CylinderGeometry(0.82, 0.58, 0.42, 8), -0.21, 0.21, 0.72, 1.04),
          0.7,
          0.42,
          TILE_METERS.STONE_WALL
        ),
        wallMat
      );
      capital.position.set(px, 7.02, pz);
      cantinaShellGroup.add(capital);

      if (!isExitWall) {
        const mez = new THREE.Mesh(
          applyWorldBoxUVs(
            bakeVerticalAO(new THREE.BoxGeometry(10.8, 0.35, 3.1), -0.17, 0.17, 0.65, 1.0),
            10.8,
            0.35,
            3.1,
            TILE_METERS.STONE_WALL
          ),
          wallMat
        );
        mez.position.set(Math.sin(ang) * 12.4, 3.55, Math.cos(ang) * 12.4);
        mez.rotation.y = ang;
        cantinaShellGroup.add(mez);

        const bal = buildBalustradeRun(10.2, tex, 0xe07b34);
        bal.scale.setScalar(0.82);
        bal.position.set(Math.sin(ang) * 11.0, 3.72, Math.cos(ang) * 11.0);
        bal.rotation.y = ang;
        cantinaShellGroup.add(bal);
      }
    }

    // Central Octagonal Bar
    const barCounter = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(3.0, 2.8, 1.15, 8), 2.9, 1.15, TILE_METERS.METAL),
      woodMetalMat
    );
    barCounter.position.set(0, 0.58, 0);
    barCounter.castShadow = true;
    barCounter.receiveShadow = true;
    cantinaShellGroup.add(barCounter);
    addGroundContactShadow(cantinaShellGroup, tex.blobShadow, 3.45, 3.45, 0.52, 0.024);

    const barTop = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.25, 0.14, 16),
      new THREE.MeshPhongMaterial({ color: 0x4f3526, specular: 0x6b4f3a, shininess: 52 })
    );
    barTop.position.set(0, 1.18, 0);
    cantinaShellGroup.add(barTop);

    const barGlowStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(3.08, 3.08, 0.08, 16),
      new THREE.MeshBasicMaterial({ color: 0xf5a638 })
    );
    barGlowStrip.position.set(0, 1.04, 0);
    cantinaShellGroup.add(barGlowStrip);

    // Ornate brass bar foot-rail & tiered illuminated liquor spire behind WA-7
    const footRail = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.045, 8, 24), brassTrimMat);
    footRail.rotation.x = Math.PI / 2;
    footRail.position.y = 0.24;
    cantinaShellGroup.add(footRail);

    const spireRack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 0.2, 8), brassTrimMat);
    spireRack.position.set(0, 1.32, 1.55);
    cantinaShellGroup.add(spireRack);

    // Sculpted Corellian necked glass bottles with metallic caps clustered on bar & rack
    const bottleGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.004, 0),
        new THREE.Vector2(0.068, 0),
        new THREE.Vector2(0.072, 0.14),
        new THREE.Vector2(0.032, 0.22),
        new THREE.Vector2(0.034, 0.3),
        new THREE.Vector2(0.004, 0.3),
      ],
      10
    );
    [
      [-1.85, 1.65, 1.25, 0x2b8ab0],
      [-1.62, 1.82, 1.25, 0xc27a24],
      [1.75, 1.72, 1.25, 0x9b3e62],
      [1.98, 1.5, 1.25, 0x328a68],
      [-2.1, -0.95, 1.25, 0xb88628],
      [-0.45, 1.55, 1.42, 0x2b8ab0],
      [0.0, 1.65, 1.42, 0xc98a2e],
      [0.45, 1.55, 1.42, 0xa83b48],
    ].forEach(([bx, bz, by, col]) => {
      const bottle = new THREE.Mesh(
        bottleGeo,
        new THREE.MeshPhongMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.22,
          specular: 0xffffff,
          shininess: 88,
        })
      );
      bottle.position.set(bx, by, bz);
      bottle.castShadow = true;
      cantinaShellGroup.add(bottle);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 8), brassTrimMat);
      cap.position.set(bx, by + 0.31, bz);
      cantinaShellGroup.add(cap);
    });

    // Multi-part Bar Stools with base flange, brass footrest ring, metallic column & crimson cushion
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      if (Math.sin(a) < -0.75) continue;
      const sx = Math.cos(a) * 3.85;
      const sz = Math.sin(a) * 3.85;
      const stoolBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 12), darkSteelMat);
      stoolBase.position.set(sx, 0.025, sz);
      cantinaShellGroup.add(stoolBase);
      const stoolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.68, 10), darkSteelMat);
      stoolPole.position.set(sx, 0.36, sz);
      stoolPole.castShadow = true;
      cantinaShellGroup.add(stoolPole);
      const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 16), brassTrimMat);
      footRing.rotation.x = Math.PI / 2;
      footRing.position.set(sx, 0.28, sz);
      cantinaShellGroup.add(footRing);
      const stoolTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.045, 12), brassTrimMat);
      stoolTrim.position.set(sx, 0.69, sz);
      cantinaShellGroup.add(stoolTrim);
      const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.09, 12), boothPadMat);
      stoolTop.position.set(sx, 0.74, sz);
      stoolTop.castShadow = true;
      cantinaShellGroup.add(stoolTop);
      addGroundContactShadow(cantinaShellGroup, tex.blobShadow, 0.42, 0.42, 0.48, 0.024).position.set(sx, 0.024, sz);
    }
    cantinaCircles.push({ x: 0, z: 0, r: 3.45 });

    // Spinning Ceiling Fan + Ornate Wrought Brass Chandelier
    const fanHub = new THREE.Group();
    fanHub.position.set(0, 5.75, 0);
    cantinaShellGroup.add(fanHub);

    const fanCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.35, 0.55, 12), darkSteelMat);
    fanHub.add(fanCore);

    const fanBlades = new THREE.Group();
    fanHub.add(fanBlades);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.42), woodMetalMat);
      blade.position.set(Math.cos((i * Math.PI) / 2) * 1.9, -0.05, Math.sin((i * Math.PI) / 2) * 1.9);
      blade.rotation.y = -(i * Math.PI) / 2;
      blade.rotation.x = 0.22;
      fanBlades.add(blade);
    }

    // Multi-part ornate brass & frosted-amber hanging chandelier over bar
    const lanternGroup = new THREE.Group();
    lanternGroup.position.set(0, 3.68, 0);
    cantinaShellGroup.add(lanternGroup);
    const suspendRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 8), darkSteelMat);
    suspendRod.position.y = 1.05;
    lanternGroup.add(suspendRod);
    const chandRingTop = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 16), brassTrimMat);
    chandRingTop.rotation.x = Math.PI / 2;
    chandRingTop.position.y = 0.28;
    lanternGroup.add(chandRingTop);
    const chandRingBot = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 16), brassTrimMat);
    chandRingBot.rotation.x = Math.PI / 2;
    chandRingBot.position.y = -0.22;
    lanternGroup.add(chandRingBot);
    const lanternGlobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffdea0 })
    );
    lanternGlobe.scale.set(1, 0.85, 1);
    lanternGroup.add(lanternGlobe);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6), brassTrimMat);
      strut.position.set(Math.cos(a) * 0.55, 0.03, Math.sin(a) * 0.55);
      lanternGroup.add(strut);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe4ad })
      );
      bulb.position.set(Math.cos(a) * 0.62, 0.36, Math.sin(a) * 0.62);
      lanternGroup.add(bulb);
    }

    const lanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.blasterGlow,
        color: 0xffc068,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lanternHalo.scale.setScalar(2.4);
    lanternHalo.position.set(0, 3.62, 0);
    cantinaShellGroup.add(lanternHalo);

    const barBeam = new THREE.Mesh(
      new THREE.ConeGeometry(2.8, 3.6, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffb85c,
        transparent: true,
        opacity: 0.028,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    barBeam.position.set(0, 1.85, 0);
    cantinaShellGroup.add(barBeam);

    const barLanternLight = new THREE.PointLight(0xffa447, 28, 32, 1.35);
    barLanternLight.position.set(
      hasCustomCantinaGlb ? -2.0 : 0,
      hasCustomCantinaGlb ? 2.95 : 3.45,
      hasCustomCantinaGlb ? 2.0 : 0
    );
    cantinaGroup.add(barLanternLight);

    const cantinaEntryLight = new THREE.PointLight(0xffb468, hasCustomCantinaGlb ? 18 : 13, 22, 1.4);
    cantinaEntryLight.position.set(
      hasCustomCantinaGlb ? -1.5 : 0,
      hasCustomCantinaGlb ? 2.65 : 3.35,
      hasCustomCantinaGlb ? -12.0 : -10.8
    );
    cantinaGroup.add(cantinaEntryLight);

    // Floating golden cantina dust motes
    const cantinaMoteCount = 56;
    const cantinaMotePos = new Float32Array(cantinaMoteCount * 3);
    for (let i = 0; i < cantinaMoteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 11.5;
      cantinaMotePos[i * 3] = Math.cos(a) * r;
      cantinaMotePos[i * 3 + 1] = 0.6 + Math.random() * 4.4;
      cantinaMotePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const cantinaMoteGeo = new THREE.BufferGeometry();
    cantinaMoteGeo.setAttribute('position', new THREE.BufferAttribute(cantinaMotePos, 3));
    const cantinaMotes = new THREE.Points(
      cantinaMoteGeo,
      new THREE.PointsMaterial({
        map: tex.blasterGlow,
        color: 0xffcf78,
        size: 0.2,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cantinaGroup.add(cantinaMotes);

    // 4 Cantina Booths with brass pedestal tables, ribbed leather benches, lanterns & glassware
    const boothCoords: [number, number, number][] = [
      [-8.5, -4.6, 0.4],
      [-8.5, 4.6, -0.4],
      [8.5, 4.6, Math.PI + 0.4],
      [5.5, -9.2, 0],
    ];
    boothCoords.forEach(([bx, bz, rot], idx) => {
      const booth = new THREE.Group();
      booth.position.set(bx, 0, bz);
      booth.rotation.y = rot;
      cantinaShellGroup.add(booth);

      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 0.78, 10), darkSteelMat);
      pedestal.position.y = 0.39;
      pedestal.castShadow = true;
      booth.add(pedestal);
      addGroundContactShadow(booth, tex.blobShadow, 0.78, 0.78, 0.5, 0.024);
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.94, 0.1, 14), woodMetalMat);
      tableTop.position.y = 0.82;
      tableTop.castShadow = true;
      tableTop.receiveShadow = true;
      booth.add(tableTop);
      const tableRim = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.035, 6, 16), brassTrimMat);
      tableRim.rotation.x = Math.PI / 2;
      tableRim.position.y = 0.84;
      booth.add(tableRim);

      // Sculpted upholstered booth bench + rounded backrest + side bolsters
      const benchBase = new THREE.Mesh(
        createBeveledBoxGeo(2.26, 0.34, 0.78, 0.12, 0.035, 2, TILE_METERS.METAL),
        darkSteelMat
      );
      benchBase.position.set(0, 0.17, -1.45);
      benchBase.castShadow = true;
      booth.add(benchBase);
      addGroundContactShadow(booth, tex.blobShadow, 1.38, 0.72, 0.48, 0.024).position.set(0, 0.024, -1.45);
      const benchSeat = new THREE.Mesh(
        createRoundedBenchCushionGeo(2.22, 0.19, 0.78),
        boothPadMat
      );
      benchSeat.position.set(0, 0.42, -1.4);
      booth.add(benchSeat);
      const benchBack = new THREE.Mesh(
        createRoundedBenchCushionGeo(2.22, 0.68, 0.26),
        boothPadMat
      );
      benchBack.position.set(0, 0.78, -1.72);
      benchBack.castShadow = true;
      booth.add(benchBack);
      for (const sx of [-1.06, 1.06]) {
        const arm = new THREE.Mesh(
          createRoundedBenchCushionGeo(0.2, 0.56, 0.86),
          boothPadMat
        );
        arm.position.set(sx, 0.48, -1.42);
        booth.add(arm);
      }

      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.08, 10), brassTrimMat);
      lampBase.position.y = 0.91;
      booth.add(lampBase);
      const lamp = new THREE.Mesh(
        createBrassLanternGeo(0.11, 0.3),
        new THREE.MeshPhongMaterial({
          color: 0xd97706,
          emissive: 0xffcf7e,
          emissiveIntensity: 0.85,
          specular: 0xfef08a,
          shininess: 85,
        })
      );
      lamp.position.y = 1.09;
      booth.add(lamp);
      // Tiny drinking glasses on table
      for (const [gx, gz] of [[-0.42, 0.24], [0.46, -0.18]]) {
        const glass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.036, 0.12, 8),
          new THREE.MeshPhongMaterial({ color: 0x99d6e8, transparent: true, opacity: 0.65, specular: 0xe0f2fe, shininess: 92 })
        );
        glass.position.set(gx, 0.93, gz);
        booth.add(glass);
      }

      const lampHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: 0xffb357,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      lampHalo.scale.setScalar(0.75);
      lampHalo.position.y = 1.1;
      booth.add(lampHalo);

      cantinaCircles.push({ x: bx, z: bz, r: 1.4 });
    });

    // Glowing Aurebesh Neon Signs on side walls
    const cyanSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.4, 0.18),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignCyan,
        emissiveMap: tex.aurebeshSignCyan,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.15,
        shininess: 48,
      })
    );
    cyanSign.position.set(-13.6, 3.6, 0);
    cyanSign.rotation.y = Math.PI / 2;
    cantinaShellGroup.add(cyanSign);

    const amberSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.4, 0.18),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xf97316,
        emissiveIntensity: 1.15,
        shininess: 48,
      })
    );
    amberSign.position.set(13.6, 3.6, 0);
    amberSign.rotation.y = -Math.PI / 2;
    cantinaShellGroup.add(amberSign);

    // Glowing Holo-Console
    const holoGroup = new THREE.Group();
    holoGroup.position.set(NPCS.holo_console.pos[0], 0, NPCS.holo_console.pos[2]);
    holoGroup.rotation.y = NPCS.holo_console.yaw;
    cantinaGroup.add(holoGroup);

    const holoBase = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(0.65, 0.85, 1.05, 6), 0.75, 1.05, TILE_METERS.METAL),
      woodMetalMat
    );
    holoBase.position.y = 0.52;
    holoBase.castShadow = true;
    holoGroup.add(holoBase);
    addGroundContactShadow(holoGroup, tex.blobShadow, 1.05, 1.05, 0.52, 0.024);

    const holoDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.14, 0.65),
      new THREE.MeshBasicMaterial({ map: tex.holoScreen })
    );
    holoDeck.position.set(0, 1.1, 0.1);
    holoDeck.rotation.x = 0.35;
    holoGroup.add(holoDeck);

    const holoPyramid = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })
    );
    holoPyramid.position.set(0, 1.75, 0);
    holoGroup.add(holoPyramid);

    const holoLight = new THREE.PointLight(0x22d3ee, 11, 12, 1.6);
    holoLight.position.set(NPCS.holo_console.pos[0], 1.9, NPCS.holo_console.pos[2]);
    cantinaGroup.add(holoLight);
    cantinaCircles.push({ x: NPCS.holo_console.pos[0], z: NPCS.holo_console.pos[2], r: 1.05 });
    cantinaActorCircles.push({ x: NPCS.holo_console.pos[0], z: NPCS.holo_console.pos[2], r: 1.05 });

    // Cantina NPCs
    const bartenderRig = buildBartenderDroid(tex);
    bartenderRig.group.position.set(...NPCS.bartender_droid.pos);
    bartenderRig.group.rotation.y = NPCS.bartender_droid.yaw;
    cantinaGroup.add(bartenderRig.group);
    cantinaActorCircles.push({ x: NPCS.bartender_droid.pos[0], z: NPCS.bartender_droid.pos[2], r: 0.6 });

    const hunterRig = buildHoodedHunter(tex);
    hunterRig.group.position.set(...NPCS.hooded_hunter.pos);
    hunterRig.group.rotation.y = NPCS.hooded_hunter.yaw;
    cantinaGroup.add(hunterRig.group);
    cantinaCircles.push({ x: NPCS.hooded_hunter.pos[0], z: NPCS.hooded_hunter.pos[2], r: 0.65 });
    cantinaActorCircles.push({ x: NPCS.hooded_hunter.pos[0], z: NPCS.hooded_hunter.pos[2], r: 0.65 });

    // Lively Cantina Patrons (FFXII human anatomy + dresses/tunics)
    const cantinaPatronDefs: {
      variant: 'lady_teal' | 'lady_olive' | 'merchant_sand' | 'noble_teal';
      x: number;
      z: number;
      yaw: number;
      patrol: number;
    }[] = [
      { variant: 'lady_teal', x: 2.2, z: 1.2, yaw: -1.1, patrol: 0.85 },
      { variant: 'merchant_sand', x: 3.2, z: 4.5, yaw: -0.9, patrol: 0.7 },
      { variant: 'noble_teal', x: -5.2, z: -5.8, yaw: 0.4, patrol: 0.0 },
    ];
    cantinaPatronDefs.forEach((p, idx) => {
      const c = buildCitizenNPC(tex, p.variant);
      c.group.position.set(p.x, 0, p.z);
      c.group.rotation.y = p.yaw;
      cantinaGroup.add(c.group);
      cantinaCircles.push({ x: p.x, z: p.z, r: 0.55 });
      cantinaActorCircles.push({ x: p.x, z: p.z, r: 0.55 });
      cantinaCitizens.push({
        ...c,
        homeX: p.x,
        homeZ: p.z,
        patrolRadius: p.patrol,
        angle: idx * 2.1,
        speed: p.patrol > 0 ? 0.45 : 0,
        hasParasol: false,
      });
    });

    // ------------------------------------------------------------------------
    // BUILD ZONE 2: MOS EISLEY MULTI-SECTOR SPACEPORT CITY & OUTER RIM DUNES
    // ------------------------------------------------------------------------
    const spaceCircles: CircleCollider[] = [];
    const spaceBoxes: BoxCollider[] = [];
    const spaceCitizens: CitizenActor[] = [];
    const zoneDroids: Record<ZoneId, AnimatedDroid[]> = {
      cantina: [],
      spaceport: [],
      casino: [],
      mos_espa: [],
      jundland: [],
      jabbas_palace: [],
      player_house: [],
    };
    const zoneAliens: Record<ZoneId, AnimatedAlien[]> = {
      cantina: [],
      spaceport: [],
      casino: [],
      mos_espa: [],
      jundland: [],
      jabbas_palace: [],
      player_house: [],
    };

    // Continuous 340x340 displaced Tatooine desert terrain centered at (2, 0, 26)
    const terrainGeo = applyWorldPlaneUVs(
      new THREE.PlaneGeometry(340, 340, 96, 96),
      340,
      340,
      TILE_METERS.SAND
    );
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i) + 2;
      const vz = tPos.getZ(i) + 26;
      tPos.setX(i, vx);
      tPos.setZ(i, vz);
      tPos.setY(i, getDesertHeight(vx, vz));
    }
    terrainGeo.computeVertexNormals();
    bakeGroundAO(terrainGeo, 'spaceport');
    const spaceportSandMaterial = createRustCanyonSandMaterial(tex.desertSand, {
      baseColor: 0xffffff,
      vertexColorStrength: 0.65,
      rippleStrength: 1.05,
      sparkleStrength: 0.92,
      initialQuality: activeSandQuality,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, spaceportSandMaterial.material);
    terrainMesh.receiveShadow = true;
    spaceportGroup.add(terrainMesh);

    // Unified city foundation slab is built inside buildMosEisleyExpansion() (zero z-fighting)
    const plazaMat = new THREE.MeshLambertMaterial({
      map: tex.cobblestonePaving,
      color: 0xf29f54,
      vertexColors: true,
    });

    // SECTOR 1: CENTRAL STARPORT PLAZA — Iconic Dowager Queen Moisture Condenser Spire Monument
    const dowagerSpire = buildDowagerSpire(tex);
    dowagerSpire.position.set(0, 0.04, -3.5);
    spaceportGroup.add(dowagerSpire);
    spaceCircles.push({ x: 0, z: -3.5, r: 3.45 });

    // Street Utility GNK Power Droids ("Gonk" droids) stationed around plaza conduits
    [
      { x: 5.4, z: 1.8, yaw: -0.6 },
      { x: -5.0, z: -14.2, yaw: 0.45 },
      { x: 14.2, z: -14.5, yaw: -1.1 },
    ].forEach((gPos) => {
      const gonk = buildGonkDroid(tex);
      gonk.position.set(gPos.x, 0.05, gPos.z);
      gonk.rotation.y = gPos.yaw;
      spaceportGroup.add(gonk);
      spaceCircles.push({ x: gPos.x, z: gPos.z, r: 0.6 });
    });

    // SECTOR 2: NORTH CITY WALL & TWIN-PYLON DUNE GATE (separating Mos Eisley streets from Dune Sea)
    const northGate = buildMosEisleyGateArch(tex);
    northGate.position.set(0, 0, -24.0);
    spaceportGroup.add(northGate);
    // Flanking gate wall colliders matched 1:1 to buildMosEisleyGateArch (outer walls seamlessly continue at ±20.2)
    spaceBoxes.push({ minX: -20.2, maxX: -3.9, minZ: -25.4, maxZ: -22.6 });
    spaceBoxes.push({ minX: 3.9, maxX: 20.2, minZ: -25.4, maxZ: -22.6 });

    // SECTOR 3: WEST BAZAAR & ROOFTOP ADOBE TERRACE
    const upperTerrace = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(12, 3.8, 36), -1.9, 1.9, 0.54, 1.02),
        12,
        3.8,
        36,
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    upperTerrace.position.set(-24.3, 1.9, -2.0);
    upperTerrace.receiveShadow = true;
    spaceportGroup.add(upperTerrace);

    const terraceDeck = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeGroundAO(new THREE.BoxGeometry(12, 0.14, 36, 4, 1, 8), 'spaceport'),
        12,
        0.14,
        36,
        TILE_METERS.PAVING
      ),
      plazaMat
    );
    terraceDeck.position.set(-24.3, 3.81, -2.0);
    terraceDeck.receiveShadow = true;
    spaceportGroup.add(terraceDeck);

    // Sandstone Staircase ascending cleanly onto the West Bazaar Rooftop Terrace (low end at x=-13.5, top step y=3.8 flush at x=-18.3)
    const skyStairs = buildStoneStaircase(4.6, 3.8, 4.8, 11, tex);
    skyStairs.rotation.y = -Math.PI / 2;
    skyStairs.position.set(-15.9, 0.0, 12.0);
    spaceportGroup.add(skyStairs);

    // Complete Adobe Parapets enclosing all walkable terrace edges (leaving ONLY stair landing z = 9.6..14.4 open)
    const terraceBalMain = buildBalustradeRun(29.2, tex, 0xe07b34);
    terraceBalMain.rotation.y = Math.PI / 2;
    terraceBalMain.position.set(-18.55, 3.85, -5.2);
    spaceportGroup.add(terraceBalMain);
    spaceBoxes.push({ minX: -19.0, maxX: -18.1, minZ: -19.8, maxZ: 9.4 });

    // South stair-landing corner cap
    const terraceBalEastCap = buildBalustradeRun(1.6, tex, 0xe07b34);
    terraceBalEastCap.rotation.y = Math.PI / 2;
    terraceBalEastCap.position.set(-18.55, 3.85, 15.2);
    spaceportGroup.add(terraceBalEastCap);

    // North & South terrace end parapets
    const terraceBalNorth = buildBalustradeRun(12.0, tex, 0xe07b34);
    terraceBalNorth.position.set(-24.3, 3.85, -19.75);
    spaceportGroup.add(terraceBalNorth);

    const terraceBalSouth = buildBalustradeRun(12.0, tex, 0xe07b34);
    terraceBalSouth.position.set(-24.3, 3.85, 15.75);
    spaceportGroup.add(terraceBalSouth);

    // Ground-level bazaar lane curb parapet (leaves clean south entry open to the staircase)
    const balWestCurb = buildBalustradeRun(21.0, tex, 0xcc6528);
    balWestCurb.rotation.y = Math.PI / 2;
    balWestCurb.position.set(-14.2, 0.05, -4.5);
    spaceportGroup.add(balWestCurb);
    spaceBoxes.push({ minX: -14.7, maxX: -13.7, minZ: -15.5, maxZ: 6.4 });

    // Desert Scrub-Vines tucked against shady terrace overhangs
    for (const vz of [-14.5, -2.5]) {
      const vine = buildHangingVines(4.2, 2.2, tex);
      vine.rotation.y = Math.PI / 2;
      vine.position.set(-18.38, 2.65, vz);
      spaceportGroup.add(vine);
    }

    // Overhead Striped Bazaar Sun-Canopy Tarps shading Market Row
    [
      { x: -10.8, y: 4.5, z: -4.6, w: 6.2, l: 7.4, tint: 0xf29f54 },
      { x: -10.8, y: 4.5, z: -14.0, w: 6.2, l: 6.8, tint: 0xe07b34 },
    ].forEach((can) => {
      const canopy = buildStreetCanopy(can.w, can.l, tex, can.tint, can.y);
      canopy.position.set(can.x, can.y, can.z);
      spaceportGroup.add(canopy);
    });

    // 360° Mos Eisley Skyline + Cruising Skyhoppers (dynamic twin-sun day/night sky dome is global)
    const skyline = buildSkylineBackdrop(tex);
    spaceportGroup.add(skyline);

    const skySkiffs: { group: THREE.Group; baseZ: number; baseY: number; speed: number; dir: number }[] = [];
    skySkiffs.forEach((sk, i) => {
      sk.group.position.set(-55 + i * 75, sk.baseY, sk.baseZ);
      sk.group.rotation.y = sk.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      spaceportGroup.add(sk.group);
    });

    // Drifting airborne desert sand haze motes (ultra-cheap soft particles in outdoor air)
    const desertMoteCount = 96;
    const desertMotePos = new Float32Array(desertMoteCount * 3);
    for (let i = 0; i < desertMoteCount; i++) {
      desertMotePos[i * 3] = (Math.random() - 0.5) * 44;
      desertMotePos[i * 3 + 1] = 0.4 + Math.random() * 8.5;
      desertMotePos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const desertMoteGeo = new THREE.BufferGeometry();
    desertMoteGeo.setAttribute('position', new THREE.BufferAttribute(desertMotePos, 3));
    const desertMotes = new THREE.Points(
      desertMoteGeo,
      new THREE.PointsMaterial({
        map: tex.blasterGlow,
        color: 0xd97d4a,
        size: 0.56,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    desertMotes.frustumCulled = false;
    scene.add(desertMotes);

    // SECTOR 4: CANTINA QUARTER — Domed Chalmun's Cantina Exterior at (0, 0, 20.5)
    const extCantina = new THREE.Group();
    extCantina.position.set(0, 0, 20.5);
    spaceportGroup.add(extCantina);

    const extMain = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(new THREE.CylinderGeometry(8.5, 9.4, 6.4, 12), -3.2, 3.2, 0.55, 1.05),
        9.0,
        6.4,
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    extMain.position.y = 3.2;
    extMain.castShadow = true;
    extMain.receiveShadow = true;
    extCantina.add(extMain);

    const extDome = new THREE.Mesh(
      applyTriplanarWorldUVs(
        bakeVerticalAO(new THREE.SphereGeometry(8.0, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), 0, 8.0, 0.75, 1.05),
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    extDome.scale.set(1, 0.85, 1);
    extDome.position.y = 6.2;
    extCantina.add(extDome);

    const extArch = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(4.8, 4.9, 2.2), -2.45, 2.45, 0.55, 1.05),
        4.8,
        4.9,
        2.2,
        TILE_METERS.STONE_WALL
      ),
      wallMat
    );
    extArch.position.set(0, 2.45, -8.65);
    extCantina.add(extArch);

    const extDoor = buildExteriorBlastDoor(2.7, 3.55, tex, {
      leafTint: 0x6c7580,
      frameTint: 0x454e59,
      trimTint: 0xc2954c,
      seamColor: 0xffd58a,
      keypadColor: 0x38bdf8,
    });
    extDoor.position.set(0, 0, -9.7);
    extDoor.rotation.y = Math.PI;
    extCantina.add(extDoor);

    for (const sx of [-4.4, 4.4]) {
      const extWin = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), stainedWinMat);
      extWin.position.set(sx, 2.3, -7.7);
      extWin.rotation.y = Math.PI;
      extCantina.add(extWin);
    }

    const extSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.1, 0.2),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xffaa44,
        emissiveIntensity: 1.05,
        shininess: 48,
      })
    );
    extSign.position.set(0, 4.35, -9.88);
    extSign.rotation.y = Math.PI;
    extCantina.add(extSign);
    spaceCircles.push({ x: 0, z: 20.5, r: 9.2 });
    spaceBoxes.push({ minX: -2.55, maxX: 2.55, minZ: 10.75, maxZ: 12.6 });

    // Multi-Sector Mos Eisley Domed Mud-Plaster Compounds (shifted west for wide rooftop walkway & clear West Cantina Lane!)
    const arcadeSpecs = [
      { x: -26.0, y: 3.8, z: 8.5, w: 7.8, h: 7.4, d: 10.5, tint: 0xf29f54, domes: 2, banners: true },
      { x: -26.0, y: 3.8, z: -10.5, w: 8.2, h: 8.6, d: 11.5, tint: 0xe07b34, domes: 2, banners: true },
      { x: -35.8, y: 0.0, z: 10.5, w: 9.5, h: 9.8, d: 12.0, tint: 0xcc6528, domes: 1, banners: false },
      { x: -35.8, y: 0.0, z: -10.0, w: 10.0, h: 10.5, d: 13.0, tint: 0xe07b34, domes: 2, banners: true },
      { x: -23.8, y: 0.0, z: 22.8, w: 9.6, h: 7.2, d: 8.8, tint: 0xf29f54, domes: 1, banners: false },
    ];
    const arcadeBuildingGroups: THREE.Group[] = [];
    arcadeSpecs.forEach((b) => {
      const bGroup = buildArcadeBuilding(b.w, b.h, b.d, tex, {
        wallTint: b.tint,
        hasBanners: b.banners,
        domeCount: b.domes,
      });
      bGroup.position.set(b.x, b.y, b.z);
      spaceportGroup.add(bGroup);
      arcadeBuildingGroups.push(bGroup);
      spaceBoxes.push({
        minX: b.x - b.w / 2 - 0.5,
        maxX: b.x + b.w / 2 + 0.5,
        minZ: b.z - b.d / 2 - 0.5,
        maxZ: b.z + b.d / 2 + 0.5,
      });
    });

    // Arid Desert Scrub Palms & Planters
    const treeSpots: [number, number, number, number][] = [
      [-20.6, 3.8, 15.0, 0.95],
      [-20.8, 3.8, -1.8, 1.05],
      [19.2, 0.0, 9.2, 0.94],
      [-17.2, 0.0, 21.8, 0.9],
      [22.8, 0.0, -21.0, 0.98],
    ];
    treeSpots.forEach(([tx, ty, tz, sc]) => {
      const tree = buildFoliageTree(sc, tex);
      tree.position.set(tx, ty, tz);
      spaceportGroup.add(tree);
      if (ty < 1) {
        spaceCircles.push({ x: tx, z: tz, r: 0.75 });
      }
    });

    // Mos Eisley Iron-Pole Street Lanterns lining Central Plaza & Bazaar
    [
      [-5.8, 0, 6.4],
      [5.8, 0, 6.4],
      [-5.8, 0, -9.2],
      [5.8, 0, -9.2],
      [-4.6, 0, -20.8],
      [4.6, 0, -20.8],
      [-19.5, 3.8, 8.6],
      [-19.5, 3.8, -1.2],
    ].forEach(([lx, ly, lz]) => {
      const lamp = buildOrnateStreetlamp(tex);
      lamp.position.set(lx, ly, lz);
      spaceportGroup.add(lamp);
      if (ly < 1) spaceCircles.push({ x: lx, z: lz, r: 0.45 });
    });

    // Bustling Mos Eisley Bazaar Market Stalls with striped canopies & glowing spice jars
    // (replaced automatically with GLB canopy stalls when mos_eisley_buildings_props.glb loads)
    const mosEisleyStallSpecs = [
      { x: -11.4, z: -13.8, yaw: Math.PI * 0.46, col: 0xb24f20 },
      { x: -11.4, z: -2.2, yaw: Math.PI * 0.52, col: 0xe07b34 },
      { x: -17.4, z: 26.2, yaw: Math.PI * 0.58, col: 0x3b635c },
      { x: 9.8, z: 4.0, yaw: -Math.PI * 0.52, col: 0xcc6528 },
      { x: 8.0, z: 8.6, yaw: -Math.PI * 0.45, col: 0x9c4820 },
    ];
    const proceduralMarketStalls: THREE.Group[] = [];
    mosEisleyStallSpecs.forEach((s) => {
      const stall = buildMarketStall(tex, s.col);
      stall.position.set(s.x, 0, s.z);
      stall.rotation.y = s.yaw;
      spaceportGroup.add(stall);
      proceduralMarketStalls.push(stall);
      spaceCircles.push({ x: s.x, z: s.z, r: 1.5 });
    });

    // Bustling Mos Eisley Citizens & Merchants
    const plazaCitizenDefs: {
      variant: 'lady_teal' | 'lady_olive' | 'merchant_sand' | 'noble_teal';
      x: number;
      y: number;
      z: number;
      yaw: number;
      patrol: number;
    }[] = [
      { variant: 'lady_teal', x: -3.2, y: 0, z: 4.8, yaw: 2.2, patrol: 1.5 },
      { variant: 'lady_olive', x: -4.8, y: 0, z: 6.2, yaw: 2.5, patrol: 0.0 },
      { variant: 'merchant_sand', x: 5.5, y: 0, z: -2.2, yaw: -1.2, patrol: 1.3 },
      { variant: 'noble_teal', x: -3.6, y: 0, z: -11.4, yaw: 0.7, patrol: 1.3 },
      { variant: 'merchant_sand', x: 7.4, y: 0, z: -14.2, yaw: -0.5, patrol: 1.4 },
      { variant: 'lady_teal', x: -7.5, y: 0, z: -18.5, yaw: 1.1, patrol: 1.2 },
      { variant: 'noble_teal', x: -19.6, y: 3.8, z: 0.5, yaw: Math.PI * 0.5, patrol: 0.0 },
    ];
    plazaCitizenDefs.forEach((p, idx) => {
      const c = buildCitizenNPC(tex, p.variant);
      c.group.position.set(p.x, p.y, p.z);
      c.group.rotation.y = p.yaw;
      spaceportGroup.add(c.group);
      spaceCitizens.push({
        ...c,
        homeX: p.x,
        homeZ: p.z,
        patrolRadius: p.patrol,
        angle: idx * 1.4,
        speed: p.patrol > 0 ? 0.55 : 0,
        hasParasol: p.variant === 'lady_olive',
      });
    });

    // SECTOR 5: EAST DOCKING BAY 7 CIRCULAR PIT & FREIGHTER PAD (center x = 26, z = -10, radius = 13.5)
    const dockingBayRing = buildDockingBayRing(13.5, tex);
    dockingBayRing.position.set(26, 0, -10);
    spaceportGroup.add(dockingBayRing);
    // West Blast Gate Pylon Tower colliders (flanking open blast doorway at z = -13..-7)
    spaceBoxes.push({ minX: 11.4, maxX: 14.4, minZ: -14.5, maxZ: -12.5 });
    spaceBoxes.push({ minX: 11.4, maxX: 14.4, minZ: -7.5, maxZ: -5.5 });

    const padDeck = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(9.2, 9.6, 0.24, 16), 9.4, 0.24, TILE_METERS.METAL),
      new THREE.MeshPhongMaterial({
        map: tex.metalPlating,
        color: 0x62686e,
        specular: 0x94a3b8,
        shininess: 48,
      })
    );
    padDeck.position.set(26, 0.12, -10);
    padDeck.receiveShadow = true;
    spaceportGroup.add(padDeck);

    const padRamp = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(5.5, 0.24, 5.8), 5.5, 0.24, 5.8, TILE_METERS.METAL),
      new THREE.MeshPhongMaterial({
        map: tex.metalPlating,
        color: 0x565b61,
        specular: 0x85909d,
        shininess: 42,
      })
    );
    padRamp.position.set(14.8, 0.04, -10);
    padRamp.rotation.z = 0.045;
    padRamp.receiveShadow = true;
    spaceportGroup.add(padRamp);

    const shuttle = buildShuttleModel(tex);
    shuttle.position.set(26.5, 0.24, -10.2);
    shuttle.rotation.y = -Math.PI * 0.25;
    spaceportGroup.add(shuttle);
    spaceCircles.push({ x: 26.5, z: -10.2, r: 4.3 });

    const shuttleThrusterLight = new THREE.PointLight(0x38bdf8, 16, 20, 1.5);
    shuttleThrusterLight.position.set(29.2, 2.2, -13.2);
    spaceportGroup.add(shuttleThrusterLight);

    // Parked Cargo Landspeeder outside Cantina / Central Plaza
    const speeder = buildSpeederModel(tex);
    speeder.position.set(-8.2, 0, 3.8);
    speeder.rotation.y = Math.PI * 0.72;
    spaceportGroup.add(speeder);
    spaceCircles.push({ x: -8.2, z: 3.8, r: 2.1 });

    // City Gate Speeder Taxi Stand & Gate Archway slightly inside outer East Spaceport edge
    const spaceportTaxiStand = buildTaxiStand(tex, { withArchway: true, beaconHex: 0x38bdf8 });
    spaceportTaxiStand.position.set(25.5, 0, 10.5);
    spaceportGroup.add(spaceportTaxiStand);
    spaceCircles.push({ x: 26.8, z: 10.7, r: 1.65 });
    spaceCircles.push({ x: 23.9, z: 9.8, r: 0.78 });

    // Dock Mechanic NPC inside Docking Bay 7 Blast Gate
    const mechanicGroup = new THREE.Group();
    const mechRig = buildMechanicModel(tex);
    mechanicGroup.add(mechRig.group);
    mechanicGroup.position.set(...NPCS.dock_mechanic.pos);
    mechanicGroup.rotation.y = NPCS.dock_mechanic.yaw;
    spaceportGroup.add(mechanicGroup);
    spaceCircles.push({ x: NPCS.dock_mechanic.pos[0], z: NPCS.dock_mechanic.pos[2], r: 0.7 });

    // Purple-Banner Droid Outfitter Vendor (Orrik) in open Spaceport Plaza
    const droidVendorGroup = new THREE.Group();
    const droidVendorRig = buildMechanicModel(tex);
    droidVendorGroup.add(droidVendorRig.group);
    droidVendorGroup.position.set(...NPCS.droid_vendor.pos);
    droidVendorGroup.rotation.y = NPCS.droid_vendor.yaw;
    spaceportGroup.add(droidVendorGroup);
    spaceCircles.push({ x: NPCS.droid_vendor.pos[0], z: NPCS.droid_vendor.pos[2], r: 0.75 });

    const droidStall = buildMarketStall(tex, 0x7e22ce);
    droidStall.position.set(-8.8, 0, -8.8);
    droidStall.rotation.y = Math.PI * 0.25;
    spaceportGroup.add(droidStall);
    spaceCircles.push({ x: -8.8, z: -8.8, r: 1.5 });

    const vendorBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.28, 3.0, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    vendorBeacon.position.set(-8.8, 4.75, -8.8);
    spaceportGroup.add(vendorBeacon);

    const vendorCrest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    vendorCrest.position.set(-8.8, 3.65, -8.8);
    spaceportGroup.add(vendorCrest);

    const displayDroid = buildCustomCompanionDroid('astromech', 0xe5dff5, 0x7c3aed, tex);
    displayDroid.group.position.set(-5.6, 0, -8.2);
    displayDroid.group.rotation.y = 0.75;
    spaceportGroup.add(displayDroid.group);
    spaceCircles.push({ x: -5.6, z: -8.2, r: 0.55 });

    // SECTOR 6: NORTHERN DUNE SEA, MOISTURE VAPORATORS & TATOOINE MESA CANYON (z < -25)
    const vaporatorVanes: THREE.Group[] = [];
    const vaporatorSpots: [number, number][] = [
      [-14, -30],
      [11, -30],
      [-23, -41],
      [21, -39],
    ];
    vaporatorSpots.forEach(([vx, vz]) => {
      const vy = getDesertHeight(vx, vz);
      const vap = buildVaporator(tex);
      vap.group.position.set(vx, vy, vz);
      spaceportGroup.add(vap.group);
      vaporatorVanes.push(vap.vane);
      spaceCircles.push({ x: vx, z: vz, r: 1.35 });
    });

    // Famous Expanded Mos Eisley City Landmarks (Docking Bay 94 + YT-1300, Casino, Control Tower, Garrison, Sandcrawler, Tosche Garage, Dowager Queen)
    const eisleyExpansion = buildMosEisleyExpansion(
      spaceportGroup,
      tex,
      spaceCircles,
      spaceBoxes,
      spaceCitizens,
      vaporatorVanes
    );

    // Stratified Sandstone Mesa Buttes framing the Raider Canyon
    [
      { x: -32, z: -42, sx: 11, sy: 14, sz: 10 },
      { x: 34, z: -44, sx: 12, sy: 16, sz: 11 },
      { x: -29, z: -64, sx: 14, sy: 18, sz: 12 },
      { x: 31, z: -63, sx: 14, sy: 17, sz: 12 },
    ].forEach((m) => {
      const my = getDesertHeight(m.x, m.z);
      const mesa = buildMesaButte(m.sx, m.sy, m.sz, tex);
      mesa.position.set(m.x, my - 0.6, m.z);
      spaceportGroup.add(mesa);
      spaceCircles.push({ x: m.x, z: m.z, r: Math.min(m.sx, m.sz) * 0.85 });
    });

    // Walkable North Dune Gate leading straight from Mos Eisley Spaceport into Jundland Wastes Dunes
    const buildTrailGateArch = (beaconHex: number, stripeHex: number): THREE.Group => {
      const g = new THREE.Group();
      const stoneMat = new THREE.MeshLambertMaterial({ map: tex.stoneWallArcade, color: 0xc98a55 });
      const darkTrimMat = new THREE.MeshLambertMaterial({ map: tex.metalPlating, color: 0x3b2f26 });
      const beaconMat = new THREE.MeshBasicMaterial({
        color: beaconHex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const lampMat = new THREE.MeshBasicMaterial({ color: beaconHex });
      const stripeMat = new THREE.MeshBasicMaterial({ color: stripeHex });

      [-4.8, 4.8].forEach((sx) => {
        const pylon = new THREE.Mesh(
          applyWorldBoxUVs(new THREE.BoxGeometry(1.9, 6.4, 2.2), 1.9, 6.4, 2.2, TILE_METERS.STONE_WALL),
          stoneMat
        );
        pylon.position.set(sx, 3.2, 0);
        pylon.castShadow = true;
        pylon.receiveShadow = true;
        g.add(pylon);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.55, 2.65), darkTrimMat);
        cap.position.set(sx, 6.55, 0);
        g.add(cap);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 0.45), lampMat);
        lamp.position.set(sx, 4.1, sx < 0 ? 1.15 : -1.15);
        g.add(lamp);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 2.3), stripeMat);
        stripe.position.set(sx + (sx < 0 ? 0.92 : -0.92), 2.5, 0);
        g.add(stripe);
      });

      const lintel = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(12.2, 1.45, 2.4), 12.2, 1.45, 2.4, TILE_METERS.STONE_WALL),
        stoneMat
      );
      lintel.position.set(0, 6.7, 0);
      lintel.castShadow = true;
      g.add(lintel);

      const portalGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.15, 7.6, 10, 1, true), beaconMat);
      portalGlow.position.set(0, 3.8, 0);
      g.add(portalGlow);

      const signBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 0.25), lampMat);
      signBar.position.set(0, 5.95, 1.28);
      g.add(signBar);

      const gateLight = new THREE.PointLight(beaconHex, 10, 18, 1.4);
      gateLight.position.set(0, 4.4, 1.0);
      g.add(gateLight);

      addGroundContactShadow(g, tex.blobShadow, 5.8, 2.4, 0.5, 0.03);
      return g;
    };

    const makeGateSignMesh = (text: string, bgHex: string, fgHex: string): THREE.Mesh => {
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 96;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = fgHex;
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, cv.width - 8, cv.height - 8);
      ctx.fillStyle = fgHex;
      ctx.font = 'bold 42px "Rajdhani", "Arial", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cv.width / 2, cv.height / 2 + 2);
      const signTex = new THREE.CanvasTexture(cv);
      signTex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: signTex });
      return new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.35), mat);
    };

    const spaceportDuneGate = buildTrailGateArch(0xf59e0b, 0xd97706);
    const spGateY = getDesertHeight(0, -64.5);
    spaceportDuneGate.position.set(0, spGateY - 0.15, -64.5);
    const northGateSign = makeGateSignMesh('JUNDLAND WASTES ▲', '#1b1109', '#fbbf24');
    northGateSign.position.set(0, 6.72, 1.24);
    spaceportDuneGate.add(northGateSign);
    spaceportGroup.add(spaceportDuneGate);
    spaceCircles.push({ x: -4.8, z: -64.5, r: 1.35 });
    spaceCircles.push({ x: 4.8, z: -64.5, r: 1.35 });

    // Lit desert trail & beacon pylons guiding directly from North City Gate (z=-24) to Jundland Wastes Dune Gate (z=-64.5)
    const wastesPostMat = new THREE.MeshLambertMaterial({ map: tex.metalPlating, color: 0x4b3b2e });
    const wastesBeaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const wastesTrailMat = new THREE.MeshLambertMaterial({ map: tex.cobblestonePaving, color: 0xd99b5e });
    for (let tz = -27.5; tz >= -61.5; tz -= 4.0) {
      const ty = getDesertHeight(0, tz);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.12, 3.6), wastesTrailMat);
      slab.position.set(0, ty + 0.03, tz);
      slab.receiveShadow = true;
      spaceportGroup.add(slab);
    }
    [-28, -36, -44, -52, -60].forEach((pz) => {
      [-4.1, 4.1].forEach((px) => {
        const py = getDesertHeight(px, pz);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.2, 6), wastesPostMat);
        post.position.set(px, py + 1.05, pz);
        post.castShadow = true;
        spaceportGroup.add(post);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), wastesBeaconMat);
        lamp.position.set(px, py + 2.3, pz);
        spaceportGroup.add(lamp);
        spaceCircles.push({ x: px, z: pz, r: 0.38 });
      });
    });

    const jundlandReturnGate = buildTrailGateArch(0x38bdf8, 0x0284c7);
    const jlGateY = getJundlandHeight(0, 46.5);
    jundlandReturnGate.position.set(0, jlGateY - 0.15, 46.5);
    jundlandReturnGate.rotation.y = Math.PI;
    const returnGateSign = makeGateSignMesh('MOS EISLEY ▲', '#0c1926', '#7dd3fc');
    returnGateSign.position.set(0, 6.72, 1.24);
    jundlandReturnGate.add(returnGateSign);
    jundlandGroup.add(jundlandReturnGate);
    jundlandData.circles.push({ x: -4.8, z: 46.5, r: 1.35 });
    jundlandData.circles.push({ x: 4.8, z: 46.5, r: 1.35 });
    const boulderMat = new THREE.MeshLambertMaterial({
      map: tex.stoneWallArcade,
      color: 0xcc6528,
    });
    const boulderSpots: [number, number, number][] = [
      [-6, -34, 1.9],
      [6, -39, 2.2],
      [-12, -48, 2.4],
      [12, -52, 2.1],
      [-2, -58, 1.8],
      [-38, -32, 2.6],
      [42, -32, 2.8],
      [-96, 18, 3.0],
    ];
    boulderSpots.forEach(([bx, bz, br]) => {
      const by = getDesertHeight(bx, bz);
      const rock = new THREE.Mesh(
        applyTriplanarWorldUVs(new THREE.DodecahedronGeometry(br, 0), TILE_METERS.STONE_WALL),
        boulderMat
      );
      rock.position.set(bx, by + br * 0.45, bz);
      rock.rotation.set(bx * 0.3, bz * 0.5, 0.2);
      rock.scale.set(1.2, 0.82, 1.0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      spaceportGroup.add(rock);
      addGroundContactShadow(spaceportGroup, tex.blobShadow, br * 1.15, br * 0.96, 0.52, 0.026).position.set(bx, by + 0.03, bz);
      spaceCircles.push({ x: bx, z: bz, r: br * 0.9 });
    });

    // Destructible / Lootable Cargo Crates in Spaceport & Docking Bay 7
    interface CrateObj {
      id: string;
      mesh: THREE.Mesh;
      x: number;
      z: number;
      hp: number;
      looted: boolean;
      reward: 'credits' | 'bacta';
    }
    const crateMat = new THREE.MeshLambertMaterial({
      map: tex.cargoStripe,
      color: 0xe07b34,
    });
    const spaceCrateGeo = createBeveledBoxGeo(1.15, 1.15, 1.15, 0.1, 0.06, 2, TILE_METERS.METAL);
    const crates: CrateObj[] = [
      { id: 'crate_1', x: 18.2, z: -15.5, hp: 20, looted: false, reward: 'credits' as const },
      { id: 'crate_2', x: 19.6, z: -15.1, hp: 20, looted: false, reward: 'bacta' as const },
      { id: 'crate_3', x: -10.5, z: -13.5, hp: 20, looted: false, reward: 'credits' as const },
      { id: 'crate_4', x: -4.2, z: -32.0, hp: 20, looted: false, reward: 'bacta' as const },
    ].map((c) => {
      const cy = getDesertHeight(c.x, c.z);
      const mesh = new THREE.Mesh(spaceCrateGeo, crateMat.clone());
      mesh.position.set(c.x, cy + 0.58, c.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      addGroundContactShadow(mesh, tex.blobShadow, 0.92, 0.92, 0.56, -0.54);
      spaceportGroup.add(mesh);
      spaceCircles.push({ x: c.x, z: c.z, r: 0.85 });
      return { ...c, mesh };
    });

    // ------------------------------------------------------------------------
    // ENEMIES: SAND RAIDERS + CAPTAIN SKAR (NORTHERN DUNES)
    // ------------------------------------------------------------------------
    interface EnemyActor {
      id: string;
      name: string;
      isCaptain: boolean;
      isDroid?: boolean;
      rig: JointedActorRig;
      homeX: number;
      homeZ: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      maxHp: number;
      alive: boolean;
      fireCooldown: number;
      hitFlash: number;
      stridePhase: number;
    }

    const enemies: EnemyActor[] = [
      { id: 'raider_west', name: 'Sand Raider Scout', isCaptain: false, isDroid: false, homeX: -9.5, homeZ: -44, hp: 60 },
      { id: 'raider_east', name: 'Sand Raider Gunner', isCaptain: false, isDroid: false, homeX: 9.5, homeZ: -46, hp: 60 },
      { id: 'space_droid_1', name: 'Rogue Patrol Droid', isCaptain: false, isDroid: true, homeX: -17.5, homeZ: -36, hp: 85 },
      { id: 'captain_skar', name: 'Raider Captain Skar', isCaptain: true, isDroid: false, homeX: 0, homeZ: -54, hp: 145 },
    ].map((e) => {
      const rig = e.isDroid ? buildRogueDroidModel(tex) : buildRaiderModel(tex, e.isCaptain);
      const ey = getDesertHeight(e.homeX, e.homeZ);
      rig.group.position.set(e.homeX, ey, e.homeZ);
      spaceportGroup.add(rig.group);
      return {
        ...e,
        rig,
        x: e.homeX,
        y: ey,
        z: e.homeZ,
        yaw: 0,
        maxHp: e.hp,
        alive: true,
        fireCooldown: 1.0 + Math.random(),
        hitFlash: 0,
        stridePhase: Math.random() * Math.PI * 2,
      };
    });

    // Static city batching collapses ~2,400+ draw calls / ~1,060 shadow casters into a few dozen merged batches
    // while excluding every animated actor, ship, vane, crate, and interactive prop!
    const cityExclude = new Set<THREE.Object3D>([
      eisleyExpansion.radarDish,
      mechanicGroup,
      shuttle,
      speeder,
      spaceportTaxiStand,
      spaceportDuneGate,
      extCantina,
    ]);
    // Disable shadow casting on crowd citizens & airborne/secondary props (they already have crisp blob shadows!)
    const stripCityShadows = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).castShadow = false;
        }
      });
    };
    spaceCitizens.forEach((c) => {
      cityExclude.add(c.group);
      stripCityShadows(c.group);
    });
    Object.values(zoneDroids).forEach((arr) => arr.forEach((d) => cityExclude.add(d.group)));
    Object.values(zoneAliens).forEach((arr) => arr.forEach((a) => cityExclude.add(a.group)));
    enemies.forEach((e) => cityExclude.add(e.rig.group));
    proceduralMarketStalls.forEach((s) => cityExclude.add(s));
    arcadeBuildingGroups.forEach((b) => cityExclude.add(b));
    eisleyExpansion.cityBlockGroups.forEach((b) => cityExclude.add(b));
    crates.forEach((c) => cityExclude.add(c.mesh));
    vaporatorVanes.forEach((v) => cityExclude.add(v));
    skySkiffs.forEach((sk) => {
      cityExclude.add(sk.group);
      stripCityShadows(sk.group);
    });
    eisleyExpansion.details.trafficShips.forEach((sh) => stripCityShadows(sh.group));
    eisleyExpansion.details.dustDevils.forEach((dd) => stripCityShadows(dd.group));
    eisleyExpansion.expansion2.rovingDroids.forEach((rd) => stripCityShadows(rd.group));
    eisleyExpansion.expansion2.lowSpeeders.forEach((ls) => stripCityShadows(ls.group));
    eisleyExpansion.details.dynamicExclude.forEach((o) => cityExclude.add(o));
    // Spatial cell chunking (52m) enables frustum culling on BOTH main pass and shadow pass!
    batchStaticGroup(spaceportGroup, cityExclude, 2.8, 52);
    // Batch each sector & pass-2 static group individually so draw calls plummet while culling stays intact!
    const emptyExclude = new Set<THREE.Object3D>();
    const sectorExclude = new Set<THREE.Object3D>([
      ...eisleyExpansion.details.alleyHouseGroups,
      ...eisleyExpansion.details.alleyOverheadLines,
    ]);
    for (const sec of eisleyExpansion.details.sectors) {
      batchStaticGroup(sec.group, sectorExclude, 2.8);
    }
    for (const sg of eisleyExpansion.details.batchableStaticGroups) {
      batchStaticGroup(sg, emptyExclude, 2.8);
    }
    for (const bg of eisleyExpansion.expansion2.batchableGroups) {
      batchStaticGroup(bg, emptyExclude, 3.0, 64);
    }

    // ------------------------------------------------------------------------
    // PLAYER ACTOR & DYNAMIC BLASTER BOLT + POINTLIGHT POOL
    // ------------------------------------------------------------------------
    let playerRig = buildClassPlayerModel(selectedClassRef.current, tex);
    const localSpeechBubble = buildSpeechBubbleSprite();
    playerRig.group.add(localSpeechBubble.sprite);
    playerRig.group.visible = !firstPersonRef.current;
    scene.add(playerRig.group);

    // One-time debug verification of character rig visibility, extents & articulated pivots
    const checkGroup = (g: THREE.Group) => {
      g.updateMatrixWorld(true);
      let m = 0;
      let hid = 0;
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          m++;
          if (!o.visible) hid++;
        }
      });
      const sz = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      return `ok=${hid === 0 && sz.y > 0.8},m=${m},hid=${hid},sz=${sz.x.toFixed(2)}x${sz.y.toFixed(2)}x${sz.z.toFixed(2)}`;
    };
    const pChk = validateCharacterRig('player', playerRig);

    // Unified GLB runtime state (custom rigged player, skeleton-cloned NPCs, placed props & buildings)
    let glbPlayerInst: GlbCharacterInstance | null = null;
    let glbPlayerSlotCfg: GlbSlotAssignment | null = null;
    let glbPlayerReqSeq = 0;
    let syncAllRemoteGlbAvatars: (() => void) | null = null;
    let glbE11Tpv: GlbBlasterInstance | null = null;
    let glbE11GlbPlayer: GlbBlasterInstance | null = null;
    let glbE11Fpv: GlbBlasterInstance | null = null;
    const glbNpcClones = new Map<CitizenActor, { slot: GlbCharacterSlot; assetId: string; inst: GlbCharacterInstance }>();
    const glbNpcReqSeq: Partial<Record<GlbCharacterSlot, number>> = {};
    const glbStaticInsts = new Map<string, GlbStaticInstance>();
    const glbPlacementsPending = new Map<string, Promise<GlbStaticInstance | null>>();
    const glbPlacementsFailed = new Set<string>();
    let engineDisposed = false;

    const attachE11ToNativeHand = (rig: JointedActorRig) => {
      if (!glbE11Tpv || !rig.handWeapon) return;
      rig.handWeapon.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj !== glbE11Tpv?.muzzleFlash) {
          let p: THREE.Object3D | null = obj;
          let insideE11 = false;
          while (p && p !== rig.handWeapon) {
            if (p === glbE11Tpv?.group) {
              insideE11 = true;
              break;
            }
            p = p.parent;
          }
          if (!insideE11) obj.visible = false;
        }
      });
      rig.handWeapon.add(glbE11Tpv.group);
      glbE11Tpv.group.position.set(0, 0.01, 0.02);
      glbE11Tpv.group.rotation.set(0, 0, 0);
    };

    const setActorNativeMeshesVisible = (root: THREE.Object3D, visible: boolean) => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj !== localSpeechBubble.sprite && obj.name !== 'blobShadow') {
          obj.visible = visible;
        }
      });
    };

    const citizenRoleToGlbSlot = (c: CitizenActor): GlbCharacterSlot => {
      switch (c.role) {
        case 'bounty_hunter':
          return 'npc_bounty_hunter';
        case 'merchant':
          return 'npc_merchant';
        case 'dockworker':
          return 'npc_dockworker';
        case 'guard':
          return 'npc_guard';
        case 'droid':
          return 'npc_droid';
        default:
          return 'npc_spacer';
      }
    };

    const syncGlbPlayerImpl = async (
      cfg: GlbSlotAssignment | null,
      opts?: { forceReload?: boolean }
    ) => {
      glbPlayerSlotCfg = cfg;
      syncAllRemoteGlbAvatars?.();
      const reqId = ++glbPlayerReqSeq;
      if (!cfg) {
        if (glbPlayerInst) {
          scene.remove(glbPlayerInst.group);
          glbPlayerInst.dispose();
          glbPlayerInst = null;
        }
        setActorNativeMeshesVisible(playerRig.group, true);
        return;
      }
      const skipReload =
        !opts?.forceReload &&
        glbPlayerInst &&
        (glbPlayerInst.group.userData.assetId === cfg.assetId ||
          (cfg.assetId === INDEXEDDB_PLAYER_ASSET_ID && glbPlayerInst.group.userData.idbLoaded));
      if (skipReload && glbPlayerInst) {
        glbPlayerInst.applySlotTransform(cfg);
        glbPlayerInst.applyClipMap(cfg.clipMap || {});
        return;
      }
      const inst = await createGlbCharacterRigInstance(
        cfg.assetId,
        cfg,
        tex.blobShadow,
        1.78,
        { slot: 'player', forceReload: opts?.forceReload }
      );
      if (engineDisposed || reqId !== glbPlayerReqSeq) {
        inst?.dispose();
        return;
      }
      if (!inst) {
        console.warn(`[StormtrooperGLB] Failed to load player asset "${cfg.assetId}" — using fallback rig`);
        setActorNativeMeshesVisible(playerRig.group, true);
        return;
      }
      if (glbPlayerInst) {
        glbPlayerInst.attachWeaponToHand(null);
        scene.remove(glbPlayerInst.group);
        glbPlayerInst.dispose();
      }
      inst.group.userData.assetId = cfg.assetId;
      inst.group.userData.idbLoaded = inst.loadedFromIndexedDb;
      glbPlayerInst = inst;
      if (glbE11GlbPlayer) {
        glbPlayerInst.attachWeaponToHand(glbE11GlbPlayer);
      }
      scene.add(inst.group);
      setActorNativeMeshesVisible(playerRig.group, false);
      console.info(
        `[StormtrooperGLB] Loaded "${cfg.assetId}" (fromIDB=${inst.loadedFromIndexedDb}, clips=${Object.keys(inst.actions).length})`
      );
    };

    const allCitizenLists = () => [
      ...cantinaCitizens,
      ...spaceCitizens,
      ...casinoData.citizens,
      ...mosEspaData.citizens,
    ];

    const syncGlbNpcRoleImpl = async (slot: GlbCharacterSlot, cfg: GlbSlotAssignment | null) => {
      const reqId = (glbNpcReqSeq[slot] ?? 0) + 1;
      glbNpcReqSeq[slot] = reqId;
      const targets = allCitizenLists().filter((c) => citizenRoleToGlbSlot(c) === slot);
      if (!cfg) {
        for (const c of targets) {
          const prev = glbNpcClones.get(c);
          if (prev) {
            c.group.remove(prev.inst.group);
            prev.inst.dispose();
            glbNpcClones.delete(c);
          }
          setActorNativeMeshesVisible(c.group, true);
        }
        return;
      }
      for (const c of targets) {
        const prev = glbNpcClones.get(c);
        if (prev && prev.assetId === cfg.assetId) {
          prev.inst.applySlotTransform(cfg);
          prev.inst.applyClipMap(cfg.clipMap || {});
          continue;
        }
        const inst = await createGlbCharacterRigInstance(cfg.assetId, cfg, tex.blobShadow, 1.76);
        if (glbNpcReqSeq[slot] !== reqId) {
          inst?.dispose();
          return;
        }
        if (!inst) continue;
        if (prev) {
          c.group.remove(prev.inst.group);
          prev.inst.dispose();
        }
        // Hide built-in meshes cleanly and attach skeleton-cloned GLB inside the NPC's patrol root
        setActorNativeMeshesVisible(c.group, false);
        c.group.add(inst.group);
        glbNpcClones.set(c, { slot, assetId: cfg.assetId, inst });
      }
    };

    const refreshCantinaShellMode = (placements: GlbZonePlacement[]) => {
      const enabledCantinaPlacements = placements.filter(isCantinaShellReplacementPlacement);
      const customCantinaActive = enabledCantinaPlacements.some((p) => {
        const inst = glbStaticInsts.get(p.id);
        if (inst && inst.group.visible) return true;
        // Keep old Chalmun's shell hidden while the permanent Cantina GLB is still loading
        if (!glbPlacementsFailed.has(p.id) && glbPlacementsPending.has(p.id)) return true;
        return false;
      });
      hasCustomCantinaGlb = customCantinaActive;
      cantinaShellGroup.visible = !customCantinaActive;
      if (customCantinaActive) {
        barLanternLight.position.set(-2.0, 2.95, 2.0);
        cantinaEntryLight.position.set(-1.5, 2.65, -12.0);
        cantinaEntryLight.intensity = 18;
      } else {
        barLanternLight.position.set(0, 3.45, 0);
        cantinaEntryLight.position.set(0, 3.35, -10.8);
        cantinaEntryLight.intensity = 13;
      }
    };

    const syncGlbPlacementsImpl = async (placements: GlbZonePlacement[]) => {
      if (engineDisposed) return;
      const wantedIds = new Set(placements.map((p) => p.id));
      for (const [id, inst] of Array.from(glbStaticInsts.entries())) {
        if (!wantedIds.has(id)) {
          zoneGroupMap[inst.zone as ZoneId]?.remove(inst.group);
          inst.dispose();
          glbStaticInsts.delete(id);
          glbPlacementsFailed.delete(id);
        }
      }
      for (const id of Array.from(glbPlacementsFailed)) {
        if (!wantedIds.has(id)) glbPlacementsFailed.delete(id);
      }

      // Immediately hide old procedural shell if an enabled Cantina GLB placement is queued
      if (placements.some((p) => isCantinaShellReplacementPlacement(p) && !glbPlacementsFailed.has(p.id))) {
        hasCustomCantinaGlb = true;
        cantinaShellGroup.visible = false;
      }

      let addedBuilding = false;
      for (const p of placements) {
        if (engineDisposed) return;
        const gh = getGroundHeight(p.zone as ZoneId, p.x, p.z, p.y);
        const existing = glbStaticInsts.get(p.id);
        if (existing) {
          existing.applyPlacement(p, gh);
          continue;
        }

        // Deduplicate concurrent mount/manifest calls so a 22MB building GLB is never cloned twice
        let pending = glbPlacementsPending.get(p.id);
        if (pending) {
          const resolved = await pending;
          if (engineDisposed) return;
          if (resolved) {
            const latest = glbManifestRef.current.placements.find((mp) => mp.id === p.id);
            if (latest) {
              const latestGh = getGroundHeight(latest.zone as ZoneId, latest.x, latest.z, latest.y);
              resolved.applyPlacement(latest, latestGh);
            }
          }
          continue;
        }

        const isCantinaShell = isCantinaShellReplacementPlacement(p);
        if (isCantinaShell) {
          console.info(`[CantinaGLB] Loading ${p.label} (${p.assetId})...`);
        }

        pending = (async () => {
          try {
            const created = await createGlbStaticInstance(p, gh);
            if (!created) {
              glbPlacementsFailed.add(p.id);
              console.warn(`[GLBPlacement] Failed to load placement "${p.label}" (${p.assetId})`);
              if (isCantinaShell) {
                showToast('Cantina 3D model failed to load — using fallback', 3.0);
              }
              return null;
            }
            if (engineDisposed || !glbManifestRef.current.placements.some((mp) => mp.id === p.id)) {
              created.dispose();
              return null;
            }
            glbPlacementsFailed.delete(p.id);
            const prev = glbStaticInsts.get(p.id);
            if (prev) {
              zoneGroupMap[prev.zone as ZoneId]?.remove(prev.group);
              prev.dispose();
            }
            const latest = glbManifestRef.current.placements.find((mp) => mp.id === p.id) ?? p;
            const latestGh = getGroundHeight(latest.zone as ZoneId, latest.x, latest.z, latest.y);
            created.applyPlacement(latest, latestGh);
            zoneGroupMap[latest.zone as ZoneId]?.add(created.group);
            glbStaticInsts.set(p.id, created);
            if (isCantinaShell) {
              addedBuilding = true;
              console.info(`[CantinaGLB] Loaded ${p.label} into zone "${latest.zone}"`);
            }
            return created;
          } catch (err) {
            glbPlacementsFailed.add(p.id);
            console.error(`[GLBPlacement] Error loading "${p.label}" (${p.assetId}):`, err);
            if (isCantinaShell) {
              showToast('Cantina 3D model failed to load — using fallback', 3.0);
            }
            return null;
          } finally {
            glbPlacementsPending.delete(p.id);
          }
        })();

        glbPlacementsPending.set(p.id, pending);
        await pending;
      }

      if (engineDisposed) return;
      refreshCantinaShellMode(glbManifestRef.current.placements);
      if (addedBuilding && renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    };
    const eChk = enemies[0] ? validateCharacterRig('raider0', enemies[0].rig) : null;
    console.info(
      '[CharacterRigCheck]',
      [
        `player:ok=${pChk.ok},m=${pChk.meshCount},hid=${pChk.hiddenCount},sz=${pChk.size.join('x')},k=${pChk.hasKnees},e=${pChk.hasElbows}`,
        `bartender:${checkGroup(bartenderRig.group)}`,
        `hunter:${checkGroup(hunterRig.group)}`,
        `mechanic:${checkGroup(mechRig.group)}`,
        ...(eChk ? [`raider0:ok=${eChk.ok},m=${eChk.meshCount},hid=${eChk.hiddenCount},sz=${eChk.size.join('x')},k=${eChk.hasKnees},e=${eChk.hasElbows}`] : []),
      ].join(' | ')
    );
    let loggedMoveJoints = false;

    // Sculpted First-Person DL-18 Spacer Blaster Viewmodel (pulled forward past near plane so nothing ever clips!)
    const fpvBlaster = buildFpvBlasterViewmodel(tex);
    const fpvBlasterGroup = fpvBlaster.group;
    fpvBlasterGroup.visible = firstPersonRef.current;
    fpvBlasterGroup.scale.setScalar(1.48);
    fpvBlasterGroup.position.set(0.16, -0.26, -0.38);
    fpvBlasterGroup.rotation.set(0.01, 0.03, 0);
    camera.add(fpvBlasterGroup);

    // Load permanent Imperial E-11 Blaster GLB and rig it onto 3rd-person hand, rigged GLB rightHand bone & 1st-person viewmodel
    const reloadBlasterGlbImpl = async (cacheBust = false) => {
      if (cacheBust) {
        clearE11BlasterCache();
      }
      const url = cacheBust
        ? `./models/star_wars_blaster_e-11_free.glb?v=${Date.now()}`
        : './models/star_wars_blaster_e-11_free.glb';
      const [tpv, glbHand, fpv] = await Promise.all([
        loadE11BlasterInstance(url, 0.62),
        loadE11BlasterInstance(url, 0.62),
        loadE11BlasterInstance(url, 0.72),
      ]);
      if (engineDisposed) {
        tpv?.dispose();
        glbHand?.dispose();
        fpv?.dispose();
        return;
      }
      if (!tpv && !glbHand && !fpv) {
        console.warn('[E11BlasterGLB] Failed to load E-11 Blaster GLB — keeping procedural blaster');
        return;
      }
      if (tpv) {
        if (glbE11Tpv) {
          glbE11Tpv.group.parent?.remove(glbE11Tpv.group);
          glbE11Tpv.dispose();
        }
        glbE11Tpv = tpv;
        attachE11ToNativeHand(playerRig);
      }
      if (glbHand) {
        if (glbE11GlbPlayer) {
          glbE11GlbPlayer.group.parent?.remove(glbE11GlbPlayer.group);
          glbE11GlbPlayer.dispose();
        }
        glbE11GlbPlayer = glbHand;
        const curGlb = glbPlayerInst as GlbCharacterInstance | null;
        if (curGlb) curGlb.attachWeaponToHand(glbE11GlbPlayer);
      }
      if (fpv) {
        if (glbE11Fpv) {
          glbE11Fpv.group.parent?.remove(glbE11Fpv.group);
          glbE11Fpv.dispose();
        }
        glbE11Fpv = fpv;
        // Hide procedural DL-18 geometry inside fpvBlasterGroup while keeping the gloved trigger hand
        fpvBlasterGroup.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            let p: THREE.Object3D | null = obj;
            let keep = false;
            while (p && p !== fpvBlasterGroup) {
              if (p.name === 'fpv_right_hand' || p.name === 'fpv_left_hand') {
                keep = true;
                break;
              }
              p = p.parent;
            }
            if (!keep) obj.visible = false;
          }
        });
        fpv.group.rotation.y = Math.PI;
        fpv.group.position.set(0.002, -0.075, -0.015);
        fpvBlasterGroup.add(fpv.group);
      }
    };
    void reloadBlasterGlbImpl(false);

    // Load permanent Mos Eisley Buildings & Props GLB pack: replace bazaar stalls & dress plaza with sandstone pillars, crates, barrels & seating
    let mosEisleyPackDecor: MosEisleyPackDecor | null = null;
    void (async () => {
      const decor = await loadMosEisleyPackDecor(mosEisleyStallSpecs);
      if (engineDisposed) {
        decor?.dispose();
        return;
      }
      if (!decor) return;
      mosEisleyPackDecor = decor;
      proceduralMarketStalls.forEach((s) => {
        s.visible = false;
      });
      spaceportGroup.add(decor.group);
      decor.pillarColliders.forEach((c) => spaceCircles.push(c));
      decor.propColliders.forEach((c) => spaceCircles.push(c));
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    })();

    // Load permanent Mos Eisley Buildings Pack GLBs: replace all 5 terrace arcade buildings + all 13 city blocks
    let mosEisleyBuildingsDecor: MosEisleyBuildingsDecor | null = null;
    void (async () => {
      const proceduralTargets: THREE.Group[] = [
        ...arcadeBuildingGroups,
        ...eisleyExpansion.cityBlockGroups,
      ];
      const buildingSpecs: MosEisleyBuildingSlotSpec[] = [
        // 5 West Plaza / Cantina Terrace buildings
        { x: arcadeSpecs[0].x, y: arcadeSpecs[0].y, z: arcadeSpecs[0].z, w: arcadeSpecs[0].w, h: arcadeSpecs[0].h, d: arcadeSpecs[0].d, yaw: 0, preferCompound: true },
        { x: arcadeSpecs[1].x, y: arcadeSpecs[1].y, z: arcadeSpecs[1].z, w: arcadeSpecs[1].w, h: arcadeSpecs[1].h, d: arcadeSpecs[1].d, yaw: Math.PI, preferCompound: true },
        { x: arcadeSpecs[2].x, y: arcadeSpecs[2].y, z: arcadeSpecs[2].z, w: arcadeSpecs[2].w, h: arcadeSpecs[2].h, d: arcadeSpecs[2].d, yaw: Math.PI * 0.5, preferCompound: true },
        { x: arcadeSpecs[3].x, y: arcadeSpecs[3].y, z: arcadeSpecs[3].z, w: arcadeSpecs[3].w, h: arcadeSpecs[3].h, d: arcadeSpecs[3].d, yaw: 0, preferCompound: true },
        { x: arcadeSpecs[4].x, y: arcadeSpecs[4].y, z: arcadeSpecs[4].z, w: arcadeSpecs[4].w, h: arcadeSpecs[4].h, d: arcadeSpecs[4].d, yaw: -Math.PI * 0.5, preferCompound: true },
        // 13 outer Mos Eisley city blocks
        ...eisleyExpansion.cityBlockSpecs.map((cb, idx) => ({
          x: cb.x,
          y: 0,
          z: cb.z,
          w: cb.w,
          h: cb.h,
          d: cb.d,
          yaw: ((idx % 4) * Math.PI) / 2,
          preferCompound: true,
        })),
      ];
      const bDecor = await loadMosEisleyBuildingsDecor(buildingSpecs);
      if (engineDisposed) {
        bDecor?.dispose();
        return;
      }
      if (!bDecor) return;
      mosEisleyBuildingsDecor = bDecor;
      const replacedBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
      const replacedCityIndices = new Set<number>();
      bDecor.replacedIndices.forEach((idx) => {
        if (proceduralTargets[idx]) proceduralTargets[idx].visible = false;
        const spec = buildingSpecs[idx];
        if (spec) {
          const pad = 1.4;
          replacedBoxes.push({
            minX: spec.x - spec.w * 0.5 - pad,
            maxX: spec.x + spec.w * 0.5 + pad,
            minZ: spec.z - spec.d * 0.5 - pad,
            maxZ: spec.z + spec.d * 0.5 + pad,
          });
        }
        if (idx >= arcadeBuildingGroups.length) {
          replacedCityIndices.add(idx - arcadeBuildingGroups.length);
        }
      });
      eisleyExpansion.cityBlockWallSigns.forEach(({ blockIndex, group }) => {
        if (replacedCityIndices.has(blockIndex)) {
          group.visible = false;
        }
      });
      if (replacedBoxes.length > 0) {
        eisleyExpansion.details.hideDishesOverBoxes(replacedBoxes);
        eisleyExpansion.expansion2.hidePropsOverBoxes(replacedBoxes);
      }
      spaceportGroup.add(bDecor.group);
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    })();

    // Load Tatooine Buildings Kitbash GLB: replace all 17 alley houses + add skyline towers, spires, arches, vaporators & tents
    let mosEisleyKitbashDecor: MosEisleyKitbashDecor | null = null;
    void (async () => {
      const kDecor = await loadMosEisleyKitbashDecor(eisleyExpansion.details.alleyHouseSpecs);
      if (engineDisposed) {
        kDecor?.dispose();
        return;
      }
      if (!kDecor) return;
      mosEisleyKitbashDecor = kDecor;
      const alleyBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
      kDecor.replacedAlleyIndices.forEach((idx) => {
        const g = eisleyExpansion.details.alleyHouseGroups[idx];
        if (g) g.visible = false;
        const spec = eisleyExpansion.details.alleyHouseSpecs[idx];
        if (spec) {
          const pad = 1.6;
          alleyBoxes.push({
            minX: spec.x - spec.w * 0.5 - pad,
            maxX: spec.x + spec.w * 0.5 + pad,
            minZ: spec.z - spec.d * 0.5 - pad,
            maxZ: spec.z + spec.d * 0.5 + pad,
          });
        }
      });
      if (kDecor.replacedAlleyIndices.length > 0) {
        eisleyExpansion.details.alleyOverheadLines.forEach((line) => {
          line.visible = false;
        });
        eisleyExpansion.details.alleyWallSigns.forEach((sign) => {
          sign.visible = false;
        });
      }
      if (alleyBoxes.length > 0) {
        eisleyExpansion.details.hideDishesOverBoxes(alleyBoxes);
        eisleyExpansion.expansion2.hidePropsOverBoxes(alleyBoxes);
      }
      spaceportGroup.add(kDecor.group);
      kDecor.colliders.forEach((c) => spaceCircles.push(c));
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    })();

    // ------------------------------------------------------------------------
    // POPULATED STAR WARS DROIDS, ALIENS & AMBIENT VOICE EMITTERS (All 5 Zones)
    // Added AFTER static batching so every dome swivel, LED blink & patrol runs smoothly!
    // ------------------------------------------------------------------------
    const zoneVoices: Record<ZoneId, AmbientVoiceEmitter[]> = {
      cantina: [
        { x: NPCS.bartender_droid.pos[0], z: NPCS.bartender_droid.pos[2], kind: 'protocol', radius: 13, minDelay: 5.5, maxDelay: 11, cooldown: 3.2 },
        { x: NPCS.hooded_hunter.pos[0], z: NPCS.hooded_hunter.pos[2], kind: 'huttese', radius: 11, minDelay: 6.5, maxDelay: 13, cooldown: 4.5 },
      ],
      spaceport: [
        { x: -14, z: 10, kind: 'jawa', radius: 18, minDelay: 5.0, maxDelay: 11, cooldown: 3.5 },
        { x: 16, z: -2, kind: 'jawa', radius: 18, minDelay: 6.0, maxDelay: 12, cooldown: 5.0 },
      ],
      casino: [],
      mos_espa: [],
      jundland: [
        { x: -8, z: -32, kind: 'tusken', radius: 32, minDelay: 6.5, maxDelay: 14, cooldown: 4.2 },
        { x: 10, z: -40, kind: 'tusken', radius: 32, minDelay: 7.5, maxDelay: 15, cooldown: 7.0 },
        { x: -11, z: -14, kind: 'jawa', radius: 22, minDelay: 6.0, maxDelay: 12, cooldown: 5.0 },
      ],
      jabbas_palace: [
        { x: 0, z: -13.0, kind: 'huttese', radius: 18, minDelay: 7.0, maxDelay: 14, cooldown: 3.5 },
        { x: -14.5, z: 19.0, kind: 'protocol', radius: 13, minDelay: 6.5, maxDelay: 13, cooldown: 4.5 },
      ],
      player_house: [],
    };
    const zoneGroupMap: Record<ZoneId, THREE.Group> = {
      cantina: cantinaGroup,
      spaceport: spaceportGroup,
      casino: casinoGroup,
      mos_espa: mosEspaGroup,
      jundland: jundlandGroup,
      jabbas_palace: palaceGroup,
      player_house: houseGroup,
    };

    const addDroid = (
      zone: ZoneId,
      kind: Parameters<typeof buildStarWarsDroid>[0],
      x: number,
      z: number,
      yaw: number,
      voice?: AmbientVoiceKind,
      patrol?: { axis: 'x' | 'z'; dist: number; speed: number }
    ) => {
      const d = buildStarWarsDroid(kind, tex);
      const y = zone === 'spaceport' ? getDesertHeight(x, z) : zone === 'jundland' ? getJundlandHeight(x, z) : 0;
      d.baseX = x;
      d.baseZ = z;
      d.baseY = kind === 'hover_probe' ? y + 1.75 : y;
      d.group.position.set(x, y, z);
      d.group.rotation.y = yaw;
      if (patrol) {
        d.patrolAxis = patrol.axis;
        d.patrolDist = patrol.dist;
        d.speed = patrol.speed;
      }
      zoneGroupMap[zone].add(d.group);
      zoneDroids[zone].push(d);
      if (voice) {
        zoneVoices[zone].push({ x, z, kind: voice, radius: 17, minDelay: 4.5, maxDelay: 10.5, cooldown: 2.0 + Math.random() * 5.0 });
      }
    };

    const addAlien = (
      zone: ZoneId,
      species: Parameters<typeof buildAlienNPC>[0],
      x: number,
      z: number,
      yaw: number,
      accentHex?: number
    ) => {
      const a = buildAlienNPC(species, tex, { yaw, accentHex });
      const y = zone === 'spaceport' ? getDesertHeight(x, z) : zone === 'jundland' ? getJundlandHeight(x, z) : 0;
      a.baseX = x;
      a.baseZ = z;
      a.group.position.set(x, y, z);
      zoneGroupMap[zone].add(a.group);
      zoneAliens[zone].push(a);
      zoneVoices[zone].push({ x, z, kind: species, radius: 15, minDelay: 5.0, maxDelay: 11.5, cooldown: 2.2 + Math.random() * 5.5 });
    };

    // Cantina aliens & droids
    addAlien('cantina', 'bith', 3.4, -3.5, -1.3);
    addAlien('cantina', 'rodian', -5.9, 1.8, 1.2);
    addAlien('cantina', 'twilek', 6.1, -4.7, -2.1, 0xb94c4c);
    addAlien('cantina', 'ithorian', -5.8, 5.4, 2.2);
    addDroid('cantina', 'astromech_blue', 3.1, -0.5, -0.8, 'astromech');

    // Mos Eisley Spaceport droids & aliens
    addDroid('spaceport', 'astromech_red', 8.2, 8.6, -0.9, 'astromech');
    addDroid('spaceport', 'astromech_blue', 6.4, -2.8, -1.4, 'astromech');
    addDroid('spaceport', 'protocol_gold', -7.2, 5.2, 1.0, 'protocol');
    addDroid('spaceport', 'mouse', 0, -11.5, Math.PI / 2, undefined, { axis: 'x', dist: 5.5, speed: 2.8 });
    addDroid('spaceport', 'hover_probe', -12.5, -25.0, 0.5, 'astromech');
    addAlien('spaceport', 'rodian', -8.5, 1.5, 0.9);
    addAlien('spaceport', 'twilek', 3.6, 14.5, -1.8, 0x2c8c99);
    addAlien('spaceport', 'trandoshan', -5.4, -21.5, 0.4);
    zoneDroids.spaceport.forEach((d) => stripCityShadows(d.group));
    zoneAliens.spaceport.forEach((a) => stripCityShadows(a.group));

    // Krayt's Luck Casino droids & aliens
    addDroid('casino', 'protocol_silver', 3.5, -5.8, -0.6, 'protocol');
    addAlien('casino', 'twilek', -4.8, 1.2, 1.4, 0x3b8ea5);
    addAlien('casino', 'rodian', 5.0, 2.5, -1.5);
    addAlien('casino', 'bith', 0.2, 5.8, Math.PI);

    // Mos Espa Grand Arena lobby droids & aliens
    addDroid('mos_espa', 'astromech_ochre', 5.5, 76.0, -1.2, 'astromech');
    addDroid('mos_espa', 'mouse', 0, 74.5, Math.PI / 2, undefined, { axis: 'x', dist: 4.5, speed: 2.6 });
    addAlien('mos_espa', 'ithorian', -6.2, 78.5, 0.9);
    addAlien('mos_espa', 'twilek', 4.2, 82.0, -2.2, 0xc77d32);

    // Jundland Wastes probe droid
    addDroid('jundland', 'hover_probe', 8.5, -18.0, -0.6, 'astromech');

    // Batch remaining static zone groups (cantina shell, jundland, casino, mos_espa, lobby) after all droids/aliens are added
    const cantinaShellExclude = new Set<THREE.Object3D>([fanHub]);
    batchStaticGroup(cantinaShellGroup, cantinaShellExclude, 2.4);

    // Apex Dune Krayt Raid Boss & Ground Telegraph Ring inside Jundland Wastes
    const kraytBossRig = buildKraytBossModel(tex);
    const kraytHomeY = getJundlandHeight(-0.6, -33.8);
    kraytBossRig.group.position.set(-0.6, kraytHomeY, -33.8);
    jundlandGroup.add(kraytBossRig.group);
    const bossTelegraphRing = buildBossTelegraphRing();
    jundlandGroup.add(bossTelegraphRing.group);

    // Drivable Landspeeder & Swoop Bike Rigs for Jundland Wastes
    const localLandspeederRig = buildLandspeederModel(tex);
    localLandspeederRig.group.rotation.order = 'YXZ';
    localLandspeederRig.group.visible = false;
    jundlandGroup.add(localLandspeederRig.group);

    const localSwoopRig = buildSwoopBikeModel(tex);
    localSwoopRig.group.rotation.order = 'YXZ';
    localSwoopRig.group.visible = false;
    jundlandGroup.add(localSwoopRig.group);

    const jundlandExclude = new Set<THREE.Object3D>([
      jundlandData.shipmentBeacon,
      jundlandData.jabbaDoorRig.doorPivot,
      jundlandData.jabbaDoorRig.eyeGroup,
      jundlandData.jabbaDoorRig.doorLight,
      jundlandData.sarlaccRig.group,
      jundlandData.carkoonStrongbox.group,
      jundlandData.timeTrialRig.group,
      jundlandReturnGate,
      kraytBossRig.group,
      bossTelegraphRing.group,
      localLandspeederRig.group,
      localSwoopRig.group,
    ]);
    jundlandData.vaporatorVanes.forEach((v) => jundlandExclude.add(v));
    jundlandData.crates.forEach((c) => jundlandExclude.add(c.mesh));
    jundlandData.enemies.forEach((e) => jundlandExclude.add(e.rig.group));
    jundlandData.skySkiffs.forEach((sk) => jundlandExclude.add(sk.group));
    zoneDroids.jundland.forEach((d) => jundlandExclude.add(d.group));
    zoneAliens.jundland.forEach((a) => jundlandExclude.add(a.group));
    batchStaticGroup(jundlandGroup, jundlandExclude, 2.5);

    const palaceExclude = new Set<THREE.Object3D>(palaceData.excludeFromBatch);
    batchStaticGroup(palaceGroup, palaceExclude, 2.5);

    const casinoExclude = new Set<THREE.Object3D>([
      casinoData.slotJackpotLight,
      casinoData.pitLight,
      casinoData.centerChandelierLight,
    ]);
    casinoData.holoRings.forEach((hr) => casinoExclude.add(hr));
    casinoData.chandelierRings.forEach((cr) => casinoExclude.add(cr));
    casinoData.eqBars.forEach((eb) => casinoExclude.add(eb));
    casinoData.slotMachines.forEach((sm) => casinoExclude.add(sm.group));
    casinoData.citizens.forEach((c) => casinoExclude.add(c.group));
    zoneDroids.casino.forEach((d) => casinoExclude.add(d.group));
    zoneAliens.casino.forEach((a) => casinoExclude.add(a.group));
    batchStaticGroup(casinoGroup, casinoExclude, 3.0);

    const mosEspaExclude = new Set<THREE.Object3D>([
      podraceCtrl.group,
      mosEspaData.lobbyInteriorGroup,
    ]);
    mosEspaData.citizens.forEach((c) => mosEspaExclude.add(c.group));
    zoneDroids.mos_espa.forEach((d) => mosEspaExclude.add(d.group));
    zoneAliens.mos_espa.forEach((a) => mosEspaExclude.add(a.group));
    batchStaticGroup(mosEspaGroup, mosEspaExclude, 2.6);
    batchStaticGroup(mosEspaData.lobbyInteriorGroup, emptyExclude, 2.4);

    // Exterior Player Homestead Plot Domes (added after batching so doorway lights stay crisp)
    {
      const spPlot = HOUSING_PLOTS.spaceport;
      const spDome = buildHomesteadExteriorDome(tex);
      spDome.position.set(spPlot.x, getDesertHeight(spPlot.x, spPlot.z), spPlot.z);
      spDome.rotation.y = spPlot.yaw;
      spaceportGroup.add(spDome);
      spaceCircles.push({ x: spPlot.x, z: spPlot.z, r: 4.7 });

      const jlPlot = HOUSING_PLOTS.jundland;
      const jlDome = buildHomesteadExteriorDome(tex);
      jlDome.position.set(jlPlot.x, getJundlandHeight(jlPlot.x, jlPlot.z), jlPlot.z);
      jlDome.rotation.y = jlPlot.yaw;
      jundlandGroup.add(jlDome);
      jundlandData.circles.push({ x: jlPlot.x, z: jlPlot.z, r: 4.7 });

      const mePlot = HOUSING_PLOTS.mos_espa;
      const meDome = buildHomesteadExteriorDome(tex);
      meDome.position.set(mePlot.x, getMosEspaHeight(mePlot.x, mePlot.z), mePlot.z);
      meDome.rotation.y = mePlot.yaw;
      mosEspaGroup.add(meDome);
      mosEspaData.circles.push({ x: mePlot.x, z: mePlot.z, r: 4.7 });
    }

    // Furniture Store Stalls in Mos Eisley, Jundland Wastes, and Mos Espa
    {
      const spStore = FURNITURE_STORES.spaceport;
      const spStall = buildFurnitureStoreStallMesh('spaceport', tex);
      spStall.position.set(spStore.x, getDesertHeight(spStore.x, spStore.z), spStore.z);
      spaceportGroup.add(spStall);
      spaceCircles.push({ x: spStore.x, z: spStore.z, r: 2.2 });

      const jlStore = FURNITURE_STORES.jundland;
      const jlStall = buildFurnitureStoreStallMesh('jundland', tex);
      jlStall.position.set(jlStore.x, getJundlandHeight(jlStore.x, jlStore.z), jlStore.z);
      jundlandGroup.add(jlStall);
      jundlandData.circles.push({ x: jlStore.x, z: jlStore.z, r: 2.2 });

      const meStore = FURNITURE_STORES.mos_espa;
      const meStall = buildFurnitureStoreStallMesh('mos_espa', tex);
      meStall.position.set(meStore.x, getMosEspaHeight(meStore.x, meStore.z), meStore.z);
      mosEspaGroup.add(meStall);
      mosEspaData.circles.push({ x: meStore.x, z: meStore.z, r: 2.2 });
    }

    // Expose real 3D zone collider footprints to the 1024x1024 orbital satellite map engine
    satMapGeometryRef.current = {
      spaceport: { boxes: spaceBoxes, circles: spaceCircles },
      jundland: { boxes: jundlandData.boxes, circles: jundlandData.circles },
      jabbas_palace: { boxes: palaceData.upperBoxes, circles: palaceData.upperCircles },
      jabbas_palace_pit: { boxes: palaceData.pitBoxes, circles: palaceData.pitCircles },
      mos_espa: { boxes: mosEspaData.boxes, circles: mosEspaData.circles },
      cantina: { boxes: cantinaBoxes, circles: cantinaCircles },
      casino: { boxes: casinoData.floorBoxes[0], circles: casinoData.floorCircles[0] },
    };

    const _vMuzzleTmp = new THREE.Vector3();
    const _vVentTmp = new THREE.Vector3();
    const _vAimDirTmp = new THREE.Vector3();
    const _vAimPtTmp = new THREE.Vector3();
    const _vBoltPrevTmp = new THREE.Vector3();
    const _vLookTmp = new THREE.Vector3();
    const _vSparkTmp = new THREE.Vector3();
    const enemyWeaponFx = new Map<object, { flash: number; recoil: number }>();
    const engagedEnemies = new WeakSet<object>();
    const _cEnergy = new THREE.Color();

    // Shared World Combat & Raid Boss Runtime State
    const localCombatSim = new CombatSimulation();
    const damageNumberPool = new DamageNumberPool(scene, 20);
    const lootDropVisuals = new Map<string, { dto: SyncLootDropDTO; visual: LootDropVisual; zone: ZoneId }>();
    const aoeShockwaves: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; active: boolean; life: number; maxLife: number; maxRadius: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const swGeo = new THREE.RingGeometry(0.76, 1.0, 32);
      const swMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const swMesh = new THREE.Mesh(swGeo, swMat);
      swMesh.rotation.x = -Math.PI / 2;
      swMesh.visible = false;
      scene.add(swMesh);
      aoeShockwaves.push({ mesh: swMesh, mat: swMat, active: false, life: 0, maxLife: 0.55, maxRadius: 7.6 });
    }
    const enemySyncMeta = new Map<
      string,
      {
        tx: number;
        ty: number;
        tz: number;
        tyaw: number;
        moving: boolean;
        aggroTargetId: string | null;
        aggroTargetName: string | null;
      }
    >();
    const kraytBossState = {
      id: 'krayt_apex_boss',
      name: 'Apex Dune Krayt',
      x: -0.6,
      y: kraytHomeY,
      z: -33.8,
      tx: -0.6,
      ty: kraytHomeY,
      tz: -33.8,
      yaw: 0,
      tyaw: 0,
      hp: 720,
      maxHp: 720,
      alive: true,
      moving: false,
      phase: 1 as 1 | 2,
      respawnRemainingSec: 0,
      aggroTargetId: null as string | null,
      aggroTargetName: null as string | null,
      telegraph: null as CombatSnapshotDTO['enemies'][number]['telegraph'],
      hitFlash: 0,
      attackFlash: 0,
    };
    let latestCombatSnapshot: CombatSnapshotDTO | null = localCombatSim.getSnapshot();

    // Tight exact ray-vs-cylinder intersection for manual crosshair parallax convergence (zero magnetism)
    function intersectVerticalCylinderRay(
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      cx: number,
      cyMin: number,
      cyMax: number,
      cz: number,
      radius: number,
      tMin: number,
      tMax: number
    ): number {
      const ox = origin.x - cx;
      const oz = origin.z - cz;
      const a = dir.x * dir.x + dir.z * dir.z;
      if (a < 1e-6) return -1;
      const b = 2 * (ox * dir.x + oz * dir.z);
      const c = ox * ox + oz * oz - radius * radius;
      const disc = b * b - 4 * a * c;
      if (disc < 0) return -1;
      const sqrtDisc = Math.sqrt(disc);
      const t0 = (-b - sqrtDisc) / (2 * a);
      const t1 = (-b + sqrtDisc) / (2 * a);
      for (const t of [t0, t1]) {
        if (t >= tMin && t <= tMax) {
          const hy = origin.y + dir.y * t;
          if (hy >= cyMin && hy <= cyMax) return t;
        }
      }
      return -1;
    }

    // Closest distance from a 3D segment (p0 -> p1) to a vertical cylinder (anti-tunneling hit check)
    function segmentHitsVerticalCylinder(
      p0: THREE.Vector3,
      p1: THREE.Vector3,
      cx: number,
      cyMin: number,
      cyMax: number,
      cz: number,
      radius: number
    ): boolean {
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const lenSqXZ = dx * dx + dz * dz;
      const t =
        lenSqXZ > 1e-8
          ? THREE.MathUtils.clamp(((cx - p0.x) * dx + (cz - p0.z) * dz) / lenSqXZ, 0, 1)
          : 0;
      const qx = p0.x + dx * t;
      const qy = p0.y + (p1.y - p0.y) * t;
      const qz = p0.z + dz * t;
      return Math.hypot(qx - cx, qz - cz) <= radius && qy >= cyMin && qy <= cyMax;
    }

    interface BoltProjectile {
      active: boolean;
      fromPlayer: boolean;
      cosmetic: boolean;
      colorHex: number;
      mesh: THREE.Mesh;
      light: THREE.PointLight | null;
      pos: THREE.Vector3;
      vel: THREE.Vector3;
      life: number;
      damage: number;
    }

    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.95, 6);
    boltGeo.rotateX(Math.PI / 2);
    const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const classBoltMats = new Map<number, THREE.MeshBasicMaterial>();
    const getBoltMaterial = (colorHex: number) => {
      let mat = classBoltMats.get(colorHex);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color: colorHex });
        classBoltMats.set(colorHex, mat);
      }
      return mat;
    };

    const boltPool: BoltProjectile[] = [];
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(boltGeo, getBoltMaterial(0x38bdf8));
      mesh.visible = false;
      scene.add(mesh);
      boltPool.push({
        active: false,
        fromPlayer: true,
        cosmetic: false,
        colorHex: 0x38bdf8,
        mesh,
        light: null,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        damage: 24,
      });
    }

    // Single pooled real-time PointLight for blaster bolts (keeps active PBR light count lean for 60fps)
    const boltPointLights: THREE.PointLight[] = [];
    const boltPl = new THREE.PointLight(0x38bdf8, 0, 10, 1.8);
    scene.add(boltPl);
    boltPointLights.push(boltPl);

    interface SparkParticle {
      active: boolean;
      sprite: THREE.Sprite;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
    }
    const sparkPool: SparkParticle[] = [];
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: 0xffaa44,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.visible = false;
      scene.add(sp);
      sparkPool.push({ active: false, sprite: sp, vel: new THREE.Vector3(), life: 0, maxLife: 0.25 });
    }

    function spawnSparks(pos: THREE.Vector3, colorHex: number, count = 5) {
      let spawned = 0;
      for (const s of sparkPool) {
        if (!s.active) {
          s.active = true;
          s.life = 0.24;
          s.maxLife = 0.24;
          s.sprite.visible = true;
          s.sprite.position.copy(pos);
          s.sprite.scale.setScalar(0.55);
          (s.sprite.material as THREE.SpriteMaterial).color.setHex(colorHex);
          (s.sprite.material as THREE.SpriteMaterial).opacity = 1;
          s.vel.set((Math.random() - 0.5) * 6, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 6);
          spawned++;
          if (spawned >= count) break;
        }
      }
    }

    function spawnBolt(
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      fromPlayer: boolean,
      damage: number,
      customColorHex?: number,
      cosmetic = false,
      customSpeed?: number
    ) {
      const slot = boltPool.find((b) => !b.active);
      if (!slot) return;
      const boltColor = customColorHex ?? (fromPlayer ? getClassDef(selectedClassRef.current).boltColorHex : 0xff453a);
      slot.active = true;
      slot.fromPlayer = fromPlayer;
      slot.cosmetic = cosmetic;
      slot.colorHex = boltColor;
      slot.damage = damage;
      slot.life = 1.4;
      slot.pos.copy(origin);
      slot.vel.copy(dir).normalize().multiplyScalar(customSpeed ?? (fromPlayer || cosmetic ? 36 : 22));
      slot.mesh.material = fromPlayer || cosmetic ? getBoltMaterial(boltColor) : enemyBoltMat;
      slot.mesh.position.copy(origin);
      _vLookTmp.copy(origin).add(dir);
      slot.mesh.lookAt(_vLookTmp);
      slot.mesh.visible = true;

      // Assign a pooled PointLight so the bolt casts light onto nearby walls/sand
      const freeLight = boltPointLights.find((pl) => pl.intensity === 0);
      if (freeLight) {
        freeLight.color.setHex(boltColor);
        freeLight.intensity = 14;
        freeLight.position.copy(origin);
        slot.light = freeLight;
      } else {
        slot.light = null;
      }

      spawnSparks(origin, boltColor, 2);
      audio.playBlaster(!fromPlayer && !cosmetic);
    }

    // ------------------------------------------------------------------------
    // MUTABLE GAME STATE
    // ------------------------------------------------------------------------
    const initClassStats = computeClassStats(selectedClassRef.current);
    const game = {
      zone: 'cantina' as ZoneId,
      classId: selectedClassRef.current as ClassId,
      px: ZONES.cantina.spawnPos[0],
      py: 0,
      pz: ZONES.cantina.spawnPos[2],
      playerYaw: ZONES.cantina.spawnYaw,
      camYaw: cameraYawForBodyYaw(ZONES.cantina.spawnYaw),
      camPitch: 0.06,
      fpvPitch: 0,
      camDist: 3.25,
      shoulderSide: 1 as 1 | -1,
      shoulderOffsetCur: 0.62,
      camDistCur: 3.25,
      pivotYCur: 1.48,
      adsHeld: false,
      firstPerson: firstPersonRef.current,
      hp: initClassStats.maxHp,
      maxHp: initClassStats.maxHp,
      energy: initClassStats.maxEnergy,
      maxEnergy: initClassStats.maxEnergy,
      energyRegenBonus: initClassStats.energyRegenBonus,
      credits: 80 + getClassDef(selectedClassRef.current).starterCreditsBonus,
      questStage: 0,
      droidQuestStage: 0,
      carkoonBountyStage: 0,
      skiffmasterDefeatedForBounty: false,
      sarlaccCooldown: 0,
      sarlaccRumbleCooldown: 0,
      palacePitCooldown: 0,
      jabbaRewardClaimed: false,
      ev9d9RewardClaimed: false,
      palaceCrateLooted: false,
      companionDroid: null as CompanionDroidConfig | null,
      companionCooldown: 0,
      companionBuffSec: 0,
      forceHudFlush: true,
      snapCamera: true,
      discoveredMosEspa: false,
      discoveredDistricts: ['cantina_courtyard'] as MosEisleyDistrictId[],
      lastDistrictId: null as MosEisleyDistrictId | null,
      districtBanner: null as { name: string; subtitle: string } | null,
      districtBannerTimer: 0,
      metalClankTimer: 1.8,
      flybyTimer: 9.5,
      scrapChirpTimer: 5.2,
      sectorCullTimer: 0,
      dayTime: DEFAULT_DAY_TIME,
      inventory: [
        { id: 'dl18_blaster', qty: 1 },
        { id: 'bacta_vial', qty: 1 },
      ] as InventoryEntry[],
      stridePhase: 0,
      stepTrigger: 0,
      fireCooldown: 0,
      aimTimer: 0,
      gunDrawn: false,
      drawBlend: 0,
      aimBlend: 0,
      recoilKick: 0,
      muzzleFlashTimer: 0,
      holsterIdleTimer: 0,
      ventTimer: 0,
      lookSwayX: 0,
      lookSwayY: 0,
      transitioning: false,
      portalCooldown: 0,
      paused: false,
      modalLocked: false,
      seatedSeatId: null as string | null,
      seatedSlot: null as SeatSlotIndex | null,
      spectatorCamMode: 'stand' as SpectatorCamMode,
      tracksideIdx: 0,
      spectatorFov: 74,
      preSeatFirstPerson: firstPersonRef.current,
      rideAnimTimer: 0,
      toast: null as string | null,
      toastTimer: 0,
      activeDialogueNpcId: null as string | null,
      localEmote: null as { id: EmoteId; startedAtSec: number; untilSec: number } | null,
      downed: false,
      downedTimer: 0,
      crouching: false,
      scrapCount: 0,
      vehicleKind: 'landspeeder' as VehicleKind,
      hasBoostUpgrade: false,
      hasSpeedUpgrade: false,
      hasRadarUpgrade: false,
      discoveredJundlandLandmarks: [] as string[],
      vehicleParked: false,
      vehicleState: createInitialVehicleState(
        'landspeeder',
        -10.5,
        getJundlandHeight(-10.5, 34.5) + VEHICLE_SPECS.landspeeder.hoverHeight,
        34.5,
        0
      ),
      timeTrial: {
        active: false,
        countdown: 0,
        elapsedMs: 0,
        gateIndex: 0,
        vehicleKind: 'landspeeder' as VehicleKind,
        bestMs: (() => {
          try {
            const raw = localStorage.getItem(TIME_TRIAL_PB_KEY);
            if (raw) {
              const parsed = JSON.parse(raw) as { landspeeder?: number | null; swoop?: number | null };
              return {
                landspeeder: typeof parsed.landspeeder === 'number' ? parsed.landspeeder : null,
                swoop: typeof parsed.swoop === 'number' ? parsed.swoop : null,
              };
            }
          } catch {
            // ignore
          }
          return { landspeeder: null as number | null, swoop: null as number | null };
        })(),
        lastRun: null as {
          timeMs: number;
          medal: TimeTrialMedal;
          vehicleKind: VehicleKind;
          isNewBest: boolean;
        } | null,
      },
    };

    const rancorState = {
      id: 'palace_rancor',
      name: 'Bull Rancor (Pateesa)',
      x: 0,
      y: -11.0,
      z: -9.0,
      yaw: 0,
      hp: 950,
      maxHp: 950,
      alive: true,
      defeatedEver: false,
      respawnTimer: 0,
      stunTimer: 0,
      hitFlash: 0,
      attackTimer: 1.8,
      slamTelegraphTimer: 0,
      slamX: 0,
      slamZ: -9.0,
      stridePhase: 0,
      moving: false,
      gateSlamTimer: 0,
      gateCooldown: 0,
      gateHitApplied: false,
    };

    function showToast(msg: string, dur = 2.6) {
      game.toast = msg;
      game.toastTimer = dur;
    }

    function addInventoryItem(id: string, qty = 1) {
      const existing = game.inventory.find((i) => i.id === id);
      if (existing) existing.qty += qty;
      else game.inventory.push({ id, qty });
    }

    function removeInventoryItem(id: string, qty = 1): boolean {
      const idx = game.inventory.findIndex((i) => i.id === id);
      if (idx === -1 || game.inventory[idx].qty < qty) return false;
      game.inventory[idx].qty -= qty;
      if (game.inventory[idx].qty <= 0) game.inventory.splice(idx, 1);
      return true;
    }

    function hasFreeTaxiPass(): boolean {
      return (
        game.questStage === 1 ||
        game.inventory.some((i) => i.id === 'mos_espa_pass' || i.id === 'bounty_puck')
      );
    }

    function standUpFromSpectatorSeat() {
      if (!game.seatedSeatId) return;
      const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
      game.seatedSeatId = null;
      game.seatedSlot = null;
      game.spectatorCamMode = 'stand';
      mpClient.releaseSeat();
      mosEspaData.lobbyInteriorGroup.visible = true;
      if (seat) {
        game.px = seat.standPos[0];
        game.py = seat.standPos[1];
        game.pz = seat.standPos[2];
        game.playerYaw = Math.PI;
        game.camYaw = 0;
        game.fpvPitch = 0;
        camera.position.set(
          seat.standPos[0],
          seat.standPos[1] + (game.preSeatFirstPerson ? 1.52 : 2.3),
          seat.standPos[2] + (game.preSeatFirstPerson ? 0 : 4.2)
        );
      }
      // Restore player's 1st/3rd view preference
      const pref = game.preSeatFirstPerson;
      game.firstPerson = pref;
      firstPersonRef.current = pref;
      setFirstPerson(pref);
      mpClient.sendUpdate(getLocalSyncSnap(), true);
      showToast('Returned to Arena Ground Lobby', 1.8);
    }

    // Collect all practical outdoor PointLights once so they dim in bright noon & blaze warm at night
    const outdoorPracticalLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
    [spaceportGroup, jundlandGroup, mosEspaGroup].forEach((grp) => {
      grp.traverse((obj) => {
        if ((obj as THREE.PointLight).isPointLight) {
          const pl = obj as THREE.PointLight;
          if (pl !== shuttleThrusterLight) {
            outdoorPracticalLights.push({ light: pl, baseIntensity: pl.intensity });
          }
        }
      });
    });

    function applyZoneEnvironment(zoneId: ZoneId) {
      const z = ZONES[zoneId];
      game.zone = zoneId;
      cantinaGroup.visible = zoneId === 'cantina';
      spaceportGroup.visible = zoneId === 'spaceport';
      jundlandGroup.visible = zoneId === 'jundland';
      mosEspaGroup.visible = zoneId === 'mos_espa';
      casinoGroup.visible = zoneId === 'casino';
      palaceGroup.visible = zoneId === 'jabbas_palace';
      houseGroup.visible = zoneId === 'player_house';
      mosEspaData.lobbyInteriorGroup.visible = zoneId === 'mos_espa' && !game.seatedSeatId;
      const isIndoor = z.fogType === 'exp2';
      dynamicSky.group.visible = !isIndoor;
      desertMotes.visible = !isIndoor && perfCfg.ambientParticlesEnabled;
      if (zoneId !== 'jundland') {
        jundlandDesertFX.clearTrails();
      }
      if (zoneId !== 'spaceport') {
        spaceportDesertFX.clearTrails();
      }
      jundlandDesertFX.group.visible = zoneId === 'jundland';
      spaceportDesertFX.group.visible = zoneId === 'spaceport';
      if (isIndoor) {
        game.gunDrawn = false;
        game.aimTimer = 0;
        game.holsterIdleTimer = 0;
      }
      if (isIndoor) {
        scene.background = new THREE.Color(z.skyColor);
        scene.fog = new THREE.FogExp2(z.fogColor, Math.min(z.fogDensity ?? 0.015, 0.016));
        keySun.target.position.set(0, 0, 0);
        keySun.position.set(14, 24, 12);
        xbox360Rig.applyIndoorRig(
          zoneId,
          hemiLight,
          fillLight,
          keySun,
          renderer,
          0,
          xbox360LightingRef.current
        );
      } else {
        computeDayNightState(game.dayTime, dayNight);
        scene.background = dayNight.fogColor.clone();
        const baseNear = z.fogNear ?? 28;
        const baseFar = z.fogFar ?? 132;
        scene.fog = new THREE.Fog(
          dayNight.fogColor.getHex(),
          baseNear * dayNight.fogNearScale,
          baseFar * dayNight.fogFarScale
        );
        xbox360Rig.applyOutdoorRig(
          dayNight,
          hemiLight,
          fillLight,
          keySun,
          renderer,
          camera,
          0,
          xbox360LightingRef.current,
          isTouchHardware
        );
      }
      audio.setZone(zoneId);
      game.forceHudFlush = true;
      game.snapCamera = true;
      // Avoid synchronous renderer.compile() spikes when entering dense interior zones like the casino
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    applyZoneEnvironment('cantina');

    function transitionToZone(
      targetZone: ZoneId,
      opts?: {
        spawnPos?: [number, number, number];
        spawnYaw?: number;
        toastMsg?: string;
        delayMs?: number;
      }
    ) {
      if (game.transitioning) return;
      if (game.seatedSeatId) {
        standUpFromSpectatorSeat();
      }
      if (game.vehicleState.mounted) {
        game.vehicleState.mounted = false;
        game.vehicleState.vx = 0;
        game.vehicleState.vz = 0;
        game.vehicleState.vy = 0;
        game.vehicleState.speed = 0;
        game.vehicleState.isBoosting = false;
      }
      game.crouching = false;
      if (game.timeTrial.active && targetZone !== 'jundland') {
        game.timeTrial.active = false;
        game.timeTrial.countdown = 0;
        game.timeTrial.elapsedMs = 0;
        game.timeTrial.gateIndex = 0;
        for (const g of jundlandData.timeTrialRig.gates) g.group.visible = false;
      }
      game.transitioning = true;
      audio.playDoorTransition();
      const startDelay = opts?.delayMs ?? 0;

      window.setTimeout(() => {
        setFadeOpacity(1);

        window.setTimeout(() => {
          // Clear active projectiles
          for (const b of boltPool) {
            b.active = false;
            b.mesh.visible = false;
            if (b.light) {
              b.light.intensity = 0;
              b.light = null;
            }
          }
          applyZoneEnvironment(targetZone);
          if (targetZone === 'mos_espa' && !game.discoveredMosEspa) {
            game.discoveredMosEspa = true;
            audio.playQuestFanfare();
          }

          game.portalCooldown = 2.5;

          if (opts?.spawnPos) {
            game.px = opts.spawnPos[0];
            game.pz = opts.spawnPos[2];
            game.py = getGroundHeight(targetZone, opts.spawnPos[0], opts.spawnPos[2], opts.spawnPos[1]);
            game.playerYaw = opts.spawnYaw ?? Math.PI;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
            if (targetZone === 'spaceport' || targetZone === 'jundland') {
              game.camPitch = 0.04;
            }
          } else if (targetZone === 'spaceport') {
            game.px = 0;
            game.pz = 2.8;
            game.py = getGroundHeight('spaceport', 0, 2.8);
            game.playerYaw = Math.PI;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.camPitch = 0.04;
            game.fpvPitch = 0;
          } else if (targetZone === 'casino') {
            game.px = 0;
            game.pz = -24.0;
            game.py = 0;
            game.playerYaw = 0;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else if (targetZone === 'cantina') {
            game.px = 0;
            game.pz = -10.8;
            game.py = 0;
            game.playerYaw = 0;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else if (targetZone === 'jundland') {
            game.px = ZONES.jundland.spawnPos[0];
            game.pz = ZONES.jundland.spawnPos[2];
            game.py = getGroundHeight('jundland', game.px, game.pz);
            game.playerYaw = ZONES.jundland.spawnYaw;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
            if (!game.vehicleParked) {
              game.vehicleParked = true;
              game.vehicleState.kind = game.vehicleKind;
              game.vehicleState.x = -10.5;
              game.vehicleState.z = 34.5;
              game.vehicleState.y =
                getJundlandHeight(-10.5, 34.5) + VEHICLE_SPECS[game.vehicleKind].hoverHeight * 0.65;
              game.vehicleState.yaw = 0;
            }
          } else if (targetZone === 'mos_espa') {
            game.px = ZONES.mos_espa.spawnPos[0];
            game.pz = ZONES.mos_espa.spawnPos[2];
            game.py = getGroundHeight('mos_espa', game.px, game.pz);
            game.playerYaw = ZONES.mos_espa.spawnYaw;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else if (targetZone === 'jabbas_palace') {
            game.px = ZONES.jabbas_palace.spawnPos[0];
            game.pz = ZONES.jabbas_palace.spawnPos[2];
            game.py = getGroundHeight('jabbas_palace', game.px, game.pz, 0);
            game.playerYaw = ZONES.jabbas_palace.spawnYaw;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.camPitch = 0.08;
            game.fpvPitch = 0;
          } else if (targetZone === 'player_house') {
            game.px = ZONES.player_house.spawnPos[0];
            game.pz = ZONES.player_house.spawnPos[2];
            game.py = 0;
            game.playerYaw = ZONES.player_house.spawnYaw;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.camPitch = 0.08;
            game.fpvPitch = 0;
            rebuildHouseItems();
          } else {
            game.px = 0;
            game.pz = -10.8;
            game.py = 0;
            game.playerYaw = 0;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          }

          showToast(opts?.toastMsg ?? `Entered ${ZONES[targetZone].name}`, 2.5);
          setFadeOpacity(0);
          window.setTimeout(() => {
            game.transitioning = false;
            game.rideAnimTimer = 0;
          }, 320);
        }, 340);
      }, startDelay);
    }

    // ------------------------------------------------------------------------
    // COMPANION DROID FOLLOWER (local player + remote teammates)
    // ------------------------------------------------------------------------
    let localCompanionRig: {
      cfg: CompanionDroidConfig;
      group: THREE.Group;
      head: THREE.Group;
      blinkMat: THREE.MeshBasicMaterial;
      x: number;
      y: number;
      z: number;
      yaw: number;
    } | null = null;

    const rebuildLocalCompanion = (cfg: CompanionDroidConfig | null) => {
      if (localCompanionRig) {
        scene.remove(localCompanionRig.group);
        localCompanionRig = null;
      }
      if (!cfg) return;
      const preset = getDroidColorPreset(cfg.colorId);
      const built = buildCustomCompanionDroid(cfg.type, preset.bodyHex, preset.accentHex, tex);
      const rawSx = game.px - Math.cos(game.playerYaw) * 1.15 - Math.sin(game.playerYaw) * 0.65;
      const rawSz = game.pz + Math.sin(game.playerYaw) * 1.15 - Math.cos(game.playerYaw) * 0.65;
      const [sx, sz] = resolveCollisions(game.zone, rawSx, rawSz);
      const sy = getGroundHeight(game.zone, sx, sz);
      built.group.position.set(sx, sy, sz);
      built.group.rotation.y = game.playerYaw;
      scene.add(built.group);
      localCompanionRig = {
        cfg: { ...cfg },
        group: built.group,
        head: built.head,
        blinkMat: built.blinkMat,
        x: sx,
        y: sy,
        z: sz,
        yaw: game.playerYaw,
      };
    };

    // ------------------------------------------------------------------------
    // MULTIPLAYER REMOTE AVATARS & WEBSOCKET SYNC
    // ------------------------------------------------------------------------
    interface RemoteActorEntry {
      state: RemotePlayerState;
      rig: JointedActorRig;
      nameplate: { sprite: THREE.Sprite; texture: THREE.CanvasTexture; update: (n: string, c: ClassId) => void };
      speechBubble: SpeechBubbleVisual;
      downedBeacon: DownedBeaconVisual | null;
      activeEmote: EmoteId | null;
      emoteStartedAtSec: number;
      emoteUntilSec: number;
      companion?: {
        key: string;
        group: THREE.Group;
        head: THREE.Group;
        x: number;
        y: number;
        z: number;
      } | null;
      vehicleLandspeeder?: ReturnType<typeof buildLandspeederModel> | null;
      vehicleSwoop?: ReturnType<typeof buildSwoopBikeModel> | null;
      rx: number;
      ry: number;
      rz: number;
      ryaw: number;
      stride: number;
      glbInst?: GlbCharacterInstance | null;
      glbBlaster?: GlbBlasterInstance | null;
      glbAssetId?: string | null;
      glbReqSeq?: number;
    }

    const remoteActors = new Map<string, RemoteActorEntry>();
    let myPlayerId = '';

    const setRemoteNativeMeshesVisible = (entry: RemoteActorEntry, visible: boolean) => {
      const skipRoots = new Set<THREE.Object3D>();
      if (entry.glbInst) skipRoots.add(entry.glbInst.group);
      if (entry.downedBeacon) skipRoots.add(entry.downedBeacon.group);
      const isInsideSkipped = (obj: THREE.Object3D): boolean => {
        let cur: THREE.Object3D | null = obj;
        while (cur && cur !== entry.rig.group) {
          if (skipRoots.has(cur)) return true;
          cur = cur.parent;
        }
        return false;
      };
      entry.rig.group.traverse((obj) => {
        if (
          (obj as THREE.Mesh).isMesh &&
          obj.name !== 'blobShadow' &&
          obj !== entry.nameplate.sprite &&
          obj !== entry.speechBubble.sprite &&
          !isInsideSkipped(obj)
        ) {
          obj.visible = visible;
        }
      });
    };

    const syncRemoteGlbAvatar = async (entry: RemoteActorEntry) => {
      const cfg = glbPlayerSlotCfg;
      const reqSeq = (entry.glbReqSeq ?? 0) + 1;
      entry.glbReqSeq = reqSeq;
      if (!cfg) {
        if (entry.glbInst) {
          entry.glbInst.attachWeaponToHand(null);
          entry.rig.group.remove(entry.glbInst.group);
          entry.glbInst.dispose();
          entry.glbInst = null;
          entry.glbAssetId = null;
        }
        if (entry.glbBlaster) {
          entry.glbBlaster.group.parent?.remove(entry.glbBlaster.group);
          entry.glbBlaster.dispose();
          entry.glbBlaster = null;
        }
        setRemoteNativeMeshesVisible(entry, true);
        return;
      }
      if (entry.glbInst && entry.glbAssetId === cfg.assetId) {
        entry.glbInst.applySlotTransform(cfg);
        entry.glbInst.applyClipMap(cfg.clipMap || {});
        setRemoteNativeMeshesVisible(entry, false);
        return;
      }
      const [inst, remoteWeapon] = await Promise.all([
        createGlbCharacterRigInstance(cfg.assetId, cfg, tex.blobShadow, 1.78),
        entry.glbBlaster
          ? Promise.resolve(entry.glbBlaster)
          : loadE11BlasterInstance('./models/star_wars_blaster_e-11_free.glb', 0.62),
      ]);
      if (entry.glbReqSeq !== reqSeq || remoteActors.get(entry.state.id) !== entry) {
        inst?.dispose();
        if (remoteWeapon && remoteWeapon !== entry.glbBlaster) remoteWeapon.dispose();
        return;
      }
      if (!inst) {
        if (remoteWeapon && remoteWeapon !== entry.glbBlaster) remoteWeapon.dispose();
        setRemoteNativeMeshesVisible(entry, true);
        return;
      }
      if (entry.glbInst) {
        entry.glbInst.attachWeaponToHand(null);
        entry.rig.group.remove(entry.glbInst.group);
        entry.glbInst.dispose();
      }
      entry.glbInst = inst;
      entry.glbBlaster = remoteWeapon;
      if (entry.glbBlaster) {
        entry.glbInst.attachWeaponToHand(entry.glbBlaster);
      }
      entry.glbAssetId = cfg.assetId;
      entry.rig.group.add(inst.group);
      setRemoteNativeMeshesVisible(entry, false);
    };

    syncAllRemoteGlbAvatars = () => {
      remoteActors.forEach((entry) => {
        void syncRemoteGlbAvatar(entry);
      });
    };

    const disposeRemoteActor = (entry: RemoteActorEntry) => {
      if (entry.glbInst) {
        entry.glbInst.attachWeaponToHand(null);
        entry.rig.group.remove(entry.glbInst.group);
        entry.glbInst.dispose();
        entry.glbInst = null;
        entry.glbAssetId = null;
      }
      if (entry.glbBlaster) {
        entry.glbBlaster.group.parent?.remove(entry.glbBlaster.group);
        entry.glbBlaster.dispose();
        entry.glbBlaster = null;
      }
      scene.remove(entry.rig.group);
      if (entry.companion) scene.remove(entry.companion.group);
      if (entry.vehicleLandspeeder) scene.remove(entry.vehicleLandspeeder.group);
      if (entry.vehicleSwoop) scene.remove(entry.vehicleSwoop.group);
      if (entry.downedBeacon) {
        entry.rig.group.remove(entry.downedBeacon.group);
        entry.downedBeacon.dispose();
        entry.downedBeacon = null;
      }
      entry.speechBubble.dispose();
      entry.nameplate.texture.dispose();
      (entry.nameplate.sprite.material as THREE.Material).dispose();
    };

    const syncRemoteCompanion = (entry: RemoteActorEntry, cfg: CompanionDroidConfig | null | undefined) => {
      const clean = sanitizeCompanionDroid(cfg);
      const nextKey = clean ? `${clean.type}:${clean.colorId}` : '';
      if ((entry.companion?.key ?? '') === nextKey) return;
      if (entry.companion) {
        scene.remove(entry.companion.group);
        entry.companion = null;
      }
      if (!clean) return;
      const preset = getDroidColorPreset(clean.colorId);
      const built = buildCustomCompanionDroid(clean.type, preset.bodyHex, preset.accentHex, tex);
      const cx = entry.rx - 1.1;
      const cz = entry.rz + 0.6;
      built.group.position.set(cx, entry.ry, cz);
      built.group.visible = entry.state.zone === game.zone;
      scene.add(built.group);
      entry.companion = { key: nextKey, group: built.group, head: built.head, x: cx, y: entry.ry, z: cz };
    };

    const upsertRemoteActor = (remote: RemotePlayerState) => {
      if (!remote.id || remote.id === myPlayerId) return;
      const existing = remoteActors.get(remote.id);
      if (existing) {
        const classChanged = existing.state.classId !== remote.classId;
        const nameChanged = existing.state.name !== remote.name;
        existing.state = { ...remote };
        if (classChanged) {
          scene.remove(existing.rig.group);
          const nextRig = buildClassPlayerModel(remote.classId, tex);
          existing.nameplate.update(remote.name, remote.classId);
          nextRig.group.add(existing.nameplate.sprite);
          nextRig.group.add(existing.speechBubble.sprite);
          if (existing.downedBeacon) nextRig.group.add(existing.downedBeacon.group);
          if (existing.glbInst) nextRig.group.add(existing.glbInst.group);
          nextRig.group.position.set(existing.rx, existing.ry, existing.rz);
          nextRig.group.rotation.y = existing.ryaw;
          nextRig.group.visible = remote.zone === game.zone;
          scene.add(nextRig.group);
          existing.rig = nextRig;
          if (existing.glbInst) {
            setRemoteNativeMeshesVisible(existing, false);
          } else if (glbPlayerSlotCfg) {
            void syncRemoteGlbAvatar(existing);
          }
        } else if (nameChanged) {
          existing.nameplate.update(remote.name, remote.classId);
        }
        if (
          remote.activeEmote &&
          remote.emoteUntil &&
          remote.emoteUntil > Date.now() &&
          !existing.activeEmote
        ) {
          const nowSec = performance.now() / 1000;
          const remSec = Math.max(0.2, (remote.emoteUntil - Date.now()) / 1000);
          existing.activeEmote = remote.activeEmote;
          existing.emoteStartedAtSec = nowSec;
          existing.emoteUntilSec = nowSec + remSec;
        } else if (!remote.activeEmote) {
          existing.activeEmote = null;
        }
        syncRemoteCompanion(existing, remote.companion);
        return;
      }
      const rig = buildClassPlayerModel(remote.classId, tex);
      const nameplate = buildPlayerNameplate(remote.name, remote.classId);
      const speechBubble = buildSpeechBubbleSprite();
      rig.group.add(nameplate.sprite);
      rig.group.add(speechBubble.sprite);
      rig.group.position.set(remote.x, remote.y, remote.z);
      rig.group.rotation.y = remote.yaw;
      rig.group.visible = remote.zone === game.zone;
      scene.add(rig.group);
      const nowSec = performance.now() / 1000;
      const hasLiveEmote = Boolean(remote.activeEmote && remote.emoteUntil && remote.emoteUntil > Date.now());
      const newEntry: RemoteActorEntry = {
        state: { ...remote },
        rig,
        nameplate,
        speechBubble,
        downedBeacon: null,
        activeEmote: hasLiveEmote ? remote.activeEmote ?? null : null,
        emoteStartedAtSec: nowSec,
        emoteUntilSec: hasLiveEmote ? nowSec + Math.max(0.2, ((remote.emoteUntil ?? 0) - Date.now()) / 1000) : 0,
        companion: null,
        rx: remote.x,
        ry: remote.y,
        rz: remote.z,
        ryaw: remote.yaw,
        stride: 0,
        glbInst: null,
        glbAssetId: null,
        glbReqSeq: 0,
      };
      syncRemoteCompanion(newEntry, remote.companion);
      remoteActors.set(remote.id, newEntry);
      if (glbPlayerSlotCfg) {
        void syncRemoteGlbAvatar(newEntry);
      }
    };

    const removeRemoteActor = (id: string) => {
      const existing = remoteActors.get(id);
      if (existing) {
        disposeRemoteActor(existing);
        remoteActors.delete(id);
      }
    };

    const clearRemoteActors = () => {
      remoteActors.forEach((entry) => disposeRemoteActor(entry));
      remoteActors.clear();
    };

    const getLocalSyncSnap = () => ({
      name: playerNameRef.current,
      classId: game.classId,
      zone: game.zone,
      x: game.px,
      y: game.py,
      z: game.pz,
      yaw: game.playerYaw,
      moving: !game.downed && game.stridePhase > 0.01,
      sprinting: !game.downed && isSprintingNowRef.current,
      gunDrawn: !game.downed && game.gunDrawn,
      hp: Math.round(game.hp),
      maxHp: Math.round(game.maxHp),
      downed: game.downed,
      companion: game.companionDroid,
      credits: Math.round(game.credits),
      questStage: game.questStage,
      vehicleMounted: game.zone === 'jundland' && game.vehicleState.mounted,
      vehicleKind: game.zone === 'jundland' && game.vehicleState.mounted ? game.vehicleKind : null,
    });

    const getLocalCombatProxy = (): CombatPlayerProxy => ({
      id: myPlayerId || 'local',
      name: playerNameRef.current,
      zone: game.zone,
      x: game.px,
      y: game.py,
      z: game.pz,
      hp: Math.round(game.hp),
      downed: game.downed,
      partyId: null,
    });

    const getSelfCombatId = () => myPlayerId || 'local';

    const syncLootDropVisuals = (drops: SyncLootDropDTO[]) => {
      const selfId = getSelfCombatId();
      const activeIds = new Set<string>();
      for (const d of drops) {
        const eligible = d.eligibleIds.length === 0 || d.eligibleIds.includes(selfId);
        const alreadyClaimed = d.claimedBy.includes(selfId);
        if (!eligible || alreadyClaimed) continue;
        activeIds.add(d.id);
        const existing = lootDropVisuals.get(d.id);
        if (existing) {
          existing.dto = d;
        } else {
          const visual = buildLootDropMesh(tex, d.rarity);
          visual.group.position.set(d.x, d.y, d.z);
          zoneGroupMap[d.zone].add(visual.group);
          lootDropVisuals.set(d.id, { dto: d, visual, zone: d.zone });
        }
      }
      lootDropVisuals.forEach((entry, id) => {
        if (!activeIds.has(id)) {
          zoneGroupMap[entry.zone].remove(entry.visual.group);
          entry.visual.dispose();
          lootDropVisuals.delete(id);
        }
      });
    };

    const triggerAoeShockwave = (x: number, y: number, z: number, maxRadius: number) => {
      const slot = aoeShockwaves.find((s) => !s.active) ?? aoeShockwaves[0];
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.55;
      slot.maxRadius = maxRadius;
      slot.mesh.position.set(x, y + 0.12, z);
      slot.mesh.scale.setScalar(0.5);
      slot.mat.opacity = 0.92;
      slot.mesh.visible = true;
    };

    const respawnAtCantina = (toastMsg = "Knocked Out — Revived at Chalmun's Cantina") => {
      game.downed = false;
      game.downedTimer = 0;
      game.hp = Math.round(game.maxHp * 0.75);
      game.forceHudFlush = true;
      showToast(toastMsg, 3.2);
      transitionToZone('cantina');
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    const triggerLocalPlayerDamage = (rawDamage: number) => {
      if (game.downed || game.transitioning || game.seatedSeatId) return;
      const dmg = Math.max(1, Math.round(rawDamage));
      game.hp = Math.max(0, game.hp - dmg);
      audio.playHit();
      damageNumberPool.show(_vSparkTmp.set(game.px, game.py + 1.85, game.pz), `-${dmg}`, 'enemy');
      game.forceHudFlush = true;
      if (game.hp <= 0) {
        const hasStandingAlly =
          mpClient.isConnected() &&
          Array.from(remoteActors.values()).some((r) => !r.state.downed && r.state.hp > 0);
        if (hasStandingAlly) {
          game.downed = true;
          game.crouching = false;
          game.downedTimer = 18.0;
          game.gunDrawn = false;
          game.aimTimer = 0;
          game.stridePhase = 0;
          mpClient.sendUpdate(getLocalSyncSnap(), true);
          showToast('Downed! Teammates can revive you — or press [R] to respawn', 4.0);
        } else {
          respawnAtCantina();
        }
      }
    };

    const applyCombatSnapshot = (snap: CombatSnapshotDTO, snapImmediate = false) => {
      latestCombatSnapshot = snap;
      for (const se of snap.enemies) {
        if (se.id === 'krayt_apex_boss') {
          const prevAlive = kraytBossState.alive;
          kraytBossState.tx = se.x;
          kraytBossState.ty = se.y;
          kraytBossState.tz = se.z;
          kraytBossState.tyaw = se.yaw;
          kraytBossState.hp = se.hp;
          kraytBossState.maxHp = se.maxHp;
          kraytBossState.alive = se.alive;
          kraytBossState.moving = se.moving;
          kraytBossState.phase = se.phase;
          kraytBossState.respawnRemainingSec = se.respawnRemainingSec;
          kraytBossState.aggroTargetId = se.aggroTargetId;
          kraytBossState.aggroTargetName = se.aggroTargetName;
          kraytBossState.telegraph = se.telegraph;
          if (snapImmediate || (!prevAlive && se.alive)) {
            kraytBossState.x = se.x;
            kraytBossState.y = se.y;
            kraytBossState.z = se.z;
            kraytBossState.yaw = se.yaw;
          }
          kraytBossRig.group.visible = se.alive;
          kraytBossRig.setPhase(se.phase);
          if (!se.alive || !se.telegraph) {
            bossTelegraphRing.group.visible = false;
          }
          continue;
        }
        const localEnemy =
          enemies.find((e) => e.id === se.id) ?? jundlandData.enemies.find((e) => e.id === se.id);
        if (!localEnemy) continue;
        const wasAlive = localEnemy.alive;
        localEnemy.hp = se.hp;
        localEnemy.maxHp = se.maxHp;
        localEnemy.alive = se.alive;
        localEnemy.rig.group.visible = se.alive;
        if (!se.alive) {
          engagedEnemies.delete(localEnemy);
        } else if (se.aggroTargetId || se.hp < se.maxHp) {
          engagedEnemies.add(localEnemy);
        } else {
          engagedEnemies.delete(localEnemy);
        }
        if (snapImmediate || (!wasAlive && se.alive)) {
          localEnemy.x = se.x;
          localEnemy.y = se.y;
          localEnemy.z = se.z;
          localEnemy.yaw = se.yaw;
          localEnemy.rig.group.position.set(se.x, se.y, se.z);
          localEnemy.rig.group.rotation.y = se.yaw;
        }
        enemySyncMeta.set(se.id, {
          tx: se.x,
          ty: se.y,
          tz: se.z,
          tyaw: se.yaw,
          moving: se.moving,
          aggroTargetId: se.aggroTargetId,
          aggroTargetName: se.aggroTargetName,
        });
      }

      for (const sc of snap.crates) {
        const localCrate =
          crates.find((c) => c.id === sc.id) ?? jundlandData.crates.find((c) => c.id === sc.id);
        if (!localCrate) continue;
        localCrate.hp = sc.hp;
        localCrate.looted = sc.looted;
        localCrate.mesh.visible = !sc.looted;
      }

      syncLootDropVisuals(snap.lootDrops);
    };

    const applyEnemyDamageEvent = (ev: CombatDamageEvent) => {
      if (ev.zone === game.zone) {
        damageNumberPool.show(
          _vSparkTmp.set(ev.x, ev.y + 0.35, ev.z),
          ev.isCrit ? `${ev.amount}!` : `${ev.amount}`,
          ev.isCrit ? 'crit' : 'normal'
        );
        spawnSparks(_vSparkTmp.set(ev.x, ev.y, ev.z), ev.isCrit ? 0xfacc15 : 0xfbbf24, 5);
        if (ev.byId === getSelfCombatId()) {
          audio.playHit();
        }
      }
      if (ev.enemyId === 'krayt_apex_boss') {
        kraytBossState.hitFlash = 0.16;
        kraytBossState.hp = ev.hp;
      } else {
        const localEnemy =
          enemies.find((e) => e.id === ev.enemyId) ?? jundlandData.enemies.find((e) => e.id === ev.enemyId);
        if (localEnemy) {
          localEnemy.hitFlash = 0.16;
          localEnemy.hp = ev.hp;
          engagedEnemies.add(localEnemy);
        }
      }
    };

    const applyEnemyDefeatedEvent = (ev: CombatEnemyDefeatedEvent) => {
      const selfId = getSelfCombatId();
      const participated = ev.killerId === selfId || ev.participantIds.includes(selfId);
      if (participated) {
        const crReward = computeDroidCreditReward(ev.directCredits, game.companionDroid);
        if (crReward > 0) game.credits += crReward;
        const scrapBonus = ev.zone === 'jundland' ? (ev.kind === 'raid_boss' ? 3 : 1) : 0;
        if (scrapBonus > 0) game.scrapCount += scrapBonus;
        const scrapNote = scrapBonus > 0 ? ` · +${scrapBonus} Scrap` : '';
        if (ev.bountyStageCredited) {
          if (game.questStage === 1) {
            game.questStage = 2;
            mpClient.sendPartyMissionProgress('bounty', 2, 0);
          }
          if (!game.inventory.some((i) => i.id === 'krayt_core')) {
            addInventoryItem('krayt_core', 1);
          }
          audio.playQuestFanfare();
          showToast("Captain Skar Defeated! Recovered Hyperdrive Coil (+Loot Cache)", 3.4);
        } else if (ev.enemyId === 'carkoon_skiffmaster') {
          game.skiffmasterDefeatedForBounty = true;
          audio.playQuestFanfare();
          showToast(
            game.carkoonBountyStage === 1
              ? `Vekkar defeated (+${crReward} Cr${scrapNote})! Grab the Hutt Strongbox on the Carkoon rim!`
              : `Vekkar the Skiffmaster defeated (+${crReward} Cr${scrapNote})!`,
            3.5
          );
        } else if (ev.kind === 'raid_boss') {
          audio.playQuestFanfare();
          showToast(`Apex Dune Krayt Slain! (+${crReward} Cr${scrapNote}) — Loot Trophy Cache!`, 3.8);
        } else if (ev.lootDrop) {
          audio.playQuestFanfare();
          showToast(`${ev.enemyName} Defeated (+${crReward} Cr${scrapNote} · Loot Drop!)`, 2.6);
        } else {
          showToast(`${ev.enemyName} Defeated (+${crReward} Cr${scrapNote})`, 2.2);
        }
        if (ev.kind === 'raid_boss' || ev.bountyStageCredited || ev.lootDrop) {
          const decorDrop = rollDecorLoot(ev.kind === 'raid_boss' ? 'boss' : 'bounty');
          if (decorDrop) {
            setHousing((prev) => {
              const next = { ...prev, ownedItems: { ...prev.ownedItems } };
              next.ownedItems[decorDrop.id] = (next.ownedItems[decorDrop.id] || 0) + 1;
              return next;
            });
            const rarity = getItemRarity(decorDrop.id);
            const rColor = RARITY_COLORS[rarity];
            showToast(`Loot Drop: [${rColor.label}] ${decorDrop.name} added to Stash!`, 4.0);
          }
        }
        game.forceHudFlush = true;
      } else if (ev.kind === 'raid_boss' && ev.zone === game.zone) {
        showToast(`${ev.enemyName} slain by ${ev.killerName}!`, 2.8);
      }
    };

    const applyCrateBrokenEvent = (ev: CombatCrateBrokenEvent) => {
      if (ev.zone === game.zone) {
        spawnSparks(_vSparkTmp.set(ev.x, ev.y + 0.55, ev.z), 0xfbbf24, 7);
      }
      if (ev.byId === getSelfCombatId()) {
        const scrapGain = ev.zone === 'jundland' ? 1 : 0;
        if (scrapGain > 0) game.scrapCount += scrapGain;
        const scrapTxt = scrapGain > 0 ? ' · +1 Scrap' : '';
        if (ev.reward === 'bacta') {
          addInventoryItem('bacta_vial', 1);
          showToast(`Supply Crate: Found Bacta Stim Vial${scrapTxt}!`, 2.2);
        } else {
          const cr = computeDroidCreditReward(ev.credits || 30, game.companionDroid);
          game.credits += cr;
          showToast(`Supply Crate: +${cr} Credits${scrapTxt}!`, 2.2);
        }
        audio.playQuestFanfare();
        game.forceHudFlush = true;
      }
    };

    const applyLootClaimedEvent = (ev: CombatLootClaimedEvent) => {
      if (ev.playerId !== getSelfCombatId()) return;
      const cr = ev.credits > 0 ? computeDroidCreditReward(ev.credits, game.companionDroid) : 0;
      if (cr > 0) game.credits += cr;
      if (ev.itemId && ev.itemQty > 0) {
        addInventoryItem(ev.itemId, ev.itemQty);
      }
      const itemLabel = ev.itemId ? ITEMS[ev.itemId]?.name ?? ev.itemId : null;
      audio.playQuestFanfare();
      showToast(
        `Looted ${ev.label}: ${cr > 0 ? `+${cr} Cr` : ''}${cr > 0 && itemLabel ? ' · ' : ''}${
          itemLabel ? `${itemLabel} x${ev.itemQty}` : ''
        }`,
        3.4
      );
      game.forceHudFlush = true;
    };

    const applyEnemyShotEvent = (shot: EnemyShotEvent) => {
      if (shot.zone !== game.zone) return;
      if (shot.enemyId === 'krayt_apex_boss') {
        kraytBossState.attackFlash = 0.14;
      } else {
        const localEnemy =
          enemies.find((e) => e.id === shot.enemyId) ?? jundlandData.enemies.find((e) => e.id === shot.enemyId);
        if (localEnemy) {
          let fx = enemyWeaponFx.get(localEnemy);
          if (!fx) {
            fx = { flash: 0, recoil: 0 };
            enemyWeaponFx.set(localEnemy, fx);
          }
          fx.flash = 0.08;
          fx.recoil = 1.0;
          if (localEnemy.rig.muzzleFlash) {
            localEnemy.rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
          }
        }
      }
      const origin = new THREE.Vector3(shot.origin[0], shot.origin[1], shot.origin[2]);
      const dir = new THREE.Vector3(shot.dir[0], shot.dir[1], shot.dir[2]);
      spawnBolt(origin, dir, false, shot.damage, shot.colorHex, false, shot.speed);
    };

    const applyAoeBurstEvent = (burst: CombatAoeBurstEvent) => {
      if (burst.zone !== game.zone) return;
      triggerAoeShockwave(burst.x, burst.y, burst.z, burst.radius);
      spawnSparks(_vSparkTmp.set(burst.x, burst.y + 0.6, burst.z), 0xf97316, 14);
      audio.playExplosion(Math.max(0.25, 1 - Math.hypot(game.px - burst.x, game.pz - burst.z) / 36));
      if (!game.downed && !game.seatedSeatId && Math.hypot(game.px - burst.x, game.pz - burst.z) <= burst.radius) {
        triggerLocalPlayerDamage(burst.damage);
      }
    };

    const applyRevivedEvent = (ev: CombatRevivedEvent) => {
      if (ev.targetId === myPlayerId) {
        game.downed = false;
        game.downedTimer = 0;
        game.hp = ev.hp;
        audio.playQuestFanfare();
        damageNumberPool.show(_vSparkTmp.set(game.px, game.py + 1.9, game.pz), `+${ev.hp} REVIVED`, 'heal');
        spawnSparks(_vSparkTmp.set(game.px, game.py + 1.0, game.pz), 0x34d399, 12);
        showToast(`Revived by ${ev.byName}!`, 3.0);
        game.forceHudFlush = true;
        mpClient.sendUpdate(getLocalSyncSnap(), true);
      } else {
        const entry = remoteActors.get(ev.targetId);
        if (entry && entry.state.zone === game.zone) {
          spawnSparks(_vSparkTmp.set(entry.rx, entry.ry + 1.0, entry.rz), 0x34d399, 10);
          damageNumberPool.show(_vSparkTmp.set(entry.rx, entry.ry + 1.9, entry.rz), `+${ev.hp}`, 'heal');
        }
        if (ev.byId === myPlayerId) {
          audio.playQuestFanfare();
          showToast(`Revived ${ev.targetName}!`, 2.6);
        }
      }
    };

    const rebuildPlayerRig = (nextClassId: ClassId, silent = false) => {
      const prevClass = game.classId;
      const hasVest = game.inventory.some((i) => i.id === 'beskar_charm');
      const capBonus = Math.max(0, game.energyRegenBonus - getClassDef(prevClass).baseEnergyRegenBonus);
      const stats = computeClassStats(nextClassId, { hasVestBonus: hasVest, capacitorBonus: capBonus });

      game.classId = nextClassId;
      selectedClassRef.current = nextClassId;
      setSelectedClass(nextClassId);
      try {
        localStorage.setItem('outer_rim_class_v1', nextClassId);
      } catch {
        // ignore storage errors
      }

      const prevHpPct = game.maxHp > 0 ? game.hp / game.maxHp : 1;
      game.maxHp = stats.maxHp;
      game.hp = Math.max(1, Math.min(stats.maxHp, Math.round(prevHpPct * stats.maxHp)));
      game.maxEnergy = stats.maxEnergy;
      game.energy = Math.min(stats.maxEnergy, game.energy);
      game.energyRegenBonus = stats.energyRegenBonus;

      const wasVis = playerRig.group.visible;
      playerRig.group.remove(localSpeechBubble.sprite);
      scene.remove(playerRig.group);
      playerRig = buildClassPlayerModel(nextClassId, tex);
      playerRig.group.add(localSpeechBubble.sprite);
      playerRig.group.position.set(game.px, game.py, game.pz);
      playerRig.group.rotation.y = game.playerYaw;
      playerRig.group.visible = wasVis;
      scene.add(playerRig.group);
      attachE11ToNativeHand(playerRig);
      if (glbPlayerInst) {
        setActorNativeMeshesVisible(playerRig.group, false);
        playerRig.blobShadow.visible = false;
      }

      fpvBlaster.energyBarMat.color.setHex(stats.boltColorHex);
      fpvBlaster.muzzleLight.color.setHex(stats.boltColorHex);

      mpClient.sendUpdate(getLocalSyncSnap(), true);
      if (!silent) {
        audio.playQuestFanfare();
        showToast(`Class: ${getClassDef(nextClassId).name}`, 2.2);
      }
    };

    let serverWorldSynced = false;
    let pendingRaceBetStake = 0;
    let pendingCancelActive = false;
    let pendingBetTimeout: number | null = null;

    const flushPodraceHud = () => {
      game.forceHudFlush = true;
      setHud((prev) => ({
        ...prev,
        credits: game.credits,
        podrace: game.zone === 'mos_espa' ? podraceCtrl.getHudSnapshot() : prev.podrace,
      }));
    };

    const clearPendingRaceBet = (refund: boolean) => {
      if (pendingBetTimeout !== null) {
        window.clearTimeout(pendingBetTimeout);
        pendingBetTimeout = null;
      }
      if (refund && pendingRaceBetStake > 0) {
        game.credits += pendingRaceBetStake;
      }
      pendingRaceBetStake = 0;
      pendingCancelActive = false;
      setBetPending(false);
    };

    const mpClient = new MultiplayerClient({
      onStatus: (status) => {
        setMpStatus(status);
        if (status === 'offline') {
          if (pendingRaceBetStake > 0 || pendingCancelActive) {
            clearPendingRaceBet(true);
            flushPodraceHud();
            showToast('Connection lost — wager refunded.', 2.4);
          }
          podraceCtrl.setLocalSimulationMode(true);
        }
      },
      onModeChange: (mode) => {
        setMpMode(mode);
      },
      onInit: ({ roomCode: activeCode, selfId, hostId, players, dayTime, raceSnapshot, sabaccOccupancy: occ, recentChat, combatSnapshot, houseLayouts }) => {
        myPlayerId = selfId;
        roomCodeRef.current = activeCode;
        setRoomCode(activeCode);
        setMpSelfId(selfId);
        setMpHostId(hostId);
        setMpPlayers(players);
        setPendingTradeInvite(null);
        setTradeSession(null);
        setInspectedPlayerId(null);
        if (Array.isArray(houseLayouts)) {
          const others = houseLayouts.filter((h) => h.ownerId !== selfId && h.openToRoom);
          friendHousesRef.current = others;
          setFriendHouses(others);
        } else {
          friendHousesRef.current = [];
          setFriendHouses([]);
        }
        if (housingRef.current.claimed && housingRef.current.openToRoom) {
          mpClient.publishHouseLayout({
            ownerId: selfId,
            ownerName: playerNameRef.current,
            plotId: housingRef.current.plotId,
            openToRoom: housingRef.current.openToRoom,
            jukeboxTrack: housingRef.current.jukeboxTrack,
            placedItems: housingRef.current.placedItems,
            updatedAt: Date.now(),
          });
        }
        if (Array.isArray(recentChat)) {
          setChatMessages(recentChat.slice(-80));
        } else {
          setChatMessages([]);
        }
        if (occ) {
          sabaccOccupancyRef.current = occ;
          setSabaccOccupancy(occ);
        }
        clearRemoteActors();
        for (const p of players) {
          if (p.id !== selfId) upsertRemoteActor(p);
        }
        if (typeof dayTime === 'number' && Number.isFinite(dayTime)) {
          game.dayTime = ((dayTime % 1) + 1) % 1;
          serverWorldSynced = true;
        }
        if (raceSnapshot) {
          podraceCtrl.applyServerSnapshot(raceSnapshot);
        }
        if (combatSnapshot) {
          applyCombatSnapshot(combatSnapshot, true);
        }
        const roleLabel = mpClient.getMode() === 'host' ? 'Hosting P2P Room' : 'Joined Host';
        setMpFeedback(`${roleLabel} ${activeCode} (${players.length} online)`);
      },
      onPlayerJoined: (player) => {
        setMpPlayers((prev) => {
          const next = prev.filter((p) => p.id !== player.id);
          next.push(player);
          return next;
        });
        upsertRemoteActor(player);
        if (player.id !== myPlayerId) {
          showToast(`${player.name} (${getClassDef(player.classId).shortName}) joined room`, 2.4);
        }
      },
      onPlayerUpdated: (player) => {
        setMpPlayers((prev) => prev.map((p) => (p.id === player.id ? player : p)));
        if (player.id === myPlayerId) {
          setPartyId(player.partyId ?? null);
        }
        upsertRemoteActor(player);
      },
      onPlayerLeft: (playerId, hostId) => {
        setMpHostId(hostId);
        setMpPlayers((prev) => {
          const leaving = prev.find((p) => p.id === playerId);
          if (leaving) showToast(`${leaving.name} left the room`, 1.8);
          return prev.filter((p) => p.id !== playerId);
        });
        setInspectedPlayerId((cur) => (cur === playerId ? null : cur));
        setPendingTradeInvite((inv) => (inv?.fromId === playerId ? null : inv));
        removeRemoteActor(playerId);
      },
      onPlayerShot: (shot) => {
        if (shot.zone === game.zone && shot.playerId !== myPlayerId) {
          spawnBolt(
            new THREE.Vector3(shot.origin[0], shot.origin[1], shot.origin[2]),
            new THREE.Vector3(shot.dir[0], shot.dir[1], shot.dir[2]),
            false,
            0,
            shot.colorHex,
            true
          );
        }
      },
      onSeatResult: (res) => {
        if (!res.ok) {
          showToast(res.message || 'That seating section is full (2/2).', 2.4);
          return;
        }
        const seat = MOS_ESPA_SEATS.find((s) => s.id === res.seatId);
        if (!seat || (res.seatSlot !== 0 && res.seatSlot !== 1)) return;
        enterSpectatorSeat(seat, res.seatSlot);
      },
      onRaceSync: (snapshot) => {
        serverWorldSynced = true;
        if (typeof snapshot.dayTime === 'number' && Number.isFinite(snapshot.dayTime)) {
          const delta = ((snapshot.dayTime - game.dayTime + 1.5) % 1) - 0.5;
          if (Math.abs(delta) > 0.002) {
            game.dayTime = snapshot.dayTime;
          } else {
            game.dayTime = (game.dayTime + delta * 0.35 + 1) % 1;
          }
        }
        podraceCtrl.applyServerSnapshot(snapshot);
      },
      onRaceBetResult: (res) => {
        const reserved = pendingRaceBetStake;
        clearPendingRaceBet(false);
        if (!res.ok || !res.bet) {
          if (reserved > 0) game.credits += reserved;
          flushPodraceHud();
          showToast(res.message || 'Bet could not be placed.', 2.4);
          return;
        }
        // Reconcile optimistic stake reservation against host-accepted amount (e.g. cap clamp)
        const delta = reserved - res.bet.amount;
        if (delta !== 0) {
          game.credits = Math.max(0, game.credits + delta);
        }
        podraceCtrl.activeBet = {
          heatNumber: res.bet.heatNumber ?? podraceCtrl.heatNumber,
          racerId: res.bet.racerId,
          racerName: res.bet.racerName,
          amount: res.bet.amount,
          odds: res.bet.odds,
        };
        flushPodraceHud();
        audio.playQuestFanfare();
        showToast(`Ticket Placed: ${res.bet.amount} CR on ${res.bet.racerName} (${res.bet.odds.toFixed(1)}x)`, 2.6);
      },
      onRaceCancelResult: (res) => {
        clearPendingRaceBet(false);
        if (!res.ok) {
          flushPodraceHud();
          showToast(res.message || 'Could not cancel ticket.', 2.4);
          return;
        }
        const refund = res.refundAmount ?? podraceCtrl.activeBet?.amount ?? 0;
        if (refund > 0) {
          game.credits += refund;
        }
        podraceCtrl.activeBet = null;
        flushPodraceHud();
        audio.playBlip(520);
        showToast(`Ticket Cancelled — Refunded +${refund} CR`, 2.4);
      },
      onRaceBetSettled: (settlement) => {
        if (settlement.payout > 0) {
          game.credits += settlement.payout;
          if (settlement.won) audio.playQuestFanfare();
          else audio.playBlip(580);
        } else {
          audio.playBlip(260);
        }
        podraceCtrl.activeBet = null;
        podraceCtrl.lastSettlement = settlement.message;
        flushPodraceHud();
        showToast(settlement.message, 3.8);
      },
      onSabaccSync: (table) => {
        setSabaccTableDTO(table);
      },
      onSabaccOccupancy: (counts) => {
        sabaccOccupancyRef.current = counts;
        setSabaccOccupancy(counts);
      },
      onSabaccEvent: (event) => {
        setSabaccLastEvent(event);
      },
      onSabaccPayout: (payout: SabaccPayoutEvent) => {
        if (processedSabaccTxRef.current.has(payout.txId)) return;
        processedSabaccTxRef.current.add(payout.txId);
        if (processedSabaccTxRef.current.size > 400) {
          const oldest = processedSabaccTxRef.current.values().next().value;
          if (oldest) processedSabaccTxRef.current.delete(oldest);
        }
        game.credits = Math.max(0, game.credits + payout.delta);
        setHud((prev) => ({ ...prev, credits: game.credits }));
      },
      onPartyInvited: (fromId, fromName) => {
        setPendingPartyInvite({ fromId, fromName });
        showToast(`Party invite from ${fromName}! Open Menu → Multiplayer`, 4.0);
        audio.playBlip(680);
      },
      onPartyUpdated: (nextPartyId, memberIds) => {
        setPartyId(nextPartyId);
        if (nextPartyId) {
          setPendingPartyInvite(null);
          setMpFeedback(`Party active (${memberIds.length} members) — missions shared!`);
          showToast(`Party synced (${memberIds.length} members) — Missions shared!`, 2.6);
          audio.playQuestFanfare();
        } else {
          setMpFeedback('Left party.');
          showToast('Left party', 1.8);
        }
        game.forceHudFlush = true;
      },
      onPartyMissionCredit: ({ questKey, stage, byName, rewardCredits }) => {
        const appliedReward =
          rewardCredits > 0 ? computeDroidCreditReward(rewardCredits, game.companionDroid) : 0;
        if (questKey === 'bounty') {
          if (stage > game.questStage) {
            game.questStage = stage;
            if (stage === 1 && !game.inventory.some((i) => i.id === 'bounty_puck')) {
              addInventoryItem('bounty_puck', 1);
            } else if (stage === 2 && !game.inventory.some((i) => i.id === 'krayt_core')) {
              addInventoryItem('krayt_core', 1);
            } else if (stage === 3) {
              removeInventoryItem('krayt_core', 1);
              removeInventoryItem('bounty_puck', 1);
              if (!game.inventory.some((i) => i.id === 'beskar_charm')) {
                addInventoryItem('beskar_charm', 1);
                game.maxHp += 25;
                game.hp = game.maxHp;
              }
            }
            if (appliedReward > 0) game.credits += appliedReward;
            audio.playQuestFanfare();
            showToast(
              `Party credit from ${byName}: Bounty updated${appliedReward > 0 ? ` (+${appliedReward} Cr)` : ''}!`,
              3.4
            );
          }
        } else if (questKey === 'droid') {
          if (stage > game.droidQuestStage) {
            game.droidQuestStage = stage;
            if (stage === 2 && !game.inventory.some((i) => i.id === 'droid_shipment')) {
              addInventoryItem('droid_shipment', 1);
            } else if (stage === 3) {
              removeInventoryItem('droid_shipment', 1);
            }
            if (appliedReward > 0) game.credits += appliedReward;
            audio.playQuestFanfare();
            showToast(
              `Party credit from ${byName}: Droid quest updated${appliedReward > 0 ? ` (+${appliedReward} Cr)` : ''}!`,
              3.4
            );
          }
        }
      },
      onPartyError: (msg) => {
        setMpFeedback(msg);
        showToast(msg, 2.4);
      },
      onChatMessage: (msg) => {
        setChatMessages((prev) => [...prev.slice(-79), msg]);
        const chanTag = msg.channel === 'party' ? 'PARTY' : msg.channel === 'zone' ? 'ZONE' : undefined;
        if (msg.senderId === myPlayerId) {
          localSpeechBubble.setText(msg.senderName, msg.text, msg.classId, chanTag);
        } else {
          const entry = remoteActors.get(msg.senderId);
          if (entry && entry.state.zone === game.zone) {
            entry.speechBubble.setText(msg.senderName, msg.text, msg.classId, chanTag);
          }
          audio.playBlip(640);
        }
      },
      onChatError: (msg) => {
        showToast(msg, 2.2);
      },
      onPlayerEmoted: (ev) => {
        const nowSec = performance.now() / 1000;
        const def = EMOTE_DEFS[ev.emoteId];
        const durSec = def ? def.durationSec : ev.durationMs / 1000;
        const actionLine = `* ${def?.actionText ?? ev.emoteId} *`;
        if (ev.playerId === myPlayerId) {
          game.localEmote = { id: ev.emoteId, startedAtSec: nowSec, untilSec: nowSec + durSec };
          localSpeechBubble.setText(ev.playerName, actionLine, ev.classId);
        } else {
          const entry = remoteActors.get(ev.playerId);
          if (entry) {
            entry.activeEmote = ev.emoteId;
            entry.emoteStartedAtSec = nowSec;
            entry.emoteUntilSec = nowSec + durSec;
            if (entry.state.zone === game.zone) {
              entry.speechBubble.setText(ev.playerName, actionLine, ev.classId);
            }
          }
        }
        if (ev.zone === game.zone) {
          audio.playBlip(ev.emoteId === 'toast' ? 780 : 620);
        }
      },
      onTradeInvited: (payload) => {
        setPendingTradeInvite(payload);
        showToast(`Trade request from ${payload.fromName}`, 3.5);
        audio.playBlip(720);
      },
      onTradeSync: (session) => {
        setPendingTradeInvite(null);
        setInspectedPlayerId(null);
        setPaused(false);
        setTradeSession(session);
        game.forceHudFlush = true;
      },
      onTradeClosed: (payload) => {
        setPendingTradeInvite((p) => (p?.tradeId === payload.tradeId ? null : p));
        setTradeSession((s) => (s?.tradeId === payload.tradeId ? null : s));
        showToast(payload.reason, 2.5);
      },
      onTradeError: (msg) => {
        showToast(msg, 2.4);
        audio.playBlip(220);
      },
      onTradeCommitted: (payload: TradeCommittedPayload) => {
        if (processedTradeTxRef.current.has(payload.txId)) return;
        processedTradeTxRef.current.add(payload.txId);
        if (processedTradeTxRef.current.size > 400) {
          const oldest = processedTradeTxRef.current.values().next().value;
          if (oldest) processedTradeTxRef.current.delete(oldest);
        }
        game.credits = Math.max(0, game.credits - payload.sentCredits + payload.receivedCredits);
        for (const item of payload.sentItems) {
          removeInventoryItem(item.id, item.qty);
        }
        for (const item of payload.receivedItems) {
          addInventoryItem(item.id, item.qty);
        }
        const clsDef = getClassDef(game.classId);
        const hasVest = game.inventory.some((i) => i.id === 'beskar_charm');
        const capBonus = Math.max(0, game.energyRegenBonus - clsDef.baseEnergyRegenBonus);
        const nextStats = computeClassStats(game.classId, { hasVestBonus: hasVest, capacitorBonus: capBonus });
        game.maxHp = nextStats.maxHp;
        game.hp = Math.min(game.maxHp, game.hp);

        setTradeSession(null);
        setPendingTradeInvite(null);
        game.forceHudFlush = true;
        mpClient.sendUpdate(getLocalSyncSnap(), true);
        audio.playQuestFanfare();
        showToast(`Trade completed with ${payload.partnerName}!`, 3.2);

        const nextSave = buildSavePayload();
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify(nextSave));
          setHasSaveFile(true);
        } catch {
          // ignore storage errors
        }
        const activeUser = cloudUserRef.current;
        if (activeUser) {
          void persistToCloudRef.current(activeUser.uid, nextSave, `Trade saved at ${nextSave.savedAt}`);
        }
      },
      onCombatSync: (snapshot) => {
        applyCombatSnapshot(snapshot, false);
      },
      onCombatDamage: (ev) => {
        applyEnemyDamageEvent(ev);
      },
      onEnemyShot: (shot) => {
        applyEnemyShotEvent(shot);
      },
      onCombatAoeBurst: (burst) => {
        applyAoeBurstEvent(burst);
      },
      onCombatEnemyDefeated: (ev) => {
        applyEnemyDefeatedEvent(ev);
      },
      onCombatCrateBroken: (ev) => {
        applyCrateBrokenEvent(ev);
      },
      onCombatLootClaimed: (ev) => {
        applyLootClaimedEvent(ev);
      },
      onCombatRevived: (ev) => {
        applyRevivedEvent(ev);
      },
      onCombatBossRespawned: () => {
        if (game.zone === 'jundland') {
          showToast('Apex Dune Krayt has returned to Jundland Canyon!', 3.2);
          audio.playBlip(320);
        }
      },
      onCombatError: (msg) => {
        showToast(msg, 2.2);
        audio.playBlip(220);
      },
      onHouseLayoutUpdated: (layout) => {
        if (layout.ownerId === myPlayerId) return;
        setFriendHouses((prev) => {
          const next = prev.filter((h) => h.ownerId !== layout.ownerId);
          if (layout.openToRoom) next.push(layout);
          friendHousesRef.current = next;
          return next;
        });
        if (visitingOwnerIdRef.current === layout.ownerId && game.zone === 'player_house') {
          rebuildHouseItems();
        }
      },
      onHouseRemoved: (ownerId) => {
        setFriendHouses((prev) => {
          const next = prev.filter((h) => h.ownerId !== ownerId);
          friendHousesRef.current = next;
          return next;
        });
        if (visitingOwnerIdRef.current === ownerId && game.zone === 'player_house') {
          showToast('Host closed or left their homestead.', 2.6);
          engineBridgeRef.current.exitHouse?.();
        }
      },
      onError: (msg) => {
        setMpFeedback(msg);
        showToast(msg, 2.4);
      },
    });
    engineBridgeRef.current.forceCantinaRespawn = () => {
      if (game.downed) {
        respawnAtCantina("Respawned at Chalmun's Cantina");
      }
    };
    mpClient.joinRoom(
      roomCodeRef.current,
      {
        name: playerNameRef.current,
        classId: game.classId,
        zone: game.zone,
        x: game.px,
        y: game.py,
        z: game.pz,
        yaw: game.playerYaw,
        moving: false,
        sprinting: false,
        gunDrawn: false,
        hp: game.hp,
        maxHp: game.maxHp,
        downed: false,
        companion: game.companionDroid,
        credits: Math.round(game.credits),
        questStage: game.questStage,
      },
      { preferHost: !initialInviteRoomRef.current }
    );

    engineBridgeRef.current.setPlayerClass = (classId, silent = false) => {
      rebuildPlayerRig(classId, silent);
    };

    engineBridgeRef.current.setPlayerDisplayName = (rawName) => {
      const cleaned = sanitizeDisplayName(rawName);
      playerNameRef.current = cleaned;
      setPlayerName(cleaned);
      try {
        localStorage.setItem('outer_rim_player_name_v1', cleaned);
      } catch {
        // ignore storage errors
      }
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    engineBridgeRef.current.joinRoom = (rawCode) => {
      const norm = normalizeRoomCode(rawCode);
      if (!isValidRoomCode(norm)) {
        setMpFeedback('Room code must be 4-8 letters or numbers.');
        return;
      }
      roomCodeRef.current = norm;
      setRoomCode(norm);
      setMpFeedback(`Connecting to host for room ${norm}...`);
      mpClient.joinRoom(norm, getLocalSyncSnap(), { preferHost: false });
    };

    engineBridgeRef.current.createNewRoom = () => {
      const fresh = generateRoomCode();
      roomCodeRef.current = fresh;
      setRoomCode(fresh);
      setPartyId(null);
      setPendingPartyInvite(null);
      setMpFeedback(`Hosting new P2P room ${fresh}...`);
      mpClient.hostRoom(fresh, getLocalSyncSnap());
    };

    engineBridgeRef.current.hostCurrentRoom = () => {
      setMpFeedback(`Hosting room ${roomCodeRef.current} as P2P server...`);
      mpClient.hostRoom(roomCodeRef.current, getLocalSyncSnap());
    };

    engineBridgeRef.current.inviteToParty = (targetId) => {
      mpClient.inviteToParty(targetId);
      setMpFeedback('Party invite sent.');
      showToast('Party invite sent!', 2.0);
    };

    engineBridgeRef.current.respondPartyInvite = (fromId, accept) => {
      mpClient.respondPartyInvite(fromId, accept);
      setPendingPartyInvite(null);
    };

    engineBridgeRef.current.leaveParty = () => {
      mpClient.leaveParty();
      setPartyId(null);
    };

    engineBridgeRef.current.sabaccJoin = (tableId, stake) => {
      return mpClient.joinSabaccTable(tableId, stake);
    };
    engineBridgeRef.current.sabaccLeave = () => {
      mpClient.leaveSabaccTable();
      setSabaccTableDTO(null);
      setSabaccLastEvent(null);
    };
    engineBridgeRef.current.sabaccSetStake = (stake) => mpClient.setSabaccStake(stake);
    engineBridgeRef.current.sabaccSetReady = (ready) => mpClient.setSabaccReady(ready);
    engineBridgeRef.current.sabaccDeal = (stake) => mpClient.dealSabacc(stake);
    engineBridgeRef.current.sabaccAction = (action, opts) => mpClient.sendSabaccAction(action, opts);
    engineBridgeRef.current.sabaccNextHand = () => mpClient.nextSabaccHand();

    engineBridgeRef.current.sendChat = (channel, text) => {
      if (!mpClient.sendChat(channel, text)) {
        showToast('Connect to a multiplayer room to chat', 2.0);
      }
    };
    engineBridgeRef.current.triggerEmote = (emoteId) => {
      setEmoteWheelOpen(false);
      if (!mpClient.sendEmote(emoteId)) {
        const nowSec = performance.now() / 1000;
        const def = EMOTE_DEFS[emoteId];
        game.localEmote = { id: emoteId, startedAtSec: nowSec, untilSec: nowSec + def.durationSec };
        localSpeechBubble.setText(playerNameRef.current, `* ${def.actionText} *`, game.classId);
        audio.playBlip(emoteId === 'toast' ? 780 : 620);
      }
    };
    engineBridgeRef.current.requestTrade = (targetId) => {
      if (!mpClient.requestTrade(targetId, 0, [])) {
        showToast('Connect to a multiplayer room to trade', 2.2);
      } else {
        showToast('Trade request sent', 2.0);
      }
    };
    engineBridgeRef.current.respondTrade = (tradeId, accept) => {
      mpClient.respondTrade(tradeId, accept, 0, []);
      if (!accept) setPendingTradeInvite(null);
    };
    engineBridgeRef.current.updateTradeOffer = (tradeId, credits, items) => {
      mpClient.updateTradeOffer(tradeId, credits, items);
    };
    engineBridgeRef.current.setTradeLocked = (tradeId, locked) => {
      mpClient.setTradeLocked(tradeId, locked);
    };
    engineBridgeRef.current.confirmTrade = (tradeId) => {
      mpClient.confirmTrade(tradeId);
    };
    engineBridgeRef.current.cancelTrade = (tradeId) => {
      mpClient.cancelTrade(tradeId);
      setTradeSession(null);
    };

    engineBridgeRef.current.selectCompanionDroid = (cfg) => {
      const clean = sanitizeCompanionDroid(cfg);
      if (!clean) return;
      const firstUnlock = !game.companionDroid;
      game.companionDroid = clean;
      game.companionCooldown = 0;
      rebuildLocalCompanion(clean);
      if (game.droidQuestStage === 2) {
        game.droidQuestStage = 3;
        removeInventoryItem('droid_shipment', 1);
        const crBonus = computeDroidCreditReward(120, clean);
        game.credits += crBonus;
        mpClient.sendPartyMissionProgress('droid', 3, 120);
        showToast(
          `${DROID_TYPES[clean.type].name} online! (+${crBonus} Cr · Press [2] for ${DROID_TYPES[clean.type].activeLabel})`,
          3.8
        );
      } else {
        showToast(
          firstUnlock
            ? `${DROID_TYPES[clean.type].name} deployed! Press [2] to activate perk.`
            : `${DROID_TYPES[clean.type].name} repainted (${getDroidColorPreset(clean.colorId).name})`,
          2.6
        );
      }
      audio.playDroidBeep(1.0, clean.type === 'astromech');
      setDroidPickerOpen(false);
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    engineBridgeRef.current.useCompanionPerk = () => {
      if (!game.companionDroid || game.downed) return;
      if (game.companionCooldown > 0) {
        showToast(`Companion recharging (${Math.ceil(game.companionCooldown)}s)`, 1.5);
        return;
      }
      const def = DROID_TYPES[game.companionDroid.type];
      game.companionCooldown = def.cooldownSec;
      if (def.activeHealHp > 0) {
        game.hp = Math.min(game.maxHp, game.hp + def.activeHealHp);
      }
      if (def.activeRestoreEnergy > 0) {
        game.energy = Math.min(game.maxEnergy, game.energy + def.activeRestoreEnergy);
      }
      if (def.activeBuffSec > 0) {
        game.companionBuffSec = def.activeBuffSec;
      }
      const sparkPos = localCompanionRig
        ? localCompanionRig.group.position.clone().add(new THREE.Vector3(0, 0.9, 0))
        : new THREE.Vector3(game.px, game.py + 1.0, game.pz);
      spawnSparks(sparkPos, game.companionDroid.type === 'astromech' ? 0x38bdf8 : 0xfbbf24, 10);
      audio.playDroidBeep(1.1, game.companionDroid.type === 'astromech');
      showToast(
        game.companionDroid.type === 'astromech'
          ? `Repair Pulse! +${def.activeHealHp} HP · +${def.activeRestoreEnergy} EN`
          : `Tactical Surge! +30% DMG & +15% SPD (${def.activeBuffSec}s)`,
        2.6
      );
    };

    // ------------------------------------------------------------------------
    // SAVE / LOAD / BACTA / TAXI / PODRACE / DIALOGUE ACTIONS
    // ------------------------------------------------------------------------
    const buildSavePayload = (): GameSaveState => ({
      zone: game.zone,
      playerPos: [game.px, game.py, game.pz],
      playerYaw: game.playerYaw,
      classId: game.classId,
      playerName: playerNameRef.current,
      hp: Math.round(game.hp),
      maxHp: game.maxHp,
      energy: Math.round(game.energy),
      maxEnergy: game.maxEnergy,
      energyRegenBonus: game.energyRegenBonus,
      credits: game.credits,
      questStage: game.questStage,
      droidQuestStage: game.droidQuestStage,
      carkoonBountyStage: game.carkoonBountyStage,
      companionDroid: game.companionDroid,
      discoveredMosEspa: game.discoveredMosEspa,
      discoveredDistricts: [...game.discoveredDistricts],
      discoveredJundlandLandmarks: [...game.discoveredJundlandLandmarks],
      scrapCount: game.scrapCount,
      vehicleKind: game.vehicleKind,
      hasBoostUpgrade: game.hasBoostUpgrade,
      hasSpeedUpgrade: game.hasSpeedUpgrade,
      hasRadarUpgrade: game.hasRadarUpgrade,
      timeTrialBestMs: { ...game.timeTrial.bestMs },
      palaceBossDefeated: rancorState.defeatedEver,
      jabbaRewardClaimed: game.jabbaRewardClaimed,
      ev9d9RewardClaimed: game.ev9d9RewardClaimed,
      dayTime: game.dayTime,
      inventory: game.inventory.map((i) => ({ ...i })),
      defeatedEnemies: [
        ...enemies.filter((e) => !e.alive).map((e) => e.id),
        ...jundlandData.enemies.filter((e) => !e.alive).map((e) => e.id),
      ],
      lootedCrates: [
        ...crates.filter((c) => c.looted).map((c) => c.id),
        ...jundlandData.crates.filter((c) => c.looted).map((c) => c.id),
        ...(game.palaceCrateLooted ? ['palace_dungeon_crate'] : []),
      ],
      housing: normalizeHousingState(housingRef.current),
      savedAt: new Date().toLocaleTimeString(),
    });

    const applySavePayload = (save: GameSaveState) => {
      if (game.seatedSeatId) standUpFromSpectatorSeat();
      if (game.vehicleState.mounted) {
        game.vehicleState.mounted = false;
        game.vehicleState.vx = 0;
        game.vehicleState.vz = 0;
        game.vehicleState.vy = 0;
        game.vehicleState.speed = 0;
      }
      game.crouching = false;
      if (game.timeTrial.active) {
        game.timeTrial.active = false;
        game.timeTrial.countdown = 0;
        game.timeTrial.elapsedMs = 0;
        game.timeTrial.gateIndex = 0;
        for (const g of jundlandData.timeTrialRig.gates) g.group.visible = false;
      }
      const targetZone: ZoneId = ZONES[save.zone] ? save.zone : 'cantina';
      applyZoneEnvironment(targetZone);
      if (save.playerName) {
        const clean = sanitizeDisplayName(save.playerName);
        playerNameRef.current = clean;
        setPlayerName(clean);
      }
      if (save.classId && isValidClassId(save.classId) && save.classId !== game.classId) {
        rebuildPlayerRig(save.classId, true);
      }
      // Migrate legacy upper-terrace Mos Espa saves cleanly onto the ground-floor arena lobby
      if (targetZone === 'mos_espa' && (save.playerPos[1] > 1.5 || save.playerPos[2] < 41.2)) {
        game.px = 0;
        game.py = 0;
        game.pz = 53.5;
        game.playerYaw = Math.PI;
        game.camYaw = cameraYawForBodyYaw(game.playerYaw);
      } else {
        game.px = save.playerPos[0];
        game.py = save.playerPos[1];
        game.pz = save.playerPos[2];
        if (targetZone === 'cantina' && hasCustomCantinaGlb) {
          [game.px, game.pz] = resolveCollisions('cantina', game.px, game.pz);
        }
        game.playerYaw = save.playerYaw;
        game.camYaw = cameraYawForBodyYaw(game.playerYaw);
      }
      game.downed = false;
      game.downedTimer = 0;
      game.hp = save.hp;
      game.maxHp = save.maxHp;
      game.energy = save.energy;
      game.maxEnergy = save.maxEnergy;
      game.energyRegenBonus = save.energyRegenBonus ?? 0;
      game.credits = save.credits;
      game.questStage = save.questStage;
      game.droidQuestStage = typeof save.droidQuestStage === 'number' ? save.droidQuestStage : 0;
      game.carkoonBountyStage = typeof save.carkoonBountyStage === 'number' ? save.carkoonBountyStage : 0;
      game.skiffmasterDefeatedForBounty = false;
      game.companionDroid = sanitizeCompanionDroid(save.companionDroid);
      game.companionCooldown = 0;
      game.companionBuffSec = 0;
      rebuildLocalCompanion(game.companionDroid);
      game.discoveredMosEspa = Boolean(save.discoveredMosEspa);
      game.scrapCount = typeof save.scrapCount === 'number' && Number.isFinite(save.scrapCount) ? Math.max(0, Math.floor(save.scrapCount)) : 0;
      game.vehicleKind = save.vehicleKind === 'swoop' ? 'swoop' : 'landspeeder';
      game.vehicleState.kind = game.vehicleKind;
      game.hasBoostUpgrade = Boolean(save.hasBoostUpgrade);
      game.hasSpeedUpgrade = Boolean(save.hasSpeedUpgrade);
      game.hasRadarUpgrade = Boolean(save.hasRadarUpgrade);
      if (save.timeTrialBestMs) {
        if (typeof save.timeTrialBestMs.landspeeder === 'number') {
          game.timeTrial.bestMs.landspeeder =
            game.timeTrial.bestMs.landspeeder === null
              ? save.timeTrialBestMs.landspeeder
              : Math.min(game.timeTrial.bestMs.landspeeder, save.timeTrialBestMs.landspeeder);
        }
        if (typeof save.timeTrialBestMs.swoop === 'number') {
          game.timeTrial.bestMs.swoop =
            game.timeTrial.bestMs.swoop === null
              ? save.timeTrialBestMs.swoop
              : Math.min(game.timeTrial.bestMs.swoop, save.timeTrialBestMs.swoop);
        }
      }
      game.discoveredJundlandLandmarks = Array.isArray(save.discoveredJundlandLandmarks)
        ? [...save.discoveredJundlandLandmarks]
        : [];
      game.vehicleParked = targetZone === 'jundland';
      if (targetZone === 'jundland') {
        game.vehicleState.x = -10.5;
        game.vehicleState.z = 34.5;
        game.vehicleState.y =
          getJundlandHeight(-10.5, 34.5) + VEHICLE_SPECS[game.vehicleKind].hoverHeight * 0.65;
      }
      if (Array.isArray(save.discoveredDistricts) && save.discoveredDistricts.length > 0) {
        const validIds = new Set<string>(MOS_EISLEY_DISTRICTS.map((d) => d.id));
        const filtered = save.discoveredDistricts.filter((id): id is MosEisleyDistrictId => validIds.has(id));
        game.discoveredDistricts = filtered.includes('cantina_courtyard')
          ? filtered
          : ['cantina_courtyard', ...filtered];
      } else {
        game.discoveredDistricts = ['cantina_courtyard'];
      }
      game.lastDistrictId = null;
      game.districtBanner = null;
      game.districtBannerTimer = 0;
      if (typeof save.dayTime === 'number' && Number.isFinite(save.dayTime)) {
        game.dayTime = ((save.dayTime % 1) + 1) % 1;
      }
      game.inventory = save.inventory.map((i) => ({ ...i }));
      if (game.inventory.some((i) => i.id === 'carkoon_strongbox') && game.carkoonBountyStage < 2) {
        game.carkoonBountyStage = 2;
      }
      game.forceHudFlush = true;
      game.snapCamera = true;

      enemies.forEach((e) => {
        const dead = save.defeatedEnemies.includes(e.id);
        e.alive = !dead;
        e.hp = dead ? 0 : e.maxHp;
        e.x = e.homeX;
        e.z = e.homeZ;
        e.y = getDesertHeight(e.homeX, e.homeZ);
        e.rig.group.visible = e.alive;
        engagedEnemies.delete(e);
      });
      jundlandData.enemies.forEach((e) => {
        const dead = save.defeatedEnemies.includes(e.id);
        e.alive = !dead;
        e.hp = dead ? 0 : e.maxHp;
        e.x = e.homeX;
        e.z = e.homeZ;
        e.y = getJundlandHeight(e.homeX, e.homeZ);
        e.rig.group.visible = e.alive;
        engagedEnemies.delete(e);
      });

      crates.forEach((c) => {
        const looted = save.lootedCrates.includes(c.id);
        c.looted = looted;
        c.hp = looted ? 0 : 20;
        c.mesh.visible = !looted;
      });
      jundlandData.crates.forEach((c) => {
        const looted = save.lootedCrates.includes(c.id);
        c.looted = looted;
        c.hp = looted ? 0 : 20;
        c.mesh.visible = !looted;
      });
      game.palaceCrateLooted = save.lootedCrates.includes('palace_dungeon_crate');
      palaceData.dungeonCrateMesh.visible = !game.palaceCrateLooted;
      rancorState.defeatedEver = Boolean(save.palaceBossDefeated);
      rancorState.alive = true;
      rancorState.hp = rancorState.maxHp;
      rancorState.x = 0;
      rancorState.y = -11.0;
      rancorState.z = -9.0;
      rancorState.yaw = 0;
      rancorState.stunTimer = 0;
      rancorState.slamTelegraphTimer = 0;
      rancorState.gateSlamTimer = 0;
      rancorState.gateCooldown = 0;
      palaceData.rancorRig.group.visible = true;
      palaceData.rancorTelegraphRing.visible = false;
      game.jabbaRewardClaimed = Boolean(save.jabbaRewardClaimed);
      game.ev9d9RewardClaimed = Boolean(save.ev9d9RewardClaimed);
      if (save.housing) {
        const nextHouse = normalizeHousingState(save.housing);
        housingRef.current = nextHouse;
        setHousing(nextHouse);
        if (!visitingOwnerIdRef.current) rebuildHouseItems();
      }
    };

    // ------------------------------------------------------------------------
    // PLAYER HOUSING ACTIONS (Plots, Free-Placement, Stash, Jukebox, Visiting)
    // ------------------------------------------------------------------------
    const publishMyHouseIfOpen = (state: PlayerHousingState) => {
      if (!state.claimed) return;
      mpClient.publishHouseLayout({
        ownerId: myPlayerId || 'local',
        ownerName: playerNameRef.current,
        plotId: state.plotId,
        openToRoom: state.openToRoom,
        jukeboxTrack: state.jukeboxTrack,
        placedItems: state.placedItems,
        updatedAt: Date.now(),
      });
    };

    const commitHousingState = (updater: (prev: PlayerHousingState) => PlayerHousingState) => {
      const next = updater(housingRef.current);
      housingRef.current = next;
      setHousing(next);
      if (!visitingOwnerIdRef.current) {
        rebuildHouseItems();
      }
      publishMyHouseIfOpen(next);
      return next;
    };

    const exitHouseInternal = () => {
      const plotId = getActiveHousePlotId();
      const plot = HOUSING_PLOTS[plotId] ?? HOUSING_PLOTS.spaceport;
      const outOffsetX = Math.sin(plot.yaw) * 2.2;
      const outOffsetZ = Math.cos(plot.yaw) * 2.2;
      const outX = plot.doorX + outOffsetX;
      const outZ = plot.doorZ + outOffsetZ;
      visitingOwnerIdRef.current = null;
      setVisitingOwnerId(null);
      setDecorateOpen(false);
      setPlacingItemId(null);
      setPlacingMovingUid(null);
      setSelectedPlacedUid(null);
      ensureHouseGhostMesh(null);
      setStashOpen(false);
      setJukeboxOpen(false);
      transitionToZone(plotId, {
        spawnPos: [outX, getGroundHeight(plotId, outX, outZ), outZ],
        spawnYaw: plot.yaw,
        toastMsg: `Exited to ${plot.name}`,
      });
    };

    engineBridgeRef.current.claimOrEnterHouse = (plotId) => {
      setHouseDoorModalPlot(null);
      const cur = housingRef.current;
      if (!cur.claimed) {
        commitHousingState((prev) => ({ ...prev, claimed: true, plotId }));
        audio.playQuestFanfare();
        showToast(`Claimed ${HOUSING_PLOTS[plotId].name}!`, 2.6);
      }
      visitingOwnerIdRef.current = null;
      setVisitingOwnerId(null);
      setSelectedPlacedUid(null);
      setPlacingItemId(null);
      setPlacingMovingUid(null);
      ensureHouseGhostMesh(null);
      transitionToZone('player_house', {
        toastMsg: `Entered ${HOUSING_PLOTS[cur.claimed ? cur.plotId : plotId].name}`,
      });
    };

    engineBridgeRef.current.buyStoreItem = (itemId, cost) => {
      if (game.credits < cost) {
        showToast("Not enough credits!", 2.0);
        audio.playBlip(220);
        return;
      }
      game.credits -= cost;
      game.forceHudFlush = true;
      setHousing((prev) => {
        const next = { ...prev, ownedItems: { ...prev.ownedItems } };
        next.ownedItems[itemId] = (next.ownedItems[itemId] || 0) + 1;
        return next;
      });
      const def = HOUSE_ITEM_MAP[itemId];
      showToast(`Purchased ${def?.name ?? itemId} (+1 to Stash)`, 2.6);
      audio.playQuestFanfare();
    };

    engineBridgeRef.current.relocateHouse = (plotId) => {
      const plot = HOUSING_PLOTS[plotId];
      if (!plot) return;
      if (game.credits < plot.relocateCost) {
        showToast(`Need ${plot.relocateCost} cr to relocate.`, 2.0);
        audio.playBlip(220);
        return;
      }
      game.credits -= plot.relocateCost;
      game.forceHudFlush = true;
      commitHousingState((prev) => ({ ...prev, claimed: true, plotId }));
      setHouseDoorModalPlot(null);
      audio.playQuestFanfare();
      showToast(`Homestead relocated to ${plot.name}!`, 2.6);
    };

    engineBridgeRef.current.visitFriendHouse = (ownerId) => {
      const target = friendHousesRef.current.find((h) => h.ownerId === ownerId);
      if (!target) {
        showToast('Friend homestead is no longer open.', 2.2);
        return;
      }
      setHouseDoorModalPlot(null);
      setDecorateOpen(false);
      setPlacingItemId(null);
      setPlacingMovingUid(null);
      setSelectedPlacedUid(null);
      ensureHouseGhostMesh(null);
      visitingOwnerIdRef.current = ownerId;
      setVisitingOwnerId(ownerId);
      transitionToZone('player_house', {
        toastMsg: `Visiting ${target.ownerName}'s Homestead`,
      });
    };

    engineBridgeRef.current.exitHouse = () => exitHouseInternal();

    engineBridgeRef.current.toggleHouseOpen = () => {
      const next = commitHousingState((prev) => ({ ...prev, openToRoom: !prev.openToRoom }));
      showToast(next.openToRoom ? 'Homestead open to room visitors' : 'Homestead set to invite only', 2.0);
      audio.playBlip(next.openToRoom ? 620 : 380);
    };

    engineBridgeRef.current.selectHouseCatalogItem = (itemId) => {
      if (visitingOwnerIdRef.current) return;
      const def = HOUSE_ITEM_MAP[itemId];
      if (!def) return;
      setSelectedPlacedUid(null);
      setPlacingMovingUid(null);
      setPlacingItemId(itemId);
      placingItemIdRef.current = itemId;
      placingMovingUidRef.current = null;
      const startYaw = game.playerYaw + Math.PI;
      setPlacingYaw(startYaw);
      placingYawRef.current = startYaw;
      ensureHouseGhostMesh(itemId);
      audio.playBlip(540);
    };

    engineBridgeRef.current.rotateHouseGhost = (deltaRad) => {
      if (placingItemIdRef.current) {
        const nextYaw = placingYawRef.current + deltaRad;
        placingYawRef.current = nextYaw;
        setPlacingYaw(nextYaw);
      } else if (selectedPlacedUidRef.current) {
        const uid = selectedPlacedUidRef.current;
        commitHousingState((prev) => ({
          ...prev,
          placedItems: prev.placedItems.map((it) =>
            it.uid === uid ? { ...it, yaw: it.yaw + deltaRad } : it
          ),
        }));
      }
    };

    engineBridgeRef.current.cancelHousePlacement = () => {
      setPlacingItemId(null);
      setPlacingMovingUid(null);
      placingItemIdRef.current = null;
      placingMovingUidRef.current = null;
      ensureHouseGhostMesh(null);
      rebuildHouseItems();
    };

    engineBridgeRef.current.confirmHousePlacement = () => {
      const itemId = placingItemIdRef.current;
      if (!itemId || visitingOwnerIdRef.current) return;
      const def = HOUSE_ITEM_MAP[itemId];
      if (!def) return;
      const pos = placingPosRef.current;
      const movingUid = placingMovingUidRef.current;
      const valid = isHousePlacementValid(
        pos.x,
        pos.z,
        itemId,
        housingRef.current.placedItems,
        movingUid
      );
      if (!valid) {
        showToast('Blocked — move to clear floor space', 1.8);
        audio.playBlip(220);
        return;
      }

      if (movingUid) {
        commitHousingState((prev) => ({
          ...prev,
          placedItems: prev.placedItems.map((it) =>
            it.uid === movingUid
              ? { ...it, x: Number(pos.x.toFixed(2)), z: Number(pos.z.toFixed(2)), yaw: Number(placingYawRef.current.toFixed(2)) }
              : it
          ),
        }));
        setPlacingItemId(null);
        setPlacingMovingUid(null);
        placingItemIdRef.current = null;
        placingMovingUidRef.current = null;
        ensureHouseGhostMesh(null);
        showToast(`Moved ${def.name}`, 1.6);
        audio.playBlip(640);
        return;
      }

      const owned = housingRef.current.ownedItems[itemId] ?? 0;
      const placedCount = housingRef.current.placedItems.filter((p) => p.itemId === itemId).length;
      const needsPurchase = owned <= placedCount;
      if (needsPurchase && game.credits < def.cost) {
        showToast(`Need ${def.cost} cr to buy ${def.name}`, 2.0);
        audio.playBlip(210);
        return;
      }
      if (needsPurchase) {
        game.credits -= def.cost;
        game.forceHudFlush = true;
      }
      const newUid = `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      commitHousingState((prev) => ({
        ...prev,
        ownedItems: needsPurchase
          ? { ...prev.ownedItems, [itemId]: (prev.ownedItems[itemId] ?? 0) + 1 }
          : prev.ownedItems,
        placedItems: [
          ...prev.placedItems,
          {
            uid: newUid,
            itemId,
            x: Number(pos.x.toFixed(2)),
            z: Number(pos.z.toFixed(2)),
            yaw: Number(placingYawRef.current.toFixed(2)),
          },
        ],
      }));
      audio.playQuestFanfare();
      showToast(needsPurchase ? `Bought & placed ${def.name}` : `Placed ${def.name}`, 1.8);
      if (needsPurchase && game.credits < def.cost) {
        setPlacingItemId(null);
        placingItemIdRef.current = null;
        ensureHouseGhostMesh(null);
      }
    };

    engineBridgeRef.current.startMoveSelectedHouseItem = () => {
      const uid = selectedPlacedUidRef.current;
      if (!uid || visitingOwnerIdRef.current) return;
      const existing = housingRef.current.placedItems.find((it) => it.uid === uid);
      if (!existing) return;
      setPlacingMovingUid(uid);
      placingMovingUidRef.current = uid;
      setPlacingItemId(existing.itemId);
      placingItemIdRef.current = existing.itemId;
      setPlacingYaw(existing.yaw);
      placingYawRef.current = existing.yaw;
      setSelectedPlacedUid(null);
      selectedPlacedUidRef.current = null;
      ensureHouseGhostMesh(existing.itemId);
      rebuildHouseItems();
    };

    engineBridgeRef.current.storeSelectedHouseItem = () => {
      const uid = selectedPlacedUidRef.current;
      if (!uid || visitingOwnerIdRef.current) return;
      commitHousingState((prev) => ({
        ...prev,
        placedItems: prev.placedItems.filter((it) => it.uid !== uid),
      }));
      setSelectedPlacedUid(null);
      selectedPlacedUidRef.current = null;
      showToast('Item returned to home storage', 1.6);
      audio.playBlip(420);
    };

    engineBridgeRef.current.clearSelectedHouseItem = () => {
      setSelectedPlacedUid(null);
      selectedPlacedUidRef.current = null;
      rebuildHouseItems();
    };

    engineBridgeRef.current.resetHouseLayout = () => {
      if (visitingOwnerIdRef.current) return;
      commitHousingState((prev) => ({
        ...prev,
        placedItems: [],
      }));
      setSelectedPlacedUid(null);
      selectedPlacedUidRef.current = null;
      showToast('Cleared floor — items kept in storage', 2.0);
      audio.playBlip(360);
    };

    engineBridgeRef.current.stashDepositCredits = (amount) => {
      if (amount <= 0 || game.credits < amount) return;
      game.credits -= amount;
      game.forceHudFlush = true;
      commitHousingState((prev) => ({ ...prev, stashCredits: prev.stashCredits + amount }));
      audio.playBlip(580);
    };

    engineBridgeRef.current.stashWithdrawCredits = (amount) => {
      if (amount <= 0 || housingRef.current.stashCredits < amount) return;
      game.credits += amount;
      game.forceHudFlush = true;
      commitHousingState((prev) => ({ ...prev, stashCredits: prev.stashCredits - amount }));
      audio.playBlip(640);
    };

    engineBridgeRef.current.stashDepositItem = (itemId) => {
      if (!removeInventoryItem(itemId, 1)) return;
      commitHousingState((prev) => {
        const next = [...prev.stashItems];
        const idx = next.findIndex((s) => s.id === itemId);
        if (idx >= 0) next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        else next.push({ id: itemId, qty: 1 });
        return { ...prev, stashItems: next };
      });
      game.forceHudFlush = true;
      audio.playBlip(540);
    };

    engineBridgeRef.current.stashWithdrawItem = (itemId) => {
      const has = housingRef.current.stashItems.find((s) => s.id === itemId);
      if (!has || has.qty <= 0) return;
      addInventoryItem(itemId, 1);
      commitHousingState((prev) => {
        const next = prev.stashItems
          .map((s) => (s.id === itemId ? { ...s, qty: s.qty - 1 } : s))
          .filter((s) => s.qty > 0);
        return { ...prev, stashItems: next };
      });
      game.forceHudFlush = true;
      audio.playBlip(620);
    };

    engineBridgeRef.current.setJukeboxTrack = (track) => {
      commitHousingState((prev) => ({ ...prev, jukeboxTrack: track }));
      audio.playBlip(track === 'off' ? 280 : 660);
      showToast(track === 'off' ? 'Jukebox muted' : `Jukebox: ${track.replace('_', ' ')}`, 1.8);
    };

    engineBridgeRef.current.getSaveSnapshot = () => buildSavePayload();
    engineBridgeRef.current.applyExternalSave = (parsed: GameSaveState) => applySavePayload(parsed);

    engineBridgeRef.current.saveGame = () => {
      const payload = buildSavePayload();
      const localOk = writeLocalSave(payload, SAVE_KEY);
      if (localOk) {
        localLastFingerprintRef.current = computeSaveFingerprint(payload);
        setHasSaveFile(true);
        setLocalSaveSummary(payload);
      }
      const activeUser = cloudUserRef.current;
      if (activeUser) {
        setSaveFeedback('Saving to Device & Cloud...');
        showToast('Saved to Device · Syncing Cloud...', 1.8);
        void persistToCloud(activeUser.uid, payload, `Saved to Device & Cloud (${payload.savedAt})`);
      } else {
        setSaveFeedback(localOk ? `Saved to device (${payload.savedAt})` : 'Device storage full');
        showToast(localOk ? 'Progress Saved to Device' : 'Storage unavailable — export code', 2.0);
      }
    };

    engineBridgeRef.current.loadGame = () => {
      const activeUser = cloudUserRef.current;
      if (activeUser) {
        setSaveFeedback('Loading Cloud Save...');
        void (async () => {
          try {
            const remote = await loadCloudCharacterProfile(activeUser.uid);
            if (remote) {
              applySavePayload(remote);
              setCloudProfile(remote);
              cloudExistsRef.current = true;
              cloudLastFingerprintRef.current = computeSaveFingerprint(remote);
              setPaused(false);
              setDialogue(null);
              setTaxiModalOpen(false);
              setBettingModalOpen(false);
              setTicketModalOpen(false);
              setTimeTrialModalOpen(false);
              setSaveFeedback(`Loaded Cloud Save (${remote.savedAt})`);
              showToast('Cloud Character Loaded', 2.2);
              return;
            }
          } catch {
            // fallback to localStorage below
          }
          try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) {
              setSaveFeedback('No cloud or local save found');
              return;
            }
            const parsed = JSON.parse(raw) as GameSaveState;
            applySavePayload(parsed);
            setPaused(false);
            setTimeTrialModalOpen(false);
            setSaveFeedback(`Loaded local save (${parsed.savedAt})`);
          } catch {
            setSaveFeedback('Failed to parse save data');
          }
        })();
        return;
      }

      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) {
          setSaveFeedback('No saved datapad found');
          return;
        }
        const parsed = JSON.parse(raw) as GameSaveState;
        applySavePayload(parsed);
        setPaused(false);
        setDialogue(null);
        setTaxiModalOpen(false);
        setBettingModalOpen(false);
        setTicketModalOpen(false);
        setTimeTrialModalOpen(false);
        setSaveFeedback(`Loaded save from ${parsed.savedAt}`);
        showToast('Datapad Save Loaded', 2.2);
      } catch {
        setSaveFeedback('Failed to parse save data');
      }
    };

    engineBridgeRef.current.resetGame = () => {
      const clsDef = getClassDef(selectedClassRef.current);
      applySavePayload({
        zone: 'cantina',
        playerPos: [...ZONES.cantina.spawnPos],
        playerYaw: ZONES.cantina.spawnYaw,
        classId: clsDef.id,
        hp: clsDef.baseMaxHp,
        maxHp: clsDef.baseMaxHp,
        energy: clsDef.baseMaxEnergy,
        maxEnergy: clsDef.baseMaxEnergy,
        energyRegenBonus: clsDef.baseEnergyRegenBonus,
        credits: 80 + clsDef.starterCreditsBonus,
        questStage: 0,
        droidQuestStage: 0,
        carkoonBountyStage: 0,
        companionDroid: null,
        discoveredMosEspa: false,
        discoveredDistricts: ['cantina_courtyard'],
        discoveredJundlandLandmarks: [],
        scrapCount: 0,
        vehicleKind: 'landspeeder',
        hasBoostUpgrade: false,
        hasSpeedUpgrade: false,
        hasRadarUpgrade: false,
        palaceBossDefeated: false,
        jabbaRewardClaimed: false,
        ev9d9RewardClaimed: false,
        inventory: [
          { id: 'dl18_blaster', qty: 1 },
          { id: 'bacta_vial', qty: 1 },
        ],
        defeatedEnemies: [],
        lootedCrates: [],
        savedAt: '',
      });
      setPaused(false);
      setDialogue(null);
      setTaxiModalOpen(false);
      setBettingModalOpen(false);
      setTicketModalOpen(false);
      setGarageModalOpen(false);
      setJawaModalOpen(false);
      setTimeTrialModalOpen(false);
      showToast(`New Run: ${clsDef.name}`, 2.0);
    };

    engineBridgeRef.current.useBacta = () => {
      if (game.downed) {
        showToast('Downed — Wait for teammate revive or press [R]', 1.8);
        return;
      }
      if (game.hp >= game.maxHp) {
        showToast('HP Already Full', 1.5);
        return;
      }
      if (removeInventoryItem('bacta_vial', 1)) {
        game.hp = Math.min(game.maxHp, game.hp + 45);
        audio.playQuestFanfare();
        showToast('Used Bacta Stim (+45 HP)', 2.0);
      } else {
        showToast('No Bacta Stims Remaining', 1.6);
      }
    };

    engineBridgeRef.current.setPausedFlag = (p: boolean) => {
      game.paused = p;
    };

    engineBridgeRef.current.setModalLockFlag = (m: boolean) => {
      game.modalLocked = m;
    };

    engineBridgeRef.current.setFirstPersonFlag = (fp: boolean) => {
      if (game.seatedSeatId) {
        // Store as preference while seated in first-person spectator cam
        game.preSeatFirstPerson = fp;
        return;
      }
      game.firstPerson = fp;
      game.snapCamera = true;
      if (fp) {
        game.fpvPitch = 0;
        showToast('First-Person View · 78° FOV', 1.8);
      } else {
        showToast('Third-Person View · 54° FOV', 1.8);
      }
    };

    engineBridgeRef.current.setXbox360Lighting = (enabled: boolean) => {
      activeShadowHalfExtent = enabled ? (activeSandQuality === 'low' ? 24 : 28) : 28;
      activeShadowMapSize = xbox360Rig.syncShadowSettings(
        renderer,
        keySun,
        enabled,
        isTouchHardware,
        activeSandQuality
      );
      activeTexelWorldSize = (activeShadowHalfExtent * 2) / activeShadowMapSize;
      applyZoneEnvironment(game.zone);
      showToast(enabled ? 'Golden Hour Lighting: ON' : 'Classic Lighting: ON', 1.8);
    };

    engineBridgeRef.current.syncGlbPlayer = (cfg, opts) => {
      void syncGlbPlayerImpl(cfg, opts);
    };
    engineBridgeRef.current.syncGlbNpcRole = (slot, cfg) => {
      void syncGlbNpcRoleImpl(slot, cfg);
    };
    engineBridgeRef.current.syncGlbPlacements = (placements) => {
      void syncGlbPlacementsImpl(placements);
    };
    engineBridgeRef.current.reloadBlasterGlb = () => {
      void reloadBlasterGlbImpl(true);
    };
    engineBridgeRef.current.getPlayerFrontSpawn = () => {
      const fx = game.px + Math.sin(game.playerYaw) * 4.5;
      const fz = game.pz + Math.cos(game.playerYaw) * 4.5;
      return {
        x: fx,
        y: getGroundHeight(game.zone, fx, fz, game.py),
        z: fz,
        yawDeg: THREE.MathUtils.radToDeg(game.playerYaw + Math.PI),
        zone: game.zone,
      };
    };

    // Hydrate saved GLB player/NPC rigs & placed props/buildings after scene setup
    {
      const savedManifest = glbManifestRef.current;
      if (savedManifest.slots.player) {
        void syncGlbPlayerImpl(savedManifest.slots.player);
      }
      (Object.keys(savedManifest.slots) as GlbCharacterSlot[]).forEach((slot) => {
        if (slot !== 'player' && savedManifest.slots[slot]) {
          void syncGlbNpcRoleImpl(slot, savedManifest.slots[slot] ?? null);
        }
      });
      if (savedManifest.placements.length > 0) {
        void syncGlbPlacementsImpl(savedManifest.placements);
      }
    }

    engineBridgeRef.current.takeTaxiTo = (dest) => {
      if (game.transitioning) return;
      if (dest === game.zone) {
        setTaxiModalOpen(false);
        return;
      }
      if (dest === 'mos_espa' && !game.discoveredMosEspa) {
        showToast('Discover Mos Espa via Jundland Wastes Gate first', 2.6);
        return;
      }
      const fare = hasFreeTaxiPass() ? 0 : computeTaxiFare(15, game.companionDroid);
      if (game.credits < fare) {
        showToast(`Insufficient Credits (Need ${fare} Cr)`, 2.0);
        return;
      }
      game.credits -= fare;
      setTaxiModalOpen(false);
      game.rideAnimTimer = 0.55;
      audio.playQuestFanfare();

      const spawnMap: Record<'spaceport' | 'jundland' | 'mos_espa', { pos: [number, number, number]; yaw: number }> = {
        spaceport: { pos: [21.8, 0, 10.5], yaw: -Math.PI * 0.5 },
        jundland: { pos: [0, 0, 38.0], yaw: Math.PI },
        mos_espa: { pos: [7.5, 0, 75.5], yaw: Math.PI * 0.85 },
      };
      const target = spawnMap[dest];
      transitionToZone(dest, {
        spawnPos: target.pos,
        spawnYaw: target.yaw,
        delayMs: 420,
        toastMsg:
          fare === 0
            ? `Speeder Taxi to ${ZONES[dest].name} (Free Marker)`
            : `Speeder Taxi to ${ZONES[dest].name} (-${fare} Cr)`,
      });
    };

    engineBridgeRef.current.fastHopDistrict = (id) => {
      if (game.transitioning) return;
      const dist = MOS_EISLEY_DISTRICTS.find((d) => d.id === id);
      if (!dist) return;
      if (!game.discoveredDistricts.includes(id)) {
        showToast('Explore that district once to unlock fast-hop', 2.2);
        return;
      }
      setTaxiModalOpen(false);
      audio.playDoorTransition();
      if (game.zone !== 'spaceport') {
        transitionToZone('spaceport', {
          spawnPos: dist.spawnPos,
          spawnYaw: dist.spawnYaw,
          delayMs: 360,
          toastMsg: `Hopped to ${dist.name}`,
        });
      } else {
        game.px = dist.spawnPos[0];
        game.py = getGroundHeight('spaceport', dist.spawnPos[0], dist.spawnPos[2]);
        game.pz = dist.spawnPos[2];
        game.playerYaw = dist.spawnYaw;
        game.camYaw = cameraYawForBodyYaw(dist.spawnYaw);
        game.snapCamera = true;
        game.lastDistrictId = dist.id;
        game.districtBanner = { name: dist.name, subtitle: dist.subtitle };
        game.districtBannerTimer = 3.0;
        game.forceHudFlush = true;
        eisleyExpansion.details.updateSectorCulling(game.px, game.pz);
      }
    };

    engineBridgeRef.current.placePodBet = (racerId, amount) => {
      podraceCtrl.initDopplerAudio();
      if (pendingRaceBetStake > 0 || pendingCancelActive) {
        return;
      }
      if (podraceCtrl.status !== 'OPEN') {
        showToast('Betting Window Closed — Wait for Next Heat', 2.0);
        return;
      }
      if (podraceCtrl.activeBet) {
        showToast(`Ticket Locked on ${podraceCtrl.activeBet.racerName}`, 2.0);
        return;
      }
      const racer = podraceCtrl.racers.find((r) => r.spec.id === racerId);
      if (!racer) return;
      const stake = Math.min(50000, Math.min(game.credits, Math.max(0, Math.floor(Number(amount) || 0))));
      if (stake <= 0 || game.credits < stake) {
        showToast('Insufficient Credits for Wager', 1.8);
        return;
      }
      if (mpClient.isConnected()) {
        // Reserve credits optimistically so concurrent spending or double-clicks cannot create free bets
        game.credits -= stake;
        pendingRaceBetStake = stake;
        setBetPending(true);
        flushPodraceHud();
        pendingBetTimeout = window.setTimeout(() => {
          if (pendingRaceBetStake > 0) {
            clearPendingRaceBet(true);
            flushPodraceHud();
            showToast('Bookie timeout — wager refunded. Try again.', 2.6);
          }
        }, 4000);
        if (!mpClient.placeRaceBet(racer.spec.id, stake)) {
          clearPendingRaceBet(true);
          flushPodraceHud();
          showToast('Connection lost — try again.', 2.0);
        }
        return;
      }
      podraceCtrl.setLocalSimulationMode(true);
      game.credits -= stake;
      podraceCtrl.activeBet = {
        heatNumber: podraceCtrl.heatNumber,
        racerId: racer.spec.id,
        racerName: racer.spec.name,
        amount: stake,
        odds: racer.odds,
      };
      flushPodraceHud();
      audio.playQuestFanfare();
      showToast(`Ticket Placed: ${stake} CR on ${racer.spec.name} (${racer.odds.toFixed(1)}x)`, 2.6);
    };

    engineBridgeRef.current.cancelPodBet = () => {
      if (pendingRaceBetStake > 0 || pendingCancelActive) return;
      if (!podraceCtrl.activeBet) return;
      if (podraceCtrl.status !== 'OPEN') {
        showToast('Cannot cancel once the heat has started.', 2.0);
        return;
      }
      if (mpClient.isConnected()) {
        pendingCancelActive = true;
        setBetPending(true);
        pendingBetTimeout = window.setTimeout(() => {
          if (pendingCancelActive) {
            clearPendingRaceBet(false);
            flushPodraceHud();
            showToast('Bookie cancel timed out — try again.', 2.4);
          }
        }, 4000);
        if (!mpClient.cancelRaceBet()) {
          clearPendingRaceBet(false);
          flushPodraceHud();
        }
        return;
      }
      const refund = podraceCtrl.activeBet.amount;
      game.credits += refund;
      podraceCtrl.activeBet = null;
      flushPodraceHud();
      audio.playBlip(520);
      showToast(`Ticket Cancelled — Refunded +${refund} CR`, 2.4);
    };

    engineBridgeRef.current.startPodraceNow = () => {
      podraceCtrl.initDopplerAudio();
      if (podraceCtrl.status !== 'OPEN') return;
      if (pendingRaceBetStake > 0 || pendingCancelActive) {
        showToast('Wait for your ticket confirmation first.', 1.8);
        return;
      }
      if (mpClient.startRace()) {
        audio.playQuestFanfare();
        setBettingModalOpen(false);
        flushPodraceHud();
        const launched = podraceCtrl.getHudSnapshot().status === 'LIVE';
        showToast(launched ? 'Podrace Heat Launched!' : 'Launching Podrace Heat...', 2.2);
        return;
      }
      podraceCtrl.setLocalSimulationMode(true);
      podraceCtrl.startRaceNow();
      audio.playQuestFanfare();
      setBettingModalOpen(false);
      flushPodraceHud();
      showToast('Podrace Heat Launched!', 2.2);
    };

    function enterSpectatorSeat(seat: SeatAnchorDef, slot: SeatSlotIndex) {
      if (game.transitioning) return;
      if (game.credits < seat.price) {
        mpClient.releaseSeat();
        showToast(`Need ${seat.price} CR for ${seat.label}`, 2.0);
        return;
      }
      const slotTf = getSeatSlotTransform(seat, slot);
      podraceCtrl.initDopplerAudio();
      game.credits -= seat.price;
      setTicketModalOpen(false);
      setBettingModalOpen(false);
      setTaxiModalOpen(false);
      game.transitioning = true;
      audio.playQuestFanfare();
      setFadeOpacity(1);

      window.setTimeout(() => {
        game.preSeatFirstPerson = game.firstPerson;
        game.seatedSeatId = seat.id;
        game.crouching = false;
        game.seatedSlot = slot;
        game.spectatorCamMode = 'stand';
        game.spectatorFov = 74;
        game.px = slotTf.x;
        game.py = slotTf.y;
        game.pz = slotTf.z;
        game.playerYaw = slotTf.playerYaw;
        game.camYaw = seat.lookYaw;
        game.fpvPitch = seat.lookPitch;
        mosEspaData.lobbyInteriorGroup.visible = false;
        camera.position.set(slotTf.x, slotTf.y + SEAT_EYE_HEIGHT, slotTf.z);
        mpClient.sendUpdate(getLocalSyncSnap(), true);
        setFadeOpacity(0);
        showToast(`Seat ${slot + 1}/2 · ${seat.label} (-${seat.price} CR) · Look down for monitor`, 3.0);
        window.setTimeout(() => {
          game.transitioning = false;
        }, 260);
      }, 240);
    }

    engineBridgeRef.current.buySeatTicket = (seatId) => {
      if (game.transitioning) return;
      const seat = MOS_ESPA_SEATS.find((s) => s.id === seatId);
      if (!seat) return;
      if (game.credits < seat.price) {
        showToast(`Need ${seat.price} CR for ${seat.label}`, 2.0);
        return;
      }
      // If connected to a multiplayer room, claim atomically on the server so 2 players never overlap
      if (mpClient.claimSeat(seat.id)) {
        return;
      }
      // Offline/local fallback
      const localSlot = pickAvailableSeatSlot([]);
      if (localSlot === null) return;
      enterSpectatorSeat(seat, localSlot);
    };

    engineBridgeRef.current.lookAtPodium = () => {
      if (!game.seatedSeatId) return;
      const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
      game.spectatorCamMode = 'stand';
      game.camYaw = seat?.lookYaw ?? 0;
      game.fpvPitch = -0.74;
      showToast('Personal Race Monitor', 1.4);
    };

    engineBridgeRef.current.setSpectatorCamMode = (mode) => {
      if (!game.seatedSeatId) return;
      game.spectatorCamMode = mode;
      podraceCtrl.initDopplerAudio();
      if (mode === 'stand') showToast('Stand Cam (First-Person)', 1.5);
      else if (mode === 'trackside') showToast(`Trackside Pan Cam #${game.tracksideIdx + 1}`, 1.5);
      else showToast('Follow Pod Cam', 1.5);
    };

    engineBridgeRef.current.cycleTracksideCam = () => {
      game.tracksideIdx = (game.tracksideIdx + 1) % podraceCtrl.tracksideCamAnchors.length;
      game.spectatorCamMode = 'trackside';
      showToast(`Trackside Pan Cam #${game.tracksideIdx + 1}`, 1.4);
    };

    engineBridgeRef.current.applyCreditsDelta = (delta: number) => {
      game.credits = Math.max(0, game.credits + delta);
      setHud((prev) => ({ ...prev, credits: game.credits }));
    };

    engineBridgeRef.current.adjustSpectatorZoom = (deltaFov) => {
      game.spectatorFov = THREE.MathUtils.clamp(game.spectatorFov + deltaFov, 42, 84);
    };

    engineBridgeRef.current.standUpSeat = () => {
      standUpFromSpectatorSeat();
    };

    const dismountLocalVehicle = (toast = true) => {
      if (!game.vehicleState.mounted) return;
      const vs = game.vehicleState;
      vs.mounted = false;
      vs.isBoosting = false;
      vs.vx = 0;
      vs.vz = 0;
      vs.vy = 0;
      vs.speed = 0;
      vs.pitch = 0;
      vs.roll = 0;
      game.vehicleParked = true;
      const sideX = Math.cos(vs.yaw) * 2.35;
      const sideZ = -Math.sin(vs.yaw) * 2.35;
      const [pxSafe, pzSafe] = resolveCollisions('jundland', vs.x + sideX, vs.z + sideZ);
      game.px = pxSafe;
      game.pz = pzSafe;
      game.py = getGroundHeight('jundland', game.px, game.pz);
      game.stridePhase = 0;
      if (toast) {
        audio.playBlip(360);
        showToast(`${VEHICLE_SPECS[game.vehicleKind].name} Parked · [G] to Summon`, 2.2);
      }
      game.forceHudFlush = true;
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    const mountLocalVehicle = (kind?: VehicleKind) => {
      if (game.paused || game.transitioning || game.downed || game.seatedSeatId) return;
      if (game.zone !== 'jundland') {
        showToast('Repulsorcraft can only be deployed in the Jundland Wastes', 2.2);
        return;
      }
      if (kind) {
        game.vehicleKind = kind;
        game.vehicleState.kind = kind;
      } else {
        game.vehicleState.kind = game.vehicleKind;
      }
      const vs = game.vehicleState;
      const distFromCraft = Math.hypot(vs.x - game.px, vs.z - game.pz);
      if (!game.vehicleParked || distFromCraft > 9.5) {
        const spec = VEHICLE_SPECS[vs.kind];
        const offsets: [number, number][] = [
          [0, 0],
          [5.2, 0],
          [-5.2, 0],
          [0, -5.2],
          [0, 5.2],
          [6.5, 6.5],
          [-6.5, -6.5],
        ];
        let spawnX = game.px;
        let spawnZ = game.pz;
        for (const [ox, oz] of offsets) {
          const cx = game.px + ox;
          const cz = game.pz + oz;
          const hit = checkVehicleColliders(cx, cz, spec.collisionRadius + 0.4);
          if (!hit) {
            spawnX = cx;
            spawnZ = cz;
            break;
          }
        }
        vs.x = spawnX;
        vs.z = spawnZ;
        vs.yaw = game.playerYaw + Math.PI;
      } else {
        vs.yaw = vs.yaw || game.playerYaw + Math.PI;
      }
      vs.vx = 0;
      vs.vz = 0;
      vs.vy = 0;
      vs.speed = 0;
      vs.pitch = 0;
      vs.roll = 0;
      vs.isBoosting = false;
      vs.y = getJundlandHeight(vs.x, vs.z) + VEHICLE_SPECS[vs.kind].hoverHeight;
      vs.mounted = true;
      game.vehicleParked = true;
      game.gunDrawn = false;
      game.aimTimer = 0;
      game.px = vs.x;
      game.pz = vs.z;
      game.py = vs.y;
      setGarageModalOpen(false);
      audio.playFlybyWhoosh(0.32);
      showToast(
        `${VEHICLE_SPECS[vs.kind].name} Online · Shift Boost · [G] Dismount`,
        2.5
      );
      game.forceHudFlush = true;
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    const toggleSummonVehicle = () => {
      if (game.paused || game.transitioning || game.downed || game.seatedSeatId) return;
      if (game.zone !== 'jundland') {
        showToast('Speeder summon is available out in the Jundland Wastes', 2.0);
        return;
      }
      if (game.vehicleState.mounted) {
        dismountLocalVehicle(true);
      } else {
        mountLocalVehicle();
      }
    };

    const applyJawaReward = (item: JawaBarterItem, viaScrap: boolean) => {
      const currencyNote = viaScrap ? `(-${item.scrapCost} Scrap)` : `(-${item.creditCost} CR)`;
      if (item.type === 'bacta') {
        addInventoryItem('bacta_vial', item.value);
        audio.playQuestFanfare();
        showToast(`Acquired ${item.value} Bacta Stims ${currencyNote}`, 2.5);
      } else if (item.type === 'boost_upgrade') {
        game.hasBoostUpgrade = true;
        audio.playQuestFanfare();
        showToast(`Installed Repulsor Overcharger! ${currencyNote}`, 2.8);
      } else if (item.type === 'speed_upgrade') {
        game.hasSpeedUpgrade = true;
        audio.playQuestFanfare();
        showToast(`Installed Swoop Ion Bypass! ${currencyNote}`, 2.8);
      } else if (item.type === 'radar_upgrade') {
        game.hasRadarUpgrade = true;
        audio.playQuestFanfare();
        showToast(`Long-Range Transponder Active (+40m Radar)! ${currencyNote}`, 2.8);
      }
      game.forceHudFlush = true;
    };

    const buyJawaItem = (item: JawaBarterItem) => {
      if (item.creditCost <= 0) return;
      if (
        (item.type === 'boost_upgrade' && game.hasBoostUpgrade) ||
        (item.type === 'speed_upgrade' && game.hasSpeedUpgrade) ||
        (item.type === 'radar_upgrade' && game.hasRadarUpgrade)
      ) {
        showToast('Upgrade already installed!', 1.8);
        return;
      }
      if (game.credits < item.creditCost) {
        audio.playBlip(210);
        showToast(`Need ${item.creditCost} CR`, 1.8);
        return;
      }
      game.credits -= item.creditCost;
      applyJawaReward(item, false);
    };

    const barterJawaScrap = (item: JawaBarterItem) => {
      if (item.scrapCost <= 0) return;
      if (
        (item.type === 'boost_upgrade' && game.hasBoostUpgrade) ||
        (item.type === 'speed_upgrade' && game.hasSpeedUpgrade) ||
        (item.type === 'radar_upgrade' && game.hasRadarUpgrade)
      ) {
        showToast('Upgrade already installed!', 1.8);
        return;
      }
      if (game.scrapCount < item.scrapCost) {
        audio.playBlip(210);
        showToast(`Need ${item.scrapCost} Salvaged Scrap`, 1.8);
        return;
      }
      game.scrapCount -= item.scrapCost;
      if (item.type === 'scrap_sell') {
        const payout = computeDroidCreditReward(item.value, game.companionDroid);
        game.credits += payout;
        audio.playBlip(760);
        showToast(`Bartered ${item.scrapCost} Scrap for +${payout} CR!`, 2.2);
        game.forceHudFlush = true;
      } else {
        applyJawaReward(item, true);
      }
    };

    const startTimeTrialRun = (requestedKind?: VehicleKind) => {
      if (game.paused || game.transitioning || game.downed || game.seatedSeatId) return;
      if (game.zone !== 'jundland') {
        showToast('Canyon Time Trial takes place in the Jundland Wastes', 2.4);
        return;
      }
      const kind: VehicleKind = requestedKind ?? game.vehicleKind;
      game.vehicleKind = kind;
      const vs = game.vehicleState;
      vs.kind = kind;
      vs.x = -2.5;
      vs.z = 33.0;
      vs.y = getJundlandHeight(vs.x, vs.z) + VEHICLE_SPECS[kind].hoverHeight;
      vs.yaw = 0; // -Z forward points north straight into Gate 1
      vs.vx = 0;
      vs.vz = 0;
      vs.vy = 0;
      vs.speed = 0;
      vs.pitch = 0;
      vs.roll = 0;
      vs.boostEnergy = 1.0;
      vs.isBoosting = false;
      vs.mounted = true;
      game.vehicleParked = true;
      game.gunDrawn = false;
      game.aimTimer = 0;
      game.px = vs.x;
      game.py = vs.y;
      game.pz = vs.z;
      game.playerYaw = vs.yaw + Math.PI;
      game.camYaw = 0;
      game.snapCamera = true;
      game.timeTrial.active = true;
      game.timeTrial.countdown = 2.5;
      game.timeTrial.elapsedMs = 0;
      game.timeTrial.gateIndex = 0;
      game.timeTrial.vehicleKind = kind;
      setTimeTrialModalOpen(false);
      setGarageModalOpen(false);
      setTaxiModalOpen(false);
      setJawaModalOpen(false);
      audio.playBlip(520);
      showToast(`Canyon Time Trial (${VEHICLE_SPECS[kind].name}) — Get Ready!`, 2.2);
      game.forceHudFlush = true;
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    const stopTimeTrialRun = () => {
      if (!game.timeTrial.active) return;
      game.timeTrial.active = false;
      game.timeTrial.countdown = 0;
      game.timeTrial.elapsedMs = 0;
      game.timeTrial.gateIndex = 0;
      for (const g of jundlandData.timeTrialRig.gates) {
        g.group.visible = false;
      }
      audio.playBlip(260);
      showToast('Time Trial Aborted', 1.8);
      game.forceHudFlush = true;
    };

    engineBridgeRef.current.mountVehicle = (kind) => mountLocalVehicle(kind);
    engineBridgeRef.current.dismountVehicle = () => dismountLocalVehicle(true);
    engineBridgeRef.current.startTimeTrial = (kind) => startTimeTrialRun(kind);
    engineBridgeRef.current.stopTimeTrial = () => stopTimeTrialRun();
    engineBridgeRef.current.buyJawaItem = (item) => buyJawaItem(item);
    engineBridgeRef.current.barterJawaScrap = (item) => barterJawaScrap(item);

    engineBridgeRef.current.triggerAction = (action, nextNode) => {
      const npcId = game.activeDialogueNpcId;
      const npc = npcId ? NPCS[npcId] : null;
      if (action === 'close') {
        game.activeDialogueNpcId = null;
        setDialogue(null);
        return;
      }
      if (action === 'accept_bounty') {
        if (game.questStage === 0) {
          game.questStage = 1;
          addInventoryItem('bounty_puck', 1);
          mpClient.sendPartyMissionProgress('bounty', 1, 0);
          audio.playQuestFanfare();
          showToast('Bounty Assigned: Captain Skar', 2.8);
        }
      } else if (action === 'complete_bounty') {
        if (game.questStage === 2) {
          removeInventoryItem('krayt_core', 1);
          removeInventoryItem('bounty_puck', 1);
          addInventoryItem('beskar_charm', 1);
          game.questStage = 3;
          const reward = computeDroidCreditReward(350, game.companionDroid);
          game.credits += reward;
          game.maxHp += 25;
          game.hp = game.maxHp;
          mpClient.sendPartyMissionProgress('bounty', 3, 350);
          audio.playQuestFanfare();
          showToast(`Contract Complete! +${reward} Cr & +25 Max HP`, 3.4);
        }
      } else if (action === 'accept_droid_quest') {
        if (game.droidQuestStage === 0) {
          game.droidQuestStage = 1;
          mpClient.sendPartyMissionProgress('droid', 1, 0);
          audio.playQuestFanfare();
          showToast('Contract: Recover Droid Shipment in Jundland Wastes!', 3.0);
        }
      } else if (action === 'accept_carkoon_bounty') {
        if (game.carkoonBountyStage === 0) {
          game.carkoonBountyStage = 1;
          game.skiffmasterDefeatedForBounty = false;
          audio.playQuestFanfare();
          showToast('Bounty Assigned: Leviathan of Carkoon (SW Dunes)', 3.0);
        }
      } else if (action === 'complete_carkoon_bounty') {
        if (game.carkoonBountyStage === 2) {
          removeInventoryItem('carkoon_strongbox', 1);
          addInventoryItem('hutt_signet', 1);
          game.carkoonBountyStage = 3;
          const reward = computeDroidCreditReward(420, game.companionDroid);
          game.credits += reward;
          game.maxHp += 15;
          game.hp = Math.min(game.maxHp, game.hp + 40);
          game.scrapCount += 3;
          audio.playQuestFanfare();
          showToast(`Carkoon Bounty Paid! +${reward} Cr · Hutt Signet · +3 Scrap`, 3.6);
          game.forceHudFlush = true;
        }
      } else if (action === 'enter_rancor_pit') {
        game.activeDialogueNpcId = null;
        setDialogue(null);
        game.px = 0;
        game.pz = 4.5;
        game.py = -11.0;
        game.playerYaw = Math.PI;
        game.camYaw = 0;
        game.palacePitCooldown = 3.0;
        game.snapCamera = true;
        audio.playDoorTransition();
        audio.playRancorRoar();
        showToast('Dropped through the Throne Grate into the Rancor Pit!', 3.2);
        return;
      } else if (action === 'claim_rancor_reward') {
        if (!game.jabbaRewardClaimed && rancorState.defeatedEver) {
          game.jabbaRewardClaimed = true;
          const reward = computeDroidCreditReward(500, game.companionDroid);
          game.credits += reward;
          if (!game.inventory.some((i) => i.id === 'palace_master_key')) {
            addInventoryItem('palace_master_key', 1);
            game.maxEnergy += 20;
            game.energy = game.maxEnergy;
          }
          audio.playQuestFanfare();
          showToast(`Hutt Cartel Honor! +${reward} CR · B'omarr Passcode (+20 Max EN)`, 3.8);
          game.forceHudFlush = true;
        }
      } else if (action === 'claim_ev9d9_gift') {
        if (!game.ev9d9RewardClaimed) {
          game.ev9d9RewardClaimed = true;
          addInventoryItem('bacta_vial', 2);
          game.scrapCount += 3;
          audio.playQuestFanfare();
          showToast('EV-9D9 Ration Kit: +2 Bacta Stims · +3 Salvaged Scrap', 3.0);
          game.forceHudFlush = true;
        }
      } else if (action === 'open_droid_picker') {
        game.activeDialogueNpcId = null;
        setDialogue(null);
        setDroidPickerOpen(true);
        return;
      } else if (action === 'buy_bacta') {
        if (game.credits >= 35) {
          game.credits -= 35;
          addInventoryItem('bacta_vial', 1);
          audio.playBlip(660);
          showToast('Purchased Bacta Stim (-35 Cr)', 2.0);
        } else {
          showToast('Insufficient Credits (Need 35 Cr)', 1.8);
        }
        return;
      } else if (action === 'upgrade_blaster') {
        if (game.energyRegenBonus >= 14) {
          showToast('Capacitor Already Tuned', 1.8);
          return;
        }
        if (game.credits >= 75) {
          game.credits -= 75;
          game.energyRegenBonus = 14;
          audio.playQuestFanfare();
          showToast('Blaster Capacitor Upgraded (+Regen)', 2.4);
        } else {
          showToast('Insufficient Credits (Need 75 Cr)', 1.8);
        }
        return;
      } else if (action === 'accept_courier') {
        if (!game.inventory.some((i) => i.id === 'mos_espa_pass')) {
          addInventoryItem('mos_espa_pass', 1);
          audio.playQuestFanfare();
          showToast('Mos Espa Courier Marker Acquired (Free Taxi)', 2.6);
        } else {
          showToast('Courier Marker Already Active', 1.8);
        }
      }

      if (npc && nextNode && npc.nodes[nextNode]) {
        const node = npc.nodes[nextNode];
        setDialogue({
          npcId: npc.id,
          speaker: npc.name,
          title: npc.title,
          nodeId: nextNode,
          fullText: node.text,
          shownText: '',
          choices: node.choices,
        });
      }
    };

    // ------------------------------------------------------------------------
    // INPUT LISTENERS (WASD/ARROWS, Q/E OR MOUSE DRAG ORBIT, SHIFT, SPACE, F/CLICK, TAB)
    // ------------------------------------------------------------------------
    const keys: Record<string, boolean> = {};
    let orbitPointerId: number | null = null;
    let adsPointerId: number | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPointerPos = { x: 0, y: 0 };
    let draggedDistance = 0;

    // Helper: fire player blaster toward camera aim or locked hostile
    let currentLockTarget: {
      kind:
        | 'npc'
        | 'door'
        | 'enemy'
        | 'crate'
        | 'taxi'
        | 'bookie'
        | 'seat'
        | 'ticket'
        | 'sabacc'
        | 'slot_machine'
        | 'casino_bar'
        | 'droid_shipment'
        | 'player'
        | 'loot_drop'
        | 'revive_player'
        | 'droid_pit'
        | 'garage'
        | 'jawa_shop'
        | 'vehicle'
        | 'kenobi_hut'
        | 'carkoon_strongbox'
        | 'time_trial_pylon'
        | 'palace_grate_console'
        | 'palace_pit_lift'
        | 'palace_gate_switch'
        | 'palace_carbonite'
        | 'palace_dungeon_crate'
        | 'house_door'
        | 'house_item'
        | 'furniture_store';
      id: string;
      pos: THREE.Vector3;
      label: string;
      prompt: string;
    } | null = null;

    const toggleHolster = () => {
      if (game.paused || game.transitioning || game.seatedSeatId || game.downed) return;
      game.gunDrawn = !game.gunDrawn;
      game.holsterIdleTimer = game.gunDrawn ? (ZONES[game.zone].fogType === 'exp2' ? 5.5 : 10.5) : 0;
      if (!game.gunDrawn) game.aimTimer = 0;
      audio.playHolster(game.gunDrawn);
      showToast(game.gunDrawn ? 'DL-18 Blaster Drawn' : 'DL-18 Holstered', 1.1);
    };

    const triggerBlasterVent = () => {
      if (game.paused || game.transitioning || game.seatedSeatId || game.downed || game.ventTimer > 0) return;
      if (!game.gunDrawn) {
        game.gunDrawn = true;
        game.drawBlend = Math.max(game.drawBlend, 0.35);
      }
      game.ventTimer = 0.55;
      game.holsterIdleTimer = ZONES[game.zone].fogType === 'exp2' ? 5.0 : 9.5;
      game.energy = Math.min(game.maxEnergy, game.energy + 34 + game.energyRegenBonus);
      audio.playVentCool();
      // Emit bright coolant steam puffs from the blaster radiator vents
      const origins = game.firstPerson ? fpvBlaster.ventOrigins : (playerRig.ventOrigins ?? [playerRig.muzzlePoint]);
      for (const vo of origins) {
        vo.getWorldPosition(_vVentTmp);
        spawnSparks(_vVentTmp, 0xbae6fd, 4);
      }
      showToast('Cooling Vents Flushed (+Energy)', 1.1);
    };

    const firePlayerBlaster = () => {
      if (game.paused || game.transitioning || game.seatedSeatId || game.downed || game.fireCooldown > 0 || game.ventTimer > 0.18) return;
      const clsDef = getClassDef(game.classId);
      if (!game.gunDrawn) {
        game.gunDrawn = true;
        game.drawBlend = Math.max(game.drawBlend, 0.35);
        audio.playHolster(true);
      }
      if (game.energy < clsDef.energyCostPerShot) {
        audio.playBlip(210);
        showToast('Low Energy — Press [R] to Vent', 1.3);
        return;
      }
      game.energy -= clsDef.energyCostPerShot;
      game.fireCooldown = clsDef.fireCooldown;
      game.aimTimer = 0.65;
      game.holsterIdleTimer = ZONES[game.zone].fogType === 'exp2' ? 4.8 : 9.5;
      game.recoilKick = 1.0;
      game.muzzleFlashTimer = 0.068;

      // Spin muzzle flash star randomly each shot for crisp Star Wars punch
      const flashRot = Math.random() * Math.PI * 2;
      fpvBlaster.muzzleFlash.rotation.z = flashRot;
      if (playerRig.muzzleFlash) playerRig.muzzleFlash.rotation.z = flashRot;
      if (glbE11Fpv) glbE11Fpv.muzzleFlash.rotation.z = flashRot;
      if (glbE11Tpv) glbE11Tpv.muzzleFlash.rotation.z = flashRot;
      if (glbE11GlbPlayer) glbE11GlbPlayer.muzzleFlash.rotation.z = flashRot;

      // Pure manual aiming: fire strictly along the camera's center crosshair ray (zero auto-lock / magnetism)
      camera.updateMatrixWorld(true);
      _vAimDirTmp.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
      const maxAimDist = 44;
      const minAimDist = game.firstPerson ? 0.4 : Math.max(0.8, camera.position.distanceTo(playerRig.group.position) - 0.4);
      let bestAimDist = maxAimDist;

      // Check exact center-ray hit against alive enemies & crates strictly to fix barrel parallax at close range
      if (game.zone === 'spaceport' || game.zone === 'jundland') {
        const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
        const activeCrates = game.zone === 'spaceport' ? crates : jundlandData.crates;
        for (const e of activeEnemies) {
          if (!e.alive) continue;
          const isCap = 'isCaptain' in e && e.isCaptain;
          const tHit = intersectVerticalCylinderRay(
            camera.position,
            _vAimDirTmp,
            e.x,
            e.y,
            e.y + (isCap ? 2.25 : 2.02),
            e.z,
            isCap ? 0.68 : 0.6,
            minAimDist,
            bestAimDist
          );
          if (tHit > 0 && tHit < bestAimDist) bestAimDist = tHit;
        }
        for (const c of activeCrates) {
          if (c.looted) continue;
          const tHit = intersectVerticalCylinderRay(
            camera.position,
            _vAimDirTmp,
            c.x,
            c.mesh.position.y,
            c.mesh.position.y + 1.15,
            c.z,
            0.72,
            minAimDist,
            bestAimDist
          );
          if (tHit > 0 && tHit < bestAimDist) bestAimDist = tHit;
        }
        if (game.zone === 'jundland' && kraytBossState.alive) {
          const tBossHit = intersectVerticalCylinderRay(
            camera.position,
            _vAimDirTmp,
            kraytBossState.x,
            kraytBossState.y,
            kraytBossState.y + 3.6,
            kraytBossState.z,
            2.2,
            minAimDist,
            bestAimDist
          );
          if (tBossHit > 0 && tBossHit < bestAimDist) bestAimDist = tBossHit;
        }
      } else if (game.zone === 'jabbas_palace' && game.py < -3.5 && rancorState.alive) {
        const tRancorHit = intersectVerticalCylinderRay(
          camera.position,
          _vAimDirTmp,
          rancorState.x,
          rancorState.y,
          rancorState.y + 4.9,
          rancorState.z,
          2.25,
          minAimDist,
          bestAimDist
        );
        if (tRancorHit > 0 && tRancorHit < bestAimDist) bestAimDist = tRancorHit;
      }

      _vAimPtTmp.copy(camera.position).addScaledVector(_vAimDirTmp, bestAimDist);

      let muzzleOrigin: THREE.Vector3;
      if (game.firstPerson) {
        game.playerYaw = game.camYaw + Math.PI;
        fpvBlasterGroup.updateMatrixWorld(true);
        const activeFpvMuzzle = glbE11Fpv ? glbE11Fpv.muzzlePoint : fpvBlaster.muzzlePoint;
        activeFpvMuzzle.getWorldPosition(_vMuzzleTmp);
        muzzleOrigin = _vMuzzleTmp.clone();
      } else {
        // Face horizontally toward where the player is aiming (no snapping to off-crosshair enemies)
        const aimDx = _vAimPtTmp.x - game.px;
        const aimDz = _vAimPtTmp.z - game.pz;
        if (Math.hypot(aimDx, aimDz) > 0.25) {
          game.playerYaw = Math.atan2(aimDx, aimDz);
        } else {
          game.playerYaw = game.camYaw + Math.PI;
        }
        playerRig.group.rotation.y = game.playerYaw;
        playerRig.group.updateMatrixWorld(true);
        if (glbPlayerInst && glbE11GlbPlayer) {
          glbPlayerInst.group.rotation.y = game.playerYaw;
          glbPlayerInst.group.updateMatrixWorld(true);
          glbPlayerInst.muzzlePoint.getWorldPosition(_vMuzzleTmp);
        } else if (glbE11Tpv) {
          glbE11Tpv.muzzlePoint.getWorldPosition(_vMuzzleTmp);
        } else {
          playerRig.muzzlePoint.getWorldPosition(_vMuzzleTmp);
        }
        muzzleOrigin = _vMuzzleTmp.clone();
      }

      const shootDir = _vAimPtTmp.clone().sub(muzzleOrigin).normalize();
      const droidPerkDamage = computeDroidPerks(game.companionDroid, game.companionBuffSec).damageMult;
      spawnBolt(
        muzzleOrigin,
        shootDir,
        true,
        Math.round(clsDef.blasterDamage * droidPerkDamage),
        clsDef.boltColorHex,
        false
      );
      mpClient.sendShot(
        game.zone,
        [muzzleOrigin.x, muzzleOrigin.y, muzzleOrigin.z],
        [shootDir.x, shootDir.y, shootDir.z],
        clsDef.boltColorHex
      );
    };

    const handleInteract = () => {
      if (game.paused || game.transitioning || game.downed) return;
      if (game.seatedSeatId) {
        standUpFromSpectatorSeat();
        return;
      }
      if (game.zone === 'jundland' && game.vehicleState.mounted) {
        dismountLocalVehicle(true);
        return;
      }
      if (game.zone === 'player_house' && placingItemIdRef.current && !visitingOwnerIdRef.current) {
        engineBridgeRef.current.confirmHousePlacement?.();
        return;
      }
      if (!currentLockTarget) return;

      if (currentLockTarget.kind === 'furniture_store') {
        const storeId = currentLockTarget.id as 'spaceport' | 'jundland' | 'mos_espa';
        if (FURNITURE_STORES[storeId]) {
          audio.playBlip(620);
          setFurnitureStoreOpenId(storeId);
        }
        return;
      }

      if (currentLockTarget.kind === 'house_door') {
        const plotId = currentLockTarget.id as HousingPlotId;
        if (HOUSING_PLOTS[plotId]) {
          audio.playBlip(560);
          setHouseDoorModalPlot(plotId);
        }
        return;
      }

      if (currentLockTarget.kind === 'house_item') {
        if (decorateOpenRef.current && !visitingOwnerIdRef.current) {
          setSelectedPlacedUid(currentLockTarget.id);
          selectedPlacedUidRef.current = currentLockTarget.id;
          rebuildHouseItems();
          audio.playBlip(560);
          return;
        }
        const placed = getActiveHouseItems().find((it) => it.uid === currentLockTarget?.id);
        const def = placed ? HOUSE_ITEM_MAP[placed.itemId] : undefined;
        if (def?.interactive === 'stash') {
          if (visitingOwnerIdRef.current) {
            showToast('Stash vault is private to the owner', 2.0);
          } else {
            audio.playBlip(580);
            setStashOpen(true);
          }
        } else if (def?.interactive === 'droid_bay') {
          audio.playBlip(600);
          setDroidPickerOpen(true);
        } else if (def?.interactive === 'jukebox') {
          if (visitingOwnerIdRef.current) {
            showToast('Only the homeowner can switch jukebox tracks', 2.0);
          } else {
            audio.playBlip(620);
            setJukeboxOpen(true);
          }
        } else if (def?.interactive === 'sabacc') {
          audio.playBlip(640);
          setActiveSabaccTableId('sabacc_center');
          setSabaccModalOpen(true);
        }
        return;
      }

      if (currentLockTarget.kind === 'revive_player') {
        if (!mpClient.revivePlayer(currentLockTarget.id)) {
          showToast('Connect to multiplayer room to revive teammates', 2.0);
        }
        return;
      }

      if (currentLockTarget.kind === 'loot_drop') {
        if (mpClient.isConnected()) {
          mpClient.claimCombatLoot(currentLockTarget.id);
        } else {
          const res = localCombatSim.claimLootDrop(getLocalCombatProxy(), currentLockTarget.id);
          if (res.ok) {
            applyLootClaimedEvent(res.event);
            applyCombatSnapshot(localCombatSim.getSnapshot(), false);
          } else {
            showToast(res.message, 2.0);
          }
        }
        return;
      }

      if (currentLockTarget.kind === 'taxi') {
        audio.playBlip(540);
        setBettingModalOpen(false);
        setTicketModalOpen(false);
        setTaxiModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'bookie') {
        podraceCtrl.initDopplerAudio();
        audio.playBlip(480);
        setTaxiModalOpen(false);
        setTicketModalOpen(false);
        setBettingModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'ticket') {
        podraceCtrl.initDopplerAudio();
        audio.playBlip(600);
        setTaxiModalOpen(false);
        setBettingModalOpen(false);
        setSabaccModalOpen(false);
        setTicketModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'sabacc') {
        const tp = casinoData.tablePositions.find((t) => t.id === currentLockTarget?.id);
        audio.playBlip(640);
        setActiveSabaccTableId(tp?.engineTableId ?? currentLockTarget.id);
        setTaxiModalOpen(false);
        setBettingModalOpen(false);
        setTicketModalOpen(false);
        setSabaccModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'casino_bar') {
        const bar = casinoData.bars.find((b) => b.id === currentLockTarget?.id);
        if (!bar) return;
        if (game.credits < bar.cost) {
          showToast(`Need ${bar.cost} CR for ${bar.drinkName}!`);
          audio.playBlip(210);
          return;
        }
        game.credits -= bar.cost;
        game.hp = Math.min(game.maxHp, game.hp + bar.healAmount);
        game.energy = Math.min(game.maxEnergy, game.energy + bar.energyAmount);
        audio.playBlip(880);
        setHud((prev) => ({ ...prev, credits: game.credits, hp: game.hp, energy: game.energy }));
        showToast(`${bar.drinkName} (-${bar.cost} CR) · +${bar.healAmount} HP / +${bar.energyAmount} EN`, 2.6);
        return;
      }

      if (currentLockTarget.kind === 'door') {
        if (currentLockTarget.id === 'cantina_exit') {
          transitionToZone('spaceport', { spawnPos: [0, 0, 2.8], spawnYaw: Math.PI });
        }
        else if (currentLockTarget.id === 'cantina_enter') {
          transitionToZone('cantina', { spawnPos: [0, 0, -10.8], spawnYaw: 0 });
        }
        else if (currentLockTarget.id === 'casino_enter') {
          transitionToZone('casino', { spawnPos: [0, 0, -24.0], spawnYaw: 0 });
        }
        else if (currentLockTarget.id === 'casino_exit') {
          transitionToZone('spaceport', { spawnPos: [16.2, 0, 10.8], spawnYaw: Math.PI + 0.62 });
        }
        else if (currentLockTarget.id === 'spaceport_wastes_gate') {
          transitionToZone('jundland', {
            spawnPos: [0, 0, 38.0],
            spawnYaw: Math.PI,
            toastMsg: 'Entered Jundland Wastes Dunes',
          });
        } else if (currentLockTarget.id === 'jundland_eisley_gate') {
          transitionToZone('spaceport', {
            spawnPos: [0, 0, -59.0],
            spawnYaw: 0,
            toastMsg: 'Returned to Mos Eisley Spaceport',
          });
        } else if (currentLockTarget.id === 'jundland_mos_espa_gate') transitionToZone('mos_espa');
        else if (currentLockTarget.id === 'jabba_palace_enter') transitionToZone('jabbas_palace');
        else if (currentLockTarget.id === 'jabba_palace_exit') {
          transitionToZone('jundland', {
            spawnPos: [-136.0, 9.2, 62.5],
            spawnYaw: Math.PI * 0.78,
            toastMsg: "Exited to Jabba's Outer Courtyard",
          });
        } else if (currentLockTarget.id === 'mos_espa_wastes_gate') {
          transitionToZone('jundland', {
            spawnPos: [0, 0, -59.5],
            spawnYaw: 0,
          });
        } else if (currentLockTarget.id === 'player_house_exit') {
          exitHouseInternal();
        }
        return;
      }

      if (currentLockTarget.kind === 'slot_machine') {
        const sm = casinoData.slotMachines.find((s) => s.id === currentLockTarget?.id);
        if (!sm || sm.reelsSpinning) return;
        if (game.credits < sm.cost) {
          showToast(`Need ${sm.cost} CR to spin Czerka slots!`);
          audio.playBlip(210);
          return;
        }
        game.credits -= sm.cost;
        setHud((prev) => ({ ...prev, credits: game.credits }));
        audio.playBlip(720);
        sm.reelsSpinning = true;
        sm.spinTimer = 1.8;
        sm.payoutPending = true;
        sm.leverPivot.rotation.x = 0.85;
        sm.reelSpeeds = [26 + Math.random() * 8, 30 + Math.random() * 8, 34 + Math.random() * 8];
        const r1 = Math.floor(Math.random() * 8);
        const r2 = Math.floor(Math.random() * 8);
        const r3 = Math.floor(Math.random() * 8);
        sm.resultIndices = [r1, r2, r3];
        showToast(`Pulled slot lever (-${sm.cost} CR)... Reels spinning!`, 1.5);
        return;
      }

      if (currentLockTarget.kind === 'droid_shipment') {
        if (game.droidQuestStage < 2) {
          game.droidQuestStage = 2;
          addInventoryItem('droid_shipment', 1);
          spawnSparks(jundlandData.shipmentBeacon.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xc084fc, 12);
          mpClient.sendPartyMissionProgress('droid', 2, 0);
          audio.playQuestFanfare();
          showToast('Droid Shipment Recovered! Return to Orrik (purple icon) in Mos Eisley.', 3.4);
        }
        return;
      }

      if (currentLockTarget.kind === 'crate') {
        const zoneCrates = game.zone === 'jundland' ? jundlandData.crates : crates;
        const c = zoneCrates.find((cr) => cr.id === currentLockTarget?.id);
        if (c && !c.looted) {
          if (mpClient.isConnected()) {
            mpClient.sendCombatHitCrate(c.id, 68);
          } else {
            const res = localCombatSim.hitCrate(getLocalCombatProxy(), c.id, 68);
            if (res.ok) {
              if (res.broken) applyCrateBrokenEvent(res.broken);
              applyCombatSnapshot(localCombatSim.getSnapshot(), false);
            }
          }
        }
        return;
      }

      if (currentLockTarget.kind === 'npc') {
        const npc = NPCS[currentLockTarget.id];
        if (!npc) return;
        game.activeDialogueNpcId = npc.id;
        let nodeId = 'start';
        if (npc.id === 'bartender_droid') {
          if (game.questStage === 0) nodeId = 'start_0';
          else if (game.questStage === 1) nodeId = 'in_progress';
          else if (game.questStage === 2) nodeId = 'turn_in';
          else nodeId = 'done';
        } else if (npc.id === 'droid_vendor') {
          if (game.droidQuestStage === 0) nodeId = 'start_0';
          else if (game.droidQuestStage === 1) nodeId = 'in_progress';
          else if (game.droidQuestStage === 2) nodeId = 'turn_in';
          else nodeId = 'done';
        } else if (npc.id === 'jabba_warden') {
          if (game.carkoonBountyStage === 0) nodeId = 'start_0';
          else if (game.carkoonBountyStage === 1) nodeId = 'in_progress';
          else if (game.carkoonBountyStage === 2) nodeId = 'turn_in';
          else nodeId = 'done';
        } else if (npc.id === 'jabba_hutt') {
          if (game.jabbaRewardClaimed) nodeId = 'done';
          else if (rancorState.defeatedEver) nodeId = 'turn_in';
          else nodeId = 'start';
        } else if (npc.id === 'ev9d9') {
          nodeId = game.ev9d9RewardClaimed ? 'done' : 'start';
        }
        const node = npc.nodes[nodeId];
        if (npc.id === 'bartender_droid' || npc.id === 'ev9d9') {
          audio.playDroidBeep(0.8, true);
        } else if (npc.id === 'hooded_hunter' || npc.id === 'jabba_warden' || npc.id === 'jabba_hutt' || npc.id === 'bib_fortuna') {
          audio.playAlienChatter('huttese', 0.72);
        } else {
          audio.playBlip(npc.voicePitch);
        }
        setDialogue({
          npcId: npc.id,
          speaker: npc.name,
          title: npc.title,
          nodeId,
          fullText: node.text,
          shownText: '',
          choices: node.choices,
        });
        return;
      }

      if (currentLockTarget.kind === 'carkoon_strongbox') {
        const skiffmaster = jundlandData.enemies.find((e) => e.id === 'carkoon_skiffmaster');
        if (skiffmaster?.alive && !game.skiffmasterDefeatedForBounty) {
          audio.playBlip(220);
          showToast('Defeat Vekkar the Skiffmaster to pry open the strongbox!', 2.5);
          return;
        }
        if (game.carkoonBountyStage < 2) {
          game.carkoonBountyStage = 2;
          addInventoryItem('carkoon_strongbox', 1);
          spawnSparks(
            new THREE.Vector3(
              CARKOON_STRONGBOX_POS.x,
              getJundlandHeight(CARKOON_STRONGBOX_POS.x, CARKOON_STRONGBOX_POS.z) + 0.9,
              CARKOON_STRONGBOX_POS.z
            ),
            0xfbbf24,
            14
          );
          audio.playQuestFanfare();
          showToast("Recovered Hutt Strongbox! Return to Gorgath at Jabba's Gate.", 3.4);
          game.forceHudFlush = true;
        }
        return;
      }

      if (currentLockTarget.kind === 'time_trial_pylon') {
        audio.playBlip(640);
        setLeaderboardVehicleTab(game.vehicleKind);
        setTaxiModalOpen(false);
        setGarageModalOpen(false);
        setJawaModalOpen(false);
        setTimeTrialModalOpen(true);
        void refreshTimeTrialLeaderboardRef.current(game.vehicleKind);
        return;
      }

      if (currentLockTarget.kind === 'garage') {
        const pad = jundlandData.garagePads.find((p) => p.id === currentLockTarget?.id);
        audio.playBlip(560);
        setTaxiModalOpen(false);
        setJawaModalOpen(false);
        setTimeTrialModalOpen(false);
        setActiveGaragePad(pad ? { id: pad.id, name: pad.name } : { id: 'garage', name: 'Outpost Garage Bay' });
        setGarageModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'jawa_shop') {
        audio.playAlienChatter('jawa', 0.72);
        setTaxiModalOpen(false);
        setGarageModalOpen(false);
        setTimeTrialModalOpen(false);
        setJawaModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'vehicle') {
        mountLocalVehicle();
        return;
      }

      if (currentLockTarget.kind === 'kenobi_hut') {
        if (!game.discoveredJundlandLandmarks.includes('kenobi_hut_inspected')) {
          game.discoveredJundlandLandmarks.push('kenobi_hut_inspected');
          game.credits += 25;
          audio.playQuestFanfare();
          showToast("Old Ben's Hermitage — Quiet desert lookout & moisture vaporator. (+25 CR)", 3.4);
          game.forceHudFlush = true;
        } else {
          audio.playBlip(520);
          showToast("Ben Kenobi's Hut — A peaceful refuge overlooking the Jundland canyon.", 2.6);
        }
        return;
      }

      if (currentLockTarget.kind === 'palace_grate_console') {
        game.px = 0;
        game.pz = 4.5;
        game.py = -11.0;
        game.playerYaw = Math.PI;
        game.camYaw = 0;
        game.palacePitCooldown = 3.0;
        game.snapCamera = true;
        audio.playDoorTransition();
        audio.playRancorRoar();
        showToast('Grate Released! Entered Underground Rancor Pit', 3.0);
        return;
      }

      if (currentLockTarget.kind === 'palace_pit_lift') {
        game.px = -10.5;
        game.pz = 6.2;
        game.py = 0;
        game.playerYaw = 0;
        game.camYaw = Math.PI;
        game.palacePitCooldown = 2.5;
        game.snapCamera = true;
        audio.playDoorTransition();
        showToast('Maintenance Lift raised to Grand Throne Room', 2.4);
        return;
      }

      if (currentLockTarget.kind === 'palace_gate_switch') {
        if (rancorState.gateCooldown > 0) {
          audio.playBlip(210);
          showToast(`Gate Winch Recharging (${Math.ceil(rancorState.gateCooldown)}s)`, 1.6);
          return;
        }
        rancorState.gateCooldown = 8.0;
        rancorState.gateSlamTimer = 1.6;
        rancorState.gateHitApplied = false;
        audio.playBlip(760);
        showToast('Spiked Cavern Gate Dropping!', 1.8);
        return;
      }

      if (currentLockTarget.kind === 'palace_carbonite') {
        audio.playBlip(540);
        showToast('Han Solo in Carbonite — Smuggler bounty frozen for Jabba', 3.0);
        return;
      }

      if (currentLockTarget.kind === 'palace_dungeon_crate') {
        if (!game.palaceCrateLooted) {
          game.palaceCrateLooted = true;
          palaceData.dungeonCrateMesh.visible = false;
          game.credits += 85;
          game.scrapCount += 4;
          addInventoryItem('bacta_vial', 1);
          spawnSparks(new THREE.Vector3(PALACE_DUNGEON_CRATE_POS.x, 0.8, PALACE_DUNGEON_CRATE_POS.z), 0x38bdf8, 12);
          audio.playQuestFanfare();
          showToast('Dungeon Salvage Cache! +85 CR · +4 Scrap · +1 Bacta Stim', 3.2);
          game.forceHudFlush = true;
        }
        return;
      }

      if (currentLockTarget.kind === 'player') {
        audio.playBlip(640);
        setInspectedPlayerId(currentLockTarget.id);
      }
    };

    engineBridgeRef.current.interact = () => handleInteract();
    engineBridgeRef.current.fire = () => firePlayerBlaster();

    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl instanceof HTMLInputElement ||
        targetEl instanceof HTMLTextAreaElement ||
        targetEl?.isContentEditable;
      if (isTyping && e.code !== 'Escape') return;
      audio.init();
      const code = e.code;
      if (code === 'Tab') {
        e.preventDefault();
        if (tradeSessionRef.current) return;
        setEmoteWheelOpen(false);
        setInspectedPlayerId(null);
        setDialogue((d) => {
          if (d) {
            game.activeDialogueNpcId = null;
            return null;
          }
          setTaxiModalOpen(false);
          setBettingModalOpen(false);
          setTicketModalOpen(false);
          setSabaccModalOpen(false);
          setGarageModalOpen(false);
          setJawaModalOpen(false);
          setTimeTrialModalOpen(false);
          setSatMapOpen(false);
          setPaused((p) => !p);
          return null;
        });
        return;
      }
      if (code === 'Escape') {
        if (game.seatedSeatId) {
          standUpFromSpectatorSeat();
          return;
        }
        if (game.modalLocked) {
          if (tradeSessionRef.current) {
            mpClient.cancelTrade(tradeSessionRef.current.tradeId);
            setTradeSession(null);
            return;
          }
          if (inspectedPlayerIdRef.current) {
            setInspectedPlayerId(null);
            return;
          }
          if (emoteWheelOpenRef.current) {
            setEmoteWheelOpen(false);
            return;
          }
          if (satMapOpenRef.current) {
            setSatMapOpen(false);
            return;
          }
          if (houseDoorModalPlotRef.current) {
            setHouseDoorModalPlot(null);
            return;
          }
          if (stashOpenRef.current) {
            setStashOpen(false);
            return;
          }
          if (jukeboxOpenRef.current) {
            setJukeboxOpen(false);
            return;
          }
          setTaxiModalOpen(false);
          setBettingModalOpen(false);
          setTicketModalOpen(false);
          setSabaccModalOpen(false);
          setDroidPickerOpen(false);
          setGarageModalOpen(false);
          setJawaModalOpen(false);
          setTimeTrialModalOpen(false);
          return;
        }
        if (placingItemIdRef.current) {
          engineBridgeRef.current.cancelHousePlacement?.();
          return;
        }
        if (decorateOpenRef.current) {
          setDecorateOpen(false);
          setSelectedPlacedUid(null);
          selectedPlacedUidRef.current = null;
          rebuildHouseItems();
          return;
        }
        if (chatOpenRef.current) {
          setChatOpen(false);
          return;
        }
        setDialogue(null);
        game.activeDialogueNpcId = null;
        setPaused((p) => !p);
        return;
      }
      if (code === 'KeyM' && !game.paused && startedRef.current && !hasDialogueRef.current) {
        if (!keys[code]) {
          e.preventDefault();
          if (satMapOpenRef.current) {
            setSatMapOpen(false);
          } else if (!game.modalLocked) {
            setSatMapOpen(true);
          }
        }
        keys[code] = true;
        return;
      }
      if (game.modalLocked) return;
      if ((code === 'Enter' || code === 'KeyT') && !game.paused && startedRef.current && !hasDialogueRef.current) {
        e.preventDefault();
        setChatOpen(true);
        setChatFocusTrigger((c) => c + 1);
        return;
      }
      if (code === 'KeyB' && !game.paused && startedRef.current && !hasDialogueRef.current) {
        e.preventDefault();
        setEmoteWheelOpen((v) => !v);
        return;
      }
      if (code === 'KeyR') {
        if (!keys[code]) {
          if (game.downed && !game.paused && !game.transitioning) {
            respawnAtCantina("Respawned at Chalmun's Cantina");
          } else {
            triggerBlasterVent();
          }
        }
      } else if (code === 'Digit1') {
        engineBridgeRef.current.useBacta?.();
        return;
      } else if (code === 'Digit2') {
        engineBridgeRef.current.useCompanionPerk?.();
        return;
      } else if (code === 'Space') {
        e.preventDefault();
        if (!keys[code]) handleInteract();
      } else if (code === 'KeyE') {
        // E interacts when directly locked onto a friendly NPC/door/crate/taxi/bookie/seat & stationary, otherwise orbits
        if (!keys[code] && currentLockTarget && currentLockTarget.kind !== 'enemy' && !keys['KeyW'] && !keys['KeyA'] && !keys['KeyS'] && !keys['KeyD']) {
          handleInteract();
        }
      } else if (code === 'KeyF') {
        firePlayerBlaster();
      } else if (code === 'KeyH') {
        if (!keys[code]) toggleHolster();
      } else if (code === 'KeyG') {
        if (!keys[code]) toggleSummonVehicle();
      } else if (code === 'KeyC') {
        if (
          !keys[code] &&
          !game.paused &&
          startedRef.current &&
          !hasDialogueRef.current &&
          !game.modalLocked &&
          !game.downed &&
          !game.seatedSeatId
        ) {
          game.crouching = !game.crouching;
        }
      } else if (code === 'KeyX') {
        if (
          !keys[code] &&
          !game.paused &&
          startedRef.current &&
          !hasDialogueRef.current &&
          !game.modalLocked &&
          !game.firstPerson &&
          !game.seatedSeatId
        ) {
          game.shoulderSide = game.shoulderSide === 1 ? -1 : 1;
          showToast(game.shoulderSide === 1 ? 'Camera: Right Shoulder' : 'Camera: Left Shoulder', 1.0);
        }
      } else if (code === 'KeyV') {
        if (!keys[code]) {
          if (game.seatedSeatId) {
            const nextMode: SpectatorCamMode =
              game.spectatorCamMode === 'stand'
                ? 'trackside'
                : game.spectatorCamMode === 'trackside'
                ? 'follow'
                : 'stand';
            engineBridgeRef.current.setSpectatorCamMode?.(nextMode);
          } else {
            toggleFirstPersonRef.current();
          }
        }
      }
      keys[code] = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      audio.init();
      if (e.pointerId === stickPointerIdRef.current) return;
      if (e.button === 0 && adsPointerId !== null && !game.paused && !game.modalLocked && !game.seatedSeatId) {
        firePlayerBlaster();
        return;
      }
      if (e.button === 2 && !game.paused && !game.modalLocked && !game.seatedSeatId) {
        adsPointerId = e.pointerId;
        game.adsHeld = true;
        game.forceHudFlush = true;
      }
      if (orbitPointerId !== null) return;
      orbitPointerId = e.pointerId;
      draggedDistance = 0;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastPointerPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== orbitPointerId || game.paused) return;
      const rawDx = e.clientX - lastPointerPos.x;
      const rawDy = e.clientY - lastPointerPos.y;
      const { dx, dy } = mapRotatedPointerDelta(rawDx, rawDy, cssRotatedRef.current);
      draggedDistance += Math.hypot(rawDx, rawDy);
      lastPointerPos = { x: e.clientX, y: e.clientY };
      if (game.seatedSeatId) {
        const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
        const baseYaw = seat?.lookYaw ?? 0;
        game.camYaw = THREE.MathUtils.clamp(game.camYaw - dx * 0.007, baseYaw - 1.75, baseYaw + 1.75);
        game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - dy * 0.0055, -1.12, 0.42);
        return;
      }
      const sens = game.adsHeld ? 0.0048 : 0.0072;
      game.camYaw -= dx * sens;
      game.lookSwayX = THREE.MathUtils.clamp(game.lookSwayX + dx * 0.0022, -0.06, 0.06);
      game.lookSwayY = THREE.MathUtils.clamp(game.lookSwayY + dy * 0.0018, -0.045, 0.045);
      if (game.firstPerson) {
        game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - dy * sens * 0.78, -0.68, 0.68);
      } else {
        game.camPitch = THREE.MathUtils.clamp(game.camPitch + dy * sens * 0.85, -0.46, 0.78);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === adsPointerId || e.button === 2) {
        adsPointerId = null;
        if (game.adsHeld) {
          game.adsHeld = false;
          game.forceHudFlush = true;
        }
      }
      if (e.pointerId !== orbitPointerId) return;
      orbitPointerId = null;
      const totalMove = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (totalMove < 8 && draggedDistance < 9 && !game.modalLocked && (e.button === 0 || e.pointerType === 'touch')) {
        firePlayerBlaster();
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerId === adsPointerId) {
        adsPointerId = null;
        game.adsHeld = false;
      }
      if (e.pointerId === orbitPointerId) orbitPointerId = null;
    };

    const onWindowBlur = () => {
      adsPointerId = null;
      orbitPointerId = null;
      game.adsHeld = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (game.seatedSeatId) {
        e.preventDefault();
        game.spectatorFov = THREE.MathUtils.clamp(game.spectatorFov + Math.sign(e.deltaY) * 4, 42, 84);
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    const canvasEl = renderer.domElement;
    canvasEl.style.touchAction = 'none';
    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    canvasEl.addEventListener('wheel', onWheel, { passive: false });
    canvasEl.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth || 1280;
      const h = container.clientHeight || window.innerHeight || 720;
      applyRendererPixelRatio(2.0);
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      xbox360Rig.resize(w, h, renderer.getPixelRatio());
      if (!contextLost) {
        xbox360Rig.renderFrame(renderer, scene, camera, xbox360LightingRef.current);
      }
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // ------------------------------------------------------------------------
    // COLLISION RESOLUTION
    // ------------------------------------------------------------------------
    function applyColliderList(
      nx: number,
      nz: number,
      playerRadius: number,
      circles: CircleCollider[],
      boxes: BoxCollider[]
    ): [number, number] {
      let rx = nx;
      let rz = nz;
      for (const c of circles) {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + playerRadius;
        if (d < minD && d > 0.0001) {
          rx = c.x + (dx / d) * minD;
          rz = c.z + (dz / d) * minD;
        }
      }
      for (const b of boxes) {
        const cx = THREE.MathUtils.clamp(rx, b.minX, b.maxX);
        const cz = THREE.MathUtils.clamp(rz, b.minZ, b.maxZ);
        const dx = rx - cx;
        const dz = rz - cz;
        const d = Math.hypot(dx, dz);
        if (d < playerRadius && d > 0.0001) {
          rx = cx + (dx / d) * playerRadius;
          rz = cz + (dz / d) * playerRadius;
        }
      }
      return [rx, rz];
    }

    function resolveCollisions(zone: ZoneId, x: number, z: number): [number, number] {
      let nx = x;
      let nz = z;
      const playerRadius = 0.52;

      if (zone === 'cantina') {
        if (hasCustomCantinaGlb) {
          const inDoorPortal = Math.abs(nx) < 1.85 && nz < -15.5;
          nx = THREE.MathUtils.clamp(nx, -9.5, 8.3);
          nz = THREE.MathUtils.clamp(nz, inDoorPortal ? -17.6 : -16.4, 17.0);
          [nx, nz] = applyColliderList(nx, nz, playerRadius, cantinaActorCircles, cantinaGlbBarBoxes);
        } else {
          const maxR = 13.1;
          const dist = Math.hypot(nx, nz);
          const inDoorPortal = Math.abs(nx) < 1.35 && nz < -11.5;
          if (dist > maxR && !inDoorPortal) {
            nx = (nx / dist) * maxR;
            nz = (nz / dist) * maxR;
          }
          [nx, nz] = applyColliderList(nx, nz, playerRadius, cantinaCircles, cantinaBoxes);
        }
      } else if (zone === 'player_house') {
        const maxR = PLAYER_HOUSE_RADIUS - 0.72;
        const dist = Math.hypot(nx, nz);
        const inDoorPortal = Math.abs(nx) < 1.8 && nz > 10.0;
        if (dist > maxR && !inDoorPortal) {
          nx = (nx / dist) * maxR;
          nz = (nz / dist) * maxR;
        }
        if (!placingItemIdRef.current) {
          [nx, nz] = applyColliderList(nx, nz, playerRadius, housePlacedColliders, []);
        }
      } else if (zone === 'casino') {
        [nx, nz] = resolveCasinoCollisions(
          nx,
          nz,
          game.py,
          playerRadius,
          casinoData.floorCircles,
          casinoData.floorBoxes
        );
      } else if (zone === 'jundland') {
        nx = THREE.MathUtils.clamp(nx, -150, 150);
        nz = THREE.MathUtils.clamp(nz, -153, 80);
        [nx, nz] = applyColliderList(nx, nz, playerRadius, jundlandData.circles, jundlandData.boxes);
        for (const e of jundlandData.enemies) {
          if (!e.alive) continue;
          const dx = nx - e.x;
          const dz = nz - e.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.95 && d > 0.0001) {
            nx = e.x + (dx / d) * 0.95;
            nz = e.z + (dz / d) * 0.95;
          }
        }
        if (kraytBossState.alive) {
          const dx = nx - kraytBossState.x;
          const dz = nz - kraytBossState.z;
          const d = Math.hypot(dx, dz);
          const minD = 2.4 + playerRadius;
          if (d < minD && d > 0.0001) {
            nx = kraytBossState.x + (dx / d) * minD;
            nz = kraytBossState.z + (dz / d) * minD;
          }
        }
      } else if (game.zone === 'jabbas_palace') {
        if (game.py < -3.5) {
          nx = THREE.MathUtils.clamp(nx, -15.4, 15.4);
          nz = THREE.MathUtils.clamp(nz, -15.4, 15.4);
          [nx, nz] = applyColliderList(nx, nz, playerRadius, palaceData.pitCircles, palaceData.pitBoxes);
          if (rancorState.alive) {
            const dx = nx - rancorState.x;
            const dz = nz - rancorState.z;
            const d = Math.hypot(dx, dz);
            const minD = 2.15 + playerRadius;
            if (d < minD && d > 0.0001) {
              nx = rancorState.x + (dx / d) * minD;
              nz = rancorState.z + (dz / d) * minD;
            }
          }
        } else {
          nx = THREE.MathUtils.clamp(nx, -23.5, 17.5);
          nz = THREE.MathUtils.clamp(nz, -17.5, 32.8);
          [nx, nz] = applyColliderList(nx, nz, playerRadius, palaceData.upperCircles, palaceData.upperBoxes);
        }
      } else if (zone === 'mos_espa') {
        // Ground-floor Mos Espa City Plaza (z = 57..90) + Ground-floor Arena Lobby (z = 41.2..57)
        nx = THREE.MathUtils.clamp(nx, -24.5, 24.5);
        const inReturnGate = Math.abs(nx) < 3.6;
        nz = THREE.MathUtils.clamp(nz, 41.3, inReturnGate ? 90.2 : 88.8);
        [nx, nz] = applyColliderList(nx, nz, playerRadius, mosEspaData.circles, mosEspaData.boxes);
      } else {
        nx = THREE.MathUtils.clamp(nx, -87.2, 89.2);
        nz = THREE.MathUtils.clamp(nz, -70, 102.8);

        // Block walking through the sheer walls under the West Bazaar Rooftop Terrace from ground level
        if (game.py < 2.2) {
          const inStairOpening = nz >= 9.6 && nz <= 14.4;
          if (!inStairOpening && nx > -30.8 && nx < -17.8 && nz > -20.5 && nz < 16.5) {
            const dEast = Math.abs(nx - -17.8);
            const dWest = Math.abs(nx - -30.8);
            const dNorth = Math.abs(nz - -20.5);
            const dSouth = Math.abs(nz - 16.5);
            const m = Math.min(dEast, dWest, dNorth, dSouth);
            if (m === dEast) nx = -17.8;
            else if (m === dWest) nx = -30.8;
            else if (m === dNorth) nz = -20.5;
            else nz = 16.5;
          }
        }

        const bayDx = nx - 26;
        const bayDz = nz + 10;
        const bayDist = Math.hypot(bayDx, bayDz);
        const inWestGate = nx < 16.5 && Math.abs(bayDz) < 3.1;
        if (!inWestGate && bayDist > 12.1 && bayDist < 14.9 && bayDist > 0.0001) {
          const pushRadius = bayDist < 13.5 ? 12.1 : 14.9;
          nx = 26 + (bayDx / bayDist) * pushRadius;
          nz = -10 + (bayDz / bayDist) * pushRadius;
        }

        const onElevatedSurface = game.py >= 1.1 && sampleElevatedHeight(nx, nz) >= 1.0;
        [nx, nz] = applyColliderList(
          nx,
          nz,
          playerRadius,
          onElevatedSurface ? [] : spaceCircles,
          onElevatedSurface ? [] : spaceBoxes
        );
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = nx - e.x;
          const dz = nz - e.z;
          const d = Math.hypot(dx, dz);
          const minD = 0.95;
          if (d < minD && d > 0.0001) {
            nx = e.x + (dx / d) * minD;
            nz = e.z + (dz / d) * minD;
          }
        }
      }
      // Apply dynamic bounding-box colliders from placed GLB props & buildings in this zone
      if (glbStaticInsts.size > 0) {
        const glbBoxes: BoxCollider[] = [];
        glbStaticInsts.forEach((inst) => {
          if (inst.zone === zone && inst.collider) glbBoxes.push(inst.collider);
        });
        if (glbBoxes.length > 0) {
          [nx, nz] = applyColliderList(nx, nz, playerRadius, [], glbBoxes);
        }
      }
      return [nx, nz];
    }

    function checkVehicleColliders(
      x: number,
      z: number,
      radius: number
    ): { hit: boolean; normalX: number; normalZ: number } | null {
      // Perimeter canyon boundaries
      if (x < -148) return { hit: true, normalX: 1, normalZ: 0 };
      if (x > 148) return { hit: true, normalX: -1, normalZ: 0 };
      if (z < -151) return { hit: true, normalX: 0, normalZ: 1 };
      if (z > 78) return { hit: true, normalX: 0, normalZ: -1 };

      for (const c of jundlandData.circles) {
        const dx = x - c.x;
        const dz = z - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + radius;
        if (d < minD) {
          if (d > 0.0001) return { hit: true, normalX: dx / d, normalZ: dz / d };
          return { hit: true, normalX: 0, normalZ: 1 };
        }
      }

      for (const b of jundlandData.boxes) {
        const cx = THREE.MathUtils.clamp(x, b.minX, b.maxX);
        const cz = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
        const dx = x - cx;
        const dz = z - cz;
        const d = Math.hypot(dx, dz);
        if (d < radius) {
          if (d > 0.0001) return { hit: true, normalX: dx / d, normalZ: dz / d };
          return { hit: true, normalX: 0, normalZ: 1 };
        }
      }

      if (kraytBossState.alive) {
        const dx = x - kraytBossState.x;
        const dz = z - kraytBossState.z;
        const d = Math.hypot(dx, dz);
        const minD = 2.4 + radius;
        if (d < minD && d > 0.0001) {
          return { hit: true, normalX: dx / d, normalZ: dz / d };
        }
      }
      if (glbStaticInsts.size > 0) {
        for (const inst of glbStaticInsts.values()) {
          if (inst.zone !== 'jundland' || !inst.collider) continue;
          const b = inst.collider;
          const cx = THREE.MathUtils.clamp(x, b.minX, b.maxX);
          const cz = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
          const dx = x - cx;
          const dz = z - cz;
          const d = Math.hypot(dx, dz);
          if (d < radius) {
            if (d > 0.0001) return { hit: true, normalX: dx / d, normalZ: dz / d };
            return { hit: true, normalX: 0, normalZ: 1 };
          }
        }
      }
      return null;
    }

    // Reusable temp vectors for GC-free loop
    const _vForward = new THREE.Vector3();
    const _vRight = new THREE.Vector3();
    const _vProj = new THREE.Vector3();
    const _vCamTarget = new THREE.Vector3();
    const _vCamTargetCur = new THREE.Vector3();
    const _vDesiredCam = new THREE.Vector3();
    const _vCamPivot = new THREE.Vector3();

    // ------------------------------------------------------------------------
    // MAIN SIMULATION & 640x480 RENDER LOOP
    // ------------------------------------------------------------------------
    const startPerfMs = performance.now();
    let lastPerfMs = startPerfMs;
    let frameCounter = 0;
    let frameId = 0;
    let disposed = false;
    let hudAccumulator = 0;
    let broadcastAccumulator = 0.05;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Advance 45-minute Tatooine day/night cycle & update dynamic lighting/sky/shadows
    const _vFollowOffset = new THREE.Vector3(0, 2.2, 0);
    let lastShadowSnapX = 99999;
    let lastShadowSnapZ = 99999;
    let lastShadowUpdateSec = -10;
    const gamepadEdge = createGamepadEdgeState();

    // Occasional single-ship horizon flyover scheduler (one ship at a time, long quiet gaps!)
    eisleyExpansion.details.trafficShips.forEach((sh) => {
      sh.group.visible = false;
    });
    jundlandData.skySkiffs.forEach((sk) => {
      sk.group.visible = false;
    });
    const citySkyState = {
      activeIdx: -1,
      nextIdx: 0,
      cooldown: 12,
      t: 0,
      duration: 20,
      startX: 0,
      startZ: 0,
      endX: 0,
      endZ: 0,
      alt: 38,
      bank: 0.06,
    };
    const jundlandSkyState = {
      active: false,
      cooldown: 18,
      t: 0,
      duration: 18,
      alt: 26,
      dir: 1,
      z: -42,
    };

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const rawFrameMs = Math.max(0.1, nowMs - lastPerfMs);
      lastPerfMs = nowMs;
      const dt = Math.min(rawFrameMs / 1000, 0.05);
      const elapsed = (nowMs - startPerfMs) / 1000;
      frameCounter += 1;
      let isMoving = false;

      const gp: XboxGamepadInput = pollXboxGamepad(gamepadEdge, nowMs);
      if (gp.connected !== gamepadConnectedRef.current) {
        gamepadConnectedRef.current = gp.connected;
        setGamepadConnected(gp.connected);
        if (gp.connected) {
          showToast('Xbox / Retroid Controller Active', 2.2);
        }
      }
      if (gp.connected) {
        const anyGpAction =
          gp.justPressedA ||
          gp.justPressedB ||
          gp.justPressedX ||
          gp.justPressedY ||
          gp.justFired ||
          gp.justPressedStart ||
          gp.justPressedLT ||
          gp.justPressedLB ||
          gp.justPressedRB ||
          Boolean(gp.dpadDir);
        if (anyGpAction) {
          audio.init();
        }
        const overlayActive =
          !startedRef.current ||
          pausedStateRef.current ||
          hasDialogueRef.current ||
          game.modalLocked;
        if (overlayActive) {
          if (gp.dpadDir) {
            moveFocusInActiveOverlay(gp.dpadDir);
          }
          if (Math.abs(gp.lookY) > 0.2) {
            scrollActiveOverlay(gp.lookY * dt * 680);
          }
          if (gp.justPressedStart) {
            clearGamepadFocusHighlight();
            if (!startedRef.current) {
              setStarted(true);
            } else {
              setDialogue(null);
              game.activeDialogueNpcId = null;
              setTaxiModalOpen(false);
              setBettingModalOpen(false);
              setTicketModalOpen(false);
              setSabaccModalOpen(false);
              setDroidPickerOpen(false);
              setPaused((p) => !p);
            }
          } else if (!startedRef.current && (gp.justPressedLB || gp.justPressedRB)) {
            const curIdx = CLASS_ORDER.indexOf(selectedClassRef.current);
            const dir = gp.justPressedRB ? 1 : -1;
            const nextCid = CLASS_ORDER[(curIdx + dir + CLASS_ORDER.length) % CLASS_ORDER.length];
            engineBridgeRef.current.setPlayerClass?.(nextCid, true);
          } else if (pausedStateRef.current && (gp.justPressedLB || gp.justPressedRB)) {
            const tabs: ('gear' | 'class' | 'multiplayer')[] = ['gear', 'class', 'multiplayer'];
            const curIdx = tabs.indexOf(menuTabRef.current);
            const dir = gp.justPressedRB ? 1 : -1;
            setMenuTab(tabs[(curIdx + dir + tabs.length) % tabs.length]);
          } else if (gp.justPressedA) {
            const fallbackSel = !startedRef.current
              ? '[data-start="true"]'
              : hasDialogueRef.current
              ? '.modal-scroll button'
              : undefined;
            activateFocusedInOverlay(fallbackSel);
          } else if (gp.justPressedB && startedRef.current) {
            clearGamepadFocusHighlight();
            if (hasDialogueRef.current) {
              engineBridgeRef.current.triggerAction?.('close');
            } else if (game.modalLocked) {
              if (tradeSessionRef.current) {
                mpClient.cancelTrade(tradeSessionRef.current.tradeId);
                setTradeSession(null);
              } else if (inspectedPlayerIdRef.current) {
                setInspectedPlayerId(null);
              } else if (emoteWheelOpenRef.current) {
                setEmoteWheelOpen(false);
              } else if (satMapOpenRef.current) {
                setSatMapOpen(false);
              } else if (droidPickerOpenRef.current) {
                setDroidPickerOpen(false);
              } else {
                setTaxiModalOpen(false);
                setBettingModalOpen(false);
                setTicketModalOpen(false);
                setSabaccModalOpen(false);
                setGarageModalOpen(false);
                setJawaModalOpen(false);
              }
            } else if (pausedStateRef.current) {
              setPaused(false);
            }
          }
        } else {
          if (gp.justPressedStart) {
            setPaused(true);
          } else if (gp.justPressedSelect) {
            setRadarOpen((r) => !r);
          } else if (game.downed) {
            if (gp.justPressedB) {
              respawnAtCantina("Respawned at Chalmun's Cantina");
            }
          } else if (gp.justPressedA) {
            handleInteract();
          } else if (gp.justPressedB) {
            if (game.seatedSeatId) standUpFromSpectatorSeat();
            else toggleHolster();
          } else if (gp.justPressedX) {
            if (game.aimTimer > 0 && game.energy < game.maxEnergy * 0.65) {
              triggerBlasterVent();
            } else {
              engineBridgeRef.current.useBacta?.();
            }
          } else if (gp.justPressedY) {
            if (game.seatedSeatId) {
              engineBridgeRef.current.lookAtPodium?.();
            } else {
              engineBridgeRef.current.useCompanionPerk?.();
            }
          } else if (gp.justPressedLT) {
            if (game.seatedSeatId) {
              const nextMode: SpectatorCamMode =
                game.spectatorCamMode === 'stand'
                  ? 'trackside'
                  : game.spectatorCamMode === 'trackside'
                  ? 'follow'
                  : 'stand';
              engineBridgeRef.current.setSpectatorCamMode?.(nextMode);
            } else {
              toggleFirstPersonRef.current();
            }
          } else if (gp.justPressedRB && game.seatedSeatId) {
            engineBridgeRef.current.cycleTracksideCam?.();
          } else if (gp.justPressedR3 && game.seatedSeatId) {
            engineBridgeRef.current.lookAtPodium?.();
          }
          if (gp.justFired || (gp.fireHeld && game.fireCooldown <= 0)) {
            firePlayerBlaster();
          }
        }
      }

      if (!game.paused && !isSoftwareGl) {
        if (recordPerfSample(perfGovernor, rawFrameMs, elapsed)) {
          perfCfg = getPerfConfig(perfGovernor.tier);
          // Auto-tune sand shader ripples/sparkle, dune wisps, trail pools, and shadow map size for smooth phone FPS
          activeSandQuality = resolveSandQualityTier(
            perfGovernor.tier,
            isTouchHardware,
            isSoftwareGl
          );
          activeShadowMapSize = xbox360Rig.syncShadowSettings(
            renderer,
            keySun,
            xbox360LightingRef.current,
            isTouchHardware,
            activeSandQuality
          );
          activeTexelWorldSize = (activeShadowHalfExtent * 2) / activeShadowMapSize;
          desertMotes.visible = ZONES[game.zone].fogType !== 'exp2' && perfCfg.ambientParticlesEnabled;
        }
      }

      // Advance 45-minute (2700s) Tatooine day/night cycle smoothly (reconciled to server host when online)
      if (!game.paused || (serverWorldSynced && mpClient.isConnected())) {
        game.dayTime = (game.dayTime + dt / DAY_NIGHT_DURATION_SEC) % 1;
      }
      computeDayNightState(game.dayTime, dayNight);
      const isOutdoorZone = ZONES[game.zone].fogType !== 'exp2';
      if (isOutdoorZone) {
        dynamicSky.group.visible = true;
        desertMotes.visible = perfCfg.ambientParticlesEnabled;
        if (desertMotes.visible && frameCounter % 2 === 0) {
          const stepDt = dt * 2;
          const dArr = desertMoteGeo.attributes.position.array as Float32Array;
          const basePx = camera.position.x;
          const basePz = camera.position.z;
          const windX = stepDt * 2.4;
          const windZ = stepDt * 1.1;
          for (let i = 0; i < desertMoteCount; i++) {
            const o = i * 3;
            let mx = dArr[o] + windX;
            let my = dArr[o + 1] + Math.sin(elapsed * 0.9 + i) * stepDt * 0.28;
            let mz = dArr[o + 2] + windZ;
            if (mx - basePx > 22) mx -= 44;
            else if (mx - basePx < -22) mx += 44;
            if (mz - basePz > 22) mz -= 44;
            else if (mz - basePz < -22) mz += 44;
            if (my > 9.0) my = 0.5;
            else if (my < 0.3) my = 8.5;
            dArr[o] = mx;
            dArr[o + 1] = my;
            dArr[o + 2] = mz;
          }
          desertMoteGeo.attributes.position.needsUpdate = true;
        }
        xbox360Rig.applyOutdoorRig(
          dayNight,
          hemiLight,
          fillLight,
          keySun,
          renderer,
          camera,
          elapsed,
          xbox360LightingRef.current,
          isTouchHardware || perfCfg.tier === 'performance' || perfCfg.tier === 'eco'
        );
        if (scene.background instanceof THREE.Color) {
          scene.background.copy(dayNight.fogColor);
        }
        if (scene.fog instanceof THREE.Fog) {
          const zDef = ZONES[game.zone];
          // Blend daylight haze subtly toward soft terracotta rust to unite sky & deep rust canyon dunes
          scene.fog.color.copy(dayNight.fogColor);
          if (dayNight.nightFactor < 0.85) {
            scene.fog.color.lerp(_sandHazeTint, (1 - dayNight.nightFactor) * 0.24);
            if (scene.background instanceof THREE.Color) {
              scene.background.copy(scene.fog.color);
            }
          }
          scene.fog.near = (zDef.fogNear ?? 28) * dayNight.fogNearScale;
          scene.fog.far = (zDef.fogFar ?? 132) * dayNight.fogFarScale;
        }
        // Keep rust canyon sand shader uniforms & living desert FX synced
        spaceportSandMaterial.update(elapsed, dayNight.keyLightDir, dayNight.nightFactor, activeSandQuality);
        jundlandData.sandMaterial.update(elapsed, dayNight.keyLightDir, dayNight.nightFactor, activeSandQuality);
        mosEspaData.sandMaterial.update(elapsed, dayNight.keyLightDir, dayNight.nightFactor, activeSandQuality);
        jundlandDesertFX.update(
          dt,
          elapsed,
          camera.position,
          scene.fog instanceof THREE.Fog ? scene.fog.color : dayNight.fogColor,
          dayNight.nightFactor,
          activeSandQuality,
          game.zone === 'jundland'
        );
        spaceportDesertFX.update(
          dt,
          elapsed,
          camera.position,
          scene.fog instanceof THREE.Fog ? scene.fog.color : dayNight.fogColor,
          dayNight.nightFactor,
          activeSandQuality,
          game.zone === 'spaceport'
        );
        // Texel-snapped shadow camera tracking player eliminates shadow crawling/shimmering
        const snapX = Math.round(game.px / activeTexelWorldSize) * activeTexelWorldSize;
        const snapZ = Math.round(game.pz / activeTexelWorldSize) * activeTexelWorldSize;
        keySun.target.position.set(snapX, 0, snapZ);
        keySun.position.set(
          snapX + dayNight.keyLightDir.x * 72,
          Math.max(12, dayNight.keyLightDir.y * 72),
          snapZ + dayNight.keyLightDir.z * 72
        );
        // Modulate outdoor practical lights (subtle by day, rich & glowing at dusk/night)
        const pBoost = dayNight.practicalBoost;
        for (let i = 0; i < outdoorPracticalLights.length; i++) {
          const entry = outdoorPracticalLights[i];
          entry.light.intensity = entry.baseIntensity * pBoost;
        }
      } else {
        desertMotes.visible = false;
        xbox360Rig.applyIndoorRig(
          game.zone,
          hemiLight,
          fillLight,
          keySun,
          renderer,
          elapsed,
          xbox360LightingRef.current
        );
      }

      // Ambient animations & NPC head tracking
      fanBlades.rotation.y += dt * 3.4;
      holoPyramid.rotation.y += dt * 1.4;
      holoPyramid.position.y = 1.75 + Math.sin(elapsed * 2.5) * 0.08;
      vaporatorVanes.forEach((v, idx) => {
        v.rotation.y += dt * (1.8 + idx * 0.25);
      });
      barLanternLight.intensity = 17 + Math.sin(elapsed * 7.2) * 1.4;
      lanternHalo.scale.setScalar(2.5 + Math.sin(elapsed * 6.5) * 0.18);
      shuttleThrusterLight.intensity = (14 + Math.sin(elapsed * 12) * 2.0) * (isOutdoorZone ? Math.max(0.45, dayNight.practicalBoost) : 1);

      if (game.zone === 'cantina') {
        const cArr = cantinaMoteGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < cantinaMoteCount; i++) {
          cArr[i * 3 + 1] += dt * 0.18;
          cArr[i * 3] += Math.sin(elapsed * 0.8 + i) * dt * 0.08;
          if (cArr[i * 3 + 1] > 5.0) cArr[i * 3 + 1] = 0.6;
        }
        cantinaMoteGeo.attributes.position.needsUpdate = true;

        const lookHead = (headObj: THREE.Group, npcX: number, npcZ: number, baseYaw: number, idleRate: number) => {
          const dx = game.px - npcX;
          const dz = game.pz - npcZ;
          const dist = Math.hypot(dx, dz);
          let targetY = Math.sin(elapsed * idleRate) * 0.32;
          if (dist < 6.5) {
            let rel = Math.atan2(dx, dz) - baseYaw;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            targetY = THREE.MathUtils.clamp(rel, -0.75, 0.75);
          }
          headObj.rotation.y += (targetY - headObj.rotation.y) * Math.min(1, dt * 5);
        };
        lookHead(bartenderRig.head, NPCS.bartender_droid.pos[0], NPCS.bartender_droid.pos[2], NPCS.bartender_droid.yaw, 0.9);
        lookHead(hunterRig.head, NPCS.hooded_hunter.pos[0], NPCS.hooded_hunter.pos[2], NPCS.hooded_hunter.yaw, 0.55);
        hunterRig.head.rotation.x = Math.sin(elapsed * 1.4) * 0.04;

        const animateCitizenStride = (c: CitizenActor, amp: number) => {
          const ph = c.angle * 5.2;
          c.leftLeg.rotation.x = -Math.sin(ph) * amp;
          c.rightLeg.rotation.x = Math.sin(ph) * amp;
          // Right-hand rule: +rx bends shin backward toward -Z; -rx bends elbow forward toward +Z
          if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * (amp * 1.65);
          if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * (amp * 1.65);
          c.leftArm.rotation.x = Math.sin(ph) * (amp * 0.72);
          if (c.leftForearm) c.leftForearm.rotation.x = -0.32 - Math.max(0, -Math.sin(ph)) * 0.24;
          if (!c.hasParasol) {
            c.rightArm.rotation.x = -Math.sin(ph) * (amp * 0.72);
            if (c.rightForearm) c.rightForearm.rotation.x = -0.32 - Math.max(0, Math.sin(ph)) * 0.24;
          }
          if (c.torso) {
            c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.032;
            c.torso.rotation.y = Math.sin(ph) * 0.08;
            c.torso.rotation.z = Math.sin(ph) * 0.03;
            c.torso.rotation.x = 0.05;
          }
          if (c.coatTail) {
            c.coatTail.rotation.x = 0.14 + Math.sin(ph * 2 - 0.5) * 0.06;
          }
        };

        for (const c of cantinaCitizens) {
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            const yaw = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = yaw;
            animateCitizenStride(c, 0.42);
          } else {
            c.head.rotation.y = Math.sin(elapsed * 0.7 + c.homeX) * 0.28;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        }
      } else if (game.zone === 'spaceport') {

        const mdx = game.px - NPCS.dock_mechanic.pos[0];
        const mdz = game.pz - NPCS.dock_mechanic.pos[2];
        const mDist = Math.hypot(mdx, mdz);
        let mTargetY = Math.sin(elapsed * 0.8) * 0.28;
        if (mDist < 6.5) {
          let rel = Math.atan2(mdx, mdz) - NPCS.dock_mechanic.yaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          mTargetY = THREE.MathUtils.clamp(rel, -0.75, 0.75);
        }
        mechRig.head.rotation.y += (mTargetY - mechRig.head.rotation.y) * Math.min(1, dt * 5);

        for (const sk of skySkiffs) {
          sk.group.position.x += dt * sk.speed * sk.dir;
          sk.group.position.y = sk.baseY + Math.sin(elapsed * 0.9 + sk.baseZ) * 0.55;
          sk.group.rotation.z = Math.sin(elapsed * 0.7 + sk.baseZ) * 0.08;
          if (sk.dir > 0 && sk.group.position.x > 105) sk.group.position.x = -105;
          if (sk.dir < 0 && sk.group.position.x < -105) sk.group.position.x = 105;
          animateAircraftLights(sk.group, elapsed, sk.baseZ * 0.1);
        }

        const animateOutdoorCitizen = (c: CitizenActor, amp: number, idleRate: number) => {
          const distToCam = Math.hypot(c.group.position.x - game.px, c.group.position.z - game.pz);
          const show = c.group.visible ? distToCam <= 62 : distToCam <= 54;
          if (c.group.visible !== show) c.group.visible = show;
          if (!show) return;

          if (c.waypoints && c.waypoints.length >= 2) {
            if ((c.pauseTimer ?? 0) > 0) {
              c.pauseTimer = (c.pauseTimer ?? 0) - dt;
              c.head.rotation.y = Math.sin(elapsed * 1.15 + (c.idlePhase ?? 0)) * 0.42;
              c.leftLeg.rotation.x *= 0.82;
              c.rightLeg.rotation.x *= 0.82;
              if (c.leftShin) c.leftShin.rotation.x *= 0.82;
              if (c.rightShin) c.rightShin.rotation.x *= 0.82;
              c.leftArm.rotation.x *= 0.82;
              if (!c.hasParasol) c.rightArm.rotation.x *= 0.82;
              if (c.torso) {
                c.torso.position.y = 0.88 + Math.sin(elapsed * 2.0 + (c.idlePhase ?? 0)) * 0.012;
                c.torso.rotation.x = 0;
              }
              return;
            }
            const idx = c.wpIndex ?? 0;
            const target = c.waypoints[idx];
            const dx = target[0] - c.group.position.x;
            const dz = target[1] - c.group.position.z;
            const d = Math.hypot(dx, dz);
            if (d < 0.45) {
              c.wpIndex = (idx + 1) % c.waypoints.length;
              c.pauseTimer = 0.9 + ((idx + (c.idlePhase ?? 0)) % 3) * 0.7;
              return;
            }
            const step = Math.min(d, c.speed * dt);
            const nx = c.group.position.x + (dx / d) * step;
            const nz = c.group.position.z + (dz / d) * step;
            c.group.position.set(nx, 0, nz);
            const targetYaw = Math.atan2(dx, dz);
            let dyaw = targetYaw - c.group.rotation.y;
            while (dyaw > Math.PI) dyaw -= Math.PI * 2;
            while (dyaw < -Math.PI) dyaw += Math.PI * 2;
            c.group.rotation.y += dyaw * Math.min(1, dt * 6);
            c.stridePhase = (c.stridePhase ?? 0) + dt * c.speed * 4.4;
            const ph = c.stridePhase;
            c.leftLeg.rotation.x = -Math.sin(ph) * amp;
            c.rightLeg.rotation.x = Math.sin(ph) * amp;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * (amp * 1.45);
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * (amp * 1.45);
            c.leftArm.rotation.x = Math.sin(ph) * (amp * 0.65);
            if (!c.hasParasol) c.rightArm.rotation.x = -Math.sin(ph) * (amp * 0.65);
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.028;
              c.torso.rotation.x = 0.04;
            }
            c.head.rotation.y = Math.sin(elapsed * 0.8 + (c.idlePhase ?? 0)) * 0.14;
            return;
          }

          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            const yaw = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = yaw;
            const ph = c.angle * 5.2;
            c.leftLeg.rotation.x = -Math.sin(ph) * amp;
            c.rightLeg.rotation.x = Math.sin(ph) * amp;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * (amp * 1.65);
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * (amp * 1.65);
            c.leftArm.rotation.x = Math.sin(ph) * (amp * 0.72);
            if (c.leftForearm) c.leftForearm.rotation.x = -0.32 - Math.max(0, -Math.sin(ph)) * 0.24;
            if (!c.hasParasol) {
              c.rightArm.rotation.x = -Math.sin(ph) * (amp * 0.72);
              if (c.rightForearm) c.rightForearm.rotation.x = -0.32 - Math.max(0, Math.sin(ph)) * 0.24;
            }
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.032;
              c.torso.rotation.y = Math.sin(ph) * 0.08;
              c.torso.rotation.z = Math.sin(ph) * 0.03;
              c.torso.rotation.x = 0.05;
            }
            if (c.coatTail) {
              c.coatTail.rotation.x = 0.14 + Math.sin(ph * 2 - 0.5) * 0.06;
            }
          } else {
            c.head.rotation.y = Math.sin(elapsed * idleRate + c.homeX) * 0.26;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        };

        for (const c of spaceCitizens) {
          animateOutdoorCitizen(c, 0.44, 0.7);
        }

        // Expanded Mos Eisley Ambient Motion: Banking Freighters, Cranes, Steam, Dust Devils, Flicker Signs & Sparks
        const det = eisleyExpansion.details;
        if (det.trafficShips.length > 0) {
          if (citySkyState.activeIdx < 0) {
            citySkyState.cooldown -= dt;
            if (citySkyState.cooldown <= 0) {
              const idx = citySkyState.nextIdx % det.trafficShips.length;
              citySkyState.nextIdx = (idx + 1) % det.trafficShips.length;
              citySkyState.activeIdx = idx;
              citySkyState.t = 0;
              // Wide straight horizon-to-horizon heading slightly offset from overhead
              const heading = Math.random() * Math.PI * 2;
              const perpX = -Math.sin(heading);
              const perpZ = Math.cos(heading);
              const lateral = (Math.random() < 0.5 ? -1 : 1) * (24 + Math.random() * 34);
              const halfSpan = 155;
              const cx = game.px * 0.35 + perpX * lateral;
              const cz = game.pz * 0.35 + 22 + perpZ * lateral;
              citySkyState.startX = cx - Math.cos(heading) * halfSpan;
              citySkyState.startZ = cz - Math.sin(heading) * halfSpan;
              citySkyState.endX = cx + Math.cos(heading) * halfSpan;
              citySkyState.endZ = cz + Math.sin(heading) * halfSpan;
              citySkyState.alt = idx === 0 ? 44 : idx === 1 ? 38 : 32;
              citySkyState.duration = idx === 2 ? 15 + Math.random() * 4 : 21 + Math.random() * 5;
              citySkyState.bank = (Math.random() - 0.5) * 0.14;
              const sh = det.trafficShips[idx];
              sh.group.visible = true;
              sh.group.rotation.y = Math.atan2(
                citySkyState.endX - citySkyState.startX,
                citySkyState.endZ - citySkyState.startZ
              );
            }
          } else {
            const sh = det.trafficShips[citySkyState.activeIdx];
            citySkyState.t += dt / citySkyState.duration;
            if (citySkyState.t >= 1) {
              sh.group.visible = false;
              citySkyState.activeIdx = -1;
              citySkyState.cooldown = 32 + Math.random() * 20;
            } else {
              const p = citySkyState.t;
              const sx = THREE.MathUtils.lerp(citySkyState.startX, citySkyState.endX, p);
              const sz = THREE.MathUtils.lerp(citySkyState.startZ, citySkyState.endZ, p);
              const sy = citySkyState.alt + Math.sin(elapsed * 0.55) * 1.1;
              sh.group.position.set(sx, sy, sz);
              sh.group.rotation.z = citySkyState.bank + Math.sin(elapsed * 0.7) * 0.035;
              animateAircraftLights(sh.group, elapsed, citySkyState.activeIdx * 1.7);
            }
          }
        }
        for (const cr of det.cranes) {
          cr.boom.rotation.y = cr.baseYaw + Math.sin(elapsed * cr.speed + cr.phase) * cr.sweepAmp;
        }
        for (const dd of det.dustDevils) {
          const a = elapsed * dd.speed + dd.phase;
          dd.group.position.set(dd.homeX + Math.cos(a) * dd.orbitR, 0, dd.homeZ + Math.sin(a) * dd.orbitR);
          dd.cones.forEach((cone, idx) => {
            cone.rotation.y += dt * (2.6 + idx * 0.8);
          });
        }
        for (const sv of det.steamVents) {
          const dSv = Math.hypot(sv.originX - game.px, sv.originZ - game.pz);
          const showSv = sv.puffs[0]?.mesh.visible ? dSv <= 62 : dSv <= 54;
          for (const pf of sv.puffs) {
            if (pf.mesh.visible !== showSv) pf.mesh.visible = showSv;
            if (!showSv) continue;
            const p = (elapsed * pf.speed + pf.offset) % 1;
            pf.mesh.position.set(
              sv.originX + Math.sin(elapsed * 1.4 + pf.offset * 6) * (0.18 + p * 0.65),
              sv.originY + p * 3.6,
              sv.originZ + p * 0.45
            );
            const sc = pf.baseR * (0.65 + p * 1.45);
            pf.mesh.scale.setScalar(sc);
          }
        }
        for (const fs of det.flickerSigns) {
          const wave = 0.88 + 0.14 * Math.sin(elapsed * fs.rate + fs.phase);
          const glitch = fs.glitchy && Math.sin(elapsed * 19.3 + fs.phase * 5) > 0.94 ? 0.3 : 1.0;
          fs.mat.emissiveIntensity = fs.baseIntensity * wave * glitch;
        }
        for (const em of det.sparkEmitters) {
          em.timer -= dt;
          if (em.timer <= 0) {
            em.timer = em.interval + Math.random() * 1.4;
            if (Math.hypot(em.points.x - game.px, em.points.z - game.pz) < 38) {
              spawnSparks(em.points, em.color, 5);
            }
          }
        }

        // Periodic chunk/sector visibility culling for smooth desktop & mobile framerate
        game.sectorCullTimer -= dt;
        if (game.sectorCullTimer <= 0) {
          game.sectorCullTimer = 0.25;
          det.updateSectorCulling(camera.position.x, camera.position.z, 38);
        }

        // District discovery, non-intrusive banner & spatial Web Audio
        const curDistrict = resolveMosEisleyDistrict(game.px, game.pz, game.py);
        if (curDistrict.id !== game.lastDistrictId) {
          game.lastDistrictId = curDistrict.id;
          game.districtBanner = { name: curDistrict.name, subtitle: curDistrict.subtitle };
          game.districtBannerTimer = 3.2;
          if (!game.discoveredDistricts.includes(curDistrict.id)) {
            game.discoveredDistricts.push(curDistrict.id);
          }
          game.forceHudFlush = true;
        }
        if (game.districtBannerTimer > 0) {
          game.districtBannerTimer -= dt;
          if (game.districtBannerTimer <= 0) {
            game.districtBanner = null;
            game.forceHudFlush = true;
          }
        }
        audio.updateDistrictAudio('spaceport', game.px, game.pz, game.py, dt);
        game.metalClankTimer -= dt;
        if (game.metalClankTimer <= 0) {
          game.metalClankTimer = 2.6 + Math.random() * 3.8;
          const dBay = Math.min(
            Math.hypot(game.px - 26, game.pz + 10),
            Math.hypot(game.px - 66, game.pz - 4),
            Math.hypot(game.px - 72, game.pz - 66),
            Math.hypot(game.px - 13, game.pz - 44.8)
          );
          if (dBay < 28) {
            audio.playMetalClank(THREE.MathUtils.clamp(1 - dBay / 28, 0.15, 0.85));
          }
        }
        eisleyExpansion.expansion2.update(dt, elapsed, game.px, game.pz);
        game.flybyTimer -= dt;
        if (game.flybyTimer <= 0) {
          game.flybyTimer = 14 + Math.random() * 12;
          audio.playFlybyWhoosh(0.42);
        }
        game.scrapChirpTimer -= dt;
        if (game.scrapChirpTimer <= 0) {
          game.scrapChirpTimer = 5.5 + Math.random() * 5.0;
          const dScrap = Math.min(
            Math.hypot(game.px + 60, game.pz - 18),
            Math.hypot(game.px - 52, game.pz - 6)
          );
          if (dScrap < 22) {
            audio.playDroidBeep(THREE.MathUtils.clamp(1 - dScrap / 22, 0.12, 0.5), false);
          }
        }
      } else if (game.zone === 'jundland') {
        jundlandData.vaporatorVanes.forEach((v, idx) => {
          v.rotation.y += dt * (1.7 + idx * 0.3);
        });
        for (const lm of JUNDLAND_LANDMARKS) {
          if (!game.discoveredJundlandLandmarks.includes(lm.id)) {
            if (Math.hypot(game.px - lm.x, game.pz - lm.z) <= lm.radius) {
              game.discoveredJundlandLandmarks.push(lm.id);
              game.credits += 35;
              audio.playQuestFanfare();
              showToast(`Discovered ${lm.name} — ${lm.subtitle} (+35 CR)`, 3.2);
              game.forceHudFlush = true;
            }
          }
        }
        game.sectorCullTimer -= dt;
        if (game.sectorCullTimer <= 0) {
          game.sectorCullTimer = 0.25;
          for (const c of jundlandData.crates) {
            if (c.looted) continue;
            const d = Math.hypot(c.x - game.px, c.z - game.pz);
            const show = c.mesh.visible ? d <= 125 : d <= 112;
            if (c.mesh.visible !== show) c.mesh.visible = show;
          }
          for (const e of jundlandData.enemies) {
            if (!e.alive) continue;
            const d = Math.hypot(e.x - game.px, e.z - game.pz);
            const meta = enemySyncMeta.get(e.id);
            const isEngaged = Boolean(meta?.aggroTargetName) || engagedEnemies.has(e);
            const show = isEngaged || (e.rig.group.visible ? d <= 125 : d <= 112);
            if (e.rig.group.visible !== show) e.rig.group.visible = show;
          }
        }
        if (jundlandData.skySkiffs.length > 0) {
          const sk = jundlandData.skySkiffs[0];
          if (!jundlandSkyState.active) {
            jundlandSkyState.cooldown -= dt;
            if (jundlandSkyState.cooldown <= 0) {
              jundlandSkyState.active = true;
              jundlandSkyState.t = 0;
              jundlandSkyState.dir = Math.random() < 0.5 ? 1 : -1;
              jundlandSkyState.z = -30 - Math.random() * 28;
              jundlandSkyState.alt = 24 + Math.random() * 10;
              jundlandSkyState.duration = 16 + Math.random() * 5;
              sk.group.visible = true;
              sk.group.rotation.y = jundlandSkyState.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
            }
          } else {
            jundlandSkyState.t += dt / jundlandSkyState.duration;
            if (jundlandSkyState.t >= 1) {
              sk.group.visible = false;
              jundlandSkyState.active = false;
              jundlandSkyState.cooldown = 40 + Math.random() * 25;
            } else {
              const spanX = THREE.MathUtils.lerp(-155, 155, jundlandSkyState.t) * jundlandSkyState.dir;
              sk.group.position.set(spanX, jundlandSkyState.alt + Math.sin(elapsed * 0.8) * 0.65, jundlandSkyState.z);
              sk.group.rotation.z = Math.sin(elapsed * 0.65) * 0.07;
              animateAircraftLights(sk.group, elapsed, 0.4);
            }
          }
        }
        eisleyExpansion.radarDish.rotation.y += dt * 0.55;

        // Animated Great Pit of Carkoon Tentacles, Snap-Beaks & Maw Light
        const dPitVisual = Math.hypot(game.px - CARKOON_PIT_POS.x, game.pz - CARKOON_PIT_POS.z);
        if (dPitVisual < 115) {
          const sarlacc = jundlandData.sarlaccRig;
          sarlacc.mawLight.intensity = 5.5 + Math.sin(elapsed * 3.8) * 2.2;
          sarlacc.tentacles.forEach((t, idx) => {
            const p = elapsed * (1.85 + (idx % 3) * 0.28) + t.phase;
            t.base.rotation.y = t.baseYaw + Math.sin(p * 0.5) * 0.14;
            t.base.rotation.z = Math.sin(p) * 0.22;
            t.base.rotation.x = Math.cos(p * 0.8 + idx) * 0.2;
            t.mid.rotation.x = 0.25 + Math.sin(p * 1.25 + 0.8) * 0.28;
            t.tip.rotation.x = 0.32 + Math.cos(p * 1.6 + 1.4) * 0.34;
          });
          sarlacc.beaks.forEach((beak, idx) => {
            const snap = Math.max(0, Math.sin(elapsed * 2.4 + idx * 1.05));
            beak.rotation.x = 0.22 + snap * 0.36;
          });
        }

        // Carkoon Strongbox Beacon Visibility & Hover Spin
        const strongboxActive = game.carkoonBountyStage === 1;
        jundlandData.carkoonStrongbox.group.visible = strongboxActive;
        if (strongboxActive) {
          const skiffmasterAlive = Boolean(
            jundlandData.enemies.find((e) => e.id === 'carkoon_skiffmaster')?.alive
          );
          const unlocked = game.skiffmasterDefeatedForBounty || !skiffmasterAlive;
          const beaconMat = jundlandData.carkoonStrongbox.beaconPillar.material as THREE.MeshBasicMaterial;
          beaconMat.opacity = unlocked
            ? 0.42 + Math.sin(elapsed * 4.5) * 0.18
            : 0.14;
          beaconMat.color.setHex(unlocked ? 0xfbbf24 : 0x94a3b8);
          jundlandData.carkoonStrongbox.light.intensity = unlocked ? 6.5 : 2.5;
        }

        // Canyon Time Trial Holo-Pylon Marker Bob
        jundlandData.timeTrialRig.pylonLight.intensity = 4.6 + Math.sin(elapsed * 3.4) * 1.2;

        // Monumental Jabba's Palace Tilted Great Blast Door & TT-8L Gatekeeper Eye
        const dPalaceDoor = Math.hypot(game.px - JABBA_PALACE_DOOR_POS.x, game.pz - JABBA_PALACE_DOOR_POS.z);
        if (dPalaceDoor < 75) {
          jundlandData.jabbaDoorRig.doorPivot.rotation.x = -0.34 + Math.sin(elapsed * 0.7) * 0.032;
          jundlandData.jabbaDoorRig.eyeGroup.rotation.y = Math.sin(elapsed * 1.35) * 0.42;
          jundlandData.jabbaDoorRig.doorLight.intensity = 8.5 + Math.sin(elapsed * 4.2) * 1.6;
        }
      } else if (game.zone === 'jabbas_palace') {
        // Jabba breathing & tail sway + Salacious B. Crumb cackle bounce
        palaceData.jabbaBodyGroup.position.y = PALACE_JABBA_NPC_POS.y + Math.sin(elapsed * 1.3) * 0.035;
        palaceData.jabbaTail.rotation.y = Math.sin(elapsed * 1.1) * 0.16;
        palaceData.crumbGroup.position.y = 1.0 + Math.abs(Math.sin(elapsed * 3.6)) * 0.11;
        palaceData.crumbGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.35;

        // Max Rebo Band Stage Groove
        palaceData.maxReboGroup.rotation.z = Math.sin(elapsed * 4.8) * 0.05;
        palaceData.maxReboGroup.position.y = 0.55 + Math.abs(Math.sin(elapsed * 4.8)) * 0.04;
        palaceData.sySnootlesGroup.rotation.z = Math.sin(elapsed * 3.5 + 1.0) * 0.09;
        palaceData.sySnootlesGroup.rotation.y = Math.PI * 0.4 + Math.sin(elapsed * 1.8) * 0.22;
        palaceData.droopyGroup.rotation.z = Math.sin(elapsed * 3.2 + 2.1) * 0.06;

        // EV-9D9 Dungeon Torture Rack Sway & Gonk Power Droid Waddle
        palaceData.tortureRackGroup.rotation.z = Math.sin(elapsed * 1.45) * 0.09;
        palaceData.gonkGroup.rotation.z = Math.sin(elapsed * 4.0) * 0.06;
        palaceData.gonkGroup.position.y = Math.abs(Math.sin(elapsed * 4.0)) * 0.035;

        // B'omarr Brain-Jar Spider Walkers Patrol
        palaceData.bomarrWalkers.forEach((bw) => {
          const ping = 0.5 + 0.5 * Math.sin(elapsed * (bw.speed * 0.18) + bw.phase);
          const wx = THREE.MathUtils.lerp(bw.startX, bw.endX, ping);
          const wz = THREE.MathUtils.lerp(bw.startZ, bw.endZ, ping);
          bw.group.position.set(wx, 0, wz);
          const dir = Math.cos(elapsed * (bw.speed * 0.18) + bw.phase) >= 0 ? 1 : -1;
          bw.group.rotation.y = Math.atan2((bw.endX - bw.startX) * dir, (bw.endZ - bw.startZ) * dir);
          bw.brainMesh.position.y = 1.44 + Math.sin(elapsed * 3.2 + bw.phase) * 0.03;
          bw.legs.forEach((leg, li) => {
            leg.rotation.x = Math.sin(elapsed * 7.5 + bw.phase + li * Math.PI * 0.5) * 0.28;
          });
        });

        palaceData.torchLights.forEach((tl, idx) => {
          tl.intensity = 6.2 + Math.sin(elapsed * 7.2 + idx * 1.7) * 1.4;
        });

        // Underground Rancor Pit Floor Grate Drop & Bull Rancor Boss Combat
        if (game.palacePitCooldown > 0) game.palacePitCooldown = Math.max(0, game.palacePitCooldown - dt);
        if (
          !game.paused &&
          !game.downed &&
          game.py >= -2.0 &&
          game.palacePitCooldown <= 0 &&
          Math.hypot(game.px - PALACE_PIT_GRATE_POS.x, game.pz - PALACE_PIT_GRATE_POS.z) < 2.25
        ) {
          game.px = 0;
          game.pz = 4.5;
          game.py = -11.0;
          game.playerYaw = Math.PI;
          game.camYaw = 0;
          game.palacePitCooldown = 3.0;
          game.snapCamera = true;
          audio.playDoorTransition();
          audio.playRancorRoar();
          showToast('Floor Grate Collapsed! You fell into the Rancor Pit!', 3.2);
        }

        // Spiked Cavern Gate Crush Trap Animation & Damage
        if (rancorState.gateCooldown > 0) {
          rancorState.gateCooldown = Math.max(0, rancorState.gateCooldown - dt);
        }
        const gateReady = rancorState.gateCooldown <= 0;
        palaceData.gateSwitchBeaconMat.color.setHex(gateReady ? 0x22c55e : 0xf97316);
        palaceData.gateSwitchLight.color.setHex(gateReady ? 0x22c55e : 0xf97316);

        if (rancorState.gateSlamTimer > 0) {
          rancorState.gateSlamTimer = Math.max(0, rancorState.gateSlamTimer - dt);
          if (rancorState.gateSlamTimer > 1.2) {
            // Fast slam down from -6.6 to -11.0
            const p = (1.6 - rancorState.gateSlamTimer) / 0.4;
            palaceData.pitGateGroup.position.y = THREE.MathUtils.lerp(-6.6, -11.0, THREE.MathUtils.clamp(p, 0, 1));
          } else if (rancorState.gateSlamTimer > 0.7) {
            palaceData.pitGateGroup.position.y = -11.0;
            if (!rancorState.gateHitApplied) {
              rancorState.gateHitApplied = true;
              audio.playGateCrash();
              spawnSparks(new THREE.Vector3(PALACE_GATE_CRUSH_POS.x, -10.4, PALACE_GATE_CRUSH_POS.z), 0xf97316, 16);
              if (
                rancorState.alive &&
                Math.hypot(rancorState.x - PALACE_GATE_CRUSH_POS.x, rancorState.z - PALACE_GATE_CRUSH_POS.z) <= 5.4
              ) {
                rancorState.hp = Math.max(0, rancorState.hp - 380);
                rancorState.stunTimer = 4.5;
                rancorState.hitFlash = 0.25;
                rancorState.slamTelegraphTimer = 0;
                audio.playRancorRoar();
                damageNumberPool.show(_vSparkTmp.set(rancorState.x, -7.2, rancorState.z), '-380', 'crit');
                showToast('SPIKED GATE CRUSH! -380 DMG & Bull Rancor Stunned!', 3.2);
                if (rancorState.hp <= 0) {
                  rancorState.alive = false;
                  rancorState.defeatedEver = true;
                  rancorState.respawnTimer = 45;
                  palaceData.rancorRig.group.visible = false;
                  palaceData.rancorTelegraphRing.visible = false;
                  const winCr = computeDroidCreditReward(320, game.companionDroid);
                  game.credits += winCr;
                  if (!game.inventory.some((i) => i.id === 'rancor_tooth')) {
                    addInventoryItem('rancor_tooth', 1);
                  }
                  audio.playQuestFanfare();
                  showToast(`Bull Rancor Crushed! +${winCr} CR & Fang Trophy! Report to Jabba!`, 4.0);
                  game.forceHudFlush = true;
                }
              } else {
                showToast('Spiked Gate slammed! Lure the Bull Rancor under the North Gate!', 2.4);
              }
            }
          } else {
            // Raise back up smoothly from -11.0 to -6.6
            const p = 1 - rancorState.gateSlamTimer / 0.7;
            palaceData.pitGateGroup.position.y = THREE.MathUtils.lerp(-11.0, -6.6, THREE.MathUtils.clamp(p, 0, 1));
          }
        } else {
          palaceData.pitGateGroup.position.y = -6.6;
        }

        // Bull Rancor Boss AI, Animation & Respawn
        if (!rancorState.alive) {
          rancorState.respawnTimer = Math.max(0, rancorState.respawnTimer - dt);
          if (rancorState.respawnTimer <= 0) {
            rancorState.alive = true;
            rancorState.hp = rancorState.maxHp;
            rancorState.x = 0;
            rancorState.y = -11.0;
            rancorState.z = -9.0;
            rancorState.yaw = 0;
            rancorState.stunTimer = 0;
            rancorState.slamTelegraphTimer = 0;
            palaceData.rancorRig.group.visible = true;
            if (game.py < -3.5) {
              audio.playRancorRoar();
              showToast('A fresh Bull Rancor storms into the cavern!', 3.0);
            }
          }
        } else if (!game.paused) {
          const inPit = game.py < -3.5 && !game.downed;
          if (rancorState.hitFlash > 0) rancorState.hitFlash = Math.max(0, rancorState.hitFlash - dt);
          const flashAmt = rancorState.hitFlash > 0 ? rancorState.hitFlash / 0.2 : 0;
          palaceData.rancorRig.hitFlashMats.forEach((m) => {
            m.emissive.setHex(flashAmt > 0 ? 0xf97316 : 0x000000);
            m.emissiveIntensity = flashAmt * 0.85;
          });

          if (rancorState.stunTimer > 0) {
            rancorState.stunTimer = Math.max(0, rancorState.stunTimer - dt);
            rancorState.moving = false;
            palaceData.rancorTelegraphRing.visible = false;
            palaceData.rancorRig.torso.rotation.x = 0.28 + Math.sin(elapsed * 8) * 0.05;
            palaceData.rancorRig.head.rotation.z = Math.sin(elapsed * 5) * 0.14;
            palaceData.rancorRig.jaw.rotation.x = 0.22;
          } else if (inPit) {
            const dxR = game.px - rancorState.x;
            const dzR = game.pz - rancorState.z;
            const distR = Math.hypot(dxR, dzR);
            const targetYawR = Math.atan2(dxR, dzR);
            let yDiffR = targetYawR - rancorState.yaw;
            while (yDiffR > Math.PI) yDiffR -= Math.PI * 2;
            while (yDiffR < -Math.PI) yDiffR += Math.PI * 2;
            rancorState.yaw += yDiffR * Math.min(1, dt * 4.5);

            if (rancorState.slamTelegraphTimer > 0) {
              rancorState.moving = false;
              rancorState.slamTelegraphTimer -= dt;
              palaceData.rancorTelegraphRing.visible = true;
              palaceData.rancorTelegraphRing.position.set(rancorState.slamX, -10.94, rancorState.slamZ);
              const prog = 1 - Math.max(0, rancorState.slamTelegraphTimer / 1.15);
              palaceData.rancorTelegraphRing.scale.setScalar(0.75 + prog * 0.35);
              palaceData.rancorTelegraphMat.opacity = 0.3 + prog * 0.55;
              palaceData.rancorRig.leftArm.rotation.x = -1.35;
              palaceData.rancorRig.rightArm.rotation.x = -1.35;
              palaceData.rancorRig.jaw.rotation.x = 0.35;
              if (rancorState.slamTelegraphTimer <= 0) {
                palaceData.rancorTelegraphRing.visible = false;
                audio.playExplosion(0.72);
                spawnSparks(new THREE.Vector3(rancorState.slamX, -10.5, rancorState.slamZ), 0xf97316, 14);
                if (Math.hypot(game.px - rancorState.slamX, game.pz - rancorState.slamZ) <= 5.4) {
                  triggerLocalPlayerDamage(rancorState.hp < rancorState.maxHp * 0.5 ? 36 : 28);
                  showToast('Rancor Seismic Slam!', 1.8);
                }
              }
            } else {
              const enraged = rancorState.hp < rancorState.maxHp * 0.5;
              const moveSpd = enraged ? 4.3 : 3.2;
              if (distR > 3.2) {
                rancorState.moving = true;
                rancorState.x = THREE.MathUtils.clamp(rancorState.x + (dxR / distR) * moveSpd * dt, -12.6, 12.6);
                rancorState.z = THREE.MathUtils.clamp(rancorState.z + (dzR / distR) * moveSpd * dt, -13.6, 12.6);
              } else {
                rancorState.moving = false;
              }
              rancorState.attackTimer -= dt;
              if (rancorState.attackTimer <= 0 && distR <= 5.0) {
                if (Math.random() < 0.42) {
                  rancorState.slamTelegraphTimer = 1.15;
                  rancorState.slamX = rancorState.x;
                  rancorState.slamZ = rancorState.z;
                  rancorState.attackTimer = enraged ? 2.4 : 3.2;
                  audio.playRancorRoar();
                } else {
                  rancorState.attackTimer = enraged ? 1.55 : 2.15;
                  audio.playRancorRoar();
                  triggerLocalPlayerDamage(enraged ? 24 : 18);
                }
              }
            }
          } else {
            // Idle patrol in the pit while player watches from the Throne Room above
            rancorState.moving = false;
            rancorState.slamTelegraphTimer = 0;
            palaceData.rancorTelegraphRing.visible = false;
            rancorState.yaw = Math.sin(elapsed * 0.45) * 0.6;
          }

          // Animate Rancor rig limbs & jaw
          palaceData.rancorRig.group.position.set(rancorState.x, rancorState.y, rancorState.z);
          palaceData.rancorRig.group.rotation.y = rancorState.yaw;
          if (rancorState.stunTimer <= 0 && rancorState.slamTelegraphTimer <= 0) {
            if (rancorState.moving) {
              rancorState.stridePhase += dt * 5.2;
              const phR = rancorState.stridePhase;
              palaceData.rancorRig.leftLeg.rotation.x = -Math.sin(phR) * 0.46;
              palaceData.rancorRig.rightLeg.rotation.x = Math.sin(phR) * 0.46;
              palaceData.rancorRig.leftArm.rotation.x = Math.sin(phR) * 0.42 - 0.2;
              palaceData.rancorRig.rightArm.rotation.x = -Math.sin(phR) * 0.42 - 0.2;
              palaceData.rancorRig.torso.position.y = 2.6 + Math.abs(Math.cos(phR)) * 0.14;
              palaceData.rancorRig.torso.rotation.x = 0.08;
            } else {
              palaceData.rancorRig.leftLeg.rotation.x = 0;
              palaceData.rancorRig.rightLeg.rotation.x = 0;
              palaceData.rancorRig.leftArm.rotation.x = Math.sin(elapsed * 1.8) * 0.08 - 0.15;
              palaceData.rancorRig.rightArm.rotation.x = -Math.sin(elapsed * 1.8) * 0.08 - 0.15;
              palaceData.rancorRig.torso.position.y = 2.6 + Math.sin(elapsed * 2.1) * 0.06;
              palaceData.rancorRig.torso.rotation.x = 0;
            }
            palaceData.rancorRig.head.rotation.set(0, Math.sin(elapsed * 1.2) * 0.12, 0);
            palaceData.rancorRig.jaw.rotation.x = 0.08 + Math.max(0, Math.sin(elapsed * 2.6)) * 0.2;
            palaceData.rancorRig.tail.rotation.y = Math.sin(elapsed * 2.0) * 0.22;
          }
        }
      } else if (game.zone === 'player_house') {
        // Animate placed home props (spinning holo-table, flickering fire brazier/lantern)
        for (let i = 0; i < houseAnimatedProps.length; i++) {
          const obj = houseAnimatedProps[i];
          if (obj.name === 'spin_part') {
            obj.rotation.y += dt * 1.1;
          } else if (obj.name === 'flicker_flame') {
            obj.scale.y = 0.88 + Math.sin(elapsed * 9.5 + i * 1.7) * 0.16;
          }
        }
        // Update live translucent free-placement ghost preview
        const ghostId = placingItemIdRef.current;
        if (ghostId && !visitingOwnerIdRef.current) {
          ensureHouseGhostMesh(ghostId);
          const gx = THREE.MathUtils.clamp(
            game.px + Math.sin(game.playerYaw) * 3.1,
            -PLAYER_HOUSE_RADIUS + 1.2,
            PLAYER_HOUSE_RADIUS - 1.2
          );
          const gz = THREE.MathUtils.clamp(
            game.pz + Math.cos(game.playerYaw) * 3.1,
            -PLAYER_HOUSE_RADIUS + 1.2,
            PLAYER_HOUSE_RADIUS - 1.2
          );
          placingPosRef.current = { x: gx, z: gz };
          houseGhostRoot.position.set(gx, 0, gz);
          houseGhostMeshHost.rotation.y = placingYawRef.current;
          houseGhostRoot.visible = true;
          const valid = isHousePlacementValid(
            gx,
            gz,
            ghostId,
            housingRef.current.placedItems,
            placingMovingUidRef.current
          );
          houseGhostRingMat.color.setHex(valid ? 0x22c55e : 0xef4444);
          if (valid !== placingValidRef.current) {
            placingValidRef.current = valid;
            setPlacingValid(valid);
          }
        } else if (houseGhostRoot.visible) {
          houseGhostRoot.visible = false;
        }
      } else if (game.zone === 'casino') {
        for (let i = 0; i < casinoData.holoRings.length; i++) {
          const hr = casinoData.holoRings[i];
          const baseY = casinoData.holoBaseYs[i] ?? 1.7;
          hr.rotation.z += dt * (i % 2 === 0 ? 1.1 : -1.1);
          hr.position.y = baseY + Math.sin(elapsed * 2.2 + i) * 0.08;
        }
        for (let i = 0; i < casinoData.chandelierRings.length; i++) {
          casinoData.chandelierRings[i].rotation.z += dt * (i % 2 === 0 ? 0.35 : -0.28);
        }
        for (let i = 0; i < casinoData.eqBars.length; i++) {
          const eq = casinoData.eqBars[i];
          const wave = 0.5 + 0.5 * Math.sin(elapsed * 1.6 + i * 0.55);
          eq.scale.y = 0.92 + wave * 0.1;
          eq.position.y = 2.95;
          const eqMat = eq.material as THREE.MeshBasicMaterial;
          if (eqMat && 'opacity' in eqMat) {
            eqMat.opacity = 0.55 + wave * 0.35;
          }
        }
        for (let i = 0; i < casinoData.neonPulses.length; i++) {
          const np = casinoData.neonPulses[i];
          const t = 0.5 + 0.5 * Math.sin(elapsed * np.speed + np.phase);
          np.mat.color.copy(np.baseColor).lerp(np.altColor, t * 0.4);
        }
        const pitWarmth = 0.5 + 0.5 * Math.sin(elapsed * 0.5);
        casinoData.pitLight.color.setRGB(
          THREE.MathUtils.lerp(0.91, 1.0, pitWarmth),
          THREE.MathUtils.lerp(0.71, 0.87, pitWarmth),
          THREE.MathUtils.lerp(0.42, 0.65, pitWarmth)
        );
        for (const sm of casinoData.slotMachines) {
          if (sm.leverPivot.rotation.x > 0.01) {
            sm.leverPivot.rotation.x = THREE.MathUtils.lerp(sm.leverPivot.rotation.x, 0, dt * 5);
          }
          if (sm.beaconMat && sm.reelsSpinning) {
            sm.beaconMat.color.setHex(Math.floor(elapsed * 10) % 2 === 0 ? 0xf2d38a : 0xfff3db);
          }
          if (sm.reelsSpinning) {
            sm.spinTimer -= dt;
            for (let i = 0; i < 3; i++) {
              sm.reelAngles[i] += dt * sm.reelSpeeds[i];
              sm.reels[i].rotation.x = sm.reelAngles[i];
            }
            if (sm.spinTimer <= 0) {
              sm.reelsSpinning = false;
              const slice = (Math.PI * 2) / 8;
              for (let i = 0; i < 3; i++) {
                sm.reels[i].rotation.x = sm.resultIndices[i] * slice;
              }
              if (sm.beaconMat) sm.beaconMat.color.setHex(0xc9a35a);
              const [r1, r2, r3] = sm.resultIndices;
              let payout = 0;
              let msg = '';
              if (r1 === r2 && r2 === r3) {
                payout = sm.cost * 25;
                msg = `JACKPOT! 3x Matching Symbols! Won ${payout} CR!`;
                audio.playQuestFanfare();
                casinoData.slotJackpotLight.position.set(sm.pos.x, sm.pos.y + 2.1, sm.pos.z + 0.5);
                casinoData.slotJackpotLight.intensity = 32;
                _vSparkTmp.set(sm.pos.x, sm.pos.y + 0.8, sm.pos.z + 0.4);
                spawnSparks(_vSparkTmp, 0xe8c87e, 14);
              } else if (r1 === r2 || r2 === r3 || r1 === r3) {
                payout = Math.floor(sm.cost * 3.5);
                msg = `Match! Won ${payout} CR!`;
                audio.playBlip(980);
                casinoData.slotJackpotLight.position.set(sm.pos.x, sm.pos.y + 2.1, sm.pos.z + 0.5);
                casinoData.slotJackpotLight.intensity = 16;
                _vSparkTmp.set(sm.pos.x, sm.pos.y + 0.8, sm.pos.z + 0.4);
                spawnSparks(_vSparkTmp, 0x3ea893, 8);
              } else if (r1 === 6 || r2 === 6 || r3 === 6) {
                payout = Math.floor(sm.cost * 2.0);
                msg = `Sylop Wild Bonus! Won ${payout} CR!`;
                audio.playBlip(780);
              } else {
                msg = 'No match. Better luck next spin!';
                audio.playBlip(210);
              }
              if (payout > 0) {
                game.credits += payout;
                setHud((prev) => ({ ...prev, credits: game.credits }));
              }
              showToast(msg, 2.8);
            }
          }
        }
        if (casinoData.slotJackpotLight.intensity > 0.05) {
          casinoData.slotJackpotLight.intensity = THREE.MathUtils.lerp(
            casinoData.slotJackpotLight.intensity,
            0,
            dt * 2.5
          );
        } else {
          casinoData.slotJackpotLight.intensity = 0;
        }
        for (let ci = 0; ci < casinoData.citizens.length; ci++) {
          const c = casinoData.citizens[ci];
          const baseY = casinoData.citizenBaseY[ci] ?? 0;
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            c.group.position.set(nx, baseY, nz);
            c.group.rotation.y = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            const ph = c.angle * 5.0;
            c.leftLeg.rotation.x = -Math.sin(ph) * 0.38;
            c.rightLeg.rotation.x = Math.sin(ph) * 0.38;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * 0.65;
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.65;
            c.leftArm.rotation.x = Math.sin(ph) * 0.28;
            if (c.leftForearm) c.leftForearm.rotation.x = -0.3;
            if (!c.hasParasol) {
              c.rightArm.rotation.x = -Math.sin(ph) * 0.28;
              if (c.rightForearm) c.rightForearm.rotation.x = -0.3;
            }
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.028;
              c.torso.rotation.y = Math.sin(ph) * 0.07;
            }
            if (c.coatTail) c.coatTail.rotation.x = 0.12 + Math.sin(ph * 2) * 0.05;
          } else {
            c.head.rotation.y = Math.sin(elapsed * 0.9 + c.homeX) * 0.25;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        }
      } else if (game.zone === 'mos_espa') {
        for (const c of mosEspaData.citizens) {
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            const yaw = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = yaw;
            const ph = c.angle * 5.0;
            c.leftLeg.rotation.x = -Math.sin(ph) * 0.4;
            c.rightLeg.rotation.x = Math.sin(ph) * 0.4;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * 0.68;
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.68;
            c.leftArm.rotation.x = Math.sin(ph) * 0.3;
            if (c.leftForearm) c.leftForearm.rotation.x = -0.3;
            if (!c.hasParasol) {
              c.rightArm.rotation.x = -Math.sin(ph) * 0.3;
              if (c.rightForearm) c.rightForearm.rotation.x = -0.3;
            }
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.03;
              c.torso.rotation.y = Math.sin(ph) * 0.07;
            }
            if (c.coatTail) c.coatTail.rotation.x = 0.12 + Math.sin(ph * 2) * 0.05;
          } else {
            c.head.rotation.y = Math.sin(elapsed * 0.8 + c.homeX) * 0.25;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        }
      }

      // Animate Star Wars Droids, Aliens & Proximity Ambient Voices for active zone (distance-culled in city)
      for (const d of zoneDroids[game.zone]) {
        if (game.zone === 'spaceport') {
          const dd = Math.hypot(d.group.position.x - game.px, d.group.position.z - game.pz);
          const show = d.group.visible ? dd <= 60 : dd <= 52;
          if (d.group.visible !== show) d.group.visible = show;
          if (!show) continue;
        }
        d.phase += dt;
        if (d.kind === 'astromech_blue' || d.kind === 'astromech_red' || d.kind === 'astromech_ochre') {
          if (d.head) d.head.rotation.y = Math.sin(elapsed * 0.85 + d.phase) * 0.85;
          if (d.blinkMat) {
            const on = Math.sin(elapsed * 4.5 + d.phase) > 0;
            d.blinkMat.color.setHex(on ? (d.kind === 'astromech_red' ? 0xfbbf24 : 0xef4444) : 0x3b0d0d);
          }
        } else if (d.kind === 'protocol_gold' || d.kind === 'protocol_silver') {
          if (d.head) d.head.rotation.y = Math.sin(elapsed * 0.65 + d.phase) * 0.42;
        } else if (d.kind === 'hover_probe') {
          if (d.head) {
            d.head.position.y = d.baseY + Math.sin(elapsed * 2.2 + d.phase) * 0.22;
            d.head.rotation.y += dt * 0.9;
          }
        } else if (d.kind === 'mouse' && d.patrolDist && d.speed) {
          const offset = Math.sin(elapsed * (d.speed / d.patrolDist) + d.phase) * d.patrolDist;
          const dir = Math.cos(elapsed * (d.speed / d.patrolDist) + d.phase) >= 0 ? 1 : -1;
          d.group.position.x = d.baseX + (d.patrolAxis === 'x' ? offset : 0);
          d.group.position.z = d.baseZ + (d.patrolAxis === 'z' ? offset : 0);
          d.group.rotation.y = d.patrolAxis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI;
        }
      }
      for (const a of zoneAliens[game.zone]) {
        if (game.zone === 'spaceport') {
          const da = Math.hypot(a.group.position.x - game.px, a.group.position.z - game.pz);
          const show = a.group.visible ? da <= 60 : da <= 52;
          if (a.group.visible !== show) a.group.visible = show;
          if (!show) continue;
        }
        a.head.rotation.y = Math.sin(elapsed * 0.72 + a.phase) * 0.34;
        if (a.lekku) {
          a.lekku.rotation.z = Math.sin(elapsed * 1.4 + a.phase) * 0.05;
        }
      }
      if (!game.paused && !mutedRef.current) {
        for (const v of zoneVoices[game.zone]) {
          v.cooldown -= dt;
          if (v.cooldown <= 0) {
            v.cooldown = v.minDelay + Math.random() * (v.maxDelay - v.minDelay);
            const dist = Math.hypot(game.px - v.x, game.pz - v.z);
            if (dist < v.radius) {
              const falloff = Math.max(0.12, 1 - dist / v.radius);
              audio.playAlienChatter(v.kind, falloff * 0.65);
            }
          }
        }
      }

      // Podrace simulation, night stadium lighting & audio in Mos Espa (and background tick for active offline bets)
      if (!game.paused && game.zone === 'mos_espa') {
        podraceCtrl.update(
          dt,
          elapsed,
          true,
          camera.position,
          mutedRef.current,
          Boolean(game.seatedSeatId),
          (msg, payout, won) => {
            game.credits += payout;
            if (payout > 0 && won) audio.playQuestFanfare();
            else if (payout > 0) audio.playBlip(580);
            else audio.playBlip(260);
            flushPodraceHud();
            showToast(msg, 3.8);
          },
          dayNight.nightFactor
        );
      } else {
        podraceCtrl.muteAudio();
        if (!game.paused && podraceCtrl.activeBet && !mpClient.isConnected()) {
          podraceCtrl.update(
            dt,
            elapsed,
            false,
            camera.position,
            true,
            false,
            (msg, payout, won) => {
              game.credits += payout;
              if (payout > 0 && won) audio.playQuestFanfare();
              else if (payout > 0) audio.playBlip(580);
              else audio.playBlip(260);
              flushPodraceHud();
              showToast(msg, 3.8);
            },
            dayNight.nightFactor
          );
        }
      }

      if (!game.paused && !game.transitioning) {
        // Cooldowns, weapon draw/holster/recoil/vent & energy regen
        game.fireCooldown = Math.max(0, game.fireCooldown - dt);
        game.aimTimer = Math.max(0, game.aimTimer - dt);
        game.muzzleFlashTimer = Math.max(0, game.muzzleFlashTimer - dt);
        game.ventTimer = Math.max(0, game.ventTimer - dt);
        game.recoilKick *= Math.exp(-15 * dt);
        game.lookSwayX *= Math.exp(-9 * dt);
        game.lookSwayY *= Math.exp(-9 * dt);
        if (game.gunDrawn && game.aimTimer <= 0 && game.holsterIdleTimer > 0) {
          game.holsterIdleTimer -= dt;
          if (game.holsterIdleTimer <= 0) {
            game.gunDrawn = false;
            audio.playHolster(false);
          }
        }
        const drawTarget = game.gunDrawn ? 1 : 0;
        game.drawBlend += (drawTarget - game.drawBlend) * (1 - Math.exp(-14 * dt));
        const aimTarget = game.aimTimer > 0 && game.gunDrawn ? 1 : 0;
        game.aimBlend += (aimTarget - game.aimBlend) * (1 - Math.exp(-18 * dt));
        game.companionCooldown = Math.max(0, game.companionCooldown - dt);
        game.companionBuffSec = Math.max(0, game.companionBuffSec - dt);
        const droidPerksNow = computeDroidPerks(game.companionDroid, game.companionBuffSec);
        game.energy = Math.min(
          game.maxEnergy,
          game.energy + (15 + game.energyRegenBonus) * droidPerksNow.energyRegenMult * dt
        );

        // Diegetic energy glow on both 3rd-person and 1st-person blaster power cells
        const eRatio = THREE.MathUtils.clamp(game.energy / game.maxEnergy, 0, 1);
        const clsBoltHex = getClassDef(game.classId).boltColorHex;
        if (eRatio > 0.35) {
          _cEnergy.setHex(clsBoltHex);
        } else if (eRatio > 0.14) {
          _cEnergy.setHex(0xfbbf24);
        } else {
          const pulse = Math.sin(elapsed * 18) > 0;
          _cEnergy.setHex(pulse ? 0xff453a : 0x7f1d1d);
        }
        fpvBlaster.energyBarMat.color.copy(_cEnergy);
        if (playerRig.energyBarMat) playerRig.energyBarMat.color.copy(_cEnergy);

        // Swap sculpted blaster cleanly between right hip holster and right hand (hidden when a custom GLB character is active)
        const showInHand = game.drawBlend > 0.18;
        const hideNativeGear = Boolean(glbPlayerInst);
        if (playerRig.handWeapon) playerRig.handWeapon.visible = !hideNativeGear && showInHand;
        if (playerRig.holsterWeapon) playerRig.holsterWeapon.visible = !hideNativeGear && !showInHand;
        const flashOn = game.muzzleFlashTimer > 0;
        const flashScale = 0.8 + Math.random() * 0.55;
        fpvBlaster.muzzleFlash.visible = !glbE11Fpv && flashOn && game.firstPerson && !game.seatedSeatId;
        fpvBlaster.muzzleFlash.scale.setScalar(flashScale);
        fpvBlaster.muzzleLight.intensity = !glbE11Fpv && flashOn && game.firstPerson && !game.seatedSeatId ? 18 : 0;
        if (glbE11Fpv) {
          glbE11Fpv.muzzleFlash.visible = flashOn && game.firstPerson && !game.seatedSeatId;
          glbE11Fpv.muzzleFlash.scale.setScalar(flashScale * 1.15);
          glbE11Fpv.muzzleLight.color.setHex(clsBoltHex);
          glbE11Fpv.muzzleLight.intensity = flashOn && game.firstPerson && !game.seatedSeatId ? 16 : 0;
        }
        if (glbE11Tpv) {
          glbE11Tpv.muzzleFlash.visible = !hideNativeGear && flashOn && !game.firstPerson && !game.seatedSeatId;
          glbE11Tpv.muzzleFlash.scale.setScalar(flashScale * 1.15);
          glbE11Tpv.muzzleLight.color.setHex(clsBoltHex);
          glbE11Tpv.muzzleLight.intensity = !hideNativeGear && flashOn && !game.firstPerson && !game.seatedSeatId ? 14 : 0;
        }
        if (glbE11GlbPlayer) {
          const activeGlbRole = glbPlayerInst?.activeRole;
          const carryingRifle =
            Boolean(activeGlbRole && activeGlbRole !== 'talk' && activeGlbRole !== 'death') ||
            (!activeGlbRole && Boolean(glbPlayerInst?.actions.idle));
          const glbVisible =
            Boolean(glbPlayerInst) &&
            !game.firstPerson &&
            !game.seatedSeatId &&
            !game.downed &&
            (showInHand || carryingRifle);
          glbE11GlbPlayer.group.visible = glbVisible;
          glbE11GlbPlayer.muzzleFlash.visible = glbVisible && flashOn;
          glbE11GlbPlayer.muzzleFlash.scale.setScalar(flashScale * 1.15);
          glbE11GlbPlayer.muzzleLight.color.setHex(clsBoltHex);
          glbE11GlbPlayer.muzzleLight.intensity = glbVisible && flashOn ? 14 : 0;
        }
        if (playerRig.muzzleFlash) {
          playerRig.muzzleFlash.visible = !hideNativeGear && !glbE11Tpv && flashOn && !game.firstPerson && !game.seatedSeatId;
          playerRig.muzzleFlash.scale.setScalar(flashScale);
        }

        if (game.toastTimer > 0) {
          game.toastTimer -= dt;
          if (game.toastTimer <= 0) game.toast = null;
        }
        if (game.rideAnimTimer > 0) {
          game.rideAnimTimer = Math.max(0, game.rideAnimTimer - dt);
        }

        // Camera orbit Q / E & Right-Stick Xbox / Retroid Pocket look
        if (game.seatedSeatId) {
          const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
          const baseYaw = seat?.lookYaw ?? 0;
          if (keys['KeyQ'] || keys['ArrowLeft']) game.camYaw = Math.min(baseYaw + 1.75, game.camYaw + dt * 1.75);
          if (keys['KeyE'] || keys['ArrowRight']) game.camYaw = Math.max(baseYaw - 1.75, game.camYaw - dt * 1.75);
          if (keys['KeyS'] || keys['ArrowDown']) game.fpvPitch = Math.max(-1.12, game.fpvPitch - dt * 1.35);
          if (keys['KeyW'] || keys['ArrowUp']) game.fpvPitch = Math.min(0.42, game.fpvPitch + dt * 1.35);
          if (gp.connected && (Math.abs(gp.lookX) > 0 || Math.abs(gp.lookY) > 0)) {
            game.camYaw = THREE.MathUtils.clamp(game.camYaw - gp.lookX * dt * 2.1, baseYaw - 1.75, baseYaw + 1.75);
            game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - gp.lookY * dt * 1.45, -1.12, 0.42);
          }
        } else {
          if (game.zone === 'player_house' && placingItemIdRef.current && !visitingOwnerIdRef.current) {
            if (keys['KeyQ']) {
              placingYawRef.current += dt * 1.9;
              setPlacingYaw(placingYawRef.current);
            }
            if (keys['KeyE']) {
              placingYawRef.current -= dt * 1.9;
              setPlacingYaw(placingYawRef.current);
            }
          } else {
            if (keys['KeyQ']) game.camYaw += dt * 2.2;
            if (keys['KeyE']) game.camYaw -= dt * 2.2;
          }
          if (gp.connected && (Math.abs(gp.lookX) > 0 || Math.abs(gp.lookY) > 0)) {
            const lookMult = game.adsHeld ? 0.62 : 1.0;
            game.camYaw -= gp.lookX * dt * 2.6 * lookMult;
            if (game.firstPerson) {
              game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - gp.lookY * dt * 1.7 * lookMult, -0.68, 0.68);
            } else {
              game.camPitch = THREE.MathUtils.clamp(game.camPitch + gp.lookY * dt * 1.5 * lookMult, -0.46, 0.78);
            }
          }
        }

        // Downed countdown (18s window for teammates to revive before Cantina respawn)
        if (game.downed) {
          game.downedTimer -= dt;
          if (game.downedTimer <= 0) {
            respawnAtCantina("Respawned at Chalmun's Cantina");
          }
        }

        // Player Movement (Locked while downed, seated in stands, or modal focused)
        let moveF = 0;
        let moveS = 0;
        if (!game.downed && !game.seatedSeatId && !game.modalLocked) {
          if (keys['KeyW'] || keys['ArrowUp']) moveF += 1;
          if (keys['KeyS'] || keys['ArrowDown']) moveF -= 1;
          if (keys['KeyA'] || keys['ArrowLeft']) moveS -= 1;
          if (keys['KeyD'] || keys['ArrowRight']) moveS += 1;

          const touchVec = touchAnalogRef.current;
          const touchMag = Math.hypot(touchVec.x, touchVec.y);
          if (touchMag > 0.12) {
            moveS += touchVec.x;
            moveF -= touchVec.y;
          }
          if (gp.connected && (Math.abs(gp.moveX) > 0 || Math.abs(gp.moveY) > 0)) {
            moveS += gp.moveX;
            moveF += gp.moveY;
          }
        }

        const inputMag = Math.hypot(moveF, moveS);
        isMoving = inputMag > 0.08;
        if (!game.downed && !game.seatedSeatId && !game.modalLocked && gp.connected && gp.justPressedL3) {
          gpSprintToggleRef.current = !gpSprintToggleRef.current;
        }
        if (!isMoving) {
          gpSprintToggleRef.current = false;
        }
        const touchMag = Math.hypot(touchAnalogRef.current.x, touchAnalogRef.current.y);
        const gpMag = gp.connected ? Math.hypot(gp.moveX, gp.moveY) : 0;
        const isMountedInWastes = game.zone === 'jundland' && game.vehicleState.mounted && !game.downed;
        if (isMountedInWastes || game.downed || game.seatedSeatId) {
          game.crouching = false;
        }
        const isCrouching = Boolean(game.crouching && !isMountedInWastes && !game.downed && !game.seatedSeatId);
        const canMoveSprint = !game.downed && !game.seatedSeatId && !game.modalLocked && !isCrouching;
        const sprinting = Boolean(
          canMoveSprint &&
            (keys['ShiftLeft'] ||
              keys['ShiftRight'] ||
              gp.sprintHeld ||
              gpSprintToggleRef.current ||
              touchSprintRef.current)
        );
        isSprintingNowRef.current = sprinting && isMoving;
        const activeStickMag = Math.max(touchMag, gpMag);
        const speedScale = activeStickMag > 0.12 && !keys['KeyW'] && !keys['KeyS'] && !keys['KeyA'] && !keys['KeyD']
          ? Math.min(1, activeStickMag)
          : 1;
        const droidSpeedMult = computeDroidPerks(game.companionDroid, game.companionBuffSec).speedMult;
        // Player movement speed halved (3.0 walk / 4.7 sprint / 1.85 crouch) for grounded Star Wars pacing
        const baseSpeed = isCrouching ? 1.85 : sprinting ? 4.7 : 3.0;
        const speed = baseSpeed * getClassDef(game.classId).speedMultiplier * droidSpeedMult * speedScale;

        let moveLocalX = 0;
        let moveLocalZ = 0;
        const raceFrozenStart =
          game.zone === 'jundland' && game.timeTrial.active && game.timeTrial.countdown > 0;
        if (isMountedInWastes) {
          const vs = game.vehicleState;
          vs.kind = game.vehicleKind;
          const prevBoost = vs.boostEnergy;
          stepVehiclePhysics(
            vs,
            raceFrozenStart
              ? { forward: 0, turn: 0, boost: false }
              : { forward: moveF, turn: moveS, boost: sprinting },
            dt,
            getJundlandHeight,
            checkVehicleColliders
          );
          if (game.hasBoostUpgrade && vs.isBoosting && vs.boostEnergy < prevBoost) {
            vs.boostEnergy = Math.min(1, vs.boostEnergy + (prevBoost - vs.boostEnergy) * 0.2);
          }
          if (game.hasSpeedUpgrade && !vs.collidedRecent && moveF > 0.05 && !raceFrozenStart) {
            const spec = VEHICLE_SPECS[vs.kind];
            const cap = spec.maxSpeed * (vs.isBoosting ? spec.boostMultiplier : 1) * 1.12;
            const fwdX = -Math.sin(vs.yaw);
            const fwdZ = -Math.cos(vs.yaw);
            vs.vx += fwdX * spec.accel * 0.22 * dt;
            vs.vz += fwdZ * spec.accel * 0.22 * dt;
            const spd = Math.hypot(vs.vx, vs.vz);
            if (spd > cap) {
              vs.vx = (vs.vx / spd) * cap;
              vs.vz = (vs.vz / spd) * cap;
            }
            vs.speed = Math.min(spd, cap);
          }
          if (vs.collidedRecent && vs.speed > 4.5) {
            audio.playMetalClank(0.6);
            spawnSparks(_vSparkTmp.set(vs.x, vs.y + 0.35, vs.z), 0xf97316, 6);
          }
          if (vs.speed > 1.8 && !raceFrozenStart) {
            jundlandDesertFX.stampSpeederTrail(
              vs.x,
              vs.z,
              vs.yaw,
              vs.speed,
              vs.isBoosting,
              getJundlandHeight
            );
          }
          if (vs.speed > 8 && Math.random() < (vs.isBoosting ? 0.45 : 0.14)) {
            const bx = vs.x + Math.sin(vs.yaw) * 1.8;
            const bz = vs.z + Math.cos(vs.yaw) * 1.8;
            if (vs.isBoosting) {
              spawnSparks(_vSparkTmp.set(bx, vs.y - 0.15, bz), 0x38bdf8, 1);
            }
          }
          if (orbitPointerId === null && !keys['KeyQ'] && !keys['KeyE'] && vs.speed > 2.5) {
            const cDiff = Math.atan2(Math.sin(vs.yaw - game.camYaw), Math.cos(vs.yaw - game.camYaw));
            game.camYaw += cDiff * Math.min(1, dt * 3.8);
          }
          game.px = vs.x;
          game.py = vs.y;
          game.pz = vs.z;
          game.playerYaw = vs.yaw + Math.PI;
          game.stridePhase = 0;
        } else {
          if (isMoving) {
            _vForward.set(-Math.sin(game.camYaw), 0, -Math.cos(game.camYaw));
            _vRight.set(Math.cos(game.camYaw), 0, -Math.sin(game.camYaw));
            const vx = _vForward.x * moveF + _vRight.x * moveS;
            const vz = _vForward.z * moveF + _vRight.z * moveS;
            const len = Math.hypot(vx, vz) || 1;
            const dirX = vx / len;
            const dirZ = vz / len;
            const sinY = Math.sin(game.playerYaw);
            const cosY = Math.cos(game.playerYaw);
            moveLocalZ = dirX * sinY + dirZ * cosY;
            moveLocalX = -dirX * cosY + dirZ * sinY;
            const nx = game.px + dirX * speed * dt;
            const nz = game.pz + dirZ * speed * dt;

            const [rx, rz] = resolveCollisions(game.zone, nx, nz);
            game.px = rx;
            game.pz = rz;

            if (!game.firstPerson && !game.downed && !game.seatedSeatId) {
              const isAimingNow = game.adsHeld || game.aimTimer > 0;
              if (isAimingNow) {
                // Strafe mode while aiming down sights or shooting: align body with crosshair
                const targetYaw = game.camYaw + Math.PI;
                const diff = Math.atan2(Math.sin(targetYaw - game.playerYaw), Math.cos(targetYaw - game.playerYaw));
                game.playerYaw += diff * Math.min(1, dt * 16);
              } else {
                // Free third-person locomotion: character faces travel heading
                const moveAngle = Math.atan2(dirX, dirZ);
                const diff = Math.atan2(Math.sin(moveAngle - game.playerYaw), Math.cos(moveAngle - game.playerYaw));
                game.playerYaw += diff * Math.min(1, dt * 13);

                // Camera smoothly pulls behind player's heading when moving
                const isManualLooking =
                  orbitPointerId !== null ||
                  Boolean(keys['KeyQ']) ||
                  Boolean(keys['KeyE']) ||
                  Boolean(keys['ArrowLeft']) ||
                  Boolean(keys['ArrowRight']) ||
                  Math.abs(gp.lookX) > 0.08;

                if (!isManualLooking) {
                  const targetCamYaw = cameraYawForBodyYaw(game.playerYaw);
                  const cDiff = Math.atan2(Math.sin(targetCamYaw - game.camYaw), Math.cos(targetCamYaw - game.camYaw));
                  const pullRate = sprinting ? 4.2 : 3.0;
                  game.camYaw += cDiff * Math.min(1, dt * pullRate);
                }
              }
            }

            game.stridePhase += dt * (sprinting ? 10.6 : 6.8) * speedScale;
            if (Math.sin(game.stridePhase) * game.stepTrigger <= 0) {
              audio.playFootstep(ZONES[game.zone].ambientStepType);
              footStepRight = !footStepRight;
              if (game.zone === 'jundland') {
                jundlandDesertFX.stampFootprint(
                  game.px,
                  game.pz,
                  game.playerYaw,
                  footStepRight,
                  getJundlandHeight,
                  sprinting
                );
              } else if (
                game.zone === 'spaceport' &&
                (game.px < -92 || game.px > 96 || game.pz < -26 || game.pz > 108) &&
                getLandingPadDeckHeight(game.px, game.pz) < 0
              ) {
                spaceportDesertFX.stampFootprint(
                  game.px,
                  game.pz,
                  game.playerYaw,
                  footStepRight,
                  getDesertHeight,
                  sprinting
                );
              }
            }
            game.stepTrigger = Math.sin(game.stridePhase) || 0.01;
          } else {
            game.stridePhase = 0;
            if (!game.firstPerson && !game.downed && !game.seatedSeatId) {
              const isAimingNow = game.adsHeld || game.aimTimer > 0;
              if (isAimingNow) {
                const targetYaw = game.camYaw + Math.PI;
                const diff = Math.atan2(Math.sin(targetYaw - game.playerYaw), Math.cos(targetYaw - game.playerYaw));
                game.playerYaw += diff * Math.min(1, dt * 16);
              }
            }
          }

          game.py = getGroundHeight(game.zone, game.px, game.pz, game.py);
        }

        // Great Pit of Carkoon Hazard Physics & Canyon Time Trial Stepping in Jundland Wastes
        if (game.zone === 'jundland' && !game.downed) {
          game.sarlaccCooldown = Math.max(0, game.sarlaccCooldown - dt);
          game.sarlaccRumbleCooldown = Math.max(0, game.sarlaccRumbleCooldown - dt);
          const curX = isMountedInWastes ? game.vehicleState.x : game.px;
          const curZ = isMountedInWastes ? game.vehicleState.z : game.pz;
          const dxPit = curX - CARKOON_PIT_POS.x;
          const dzPit = curZ - CARKOON_PIT_POS.z;
          const dPit = Math.hypot(dxPit, dzPit);

          if (dPit < 14.5) {
            const nxPit = dPit > 0.02 ? dxPit / dPit : 1;
            const nzPit = dPit > 0.02 ? dzPit / dPit : 0;
            if (game.sarlaccRumbleCooldown <= 0) {
              game.sarlaccRumbleCooldown = 3.4;
              audio.playExplosion(0.32);
            }
            if (dPit < 6.4 && game.sarlaccCooldown <= 0) {
              game.sarlaccCooldown = 2.4;
              triggerLocalPlayerDamage(26);
              const ejectR = 13.8;
              const safeEx = CARKOON_PIT_POS.x + nxPit * ejectR;
              const safeEz = CARKOON_PIT_POS.z + nzPit * ejectR;
              if (isMountedInWastes) {
                game.vehicleState.x = safeEx;
                game.vehicleState.z = safeEz;
                game.vehicleState.y =
                  getJundlandHeight(safeEx, safeEz) + VEHICLE_SPECS[game.vehicleKind].hoverHeight + 1.2;
                game.vehicleState.vx = nxPit * 15;
                game.vehicleState.vz = nzPit * 15;
                game.vehicleState.vy = 9.0;
                game.px = safeEx;
                game.pz = safeEz;
                game.py = game.vehicleState.y;
              } else {
                game.px = safeEx;
                game.pz = safeEz;
                game.py = getJundlandHeight(safeEx, safeEz) + 0.9;
              }
              audio.playExplosion(0.74);
              spawnSparks(_vSparkTmp.set(CARKOON_PIT_POS.x, getJundlandHeight(CARKOON_PIT_POS.x, CARKOON_PIT_POS.z) + 1.6, CARKOON_PIT_POS.z), 0xf97316, 14);
              showToast('Sarlacc Tentacle Lash! Ejected from the Maw!', 2.6);
            } else {
              const pull = (1 - dPit / 14.5) * 4.5 * dt;
              if (isMountedInWastes) {
                game.vehicleState.vx -= nxPit * pull * 3.2;
                game.vehicleState.vz -= nzPit * pull * 3.2;
              } else {
                const [pxPull, pzPull] = resolveCollisions('jundland', game.px - nxPit * pull, game.pz - nzPit * pull);
                game.px = pxPull;
                game.pz = pzPull;
                game.py = getJundlandHeight(game.px, game.pz);
              }
            }
          }

          // Canyon Speeder Time Trial Circuit Runtime
          const tt = game.timeTrial;
          if (tt.active) {
            if (!game.vehicleState.mounted) {
              stopTimeTrialRun();
            } else if (tt.countdown > 0) {
              const prevCeil = Math.ceil(tt.countdown);
              tt.countdown = Math.max(0, tt.countdown - dt);
              const nextCeil = Math.ceil(tt.countdown);
              if (tt.countdown <= 0) {
                audio.playBlip(880);
                showToast('GO! Hit Gate 1!', 1.5);
              } else if (nextCeil !== prevCeil && nextCeil > 0) {
                audio.playBlip(460);
              }
            } else {
              tt.elapsedMs += dt * 1000;
              const gateDef = TIME_TRIAL_GATES[tt.gateIndex];
              if (gateDef) {
                const dGate = Math.hypot(game.vehicleState.x - gateDef.x, game.vehicleState.z - gateDef.z);
                if (dGate <= gateDef.radius) {
                  audio.playBlip(620 + tt.gateIndex * 48);
                  tt.gateIndex += 1;
                  if (tt.gateIndex >= TIME_TRIAL_GATES.length) {
                    const finalMs = Math.round(tt.elapsedMs);
                    const runKind = tt.vehicleKind;
                    const medal = getMedalForTime(runKind, finalMs);
                    const prevPb = tt.bestMs[runKind];
                    const isNewBest = prevPb === null || finalMs < prevPb;
                    if (isNewBest) {
                      tt.bestMs[runKind] = finalMs;
                      try {
                        localStorage.setItem(TIME_TRIAL_PB_KEY, JSON.stringify(tt.bestMs));
                      } catch {
                        // ignore quota errors
                      }
                    }
                    tt.lastRun = {
                      timeMs: finalMs,
                      medal,
                      vehicleKind: runKind,
                      isNewBest,
                    };
                    tt.active = false;
                    tt.gateIndex = 0;
                    for (const g of jundlandData.timeTrialRig.gates) g.group.visible = false;
                    const medalCr =
                      medal === 'GOLD' ? 150 : medal === 'SILVER' ? 80 : medal === 'BRONZE' ? 40 : 15;
                    const payout = computeDroidCreditReward(medalCr, game.companionDroid);
                    game.credits += payout;
                    audio.playQuestFanfare();
                    showToast(
                      `${medal} Clear · ${formatRaceTimeMs(finalMs)} (+${payout} CR)${
                        isNewBest ? ' · NEW PB!' : ''
                      }`,
                      4.2
                    );
                    game.forceHudFlush = true;
                    setLeaderboardVehicleTab(runKind);
                    setTimeTrialModalOpen(true);
                    const activeCloud = cloudUserRef.current;
                    if (activeCloud && finalMs >= 15000 && finalMs <= 600000) {
                      const tuned = Boolean(game.hasBoostUpgrade || game.hasSpeedUpgrade);
                      void submitTimeTrialRun({
                        uid: activeCloud.uid,
                        callsign: playerNameRef.current,
                        vehicleKind: runKind,
                        timeMs: finalMs,
                        jawaTuned: tuned,
                      })
                        .catch(() => null)
                        .finally(() => {
                          void refreshTimeTrialLeaderboardRef.current(runKind);
                        });
                    } else {
                      void refreshTimeTrialLeaderboardRef.current(runKind);
                    }
                  } else {
                    showToast(
                      `Gate ${tt.gateIndex}/${TIME_TRIAL_GATES.length} · Next: ${TIME_TRIAL_GATES[tt.gateIndex].label}`,
                      1.4
                    );
                  }
                }
              }
            }

            // Update holographic ring visibility & pulse for active/next gates
            jundlandData.timeTrialRig.gates.forEach((gv, idx) => {
              if (!tt.active) {
                gv.group.visible = false;
                return;
              }
              const isCurrent = idx === tt.gateIndex;
              const isNext = idx === tt.gateIndex + 1;
              gv.group.visible = isCurrent || isNext;
              if (isCurrent) {
                gv.ringMat.opacity = 0.88;
                gv.ringMat.color.setHex(idx === TIME_TRIAL_GATES.length - 1 ? 0xf59e0b : 0x38bdf8);
                gv.chevronMat.opacity = 0.92;
                const sc = 1 + Math.sin(elapsed * 7.5) * 0.055;
                gv.ringMesh.scale.setScalar(sc);
              } else if (isNext) {
                gv.ringMat.opacity = 0.28;
                gv.ringMat.color.setHex(0x94a3b8);
                gv.chevronMat.opacity = 0.25;
                gv.ringMesh.scale.setScalar(1);
              }
            });
          }
        }

        // Update Local Landspeeder / Swoop Bike visual transforms in Jundland Wastes
        if (game.zone === 'jundland' && (game.vehicleState.mounted || game.vehicleParked)) {
          const vs = game.vehicleState;
          const showSpeeder = game.vehicleKind === 'landspeeder';
          localLandspeederRig.group.visible = showSpeeder;
          localSwoopRig.group.visible = !showSpeeder;
          if (!vs.mounted) {
            const idleH = getJundlandHeight(vs.x, vs.z) + VEHICLE_SPECS[game.vehicleKind].hoverHeight * 0.65;
            vs.y = idleH + Math.sin(elapsed * 2.2) * 0.06;
            vs.pitch = 0;
            vs.roll = 0;
          }
          const activeRig = showSpeeder ? localLandspeederRig.group : localSwoopRig.group;
          activeRig.position.set(vs.x, vs.y, vs.z);
          activeRig.rotation.set(vs.pitch, vs.yaw, vs.roll);
          const thrustGlow = vs.mounted
            ? vs.isBoosting
              ? 8.5
              : 2.5 + (vs.speed / Math.max(1, VEHICLE_SPECS[game.vehicleKind].maxSpeed)) * 3.5
            : 0.6;
          if (showSpeeder) {
            localLandspeederRig.thrusterGlowLeft.intensity = thrustGlow;
            localLandspeederRig.thrusterGlowRight.intensity = thrustGlow;
            localLandspeederRig.thrusterGlowTop.intensity = thrustGlow;
          } else {
            localSwoopRig.thrusterGlow.intensity = thrustGlow;
          }
        } else {
          localLandspeederRig.group.visible = false;
          localSwoopRig.group.visible = false;
        }

        if (game.portalCooldown > 0) {
          game.portalCooldown -= dt;
        }

        // Seamless portal triggers (Cantina <-> Spaceport, Casino <-> Spaceport, Jundland <-> Mos Espa, Jundland <-> Jabba's Palace)
        if (game.portalCooldown <= 0 && !game.downed) {
          if (
            game.zone === 'cantina' &&
            Math.abs(game.px) < (hasCustomCantinaGlb ? 1.85 : 1.65) &&
            game.pz <= (hasCustomCantinaGlb ? -15.8 : -12.65)
          ) {
            transitionToZone('spaceport', { spawnPos: [0, 0, 2.8], spawnYaw: Math.PI });
          } else if (game.zone === 'casino' && game.py < 1.8 && Math.abs(game.px) < 2.5 && game.pz <= -27.5) {
            transitionToZone('spaceport', { spawnPos: [16.2, 0, 10.8], spawnYaw: Math.PI + 0.62 });
          } else if (game.zone === 'spaceport' && Math.abs(game.px) < 1.65 && game.pz >= 9.95 && game.pz <= 13.0) {
            transitionToZone('cantina', {
              spawnPos: [0, 0, hasCustomCantinaGlb ? -13.5 : -10.8],
              spawnYaw: 0,
            });
          } else if (game.zone === 'spaceport' && Math.abs(game.px) < 4.8 && game.pz <= -63.8) {
            transitionToZone('jundland', {
              spawnPos: [0, 0, 38.0],
              spawnYaw: Math.PI,
              toastMsg: 'Entered Jundland Wastes Dunes',
            });
          } else if (game.zone === 'jundland' && Math.abs(game.px) < 4.4 && game.pz >= 47.0) {
            transitionToZone('spaceport', {
              spawnPos: [0, 0, -59.0],
              spawnYaw: 0,
              toastMsg: 'Returned to Mos Eisley Spaceport',
            });
          } else if (game.zone === 'jundland' && Math.abs(game.px) < 3.6 && game.pz <= -63.2) {
            transitionToZone('mos_espa');
          } else if (
            game.zone === 'jundland' &&
            !game.vehicleState.mounted &&
            Math.hypot(game.px - JABBA_PALACE_DOOR_POS.x, game.pz - JABBA_PALACE_DOOR_POS.z) < 3.0
          ) {
            transitionToZone('jabbas_palace');
          } else if (
            game.zone === 'jabbas_palace' &&
            game.py >= -3.5 &&
            Math.abs(game.px) < 3.2 &&
            game.pz >= 31.4
          ) {
            transitionToZone('jundland', {
              spawnPos: [-136.0, 9.2, 62.5],
              spawnYaw: Math.PI * 0.78,
              toastMsg: "Exited to Jabba's Outer Courtyard",
            });
          } else if (game.zone === 'mos_espa' && Math.abs(game.px) < 3.6 && game.pz >= 88.8) {
            transitionToZone('jundland', { spawnPos: [0, 0, -59.5], spawnYaw: 0 });
          }
        }

        // Animate PS2 2-Bone Articulated Player Joints, Weight Shift & Cloth Lag
        playerRig.group.rotation.order = 'YXZ';
        if (isMountedInWastes) {
          const vs = game.vehicleState;
          const isSwoop = game.vehicleKind === 'swoop';
          const sideX = isSwoop ? 0 : -0.45 * Math.cos(vs.yaw);
          const sideZ = isSwoop ? 0 : 0.45 * Math.sin(vs.yaw);
          const backX = Math.sin(vs.yaw) * 0.2;
          const backZ = Math.cos(vs.yaw) * 0.2;
          playerRig.group.position.set(vs.x + sideX + backX, vs.y + (isSwoop ? 0.14 : 0.08), vs.z + sideZ + backZ);
          playerRig.group.rotation.set(-vs.pitch, vs.yaw + Math.PI, -vs.roll);
          playerRig.blobShadow.visible = false;
        } else {
          playerRig.group.position.set(game.px, game.downed ? game.py - 0.36 : game.py, game.pz);
          playerRig.group.rotation.set(0, game.playerYaw, 0);
          playerRig.blobShadow.visible = !glbPlayerInst;
        }
        // Sync & animate custom GLB player model (distance-independent) + cloned NPCs + static prop clips
        if (glbPlayerInst) {
          glbPlayerInst.group.visible = playerRig.group.visible;
          glbPlayerInst.group.position.copy(playerRig.group.position);
          if (game.downed && !isMountedInWastes && glbPlayerInst.actions.death) {
            glbPlayerInst.group.position.y = game.py;
          }
          glbPlayerInst.group.rotation.copy(playerRig.group.rotation);
          glbPlayerInst.blobShadow.visible = !isMountedInWastes;
          glbPlayerInst.updateAnimation(
            dt,
            elapsed,
            isMoving && !isMountedInWastes ? speed : 0,
            sprinting && !isMountedInWastes,
            (game.gunDrawn || game.adsHeld) && !isMountedInWastes,
            Boolean(game.activeDialogueNpcId),
            (game.muzzleFlashTimer > 0 || game.aimTimer > 0) && !isMountedInWastes,
            {
              crouching: isCrouching,
              downed: game.downed && !isMountedInWastes,
              moveLocalX,
              moveLocalZ,
            }
          );
        }
        if (glbNpcClones.size > 0) {
          const skipFar = activeSandQuality !== 'high' && frameCounter % 2 === 1;
          glbNpcClones.forEach((entry, citizen) => {
            if (!citizen.group.visible) return;
            const d = Math.hypot(citizen.group.position.x - camera.position.x, citizen.group.position.z - camera.position.z);
            if (skipFar && d > 36) return;
            entry.inst.updateAnimation(dt, elapsed, citizen.speed > 0 ? citizen.speed * 4.5 : 0, false, false, false);
          });
        }
        if (glbStaticInsts.size > 0) {
          glbStaticInsts.forEach((inst) => {
            if (inst.zone === game.zone) inst.update(dt);
          });
        }
        const ph = game.stridePhase;
        const strideAmp = sprinting ? 0.72 : 0.56;
        const kneeMax = sprinting ? 1.02 : 0.88;
        const idleBreath = Math.sin(elapsed * 2.4) * 0.014;
        if (game.downed) {
          playerRig.leftLeg.rotation.x = -0.95;
          playerRig.rightLeg.rotation.x = -0.82;
          if (playerRig.leftShin) playerRig.leftShin.rotation.x = 1.55;
          if (playerRig.rightShin) playerRig.rightShin.rotation.x = 1.35;
          playerRig.leftArm.rotation.set(-0.38, 0, 0);
          playerRig.rightArm.rotation.set(-0.38, 0, 0);
          if (playerRig.leftForearm) playerRig.leftForearm.rotation.x = -0.55;
          if (playerRig.rightForearm) playerRig.rightForearm.rotation.x = -0.55;
          playerRig.torso.position.y = 0.78;
          playerRig.torso.rotation.set(0.32, 0, 0);
          playerRig.head.rotation.set(0.32, Math.sin(elapsed * 1.4) * 0.08, 0);
          if (playerRig.coatTail) playerRig.coatTail.rotation.x = 0.36;
          if (playerRig.muzzleFlash) playerRig.muzzleFlash.visible = false;
        } else if (isMountedInWastes) {
          playerRig.leftLeg.rotation.x = -1.25;
          playerRig.rightLeg.rotation.x = -1.25;
          if (playerRig.leftShin) playerRig.leftShin.rotation.x = 1.2;
          if (playerRig.rightShin) playerRig.rightShin.rotation.x = 1.2;
          playerRig.leftArm.rotation.set(-0.82, 0, 0.08);
          playerRig.rightArm.rotation.set(-0.82, 0, -0.08);
          if (playerRig.leftForearm) playerRig.leftForearm.rotation.x = -0.35;
          if (playerRig.rightForearm) playerRig.rightForearm.rotation.x = -0.35;
          playerRig.torso.position.y = 0.86;
          playerRig.torso.rotation.set(game.vehicleKind === 'swoop' ? 0.24 : 0.06, 0, 0);
          playerRig.head.rotation.set(0, -moveS * 0.16, 0);
          if (playerRig.coatTail) playerRig.coatTail.rotation.x = 0.45 + Math.sin(elapsed * 16) * 0.08;
        } else {
          playerRig.leftLeg.rotation.x = isMoving ? -Math.sin(ph) * strideAmp : 0;
          playerRig.rightLeg.rotation.x = isMoving ? Math.sin(ph) * strideAmp : 0;
        // Right-hand rule: +rx bends shin backward toward -Z; -rx bends elbow forward toward +Z
        if (playerRig.leftShin) {
          playerRig.leftShin.rotation.x = isMoving ? Math.max(0, -Math.sin(ph - 0.8)) * kneeMax : 0.04;
        }
        if (playerRig.rightShin) {
          playerRig.rightShin.rotation.x = isMoving ? Math.max(0, Math.sin(ph - 0.8)) * kneeMax : 0.04;
        }
        const dB = game.drawBlend;
        const aB = game.aimBlend;
        const rk = game.recoilKick;
        const strideLeftArm = isMoving ? Math.sin(ph) * 0.62 : Math.sin(elapsed * 1.8) * 0.04;
        const strideLeftFore = isMoving ? -0.48 - Math.max(0, -Math.sin(ph)) * 0.28 : -0.22;
        const strideRightArm = isMoving ? -Math.sin(ph) * 0.62 : -Math.sin(elapsed * 1.8) * 0.04;
        const strideRightFore = isMoving ? -0.52 - Math.max(0, Math.sin(ph)) * 0.28 : -0.26;

        // Tactical low-ready when drawn vs full level aim (with recoil kickback!) vs free swing when holstered
        const rArmReady = sprinting ? -0.42 : -0.28;
        const rForeReady = sprinting ? -0.92 : -0.78;
        const rArmAim = -Math.PI * 0.5 - rk * 0.28;
        const rForeAim = -0.06 - rk * 0.24;
        const rArmTarget = THREE.MathUtils.lerp(rArmReady, rArmAim, aB);
        const rForeTarget = THREE.MathUtils.lerp(rForeReady, rForeAim, aB);
        playerRig.rightArm.rotation.x = THREE.MathUtils.lerp(strideRightArm, rArmTarget, dB);
        playerRig.rightArm.rotation.y = THREE.MathUtils.lerp(0, -0.08, aB);
        playerRig.rightArm.rotation.z = THREE.MathUtils.lerp(0, 0.08, dB);
        if (playerRig.rightForearm) {
          playerRig.rightForearm.rotation.x = THREE.MathUtils.lerp(strideRightFore, rForeTarget, dB);
        }
        // One-handed shooting: left arm stays natural at side / stride swing (never brings up second hand)
        playerRig.leftArm.rotation.x = strideLeftArm;
        playerRig.leftArm.rotation.y = 0;
        playerRig.leftArm.rotation.z = 0;
        if (playerRig.leftForearm) {
          playerRig.leftForearm.rotation.x = strideLeftFore;
        }
        // Subtle gun slide blowback on recoil
        if (playerRig.gunSlide) {
          playerRig.gunSlide.position.z = -rk * 0.045;
        }
        if (playerRig.coatTail) {
          playerRig.coatTail.rotation.x = isMoving
            ? (sprinting ? 0.48 : 0.28) + Math.sin(ph * 2 - 0.6) * 0.1
            : 0.04 + Math.sin(elapsed * 2.1) * 0.03;
        }
        playerRig.torso.position.y =
          0.88 + (isMoving ? Math.abs(Math.cos(ph)) * (sprinting ? 0.068 : 0.046) : idleBreath);
        playerRig.torso.rotation.x = (isMoving ? (sprinting ? 0.2 : 0.09) : 0) - rk * 0.08;
        playerRig.torso.rotation.y =
          (isMoving ? Math.sin(ph) * 0.11 : Math.sin(elapsed * 1.1) * 0.015) + aB * -0.14;
        playerRig.torso.rotation.z = isMoving ? Math.sin(ph) * 0.042 : 0;
        playerRig.head.rotation.set(0, 0, 0);
        }

        if (game.downed || isMoving || game.gunDrawn || game.seatedSeatId) {
          game.localEmote = null;
        } else if (game.localEmote) {
          const nowSec = nowMs / 1000;
          if (nowSec >= game.localEmote.untilSec) {
            game.localEmote = null;
          } else {
            applyEmotePose(playerRig, game.localEmote.id, nowSec - game.localEmote.startedAtSec, elapsed);
          }
        }
        localSpeechBubble.updateFade(nowMs / 1000, 2.75);

        if (isMoving && !loggedMoveJoints && playerRig.leftShin && playerRig.leftForearm) {
          const kVal = Math.max(Math.abs(playerRig.leftShin.rotation.x), Math.abs(playerRig.rightShin?.rotation.x ?? 0));
          const eVal = Math.max(Math.abs(playerRig.leftForearm.rotation.x), Math.abs(playerRig.rightForearm?.rotation.x ?? 0));
          if (kVal > 0.15 && eVal > 0.2) {
            loggedMoveJoints = true;
            console.info(`[CharacterRigCheck] stride active: knee=${kVal.toFixed(2)}rad, elbow=${eVal.toFixed(2)}rad`);
          }
        }

        // --------------------------------------------------------------------
        // SYNCED WORLD COMBAT, KRAYT RAID BOSS, LOOT & SHOCKWAVES
        // --------------------------------------------------------------------
        if (!mpClient.isConnected()) {
          const stepRes = localCombatSim.step(dt, [getLocalCombatProxy()]);
          applyCombatSnapshot(stepRes.snapshot, false);
          for (const shot of stepRes.shots) applyEnemyShotEvent(shot);
          for (const burst of stepRes.aoeBursts) applyAoeBurstEvent(burst);
          if (stepRes.respawnedBoss && game.zone === 'jundland') {
            showToast('Apex Dune Krayt has returned to Jundland Canyon!', 3.2);
            audio.playBlip(320);
          }
        }

        if (game.zone === 'spaceport' || game.zone === 'jundland') {
          const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
          const interpK = 1 - Math.exp(-12 * dt);
          for (const e of activeEnemies) {
            if (!e.alive) continue;
            let fx = enemyWeaponFx.get(e);
            if (!fx) {
              fx = { flash: 0, recoil: 0 };
              enemyWeaponFx.set(e, fx);
            }
            fx.flash = Math.max(0, fx.flash - dt);
            fx.recoil *= Math.exp(-14 * dt);
            if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

            const meta = enemySyncMeta.get(e.id);
            if (meta) {
              e.x += (meta.tx - e.x) * interpK;
              e.y += (meta.ty - e.y) * interpK;
              e.z += (meta.tz - e.z) * interpK;
              let yDiff = meta.tyaw - e.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              e.yaw += yDiff * interpK;
            }
            e.rig.group.position.set(e.x, e.y, e.z);
            e.rig.group.rotation.y = e.yaw;

            const isEngaged = Boolean(meta?.aggroTargetId || e.hp < e.maxHp);
            const isEnemyMoving = Boolean(meta?.moving);
            if (isEngaged) {
              e.stridePhase += dt * (isEnemyMoving ? 7.2 : 2.2);
              const ePh = e.stridePhase;
              const erk = fx.recoil;
              const legAmp = isEnemyMoving ? 0.52 : 0.08;
              e.rig.leftLeg.rotation.x = -Math.sin(ePh) * legAmp;
              e.rig.rightLeg.rotation.x = Math.sin(ePh) * legAmp;
              if (e.rig.leftShin) e.rig.leftShin.rotation.x = Math.max(0, -Math.sin(ePh - 0.8)) * (isEnemyMoving ? 0.82 : 0.14);
              if (e.rig.rightShin) e.rig.rightShin.rotation.x = Math.max(0, Math.sin(ePh - 0.8)) * (isEnemyMoving ? 0.82 : 0.14);
              e.rig.rightArm.rotation.x = -Math.PI * 0.48 - erk * 0.24;
              e.rig.rightArm.rotation.y = -0.06;
              if (e.rig.rightForearm) e.rig.rightForearm.rotation.x = -0.06 - erk * 0.18;
              e.rig.leftArm.rotation.x = -Math.PI * 0.44 - erk * 0.12;
              e.rig.leftArm.rotation.y = 0.5;
              if (e.rig.leftForearm) e.rig.leftForearm.rotation.x = -0.32;
              if (e.rig.gunSlide) e.rig.gunSlide.position.z = -erk * 0.04;
              if (e.rig.muzzleFlash) {
                e.rig.muzzleFlash.visible = fx.flash > 0;
                if (fx.flash > 0) e.rig.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.5);
              }
              e.rig.torso.position.y = 0.88 + Math.abs(Math.cos(ePh)) * (isEnemyMoving ? 0.04 : 0.012);
              e.rig.torso.rotation.x = 0.06 - erk * 0.07 - (e.hitFlash > 0 ? 0.14 : 0);
              e.rig.torso.rotation.y = Math.sin(ePh) * 0.06 - 0.12;
              e.rig.torso.rotation.z = Math.sin(ePh) * 0.028;
              if (e.rig.coatTail) {
                e.rig.coatTail.rotation.x = 0.24 + Math.sin(ePh * 2 - 0.5) * 0.09;
              }
            } else {
              e.rig.leftLeg.rotation.x = 0;
              e.rig.rightLeg.rotation.x = 0;
              e.rig.leftArm.rotation.x = 0;
              e.rig.leftArm.rotation.y = 0;
              if (e.rig.leftForearm) e.rig.leftForearm.rotation.x = -0.2;
              e.rig.rightArm.rotation.x = -0.24;
              e.rig.rightArm.rotation.y = 0;
              if (e.rig.rightForearm) e.rig.rightForearm.rotation.x = -0.78;
              if (e.rig.muzzleFlash) e.rig.muzzleFlash.visible = false;
              if (e.rig.gunSlide) e.rig.gunSlide.position.z = 0;
              if (e.rig.leftShin) e.rig.leftShin.rotation.x = 0.04;
              if (e.rig.rightShin) e.rig.rightShin.rotation.x = 0.04;
              e.rig.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + e.homeX) * 0.012;
              e.rig.torso.rotation.set(e.hitFlash > 0 ? -0.12 : 0, 0, 0);
              if (e.rig.coatTail) e.rig.coatTail.rotation.x = Math.sin(elapsed * 2 + e.homeX) * 0.04;
            }
          }

          if (game.zone === 'jundland') {
            if (kraytBossState.alive) {
              kraytBossState.x += (kraytBossState.tx - kraytBossState.x) * interpK;
              kraytBossState.y += (kraytBossState.ty - kraytBossState.y) * interpK;
              kraytBossState.z += (kraytBossState.tz - kraytBossState.z) * interpK;
              let bDiff = kraytBossState.tyaw - kraytBossState.yaw;
              while (bDiff > Math.PI) bDiff -= Math.PI * 2;
              while (bDiff < -Math.PI) bDiff += Math.PI * 2;
              kraytBossState.yaw += bDiff * interpK;

              kraytBossRig.group.visible = true;
              kraytBossRig.group.position.set(kraytBossState.x, kraytBossState.y, kraytBossState.z);
              kraytBossRig.group.rotation.y = kraytBossState.yaw;

              kraytBossState.hitFlash = Math.max(0, kraytBossState.hitFlash - dt);
              kraytBossState.attackFlash = Math.max(0, kraytBossState.attackFlash - dt);
              kraytBossRig.setHitFlash(kraytBossState.hitFlash > 0 ? kraytBossState.hitFlash / 0.16 : 0);
              kraytBossRig.animate(dt, kraytBossState.moving, kraytBossState.phase, elapsed, Boolean(kraytBossState.telegraph));

              if (kraytBossState.telegraph) {
                bossTelegraphRing.group.visible = true;
                const tel = kraytBossState.telegraph;
                bossTelegraphRing.update(
                  tel.x,
                  getJundlandHeight(tel.x, tel.z),
                  tel.z,
                  tel.radius,
                  tel.progress,
                  elapsed
                );
              } else {
                bossTelegraphRing.group.visible = false;
              }
            } else {
              kraytBossRig.group.visible = false;
              bossTelegraphRing.group.visible = false;
            }
          }
        }

        // Expanding AoE Shockwaves, Loot Beacons & Floating Damage Numbers
        for (const sw of aoeShockwaves) {
          if (!sw.active) continue;
          sw.life += dt;
          if (sw.life >= sw.maxLife) {
            sw.active = false;
            sw.mesh.visible = false;
          } else {
            const p = sw.life / sw.maxLife;
            sw.mesh.scale.setScalar(0.5 + (sw.maxRadius - 0.5) * p);
            sw.mat.opacity = 0.92 * (1 - p);
          }
        }
        lootDropVisuals.forEach((entry) => {
          if (entry.zone === game.zone) entry.visual.update(elapsed);
        });
        damageNumberPool.update(dt);

        // --------------------------------------------------------------------
        // UPDATE BLASTER BOLTS & COLLISIONS
        // --------------------------------------------------------------------
        for (const b of boltPool) {
          if (!b.active) continue;
          b.life -= dt;
          _vBoltPrevTmp.copy(b.pos);
          b.pos.addScaledVector(b.vel, dt);
          b.mesh.position.copy(b.pos);
          if (b.light) {
            b.light.position.copy(b.pos);
          }

          let hit = false;
          const groundY = getGroundHeight(game.zone, b.pos.x, b.pos.z);
          if (b.pos.y <= groundY + 0.1 || b.life <= 0) {
            hit = true;
            spawnSparks(b.pos, b.fromPlayer ? 0x38bdf8 : 0xff453a, 4);
          }

          if (!hit && game.zone === 'cantina' && Math.hypot(b.pos.x, b.pos.z) > 13.7) {
            hit = true;
            spawnSparks(b.pos, 0x38bdf8, 4);
          }

          // Player bolt vs Enemies & Crates in Spaceport & Jundland Wastes (tight swept cylinder check)
          if (!hit && b.fromPlayer && (game.zone === 'spaceport' || game.zone === 'jundland')) {
            const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
            const activeCrates = game.zone === 'spaceport' ? crates : jundlandData.crates;
            for (const e of activeEnemies) {
              if (!e.alive) continue;
              const isCapHit = 'isCaptain' in e && e.isCaptain;
              if (
                segmentHitsVerticalCylinder(
                  _vBoltPrevTmp,
                  b.pos,
                  e.x,
                  e.y,
                  e.y + (isCapHit ? 2.25 : 2.04),
                  e.z,
                  isCapHit ? 0.68 : 0.6
                )
              ) {
                hit = true;
                const critRoll = Math.random() < 0.18;
                const finalDmg = Math.min(68, critRoll ? Math.round(b.damage * 1.45) : b.damage);
                spawnSparks(b.pos, critRoll ? 0xfacc15 : 0xfbbf24, 6);
                if (mpClient.isConnected()) {
                  mpClient.sendCombatHitEnemy(e.id, finalDmg, [b.pos.x, b.pos.y, b.pos.z]);
                } else {
                  const res = localCombatSim.hitEnemy(
                    getLocalCombatProxy(),
                    e.id,
                    finalDmg,
                    [b.pos.x, b.pos.y, b.pos.z],
                    [getLocalCombatProxy()]
                  );
                  if (res.ok) {
                    applyEnemyDamageEvent(res.damageEvent);
                    if (res.defeatedEvent) applyEnemyDefeatedEvent(res.defeatedEvent);
                    applyCombatSnapshot(localCombatSim.getSnapshot(), false);
                  }
                }
                break;
              }
            }
            if (
              !hit &&
              game.zone === 'jundland' &&
              kraytBossState.alive &&
              segmentHitsVerticalCylinder(
                _vBoltPrevTmp,
                b.pos,
                kraytBossState.x,
                kraytBossState.y,
                kraytBossState.y + 3.6,
                kraytBossState.z,
                2.2
              )
            ) {
              hit = true;
              const critRoll = Math.random() < 0.18;
              const finalDmg = Math.min(68, critRoll ? Math.round(b.damage * 1.45) : b.damage);
              spawnSparks(b.pos, critRoll ? 0xfacc15 : 0xf97316, 7);
              if (mpClient.isConnected()) {
                mpClient.sendCombatHitEnemy('krayt_apex_boss', finalDmg, [b.pos.x, b.pos.y, b.pos.z]);
              } else {
                const res = localCombatSim.hitEnemy(
                  getLocalCombatProxy(),
                  'krayt_apex_boss',
                  finalDmg,
                  [b.pos.x, b.pos.y, b.pos.z],
                  [getLocalCombatProxy()]
                );
                if (res.ok) {
                  applyEnemyDamageEvent(res.damageEvent);
                  if (res.defeatedEvent) applyEnemyDefeatedEvent(res.defeatedEvent);
                  applyCombatSnapshot(localCombatSim.getSnapshot(), false);
                }
              }
            }
            if (!hit) {
              for (const c of activeCrates) {
                if (c.looted) continue;
                if (
                  segmentHitsVerticalCylinder(
                    _vBoltPrevTmp,
                    b.pos,
                    c.x,
                    c.mesh.position.y,
                    c.mesh.position.y + 1.2,
                    c.z,
                    0.78
                  )
                ) {
                  hit = true;
                  spawnSparks(b.pos, 0xfbbf24, 5);
                  if (mpClient.isConnected()) {
                    mpClient.sendCombatHitCrate(c.id, b.damage);
                  } else {
                    const res = localCombatSim.hitCrate(getLocalCombatProxy(), c.id, b.damage);
                    if (res.ok) {
                      if (res.broken) applyCrateBrokenEvent(res.broken);
                      applyCombatSnapshot(localCombatSim.getSnapshot(), false);
                    }
                  }
                  break;
                }
              }
            }
          }

          // Player bolt vs Bull Rancor Boss in Jabba's Palace Rancor Pit
          if (
            !hit &&
            b.fromPlayer &&
            game.zone === 'jabbas_palace' &&
            rancorState.alive &&
            b.pos.y < -2.2 &&
            segmentHitsVerticalCylinder(
              _vBoltPrevTmp,
              b.pos,
              rancorState.x,
              rancorState.y,
              rancorState.y + 5.0,
              rancorState.z,
              2.35
            )
          ) {
            hit = true;
            const critRoll = Math.random() < 0.18;
            const rawDmg = critRoll ? Math.round(b.damage * 1.45) : b.damage;
            const finalDmg = Math.min(72, rancorState.stunTimer > 0 ? Math.round(rawDmg * 1.35) : rawDmg);
            rancorState.hp = Math.max(0, rancorState.hp - finalDmg);
            rancorState.hitFlash = 0.2;
            spawnSparks(b.pos, critRoll ? 0xfacc15 : 0xf97316, 7);
            damageNumberPool.show(
              _vSparkTmp.set(b.pos.x, b.pos.y + 0.6, b.pos.z),
              `-${finalDmg}`,
              critRoll ? 'crit' : 'normal'
            );
            audio.playHit();
            if (rancorState.hp <= 0) {
              rancorState.alive = false;
              rancorState.defeatedEver = true;
              rancorState.respawnTimer = 45;
              rancorState.slamTelegraphTimer = 0;
              palaceData.rancorRig.group.visible = false;
              palaceData.rancorTelegraphRing.visible = false;
              const winCr = computeDroidCreditReward(320, game.companionDroid);
              game.credits += winCr;
              if (!game.inventory.some((i) => i.id === 'rancor_tooth')) {
                addInventoryItem('rancor_tooth', 1);
              }
              audio.playRancorRoar();
              audio.playQuestFanfare();
              showToast(`Bull Rancor Slain! +${winCr} CR & Fang Trophy! Report to Jabba!`, 4.0);
              game.forceHudFlush = true;
            }
          }

          // Enemy bolt vs Player (skip cosmetic bolts fired by other players)
          if (!hit && !b.fromPlayer && !b.cosmetic) {
            const pDist = Math.hypot(b.pos.x - game.px, b.pos.z - game.pz);
            if (pDist < 0.65 && b.pos.y >= game.py && b.pos.y <= game.py + 1.9) {
              hit = true;
              spawnSparks(b.pos, 0xff453a, 6);
              triggerLocalPlayerDamage(b.damage);
            }
          }

          if (hit) {
            b.active = false;
            b.mesh.visible = false;
            if (b.light) {
              b.light.intensity = 0;
              b.light = null;
            }
          }
        }
      }

      // Update spark particles
      for (const s of sparkPool) {
        if (!s.active) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.active = false;
          s.sprite.visible = false;
        } else {
          s.sprite.position.addScaledVector(s.vel, dt);
          s.vel.y -= 9.5 * dt;
          const alpha = s.life / s.maxLife;
          (s.sprite.material as THREE.SpriteMaterial).opacity = alpha;
          s.sprite.scale.setScalar(0.25 + alpha * 0.45);
        }
      }

      // ----------------------------------------------------------------------
      // CAMERA CONTROLLER (Spectator Stands/Cams, Taxi Departure, 1st/3rd View)
      // ----------------------------------------------------------------------
      const seatedSeat: SeatAnchorDef | undefined = game.seatedSeatId
        ? MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId)
        : undefined;

      const activeFollowPod =
        podraceCtrl.racers.find((r) => r.spec.id === podraceCtrl.activeBet?.racerId && !r.dnf) ??
        podraceCtrl.racers.find((r) => r.rank === 1) ??
        podraceCtrl.racers[0];

      const isOnFootAds =
        !seatedSeat &&
        !game.firstPerson &&
        !game.downed &&
        !(game.zone === 'jundland' && game.vehicleState.mounted) &&
        game.adsHeld;
      const isOnFootCombatCam =
        !seatedSeat &&
        !game.firstPerson &&
        !game.downed &&
        !(game.zone === 'jundland' && game.vehicleState.mounted) &&
        game.aimTimer > 0;
      const isOnFootSprintCam =
        !seatedSeat &&
        !game.firstPerson &&
        !game.downed &&
        !(game.zone === 'jundland' && game.vehicleState.mounted) &&
        isSprintingNowRef.current &&
        !isOnFootAds;
      const targetFov = seatedSeat
        ? game.spectatorCamMode === 'follow'
          ? 76 + (activeFollowPod?.boostTimer ? 8 : 0)
          : game.spectatorFov
        : game.zone === 'jundland' && game.vehicleState.mounted
        ? game.firstPerson
          ? 80 + (game.vehicleState.isBoosting ? 6 : 0)
          : 58 +
            (game.vehicleState.speed / Math.max(1, VEHICLE_SPECS[game.vehicleKind].maxSpeed)) * 10 +
            (game.vehicleState.isBoosting ? 8 : 0)
        : game.firstPerson
        ? game.adsHeld && !game.downed && !seatedSeat
          ? 52
          : 72
        : isOnFootAds
        ? 48
        : isOnFootCombatCam
        ? 54
        : isOnFootSprintCam
        ? 66
        : 60;
      const fovLerp = 1 - Math.exp(-12 * dt);
      if (Math.abs(targetFov - camera.fov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * fovLerp;
        camera.updateProjectionMatrix();
      } else if (camera.fov !== targetFov) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      // Smoothly interpolate & animate connected remote players in the same zone
      remoteActors.forEach((entry) => {
        const sameZone = entry.state.zone === game.zone;
        entry.rig.group.visible = sameZone;
        if (!sameZone) {
          if (entry.vehicleLandspeeder) entry.vehicleLandspeeder.group.visible = false;
          if (entry.vehicleSwoop) entry.vehicleSwoop.group.visible = false;
          return;
        }
        const k = 1 - Math.exp(-12 * dt);
        entry.rx += (entry.state.x - entry.rx) * k;
        entry.ry += (entry.state.y - entry.ry) * k;
        entry.rz += (entry.state.z - entry.rz) * k;
        let yawDiff = entry.state.yaw - entry.ryaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        entry.ryaw += yawDiff * k;
        entry.rig.group.position.set(entry.rx, entry.ry, entry.rz);
        entry.rig.group.rotation.y = entry.ryaw;

        const r = entry.rig;
        const isRemoteSeated = Boolean(entry.state.seatId && game.zone === 'mos_espa');
        const isRemoteDowned = !isRemoteSeated && Boolean(entry.state.downed || entry.state.hp <= 0);
        const isRemoteMounted =
          !isRemoteSeated && !isRemoteDowned && game.zone === 'jundland' && Boolean(entry.state.vehicleMounted);
        const remoteKind: VehicleKind = entry.state.vehicleKind === 'swoop' ? 'swoop' : 'landspeeder';

        if (isRemoteMounted) {
          if (entry.downedBeacon) entry.downedBeacon.group.visible = false;
          const vYaw = entry.ryaw - Math.PI;
          if (remoteKind === 'landspeeder') {
            if (!entry.vehicleLandspeeder) {
              entry.vehicleLandspeeder = buildLandspeederModel(tex);
              entry.vehicleLandspeeder.group.rotation.order = 'YXZ';
              scene.add(entry.vehicleLandspeeder.group);
            }
            entry.vehicleLandspeeder.group.visible = true;
            entry.vehicleLandspeeder.group.position.set(entry.rx, entry.ry, entry.rz);
            entry.vehicleLandspeeder.group.rotation.set(0, vYaw, 0);
            if (entry.vehicleSwoop) entry.vehicleSwoop.group.visible = false;
          } else {
            if (!entry.vehicleSwoop) {
              entry.vehicleSwoop = buildSwoopBikeModel(tex);
              entry.vehicleSwoop.group.rotation.order = 'YXZ';
              scene.add(entry.vehicleSwoop.group);
            }
            entry.vehicleSwoop.group.visible = true;
            entry.vehicleSwoop.group.position.set(entry.rx, entry.ry, entry.rz);
            entry.vehicleSwoop.group.rotation.set(0, vYaw, 0);
            if (entry.vehicleLandspeeder) entry.vehicleLandspeeder.group.visible = false;
          }
          const sideX = remoteKind === 'swoop' ? 0 : -0.45 * Math.cos(vYaw);
          const sideZ = remoteKind === 'swoop' ? 0 : 0.45 * Math.sin(vYaw);
          const backX = Math.sin(vYaw) * 0.2;
          const backZ = Math.cos(vYaw) * 0.2;
          entry.rig.group.position.set(
            entry.rx + sideX + backX,
            entry.ry + (remoteKind === 'swoop' ? 0.14 : 0.08),
            entry.rz + sideZ + backZ
          );
          entry.rig.group.rotation.y = entry.ryaw;
          entry.stride = 0;
          r.blobShadow.visible = false;
          r.leftLeg.rotation.x = -1.25;
          r.rightLeg.rotation.x = -1.25;
          if (r.leftShin) r.leftShin.rotation.x = 1.2;
          if (r.rightShin) r.rightShin.rotation.x = 1.2;
          r.leftArm.rotation.set(-0.82, 0, 0.08);
          r.rightArm.rotation.set(-0.82, 0, -0.08);
          if (r.leftForearm) r.leftForearm.rotation.x = -0.35;
          if (r.rightForearm) r.rightForearm.rotation.x = -0.35;
          r.torso.position.y = 0.86;
          r.torso.rotation.set(remoteKind === 'swoop' ? 0.24 : 0.06, 0, 0);
          r.head.rotation.set(0, 0, 0);
          entry.nameplate.sprite.position.y = 2.08;
          entry.activeEmote = null;
        } else {
          if (entry.vehicleLandspeeder) entry.vehicleLandspeeder.group.visible = false;
          if (entry.vehicleSwoop) entry.vehicleSwoop.group.visible = false;
        }

        if (isRemoteMounted) {
          // Mounted posture already applied above
        } else if (isRemoteSeated) {
          if (entry.downedBeacon) entry.downedBeacon.group.visible = false;
          const remoteSeat = MOS_ESPA_SEATS.find((s) => s.id === entry.state.seatId);
          const remoteSlot: SeatSlotIndex = entry.state.seatSlot === 1 ? 1 : 0;
          if (remoteSeat) {
            const slotTf = getSeatSlotTransform(remoteSeat, remoteSlot);
            entry.rx = slotTf.x;
            entry.ry = slotTf.y;
            entry.rz = slotTf.z;
            entry.ryaw = slotTf.playerYaw;
          }
          // Grounded seated posture atop bucket seat cushion facing the track
          entry.rig.group.position.set(entry.rx, entry.ry - 0.14, entry.rz);
          entry.rig.group.rotation.y = entry.ryaw;
          entry.stride = 0;
          r.blobShadow.visible = false;
          r.leftLeg.rotation.x = -Math.PI * 0.46;
          r.rightLeg.rotation.x = -Math.PI * 0.46;
          if (r.leftShin) r.leftShin.rotation.x = Math.PI * 0.46;
          if (r.rightShin) r.rightShin.rotation.x = Math.PI * 0.46;
          r.leftArm.rotation.x = -0.58 + Math.sin(elapsed * 1.4) * 0.02;
          r.rightArm.rotation.x = -0.58 + Math.sin(elapsed * 1.4 + 0.8) * 0.02;
          r.head.rotation.set(0, 0, 0);
          entry.nameplate.sprite.position.y = 1.92;
          entry.activeEmote = null;
        } else if (isRemoteDowned) {
          entry.rig.group.position.set(entry.rx, entry.ry - 0.36, entry.rz);
          entry.stride = 0;
          r.blobShadow.visible = true;
          entry.nameplate.sprite.position.y = 1.85;
          r.leftLeg.rotation.x = -0.95;
          r.rightLeg.rotation.x = -0.82;
          if (r.leftShin) r.leftShin.rotation.x = 1.55;
          if (r.rightShin) r.rightShin.rotation.x = 1.35;
          r.leftArm.rotation.set(-0.35, 0, 0);
          r.rightArm.rotation.set(-0.35, 0, 0);
          if (r.leftForearm) r.leftForearm.rotation.x = -0.55;
          if (r.rightForearm) r.rightForearm.rotation.x = -0.55;
          r.torso.position.y = 0.78;
          r.torso.rotation.set(0.32, 0, 0);
          r.head.rotation.set(0.32, Math.sin(elapsed * 1.4) * 0.08, 0);
          entry.activeEmote = null;
          if (!entry.downedBeacon) {
            entry.downedBeacon = buildDownedBeaconMesh();
            entry.rig.group.add(entry.downedBeacon.group);
          }
          entry.downedBeacon.group.position.set(0, 0.36, 0);
          entry.downedBeacon.group.visible = true;
          entry.downedBeacon.update(elapsed);
        } else {
          if (entry.downedBeacon) entry.downedBeacon.group.visible = false;
          r.blobShadow.visible = true;
          entry.nameplate.sprite.position.y = 2.15;
          r.torso.position.y = 0.88;
          r.torso.rotation.set(0, 0, 0);
          r.head.rotation.set(0, 0, 0);
          r.leftArm.rotation.set(0, 0, 0);
          r.rightArm.rotation.set(0, 0, 0);
          if (r.leftForearm) r.leftForearm.rotation.set(-0.22, 0, 0);
          if (r.rightForearm) r.rightForearm.rotation.set(-0.26, 0, 0);
          if (entry.state.moving) {
            entry.activeEmote = null;
            entry.stride += dt * (entry.state.sprinting ? 14 : 9.6);
            const ph = entry.stride;
            const amp = entry.state.sprinting ? 0.68 : 0.52;
            r.leftLeg.rotation.x = -Math.sin(ph) * amp;
            r.rightLeg.rotation.x = Math.sin(ph) * amp;
            if (r.leftShin) r.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * 0.85;
            if (r.rightShin) r.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.85;
            r.leftArm.rotation.x = Math.sin(ph) * 0.54;
            r.rightArm.rotation.x = entry.state.gunDrawn ? -0.42 : -Math.sin(ph) * 0.54;
          } else {
            entry.stride = 0;
            r.leftLeg.rotation.x *= 0.85;
            r.rightLeg.rotation.x *= 0.85;
            if (r.leftShin) r.leftShin.rotation.x = 0.04;
            if (r.rightShin) r.rightShin.rotation.x = 0.04;
            r.leftArm.rotation.x = Math.sin(elapsed * 1.8) * 0.04;
            r.rightArm.rotation.x = entry.state.gunDrawn ? -0.42 : -Math.sin(elapsed * 1.8) * 0.04;
            if (entry.state.gunDrawn) {
              entry.activeEmote = null;
            } else if (entry.activeEmote) {
              const nowSec = nowMs / 1000;
              if (nowSec >= entry.emoteUntilSec) {
                entry.activeEmote = null;
              } else {
                applyEmotePose(r, entry.activeEmote, nowSec - entry.emoteStartedAtSec, elapsed);
              }
            }
          }
        }
        entry.speechBubble.updateFade(nowMs / 1000, isRemoteSeated ? 2.45 : 2.75);
        if (entry.glbInst) {
          r.blobShadow.visible = false;
          entry.glbInst.blobShadow.visible = !isRemoteSeated && !isRemoteMounted;
          const remoteSpeed =
            entry.state.moving && !isRemoteSeated && !isRemoteDowned && !isRemoteMounted
              ? entry.state.sprinting
                ? 7.2
                : 4.5
              : 0;
          entry.glbInst.updateAnimation(
            dt,
            elapsed,
            remoteSpeed,
            Boolean(entry.state.sprinting) && !isRemoteMounted,
            Boolean(entry.state.gunDrawn) && !isRemoteSeated && !isRemoteDowned && !isRemoteMounted,
            false,
            false,
            { downed: isRemoteDowned && !isRemoteMounted }
          );
          if (entry.glbBlaster) {
            const remoteActiveRole = entry.glbInst.activeRole;
            const remoteRifleVisible =
              !isRemoteSeated &&
              !isRemoteDowned &&
              !isRemoteMounted &&
              (Boolean(entry.state.gunDrawn) ||
                Boolean(remoteActiveRole && remoteActiveRole !== 'talk' && remoteActiveRole !== 'death') ||
                (!remoteActiveRole && Boolean(entry.glbInst.actions.idle)));
            entry.glbBlaster.group.visible = remoteRifleVisible;
          }
          if (r.handWeapon) r.handWeapon.visible = false;
          if (r.holsterWeapon) r.holsterWeapon.visible = false;
        } else {
          if (r.handWeapon) r.handWeapon.visible = !isRemoteSeated && !isRemoteDowned && !isRemoteMounted && entry.state.gunDrawn;
          if (r.holsterWeapon) r.holsterWeapon.visible = !isRemoteSeated && !isRemoteDowned && !isRemoteMounted && !entry.state.gunDrawn;
        }

        if (entry.companion) {
          entry.companion.group.visible = sameZone && !isRemoteSeated && !isRemoteMounted;
          if (sameZone && !isRemoteSeated && !isRemoteMounted) {
            const tx = entry.rx - Math.cos(entry.ryaw) * 1.15 - Math.sin(entry.ryaw) * 0.6;
            const tz = entry.rz + Math.sin(entry.ryaw) * 1.15 - Math.cos(entry.ryaw) * 0.6;
            const kc = 1 - Math.exp(-5.5 * dt);
            entry.companion.x += (tx - entry.companion.x) * kc;
            entry.companion.z += (tz - entry.companion.z) * kc;
            entry.companion.y = getGroundHeight(game.zone, entry.companion.x, entry.companion.z);
            entry.companion.group.position.set(entry.companion.x, entry.companion.y, entry.companion.z);
            entry.companion.group.rotation.y = entry.ryaw;
            entry.companion.head.rotation.y = Math.sin(elapsed * 2.1 + entry.rx) * 0.28;
          }
        }
      });

      // Animate & follow local player's custom companion droid across all zones
      if (localCompanionRig) {
        const compVis = !seatedSeat && !(game.zone === 'jundland' && game.vehicleState.mounted);
        localCompanionRig.group.visible = compVis;
        if (compVis) {
          const rawTx = game.px - Math.cos(game.playerYaw) * 1.2 - Math.sin(game.playerYaw) * 0.65;
          const rawTz = game.pz + Math.sin(game.playerYaw) * 1.2 - Math.cos(game.playerYaw) * 0.65;
          const [targetX, targetZ] = resolveCollisions(game.zone, rawTx, rawTz);
          const distToTarget = Math.hypot(targetX - localCompanionRig.x, targetZ - localCompanionRig.z);
          if (distToTarget > 12) {
            localCompanionRig.x = targetX;
            localCompanionRig.z = targetZ;
          } else {
            const kf = 1 - Math.exp(-6.2 * dt);
            const [cx, cz] = resolveCollisions(
              game.zone,
              localCompanionRig.x + (targetX - localCompanionRig.x) * kf,
              localCompanionRig.z + (targetZ - localCompanionRig.z) * kf
            );
            localCompanionRig.x = cx;
            localCompanionRig.z = cz;
          }
          localCompanionRig.y = getGroundHeight(game.zone, localCompanionRig.x, localCompanionRig.z, game.py);
          const bob = localCompanionRig.cfg.type === 'astromech' ? Math.sin(elapsed * 5.2) * 0.015 : 0;
          localCompanionRig.group.position.set(localCompanionRig.x, localCompanionRig.y + bob, localCompanionRig.z);
          localCompanionRig.group.rotation.y = Math.atan2(
            game.px - localCompanionRig.x,
            game.pz - localCompanionRig.z
          );
          localCompanionRig.head.rotation.y = Math.sin(elapsed * 2.4) * 0.35;
        }
      }

      // Pulse Jundland Wastes droid shipment crate while quest needs it
      jundlandData.shipmentBeacon.visible = game.droidQuestStage < 2;

      playerRig.group.visible = !game.firstPerson && !seatedSeat;
      fpvBlasterGroup.visible = game.firstPerson && !seatedSeat;

      if (seatedSeat) {
        if (game.spectatorCamMode === 'stand') {
          const slotTf = getSeatSlotTransform(seatedSeat, game.seatedSlot ?? 0);
          const eyeY = slotTf.y + SEAT_EYE_HEIGHT;
          _vDesiredCam.set(slotTf.x, eyeY, slotTf.z);
          camera.position.lerp(_vDesiredCam, 1 - Math.exp(-12 * dt));
          const cosP = Math.cos(game.fpvPitch);
          _vCamTarget.set(
            slotTf.x - Math.sin(game.camYaw) * cosP * 16,
            eyeY + Math.sin(game.fpvPitch) * 16,
            slotTf.z - Math.cos(game.camYaw) * cosP * 16
          );
          camera.lookAt(_vCamTarget);
        } else if (game.spectatorCamMode === 'trackside') {
          const anchor =
            podraceCtrl.tracksideCamAnchors[game.tracksideIdx] ?? podraceCtrl.tracksideCamAnchors[0];
          const kTrack = 1 - Math.exp(-8 * dt);
          camera.position.lerp(anchor, kTrack);
          const trackLeader = podraceCtrl.racers.find((r) => r.rank === 1) ?? activeFollowPod;
          if (trackLeader) {
            _vCamTarget.lerp(trackLeader.pos, kTrack);
          }
          camera.lookAt(_vCamTarget);
        } else if (activeFollowPod) {
          _vDesiredCam
            .copy(activeFollowPod.pos)
            .addScaledVector(activeFollowPod.tangent, -6.2)
            .add(_vFollowOffset);
          camera.position.lerp(_vDesiredCam, 1 - Math.exp(-11 * dt));
          _vCamTarget.copy(activeFollowPod.pos).addScaledVector(activeFollowPod.tangent, 8);
          camera.lookAt(_vCamTarget);
        }
      } else if (game.rideAnimTimer > 0) {
        // Brief speeder taxi departure pan-up effect
        _vDesiredCam.set(game.px + 4.5, game.py + 5.2, game.pz + 5.5);
        camera.position.lerp(_vDesiredCam, 1 - Math.exp(-5 * dt));
        _vCamTarget.set(game.px, game.py + 1.4, game.pz);
        camera.lookAt(_vCamTarget);
      } else if (game.firstPerson) {
        const isRidingFpv = game.zone === 'jundland' && game.vehicleState.mounted;
        const isWalkingFpv = !isRidingFpv && game.stridePhase > 0;
        const eyeBob = isRidingFpv
          ? Math.sin(elapsed * 8) * 0.01
          : isWalkingFpv
          ? Math.sin(game.stridePhase * 2) * 0.032
          : Math.sin(elapsed * 2.2) * 0.007;
        const eyeY = isRidingFpv
          ? game.py + (game.vehicleKind === 'swoop' ? 1.48 : 1.38) + eyeBob
          : game.py + 1.64 + eyeBob;
        camera.position.set(game.px, eyeY, game.pz);

        const cosP = Math.cos(game.fpvPitch);
        _vCamTarget.set(
          game.px - Math.sin(game.camYaw) * cosP * 10,
          eyeY + Math.sin(game.fpvPitch) * 10,
          game.pz - Math.cos(game.camYaw) * cosP * 10
        );
        camera.lookAt(_vCamTarget);

        const rk = game.recoilKick;
        const dDrop = (1 - game.drawBlend) * 0.28;
        const vAmt = Math.sin(THREE.MathUtils.clamp(game.ventTimer / 0.55, 0, 1) * Math.PI);
        const sprintTilt = isWalkingFpv && isSprintingNowRef.current && !game.adsHeld ? 1 : 0;
        const adsFpv = game.adsHeld && !game.downed && !isRidingFpv ? 1 : 0;
        const swayMult = adsFpv ? 0.35 : 1.0;
        const swayX = ((isWalkingFpv ? Math.cos(game.stridePhase) * 0.015 : Math.sin(elapsed * 1.4) * 0.003) + game.lookSwayX) * swayMult;
        const swayY = ((isWalkingFpv ? Math.abs(Math.sin(game.stridePhase)) * -0.018 : Math.sin(elapsed * 2.1) * 0.003) - game.lookSwayY) * swayMult;
        fpvBlasterGroup.position.set(
          THREE.MathUtils.lerp(0.19, 0.08, adsFpv) + swayX - sprintTilt * 0.045 - vAmt * 0.03,
          THREE.MathUtils.lerp(-0.155, -0.11, adsFpv) + swayY + rk * 0.028 - dDrop - sprintTilt * 0.02 + vAmt * 0.02,
          THREE.MathUtils.lerp(-0.52, -0.44, adsFpv) + rk * 0.075
        );
        fpvBlasterGroup.rotation.set(
          0.02 + rk * 0.2 - dDrop * 1.5 - sprintTilt * 0.14 + vAmt * 0.16,
          THREE.MathUtils.lerp(0.05, 0.01, adsFpv) + sprintTilt * 0.24 + vAmt * 0.34 - game.lookSwayX * 1.1 * swayMult,
          rk * 0.07 * (Math.sin(elapsed * 42) >= 0 ? 1 : -1) - sprintTilt * 0.24 + vAmt * 0.34
        );
        fpvBlaster.gunSlide.position.z = -rk * 0.032;
        // Two-handed Stormtrooper armored arms gripping the blaster
        fpvBlaster.leftHand.visible = true;
        fpvBlasterGroup.visible = game.firstPerson && !seatedSeat && game.drawBlend > 0.03;
      } else {
        const isRidingChase = game.zone === 'jundland' && game.vehicleState.mounted;
        if (isRidingChase) {
          const effCamDist = 6.8;
          _vCamTarget.set(game.px, game.py + 1.25, game.pz);
          const horizDist = Math.cos(game.camPitch) * effCamDist;
          const vertDist = Math.sin(game.camPitch) * effCamDist;
          _vDesiredCam.set(
            game.px + Math.sin(game.camYaw) * horizDist,
            game.py + 1.75 + vertDist,
            game.pz + Math.cos(game.camYaw) * horizDist
          );
          const terrainCamY = getGroundHeight(game.zone, _vDesiredCam.x, _vDesiredCam.z) + 0.9;
          if (_vDesiredCam.y < terrainCamY) _vDesiredCam.y = terrainCamY;
        } else {
          // Modern Battlefront-style over-the-shoulder 3rd-person camera
          const isTightInterior = game.zone === 'cantina' || game.zone === 'player_house';
          const aspectScale = THREE.MathUtils.clamp(camera.aspect / 1.35, 0.68, 1.0);
          const baseShoulder = isOnFootAds ? 0.56 : isOnFootCombatCam ? 0.58 : 0.62;
          const desiredShoulder = baseShoulder * aspectScale * game.shoulderSide;
          const desiredDist = isOnFootAds
            ? isTightInterior
              ? 1.72
              : 1.88
            : isOnFootCombatCam
            ? isTightInterior
              ? 2.15
              : 2.35
            : isOnFootSprintCam
            ? isTightInterior
              ? 2.85
              : 3.55
            : isTightInterior
            ? 2.55
            : 3.25;
          const desiredPivotY = game.downed
            ? 0.85
            : game.crouching
            ? isOnFootAds
              ? 1.14
              : 1.1
            : isOnFootAds
            ? 1.54
            : isTightInterior
            ? 1.44
            : 1.48;

          const smoothK = 1 - Math.exp(-13 * dt);
          if (game.snapCamera) {
            game.shoulderOffsetCur = desiredShoulder;
            game.camDistCur = desiredDist;
            game.pivotYCur = desiredPivotY;
          } else {
            game.shoulderOffsetCur += (desiredShoulder - game.shoulderOffsetCur) * smoothK;
            game.camDistCur += (desiredDist - game.camDistCur) * smoothK;
            game.pivotYCur += (desiredPivotY - game.pivotYCur) * smoothK;
          }

          const cosP = Math.cos(game.camPitch);
          const sinP = Math.sin(game.camPitch);
          const sinY = Math.sin(game.camYaw);
          const cosY = Math.cos(game.camYaw);
          // Horizontal camera right vector & full 3D look direction
          _vRight.set(cosY, 0, -sinY);
          _vForward.set(-sinY * cosP, -sinP, -cosY * cosP);

          // Offset pivot sideways past the trooper's shoulder so center crosshair is clear
          _vCamPivot.set(
            game.px + _vRight.x * game.shoulderOffsetCur,
            game.py + game.pivotYCur,
            game.pz + _vRight.z * game.shoulderOffsetCur
          );
          _vDesiredCam.copy(_vCamPivot).addScaledVector(_vForward, -game.camDistCur);

          // Look straight down the over-the-shoulder crosshair line (zero parallax skew)
          _vCamTarget.copy(_vCamPivot).addScaledVector(_vForward, 24);

          // Smooth radial / planar wall pullback toward the shoulder pivot
          const pullTowardsPivot = (frac: number) => {
            const t = THREE.MathUtils.clamp(frac, 0.22, 1.0);
            _vDesiredCam.lerpVectors(_vCamPivot, _vDesiredCam, t);
          };

          if (game.zone === 'cantina') {
            if (hasCustomCantinaGlb) {
              if (_vDesiredCam.x < -9.2 && Math.abs(_vDesiredCam.x - _vCamPivot.x) > 0.01) {
                pullTowardsPivot((-9.2 - _vCamPivot.x) / (_vDesiredCam.x - _vCamPivot.x));
              } else if (_vDesiredCam.x > 8.0 && Math.abs(_vDesiredCam.x - _vCamPivot.x) > 0.01) {
                pullTowardsPivot((8.0 - _vCamPivot.x) / (_vDesiredCam.x - _vCamPivot.x));
              }
              if (_vDesiredCam.z < -16.1 && Math.abs(_vDesiredCam.z - _vCamPivot.z) > 0.01) {
                pullTowardsPivot((-16.1 - _vCamPivot.z) / (_vDesiredCam.z - _vCamPivot.z));
              } else if (_vDesiredCam.z > 16.6 && Math.abs(_vDesiredCam.z - _vCamPivot.z) > 0.01) {
                pullTowardsPivot((16.6 - _vCamPivot.z) / (_vDesiredCam.z - _vCamPivot.z));
              }
              _vDesiredCam.y = THREE.MathUtils.clamp(_vDesiredCam.y, 0.55, 3.45);
            } else {
              const camR = Math.hypot(_vDesiredCam.x, _vDesiredCam.z);
              if (camR > 10.6) pullTowardsPivot(10.6 / camR);
              _vDesiredCam.y = THREE.MathUtils.clamp(_vDesiredCam.y, 0.65, 5.2);
            }
          } else if (game.zone === 'player_house') {
            const maxR = PLAYER_HOUSE_RADIUS - 0.85;
            const camR = Math.hypot(_vDesiredCam.x, _vDesiredCam.z);
            if (camR > maxR) pullTowardsPivot(maxR / camR);
            _vDesiredCam.y = THREE.MathUtils.clamp(_vDesiredCam.y, 0.65, 5.4);
          } else if (game.zone === 'casino') {
            const camR = Math.hypot(_vDesiredCam.x, _vDesiredCam.z);
            if (camR > 31.8) pullTowardsPivot(31.8 / camR);
            _vDesiredCam.y = THREE.MathUtils.clamp(_vDesiredCam.y, game.py + 0.55, 20.0);
          } else if (game.zone === 'jabbas_palace') {
            if (game.py < -3.5) {
              _vDesiredCam.x = THREE.MathUtils.clamp(_vDesiredCam.x, -15.2, 15.2);
              _vDesiredCam.z = THREE.MathUtils.clamp(_vDesiredCam.z, -15.2, 15.2);
              _vDesiredCam.y = THREE.MathUtils.clamp(_vDesiredCam.y, -10.2, -3.0);
            } else {
              _vDesiredCam.x = THREE.MathUtils.clamp(_vDesiredCam.x, -23.0, 17.2);
              _vDesiredCam.z = THREE.MathUtils.clamp(_vDesiredCam.z, -17.2, 32.0);
              _vDesiredCam.y = THREE.MathUtils.clamp(_vDesiredCam.y, game.py + 0.55, game.pz > 12 ? 6.8 : 9.4);
            }
          } else {
            const terrainCamY = getGroundHeight(game.zone, _vDesiredCam.x, _vDesiredCam.z) + 0.55;
            if (_vDesiredCam.y < terrainCamY) _vDesiredCam.y = terrainCamY;
            if (
              game.zone === 'spaceport' &&
              Math.abs(_vDesiredCam.x) < 4.6 &&
              _vDesiredCam.z > 10.4 &&
              _vDesiredCam.z < 14.5
            ) {
              _vDesiredCam.z = 10.4;
            } else if (game.zone === 'mos_espa') {
              _vDesiredCam.z = THREE.MathUtils.clamp(_vDesiredCam.z, 42.2, 86.2);
              _vDesiredCam.x = THREE.MathUtils.clamp(_vDesiredCam.x, -23.5, 23.5);
            }
          }
        }

        if (game.snapCamera || _vCamTargetCur.lengthSq() < 0.01) {
          camera.position.copy(_vDesiredCam);
          _vCamTargetCur.copy(_vCamTarget);
          game.snapCamera = false;
        } else {
          // Spring-arm follow: elastic trailing when running/walking, tighter when ADS
          const posLerpRate = isRidingChase ? 8.5 : isOnFootAds ? 14.0 : isMoving ? 5.6 : 7.8;
          camera.position.lerp(_vDesiredCam, 1 - Math.exp(-posLerpRate * dt));
        }
        if (game.zone !== 'cantina' && game.zone !== 'player_house' && game.zone !== 'casino' && game.zone !== 'jabbas_palace') {
          const terrainMinY = getGroundHeight(game.zone, camera.position.x, camera.position.z) + 0.45;
          if (camera.position.y < terrainMinY) camera.position.y = terrainMinY;
        }
        const lookLerpRate = isRidingChase ? 9.0 : isOnFootAds ? 16.0 : 8.5;
        _vCamTargetCur.lerp(_vCamTarget, 1 - Math.exp(-lookLerpRate * dt));
        camera.lookAt(_vCamTargetCur);
      }

      // Apply subtle high-frequency turbine vibration when pods blast past the stands
      if (game.zone === 'mos_espa' && podraceCtrl.cameraShake > 0.004 && !game.paused) {
        const s = podraceCtrl.cameraShake;
        camera.position.x += Math.sin(elapsed * 58) * s * 0.42;
        camera.position.y += Math.cos(elapsed * 73) * s * 0.34;
      }

      // ----------------------------------------------------------------------
      // TARGET LOCK-ON RETICLE & HUD SNAPSHOT (adaptive cadence per player)
      // ----------------------------------------------------------------------
      hudAccumulator += dt;
      if (
        game.forceHudFlush ||
        (startedRef.current && !game.paused && hudAccumulator >= perfCfg.hudIntervalSec)
      ) {
        hudAccumulator = 0;
        game.forceHudFlush = false;

        let bestTarget: typeof currentLockTarget = null;
        let bestScore = Infinity;

        if (!game.seatedSeatId && !game.downed) {
          // Priority 1: Downed teammates needing revival
          remoteActors.forEach((entry) => {
            if (entry.state.zone !== game.zone) return;
            if (!entry.state.downed && entry.state.hp > 0) return;
            const dRev = Math.hypot(entry.rx - game.px, entry.rz - game.pz);
            if (dRev <= 4.2 && dRev < bestScore) {
              bestScore = dRev;
              bestTarget = {
                kind: 'revive_player',
                id: entry.state.id,
                pos: new THREE.Vector3(entry.rx, entry.ry + 1.05, entry.rz),
                label: `Downed: ${entry.state.name}`,
                prompt: '[SPACE / USE] Revive Teammate',
              };
            }
          });

          // Priority 2: Claimable instanced Loot Caches
          lootDropVisuals.forEach((entry) => {
            if (entry.zone !== game.zone) return;
            const dLoot = Math.hypot(entry.dto.x - game.px, entry.dto.z - game.pz);
            if (dLoot <= 4.4 && dLoot < bestScore) {
              bestScore = dLoot;
              bestTarget = {
                kind: 'loot_drop',
                id: entry.dto.id,
                pos: new THREE.Vector3(entry.dto.x, entry.dto.y + 1.05, entry.dto.z),
                label: entry.dto.label,
                prompt: `[SPACE / USE] Claim ${entry.dto.rarity === 'raid' ? 'Raid Trophy' : 'Loot'}`,
              };
            }
          });

          // Friendly NPCs
          Object.values(NPCS).forEach((npc) => {
            if (npc.zone !== game.zone) return;
            if (game.zone === 'jabbas_palace' && Math.abs(npc.pos[1] - game.py) > 4.0) return;
            const d = Math.hypot(npc.pos[0] - game.px, npc.pos[2] - game.pz);
            if (d <= npc.interactRadius && d < bestScore) {
              bestScore = d;
              bestTarget = {
                kind: 'npc',
                id: npc.id,
                pos: new THREE.Vector3(npc.pos[0], npc.pos[1] + 1.65, npc.pos[2]),
                label: npc.name,
                prompt: '[SPACE] Talk / Inspect',
              };
            }
          });

          // Zone Doors & Interactables per Zone
          if (game.zone === 'cantina') {
            const dDoor = Math.hypot(0 - game.px, -13.0 - game.pz);
            if (dDoor < 4.2 && dDoor < bestScore) {
              bestScore = dDoor;
              bestTarget = {
                kind: 'door',
                id: 'cantina_exit',
                pos: new THREE.Vector3(0, 1.8, -13.6),
                label: 'Spaceport Exit',
                prompt: '[SPACE] Exit to Spaceport',
              };
            }
          } else if (game.zone === 'player_house') {
            const dExit = Math.hypot(PLAYER_HOUSE_EXIT_POS.x - game.px, PLAYER_HOUSE_EXIT_POS.z - game.pz);
            if (dExit < 3.6 && dExit < bestScore) {
              bestScore = dExit;
              bestTarget = {
                kind: 'door',
                id: 'player_house_exit',
                pos: new THREE.Vector3(PLAYER_HOUSE_EXIT_POS.x, 1.8, PLAYER_HOUSE_EXIT_POS.z),
                label: 'Homestead Exit',
                prompt: '[SPACE] Exit Outside',
              };
            }
            if (!placingItemIdRef.current) {
              for (const it of getActiveHouseItems()) {
                const def = HOUSE_ITEM_MAP[it.itemId];
                if (!def) continue;
                const canSelect = decorateOpenRef.current && !visitingOwnerIdRef.current;
                if (!canSelect && !def.interactive) continue;
                const dIt = Math.hypot(it.x - game.px, it.z - game.pz);
                const reach = Math.max(3.2, def.footprintRadius + 1.8);
                if (dIt < reach && dIt < bestScore) {
                  bestScore = dIt;
                  bestTarget = {
                    kind: 'house_item',
                    id: it.uid,
                    pos: new THREE.Vector3(it.x, 1.4, it.z),
                    label: def.name,
                    prompt: canSelect
                      ? '[SPACE] Select / Edit Item'
                      : def.interactive === 'stash'
                      ? '[SPACE] Open Stash Vault'
                      : def.interactive === 'droid_bay'
                      ? '[SPACE] Customize Droid'
                      : def.interactive === 'jukebox'
                      ? '[SPACE] Open Jukebox'
                      : '[SPACE] Play Sabacc',
                  };
                }
              }
            }
          } else if (game.zone === 'spaceport') {
            const spPlot = HOUSING_PLOTS.spaceport;
            const dHome = Math.hypot(spPlot.doorX - game.px, spPlot.doorZ - game.pz);
            if (dHome < 4.5 && dHome < bestScore) {
              bestScore = dHome;
              bestTarget = {
                kind: 'house_door',
                id: 'spaceport',
                pos: new THREE.Vector3(spPlot.doorX, 1.9, spPlot.doorZ),
                label: spPlot.name,
                prompt: '[SPACE] Homestead Door',
              };
            }
            const spStore = FURNITURE_STORES.spaceport;
            const dStore = Math.hypot(spStore.x - game.px, spStore.z - game.pz);
            if (dStore < 4.2 && dStore < bestScore) {
              bestScore = dStore;
              bestTarget = {
                kind: 'furniture_store',
                id: spStore.id,
                pos: new THREE.Vector3(spStore.x, 1.8, spStore.z),
                label: spStore.name,
                prompt: `[SPACE] Visit ${spStore.name}`,
              };
            }
            const dDoor = Math.hypot(0 - game.px, 10.6 - game.pz);
            if (game.pz <= 14.5 && dDoor < 4.2 && dDoor < bestScore) {
              bestScore = dDoor;
              bestTarget = {
                kind: 'door',
                id: 'cantina_enter',
                pos: new THREE.Vector3(0, 1.8, 10.7),
                label: "Chalmun's Cantina",
                prompt: '[SPACE] Enter Cantina',
              };
            }

            // Spaceport City Gate Speeder Taxi Stand
            const dTaxi = Math.hypot(24.0 - game.px, 10.5 - game.pz);
            if (dTaxi < 5.4 && dTaxi < bestScore) {
              bestScore = dTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'spaceport_taxi',
                pos: new THREE.Vector3(24.0, 1.7, 10.0),
                label: 'City Gate Speeder Taxi',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // North Dune Canyon Gate (Walk directly to Jundland Wastes)
            const dNorthDunes = Math.hypot(0 - game.px, -64.5 - game.pz);
            if (dNorthDunes < 5.6 && dNorthDunes < bestScore) {
              bestScore = dNorthDunes;
              bestTarget = {
                kind: 'door',
                id: 'spaceport_wastes_gate',
                pos: new THREE.Vector3(0, getDesertHeight(0, -64.5) + 2.2, -64.5),
                label: 'Jundland Wastes Dune Gate',
                prompt: '[SPACE / USE] Enter Jundland Dunes',
              };
            }

            // Krayt's Luck Casino Entrance Door
            const dCasino = Math.hypot(
              eisleyExpansion.casinoPortalPos.x - game.px,
              eisleyExpansion.casinoPortalPos.z - game.pz
            );
            if (dCasino < 4.8 && dCasino < bestScore) {
              bestScore = dCasino;
              bestTarget = {
                kind: 'door',
                id: 'casino_enter',
                pos: eisleyExpansion.casinoPortalPos.clone(),
                label: "Krayt's Luck Casino",
                prompt: '[SPACE / USE] Enter Casino',
              };
            }
          } else if (game.zone === 'casino') {
            if (game.py < 2.2) {
              const dExit = Math.hypot(0 - game.px, -28.0 - game.pz);
              if (dExit < 5.2 && dExit < bestScore) {
                bestScore = dExit;
                bestTarget = {
                  kind: 'door',
                  id: 'casino_exit',
                  pos: new THREE.Vector3(0, 1.8, -28.2),
                  label: 'Spaceport Exit',
                  prompt: '[SPACE / USE] Exit to Mos Eisley',
                };
              }
            }
            for (const bar of casinoData.bars) {
              if (Math.abs(bar.y - game.py) > 2.4) continue;
              const dBar = Math.hypot(bar.x - game.px, bar.z - game.pz);
              if (dBar < 4.6 && dBar < bestScore) {
                bestScore = dBar;
                bestTarget = {
                  kind: 'casino_bar',
                  id: bar.id,
                  pos: new THREE.Vector3(bar.x, bar.y + 1.65, bar.z),
                  label: `${bar.label} · ${bar.drinkName}`,
                  prompt: `[SPACE / USE] Buy ${bar.drinkName} (${bar.cost} CR)`,
                };
              }
            }
            for (const sm of casinoData.slotMachines) {
              if (Math.abs(sm.pos.y - game.py) > 2.2) continue;
              const dSlot = Math.hypot(sm.pos.x - game.px, sm.pos.z - game.pz);
              if (dSlot < 3.2 && dSlot < bestScore) {
                bestScore = dSlot;
                bestTarget = {
                  kind: 'slot_machine',
                  id: sm.id,
                  pos: sm.pos.clone().add(new THREE.Vector3(0, 1.6, 0)),
                  label: `Czerka Slot Machine (${sm.cost} CR)`,
                  prompt: `[SPACE / USE] Spin Slots (${sm.cost} CR)`,
                };
              }
            }
            for (const tp of casinoData.tablePositions) {
              if (Math.abs(tp.y - game.py) > 2.4) continue;
              const dtbl = Math.hypot(tp.x - game.px, tp.z - game.pz);
              if (dtbl < 4.8 && dtbl < bestScore) {
                bestScore = dtbl;
                const occ = sabaccOccupancyRef.current[tp.engineTableId] ?? 0;
                const occLabel = occ > 0 ? ` · ${occ}/4 Seated` : ' · Open Table';
                bestTarget = {
                  kind: 'sabacc',
                  id: tp.id,
                  pos: new THREE.Vector3(tp.x, tp.y + 1.65, tp.z),
                  label: `${tp.label}${occLabel}`,
                  prompt: occ > 0 ? `[SPACE / USE] Join Sabacc (${occ}/4)` : '[SPACE / USE] Play Sabacc',
                };
              }
            }
          } else if (game.zone === 'jundland') {
            const jlStore = FURNITURE_STORES.jundland;
            const dStore = Math.hypot(jlStore.x - game.px, jlStore.z - game.pz);
            if (dStore < 4.2 && dStore < bestScore) {
              bestScore = dStore;
              bestTarget = {
                kind: 'furniture_store',
                id: jlStore.id,
                pos: new THREE.Vector3(jlStore.x, getJundlandHeight(jlStore.x, jlStore.z) + 1.8, jlStore.z),
                label: jlStore.name,
                prompt: `[SPACE] Visit ${jlStore.name}`,
              };
            }
            // South Outpost Taxi Stand
            const dSouthTaxi = Math.hypot(-6.5 - game.px, 40.5 - game.pz);
            if (dSouthTaxi < 4.6 && dSouthTaxi < bestScore) {
              bestScore = dSouthTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'jundland_south_taxi',
                pos: new THREE.Vector3(-6.5, getJundlandHeight(-6.5, 40.5) + 1.8, 40.5),
                label: 'Wastes Outpost Taxi',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // North Desert Skipper near Mos Espa Gate
            const dNorthTaxi = Math.hypot(8.2 - game.px, -57.5 - game.pz);
            if (dNorthTaxi < 4.6 && dNorthTaxi < bestScore) {
              bestScore = dNorthTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'jundland_north_taxi',
                pos: new THREE.Vector3(8.2, getJundlandHeight(8.2, -57.5) + 1.8, -57.5),
                label: 'Desert Skipper Shuttle',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // South Mos Eisley City Return Gate
            const dEisleyGate = Math.hypot(0 - game.px, 46.5 - game.pz);
            if (dEisleyGate < 5.6 && dEisleyGate < bestScore) {
              bestScore = dEisleyGate;
              bestTarget = {
                kind: 'door',
                id: 'jundland_eisley_gate',
                pos: new THREE.Vector3(0, getJundlandHeight(0, 46.5) + 2.2, 46.5),
                label: 'Mos Eisley City Gate',
                prompt: '[SPACE / USE] Return to Mos Eisley',
              };
            }

            // North Mos Espa Canyon Gate
            const dGate = Math.hypot(0 - game.px, -63.8 - game.pz);
            if (dGate < 4.8 && dGate < bestScore) {
              bestScore = dGate;
              bestTarget = {
                kind: 'door',
                id: 'jundland_mos_espa_gate',
                pos: new THREE.Vector3(0, getJundlandHeight(0, -64) + 2.1, -64.0),
                label: 'Mos Espa Canyon Gate',
                prompt: '[SPACE / USE] Enter Mos Espa Arena',
              };
            }

            // Jabba's Palace Tilted Great Blast Door
            const dPalaceDoor = Math.hypot(
              JABBA_PALACE_DOOR_POS.x - game.px,
              JABBA_PALACE_DOOR_POS.z - game.pz
            );
            if (dPalaceDoor < 5.6 && dPalaceDoor < bestScore) {
              bestScore = dPalaceDoor;
              bestTarget = {
                kind: 'door',
                id: 'jabba_palace_enter',
                pos: new THREE.Vector3(JABBA_PALACE_DOOR_POS.x, JABBA_PALACE_DOOR_POS.y + 2.2, JABBA_PALACE_DOOR_POS.z),
                label: "Jabba's Great Blast Door",
                prompt: "[SPACE / USE] Enter Jabba's Palace",
              };
            }

            // Smuggled Droid Shipment Crate (available whenever quest stage < 2)
            if (game.droidQuestStage < 2) {
              const dShip = Math.hypot(DROID_SHIPMENT_POS.x - game.px, DROID_SHIPMENT_POS.z - game.pz);
              if (dShip < 4.5 && dShip < bestScore) {
                bestScore = dShip;
                bestTarget = {
                  kind: 'droid_shipment',
                  id: 'droid_shipment',
                  pos: new THREE.Vector3(
                    DROID_SHIPMENT_POS.x,
                    getJundlandHeight(DROID_SHIPMENT_POS.x, DROID_SHIPMENT_POS.z) + 1.4,
                    DROID_SHIPMENT_POS.z
                  ),
                  label: 'Stolen Droid Shipment',
                  prompt: '[SPACE / USE] Recover Shipment',
                };
              }
            }

            // Outpost Speeder Rental Garage Pads
            for (const pad of jundlandData.garagePads) {
              const dPad = Math.hypot(pad.x - game.px, pad.z - game.pz);
              if (dPad < 6.4 && dPad < bestScore) {
                bestScore = dPad;
                bestTarget = {
                  kind: 'garage',
                  id: pad.id,
                  pos: new THREE.Vector3(pad.x, pad.y + 1.8, pad.z),
                  label: pad.name,
                  prompt: '[SPACE / USE] Rent / Switch Craft',
                };
              }
            }

            // Jawa Sandcrawler Salvage & Barter Terminal
            const jt = jundlandData.jawaShopTrigger;
            const dJawa = Math.hypot(jt.x - game.px, jt.z - game.pz);
            if (dJawa < Math.max(jt.radius, 5.8) && dJawa < bestScore) {
              bestScore = dJawa;
              bestTarget = {
                kind: 'jawa_shop',
                id: 'jawa_sandcrawler',
                pos: new THREE.Vector3(jt.x, jt.y + 1.7, jt.z),
                label: 'Clan Hetnik Sandcrawler Depot',
                prompt: '[SPACE / USE] Barter & Buy Upgrades',
              };
            }

            // Ben Kenobi's Hermitage Overlook
            const dKenobi = Math.hypot(58 - game.px, -72 - game.pz);
            if (dKenobi < 6.6 && dKenobi < bestScore) {
              bestScore = dKenobi;
              bestTarget = {
                kind: 'kenobi_hut',
                id: 'kenobi_hut',
                pos: new THREE.Vector3(58, getJundlandHeight(58, -72) + 2.0, -72),
                label: "Ben Kenobi's Hermitage",
                prompt: '[SPACE / USE] Inspect Hermitage',
              };
            }

            // Acid-Scarred Hutt Strongbox on the Carkoon Rim
            if (game.carkoonBountyStage === 1) {
              const dBox = Math.hypot(CARKOON_STRONGBOX_POS.x - game.px, CARKOON_STRONGBOX_POS.z - game.pz);
              if (dBox < 4.5 && dBox < bestScore) {
                const vekkarAlive = Boolean(
                  jundlandData.enemies.find((e) => e.id === 'carkoon_skiffmaster')?.alive
                );
                const locked = vekkarAlive && !game.skiffmasterDefeatedForBounty;
                bestScore = dBox;
                bestTarget = {
                  kind: 'carkoon_strongbox',
                  id: 'carkoon_strongbox',
                  pos: new THREE.Vector3(
                    CARKOON_STRONGBOX_POS.x,
                    getJundlandHeight(CARKOON_STRONGBOX_POS.x, CARKOON_STRONGBOX_POS.z) + 1.4,
                    CARKOON_STRONGBOX_POS.z
                  ),
                  label: 'Acid-Scarred Hutt Strongbox',
                  prompt: locked ? '[Defeat Vekkar First]' : '[SPACE / USE] Pry Open Strongbox',
                };
              }
            }

            // Canyon Speeder Time Trial Console Pylon
            if (!game.timeTrial.active) {
              const dPylon = Math.hypot(TIME_TRIAL_PYLON_POS.x - game.px, TIME_TRIAL_PYLON_POS.z - game.pz);
              if (dPylon < 4.4 && dPylon < bestScore) {
                bestScore = dPylon;
                bestTarget = {
                  kind: 'time_trial_pylon',
                  id: 'time_trial_pylon',
                  pos: new THREE.Vector3(
                    TIME_TRIAL_PYLON_POS.x,
                    getJundlandHeight(TIME_TRIAL_PYLON_POS.x, TIME_TRIAL_PYLON_POS.z) + 2.2,
                    TIME_TRIAL_PYLON_POS.z
                  ),
                  label: 'Canyon Speeder Time Trial',
                  prompt: '[SPACE / USE] Race & Leaderboard',
                };
              }
            }

            // Parked Personal Landspeeder / Swoop Bike
            if (game.vehicleParked && !game.vehicleState.mounted) {
              const dVeh = Math.hypot(game.vehicleState.x - game.px, game.vehicleState.z - game.pz);
              if (dVeh < 5.0 && dVeh < bestScore) {
                bestScore = dVeh;
                bestTarget = {
                  kind: 'vehicle',
                  id: 'local_vehicle',
                  pos: new THREE.Vector3(game.vehicleState.x, game.vehicleState.y + 1.2, game.vehicleState.z),
                  label: VEHICLE_SPECS[game.vehicleKind].name,
                  prompt: '[SPACE / G] Mount Craft',
                };
              }
            }
          } else if (game.zone === 'jabbas_palace') {
            if (game.py >= -3.5) {
              const dExit = Math.hypot(PALACE_EXIT_PORTAL_POS.x - game.px, PALACE_EXIT_PORTAL_POS.z - game.pz);
              if (dExit < 4.8 && dExit < bestScore) {
                bestScore = dExit;
                bestTarget = {
                  kind: 'door',
                  id: 'jabba_palace_exit',
                  pos: new THREE.Vector3(PALACE_EXIT_PORTAL_POS.x, 2.2, PALACE_EXIT_PORTAL_POS.z),
                  label: 'Palace Great Blast Door',
                  prompt: '[SPACE / USE] Exit to Courtyard',
                };
              }
              const dGrateCtrl = Math.hypot(PALACE_GRATE_CONSOLE_POS.x - game.px, PALACE_GRATE_CONSOLE_POS.z - game.pz);
              if (dGrateCtrl < 3.6 && dGrateCtrl < bestScore) {
                bestScore = dGrateCtrl;
                bestTarget = {
                  kind: 'palace_grate_console',
                  id: 'palace_grate_console',
                  pos: new THREE.Vector3(PALACE_GRATE_CONSOLE_POS.x, 1.5, PALACE_GRATE_CONSOLE_POS.z),
                  label: 'Rancor Pit Trap Console',
                  prompt: '[SPACE / USE] Drop into Rancor Pit',
                };
              }
              const dCarb = Math.hypot(PALACE_HAN_CARBONITE_POS.x - game.px, PALACE_HAN_CARBONITE_POS.z - game.pz);
              if (dCarb < 4.2 && dCarb < bestScore) {
                bestScore = dCarb;
                bestTarget = {
                  kind: 'palace_carbonite',
                  id: 'palace_carbonite',
                  pos: new THREE.Vector3(PALACE_HAN_CARBONITE_POS.x, 2.2, PALACE_HAN_CARBONITE_POS.z),
                  label: 'Han Solo in Carbonite',
                  prompt: '[SPACE / USE] Inspect Carbonite Slab',
                };
              }
              if (!game.palaceCrateLooted) {
                const dCrate = Math.hypot(PALACE_DUNGEON_CRATE_POS.x - game.px, PALACE_DUNGEON_CRATE_POS.z - game.pz);
                if (dCrate < 3.6 && dCrate < bestScore) {
                  bestScore = dCrate;
                  bestTarget = {
                    kind: 'palace_dungeon_crate',
                    id: 'palace_dungeon_crate',
                    pos: new THREE.Vector3(PALACE_DUNGEON_CRATE_POS.x, 1.0, PALACE_DUNGEON_CRATE_POS.z),
                    label: 'Dungeon Salvage Cache',
                    prompt: '[SPACE / USE] Loot Salvage',
                  };
                }
              }
            } else {
              const dLift = Math.hypot(PALACE_PIT_LIFT_POS.x - game.px, PALACE_PIT_LIFT_POS.z - game.pz);
              if (dLift < 4.2 && dLift < bestScore) {
                bestScore = dLift;
                bestTarget = {
                  kind: 'palace_pit_lift',
                  id: 'palace_pit_lift',
                  pos: new THREE.Vector3(PALACE_PIT_LIFT_POS.x, -9.4, PALACE_PIT_LIFT_POS.z),
                  label: 'Pit Maintenance Lift',
                  prompt: '[SPACE / USE] Ascend to Throne Room',
                };
              }
              const dGateSw = Math.hypot(PALACE_GATE_SWITCH_POS.x - game.px, PALACE_GATE_SWITCH_POS.z - game.pz);
              if (dGateSw < 4.2 && dGateSw < bestScore) {
                bestScore = dGateSw;
                bestTarget = {
                  kind: 'palace_gate_switch',
                  id: 'palace_gate_switch',
                  pos: new THREE.Vector3(PALACE_GATE_SWITCH_POS.x, -9.2, PALACE_GATE_SWITCH_POS.z),
                  label: 'Cavern Spiked Gate Switch',
                  prompt:
                    rancorState.gateCooldown > 0
                      ? `[Recharging ${Math.ceil(rancorState.gateCooldown)}s]`
                      : '[SPACE / USE] Slam Spiked Gate!',
                };
              }
            }
          } else if (game.zone === 'mos_espa') {
            const meStore = FURNITURE_STORES.mos_espa;
            const dStore = Math.hypot(meStore.x - game.px, meStore.z - game.pz);
            if (dStore < 4.2 && dStore < bestScore) {
              bestScore = dStore;
              bestTarget = {
                kind: 'furniture_store',
                id: meStore.id,
                pos: new THREE.Vector3(meStore.x, getMosEspaHeight(meStore.x, meStore.z) + 1.8, meStore.z),
                label: meStore.name,
                prompt: `[SPACE] Visit ${meStore.name}`,
              };
            }
            // Ground-Floor Podrace Bookie & Betting Terminal
            const dBookie = Math.hypot(-4.6 - game.px, 49.5 - game.pz);
            if (dBookie < 4.5 && dBookie < bestScore) {
              bestScore = dBookie;
              bestTarget = {
                kind: 'bookie',
                id: 'podrace_bookie',
                pos: new THREE.Vector3(-4.6, 1.8, 49.5),
                label: 'Podrace Bookie Terminal',
                prompt: '[SPACE / USE] Open Betting Slip',
              };
            }

            // Single Ground-Floor Arena Seat Ticket Vendor Booth
            const dTicket = Math.hypot(4.6 - game.px, 49.5 - game.pz);
            if (dTicket < 4.6 && dTicket < bestScore) {
              bestScore = dTicket;
              bestTarget = {
                kind: 'ticket',
                id: 'arena_ticket_vendor',
                pos: new THREE.Vector3(4.6, 1.8, 49.5),
                label: 'Arena Seat Ticket Vendor',
                prompt: '[SPACE / USE] Buy Grandstand Ticket',
              };
            }

            // Ground-Floor Mos Espa City Speeder Taxi Stand
            const dArenaTaxi = Math.hypot(10.5 - game.px, 75.5 - game.pz);
            if (dArenaTaxi < 4.6 && dArenaTaxi < bestScore) {
              bestScore = dArenaTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'mos_espa_taxi',
                pos: new THREE.Vector3(10.5, 1.7, 75.5),
                label: 'Mos Espa Speeder Taxi',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // South City Return Canyon Gate to Jundland Wastes
            const dWastesGate = Math.hypot(0 - game.px, 89.5 - game.pz);
            if (dWastesGate < 4.4 && dWastesGate < bestScore) {
              bestScore = dWastesGate;
              bestTarget = {
                kind: 'door',
                id: 'mos_espa_wastes_gate',
                pos: new THREE.Vector3(0, 2.0, 89.5),
                label: 'Jundland Canyon Gate',
                prompt: '[SPACE / USE] Return to Wastes',
              };
            }

            // Mos Espa Homestead Plot Door
            const mePlot = HOUSING_PLOTS.mos_espa;
            const dMeHome = Math.hypot(mePlot.doorX - game.px, mePlot.doorZ - game.pz);
            if (dMeHome < 4.6 && dMeHome < bestScore) {
              bestScore = dMeHome;
              bestTarget = {
                kind: 'house_door',
                id: 'mos_espa',
                pos: new THREE.Vector3(mePlot.doorX, 1.9, mePlot.doorZ),
                label: mePlot.name,
                prompt: '[SPACE] Homestead Door',
              };
            }
          }

          // Supply Crates (Spaceport & Jundland Wastes); enemies are NEVER auto-locked
          if (game.zone === 'spaceport' || game.zone === 'jundland') {
            const activeCrates = game.zone === 'spaceport' ? crates : jundlandData.crates;
            for (const c of activeCrates) {
              if (c.looted) continue;
              const dC = Math.hypot(c.x - game.px, c.z - game.pz);
              if (dC < 3.4 && dC < bestScore) {
                bestScore = dC;
                bestTarget = {
                  kind: 'crate',
                  id: c.id,
                  pos: new THREE.Vector3(c.x, c.mesh.position.y + 0.6, c.z),
                  label: 'Supply Crate',
                  prompt: '[SPACE] Open / [Click] Blast',
                };
              }
            }
          }

          // Nearby connected players (lowest priority after NPCs, doors, terminals, loot, and crates)
          if (!bestTarget) {
            let bestPlayerDist = 4.2;
            remoteActors.forEach((entry) => {
              if (entry.state.zone !== game.zone) return;
              if (entry.state.downed || entry.state.hp <= 0) return;
              const dp = Math.hypot(entry.rx - game.px, entry.rz - game.pz);
              if (dp <= bestPlayerDist) {
                bestPlayerDist = dp;
                bestTarget = {
                  kind: 'player',
                  id: entry.state.id,
                  pos: new THREE.Vector3(entry.rx, entry.ry + 1.65, entry.rz),
                  label: entry.state.name,
                  prompt: '[SPACE / USE] Inspect · Trade',
                };
              }
            });
          }
        }

        currentLockTarget = bestTarget;

        let lockReticle = {
          visible: false,
          x: 50,
          y: 50,
          label: '',
          prompt: '',
          isHostile: false,
        };
        if (bestTarget && !game.seatedSeatId) {
          _vProj.copy(bestTarget.pos).project(camera);
          if (_vProj.z < 1) {
            lockReticle = {
              visible: true,
              x: THREE.MathUtils.clamp((_vProj.x * 0.5 + 0.5) * 100, 10, 90),
              y: THREE.MathUtils.clamp((-_vProj.y * 0.5 + 0.5) * 100, 12, 86),
              label: bestTarget.label,
              prompt: bestTarget.prompt,
              isHostile: bestTarget.kind === 'enemy',
            };
          }
        }

        // Compute Quest Marker & Zone Objective Card (preserving WA-7 questStage flow!)
        let qx = 0;
        let qz = 0;
        let questTitle = 'Active Bounty';
        let questText = QUESTS.bounty_coil.stages[game.questStage]?.label ?? '';
        let questSubtext: string | null = null;

        if (game.zone === 'jundland') {
          if (game.timeTrial.active) {
            const gateDef = TIME_TRIAL_GATES[game.timeTrial.gateIndex] ?? TIME_TRIAL_GATES[0];
            questTitle = 'Canyon Time Trial';
            questText =
              game.timeTrial.countdown > 0
                ? `Hold at Start · Launch in ${Math.ceil(game.timeTrial.countdown)}...`
                : `Gate ${game.timeTrial.gateIndex + 1}/${TIME_TRIAL_GATES.length}: ${gateDef.label}`;
            questSubtext = formatRaceTimeMs(game.timeTrial.elapsedMs);
            qx = gateDef.x;
            qz = gateDef.z;
          } else if (game.carkoonBountyStage === 1) {
            questTitle = 'Leviathan of Carkoon';
            questText = QUESTS.carkoon_bounty.stages[1].label;
            questSubtext = game.discoveredMosEspa ? null : 'Mos Espa Gate due North';
            qx = CARKOON_STRONGBOX_POS.x;
            qz = CARKOON_STRONGBOX_POS.z;
          } else if (game.carkoonBountyStage === 2) {
            questTitle = 'Leviathan of Carkoon';
            questText = QUESTS.carkoon_bounty.stages[2].label;
            questSubtext = 'Climb sandstone switchback to Jabba Outer Courtyard';
            qx = JABBA_WARDEN_POS.x;
            qz = JABBA_WARDEN_POS.z;
          } else if (game.droidQuestStage === 1) {
            questTitle = 'Smuggled Droid Shipment';
            questText = QUESTS.droid_companion.stages[1].label;
            questSubtext = null;
            qx = DROID_SHIPMENT_POS.x;
            qz = DROID_SHIPMENT_POS.z;
          } else {
            questTitle = 'Jundland Crossing';
            questText = game.discoveredMosEspa
              ? 'Mos Espa Gate Ahead · Return Taxi Behind'
              : 'Cross the Jundland Wastes to Mos Espa Gate';
            questSubtext =
              game.questStage < 3
                ? `Bounty: ${QUESTS.bounty_coil.stages[game.questStage]?.label}`
                : game.carkoonBountyStage === 0
                ? "Visit Gorgath on Jabba's Outer Courtyard for Hutt Bounty"
                : null;
            qx = 0;
            qz = -64.0;
          }
        } else if (game.zone === 'jabbas_palace') {
          questTitle = "Jabba's Sanctum";
          if (game.py < -3.5) {
            questText = rancorState.alive
              ? 'Lure the Bull Rancor under the North Gate & slam the Switch—or blast it!'
              : 'Rancor Slain! Take the SW Maintenance Lift back up to Jabba!';
            questSubtext = rancorState.alive
              ? 'Green Switch on East Wall · Lift at (-14, 11)'
              : null;
            qx = rancorState.alive ? PALACE_GATE_SWITCH_POS.x : PALACE_PIT_LIFT_POS.x;
            qz = rancorState.alive ? PALACE_GATE_SWITCH_POS.z : PALACE_PIT_LIFT_POS.z;
          } else {
            questText = rancorState.defeatedEver && !game.jabbaRewardClaimed
              ? 'Report your Bull Rancor victory to Jabba on the Throne Dais!'
              : 'Explore the Throne Room, EV-9D9 Dungeon (West) & Rancor Pit below';
            questSubtext = 'Max Rebo Band (W) · Han Carbonite (E) · Center Floor Grate';
            qx = PALACE_JABBA_NPC_POS.x;
            qz = PALACE_JABBA_NPC_POS.z;
          }
        } else if (game.zone === 'mos_espa') {
          questTitle = 'Mos Espa Circuit';
          questText = game.seatedSeatId
            ? `Spectating Heat #${podraceCtrl.heatNumber} from the Stands`
            : game.pz > 57
            ? 'Enter the Grand Arena ahead & visit the Seat Ticket Vendor'
            : 'Buy a Seat Ticket or Bet at the Bookie Kiosk';
          questSubtext =
            game.questStage < 3
              ? `Bounty: ${QUESTS.bounty_coil.stages[game.questStage]?.label}`
              : null;
          qx = 4.6;
          qz = 49.5;
        } else if (game.questStage === 0) {
          if (game.zone === 'cantina') {
            qx = NPCS.bartender_droid.pos[0];
            qz = NPCS.bartender_droid.pos[2];
          } else {
            qx = 0;
            qz = 12.4;
          }
        } else if (game.questStage === 1) {
          if (game.zone === 'cantina') {
            qx = 0;
            qz = -13.5;
          } else {
            const skar = enemies.find((e) => e.id === 'captain_skar');
            qx = skar ? skar.x : 0;
            qz = skar ? skar.z : -54;
          }
        } else if (game.questStage === 2) {
          if (game.zone === 'spaceport') {
            qx = 0;
            qz = 12.4;
          } else {
            qx = NPCS.bartender_droid.pos[0];
            qz = NPCS.bartender_droid.pos[2];
          }
        } else {
          qx = game.zone === 'spaceport' ? 25.5 : 0;
          qz = game.zone === 'spaceport' ? 10.5 : -13.5;
        }

        const questDist = Math.round(Math.hypot(qx - game.px, qz - game.pz));

        // Build unified satellite map markers (single source of truth for BOTH full map & circular HUD radar)
        const radarRadius = game.zone === 'jundland' ? (game.hasRadarUpgrade ? 120 : 80) : 40;
        const mapMarkers: SatMapMarker[] = [];

        Object.values(NPCS).forEach((n) => {
          if (n.zone !== game.zone) return;
          if (game.zone === 'jabbas_palace' && Math.abs(n.pos[1] - game.py) > 4.0) return;
          if (n.id === 'droid_vendor') {
            mapMarkers.push({
              id: `npc_${n.id}`,
              zone: game.zone,
              x: n.pos[0],
              z: n.pos[2],
              label: n.name,
              subtitle: n.title,
              color: '#a855f7',
              kind: 'droid_vendor',
              group: 'npcs',
              clampOnRadar: true,
              priority: 5,
            });
            return;
          }
          mapMarkers.push({
            id: `npc_${n.id}`,
            zone: game.zone,
            x: n.pos[0],
            z: n.pos[2],
            label: n.name,
            subtitle: n.title,
            color: '#38bdf8',
            kind: 'npc',
            group: 'npcs',
            priority: 3,
          });
        });

        if (game.zone === 'spaceport' || game.zone === 'jundland') {
          const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
          activeEnemies.forEach((e) => {
            if (!e.alive) return;
            mapMarkers.push({
              id: `enemy_${e.id}`,
              zone: game.zone,
              x: e.x,
              z: e.z,
              label: e.name ?? 'Hostile',
              subtitle: 'Active threat',
              color: '#ef4444',
              kind: 'enemy',
              group: 'threats',
              priority: 4,
            });
          });
          if (game.zone === 'jundland' && kraytBossState.alive) {
            mapMarkers.push({
              id: 'boss_krayt',
              zone: 'jundland',
              x: kraytBossState.x,
              z: kraytBossState.z,
              label: kraytBossState.name,
              subtitle: 'World Boss',
              color: '#f97316',
              kind: 'enemy',
              group: 'threats',
              clampOnRadar: true,
              priority: 8,
            });
          }
          lootDropVisuals.forEach((entry) => {
            if (entry.zone !== game.zone) return;
            mapMarkers.push({
              id: `loot_${entry.dto.id}`,
              zone: game.zone,
              x: entry.dto.x,
              z: entry.dto.z,
              label: entry.dto.rarity === 'raid' ? 'Raid Loot Crate' : 'Loot Drop',
              subtitle: 'Collect before expiry',
              color: entry.dto.rarity === 'raid' ? '#fbbf24' : '#34d399',
              kind: 'loot',
              group: 'loot',
              clampOnRadar: true,
              priority: 6,
            });
          });
        }

        // Zone-specific Taxi, Gate, Casino, Palace & Landmark Markers
        if (game.zone === 'cantina') {
          mapMarkers.push({
            id: 'cantina_exit',
            zone: 'cantina',
            x: 0,
            z: -13.5,
            label: 'Exit to Mos Eisley',
            subtitle: 'Spaceport Courtyard',
            color: '#f59e0b',
            kind: 'door',
            group: 'transit',
            clampOnRadar: true,
            priority: 6,
            quickTravelDest: 'spaceport',
          });
        } else if (game.zone === 'spaceport') {
          mapMarkers.push(
            {
              id: 'sp_cantina_door',
              zone: 'spaceport',
              x: 0,
              z: 12.4,
              label: "Chalmun's Cantina",
              subtitle: 'Enter tavern interior',
              color: '#f59e0b',
              kind: 'door',
              group: 'transit',
              clampOnRadar: true,
              priority: 6,
            },
            {
              id: 'sp_jundland_gate',
              zone: 'spaceport',
              x: 0,
              z: -64.5,
              label: 'Jundland Wastes Gate',
              subtitle: 'Follow the amber canyon trail north',
              color: '#fb923c',
              kind: 'door',
              group: 'transit',
              clampOnRadar: true,
              priority: 9,
              quickTravelDest: 'jundland',
            },
            {
              id: 'sp_taxi_stand',
              zone: 'spaceport',
              x: 24.5,
              z: 10.5,
              label: 'Speeder Taxi Stand',
              subtitle: 'Travel to Wastes or Mos Espa',
              color: '#2dd4bf',
              kind: 'taxi',
              group: 'transit',
              clampOnRadar: true,
              priority: 7,
              quickTravelDest: 'jundland',
            },
            {
              id: 'sp_casino_door',
              zone: 'spaceport',
              x: eisleyExpansion.casinoPortalPos.x,
              z: eisleyExpansion.casinoPortalPos.z,
              label: "Krayt's Luck Casino",
              subtitle: 'Sabacc tables & slots',
              color: '#10b981',
              kind: 'casino',
              group: 'transit',
              clampOnRadar: true,
              priority: 6,
            },
            {
              id: 'sp_bay94',
              zone: 'spaceport',
              x: 66,
              z: 4,
              label: 'Docking Bay 94',
              subtitle: 'Smuggler freighter pad',
              color: '#f59e0b',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: true,
            },
            {
              id: 'sp_bay95',
              zone: 'spaceport',
              x: 72,
              z: 66,
              label: 'Docking Bay 95',
              subtitle: 'Heavy cargo slip',
              color: '#fb923c',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: true,
            },
            {
              id: 'sp_fountain',
              zone: 'spaceport',
              x: 0,
              z: 66,
              label: 'Fountain Square',
              subtitle: 'Market plaza hub',
              color: '#38bdf8',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: true,
            },
            {
              id: 'sp_alley',
              zone: 'spaceport',
              x: -64,
              z: 35,
              label: "Smuggler's Alley",
              subtitle: 'Shadowed western lanes',
              color: '#a855f7',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: true,
            },
            {
              id: 'sp_south_gate',
              zone: 'spaceport',
              x: 0,
              z: 102,
              label: 'South Perimeter Gate',
              subtitle: 'Town wall checkpoint',
              color: '#f87171',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: true,
            },
            {
              id: 'sp_upper_terrace',
              zone: 'spaceport',
              x: -23.5,
              z: 12,
              label: 'Upper Terrace',
              subtitle: 'Elevated lookout',
              color: '#fbbf24',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: true,
            },
            {
              id: 'sp_home_plot',
              zone: 'spaceport',
              x: HOUSING_PLOTS.spaceport.doorX,
              z: HOUSING_PLOTS.spaceport.doorZ,
              label: HOUSING_PLOTS.spaceport.name,
              subtitle: housingRef.current.claimed && housingRef.current.plotId === 'spaceport' ? 'Your Homestead' : 'Claim / Relocate Plot',
              color: '#34d399',
              kind: 'door',
              group: 'landmarks',
              clampOnRadar: housingRef.current.claimed && housingRef.current.plotId === 'spaceport',
              priority: 7,
            }
          );
        } else if (game.zone === 'player_house') {
          mapMarkers.push({
            id: 'ph_exit',
            zone: 'player_house',
            x: PLAYER_HOUSE_EXIT_POS.x,
            z: PLAYER_HOUSE_EXIT_POS.z,
            label: 'Exit Homestead',
            subtitle: 'Return outside',
            color: '#f59e0b',
            kind: 'door',
            group: 'transit',
            clampOnRadar: true,
            priority: 9,
          });
          for (const it of getActiveHouseItems()) {
            const def = HOUSE_ITEM_MAP[it.itemId];
            if (!def || def.walkable) continue;
            if (!def.interactive && def.category !== 'trophies') continue;
            mapMarkers.push({
              id: `ph_item_${it.uid}`,
              zone: 'player_house',
              x: it.x,
              z: it.z,
              label: def.name,
              subtitle: def.interactive ? 'Interactive station' : 'Display trophy',
              color: def.accentColor,
              kind: def.interactive === 'sabacc' ? 'sabacc' : 'landmark',
              group: def.interactive ? 'npcs' : 'landmarks',
            });
          }
        } else if (game.zone === 'casino') {
          if (game.py < 2.2) {
            mapMarkers.push({
              id: 'casino_exit',
              zone: 'casino',
              x: 0,
              z: -28.0,
              label: 'Exit to Mos Eisley',
              subtitle: 'Spaceport avenue',
              color: '#f59e0b',
              kind: 'door',
              group: 'transit',
              clampOnRadar: true,
              priority: 6,
            });
          }
          casinoData.bars.forEach((bar, i) => {
            if (Math.abs(bar.y - game.py) > 2.8) return;
            mapMarkers.push({
              id: `casino_bar_${i}`,
              zone: 'casino',
              x: bar.x,
              z: bar.z,
              label: 'Cantina Bar',
              subtitle: 'Refreshments',
              color: '#22d3ee',
              kind: 'casino',
              group: 'npcs',
              clampOnRadar: true,
            });
          });
          casinoData.tablePositions.forEach((tp, i) => {
            if (Math.abs(tp.y - game.py) > 2.8) return;
            mapMarkers.push({
              id: `casino_sabacc_${i}`,
              zone: 'casino',
              x: tp.x,
              z: tp.z,
              label: `Sabacc Table ${i + 1}`,
              subtitle: 'Play live Sabacc',
              color: '#10b981',
              kind: 'sabacc',
              group: 'landmarks',
              clampOnRadar: true,
            });
          });
          casinoData.slotMachines.forEach((sm, i) => {
            if (Math.abs(sm.pos.y - game.py) > 2.8) return;
            mapMarkers.push({
              id: `casino_slot_${i}`,
              zone: 'casino',
              x: sm.pos.x,
              z: sm.pos.z,
              label: 'Slot Machine',
              subtitle: 'Try your luck',
              color: '#ec4899',
              kind: 'sabacc',
              group: 'landmarks',
              clampOnRadar: true,
            });
          });
        } else if (game.zone === 'jundland') {
          mapMarkers.push(
            {
              id: 'jw_south_taxi',
              zone: 'jundland',
              x: -6.5,
              z: 40.5,
              label: 'South Outpost Taxi',
              subtitle: 'Travel to Mos Eisley / Mos Espa',
              color: '#2dd4bf',
              kind: 'taxi',
              group: 'transit',
              clampOnRadar: true,
              priority: 7,
              quickTravelDest: 'spaceport',
            },
            {
              id: 'jw_eisley_gate',
              zone: 'jundland',
              x: 0,
              z: 46.5,
              label: 'Mos Eisley Gate',
              subtitle: 'Return south to Spaceport',
              color: '#38bdf8',
              kind: 'door',
              group: 'transit',
              clampOnRadar: true,
              priority: 8,
              quickTravelDest: 'spaceport',
            },
            {
              id: 'jw_north_taxi',
              zone: 'jundland',
              x: 8.2,
              z: -57.5,
              label: 'North Canyon Taxi',
              subtitle: 'Fast transit terminal',
              color: '#2dd4bf',
              kind: 'taxi',
              group: 'transit',
              clampOnRadar: true,
              priority: 6,
              quickTravelDest: 'mos_espa',
            },
            {
              id: 'jw_mos_espa_gate',
              zone: 'jundland',
              x: 0,
              z: -64.0,
              label: 'Mos Espa Arena Gate',
              subtitle: 'Podracing stadium north',
              color: '#f59e0b',
              kind: 'door',
              group: 'transit',
              clampOnRadar: true,
              priority: 7,
              quickTravelDest: 'mos_espa',
            }
          );
          jundlandData.garagePads.forEach((pad, i) => {
            mapMarkers.push({
              id: `jw_garage_${i}`,
              zone: 'jundland',
              x: pad.x,
              z: pad.z,
              label: pad.name || 'Speeder Garage Pad',
              subtitle: 'Summon or swap vehicle',
              color: '#38bdf8',
              kind: 'taxi',
              group: 'transit',
            });
          });
          const jt = jundlandData.jawaShopTrigger;
          mapMarkers.push({
            id: 'jw_jawa_shop',
            zone: 'jundland',
            x: jt.x,
            z: jt.z,
            label: 'Jawa Sandcrawler Shop',
            subtitle: 'Barter scrap & upgrades',
            color: '#facc15',
            kind: 'landmark',
            group: 'npcs',
            clampOnRadar: true,
            priority: 6,
          });
          for (const lm of JUNDLAND_LANDMARKS) {
            const discovered = game.discoveredJundlandLandmarks.includes(lm.id);
            const alwaysPin = lm.id === 'jabba_palace' || lm.id === 'sandcrawler';
            mapMarkers.push({
              id: `jw_lm_${lm.id}`,
              zone: 'jundland',
              x: lm.x,
              z: lm.z,
              label: lm.name,
              subtitle: discovered ? 'Discovered landmark' : 'Unexplored landmark',
              color: discovered ? '#fbbf24' : '#94a3b8',
              kind: 'landmark',
              group: 'landmarks',
              clampOnRadar: alwaysPin,
              discovered,
              priority: alwaysPin ? 7 : 3,
            });
          }
          if (game.vehicleParked && !game.vehicleState.mounted) {
            mapMarkers.push({
              id: 'jw_parked_vehicle',
              zone: 'jundland',
              x: game.vehicleState.x,
              z: game.vehicleState.z,
              label: `Parked ${VEHICLE_SPECS[game.vehicleKind].name}`,
              subtitle: 'Press G to summon',
              color: '#22d3ee',
              kind: 'landmark',
              group: 'transit',
              clampOnRadar: true,
              priority: 6,
            });
          }
          if (game.droidQuestStage < 2) {
            mapMarkers.push({
              id: 'jw_droid_shipment',
              zone: 'jundland',
              x: DROID_SHIPMENT_POS.x,
              z: DROID_SHIPMENT_POS.z,
              label: 'Smuggled Droid Shipment',
              subtitle: 'Quest objective',
              color: '#a855f7',
              kind: 'droid_vendor',
              group: 'loot',
              clampOnRadar: true,
              priority: 7,
            });
          }
          mapMarkers.push({
            id: 'jw_time_trial',
            zone: 'jundland',
            x: TIME_TRIAL_PYLON_POS.x,
            z: TIME_TRIAL_PYLON_POS.z,
            label: 'Canyon Time Trial Start',
            subtitle: 'Race speeder or swoop',
            color: '#22d3ee',
            kind: 'time_trial',
            group: 'landmarks',
            priority: 4,
          });
          if (game.timeTrial.active) {
            const gDef = TIME_TRIAL_GATES[game.timeTrial.gateIndex];
            if (gDef) {
              mapMarkers.push({
                id: 'jw_tt_gate',
                zone: 'jundland',
                x: gDef.x,
                z: gDef.z,
                label: gDef.label,
                subtitle: `Gate ${game.timeTrial.gateIndex + 1}/${TIME_TRIAL_GATES.length}`,
                color: '#38bdf8',
                kind: 'quest',
                group: 'landmarks',
                clampOnRadar: true,
                priority: 10,
              });
            }
          }
          if (game.carkoonBountyStage === 1) {
            mapMarkers.push({
              id: 'jw_carkoon_box',
              zone: 'jundland',
              x: CARKOON_STRONGBOX_POS.x,
              z: CARKOON_STRONGBOX_POS.z,
              label: 'Carkoon Strongbox',
              subtitle: 'Recover bounty ledger',
              color: '#f59e0b',
              kind: 'loot',
              group: 'loot',
              clampOnRadar: true,
              priority: 8,
            });
          } else if (game.carkoonBountyStage === 0 || game.carkoonBountyStage === 2) {
            mapMarkers.push({
              id: 'jw_jabba_warden',
              zone: 'jundland',
              x: JABBA_WARDEN_POS.x,
              z: JABBA_WARDEN_POS.z,
              label: "Jabba's Warden",
              subtitle: 'Carkoon bounty contract',
              color: '#38bdf8',
              kind: 'npc',
              group: 'npcs',
              clampOnRadar: true,
              priority: 7,
            });
          }
          mapMarkers.push({
            id: 'jw_palace_door',
            zone: 'jundland',
            x: JABBA_PALACE_DOOR_POS.x,
            z: JABBA_PALACE_DOOR_POS.z,
            label: "Jabba's Palace Gate",
            subtitle: 'Massive blast door entrance',
            color: '#f59e0b',
            kind: 'door',
            group: 'transit',
            priority: 7,
          });
          mapMarkers.push({
            id: 'jw_home_plot',
            zone: 'jundland',
            x: HOUSING_PLOTS.jundland.doorX,
            z: HOUSING_PLOTS.jundland.doorZ,
            label: HOUSING_PLOTS.jundland.name,
            subtitle: housingRef.current.claimed && housingRef.current.plotId === 'jundland' ? 'Your Homestead' : 'Claim / Relocate Plot',
            color: '#34d399',
            kind: 'door',
            group: 'landmarks',
            clampOnRadar: housingRef.current.claimed && housingRef.current.plotId === 'jundland',
            priority: 7,
          });
        } else if (game.zone === 'jabbas_palace') {
          if (game.py >= -3.5) {
            mapMarkers.push(
              {
                id: 'jp_exit',
                zone: 'jabbas_palace',
                x: PALACE_EXIT_PORTAL_POS.x,
                z: PALACE_EXIT_PORTAL_POS.z,
                label: 'Exit to Jundland Wastes',
                subtitle: 'Main blast door',
                color: '#f59e0b',
                kind: 'door',
                group: 'transit',
                clampOnRadar: true,
                priority: 8,
                quickTravelDest: 'jundland',
              },
              {
                id: 'jp_grate',
                zone: 'jabbas_palace',
                x: PALACE_PIT_GRATE_POS.x,
                z: PALACE_PIT_GRATE_POS.z,
                label: 'Rancor Trapdoor Grate',
                subtitle: 'Leads to lower pit',
                color: '#ef4444',
                kind: 'landmark',
                group: 'landmarks',
                priority: 5,
              },
              {
                id: 'jp_han',
                zone: 'jabbas_palace',
                x: PALACE_HAN_CARBONITE_POS.x,
                z: PALACE_HAN_CARBONITE_POS.z,
                label: 'Han in Carbonite',
                subtitle: 'Throne room trophy',
                color: '#38bdf8',
                kind: 'landmark',
                group: 'landmarks',
                priority: 5,
              }
            );
            if (!game.palaceCrateLooted) {
              mapMarkers.push({
                id: 'jp_dungeon_crate',
                zone: 'jabbas_palace',
                x: PALACE_DUNGEON_CRATE_POS.x,
                z: PALACE_DUNGEON_CRATE_POS.z,
                label: 'Dungeon Supply Crate',
                subtitle: 'Salvage in EV-9D9 bay',
                color: '#34d399',
                kind: 'loot',
                group: 'loot',
                priority: 6,
              });
            }
          } else {
            mapMarkers.push(
              {
                id: 'jp_lift',
                zone: 'jabbas_palace',
                x: PALACE_PIT_LIFT_POS.x,
                z: PALACE_PIT_LIFT_POS.z,
                label: 'Pit Escape Lift',
                subtitle: 'Return to throne room',
                color: '#38bdf8',
                kind: 'door',
                group: 'transit',
                clampOnRadar: true,
                priority: 8,
              },
              {
                id: 'jp_gate_switch',
                zone: 'jabbas_palace',
                x: PALACE_GATE_SWITCH_POS.x,
                z: PALACE_GATE_SWITCH_POS.z,
                label: 'Portcullis Switch',
                subtitle: 'Drop gate onto Rancor',
                color: '#22c55e',
                kind: 'landmark',
                group: 'landmarks',
                priority: 7,
              }
            );
            if (rancorState.alive) {
              mapMarkers.push({
                id: 'jp_rancor',
                zone: 'jabbas_palace',
                x: rancorState.x,
                z: rancorState.z,
                label: rancorState.name,
                subtitle: 'Pit Boss',
                color: '#ef4444',
                kind: 'enemy',
                group: 'threats',
                clampOnRadar: true,
                priority: 9,
              });
            }
          }
        } else if (game.zone === 'mos_espa') {
          mapMarkers.push(
            {
              id: 'me_bookie',
              zone: 'mos_espa',
              x: -4.6,
              z: 49.5,
              label: 'Podrace Bookie',
              subtitle: 'Place race wagers',
              color: '#38bdf8',
              kind: 'bookie',
              group: 'npcs',
              clampOnRadar: true,
              priority: 6,
            },
            {
              id: 'me_tickets',
              zone: 'mos_espa',
              x: 4.6,
              z: 49.5,
              label: 'Ticket Kiosk',
              subtitle: 'Spectator box seats',
              color: '#c084fc',
              kind: 'ticket',
              group: 'npcs',
              clampOnRadar: true,
              priority: 6,
            },
            {
              id: 'me_taxi',
              zone: 'mos_espa',
              x: 10.5,
              z: 75.5,
              label: 'Arena Taxi Stand',
              subtitle: 'Travel to Mos Eisley / Wastes',
              color: '#2dd4bf',
              kind: 'taxi',
              group: 'transit',
              clampOnRadar: true,
              priority: 7,
              quickTravelDest: 'spaceport',
            },
            {
              id: 'me_gate',
              zone: 'mos_espa',
              x: 0,
              z: 89.5,
              label: 'Return Gate',
              subtitle: 'Back to Jundland Wastes',
              color: '#f59e0b',
              kind: 'door',
              group: 'transit',
              clampOnRadar: true,
              priority: 8,
              quickTravelDest: 'jundland',
            },
            {
              id: 'me_home_plot',
              zone: 'mos_espa',
              x: HOUSING_PLOTS.mos_espa.doorX,
              z: HOUSING_PLOTS.mos_espa.doorZ,
              label: HOUSING_PLOTS.mos_espa.name,
              subtitle: housingRef.current.claimed && housingRef.current.plotId === 'mos_espa' ? 'Your Homestead' : 'Claim / Relocate Plot',
              color: '#34d399',
              kind: 'door',
              group: 'landmarks',
              clampOnRadar: housingRef.current.claimed && housingRef.current.plotId === 'mos_espa',
              priority: 7,
            }
          );
        }

        // Active Quest Objective marker
        mapMarkers.push({
          id: 'active_quest',
          zone: game.zone,
          x: qx,
          z: qz,
          label: questTitle,
          subtitle: questText,
          color: '#fde047',
          kind: 'quest',
          group: 'landmarks',
          clampOnRadar: true,
          priority: 11,
        });

        // Player-placed custom Waypoint marker (synced to radar & map)
        const activeWp = mapWaypointRef.current;
        if (activeWp && activeWp.zone === game.zone) {
          mapMarkers.push({
            id: 'custom_waypoint',
            zone: activeWp.zone,
            x: activeWp.x,
            z: activeWp.z,
            label: activeWp.label,
            subtitle: 'Custom Waypoint',
            color: '#22d3ee',
            kind: 'waypoint',
            group: 'landmarks',
            clampOnRadar: true,
            priority: 12,
          });
        }

        // Broadcast local state to WebSocket room & include remote player markers
        mpClient.sendUpdate(getLocalSyncSnap());
        remoteActors.forEach((entry) => {
          if (entry.state.zone !== game.zone) return;
          const isDown = Boolean(entry.state.downed || entry.state.hp <= 0);
          mapMarkers.push({
            id: `player_${entry.state.id}`,
            zone: game.zone,
            x: entry.rx,
            z: entry.rz,
            label: entry.state.name || 'Spacer',
            subtitle: isDown ? 'Downed — Revive' : getClassDef(entry.state.classId).name,
            color: isDown ? '#f43f5e' : getClassDef(entry.state.classId).boltColorCss,
            kind: isDown ? 'revive' : 'player',
            group: 'npcs',
            clampOnRadar: true,
            priority: 9,
          });
        });

        const blips = projectMarkersToRadarBlips(
          mapMarkers,
          game.px,
          game.pz,
          game.camYaw,
          radarRadius
        );

        const bactaEntry = game.inventory.find((i) => i.id === 'bacta_vial');

        // Project FFXII floating speech badges over nearby friendly NPCs
        const speechBubbles: { id: string; x: number; y: number }[] = [];
        Object.values(NPCS).forEach((npc) => {
          if (npc.zone !== game.zone) return;
          if (game.zone === 'jabbas_palace' && Math.abs(npc.pos[1] - game.py) > 4.0) return;
          const d = Math.hypot(npc.pos[0] - game.px, npc.pos[2] - game.pz);
          if (d <= 10.5) {
            _vProj.set(npc.pos[0], npc.pos[1] + 2.05, npc.pos[2]).project(camera);
            if (_vProj.z < 1 && Math.abs(_vProj.x) <= 0.95 && Math.abs(_vProj.y) <= 0.95) {
              speechBubbles.push({
                id: npc.id,
                x: (_vProj.x * 0.5 + 0.5) * 100,
                y: (-_vProj.y * 0.5 + 0.5) * 100,
              });
            }
          }
        });

        // Project overhead combat nameplates + HP & aggro state
        const enemyLabels: HudSnapshot['enemyLabels'] = [];
        if (game.zone === 'spaceport' || game.zone === 'jundland') {
          const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
          for (const e of activeEnemies) {
            if (!e.alive || !engagedEnemies.has(e)) continue;
            const dE = Math.hypot(e.x - game.px, e.z - game.pz);
            if (dE > 34) continue;
            const isCap = 'isCaptain' in e && e.isCaptain;
            const meta = enemySyncMeta.get(e.id);
            _vProj.set(e.x, e.y + (isCap ? 2.58 : 2.26), e.z).project(camera);
            if (_vProj.z > -1 && _vProj.z < 1 && Math.abs(_vProj.x) <= 0.96 && Math.abs(_vProj.y) <= 0.96) {
              enemyLabels.push({
                id: e.id,
                name: e.name,
                x: (_vProj.x * 0.5 + 0.5) * 100,
                y: (-_vProj.y * 0.5 + 0.5) * 100,
                hpPct: Math.max(0, Math.min(100, (e.hp / Math.max(1, e.maxHp)) * 100)),
                aggroName: meta?.aggroTargetName ?? null,
                isBoss: isCap,
              });
            }
          }
          if (game.zone === 'jundland' && kraytBossState.alive) {
            const dBoss = Math.hypot(kraytBossState.x - game.px, kraytBossState.z - game.pz);
            if (dBoss <= 42 && (kraytBossState.hp < kraytBossState.maxHp || Boolean(kraytBossState.aggroTargetId))) {
              _vProj.set(kraytBossState.x, kraytBossState.y + 4.1, kraytBossState.z).project(camera);
              if (_vProj.z > -1 && _vProj.z < 1 && Math.abs(_vProj.x) <= 0.96 && Math.abs(_vProj.y) <= 0.96) {
                enemyLabels.push({
                  id: kraytBossState.id,
                  name: kraytBossState.name,
                  x: (_vProj.x * 0.5 + 0.5) * 100,
                  y: (-_vProj.y * 0.5 + 0.5) * 100,
                  hpPct: Math.max(0, Math.min(100, (kraytBossState.hp / Math.max(1, kraytBossState.maxHp)) * 100)),
                  aggroName: kraytBossState.aggroTargetName,
                  isBoss: true,
                });
              }
            }
          }
        }

        const bossArenaDist = Math.hypot(game.px - -0.6, game.pz - -33.8);
        const isInRancorPit = game.zone === 'jabbas_palace' && game.py < -3.5;
        const bossBarVisible =
          isInRancorPit ||
          (game.zone === 'jundland' &&
            (bossArenaDist <= 46 ||
              !kraytBossState.alive ||
              kraytBossState.hp < kraytBossState.maxHp ||
              Boolean(kraytBossState.aggroTargetId)));

        setHud({
          zone: game.zone,
          zoneName:
            game.zone === 'spaceport'
              ? getMosEisleyDistrict(game.px, game.pz, game.py)
              : ZONES[game.zone].name,
          classId: game.classId,
          timeLabel: dayNight.timeLabel,
          phaseLabel: dayNight.phaseLabel,
          hp: Math.round(game.hp),
          maxHp: game.maxHp,
          energy: Math.round(game.energy),
          maxEnergy: game.maxEnergy,
          credits: game.credits,
          questStage: game.questStage,
          questTitle,
          questText,
          questSubtext,
          questDist,
          discoveredMosEspa: game.discoveredMosEspa,
          discoveredDistricts: [...game.discoveredDistricts],
          discoveredJundlandLandmarks: [...game.discoveredJundlandLandmarks],
          districtBanner: game.zone === 'spaceport' ? game.districtBanner : null,
          hasFreeTaxiPass: hasFreeTaxiPass(),
          taxiFare: hasFreeTaxiPass() ? 0 : computeTaxiFare(15, game.companionDroid),
          droidQuestStage: game.droidQuestStage,
          carkoonBountyStage: game.carkoonBountyStage,
          companionDroid: game.companionDroid,
          companionCooldown: Math.ceil(game.companionCooldown),
          companionBuffSec: Math.ceil(game.companionBuffSec),
          bactaCount: bactaEntry?.qty ?? 0,
          scrapCount: game.scrapCount,
          jawaUpgrades: {
            boost: game.hasBoostUpgrade,
            speed: game.hasSpeedUpgrade,
            radar: game.hasRadarUpgrade,
          },
          inventory: game.inventory.map((i) => ({ ...i })),
          radarBlips: blips,
          mapMarkers,
          playerPos: [game.px, game.py, game.pz],
          camYaw: game.camYaw,
          radarRadius,
          playerTrail: (() => {
            if (playerTrailZoneRef.current !== game.zone) {
              playerTrailZoneRef.current = game.zone;
              playerTrailRef.current = [{ x: game.px, z: game.pz }];
            } else {
              const tr = playerTrailRef.current;
              const last = tr[tr.length - 1];
              if (!last || Math.hypot(game.px - last.x, game.pz - last.z) >= 2.2) {
                tr.push({ x: game.px, z: game.pz });
                if (tr.length > 36) tr.shift();
              }
            }
            return [...playerTrailRef.current];
          })(),
          livePodracers:
            game.zone === 'mos_espa'
              ? podraceCtrl.racers.map((r) => ({
                  id: r.spec.id,
                  name: r.spec.name,
                  x: r.pos.x,
                  z: r.pos.z,
                  rank: r.rank,
                  color: `#${r.spec.primaryHex.toString(16).padStart(6, '0')}`,
                  dnf: r.dnf,
                  boosting: r.boostTimer > 0,
                }))
              : [],
          vehicle:
            game.zone === 'jundland' && game.vehicleState.mounted
              ? {
                  mounted: true,
                  kind: game.vehicleKind,
                  name: VEHICLE_SPECS[game.vehicleKind].name,
                  speed: Math.round(game.vehicleState.speed),
                  maxSpeed: Math.round(
                    VEHICLE_SPECS[game.vehicleKind].maxSpeed * (game.hasSpeedUpgrade ? 1.12 : 1)
                  ),
                  boostEnergy: game.vehicleState.boostEnergy,
                  isBoosting: game.vehicleState.isBoosting,
                }
              : null,
          timeTrial: {
            active: game.timeTrial.active,
            countdown: game.timeTrial.countdown,
            elapsedMs: Math.round(game.timeTrial.elapsedMs),
            gateIndex: game.timeTrial.gateIndex,
            totalGates: TIME_TRIAL_GATES.length,
            nextGateLabel:
              TIME_TRIAL_GATES[game.timeTrial.gateIndex]?.label ?? TIME_TRIAL_GATES[0].label,
            vehicleKind: game.timeTrial.vehicleKind,
            bestLandspeederMs: game.timeTrial.bestMs.landspeeder,
            bestSwoopMs: game.timeTrial.bestMs.swoop,
            lastRun: game.timeTrial.lastRun,
          },
          gunDrawn: game.gunDrawn,
          ads: game.adsHeld,
          lockReticle,
          speechBubbles,
          enemyLabels,
          raidBoss: isInRancorPit
            ? {
                visible: bossBarVisible,
                name: rancorState.name,
                alive: rancorState.alive,
                hp: Math.round(rancorState.hp),
                maxHp: rancorState.maxHp,
                phase: rancorState.hp < rancorState.maxHp * 0.5 ? 2 : 1,
                respawnSec: Math.ceil(rancorState.respawnTimer),
                aggroName: rancorState.stunTimer > 0 ? 'STUNNED BY GATE' : playerNameRef.current,
                aggroIsSelf: rancorState.stunTimer <= 0,
                telegraphActive: rancorState.slamTelegraphTimer > 0,
              }
            : {
                visible: bossBarVisible,
                name: kraytBossState.name,
                alive: kraytBossState.alive,
                hp: Math.round(kraytBossState.hp),
                maxHp: kraytBossState.maxHp,
                phase: kraytBossState.phase,
                respawnSec: kraytBossState.respawnRemainingSec,
                aggroName: kraytBossState.aggroTargetName,
                aggroIsSelf: kraytBossState.aggroTargetId === getSelfCombatId(),
                telegraphActive: Boolean(kraytBossState.telegraph),
              },
          downed: {
            active: game.downed,
            secondsLeft: Math.max(0, Math.ceil(game.downedTimer)),
          },
          podrace: game.zone === 'mos_espa' ? podraceCtrl.getHudSnapshot() : null,
          spectator: {
            seated: Boolean(seatedSeat),
            seatLabel: seatedSeat?.label ?? '',
            camMode: game.spectatorCamMode,
            tracksideIdx: game.tracksideIdx,
            followName: activeFollowPod?.spec.name ?? '',
          },
          toast: game.toast,
        });
      }

      // 0. Render Live Broadcast Camera at 60fps for seated spectators (adaptive in plaza)
      const renderBroadcastNow = shouldRenderPodraceBroadcast({
        zone: game.zone,
        isSeated: Boolean(seatedSeat),
        spectatorCamMode: game.spectatorCamMode,
        playerZ: game.pz,
      });
      const effectiveBroadcastInterval = getEffectiveBroadcastIntervalSec(perfCfg, {
        isSeated: Boolean(seatedSeat),
        spectatorCamMode: game.spectatorCamMode,
        isSoftwareGl,
      });
      if (renderBroadcastNow) {
        broadcastAccumulator += dt;
        if (broadcastAccumulator >= effectiveBroadcastInterval) {
          const stepDt = Math.min(0.1, Math.max(dt, broadcastAccumulator));
          broadcastAccumulator = 0;
          try {
            podraceCtrl.updateBroadcastCamera(broadcastCam, stepDt, elapsed);
            if (isOutdoorZone) dynamicSky.update(dayNight, broadcastCam.position, elapsed);
            podraceCtrl.setScreensVisible(false);
            // Reuse the main shadow map for the PiP feed instead of re-rasterizing shadows twice
            renderer.shadowMap.needsUpdate = false;
            renderer.setRenderTarget(broadcastRt);
            renderer.render(scene, broadcastCam);
          } catch {
            // Keep main camera feed rendering even if PiP target hits driver limits
          } finally {
            podraceCtrl.setScreensVisible(true);
            renderer.setRenderTarget(null);
          }
        }
      } else {
        broadcastAccumulator = effectiveBroadcastInterval;
      }

      // 1. Center dynamic sky dome on main camera & only re-rasterize shadows when moved or on slow cadence
      if (isOutdoorZone) {
        dynamicSky.update(dayNight, camera.position, elapsed);
        if (renderer.shadowMap.enabled) {
          const sx = Math.round(game.px / activeTexelWorldSize) * activeTexelWorldSize;
          const sz = Math.round(game.pz / activeTexelWorldSize) * activeTexelWorldSize;
          const movedDist = Math.hypot(sx - lastShadowSnapX, sz - lastShadowSnapZ);
          if (movedDist >= 2.5 || elapsed - lastShadowUpdateSec >= 1.2) {
            renderer.shadowMap.needsUpdate = true;
            lastShadowSnapX = sx;
            lastShadowSnapZ = sz;
            lastShadowUpdateSec = elapsed;
          }
        }
      }
      if (!contextLost) {
        xbox360Rig.renderFrame(renderer, scene, camera, xbox360LightingRef.current);
      }

      if (isSoftwareGl) afterDraw(safeTick);
      else frameId = requestAnimationFrame(safeTick);
    }

    let consecutiveTickErrors = 0;
    const safeTick = () => {
      if (disposed) return;
      try {
        tick();
        consecutiveTickErrors = 0;
      } catch (err) {
        consecutiveTickErrors += 1;
        console.error('[OuterRim] Frame error:', err);
        if (consecutiveTickErrors < 30 && !disposed) {
          frameId = requestAnimationFrame(safeTick);
        }
      }
    };
    safeTick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', onWebGlContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebGlContextRestored);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();

      engineDisposed = true;
      mpClient.dispose();
      clearRemoteActors();
      kraytBossRig.dispose();
      bossTelegraphRing.dispose();
      damageNumberPool.dispose();
      lootDropVisuals.forEach((entry) => {
        zoneGroupMap[entry.zone].remove(entry.visual.group);
        entry.visual.dispose();
      });
      lootDropVisuals.clear();
      aoeShockwaves.forEach((sw) => {
        scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mat.dispose();
      });
      boltGeo.dispose();
      classBoltMats.forEach((m) => m.dispose());
      if (pendingBetTimeout !== null) {
        window.clearTimeout(pendingBetTimeout);
        pendingBetTimeout = null;
      }
      localSpeechBubble.dispose();
      audio.dispose();
      podraceCtrl.disposeAudio();
      xbox360Rig.dispose();
      spaceportSandMaterial.dispose();
      jundlandData.sandMaterial.dispose();
      mosEspaData.sandMaterial.dispose();
      jundlandDesertFX.dispose();
      spaceportDesertFX.dispose();
      if (glbPlayerInst) {
        glbPlayerInst.attachWeaponToHand(null);
        scene.remove(glbPlayerInst.group);
        glbPlayerInst.dispose();
        glbPlayerInst = null;
      }
      revokeAllGlbObjectUrls();
      if (glbE11Tpv) {
        glbE11Tpv.group.parent?.remove(glbE11Tpv.group);
        glbE11Tpv.dispose();
        glbE11Tpv = null;
      }
      if (glbE11GlbPlayer) {
        glbE11GlbPlayer.group.parent?.remove(glbE11GlbPlayer.group);
        glbE11GlbPlayer.dispose();
        glbE11GlbPlayer = null;
      }
      if (glbE11Fpv) {
        glbE11Fpv.group.parent?.remove(glbE11Fpv.group);
        glbE11Fpv.dispose();
        glbE11Fpv = null;
      }
      if (mosEisleyPackDecor) {
        mosEisleyPackDecor.group.parent?.remove(mosEisleyPackDecor.group);
        mosEisleyPackDecor.dispose();
        mosEisleyPackDecor = null;
      }
      if (mosEisleyBuildingsDecor) {
        mosEisleyBuildingsDecor.group.parent?.remove(mosEisleyBuildingsDecor.group);
        mosEisleyBuildingsDecor.dispose();
        mosEisleyBuildingsDecor = null;
      }
      if (mosEisleyKitbashDecor) {
        mosEisleyKitbashDecor.group.parent?.remove(mosEisleyKitbashDecor.group);
        mosEisleyKitbashDecor.dispose();
        mosEisleyKitbashDecor = null;
      }
      glbNpcClones.forEach((entry, citizen) => {
        citizen.group.remove(entry.inst.group);
        entry.inst.dispose();
      });
      glbNpcClones.clear();
      glbStaticInsts.forEach((inst) => {
        zoneGroupMap[inst.zone as ZoneId]?.remove(inst.group);
        inst.dispose();
      });
      glbStaticInsts.clear();
      dynamicSky.dispose();
      broadcastRt.dispose();
      disposeCharacterTextureCache();
      Object.values(tex).forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, []);

  const handleStartGame = () => {
    audioRef.current?.init();
    setStarted(true);
  };

  return (
    <div
      ref={viewportRef}
      className="fixed inset-0 w-full h-full bg-[#090604] overflow-hidden"
      onPointerDown={() => clearGamepadFocusHighlight()}
    >
      {/* Dreamcast / PS2 Scaled Viewport */}
      <div
        className="absolute inset-0 w-full h-full bg-black overflow-hidden border-0"
        style={
          {
            '--safe-top': 'max(0.5rem, env(safe-area-inset-top, 0px))',
            '--safe-right': 'max(0.5rem, env(safe-area-inset-right, 0px))',
            '--safe-bottom': 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
            '--safe-left': 'max(0.5rem, env(safe-area-inset-left, 0px))',
          } as React.CSSProperties
        }
      >
        {/* Three.js Canvas Mount */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-crosshair touch-none overflow-hidden" />

        {/* Optional CRT Scanline Sheen (OFF by default; toggle in Settings) */}
        {crtEnabled && <div className="crt-scanlines absolute inset-0 z-10 opacity-35" />}

        {/* Zone Transition Fade Wipe */}
        <div
          className="absolute inset-0 z-40 bg-black pointer-events-none transition-opacity duration-300"
          style={{ opacity: fadeOpacity }}
        />

        {/* ================================================================ */}
        {/* HUD LAYER (Compact Collapsible Pop-Up Buttons, Zero Clutter)     */}
        {/* ================================================================ */}
        {started && (
          <div className="absolute inset-0 z-20 pointer-events-none">
            {/* Top-Left: Collapsible Vitals / Credits / Bacta Pop-Up Button */}
            <div
              className="absolute flex flex-col items-start gap-1 pointer-events-auto"
              style={{
                top: 'var(--safe-top, 0.5rem)',
                left: 'var(--safe-left, 0.5rem)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setVitalsOpen((v) => !v)}
                className="bg-[#130d09]/88 hover:bg-[#1e140e] border border-amber-700/65 px-2 sm:px-2.5 py-1 text-left text-amber-50 cursor-pointer shadow-md min-w-[112px] sm:min-w-[144px]"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-hud-mono">
                  <span
                    className={`font-bold ${
                      hud.hp > 50 ? 'text-emerald-300' : hud.hp > 25 ? 'text-amber-300' : 'text-red-400'
                    }`}
                  >
                    HP {hud.hp}
                  </span>
                  <span className="text-amber-400 font-bold">{hud.credits} CR</span>
                  <span className="text-amber-300/80 text-[9px]">{vitalsOpen ? '▲' : '▾'}</span>
                </div>
                <div className="mt-1 h-1 bg-black/70 overflow-hidden flex gap-0.5">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 65)}%` }}
                  />
                  <div
                    className="h-full bg-cyan-400 transition-all duration-75"
                    style={{ width: `${Math.max(0, (hud.energy / hud.maxEnergy) * 35)}%` }}
                  />
                </div>
              </button>

              {vitalsOpen && (
                <div className="w-48 sm:w-56 bg-[#130d09]/95 border border-amber-700/75 px-2.5 py-2 text-amber-50 shadow-xl">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-300/90 mb-1">
                    <span className="font-bold truncate">{hud.zoneName}</span>
                    <span className="font-hud-mono text-amber-400 shrink-0 ml-1">{hud.credits} CR</span>
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-hud-mono text-amber-200/75 mb-1.5">
                    <span>{hud.phaseLabel}</span>
                    <span>{hud.timeLabel}</span>
                  </div>

                  {/* HP Bar */}
                  <div className="mb-1.5">
                    <div className="flex justify-between text-[9px] sm:text-[10px] font-hud-mono text-amber-100/80 mb-0.5">
                      <span>VITALS</span>
                      <span>
                        {hud.hp}/{hud.maxHp}
                      </span>
                    </div>
                    <div className="h-1.5 sm:h-2 bg-black/70 border border-amber-900/60 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Blaster Energy */}
                  <div className="mb-1.5">
                    <div className="flex justify-between text-[9px] sm:text-[10px] font-hud-mono text-cyan-200/80 mb-0.5">
                      <span>BLASTER CELL</span>
                      <span>
                        {hud.energy}/{hud.maxEnergy}
                      </span>
                    </div>
                    <div className="h-1.5 bg-black/70 border border-cyan-900/60 overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-75"
                        style={{ width: `${Math.max(0, (hud.energy / hud.maxEnergy) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Bacta Quick Use */}
                  <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono text-amber-200/85 pt-1 border-t border-amber-800/40">
                    <span>[1] Bacta Stim (x{hud.bactaCount})</span>
                    <button
                      onClick={() => engineBridgeRef.current.useBacta?.()}
                      disabled={hud.bactaCount <= 0}
                      className="px-1.5 py-0.5 bg-emerald-800/85 hover:bg-emerald-700 disabled:opacity-40 text-emerald-100 font-bold cursor-pointer"
                    >
                      Use
                    </button>
                  </div>

                  {/* Companion Droid Active Perk */}
                  {hud.companionDroid && (
                    <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono text-purple-200 pt-1 mt-1 border-t border-purple-800/50">
                      <span className="truncate pr-1">
                        [2] {DROID_TYPES[hud.companionDroid.type].activeLabel}
                        {hud.companionCooldown > 0 ? ` (${hud.companionCooldown}s)` : ''}
                      </span>
                      <button
                        onClick={() => engineBridgeRef.current.useCompanionPerk?.()}
                        disabled={hud.companionCooldown > 0}
                        className="px-1.5 py-0.5 bg-purple-700 hover:bg-purple-600 disabled:opacity-40 text-white font-bold cursor-pointer shrink-0"
                      >
                        {hud.companionBuffSec > 0 ? `${hud.companionBuffSec}s` : 'Use'}
                      </button>
                    </div>
                  )}
                  {/* Salvaged Scrap Count (Jundland Barter Currency) */}
                  {(hud.zone === 'jundland' || hud.scrapCount > 0) && (
                    <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono text-amber-300/90 pt-1 mt-1 border-t border-amber-800/40">
                      <span>Salvaged Scrap</span>
                      <span className="font-bold text-amber-200">{hud.scrapCount}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Top-Center: Collapsible Active Bounty / Objective Pop-Up Button */}
            <div
              className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-auto"
              style={{ top: 'var(--safe-top, 0.5rem)' }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setQuestOpen((q) => !q)}
                className="bg-[#130d09]/88 hover:bg-[#1e140e] border border-amber-700/60 px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 flex items-center gap-1 sm:gap-1.5 shadow-md cursor-pointer whitespace-nowrap"
              >
                <span className="text-amber-400 font-bold"><span className="sm:hidden">Obj</span><span className="hidden sm:inline">Objective</span></span>
                <span className="text-amber-100/85">{hud.questDist}m</span>
                <span className="text-amber-300/80 text-[9px]">{questOpen ? '▲' : '▾'}</span>
              </button>

              {questOpen && (
                <div className="bg-[#130d09]/95 border border-amber-700/70 px-3 py-1.5 text-center w-56 sm:w-72 shadow-xl">
                  <div className="text-[9px] sm:text-[10px] uppercase tracking-widest text-amber-400/90 font-bold">
                    {hud.questTitle}
                  </div>
                  <div className="text-[11px] sm:text-xs text-amber-50">{hud.questText}</div>
                  {hud.questSubtext && (
                    <div className="text-[9px] font-hud-mono text-amber-200/75 mt-0.5">
                      {hud.questSubtext}
                    </div>
                  )}
                  <div className="text-[9px] sm:text-[10px] font-hud-mono text-amber-300/80 mt-0.5">
                    Marker: {hud.questDist}m
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right: Collapsible Tactical Radar & Podrace Standings Pop-Up Buttons */}
            <div
              className="absolute flex flex-col items-end gap-1.5 pointer-events-auto"
              style={{
                top: 'var(--safe-top, 0.5rem)',
                right: 'var(--safe-right, 0.5rem)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {!radarOpen ? (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setSatMapOpen(true)}
                    title="Open Satellite Map (M)"
                    className="bg-[#120c08]/88 hover:bg-[#1e140e] border border-cyan-600/65 px-2 py-1 text-[10px] sm:text-[11px] font-hud-mono text-cyan-200 flex items-center gap-1 shadow-md cursor-pointer"
                  >
                    <span>Map</span>
                    <span className="text-[9px] text-cyan-300/75">[M]</span>
                  </button>
                  <button
                    onClick={() => setRadarOpen(true)}
                    className="bg-[#120c08]/88 hover:bg-[#1e140e] border border-amber-700/65 px-2.5 py-1 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>Radar</span>
                    <span className="text-[9px] text-amber-300/80">▾</span>
                  </button>
                </div>
              ) : (
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 bg-[#120c08]/92 border border-amber-700/75 rounded-full flex items-center justify-center shadow-xl">
                  <button
                    onClick={() => setRadarOpen(false)}
                    title="Collapse Radar"
                    className="absolute -top-1 -right-1 z-10 w-5 h-5 rounded-full bg-[#1c120c] hover:bg-amber-900 border border-amber-600/80 text-[10px] font-hud-mono text-amber-200 flex items-center justify-center cursor-pointer"
                  >
                    ×
                  </button>
                  <button
                    type="button"
                    onClick={() => setSatMapOpen(true)}
                    title="Open Full Satellite Map (M)"
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-10 px-2 py-0.5 rounded-sm bg-[#0d1c22]/95 hover:bg-cyan-900/90 border border-cyan-500/75 text-[8px] font-hud-mono tracking-wider text-cyan-200 uppercase shadow cursor-pointer"
                  >
                    Map · M
                  </button>
                  <button
                    type="button"
                    onClick={() => setSatMapOpen(true)}
                    title="Click to expand Satellite Map (M)"
                    className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-amber-600/50 overflow-hidden cursor-pointer p-0 bg-[#0d0805]"
                  >
                    <canvas
                      ref={radarCanvasRef}
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    />
                    <div className="absolute inset-x-0 top-1/2 h-px bg-amber-300/18 pointer-events-none" />
                    <div className="absolute inset-y-0 left-1/2 w-px bg-amber-300/18 pointer-events-none" />
                    <div className="absolute inset-3 rounded-full border border-amber-300/18 pointer-events-none" />
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[8px] border-b-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] z-10 pointer-events-none" />
                    {hud.radarBlips.map((b) => (
                      <div
                        key={b.id}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none ${
                          b.kind === 'waypoint'
                            ? 'w-2.5 h-2.5 rotate-45 border border-white shadow-[0_0_6px_#22d3ee] z-10'
                            : b.kind === 'quest' || b.kind === 'loot'
                            ? 'w-2.5 h-2.5 rotate-45 border border-black'
                            : b.kind === 'time_trial'
                            ? 'w-2.5 h-2.5 rotate-45 border border-cyan-950'
                            : b.kind === 'droid_vendor'
                            ? 'w-2.5 h-2.5 rotate-45 border border-white shadow-[0_0_6px_#c084fc]'
                            : b.kind === 'player' || b.kind === 'revive'
                            ? 'w-2.5 h-2.5 rounded-full border-2 border-white shadow'
                            : b.kind === 'door'
                            ? 'w-2 h-2 rotate-45'
                            : b.kind === 'taxi' || b.kind === 'bookie' || b.kind === 'ticket' || b.kind === 'casino' || b.kind === 'sabacc' || b.kind === 'landmark'
                            ? 'w-2 h-2 rounded-sm border border-black/80'
                            : b.kind === 'seat'
                            ? 'w-1.5 h-1.5 rounded-full'
                            : 'w-2 h-2 rounded-full'
                        }`}
                        style={{
                          left: `${50 + b.x * 46}%`,
                          top: `${50 + b.z * 46}%`,
                          backgroundColor: b.color,
                        }}
                      />
                    ))}
                  </button>
                </div>
              )}

              {/* Mos Espa Live Podrace Standings Pop-Up Button */}
              {hud.zone === 'mos_espa' && hud.podrace && !dialogue && !paused && (
                <>
                  <button
                    onClick={() => setStandingsOpen((s) => !s)}
                    className="bg-[#120c08]/90 hover:bg-[#1e140e] border border-amber-700/70 px-2.5 py-1 text-[10px] font-hud-mono text-amber-100 flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="font-bold text-amber-300">H#{hud.podrace.heatNumber}</span>
                    <span
                      className={`px-1 py-0.5 font-bold text-[9px] ${
                        hud.podrace.status === 'OPEN'
                          ? 'bg-emerald-900/80 text-emerald-300'
                          : hud.podrace.status === 'LIVE'
                          ? 'bg-amber-700/80 text-amber-100'
                          : 'bg-sky-900/80 text-sky-200'
                      }`}
                    >
                      {hud.podrace.status === 'OPEN'
                        ? hud.podrace.waitingForSeat
                          ? 'SEAT TO START'
                          : `OPEN ${Math.max(0, Math.ceil(hud.podrace.countdown))}s`
                        : hud.podrace.status === 'LIVE'
                        ? 'LIVE'
                        : `NEXT ${Math.max(0, Math.ceil(hud.podrace.countdown))}s`}
                    </span>
                    <span className="text-[9px] text-amber-300/80">{standingsOpen ? '▲' : '▾'}</span>
                  </button>

                  {standingsOpen && (
                    <div className="w-48 sm:w-56 bg-[#120c08]/95 border border-amber-700/75 px-2.5 py-2 text-amber-50 shadow-xl">
                      <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono border-b border-amber-800/50 pb-1 mb-1">
                        <span className="font-bold text-amber-300">
                          HEAT #{hud.podrace.heatNumber} STANDINGS
                        </span>
                        <span className="text-amber-200/80">{hud.podrace.status}</span>
                      </div>

                      <div className="space-y-0.5">
                        {hud.podrace.standings.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono"
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-amber-400/90 w-3">{r.rank}.</span>
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: r.accentColor }}
                              />
                              <span
                                className={`truncate ${
                                  hud.podrace?.activeBet?.racerId === r.id
                                    ? 'text-sky-300 font-bold'
                                    : r.dnf
                                    ? 'text-red-300/70 line-through'
                                    : 'text-amber-100'
                                }`}
                              >
                                {r.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 ml-1">
                              {hud.podrace?.status === 'OPEN' ? (
                                <span className="text-amber-300">{r.odds.toFixed(1)}x</span>
                              ) : (
                                <span className="text-amber-200/80">
                                  {r.dnf
                                    ? 'DNF'
                                    : r.finished
                                    ? 'FIN'
                                    : `L${r.lap}/${hud.podrace?.totalLaps ?? 3}`}
                                </span>
                              )}
                              <span className="text-amber-400/80 w-9 text-right">{r.gapText}</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {hud.podrace.activeBet && (
                        <div className="mt-1 pt-1 border-t border-amber-800/50 text-[9px] font-hud-mono text-sky-300 truncate">
                          Ticket: {hud.podrace.activeBet.amount} CR · {hud.podrace.activeBet.racerName} (
                          {hud.podrace.activeBet.odds.toFixed(1)}x)
                        </div>
                      )}
                      {!hud.podrace.activeBet && hud.podrace.lastSettlement && (
                        <div className="mt-1 pt-1 border-t border-amber-800/50 text-[9px] font-hud-mono text-amber-300 truncate">
                          {hud.podrace.lastSettlement}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setTaxiModalOpen(false);
                          setTicketModalOpen(false);
                          setBettingModalOpen(true);
                        }}
                        className="mt-1.5 w-full py-1 bg-sky-900/85 hover:bg-sky-800 border border-sky-400/75 text-[9px] sm:text-[10px] font-hud-mono font-bold text-sky-100 cursor-pointer"
                      >
                        {hud.podrace.activeBet
                          ? 'View Bet Slip'
                          : hud.podrace.status === 'OPEN'
                          ? 'Open Betting Slip'
                          : 'View Race Odds'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* FFXII Projected Speech Bubble Icons above nearby NPCs */}
            {!dialogue &&
              !paused &&
              hud.speechBubbles.map((b) => (
                <div
                  key={b.id}
                  className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                  style={{ left: `${b.x}%`, top: `${b.y}%` }}
                >
                  <div className="w-6 h-5 bg-[#e6dfd3]/95 border border-[#4a3e2e] rounded-full flex items-center justify-center shadow-md">
                    <span className="text-[10px] font-bold text-[#2b241c] leading-none">•••</span>
                  </div>
                </div>
              ))}

            {/* Enemy Overhead Nameplates with HP & Aggro Target */}
            {!dialogue &&
              !paused &&
              hud.enemyLabels.map((el) => (
                <div
                  key={el.id}
                  className="absolute pointer-events-none flex flex-col items-center whitespace-nowrap"
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    transform: 'translate(-50%, calc(-100% - 8px))',
                  }}
                >
                  <div
                    className={`text-[10px] sm:text-xs font-semibold tracking-wide ${
                      el.isBoss ? 'text-amber-300' : 'text-red-100'
                    }`}
                    style={{
                      textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.85)',
                    }}
                  >
                    {el.name}
                  </div>
                  <div className="w-20 sm:w-24 h-1 bg-black/85 border border-red-950/80 overflow-hidden mt-0.5">
                    <div
                      className={`h-full transition-all duration-100 ${
                        el.isBoss ? 'bg-amber-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, el.hpPct))}%` }}
                    />
                  </div>
                  {el.aggroName && (
                    <div
                      className="text-[9px] font-hud-mono text-amber-200/90 mt-0.5"
                      style={{ textShadow: '0 1px 2px rgba(0,0,0,0.95)' }}
                    >
                      Aggro: {el.aggroName}
                    </div>
                  )}
                </div>
              ))}

            {/* 3D Projected Interact Reticle (friendly NPCs, doors, terminals, crates, loot, downed teammates) */}
            {hud.lockReticle.visible && !dialogue && !paused && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${hud.lockReticle.x}%`, top: `${hud.lockReticle.y}%` }}
              >
                <div className="w-9 h-9 border-2 border-amber-400 mx-auto mb-1" />
                <div className="bg-[#120c08]/90 border border-amber-700/60 px-2 py-0.5 text-center whitespace-nowrap">
                  <div className="text-[11px] font-bold text-amber-200">
                    {hud.lockReticle.label}
                  </div>
                  <div className="text-[10px] font-hud-mono text-amber-400">
                    {hud.lockReticle.prompt}
                  </div>
                </div>
              </div>
            )}

            {/* Precision Manual Aim Crosshair (1st-person & 3rd-person Battlefront OTS) */}
            {!dialogue &&
              !paused &&
              !hud.downed.active &&
              !hud.spectator.seated &&
              (firstPerson ||
                hud.gunDrawn ||
                hud.ads ||
                hud.zone === 'spaceport' ||
                hud.zone === 'jundland' ||
                hud.zone === 'jabbas_palace') && (
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
                  <div
                    className={`relative transition-all duration-150 ${
                      hud.ads ? 'w-4 h-4 opacity-95' : 'w-6 h-6 opacity-80'
                    }`}
                  >
                    <div
                      className={`absolute left-1/2 top-0 -translate-x-1/2 w-[1.5px] h-1.5 ${
                        hud.ads ? 'bg-white shadow-[0_0_4px_rgba(34,211,238,0.9)]' : 'bg-cyan-300'
                      }`}
                    />
                    <div
                      className={`absolute left-1/2 bottom-0 -translate-x-1/2 w-[1.5px] h-1.5 ${
                        hud.ads ? 'bg-white shadow-[0_0_4px_rgba(34,211,238,0.9)]' : 'bg-cyan-300'
                      }`}
                    />
                    <div
                      className={`absolute top-1/2 left-0 -translate-y-1/2 h-[1.5px] w-1.5 ${
                        hud.ads ? 'bg-white shadow-[0_0_4px_rgba(34,211,238,0.9)]' : 'bg-cyan-300'
                      }`}
                    />
                    <div
                      className={`absolute top-1/2 right-0 -translate-y-1/2 h-[1.5px] w-1.5 ${
                        hud.ads ? 'bg-white shadow-[0_0_4px_rgba(34,211,238,0.9)]' : 'bg-cyan-300'
                      }`}
                    />
                    <div
                      className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                        hud.ads ? 'w-1 h-1 bg-cyan-200' : 'w-1 h-1 bg-amber-300'
                      }`}
                    />
                  </div>
                </div>
              )}

            {/* Jundland Canyon Apex Krayt Raid Boss Bar */}
            {hud.raidBoss.visible && !dialogue && !paused && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 w-[264px] sm:w-[348px] bg-[#160b07]/95 border px-3 py-1.5 pointer-events-none shadow-xl ${
                  hud.raidBoss.telegraphActive
                    ? 'border-orange-400'
                    : hud.raidBoss.phase === 2
                    ? 'border-red-500/85'
                    : 'border-amber-600/80'
                } ${questOpen ? 'top-[108px] sm:top-[116px]' : 'top-11 sm:top-12'}`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-hud-mono">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold uppercase tracking-wider text-amber-200 truncate">
                      {hud.raidBoss.name}
                    </span>
                    {hud.raidBoss.alive && (
                      <span
                        className={`px-1 py-0.5 text-[8px] sm:text-[9px] font-bold uppercase shrink-0 ${
                          hud.raidBoss.phase === 2
                            ? 'bg-red-900/90 text-red-200 border border-red-500/70'
                            : 'bg-amber-950/90 text-amber-300 border border-amber-700/60'
                        }`}
                      >
                        {hud.raidBoss.phase === 2 ? 'Enraged · II' : 'Phase I'}
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums font-bold text-amber-100 shrink-0">
                    {hud.raidBoss.alive
                      ? `${hud.raidBoss.hp}/${hud.raidBoss.maxHp}`
                      : `Respawn ${hud.raidBoss.respawnSec}s`}
                  </span>
                </div>

                <div className="mt-1 h-2 bg-black/80 border border-amber-950/90 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      !hud.raidBoss.alive
                        ? 'bg-zinc-700'
                        : hud.raidBoss.phase === 2
                        ? 'bg-red-500'
                        : 'bg-amber-500'
                    }`}
                    style={{
                      width: hud.raidBoss.alive
                        ? `${Math.max(0, Math.min(100, (hud.raidBoss.hp / Math.max(1, hud.raidBoss.maxHp)) * 100))}%`
                        : '0%',
                    }}
                  />
                </div>

                <div className="mt-1 flex items-center justify-between text-[9px] font-hud-mono">
                  {hud.raidBoss.alive ? (
                    <>
                      <span
                        className={
                          hud.raidBoss.aggroIsSelf
                            ? 'text-red-300 font-bold'
                            : 'text-amber-200/80'
                        }
                      >
                        Target:{' '}
                        {hud.raidBoss.aggroName
                          ? hud.raidBoss.aggroIsSelf
                            ? `${hud.raidBoss.aggroName} (YOU)`
                            : hud.raidBoss.aggroName
                          : 'Unengaged'}
                      </span>
                      {hud.raidBoss.telegraphActive ? (
                        <span className="text-orange-300 font-bold uppercase tracking-wider">
                          Seismic Slam Incoming
                        </span>
                      ) : (
                        <span className="text-amber-400/75 uppercase">
                          {hud.zone === 'jabbas_palace' ? 'Palace Pit Boss' : 'World Raid Boss'}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-amber-300/85">
                      Defeated · Respawning in {hud.raidBoss.respawnSec}s
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Downed Squad Revival & Respawn Overlay */}
            {hud.downed.active && !paused && !dialogue && (
              <div
                className="absolute bottom-14 sm:bottom-20 left-1/2 -translate-x-1/2 z-30 w-[290px] sm:w-[360px] bg-[#180a08]/95 border-2 border-red-500/85 px-4 py-3 text-center shadow-2xl pointer-events-auto"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-red-300">
                  Critical — Downed
                </div>
                <div className="mt-1 text-[11px] font-hud-mono text-amber-100/90">
                  Squadmates in this zone can revive you with{' '}
                  <span className="text-amber-300 font-bold">[SPACE / USE]</span>.
                </div>
                <div className="mt-2 flex items-center justify-center gap-3">
                  <span className="text-lg font-hud-mono font-bold tabular-nums text-red-200">
                    {hud.downed.secondsLeft}s
                  </span>
                  <button
                    type="button"
                    onClick={() => engineBridgeRef.current.forceCantinaRespawn?.()}
                    className="px-3 py-1.5 bg-red-800/90 hover:bg-red-700 border border-red-400/75 text-[11px] font-hud-mono font-bold text-white cursor-pointer"
                  >
                    [R] Respawn at Cantina
                  </button>
                </div>
              </div>
            )}

            {/* Toast Notification Banner */}
            {hud.toast && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 bg-[#1a110b]/95 border border-amber-500/70 px-4 py-1.5 text-xs font-bold tracking-wide text-amber-200 whitespace-nowrap ${
                  hud.raidBoss.visible ? 'top-[146px] sm:top-[164px]' : 'top-20'
                }`}
              >
                {hud.toast}
              </div>
            )}

            {/* Non-Intrusive Mos Eisley District Name Banner */}
            {hud.districtBanner && !hud.toast && !dialogue && !paused && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 pointer-events-none text-center transition-opacity duration-500">
                <div
                  className="text-xs sm:text-sm font-hud-mono uppercase tracking-[0.22em] text-amber-200 font-bold"
                  style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(0,0,0,0.75)' }}
                >
                  {hud.districtBanner.name}
                </div>
                <div
                  className="text-[10px] font-hud-mono tracking-wider text-amber-100/80"
                  style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
                >
                  {hud.districtBanner.subtitle}
                </div>
              </div>
            )}

            {/* Canyon Speeder Time Trial Chrono Strip */}
            {started && hud.zone === 'jundland' && hud.timeTrial.active && !dialogue && !paused && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 z-20 w-[264px] sm:w-[348px] bg-[#101820]/94 border-2 border-cyan-400/80 px-3 py-2 text-cyan-50 shadow-xl pointer-events-auto ${
                  hud.raidBoss.visible
                    ? questOpen
                      ? 'top-[184px] sm:top-[196px]'
                      : 'top-[124px] sm:top-[132px]'
                    : questOpen
                    ? 'top-[108px] sm:top-[116px]'
                    : 'top-11 sm:top-12'
                }`}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-hud-mono">
                  <div className="min-w-0">
                    <span className="font-bold uppercase tracking-wider text-cyan-300">
                      Canyon Time Trial
                    </span>
                    <span className="ml-1.5 text-amber-200/85">
                      · {VEHICLE_SPECS[hud.timeTrial.vehicleKind].name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineBridgeRef.current.stopTimeTrial?.()}
                    className="px-2 py-0.5 bg-red-950/85 hover:bg-red-900 border border-red-400/70 text-[10px] font-hud-mono font-bold text-red-200 cursor-pointer shrink-0"
                  >
                    Abort
                  </button>
                </div>

                {hud.timeTrial.countdown > 0 ? (
                  <div className="mt-1 py-1 text-center">
                    <div className="text-xl sm:text-2xl font-hud-mono font-bold tabular-nums text-amber-300 tracking-widest">
                      {Math.max(1, Math.ceil(hud.timeTrial.countdown))}
                    </div>
                    <div className="text-[10px] font-hud-mono text-cyan-200/85">
                      Repulsors armed — hold throttle on GO
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <div className="text-lg sm:text-xl font-hud-mono font-bold tabular-nums text-white tracking-wide">
                      {formatRaceTimeMs(hud.timeTrial.elapsedMs)}
                    </div>
                    <div className="text-[10px] font-hud-mono text-cyan-200 text-right truncate">
                      Gate {Math.min(hud.timeTrial.totalGates, hud.timeTrial.gateIndex + 1)}/{hud.timeTrial.totalGates} · {hud.timeTrial.nextGateLabel}
                    </div>
                  </div>
                )}

                <div className="mt-1 pt-1 border-t border-cyan-800/60 flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono text-cyan-200/80">
                  <span>
                    Target Gold: {formatRaceTimeMs(TIME_TRIAL_MEDAL_TARGETS[hud.timeTrial.vehicleKind].goldMs)}
                  </span>
                  <span className="tabular-nums text-amber-300">
                    PB:{' '}
                    {(() => {
                      const pb =
                        hud.timeTrial.vehicleKind === 'swoop'
                          ? hud.timeTrial.bestSwoopMs
                          : hud.timeTrial.bestLandspeederMs;
                      return pb !== null ? formatRaceTimeMs(pb) : '--:--.--';
                    })()}
                  </span>
                </div>
              </div>
            )}

            {/* Jundland Repulsorcraft Telemetry Gauge */}
            {hud.zone === 'jundland' && hud.vehicle?.mounted && !dialogue && !paused && !hud.downed.active && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 pointer-events-none bg-[#140d09]/92 border border-amber-600/75 px-3 py-1.5 shadow-xl min-w-[216px] sm:min-w-[256px] ${
                  touchEnabled ? 'bottom-28 sm:bottom-32' : 'bottom-12 md:bottom-3'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[10px] sm:text-[11px] font-hud-mono">
                  <span className="font-bold text-amber-300 truncate">{hud.vehicle.name}</span>
                  <span className="font-bold tabular-nums text-cyan-200 shrink-0">
                    {Math.round(hud.vehicle.speed * 3.6)} KM/H
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-[9px] font-hud-mono uppercase text-amber-200/80 shrink-0">
                    Boost
                  </span>
                  <div className="flex-1 h-1.5 bg-black/80 border border-amber-900/70 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.vehicle.isBoosting ? 'bg-cyan-400' : 'bg-amber-500'
                      }`}
                      style={{
                        width: `${Math.max(0, Math.min(100, hud.vehicle.boostEnergy * 100))}%`,
                      }}
                    />
                  </div>
                  {(hud.jawaUpgrades.boost || hud.jawaUpgrades.speed || hud.jawaUpgrades.radar) && (
                    <span className="text-[8px] font-hud-mono font-bold text-emerald-300 shrink-0">
                      {[
                        hud.jawaUpgrades.boost ? '+BST' : '',
                        hud.jawaUpgrades.speed ? '+SPD' : '',
                        hud.jawaUpgrades.radar ? '+RDR' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    </span>
                  )}
                </div>
                {!touchEnabled && (
                  <div className="mt-0.5 text-[9px] font-hud-mono text-amber-200/70 text-center">
                    Shift Boost · G Dismount
                  </div>
                )}
              </div>
            )}

            {/* Bottom-Left: Collapsible Location Plaque & Controls Pop-Up Button */}
            {!dialogue && !paused && !touchEnabled && (
              <div
                className="absolute flex flex-col items-start gap-1 pointer-events-auto"
                style={{
                  bottom: 'var(--safe-bottom, 0.5rem)',
                  left: 'var(--safe-left, 0.5rem)',
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {controlsOpen && (
                  <div className="bg-[#14100d]/95 border border-amber-700/70 px-3 py-2 text-amber-50 shadow-xl max-w-[270px]">
                    <div className="text-[9px] uppercase tracking-widest text-amber-400 leading-none mb-0.5">
                      {ZONES[hud.zone].subtitle.split('·')[0].trim()}
                    </div>
                    <div className="text-xs font-bold text-amber-50 mb-1.5">{hud.zoneName}</div>
                    <div className="text-[10px] font-hud-mono text-amber-200/85 leading-relaxed">
                      WASD Move · Shift Sprint / Boost · G Speeder · Drag / Q / E Look · V View · Space Use · Click / F Fire · H Holster · R Cool · 1 Bacta
                    </div>
                  </div>
                )}
                <button
                  onClick={() => setControlsOpen((c) => !c)}
                  className="bg-[#14100d]/88 hover:bg-[#1e140e] border border-amber-700/65 px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 flex items-center gap-1 sm:gap-1.5 shadow-md cursor-pointer"
                >
                  <span className="font-bold text-amber-300 truncate max-w-[76px] sm:max-w-[115px]">{hud.zoneName}</span>
                  <span className="hidden sm:inline text-sky-200/80">{hud.timeLabel}</span>
                  <span className="hidden sm:inline text-amber-200/75">· ?</span>
                  <span className="text-[9px] text-amber-300/80">{controlsOpen ? '▾' : '▲'}</span>
                </button>
              </div>
            )}

            {/* Non-blocking Portrait Orientation Prompt for Mobile Phones (hidden once fullscreen is active) */}
            {isPortrait && isTouchDevice && !isFullViewport && !dialogue && !paused && (
              <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
                <button
                  onClick={() => void toggleFullscreenHorizontal()}
                  className="px-3.5 py-1.5 bg-amber-600/95 hover:bg-amber-500 border border-amber-200/80 text-[11px] font-bold text-white shadow-lg cursor-pointer whitespace-nowrap"
                >
                  Full-Screen Horizontal
                </button>
              </div>
            )}

            {/* Toggleable Touch Controls Overlay (Analog Stick + Action Pad) */}
            {touchEnabled && !dialogue && !paused && !hud.downed.active && (
              <>
                {/* Left Virtual Analog Stick */}
                <div
                  className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#140e0a]/60 border-2 border-amber-500/55 flex items-center justify-center touch-none pointer-events-auto select-none"
                  style={{
                    bottom: 'calc(0.5rem + var(--safe-bottom, 0.5rem))',
                    left: 'calc(0.5rem + var(--safe-left, 0.5rem))',
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    audioRef.current?.init();
                    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    stickPointerIdRef.current = e.pointerId;
                    const rect = e.currentTarget.getBoundingClientRect();
                    stickCenterRef.current = {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    };
                    const maxR = 38;
                    const mapped = mapRotatedStickVector(
                      e.clientX - stickCenterRef.current.x,
                      e.clientY - stickCenterRef.current.y,
                      isCssRotatedLandscape
                    );
                    let dx = mapped.x;
                    let dy = mapped.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > maxR) {
                      dx = (dx / dist) * maxR;
                      dy = (dy / dist) * maxR;
                    }
                    touchAnalogRef.current = { x: dx / maxR, y: dy / maxR };
                    setTouchKnob({ x: dx, y: dy, active: true });
                  }}
                  onPointerMove={(e) => {
                    if (stickPointerIdRef.current !== e.pointerId) return;
                    e.stopPropagation();
                    const maxR = 38;
                    const mapped = mapRotatedStickVector(
                      e.clientX - stickCenterRef.current.x,
                      e.clientY - stickCenterRef.current.y,
                      isCssRotatedLandscape
                    );
                    let dx = mapped.x;
                    let dy = mapped.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > maxR) {
                      dx = (dx / dist) * maxR;
                      dy = (dy / dist) * maxR;
                    }
                    touchAnalogRef.current = { x: dx / maxR, y: dy / maxR };
                    setTouchKnob({ x: dx, y: dy, active: true });
                  }}
                  onPointerUp={(e) => {
                    if (stickPointerIdRef.current !== e.pointerId) return;
                    e.stopPropagation();
                    stickPointerIdRef.current = null;
                    touchAnalogRef.current = { x: 0, y: 0 };
                    setTouchKnob({ x: 0, y: 0, active: false });
                  }}
                  onPointerCancel={() => {
                    stickPointerIdRef.current = null;
                    touchAnalogRef.current = { x: 0, y: 0 };
                    setTouchKnob({ x: 0, y: 0, active: false });
                  }}
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-amber-400/25 pointer-events-none" />
                  <div
                    className={`absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 pointer-events-none transition-transform duration-75 ${
                      touchKnob.active
                        ? 'bg-amber-400/80 border-amber-100 scale-105'
                        : 'bg-amber-700/65 border-amber-300/70'
                    }`}
                    style={{
                      transform: `translate(${touchKnob.x}px, ${touchKnob.y}px)`,
                    }}
                  />
                </div>

                {/* Right Touch Action Cluster */}
                <div
                  className="absolute flex items-end gap-2 sm:gap-2.5 touch-none pointer-events-auto select-none"
                  style={{
                    bottom: 'calc(2.35rem + var(--safe-bottom, 0.5rem))',
                    right: 'calc(0.25rem + var(--safe-right, 0.5rem))',
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {hud.zone === 'jundland' && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        audioRef.current?.init();
                        if (hud.vehicle?.mounted) {
                          engineBridgeRef.current.dismountVehicle?.();
                        } else {
                          engineBridgeRef.current.mountVehicle?.();
                        }
                      }}
                      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 text-[9px] sm:text-[10px] font-hud-mono font-bold flex flex-col items-center justify-center cursor-pointer transition-colors ${
                        hud.vehicle?.mounted
                          ? 'bg-red-950/85 active:bg-red-800 border-red-400/75 text-red-100'
                          : 'bg-amber-950/85 active:bg-amber-700 border-amber-400/75 text-amber-100'
                      }`}
                    >
                      <span>{hud.vehicle?.mounted ? 'EXIT' : 'BIKE'}</span>
                      <span className="text-[8px] opacity-85">
                        {hud.vehicle?.mounted ? 'FOOT' : 'MOUNT'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={touchSprint}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      setTouchSprint((prev) => {
                        const next = !prev;
                        touchSprintRef.current = next;
                        return next;
                      });
                    }}
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 text-[9px] sm:text-[10px] font-hud-mono font-bold flex flex-col items-center justify-center cursor-pointer transition-colors ${
                      touchSprint
                        ? 'bg-amber-500 border-amber-100 text-black'
                        : 'bg-[#1a130e]/80 active:bg-amber-700 border-amber-400/60 text-amber-200'
                    }`}
                  >
                    <span>{hud.zone === 'jundland' && hud.vehicle?.mounted ? 'BOOST' : 'RUN'}</span>
                    <span className="text-[8px] opacity-85">{touchSprint ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      engineBridgeRef.current.useBacta?.();
                    }}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-emerald-950/80 active:bg-emerald-700 border border-emerald-400/60 text-[10px] font-hud-mono font-bold text-emerald-100 flex flex-col items-center justify-center cursor-pointer"
                  >
                    <span>HEAL</span>
                    <span className="text-emerald-300">x{hud.bactaCount}</span>
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      engineBridgeRef.current.interact?.();
                    }}
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 text-[10px] sm:text-[11px] font-bold flex items-center justify-center cursor-pointer ${
                      hud.lockReticle.visible && !hud.lockReticle.isHostile
                        ? 'bg-amber-500/90 border-amber-100 text-black'
                        : 'bg-[#1a130e]/80 active:bg-amber-700 border-amber-500/60 text-amber-100'
                    }`}
                  >
                    USE
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      engineBridgeRef.current.fire?.();
                    }}
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-cyan-950/85 active:bg-cyan-600 border-2 border-cyan-400/75 text-[11px] sm:text-xs font-bold tracking-wide text-cyan-100 flex items-center justify-center cursor-pointer"
                  >
                    FIRE
                  </button>
                </div>
              </>
            )}

            {/* Spectator Stand Camera Collapsible Pop-Up Button + Stand Up */}
            {hud.spectator.seated && !dialogue && !paused && !taxiModalOpen && !bettingModalOpen && !ticketModalOpen && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto ${
                  isCssRotatedLandscape ? 'bottom-2.5' : 'bottom-12 md:bottom-3'
                }`}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {spectatorBarOpen && (
                  <div className="bg-[#130c08]/95 border border-amber-600/80 px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-1.5 max-w-[92vw] shadow-xl">
                    <span className="text-[10px] font-hud-mono font-bold text-amber-300 px-1">
                      {hud.spectator.seatLabel}
                      {hud.spectator.camMode === 'follow' && hud.spectator.followName
                        ? ` · ${hud.spectator.followName}`
                        : ''}
                    </span>
                    <button
                      onClick={() => engineBridgeRef.current.setSpectatorCamMode?.('stand')}
                      className={`px-2 py-0.5 border text-[10px] font-hud-mono cursor-pointer ${
                        hud.spectator.camMode === 'stand'
                          ? 'bg-amber-600 border-amber-200 text-white font-bold'
                          : 'bg-[#1c130d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                      }`}
                    >
                      Stand Cam
                    </button>
                    <button
                      onClick={() => engineBridgeRef.current.setSpectatorCamMode?.('trackside')}
                      className={`px-2 py-0.5 border text-[10px] font-hud-mono cursor-pointer ${
                        hud.spectator.camMode === 'trackside'
                          ? 'bg-amber-600 border-amber-200 text-white font-bold'
                          : 'bg-[#1c130d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                      }`}
                    >
                      Trackside Pan
                    </button>
                    {hud.spectator.camMode === 'trackside' && (
                      <button
                        onClick={() => engineBridgeRef.current.cycleTracksideCam?.()}
                        className="px-2 py-0.5 bg-sky-900/75 hover:bg-sky-800 border border-sky-400/70 text-[10px] font-hud-mono text-sky-100 cursor-pointer"
                      >
                        Cam #{hud.spectator.tracksideIdx + 1}
                      </button>
                    )}
                    <button
                      onClick={() => engineBridgeRef.current.setSpectatorCamMode?.('follow')}
                      className={`px-2 py-0.5 border text-[10px] font-hud-mono cursor-pointer ${
                        hud.spectator.camMode === 'follow'
                          ? 'bg-amber-600 border-amber-200 text-white font-bold'
                          : 'bg-[#1c130d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                      }`}
                    >
                      Follow Pod
                    </button>
                    <button
                      onClick={() => engineBridgeRef.current.adjustSpectatorZoom?.(-6)}
                      className="px-1.5 py-0.5 bg-[#1c130d] hover:bg-amber-900/50 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                    >
                      Zoom+
                    </button>
                    <button
                      onClick={() => engineBridgeRef.current.adjustSpectatorZoom?.(6)}
                      className="px-1.5 py-0.5 bg-[#1c130d] hover:bg-amber-900/50 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                    >
                      Zoom-
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  {hud.zone === 'mos_espa' && hud.podrace && (
                    <button
                      onClick={() => {
                        setTaxiModalOpen(false);
                        setTicketModalOpen(false);
                        setBettingModalOpen(true);
                      }}
                      className="px-2.5 py-1 bg-sky-900/90 hover:bg-sky-700/90 border border-sky-400/80 text-[10px] font-hud-mono font-bold text-sky-100 cursor-pointer shadow-md whitespace-nowrap"
                    >
                      {hud.podrace.activeBet ? 'Ticket' : 'Bet Slip'}
                    </button>
                  )}
                  <button
                    onClick={() => engineBridgeRef.current.lookAtPodium?.()}
                    className="px-2.5 py-1 bg-sky-950/90 hover:bg-sky-800/90 border border-sky-400/75 text-[10px] font-hud-mono font-bold text-sky-100 cursor-pointer shadow-md whitespace-nowrap"
                  >
                    Monitor
                  </button>
                  <button
                    onClick={() => setSpectatorBarOpen((s) => !s)}
                    className="px-2.5 py-1 bg-[#130c08]/90 hover:bg-[#1e140e] border border-amber-600/80 text-[10px] font-hud-mono text-amber-200 cursor-pointer shadow-md whitespace-nowrap"
                  >
                    Cam: {hud.spectator.camMode === 'stand' ? 'Stand' : hud.spectator.camMode === 'trackside' ? 'Track' : 'Follow'}{' '}
                    {spectatorBarOpen ? '▾' : '▲'}
                  </button>
                  <button
                    onClick={() => engineBridgeRef.current.standUpSeat?.()}
                    className="px-2.5 py-1 bg-red-950/85 hover:bg-red-800/85 border border-red-500/70 text-[10px] font-hud-mono font-bold text-red-100 cursor-pointer shadow-md whitespace-nowrap"
                  >
                    Stand Up [Space]
                  </button>
                </div>
              </div>
            )}

            {/* Bottom-Right: Compact View + Collapsible Quick Options Pop-Up + Menu */}
            <div
              className="absolute flex flex-col items-end gap-1.5 pointer-events-auto"
              style={{
                bottom: 'var(--safe-bottom, 0.5rem)',
                right: 'var(--safe-right, 0.5rem)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {quickBarOpen && (
                <div className="bg-[#140d09]/95 border border-amber-700/75 p-1.5 flex flex-col gap-1 min-w-[162px] shadow-xl">
                  {!isFullViewport ? (
                    <button
                      onClick={() => void toggleFullscreenHorizontal()}
                      className="w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer bg-[#1a110b] border-amber-700/60 text-amber-200 hover:bg-amber-900/50"
                    >
                      Full-Screen Horizontal
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setQuickBarOpen(false);
                        void toggleFullscreenHorizontal();
                      }}
                      className="w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer bg-[#2a150f] border-red-500/70 text-red-200 hover:bg-red-900/60"
                    >
                      Exit Full-Screen
                    </button>
                  )}
                  <button
                    onClick={toggleTouchControls}
                    className={`w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                      touchEnabled
                        ? 'bg-amber-700/80 border-amber-400 text-amber-50'
                        : 'bg-[#1a110b] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                    }`}
                  >
                    {touchEnabled ? 'Touch: On' : 'Touch: Off'}
                  </button>
                  <button
                    onClick={() => setAudioOptionsOpen((open) => !open)}
                    className={`w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                      audioOptionsOpen
                        ? 'bg-amber-700/80 border-amber-400 text-amber-50'
                        : 'bg-[#1a110b] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                    }`}
                  >
                    Audio Options {audioOptionsOpen ? '▾' : '▸'}
                  </button>
                  {audioOptionsOpen && (
                    <div className="px-2 py-1.5 bg-[#0f0906] border border-amber-800/70 flex flex-col gap-1.5">
                      <button
                        onClick={toggleMute}
                        className="w-full text-left px-2 py-1 bg-[#1a110b] border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                      >
                        {muted ? 'Audio: Off' : 'Audio: On'}
                      </button>
                      <label className="flex flex-col gap-1 text-[10px] font-hud-mono text-amber-200/90">
                        <span className="flex items-center justify-between">
                          <span>Music Volume</span>
                          <span className="text-amber-300">{Math.round(musicVolume * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={Math.round(musicVolume * 100)}
                          onChange={(e) => handleMusicVolumeChange(Number(e.target.value) / 100)}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                  <button
                    onClick={toggleXbox360Lighting}
                    className={`w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                      xbox360LightingEnabled
                        ? 'bg-amber-700/80 border-amber-400 text-amber-50'
                        : 'bg-[#1a110b] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                    }`}
                  >
                    {xbox360LightingEnabled ? 'Golden Hour: On' : 'Golden Hour: Off'}
                  </button>
                  <button
                    onClick={() => {
                      setQuickBarOpen(false);
                      setModelsOpen(true);
                    }}
                    className="w-full text-left px-2 py-1 border border-emerald-500/70 bg-emerald-950/70 hover:bg-emerald-900/80 text-[10px] sm:text-[11px] font-hud-mono text-emerald-100 cursor-pointer"
                  >
                    Models (.glb / .fbx)
                  </button>
                  {typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent || '') && (
                    <button
                      onClick={() => {
                        setQuickBarOpen(false);
                        setIosModalOpen(true);
                      }}
                      className="w-full text-left px-2 py-1 bg-[#101820] border border-cyan-600/70 text-[10px] sm:text-[11px] font-hud-mono text-cyan-300 hover:bg-cyan-950/60 cursor-pointer"
                    >
                      iPhone Full-Screen Tip
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                {hud.zone === 'jundland' && !touchEnabled && (
                  <button
                    onClick={() =>
                      hud.vehicle?.mounted
                        ? engineBridgeRef.current.dismountVehicle?.()
                        : engineBridgeRef.current.mountVehicle?.()
                    }
                    className={`px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                      hud.vehicle?.mounted
                        ? 'bg-amber-700/85 border-amber-300 text-amber-50'
                        : 'bg-[#160f0a]/90 border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                    }`}
                  >
                    {hud.vehicle?.mounted ? 'Dismount [G]' : 'Speeder [G]'}
                  </button>
                )}
                <button
                  onClick={toggleFirstPerson}
                  className={`px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                    firstPerson
                      ? 'bg-cyan-800/85 border-cyan-400 text-cyan-50'
                      : 'bg-[#160f0a]/90 border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                  }`}
                >
                  {firstPerson ? '1st View' : '3rd View'}
                </button>
                <button
                  onClick={() => setQuickBarOpen((q) => !q)}
                  className={`px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                    quickBarOpen
                      ? 'bg-amber-700/80 border-amber-400 text-amber-50'
                      : 'bg-[#160f0a]/90 border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                  }`}
                >
                  Options {quickBarOpen ? '▾' : '▲'}
                </button>
                {hud.zone === 'player_house' && (
                  <>
                    {!visitingOwnerId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDecorateOpen((d) => {
                            if (d) engineBridgeRef.current.cancelHousePlacement?.();
                            return !d;
                          });
                        }}
                        className={`px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                          decorateOpen
                            ? 'bg-emerald-700/90 border-emerald-300 text-white'
                            : 'bg-[#160f0a]/90 border-emerald-500/70 text-emerald-200 hover:bg-emerald-900/50'
                        }`}
                      >
                        {decorateOpen ? 'Done' : 'Decorate'}
                      </button>
                    ) : (
                      <div className="px-2 py-1 bg-cyan-950/90 border border-cyan-400/70 text-[10px] font-hud-mono text-cyan-100">
                        Visiting {friendHouses.find((h) => h.ownerId === visitingOwnerId)?.ownerName ?? 'Friend'}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => engineBridgeRef.current.exitHouse?.()}
                      className="px-2 py-1 bg-[#160f0a]/90 border border-amber-500/70 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                    >
                      Exit
                    </button>
                  </>
                )}
                <button
                  onClick={() => setPaused((p) => !p)}
                  className="px-2.5 py-1 bg-[#160f0a]/90 border border-amber-600/70 text-[10px] sm:text-[11px] font-hud-mono text-amber-100 hover:bg-amber-800/60 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Menu</span>
                  <span className="text-cyan-300 font-bold">
                    {mpPlayers.length > 1 ? `· ${mpPlayers.length}` : ''}
                  </span>
                </button>
              </div>
            </div>

            {/* Room / Zone / Party Chat & Emote Strip */}
            {!dialogue && !paused && !taxiModalOpen && !bettingModalOpen && !ticketModalOpen && !sabaccModalOpen && !droidPickerOpen && !tradeSession && !garageModalOpen && !jawaModalOpen && !timeTrialModalOpen && !satMapOpen && !houseDoorModalPlot && !stashOpen && !jukeboxOpen && !decorateOpen && (
              <ChatOverlay
                connected={mpStatus === 'connected'}
                hasParty={Boolean(partyId)}
                messages={chatMessages}
                chatOpen={chatOpen}
                onToggleChat={setChatOpen}
                onSendChat={(channel, text) => engineBridgeRef.current.sendChat?.(channel, text)}
                onOpenEmoteWheel={() => setEmoteWheelOpen(true)}
                touchEnabled={touchEnabled}
                focusTrigger={chatFocusTrigger}
              />
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* SPEEDER TAXI DISPATCH TERMINAL MODAL (TOUCH-SCROLL & SAFE AREA)  */}
        {/* ================================================================ */}
        {started && taxiModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Speeder Taxi Boarding Gate"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTaxiModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[440px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-teal-500/80 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div>
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-teal-300">
                    Outer Rim Transit Dispatch
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100">
                    Speeder Taxi Boarding Gate
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTaxiModalOpen(false)}
                  className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                <div className="flex items-center justify-between text-[11px] font-hud-mono bg-[#1d130d] border border-amber-800/50 px-2.5 py-1.5 mb-2.5">
                  <span>Balance: {hud.credits} CR</span>
                  <span className={hud.taxiFare === 0 ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
                    {hud.hasFreeTaxiPass
                      ? 'Fare: FREE (Courier Marker)'
                      : hud.taxiFare < 15
                      ? `Fare: ${hud.taxiFare} CR (Protocol Droid 50% Off)`
                      : 'Standard Fare: 15 CR'}
                  </span>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      {
                        id: 'spaceport' as const,
                        title: 'Mos Eisley Spaceport',
                        desc: 'East Gate Taxi Plaza · Shops, Docking Bay 7 & Cantina',
                        locked: false,
                      },
                      {
                        id: 'jundland' as const,
                        title: 'Jundland Wastes Outpost',
                        desc: 'Canyon Trailhead · Moisture Farms & Raider Crossing',
                        locked: false,
                      },
                      {
                        id: 'mos_espa' as const,
                        title: 'Mos Espa Grand Arena',
                        desc: 'Podrace Circuit, Bookie Kiosk & VIP Spectator Stands',
                        locked: !hud.discoveredMosEspa,
                      },
                    ]
                  ).map((dest) => {
                    const isCurrent = hud.zone === dest.id;
                    const fare = hud.taxiFare;
                    const disabled = isCurrent || dest.locked || hud.credits < fare;
                    return (
                      <button
                        key={dest.id}
                        disabled={disabled}
                        onClick={() => engineBridgeRef.current.takeTaxiTo?.(dest.id)}
                        className="w-full text-left px-3 py-2 bg-[#1f140d] hover:bg-teal-950/70 disabled:opacity-45 border border-amber-700/60 hover:border-teal-400/70 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-amber-100">{dest.title}</div>
                          <div className="text-[10px] text-amber-200/75 truncate">
                            {dest.locked
                              ? 'Locked — Reach Mos Espa via Jundland Wastes Gate once'
                              : dest.desc}
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-hud-mono font-bold px-2 py-0.5 bg-[#120b07] border border-amber-700/60 text-teal-300">
                          {isCurrent ? 'HERE' : dest.locked ? 'LOCKED' : fare === 0 ? 'FREE' : `${fare} CR`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Optional Fast-Hop Markers Between Discovered Mos Eisley Districts */}
                <div className="mt-3 pt-2.5 border-t border-amber-800/50">
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-300/85 mb-1.5">
                    Mos Eisley Local Fast-Hop ({hud.discoveredDistricts.length}/{MOS_EISLEY_DISTRICTS.length} Discovered)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MOS_EISLEY_DISTRICTS.map((dist) => {
                      const unlocked = hud.discoveredDistricts.includes(dist.id);
                      return (
                        <button
                          key={dist.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => engineBridgeRef.current.fastHopDistrict?.(dist.id)}
                          className="text-left px-2 py-1.5 bg-[#1b120c] hover:bg-amber-950/70 disabled:opacity-40 border border-amber-800/60 hover:border-amber-400/70 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          <div className="text-[10px] font-bold text-amber-100 truncate">{dist.name}</div>
                          <div className="text-[9px] font-hud-mono text-amber-300/70 truncate">
                            {unlocked ? 'FREE HOP' : 'UNDISCOVERED'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PODRACE BOOKIE & BETTING SLIP MODAL (TOUCH-SCROLL & SAFE AREA)   */}
        {/* ================================================================ */}
        {started && bettingModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Podrace Wager Terminal"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setBettingModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[520px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-sky-500/80 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-hud-mono uppercase tracking-wider text-sky-300">
                      Bookie · Heat #{hud.podrace?.heatNumber ?? 1}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[9px] font-hud-mono font-bold ${
                        hud.podrace?.status === 'OPEN'
                          ? 'bg-emerald-900/85 text-emerald-300'
                          : hud.podrace?.status === 'LIVE'
                          ? 'bg-amber-700/85 text-amber-100'
                          : 'bg-sky-900/85 text-sky-200'
                      }`}
                    >
                      {hud.podrace?.status === 'OPEN'
                        ? hud.podrace.waitingForSeat
                          ? 'WAITING FOR SEAT'
                          : `OPEN (${Math.max(0, Math.ceil(hud.podrace.countdown))}s)`
                        : hud.podrace?.status === 'LIVE'
                        ? 'LIVE'
                        : `FIN (${Math.max(0, Math.ceil(hud.podrace?.countdown ?? 0))}s)`}
                    </span>
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100 truncate">
                    Podrace Wager Terminal
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-hud-mono font-bold text-amber-300">
                    {hud.credits} CR
                  </span>
                  <button
                    type="button"
                    onClick={() => setBettingModalOpen(false)}
                    className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                {hud.podrace?.lastSettlement && (
                  <div className="mb-2 px-2.5 py-1 bg-amber-950/75 border border-amber-500/60 text-[11px] font-hud-mono text-amber-200">
                    {hud.podrace.lastSettlement}
                  </div>
                )}

                {hud.podrace?.activeBet && (
                  <div className="mb-2 px-2.5 py-1.5 bg-sky-950/80 border border-sky-400/70 text-[11px] font-hud-mono text-sky-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div>
                        Active Ticket: <strong>{hud.podrace.activeBet.amount} CR</strong> on{' '}
                        <strong>{hud.podrace.activeBet.racerName}</strong> ({hud.podrace.activeBet.odds.toFixed(1)}x)
                      </div>
                      <div className="text-[10px] text-sky-300/90">
                        Est. Payout: {Math.round(hud.podrace.activeBet.amount * hud.podrace.activeBet.odds)} CR
                      </div>
                    </div>
                    {hud.podrace.status === 'OPEN' && (
                      <button
                        type="button"
                        disabled={betPending}
                        onClick={() => engineBridgeRef.current.cancelPodBet?.()}
                        className="px-2.5 py-1 bg-red-950/85 hover:bg-red-800 disabled:opacity-45 border border-red-500/70 text-[10px] font-hud-mono font-bold text-red-100 cursor-pointer disabled:cursor-not-allowed shrink-0"
                      >
                        {betPending ? 'Working...' : 'Cancel & Refund'}
                      </button>
                    )}
                  </div>
                )}

                {hud.podrace && hud.podrace.status !== 'OPEN' && (
                  <div className="mb-2 px-2.5 py-1 bg-[#1e130c] border border-amber-700/60 text-[10px] font-hud-mono text-amber-200/90">
                    {hud.podrace.status === 'LIVE'
                      ? 'Betting window closed — race is underway. New wagers open after this heat finishes.'
                      : `Heat finished — next betting window opens in ${Math.max(0, Math.ceil(hud.podrace.countdown))}s.`}
                  </div>
                )}

                {/* Racer Roster Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-2.5">
                  {(hud.podrace?.standings ?? []).map((r) => {
                    const selected = selectedRacerId === r.id;
                    const backed = hud.podrace?.activeBet?.racerId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRacerId(r.id)}
                        className={`text-left px-2.5 py-1.5 border transition-colors cursor-pointer ${
                          backed
                            ? 'bg-emerald-950/70 border-emerald-400 text-amber-50'
                            : selected
                            ? 'bg-sky-950/75 border-sky-400 text-amber-50'
                            : 'bg-[#1d130d] hover:bg-[#281a12] border-amber-800/60 text-amber-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {hud.podrace?.status !== 'OPEN' && (
                              <span
                                className={`text-[9px] font-hud-mono font-bold px-1 py-0.5 shrink-0 ${
                                  r.dnf
                                    ? 'bg-red-900/80 text-red-200'
                                    : r.rank === 1
                                    ? 'bg-amber-600/85 text-white'
                                    : 'bg-amber-950/80 text-amber-300'
                                }`}
                              >
                                {r.dnf ? 'DNF' : `P${r.rank}`}
                              </span>
                            )}
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: r.accentColor }}
                            />
                            <span className={`text-[11px] font-bold truncate ${r.dnf ? 'line-through opacity-70' : ''}`}>
                              {r.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-hud-mono font-bold text-amber-300 shrink-0">
                            {r.odds.toFixed(1)}x
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[9px] font-hud-mono text-amber-200/75 mt-0.5">
                          <span className="truncate">
                            {backed ? 'YOUR PICK · ' : ''}
                            {r.craftType}
                          </span>
                          <span className="shrink-0 ml-1">
                            {hud.podrace?.status === 'OPEN'
                              ? `${r.condition} · ${'★'.repeat(r.formScore)}`
                              : r.dnf
                              ? 'OUT'
                              : r.finished
                              ? r.gapText
                              : `L${r.lap}/${hud.podrace?.totalLaps ?? 3} · ${r.gapText}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Stake Presets & Action Controls */}
                {(() => {
                  const standingsList = hud.podrace?.standings ?? [];
                  const chosen =
                    standingsList.find((r) => r.id === selectedRacerId) ?? standingsList[0];
                  const maxStake = Math.min(50000, Math.max(0, hud.credits));
                  const effectiveWager =
                    maxStake > 0 ? Math.min(maxStake, Math.max(1, Math.floor(wagerAmount || 1))) : 0;
                  const canBet =
                    hud.podrace?.status === 'OPEN' &&
                    !hud.podrace?.activeBet &&
                    !betPending &&
                    effectiveWager > 0 &&
                    Boolean(chosen);
                  const estPayout = chosen && effectiveWager > 0 ? Math.round(effectiveWager * chosen.odds) : 0;

                  return (
                    <div className="border-t border-amber-800/60 pt-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {[10, 25, 50, 100].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              disabled={betPending || maxStake < amt}
                              onClick={() => setWagerAmount(amt)}
                              className={`px-2 py-1 border text-[10px] font-hud-mono cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                effectiveWager === amt
                                  ? 'bg-amber-600 border-amber-200 text-white font-bold'
                                  : 'bg-[#1f140d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                              }`}
                            >
                              {amt}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={betPending || maxStake <= 0}
                            onClick={() => setWagerAmount(Math.max(1, maxStake))}
                            className="px-2 py-1 bg-amber-900/70 hover:bg-amber-800 disabled:opacity-35 border border-amber-500/70 text-[10px] font-hud-mono font-bold text-amber-100 cursor-pointer disabled:cursor-not-allowed"
                          >
                            MAX
                          </button>
                          <button
                            type="button"
                            disabled={betPending || maxStake <= 0}
                            onClick={() => setWagerAmount((w) => Math.max(1, Math.floor(w) - 10))}
                            className="px-2 py-1 bg-[#1f140d] hover:bg-amber-900/50 disabled:opacity-35 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer disabled:cursor-not-allowed"
                          >
                            -10
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, maxStake)}
                            disabled={betPending || maxStake <= 0}
                            aria-label="Wager amount in credits"
                            value={maxStake > 0 ? effectiveWager : 0}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              if (!Number.isFinite(parsed)) {
                                setWagerAmount(1);
                              } else {
                                setWagerAmount(Math.min(Math.max(1, maxStake), Math.max(1, parsed)));
                              }
                            }}
                            className="w-16 px-1.5 py-1 bg-[#0f0906] border border-amber-700/75 text-[10px] font-hud-mono text-amber-100 text-center disabled:opacity-40"
                          />
                          <button
                            type="button"
                            disabled={betPending || maxStake <= 0}
                            onClick={() =>
                              setWagerAmount((w) => Math.min(Math.max(1, maxStake), Math.floor(w) + 10))
                            }
                            className="px-2 py-1 bg-[#1f140d] hover:bg-amber-900/50 disabled:opacity-35 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer disabled:cursor-not-allowed"
                          >
                            +10
                          </button>
                        </div>
                        <div className="text-[10px] font-hud-mono text-sky-300">
                          {maxStake > 0
                            ? `Stake ${effectiveWager} CR → Win ${estPayout} CR`
                            : 'No Credits Available'}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={!canBet}
                          onClick={() => {
                            if (chosen) {
                              engineBridgeRef.current.placePodBet?.(chosen.id, effectiveWager);
                            }
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          {betPending
                            ? 'Confirming...'
                            : hud.podrace?.activeBet
                            ? 'Ticket Placed'
                            : hud.podrace?.status !== 'OPEN'
                            ? 'Betting Closed'
                            : maxStake <= 0
                            ? 'Insufficient Credits'
                            : `Place ${effectiveWager} CR Bet`}
                        </button>

                        {hud.podrace?.status === 'OPEN' && (
                          <button
                            type="button"
                            disabled={betPending}
                            onClick={() => engineBridgeRef.current.startPodraceNow?.()}
                            className="min-h-[36px] px-3 py-1.5 bg-amber-700 hover:bg-amber-600 disabled:opacity-40 border border-amber-400/70 text-xs font-bold text-amber-50 cursor-pointer disabled:cursor-not-allowed"
                          >
                            Start Heat Now
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* SINGLE ARENA SEAT TICKET VENDOR MODAL (TOUCH-SCROLL & SAFE AREA) */}
        {/* ================================================================ */}
        {started && ticketModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Arena Seat Ticket Vendor"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTicketModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[520px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-amber-500/85 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div>
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-400">
                    Mos Espa Grand Arena Box Office
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100">
                    Select Seating Tier &amp; Teleport
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-hud-mono font-bold text-amber-300">
                    {hud.credits} CR
                  </span>
                  <button
                    type="button"
                    onClick={() => setTicketModalOpen(false)}
                    className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                <div className="space-y-1.5">
                  {MOS_ESPA_SEATS.map((seat) => {
                    const occupants = mpPlayers.filter((p) => p.seatId === seat.id);
                    const isSelfHere = occupants.some((p) => p.id === mpSelfId);
                    const otherCount = occupants.filter((p) => p.id !== mpSelfId).length;
                    const isFull = !isSelfHere && otherCount >= SEAT_CAPACITY_PER_SECTION;
                    const canAfford = hud.credits >= seat.price;
                    return (
                      <button
                        key={seat.id}
                        disabled={!canAfford || isFull}
                        onClick={() => engineBridgeRef.current.buySeatTicket?.(seat.id)}
                        className="w-full text-left px-3 py-2 bg-[#1e130c] hover:bg-amber-950/75 disabled:opacity-45 border border-amber-700/60 hover:border-amber-400/80 flex items-center justify-between gap-2.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-hud-mono font-bold text-amber-400">
                              {seat.tier}
                            </span>
                            <span className="text-[9px] font-hud-mono px-1.5 py-0.5 bg-[#120b07] border border-amber-800/60 text-sky-300">
                              {seat.elevationLabel}
                            </span>
                            <span
                              className={`text-[9px] font-hud-mono px-1.5 py-0.5 border ${
                                isFull
                                  ? 'bg-red-950/80 border-red-600/70 text-red-200'
                                  : occupants.length > 0
                                  ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200'
                                  : 'bg-[#120b07] border-amber-800/60 text-amber-200/80'
                              }`}
                            >
                              {occupants.length}/{SEAT_CAPACITY_PER_SECTION} Seats
                              {occupants.length > 0
                                ? ` · ${occupants.map((p) => (p.id === mpSelfId ? 'You' : p.name)).join(', ')}`
                                : ''}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-amber-50 mt-0.5">{seat.label}</div>
                          <div className="text-[10px] text-amber-200/75 truncate">{seat.viewDesc}</div>
                        </div>
                        <span className="shrink-0 text-[11px] font-hud-mono font-bold px-2.5 py-1 bg-amber-700/85 border border-amber-400/70 text-amber-50">
                          {isFull ? 'Full (2/2)' : `${seat.price} CR · Sit`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* KRAYT'S LUCK CASINO — SABACC CARD TABLE MODAL                    */}
        {/* ================================================================ */}
        {started && sabaccModalOpen && !dialogue && !paused && (
          <SabaccGame
            tableId={activeSabaccTableId}
            credits={hud.credits}
            muted={muted}
            isCssRotatedLandscape={isCssRotatedLandscape}
            mpSelfId={mpSelfId}
            mpStatus={mpStatus}
            roomCode={roomCode}
            playerName={playerName}
            remoteTable={sabaccTableDTO?.tableId === activeSabaccTableId ? sabaccTableDTO : null}
            lastRemoteEvent={sabaccLastEvent?.tableId === activeSabaccTableId ? sabaccLastEvent : null}
            occupancyCount={sabaccOccupancy[activeSabaccTableId] ?? 0}
            onJoinTable={(tid, stake) => engineBridgeRef.current.sabaccJoin?.(tid, stake) ?? false}
            onLeaveTable={() => engineBridgeRef.current.sabaccLeave?.()}
            onSetStake={(stake) => engineBridgeRef.current.sabaccSetStake?.(stake)}
            onSetReady={(ready) => engineBridgeRef.current.sabaccSetReady?.(ready)}
            onDeal={(stake) => engineBridgeRef.current.sabaccDeal?.(stake)}
            onAction={(action, opts) => engineBridgeRef.current.sabaccAction?.(action, opts)}
            onNextHand={() => engineBridgeRef.current.sabaccNextHand?.()}
            onCreditsDelta={(delta) => engineBridgeRef.current.applyCreditsDelta?.(delta)}
            onLeave={() => {
              engineBridgeRef.current.sabaccLeave?.();
              setSabaccModalOpen(false);
            }}
          />
        )}

        {/* ================================================================ */}
        {/* OUTPOST REPULSORCRAFT GARAGE SELECTION MODAL                     */}
        {/* ================================================================ */}
        {started && garageModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Outpost Repulsorcraft Garage"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setGarageModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[460px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-amber-500/85 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div className="min-w-0">
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-400">
                    Outer Rim Repulsorcraft Bay
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100 truncate">
                    {activeGaragePad?.name ?? 'Outpost Speeder Garage'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setGarageModalOpen(false)}
                  className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4 space-y-2.5" {...modalScrollTouch}>
                {(['landspeeder', 'swoop'] as const).map((kind) => {
                  const spec = VEHICLE_SPECS[kind];
                  const isCurrent = hud.vehicle?.kind === kind;
                  const topKmh = Math.round(
                    spec.maxSpeed * (hud.jawaUpgrades.speed ? 1.12 : 1) * 3.6
                  );
                  return (
                    <div
                      key={kind}
                      className={`p-3 border transition-colors ${
                        isCurrent
                          ? 'bg-amber-950/55 border-amber-400/80'
                          : 'bg-[#1c120c] border-amber-800/65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs sm:text-sm font-bold text-amber-200">
                          {spec.name}
                        </div>
                        <span className="text-[10px] font-hud-mono px-2 py-0.5 bg-[#120b07] border border-amber-700/60 text-cyan-300 shrink-0">
                          {topKmh} KM/H · {spec.boostMultiplier.toFixed(1)}x Boost
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-amber-100/80 leading-snug">
                        {spec.description}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-hud-mono text-amber-300/80">
                          {isCurrent ? 'Active Craft · [G] Summon' : 'Free Outpost Dispatch'}
                        </span>
                        <button
                          type="button"
                          onClick={() => engineBridgeRef.current.mountVehicle?.(kind)}
                          className="min-h-[34px] px-3.5 py-1 bg-amber-600 hover:bg-amber-500 border border-amber-300/75 text-xs font-bold text-[#140d07] cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Deploy Craft
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* JAWA SANDCRAWLER SALVAGE BARTER MODAL                            */}
        {/* ================================================================ */}
        {started && jawaModalOpen && !dialogue && !paused && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <JawaTradeModal
              credits={hud.credits}
              scrapCount={hud.scrapCount}
              bactaCount={hud.bactaCount}
              hasBoostUpgrade={hud.jawaUpgrades.boost}
              hasSpeedUpgrade={hud.jawaUpgrades.speed}
              hasRadarUpgrade={hud.jawaUpgrades.radar}
              onBuyWithCredits={(item) => engineBridgeRef.current.buyJawaItem?.(item)}
              onBarterWithScrap={(item) => engineBridgeRef.current.barterJawaScrap?.(item)}
              onClose={() => setJawaModalOpen(false)}
            />
          </div>
        )}

        {/* ================================================================ */}
        {/* CANYON SPEEDER TIME TRIAL & GALACTIC LEADERBOARD MODAL           */}
        {/* ================================================================ */}
        {started && timeTrialModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Canyon Speeder Time Trial"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTimeTrialModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[540px] max-h-full overflow-hidden flex flex-col bg-[#12161d]/96 border-2 border-cyan-500/80 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-cyan-800/60 px-3 sm:px-4 py-2.5 bg-[#0c1016]">
                <div className="min-w-0">
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300">
                    Mos Eisley Outpost · Canyon Circuit
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100 truncate">
                    Time Trial &amp; Galactic Leaderboard
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTimeTrialModalOpen(false)}
                  className="min-h-[38px] px-3.5 py-1 bg-[#1e2631] hover:bg-cyan-950 border border-cyan-700/60 text-xs font-hud-mono text-cyan-100 cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4 space-y-3" {...modalScrollTouch}>
                {hud.timeTrial.lastRun && (
                  <div className="p-2.5 bg-[#19222d] border border-cyan-500/70 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300">
                        Last Run · {VEHICLE_SPECS[hud.timeTrial.lastRun.vehicleKind].name}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-base font-hud-mono font-bold tabular-nums text-white">
                          {formatRaceTimeMs(hud.timeTrial.lastRun.timeMs)}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-hud-mono font-bold border ${
                            hud.timeTrial.lastRun.medal === 'GOLD'
                              ? 'bg-amber-900/80 text-amber-200 border-amber-400'
                              : hud.timeTrial.lastRun.medal === 'SILVER'
                              ? 'bg-slate-700/80 text-slate-100 border-slate-300'
                              : hud.timeTrial.lastRun.medal === 'BRONZE'
                              ? 'bg-orange-950/80 text-orange-200 border-orange-500'
                              : 'bg-cyan-950/80 text-cyan-200 border-cyan-600'
                          }`}
                        >
                          {hud.timeTrial.lastRun.medal}
                        </span>
                        {hud.timeTrial.lastRun.isNewBest && (
                          <span className="text-[10px] font-hud-mono font-bold text-emerald-300">
                            NEW PERSONAL BEST
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(['landspeeder', 'swoop'] as const).map((kind) => {
                    const spec = VEHICLE_SPECS[kind];
                    const targets = TIME_TRIAL_MEDAL_TARGETS[kind];
                    const pb =
                      kind === 'swoop'
                        ? hud.timeTrial.bestSwoopMs
                        : hud.timeTrial.bestLandspeederMs;
                    return (
                      <div
                        key={kind}
                        className="p-3 bg-[#151c25] border border-cyan-800/70 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs sm:text-sm font-bold text-amber-200">
                            {spec.name}
                          </div>
                          <div className="mt-1 text-[10px] font-hud-mono text-cyan-200/85 space-y-0.5 tabular-nums">
                            <div>
                              Gold {formatRaceTimeMs(targets.goldMs)} · Silver {formatRaceTimeMs(targets.silverMs)}
                            </div>
                            <div>Bronze {formatRaceTimeMs(targets.bronzeMs)}</div>
                          </div>
                          <div className="mt-1.5 text-[11px] font-hud-mono tabular-nums text-amber-300 font-bold">
                            Local PB: {pb !== null ? formatRaceTimeMs(pb) : 'No time set'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => engineBridgeRef.current.startTimeTrial?.(kind)}
                          className="w-full min-h-[36px] px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/80 text-xs font-bold text-[#07111a] cursor-pointer"
                        >
                          Launch Time Trial
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-cyan-900/70 pt-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-cyan-200">
                      Galactic Top 15
                    </div>
                    <div className="flex items-center gap-1">
                      {(['landspeeder', 'swoop'] as const).map((tabKind) => {
                        const active = leaderboardVehicleTab === tabKind;
                        return (
                          <button
                            key={tabKind}
                            type="button"
                            onClick={() => {
                              setLeaderboardVehicleTab(tabKind);
                              void refreshTimeTrialLeaderboard(tabKind);
                            }}
                            className={`px-2.5 py-1 text-[10px] font-hud-mono font-bold border cursor-pointer ${
                              active
                                ? 'bg-cyan-700/85 border-cyan-300 text-white'
                                : 'bg-[#17202b] border-cyan-800/70 text-cyan-200/80 hover:text-white'
                            }`}
                          >
                            {tabKind === 'landspeeder' ? 'X-34 Speeder' : 'Swoop Bike'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!cloudUser && (
                    <div className="mb-2 px-2.5 py-1.5 bg-amber-950/50 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200">
                      Sign in via Menu &rarr; Cloud to publish runs to the Galactic Leaderboard (Local PBs saved).
                    </div>
                  )}

                  {leaderboardLoading ? (
                    <div className="py-4 text-center text-xs font-hud-mono text-cyan-200/75">
                      Syncing Galactic Timing Relay...
                    </div>
                  ) : leaderboardError ? (
                    <div className="py-3 px-2.5 bg-red-950/40 border border-red-700/60 text-xs font-hud-mono text-red-200">
                      {leaderboardError}
                    </div>
                  ) : leaderboardEntries.length === 0 ? (
                    <div className="py-4 text-center text-xs font-hud-mono text-cyan-200/70">
                      No official runs recorded for this class yet. Set the first benchmark!
                    </div>
                  ) : (
                    <div className="border border-cyan-900/70 bg-[#0d131a]">
                      <div className="grid grid-cols-[28px_1fr_auto_auto] gap-2 px-2.5 py-1.5 border-b border-cyan-900/70 text-[10px] font-hud-mono uppercase text-cyan-300/80">
                        <span>#</span>
                        <span>Pilot</span>
                        <span>Spec</span>
                        <span className="text-right">Time</span>
                      </div>
                      <div className="divide-y divide-cyan-950/70">
                        {leaderboardEntries.map((entry, idx) => {
                          const isSelf = Boolean(cloudUser?.uid && entry.ownerId === cloudUser.uid);
                          return (
                            <div
                              key={`${entry.ownerId}-${idx}`}
                              className={`grid grid-cols-[28px_1fr_auto_auto] gap-2 items-center px-2.5 py-1.5 text-[11px] font-hud-mono ${
                                isSelf ? 'bg-cyan-900/40 text-amber-200 font-bold' : 'text-cyan-50'
                              }`}
                            >
                              <span className="text-cyan-300 tabular-nums">{idx + 1}</span>
                              <span className="truncate">
                                {entry.callsign}
                                {isSelf ? ' (YOU)' : ''}
                              </span>
                              <span className="text-[9px] px-1 py-0.5 bg-[#15202b] border border-cyan-800/60 text-emerald-300">
                                {entry.jawaTuned ? 'JAWA' : 'STOCK'}
                              </span>
                              <span className="tabular-nums text-right text-amber-200">
                                {formatRaceTimeMs(entry.timeMs)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* NPC DIALOGUE PANEL (SCROLLABLE & TOUCH-FRIENDLY EXIT)            */}
        {/* ================================================================ */}
        {dialogue && (
          <div
            className="absolute inset-0 z-30 flex items-end justify-center bg-black/35 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Conversation"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                engineBridgeRef.current.triggerAction?.('close');
              }
            }}
          >
            <div
              className="w-full max-w-[580px] max-h-[90%] overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-amber-600/85 text-amber-50 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2 bg-[#100a06]">
                <div className="min-w-0">
                  <span className="text-sm font-bold text-amber-300">{dialogue.speaker}</span>
                  <span className="text-[10px] font-hud-mono text-amber-400/75 ml-2 hidden sm:inline">
                    {dialogue.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => engineBridgeRef.current.triggerAction?.('close')}
                  className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>
              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                <p className="text-xs leading-relaxed text-amber-100 min-h-[36px] mb-3">
                  {dialogue.shownText}
                </p>
                <div className="flex flex-wrap gap-2">
                  {dialogue.choices.map((c, idx) => (
                    <button
                      key={idx}
                      onClick={() => engineBridgeRef.current.triggerAction?.(c.action, c.nextNode)}
                      className="min-h-[36px] px-3 py-1.5 bg-amber-900/50 hover:bg-amber-700/70 border border-amber-500/60 text-xs text-amber-100 font-medium cursor-pointer transition-colors"
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PAUSE / INVENTORY / CLASS / MULTIPLAYER MENU (TAB)               */}
        {/* ================================================================ */}
        {paused && (
          <MenuModal
            menuTab={menuTab}
            onTabChange={setMenuTab}
            zoneName={hud.zoneName}
            credits={hud.credits}
            inventory={hud.inventory}
            itemsCatalog={ITEMS}
            hasSaveFile={hasSaveFile}
            saveFeedback={saveFeedback}
            selectedClass={selectedClass}
            playerName={playerName}
            roomCode={roomCode}
            mpStatus={mpStatus}
            mpSelfId={mpSelfId}
            mpHostId={mpHostId}
            mpMode={mpMode}
            mpPlayers={mpPlayers}
            mpFeedback={mpFeedback}
            partyId={partyId}
            pendingPartyInvite={pendingPartyInvite}
            zoneNames={Object.fromEntries(Object.values(ZONES).map((z) => [z.id, z.name]))}
            onClose={() => setPaused(false)}
            onUseBacta={() => engineBridgeRef.current.useBacta?.()}
            onSaveGame={() => engineBridgeRef.current.saveGame?.()}
            onLoadGame={() => engineBridgeRef.current.loadGame?.()}
            onResetGame={() => engineBridgeRef.current.resetGame?.()}
            isFullViewport={isFullViewport}
            isCssRotatedLandscape={isCssRotatedLandscape}
            gamepadConnected={gamepadConnected}
            onExitFullscreen={() => void toggleFullscreenHorizontal()}
            onSelectClass={(cid) => engineBridgeRef.current.setPlayerClass?.(cid)}
            onUpdateName={(name) => engineBridgeRef.current.setPlayerDisplayName?.(name)}
            onJoinRoom={(code) => engineBridgeRef.current.joinRoom?.(code)}
            onCreateNewRoom={() => engineBridgeRef.current.createNewRoom?.()}
            onHostRoom={() => engineBridgeRef.current.hostCurrentRoom?.()}
            onInviteToParty={(targetId) => engineBridgeRef.current.inviteToParty?.(targetId)}
            onRespondPartyInvite={(fromId, accept) => engineBridgeRef.current.respondPartyInvite?.(fromId, accept)}
            onLeaveParty={() => engineBridgeRef.current.leaveParty?.()}
            onInspectPlayer={(targetId) => setInspectedPlayerId(targetId)}
            onTradePlayer={(targetId) => engineBridgeRef.current.requestTrade?.(targetId)}
            crtEnabled={crtEnabled}
            onToggleCrt={toggleCrtFilter}
            xbox360LightingEnabled={xbox360LightingEnabled}
            onToggleXbox360Lighting={toggleXbox360Lighting}
            muted={muted}
            onToggleMute={toggleMute}
            musicVolume={musicVolume}
            onChangeMusicVolume={handleMusicVolumeChange}
            apkMeta={apkMeta}
            cloudUser={cloudUser}
            cloudSyncStatus={cloudSyncStatus}
            cloudLastSavedAt={cloudLastSavedAt}
            cloudAuthBusy={cloudAuthBusy}
            cloudAuthError={cloudAuthError}
            isNativeWebView={isNativeWebView}
            localSaveSavedAt={localSaveSummary?.savedAt ?? null}
            onExportSaveFile={handleExportSaveFile}
            onGetSaveCode={handleGetSaveCode}
            onImportSaveRaw={(raw) => handleImportSaveRaw(raw, false)}
            currentZone={hud.zone}
            discoveredMosEspa={hud.discoveredMosEspa}
            onQuickTravel={(dest) => {
              setPaused(false);
              setDialogue(null);
              if (dest === 'spaceport') {
                engineBridgeRef.current.takeTaxiTo?.('spaceport');
              } else {
                engineBridgeRef.current.takeTaxiTo?.(dest);
              }
            }}
            onOpenTaxi={() => {
              setPaused(false);
              setTaxiModalOpen(true);
            }}
            onSignInCloud={() => void handleCloudSignIn()}
            onSignOutCloud={() => void handleCloudSignOut()}
          />
        )}

        {/* Companion Droid Picker / Customizer Modal */}
        <DroidPickerModal
          open={droidPickerOpen}
          currentCompanion={hud.companionDroid}
          isCssRotatedLandscape={isCssRotatedLandscape}
          onConfirm={(cfg) => engineBridgeRef.current.selectCompanionDroid?.(cfg)}
          onClose={() => setDroidPickerOpen(false)}
        />

        {/* Player Homestead Door Modal (Claim / Enter / Relocate / Visit Friends) */}
        <HomesteadDoorModal
          open={started && Boolean(houseDoorModalPlot) && !dialogue && !paused}
          doorPlotId={houseDoorModalPlot ?? 'spaceport'}
          housing={housing}
          credits={hud.credits}
          friendHouses={friendHouses}
          onClaimOrEnter={(plotId) => engineBridgeRef.current.claimOrEnterHouse?.(plotId)}
          onRelocate={(plotId) => engineBridgeRef.current.relocateHouse?.(plotId)}
          onVisitFriend={(ownerId) => engineBridgeRef.current.visitFriendHouse?.(ownerId)}
          onToggleOpen={() => engineBridgeRef.current.toggleHouseOpen?.()}
          onClose={() => setHouseDoorModalPlot(null)}
        />

        {/* Furniture Store Bazaar Modal */}
        <FurnitureStoreModal
          open={started && Boolean(furnitureStoreOpenId) && !dialogue && !paused}
          storeId={furnitureStoreOpenId ?? 'spaceport'}
          credits={hud.credits}
          housing={housing}
          onBuyItem={(itemId, cost) => engineBridgeRef.current.buyStoreItem?.(itemId, cost)}
          onClose={() => setFurnitureStoreOpenId(null)}
        />

        {/* Free-Placement Decorate Dock (Open inside your own Homestead) */}
        <DecorateDock
          open={started && hud.zone === 'player_house' && !visitingOwnerId && decorateOpen && !dialogue && !paused && !stashOpen && !jukeboxOpen && !droidPickerOpen && !sabaccModalOpen}
          housing={housing}
          credits={hud.credits}
          placingItemId={placingItemId}
          placingValid={placingValid}
          placingMovingUid={placingMovingUid}
          placingYawDeg={Math.round((((placingYaw * 180) / Math.PI) % 360 + 360) % 360)}
          selectedPlacedUid={selectedPlacedUid}
          onSelectCatalogItem={(itemId) => engineBridgeRef.current.selectHouseCatalogItem?.(itemId)}
          onRotate={(delta) => engineBridgeRef.current.rotateHouseGhost?.(delta)}
          onConfirmPlace={() => engineBridgeRef.current.confirmHousePlacement?.()}
          onCancelPlace={() => engineBridgeRef.current.cancelHousePlacement?.()}
          onStartMoveSelected={() => engineBridgeRef.current.startMoveSelectedHouseItem?.()}
          onStoreSelected={() => engineBridgeRef.current.storeSelectedHouseItem?.()}
          onClearSelected={() => engineBridgeRef.current.clearSelectedHouseItem?.()}
          onResetLayout={() => engineBridgeRef.current.resetHouseLayout?.()}
          onToggleOpen={() => engineBridgeRef.current.toggleHouseOpen?.()}
          onClose={() => {
            engineBridgeRef.current.cancelHousePlacement?.();
            setDecorateOpen(false);
          }}
        />

        {/* Homestead Personal Stash Vault Modal */}
        <StashVaultModal
          open={started && stashOpen && !dialogue && !paused}
          credits={hud.credits}
          inventory={hud.inventory}
          stashCredits={housing.stashCredits}
          stashItems={housing.stashItems}
          itemsCatalog={ITEMS}
          onDepositCredits={(amt) => engineBridgeRef.current.stashDepositCredits?.(amt)}
          onWithdrawCredits={(amt) => engineBridgeRef.current.stashWithdrawCredits?.(amt)}
          onDepositItem={(id) => engineBridgeRef.current.stashDepositItem?.(id)}
          onWithdrawItem={(id) => engineBridgeRef.current.stashWithdrawItem?.(id)}
          onClose={() => setStashOpen(false)}
        />

        {/* Homestead Jukebox Audio Modal */}
        <JukeboxModal
          open={started && jukeboxOpen && !dialogue && !paused}
          currentTrack={housing.jukeboxTrack}
          onSelectTrack={(track) => engineBridgeRef.current.setJukeboxTrack?.(track)}
          onClose={() => setJukeboxOpen(false)}
        />

        {/* Apple iOS Safari Full-Screen Setup Modal */}
        <IOSFullscreenModal
          open={iosModalOpen}
          onClose={() => setIosModalOpen(false)}
        />

        {/* Orbital Satellite Map Modal ([M] or tap Radar) */}
        <SatMapModal
          open={started && satMapOpen && !dialogue && !paused}
          onClose={() => setSatMapOpen(false)}
          currentZone={hud.zone}
          playerX={hud.playerPos[0]}
          playerZ={hud.playerPos[2]}
          playerY={hud.playerPos[1]}
          camYaw={hud.camYaw}
          activeMarkers={hud.mapMarkers}
          waypoint={mapWaypoint}
          onSetWaypoint={(wp) => {
            setMapWaypoint(wp);
            if (wp && wp.zone === hud.zone) {
              setRadarOpen(true);
            }
          }}
          onQuickTravel={(dest) => {
            setSatMapOpen(false);
            setDialogue(null);
            engineBridgeRef.current.takeTaxiTo?.(dest);
          }}
          discoveredDistricts={hud.discoveredDistricts}
          discoveredJundlandLandmarks={hud.discoveredJundlandLandmarks}
          discoveredMosEspa={hud.discoveredMosEspa}
          getSpaceportHeight={getDesertHeight}
          geometryRegistry={satMapGeometryRef.current}
          playerTrail={hud.playerTrail}
          livePodracers={hud.livePodracers}
          phaseLabel={hud.phaseLabel}
          timeLabel={hud.timeLabel}
        />

        {/* Character Emote Wheel Modal ([B]) */}
        {started && emoteWheelOpen && !dialogue && !paused && (
          <EmoteWheelModal
            onSelectEmote={(emoteId) => engineBridgeRef.current.triggerEmote?.(emoteId)}
            onClose={() => setEmoteWheelOpen(false)}
          />
        )}

        {/* Nearby / Squad Player Inspection Modal */}
        {started &&
          inspectedPlayerId &&
          !dialogue &&
          !paused &&
          (() => {
            const target = mpPlayers.find((p) => p.id === inspectedPlayerId);
            if (!target) return null;
            return (
              <PlayerInspectModal
                target={target}
                zoneName={ZONES[target.zone as ZoneId]?.name ?? target.zone}
                myPartyId={partyId}
                onOfferTrade={(targetId) => {
                  setInspectedPlayerId(null);
                  engineBridgeRef.current.requestTrade?.(targetId);
                }}
                onInviteParty={(targetId) => {
                  engineBridgeRef.current.inviteToParty?.(targetId);
                  setInspectedPlayerId(null);
                }}
                onWaveAtPlayer={() => {
                  engineBridgeRef.current.triggerEmote?.('wave');
                  setInspectedPlayerId(null);
                }}
                onClose={() => setInspectedPlayerId(null)}
              />
            );
          })()}

        {/* Two-Sided Locked Trade Escrow Modal */}
        {started && tradeSession && !dialogue && !paused && (
          <TradeModal
            session={tradeSession}
            selfId={mpSelfId}
            myCredits={hud.credits}
            myInventory={hud.inventory}
            onUpdateOffer={(tradeId, credits, items) =>
              engineBridgeRef.current.updateTradeOffer?.(tradeId, credits, items)
            }
            onSetLocked={(tradeId, locked) =>
              engineBridgeRef.current.setTradeLocked?.(tradeId, locked)
            }
            onConfirm={(tradeId) => engineBridgeRef.current.confirmTrade?.(tradeId)}
            onCancel={(tradeId) => engineBridgeRef.current.cancelTrade?.(tradeId)}
          />
        )}

        {/* Incoming Party / Trade Invite Toast (visible even when menu is closed) */}
        {started && !paused && pendingPartyInvite && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 bg-[#251532]/95 border-2 border-purple-400 px-3 py-2 flex items-center gap-2.5 text-xs text-purple-100 shadow-2xl">
            <span>
              Party invite from <strong className="text-white">{pendingPartyInvite.fromName}</strong>
            </span>
            <button
              type="button"
              onClick={() => engineBridgeRef.current.respondPartyInvite?.(pendingPartyInvite.fromId, true)}
              className="px-2 py-0.5 bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => engineBridgeRef.current.respondPartyInvite?.(pendingPartyInvite.fromId, false)}
              className="px-2 py-0.5 bg-[#1b110c] hover:bg-amber-900/60 border border-amber-700/60 text-amber-100 cursor-pointer"
            >
              Decline
            </button>
          </div>
        )}

        {started && !paused && pendingTradeInvite && !tradeSession && (
          <div
            className={`absolute left-1/2 -translate-x-1/2 z-40 bg-[#1a1109]/96 border border-amber-500 px-3 py-2 flex items-center gap-2.5 text-xs text-amber-100 shadow-2xl ${
              pendingPartyInvite ? 'top-24' : 'top-14'
            }`}
          >
            <span>
              Trade offer from <strong className="text-white">{pendingTradeInvite.fromName}</strong>
            </span>
            <button
              type="button"
              onClick={() =>
                engineBridgeRef.current.respondTrade?.(pendingTradeInvite.tradeId, true)
              }
              className="px-2.5 py-0.5 bg-amber-600 hover:bg-amber-500 text-[#140d07] font-bold cursor-pointer"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() =>
                engineBridgeRef.current.respondTrade?.(pendingTradeInvite.tradeId, false)
              }
              className="px-2 py-0.5 bg-[#241710] hover:bg-red-950/70 border border-amber-700/60 text-amber-100 cursor-pointer"
            >
              Decline
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* TITLE / PRESS START OVERLAY                                      */}
        {/* ================================================================ */}
        {!started && (
          <div
            className="overflow-y-auto safe-modal-inset absolute inset-0 z-30 bg-[#0d0805]/86 flex flex-col items-center p-2.5 sm:p-6 text-center"
            data-gamepad-overlay="true"
            onPointerDown={(e) => e.stopPropagation()}
            {...modalScrollTouch}
          >
            <div className="m-auto w-full max-w-[620px] flex flex-col items-center py-2">
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-amber-100 mb-1">
                Outer Rim: Awakening
              </h1>
              <p className="text-xs sm:text-sm text-amber-200/80 max-w-md mb-3 leading-relaxed">
                Progress auto-saves directly to this device. No sign-in required to play, save, or join rooms.
              </p>

              {/* Device Save & Optional Cloud Account Strip */}
              <div className="w-full max-w-[620px] bg-[#160f0a]/92 border border-amber-700/65 p-2.5 sm:p-3 mb-3 text-left flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {cloudUser?.photoURL ? (
                    <img
                      src={cloudUser.photoURL}
                      alt={cloudUser.displayName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 object-cover border border-amber-500/70 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 flex items-center justify-center bg-[#241710] border border-emerald-600/55 text-[10px] font-bold text-emerald-300 shrink-0">
                      {cloudUser ? cloudUser.displayName.slice(0, 2).toUpperCase() : 'SAV'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-100 truncate">
                      {cloudUser
                        ? cloudUser.displayName
                        : localSaveSummary
                        ? `Device Save · ${localSaveSummary.playerName || playerName}`
                        : 'Device Save Active'}
                    </div>
                    <div className="text-[11px] font-hud-mono text-amber-200/75 truncate">
                      {cloudUser
                        ? cloudProfile
                          ? `${ZONES[cloudProfile.zone]?.name ?? 'Mos Eisley'} · ${cloudProfile.credits} CR · Cloud ${cloudProfile.savedAt}`
                          : cloudSyncStatus === 'loading'
                          ? 'Loading cloud character...'
                          : `${cloudUser.email} · Ready`
                        : localSaveSummary
                        ? `${ZONES[localSaveSummary.zone]?.name ?? 'Mos Eisley'} · ${localSaveSummary.credits} CR · Saved ${localSaveSummary.savedAt}`
                        : 'Auto-saves credits, gear, and quests on this device.'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <input
                    type="text"
                    value={titleNameDraft}
                    onChange={(e) => {
                      const next = e.target.value.slice(0, 16);
                      setTitleNameDraft(next);
                      engineBridgeRef.current.setPlayerDisplayName?.(next);
                    }}
                    placeholder="Callsign"
                    maxLength={16}
                    aria-label="Character callsign"
                    className="w-28 sm:w-32 min-h-[36px] bg-[#0f0906] border border-amber-700/70 px-2.5 text-xs text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setTitleImportOpen((prev) => !prev);
                      setTitleImportMsg(null);
                    }}
                    className="min-h-[36px] px-2.5 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs text-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    Import Save
                  </button>
                  {cloudUser ? (
                    <button
                      type="button"
                      onClick={() => void handleCloudSignOut()}
                      disabled={cloudAuthBusy}
                      className="min-h-[36px] px-3 bg-[#241710] hover:bg-red-950/70 border border-amber-700/60 text-xs text-amber-200 cursor-pointer disabled:opacity-50"
                    >
                      Sign Out
                    </button>
                  ) : !isNativeWebView ? (
                    <button
                      type="button"
                      onClick={() => void handleCloudSignIn()}
                      disabled={cloudAuthBusy}
                      className="min-h-[36px] px-3 bg-[#241710] hover:bg-amber-900/60 border border-amber-600/60 text-xs text-amber-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {cloudAuthBusy ? 'Signing In...' : 'Cloud Sign-In'}
                    </button>
                  ) : null}
                </div>
                {titleImportOpen && (
                  <div className="w-full mt-1 pt-2 border-t border-amber-800/50 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={titleImportText}
                        onChange={(e) => setTitleImportText(e.target.value)}
                        placeholder="Paste RIM1:... save code or JSON"
                        className="flex-1 min-w-[180px] min-h-[34px] bg-[#0f0906] border border-amber-700/70 px-2.5 text-[11px] font-hud-mono text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleImportSaveRaw(titleImportText, true)}
                        className="min-h-[34px] px-3 bg-amber-600 hover:bg-amber-500 text-xs font-bold text-[#140d07] cursor-pointer"
                      >
                        Load
                      </button>
                      <label className="min-h-[34px] px-2.5 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs text-amber-200 cursor-pointer inline-flex items-center">
                        File
                        <input
                          type="file"
                          accept=".json,application/json,text/plain"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                handleImportSaveRaw(reader.result, true);
                              }
                            };
                            reader.readAsText(file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}
                {titleImportMsg && (
                  <div className="w-full text-[11px] font-hud-mono text-amber-300">
                    {titleImportMsg}
                  </div>
                )}
                {cloudAuthError && !cloudUser && (
                  <div
                    role="alert"
                    className="w-full mt-1 px-2.5 py-1.5 bg-red-950/75 border border-red-500/70 text-[11px] font-hud-mono text-red-100 leading-snug break-words"
                  >
                    {cloudAuthError}
                  </div>
                )}
              </div>

              {/* Compact Class Picker */}
              <div className="w-full max-w-[620px] grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3.5 sm:mb-4">
                {CLASS_ORDER.map((cid) => {
                  const cls = PLAYER_CLASSES[cid];
                  const active = cid === selectedClass;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => engineBridgeRef.current.setPlayerClass?.(cid, true)}
                      className={`p-2 border text-left transition-colors cursor-pointer ${
                        active
                          ? `${cls.badgeBgCss} shadow-md`
                          : 'bg-[#1a110b]/90 border-amber-800/60 hover:border-amber-500/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-[11px] font-bold truncate ${active ? 'text-white' : 'text-amber-100'}`}>
                          {cls.shortName}
                        </span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: cls.boltColorCss }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className={`text-[9px] font-hud-mono truncate mt-0.5 ${cls.accentCss}`}>
                        {cls.tagline}
                      </div>
                      <div className="text-[9px] font-hud-mono text-amber-200/75 mt-1">
                        HP {cls.baseMaxHp} · DMG {cls.blasterDamage}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                {cloudUser && cloudProfile ? (
                  <button
                    type="button"
                    data-start="true"
                    data-gp-autofocus="true"
                    onClick={() => {
                      engineBridgeRef.current.applyExternalSave?.(cloudProfile);
                      handleStartGame();
                    }}
                    className="min-h-[40px] px-5 sm:px-6 py-2 sm:py-2.5 bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/70 text-xs sm:text-sm font-bold text-white tracking-wide cursor-pointer transition-colors"
                  >
                    Continue Cloud Character
                  </button>
                ) : (
                  <button
                    type="button"
                    data-start="true"
                    data-gp-autofocus="true"
                    onClick={handleStartGame}
                    className="min-h-[40px] px-5 sm:px-6 py-2 sm:py-2.5 bg-amber-600 hover:bg-amber-500 text-xs sm:text-sm font-bold text-white tracking-wide cursor-pointer transition-colors"
                  >
                    {cloudUser ? 'Start Cloud Character' : 'Enter Cantina'}
                  </button>
                )}
                {!isFullViewport && (
                  <button
                    type="button"
                    onClick={() => {
                      void toggleFullscreenHorizontal();
                      handleStartGame();
                    }}
                    className="min-h-[40px] px-4 py-2 sm:py-2.5 bg-amber-900/70 hover:bg-amber-800/80 border border-amber-500/70 text-xs sm:text-sm font-bold text-amber-100 cursor-pointer transition-colors"
                  >
                    Full-Screen Horizontal
                  </button>
                )}
                {hasSaveFile && !(cloudUser && cloudProfile) && (
                  <button
                    type="button"
                    onClick={() => {
                      handleStartGame();
                      engineBridgeRef.current.loadGame?.();
                    }}
                    className="min-h-[40px] px-4 sm:px-5 py-2 sm:py-2.5 bg-[#231710] hover:bg-amber-900/60 border border-amber-600/70 text-xs sm:text-sm font-bold text-amber-200 cursor-pointer transition-colors"
                  >
                    Continue Saved Run
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModelsOpen(true)}
                  className="min-h-[40px] px-4 py-2 sm:py-2.5 bg-cyan-900/80 hover:bg-cyan-800/90 border border-cyan-500/70 text-xs sm:text-sm font-bold text-cyan-100 cursor-pointer transition-colors"
                >
                  Load .fbx / .glb Models
                </button>
                {apkMeta?.available && (
                  <a
                    href={`./${apkMeta.filename}`}
                    download={apkMeta.filename}
                    className="min-h-[40px] px-4 sm:px-5 py-2 sm:py-2.5 bg-emerald-800/90 hover:bg-emerald-700 border border-emerald-500/70 text-xs sm:text-sm font-bold text-white cursor-pointer transition-colors inline-flex items-center"
                  >
                    Download Android APK
                    {typeof apkMeta.sizeBytes === 'number' && apkMeta.sizeBytes > 0
                      ? ` (${(apkMeta.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`
                      : ''}
                  </a>
                )}
              </div>

              {/* Optional Join Room Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isValidRoomCode(joinCodeInput)) {
                    engineBridgeRef.current.joinRoom?.(joinCodeInput);
                    handleStartGame();
                  }
                }}
                className="mt-3 flex flex-wrap items-center justify-center gap-2"
              >
                <span className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300/90">
                  Room: <strong className="tracking-[0.14em]">{roomCode}</strong>
                </span>
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(normalizeRoomCode(e.target.value))}
                  placeholder="Join code..."
                  maxLength={8}
                  aria-label="Join friend room code"
                  className="w-36 bg-[#160f0a] border border-amber-700/70 px-2.5 py-1 text-[11px] font-hud-mono uppercase tracking-wider text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={!isValidRoomCode(joinCodeInput)}
                  className="min-h-[34px] px-2.5 py-1 bg-cyan-800 hover:bg-cyan-700 disabled:opacity-40 border border-cyan-500/60 text-[11px] font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                >
                  Join &amp; Play
                </button>
              </form>

              <div className="mt-3 sm:mt-4 text-[10px] sm:text-[11px] font-hud-mono text-amber-300/75 px-2">
                {gamepadConnected
                  ? 'Controller: D-Pad / L-Stick Navigate · R-Stick Scroll · LB/RB Class & Tabs · A Select · B Back · Start Menu'
                  : 'WASD Move · Q/E or Drag Look · V View · Space Use · Click/F Fire · Tab Menu & Room Code'}
              </div>
            </div>
          </div>
        )}
        <ModelManagerModal
          open={modelsOpen}
          onClose={() => setModelsOpen(false)}
          currentZone={hud.zone}
          currentZoneLabel={ZONES[hud.zone].name}
          assets={glbAssets}
          manifest={glbManifest}
          uploading={glbUploading}
          uploadStatus={glbUploadStatus}
          errorText={glbError}
          onUploadFile={handleGlbUpload}
          onChangeAssetCategory={handleGlbCategoryChange}
          onDeleteAsset={handleGlbDeleteAsset}
          onUpdateSlot={handleGlbUpdateSlot}
          onPlaceInCurrentZone={handleGlbPlaceInCurrentZone}
          onUpdatePlacement={handleGlbUpdatePlacement}
          onDuplicatePlacement={handleGlbDuplicatePlacement}
          onDeletePlacement={handleGlbDeletePlacement}
          onSnapPlacementToGround={handleGlbSnapGround}
          customCharacterName={customCharOverrideName}
          onResetCharacterToDefault={() => void handleResetCharacterToDefault()}
          diskStatus={glbDiskStatus}
          onUploadCanonical={(files, slot) =>
            void handleGlbUpload(
              files,
              slot === 'player' ? 'character' : slot === 'blaster' ? 'prop' : 'building',
              undefined,
              slot
            )
          }
        />
      </div>
    </div>
  );
}
