import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SABACC_MAX_SEATS,
  SABACC_TABLE_CONFIGS,
  SabaccTableEngine,
  getSabaccTableConfig,
  isValidSabaccTableId,
  type SabaccActionKind,
  type SabaccCard,
  type SabaccSuit,
  type SabaccTableConfig,
  type SabaccTableDTO,
  type SabaccTableEvent,
  type SabaccTableId,
} from '../game/sabaccEngine';
import {
  createInitialSessionStats,
  evaluateHandGuidance,
  explainShowdown,
  formatSignedTotal,
  getDealerQuip,
  getSuitVisualMeta,
  recordSessionOutcome,
  type DealerQuipEvent,
  type SabaccCameraMode,
  type SabaccSessionStats,
} from '../game/sabaccPresentation';
import { Sabacc3DScene } from './Sabacc3DScene';
import baronKorrathImg from '../assets/images/sabacc_baron_korrath_1797976177072.jpg';
import lanaVexImg from '../assets/images/sabacc_lana_vex_1797976178099.jpg';
import bobbNineImg from '../assets/images/sabacc_bobb_nine_1797976178991.jpg';

export const SABACC_TABLES = SABACC_TABLE_CONFIGS;

const DEALER_PORTRAITS: Record<SabaccTableConfig['dealerKind'], string> = {
  noble: baronKorrathImg,
  pilot: lanaVexImg,
  droid: bobbNineImg,
};

// ============================================================================
// Procedural Web Audio Foley Synthesizer (Zero External Assets)
// ============================================================================

class SabaccAudio {
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    muted: boolean,
    delay = 0
  ) {
    if (muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private playNoiseSnap(dur: number, freq: number, q: number, vol: number, muted: boolean, delay = 0) {
    if (muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
  }

  public cardDeal(muted: boolean) {
    // Layered baize card slide sweeps
    this.playNoiseSnap(0.095, 1950, 1.3, 0.07, muted, 0);
    this.playNoiseSnap(0.09, 2400, 1.5, 0.06, muted, 0.1);
    this.playNoiseSnap(0.08, 2150, 1.4, 0.05, muted, 0.19);
  }

  public cardFlip(muted: boolean) {
    this.playNoiseSnap(0.07, 2900, 1.8, 0.075, muted);
    this.playTone(360, 560, 0.075, 'triangle', 0.032, muted);
  }

  public chipClink(muted: boolean) {
    this.playTone(2350, 1980, 0.065, 'sine', 0.038, muted);
    this.playTone(2920, 2540, 0.08, 'triangle', 0.028, muted, 0.038);
    this.playNoiseSnap(0.03, 3800, 3.0, 0.035, muted, 0.02);
  }

  public cubeRattle(muted: boolean) {
    const delays = [0, 0.065, 0.135, 0.215, 0.305];
    for (let i = 0; i < delays.length; i++) {
      const vol = 0.065 * Math.pow(0.84, i);
      this.playNoiseSnap(0.042, 1450 + i * 260, 2.2, vol, muted, delays[i]);
      this.playTone(540 + i * 85, 360, 0.045, 'triangle', vol * 0.45, muted, delays[i]);
    }
  }

  public shift(muted: boolean) {
    // Low resonant brass chord swell
    this.playTone(146.8, 130.8, 0.52, 'sawtooth', 0.032, muted);
    this.playTone(293.6, 587.3, 0.46, 'triangle', 0.055, muted, 0.02);
    this.playTone(440, 880, 0.42, 'sine', 0.04, muted, 0.08);
  }

  public turnChime(muted: boolean) {
    this.playTone(523.25, 523.25, 0.11, 'sine', 0.04, muted);
    this.playTone(783.99, 783.99, 0.18, 'triangle', 0.032, muted, 0.075);
  }

  public timerTick(muted: boolean) {
    this.playTone(980, 820, 0.045, 'sine', 0.026, muted);
  }

  public win(muted: boolean) {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      this.playTone(f, f * 1.005, 0.24, 'triangle', 0.055, muted, i * 0.075);
    });
  }

  public pureSabacc(muted: boolean) {
    const chord = [261.63, 392, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      this.playTone(f, f * 1.01, 0.48, 'triangle', 0.052, muted, i * 0.068);
    });
    this.playNoiseSnap(0.16, 4200, 2.2, 0.04, muted, 0.12);
  }

  public loss(muted: boolean) {
    this.playTone(261.63, 220, 0.22, 'triangle', 0.045, muted);
    this.playTone(207.65, 164.81, 0.34, 'triangle', 0.04, muted, 0.13);
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

// ============================================================================
// Crisp Inline Art Deco SVG Suit Emblems & Animated Chance Cubes
// ============================================================================

const SuitIcon: React.FC<{ suit: SabaccSuit; color: string; size?: number }> = ({
  suit,
  color,
  size = 13,
}) => {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {suit === 'Sand' && (
        <path
          d="M12 2L20 12L12 22L4 12L12 2ZM12 6.5L16 12L12 17.5L8 12L12 6.5Z"
          stroke={color}
          strokeWidth="1.8"
          fill={`${color}33`}
          strokeLinejoin="round"
        />
      )}
      {suit === 'Flask' && (
        <path
          d="M9 3H15V7.5L19.5 16.5C20 18.8 18 21 12 21C6 21 4 18.8 4.5 16.5L9 7.5V3Z"
          stroke={color}
          strokeWidth="1.8"
          fill={`${color}33`}
          strokeLinejoin="round"
        />
      )}
      {suit === 'Saber' && (
        <path
          d="M12 2L14 10H19L14 13V22H10V13H5L10 10L12 2Z"
          stroke={color}
          strokeWidth="1.8"
          fill={`${color}33`}
          strokeLinejoin="round"
        />
      )}
      {suit === 'Stave' && (
        <path
          d="M12 2L15.5 7L13.5 10.5V22H10.5V10.5L8.5 7L12 2Z"
          stroke={color}
          strokeWidth="1.8"
          fill={`${color}33`}
          strokeLinejoin="round"
        />
      )}
      {suit === 'Coin' && (
        <>
          <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="1.8" fill={`${color}33`} />
          <circle cx="12" cy="12" r="4.5" stroke={color} strokeWidth="1.4" />
        </>
      )}
      {suit === 'Sylop' && (
        <path
          d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"
          stroke={color}
          strokeWidth="1.8"
          fill={`${color}44`}
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

const PIP_COORDS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [
    [7, 7],
    [17, 17],
  ],
  3: [
    [7, 7],
    [12, 12],
    [17, 17],
  ],
  4: [
    [7, 7],
    [17, 7],
    [7, 17],
    [17, 17],
  ],
  5: [
    [7, 7],
    [17, 7],
    [12, 12],
    [7, 17],
    [17, 17],
  ],
  6: [
    [7, 6.5],
    [17, 6.5],
    [7, 12],
    [17, 12],
    [7, 17.5],
    [17, 17.5],
  ],
};

const ChanceCubeSVG: React.FC<{ value: number; isDouble: boolean }> = ({ value, isDouble }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    aria-label={`Cube showing ${value}`}
    className="shrink-0"
  >
    <rect
      x="1.5"
      y="1.5"
      width="21"
      height="21"
      rx="3"
      fill="#191612"
      stroke={isDouble ? '#52cca5' : '#c9a35a'}
      strokeWidth="1.8"
    />
    {(PIP_COORDS[value] || PIP_COORDS[1]).map(([cx, cy], idx) => (
      <circle key={idx} cx={cx} cy={cy} r="2" fill={isDouble ? '#8de2c6' : '#f2d99a'} />
    ))}
  </svg>
);

const DealerCrestFallback: React.FC<{ label: string }> = ({ label }) => (
  <div className="w-11 h-11 flex items-center justify-center bg-[#181a20] border border-[#c9a35a]/60 shrink-0">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label={label}>
      <path d="M12 2L21 12L12 22L3 12L12 2Z" stroke="#c9a35a" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3.5" fill="#c9a35a" />
    </svg>
  </div>
);

interface MiniCardProps {
  card: SabaccCard;
  index: number;
  selectable?: boolean;
  selected?: boolean;
  compact?: boolean;
  hintSwap?: boolean;
  onClick?: () => void;
}

const MiniArtDecoCard: React.FC<MiniCardProps> = ({
  card,
  index,
  selectable = false,
  selected = false,
  compact = false,
  hintSwap = false,
  onClick,
}) => {
  const meta = getSuitVisualMeta(card.suit);
  const wClass = compact ? 'w-[38px] h-[52px]' : 'w-[50px] h-[68px]';
  const numClass = compact ? 'text-sm' : 'text-base';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!selectable}
      title={selectable ? `Swap ${card.label} ${card.suit} [${index + 1}]` : `${card.label} ${card.suit}`}
      style={{
        background: `linear-gradient(160deg, ${meta.bgTop}, ${meta.bgBottom})`,
        borderColor: selected ? '#62d2b4' : selectable ? '#e8c87e' : meta.chipBorder,
        color: meta.ink,
      }}
      className={`${wClass} relative border flex flex-col items-center justify-between py-1 px-0.5 shrink-0 transition-transform duration-150 ${
        selectable
          ? 'cursor-pointer hover:-translate-y-1.5 shadow-[0_6px_14px_rgba(0,0,0,0.45)]'
          : 'cursor-default shadow-[0_3px_8px_rgba(0,0,0,0.35)]'
      } ${selected ? '-translate-y-2 ring-1 ring-[#62d2b4]' : ''} ${
        hintSwap && selectable ? 'ring-1 ring-[#e8c87e]/80' : ''
      }`}
    >
      <span
        style={{ fontFamily: 'Georgia, serif' }}
        className={`${numClass} font-bold leading-none tabular-nums`}
      >
        {card.label}
      </span>
      <SuitIcon suit={card.suit} color={meta.frame} size={compact ? 11 : 14} />
      <span className="text-[7px] uppercase tracking-wider opacity-75 leading-none">
        {selectable ? `[${index + 1}]` : card.suit.slice(0, 4)}
      </span>
    </button>
  );
};

// ============================================================================
// Public Sabacc Game Component Contract (100% Backwards Compatible)
// ============================================================================

export interface SabaccGameProps {
  tableId: string;
  credits: number;
  muted: boolean;
  isCssRotatedLandscape?: boolean;
  mpSelfId?: string | null;
  mpStatus?: 'idle' | 'offline' | 'connecting' | 'reconnecting' | 'connected' | 'error';
  roomCode?: string;
  playerName?: string;
  remoteTable?: SabaccTableDTO | null;
  lastRemoteEvent?: SabaccTableEvent | null;
  occupancyCount?: number;
  onJoinTable?: (tableId: SabaccTableId, stake: number) => boolean;
  onLeaveTable?: () => void;
  onSetStake?: (stake: number) => void;
  onSetReady?: (ready: boolean) => void;
  onDeal?: (stake: number) => void;
  onAction?: (action: SabaccActionKind, opts?: { cardIndex?: number; amount?: number }) => void;
  onNextHand?: () => void;
  onCreditsDelta: (delta: number) => void;
  onLeave: () => void;
}

const LOCAL_SELF_ID = '__LOCAL_PLAYER__';

interface HandLogEntry {
  id: number;
  text: string;
  tone: 'ivory' | 'brass' | 'emerald' | 'rose';
}

const CAMERA_CYCLE: { id: SabaccCameraMode; label: string }[] = [
  { id: 'firstPerson', label: 'First-Person' },
  { id: 'overhead', label: 'Overhead' },
  { id: 'cinematic', label: 'Orbit' },
];

export const SabaccGame: React.FC<SabaccGameProps> = ({
  tableId,
  credits,
  muted,
  mpSelfId = null,
  mpStatus = 'idle',
  roomCode = '',
  playerName = 'Spacer',
  remoteTable = null,
  lastRemoteEvent = null,
  occupancyCount = 0,
  onJoinTable,
  onLeaveTable,
  onSetStake,
  onSetReady,
  onDeal,
  onAction,
  onNextHand,
  onCreditsDelta,
  onLeave,
}) => {
  const safeTableId: SabaccTableId = isValidSabaccTableId(tableId) ? tableId : 'sabacc_center';
  const cfg = getSabaccTableConfig(safeTableId);

  const [localMuted, setLocalMuted] = useState(muted);
  useEffect(() => setLocalMuted(muted), [muted]);

  const audioRef = useRef<SabaccAudio | null>(null);
  if (!audioRef.current) audioRef.current = new SabaccAudio();
  useEffect(() => {
    const a = audioRef.current;
    return () => {
      a?.dispose();
    };
  }, []);

  const useMultiplayer = mpStatus === 'connected' && Boolean(onJoinTable);
  const [forceSolo, setForceSolo] = useState(false);
  const useMultiplayerActive = useMultiplayer && !forceSolo;
  const effectiveId = useMultiplayerActive ? mpSelfId : LOCAL_SELF_ID;

  const localEngineRef = useRef<SabaccTableEngine | null>(null);
  const [localDTO, setLocalDTO] = useState<SabaccTableDTO | null>(null);

  const [selectedStake, setSelectedStake] = useState<number>(cfg.minStake);
  const [swapMode, setSwapMode] = useState(false);
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<SabaccCameraMode>('firstPerson');
  const [shiftFlashSeq, setShiftFlashSeq] = useState(0);
  const [victoryBurstSeq, setVictoryBurstSeq] = useState(0);
  const [banner, setBanner] = useState<{ text: string; tone: 'brass' | 'emerald' | 'rose' } | null>(null);
  const [copiedRoom, setCopiedRoom] = useState(false);
  const [portraitBroken, setPortraitBroken] = useState(false);
  const [stats, setStats] = useState<SabaccSessionStats>(() => createInitialSessionStats());
  const [actionLog, setActionLog] = useState<HandLogEntry[]>([]);
  const logSeqRef = useRef(1);
  const [dealerQuip, setDealerQuip] = useState<string>(() =>
    getDealerQuip(cfg.dealerKind, 'greeting', 1)
  );
  const quipSeedRef = useRef(2);
  const bannerTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPortraitBroken(false);
    setDealerQuip(getDealerQuip(cfg.dealerKind, 'greeting', quipSeedRef.current++));
  }, [cfg.dealerKind]);

  const appendLog = useCallback((text: string, tone: HandLogEntry['tone'] = 'ivory') => {
    const id = logSeqRef.current++;
    setActionLog((prev) => [{ id, text, tone }, ...prev].slice(0, 28));
  }, []);

  const updateQuip = useCallback(
    (event: DealerQuipEvent) => {
      setDealerQuip(getDealerQuip(cfg.dealerKind, event, quipSeedRef.current++));
    },
    [cfg.dealerKind]
  );

  const showBanner = useCallback((text: string, tone: 'brass' | 'emerald' | 'rose', ms = 2200) => {
    setBanner({ text, tone });
    if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner((cur) => (cur && cur.text === text ? null : cur));
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const handleEventFX = useCallback(
    (ev: SabaccTableEvent, isSelfTurnNow: boolean) => {
      const a = audioRef.current;
      if (!a) return;
      switch (ev.kind) {
        case 'deal':
          a.cardDeal(localMuted);
          updateQuip('deal');
          appendLog(ev.message, 'brass');
          showBanner('Hand Dealt', 'brass', 1400);
          break;
        case 'draw':
          a.cardFlip(localMuted);
          updateQuip('draw');
          appendLog(ev.message, 'ivory');
          break;
        case 'swap':
          a.cardFlip(localMuted);
          updateQuip('swap');
          appendLog(ev.message, 'ivory');
          break;
        case 'stand':
          updateQuip('stand');
          appendLog(ev.message, 'ivory');
          break;
        case 'raise':
          a.chipClink(localMuted);
          updateQuip('raise');
          appendLog(ev.message, 'brass');
          showBanner(ev.message, 'brass', 1800);
          break;
        case 'call':
          a.chipClink(localMuted);
          updateQuip('call');
          appendLog(ev.message, 'ivory');
          break;
        case 'cubes':
          a.cubeRattle(localMuted);
          appendLog(ev.message, 'brass');
          break;
        case 'shift':
          a.shift(localMuted);
          setShiftFlashSeq((s) => s + 1);
          updateQuip('shift');
          appendLog(ev.message, 'brass');
          showBanner('Sabacc Shift', 'brass', 2800);
          break;
        case 'sabacc':
          a.pureSabacc(localMuted);
          setShiftFlashSeq((s) => s + 1);
          setVictoryBurstSeq((s) => s + 1);
          updateQuip('sabacc');
          appendLog(ev.message, 'emerald');
          showBanner('Pure Sabacc', 'emerald', 3600);
          break;
        case 'showdown':
          a.cardFlip(localMuted);
          appendLog(ev.message, 'emerald');
          showBanner(ev.message, 'emerald', 3200);
          break;
        case 'fold':
          updateQuip('fold');
          appendLog(ev.message, 'rose');
          break;
        case 'turn':
          if (isSelfTurnNow) a.turnChime(localMuted);
          break;
        case 'error':
          showBanner(ev.message, 'rose', 2000);
          break;
      }
    },
    [localMuted, showBanner, appendLog, updateQuip]
  );

  // Join multiplayer table when connected, or run local deterministic engine
  useEffect(() => {
    if (!useMultiplayerActive) return;
    let active = true;
    let retryTimer: number | null = null;
    let attempts = 0;

    const tryJoin = () => {
      if (!active) return;
      const sent = onJoinTable?.(safeTableId, cfg.minStake) ?? false;
      attempts += 1;
      if (!sent && attempts < 16) {
        retryTimer = window.setTimeout(tryJoin, 250);
      }
    };
    tryJoin();

    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      onLeaveTable?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useMultiplayerActive, safeTableId, mpSelfId]);

  useEffect(() => {
    if (useMultiplayerActive) {
      localEngineRef.current = null;
      return;
    }

    const eng = new SabaccTableEngine(safeTableId);
    eng.join(LOCAL_SELF_ID, playerName || 'Spacer', '#e5c16c', cfg.minStake);
    localEngineRef.current = eng;
    setLocalDTO(eng.getDTOForViewer(LOCAL_SELF_ID));

    const timer = window.setInterval(() => {
      const res = eng.step(0.15);
      if (res.changed || res.payouts.length > 0 || res.events.length > 0) {
        for (const p of res.payouts) onCreditsDelta(p.delta);
        const nextDto = eng.getDTOForViewer(LOCAL_SELF_ID);
        setLocalDTO(nextDto);
        const selfIsTurn = nextDto.seats.some((s) => s.playerId === LOCAL_SELF_ID && s.isTurn);
        for (const ev of res.events) handleEventFX(ev, selfIsTurn);
      }
    }, 150);

    return () => {
      window.clearInterval(timer);
      localEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useMultiplayerActive, safeTableId]);

  const lastProcessedSeqRef = useRef<number>(-1);
  useEffect(() => {
    if (!useMultiplayerActive || !lastRemoteEvent) return;
    if (lastRemoteEvent.seq === lastProcessedSeqRef.current) return;
    lastProcessedSeqRef.current = lastRemoteEvent.seq;
    const isSelfTurnNow = Boolean(
      remoteTable?.seats.some((s) => s.playerId === effectiveId && s.isTurn)
    );
    handleEventFX(lastRemoteEvent, isSelfTurnNow);
  }, [useMultiplayerActive, lastRemoteEvent, remoteTable, effectiveId, handleEventFX]);

  const table = useMultiplayerActive ? remoteTable : localDTO;
  const lastOutcomeHandRef = useRef<number>(-1);
  const lastTimerSecRef = useRef<number>(99);

  // Subtle tick when turn timer is low (<= 8s)
  useEffect(() => {
    if (!table || table.phase !== 'PLAYING') {
      lastTimerSecRef.current = 99;
      return;
    }
    const selfTurn = table.seats.some((s) => s.playerId === effectiveId && s.isTurn);
    if (selfTurn && table.turnTimerSec <= 8 && table.turnTimerSec > 0 && table.turnTimerSec !== lastTimerSecRef.current) {
      lastTimerSecRef.current = table.turnTimerSec;
      audioRef.current?.timerTick(localMuted);
    }
  }, [table, effectiveId, localMuted]);

  // Track outcome stats, audio fanfare, dealer quip & victory burst
  useEffect(() => {
    if (!table || table.phase !== 'RESULT') return;
    if (lastOutcomeHandRef.current === table.handId) return;
    lastOutcomeHandRef.current = table.handId;
    const me = table.seats.find((s) => s.playerId === effectiveId);
    if (!me || me.status === 'waiting') return;
    setStats((prev) => recordSessionOutcome(prev, me, table.winnerSeatIndices.length));
    if (me.isPureSabacc && me.isWinner) {
      audioRef.current?.pureSabacc(localMuted);
      setVictoryBurstSeq((s) => s + 1);
      updateQuip('sabacc');
    } else if (me.isWinner) {
      audioRef.current?.win(localMuted);
      setVictoryBurstSeq((s) => s + 1);
      updateQuip('win');
    } else {
      audioRef.current?.loss(localMuted);
      updateQuip('loss');
    }
  }, [table, effectiveId, localMuted, updateQuip]);

  const mySeat = useMemo(
    () => table?.seats.find((s) => s.playerId === effectiveId) ?? null,
    [table, effectiveId]
  );
  const isMyTurn = Boolean(table?.phase === 'PLAYING' && mySeat?.isTurn);

  useEffect(() => {
    if (!isMyTurn) {
      setSwapMode(false);
      setRaiseOpen(false);
      setSelectedCardIdx(null);
    }
  }, [isMyTurn, table?.round]);

  useEffect(() => {
    if (table && table.tableStake) setSelectedStake(table.tableStake);
  }, [table?.tableStake]);

  const applyLocal = useCallback(
    (fn: (eng: SabaccTableEngine) => ReturnType<SabaccTableEngine['deal']>) => {
      const eng = localEngineRef.current;
      if (!eng) return;
      const res = fn(eng);
      if (res.error) {
        showBanner(res.error.message, 'rose', 1900);
        return;
      }
      for (const p of res.payouts) onCreditsDelta(p.delta);
      const next = eng.getDTOForViewer(LOCAL_SELF_ID);
      setLocalDTO(next);
      const selfIsTurn = next.seats.some((s) => s.playerId === LOCAL_SELF_ID && s.isTurn);
      for (const ev of res.events) handleEventFX(ev, selfIsTurn);
    },
    [onCreditsDelta, handleEventFX, showBanner]
  );

  const handleSelectStake = useCallback(
    (amount: number) => {
      audioRef.current?.chipClink(localMuted);
      setSelectedStake(amount);
      if (useMultiplayerActive) onSetStake?.(amount);
      else applyLocal((e) => e.setStake(LOCAL_SELF_ID, amount));
    },
    [localMuted, useMultiplayerActive, onSetStake, applyLocal]
  );

  const handleToggleReady = useCallback(() => {
    const nextReady = !mySeat?.isReady;
    audioRef.current?.chipClink(localMuted);
    if (useMultiplayerActive) onSetReady?.(nextReady);
    else applyLocal((e) => e.setReady(LOCAL_SELF_ID, nextReady));
  }, [mySeat?.isReady, localMuted, useMultiplayerActive, onSetReady, applyLocal]);

  const handleDeal = useCallback(() => {
    if (credits < selectedStake) {
      showBanner(`Need ${selectedStake} CR to ante in`, 'rose', 2000);
      return;
    }
    setSwapMode(false);
    setRaiseOpen(false);
    setSelectedCardIdx(null);
    if (useMultiplayerActive) onDeal?.(selectedStake);
    else applyLocal((e) => e.deal(LOCAL_SELF_ID, selectedStake));
  }, [credits, selectedStake, showBanner, useMultiplayerActive, onDeal, applyLocal]);

  const handleAction = useCallback(
    (action: SabaccActionKind, opts?: { cardIndex?: number; amount?: number }) => {
      if (!isMyTurn) return;
      if (action === 'call') {
        const diff = Math.max(0, (table?.currentBet ?? 0) - (mySeat?.bet ?? 0));
        if (credits < diff) {
          showBanner(`Need ${diff} CR to call`, 'rose', 1900);
          return;
        }
      }
      if (action === 'raise') {
        const diff = Math.max(0, (table?.currentBet ?? 0) - (mySeat?.bet ?? 0));
        const bump = opts?.amount ?? table?.tableStake ?? cfg.minStake;
        if (credits < diff + bump) {
          showBanner(`Need ${diff + bump} CR to raise`, 'rose', 1900);
          return;
        }
      }
      setSwapMode(false);
      setRaiseOpen(false);
      setSelectedCardIdx(null);
      if (useMultiplayerActive) onAction?.(action, opts);
      else applyLocal((e) => e.performAction(LOCAL_SELF_ID, action, opts));
    },
    [isMyTurn, table, mySeat, credits, cfg.minStake, showBanner, useMultiplayerActive, onAction, applyLocal]
  );

  const handleCardSelect = useCallback(
    (idx: number) => {
      if (!isMyTurn || !swapMode) return;
      setSelectedCardIdx(idx);
      handleAction('swap', { cardIndex: idx });
    },
    [isMyTurn, swapMode, handleAction]
  );

  const handleNextHand = useCallback(() => {
    setSwapMode(false);
    setRaiseOpen(false);
    setSelectedCardIdx(null);
    if (useMultiplayerActive) onNextHand?.();
    else applyLocal((e) => e.nextHand(LOCAL_SELF_ID));
  }, [useMultiplayerActive, onNextHand, applyLocal]);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const idx = CAMERA_CYCLE.findIndex((c) => c.id === prev);
      return CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length].id;
    });
  }, []);

  const handleCopyRoomCode = useCallback(() => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedRoom(true);
    window.setTimeout(() => setCopiedRoom(false), 1600);
  }, [roomCode]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (rulesOpen) setRulesOpen(false);
        else if (logOpen) setLogOpen(false);
        else if (raiseOpen) setRaiseOpen(false);
        else if (swapMode) setSwapMode(false);
        else onLeave();
        return;
      }
      if (k === 'v') {
        handleCycleCamera();
        return;
      }
      if (!table) return;
      if (table.phase === 'BETTING' || table.phase === 'LOBBY') {
        if (k === 'enter' || k === ' ') {
          e.preventDefault();
          handleDeal();
        }
        return;
      }
      if (table.phase === 'RESULT') {
        if (k === 'enter' || k === ' ') {
          e.preventDefault();
          handleNextHand();
        }
        return;
      }
      if (table.phase === 'PLAYING' && isMyTurn) {
        const toCallNow = Math.max(0, table.currentBet - (mySeat?.bet ?? 0));
        if (toCallNow > 0) {
          if (k === 'c' || k === 'enter') handleAction('call');
          else if (k === 'f') handleAction('fold');
          return;
        }
        if (swapMode && k >= '1' && k <= '5') {
          const idx = Number(k) - 1;
          if (mySeat && idx < mySeat.hand.length) handleCardSelect(idx);
          return;
        }
        if (k === 'd') handleAction('draw');
        else if (k === 'w') setSwapMode((m) => !m);
        else if (k === 's') handleAction('stand');
        else if (k === 'r') setRaiseOpen((o) => !o);
        else if (k === 'f') handleAction('fold');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    table,
    isMyTurn,
    mySeat,
    swapMode,
    raiseOpen,
    rulesOpen,
    logOpen,
    handleDeal,
    handleNextHand,
    handleAction,
    handleCardSelect,
    handleCycleCamera,
    onLeave,
  ]);

  const handGuidance = useMemo(
    () => evaluateHandGuidance(mySeat?.hand ?? []),
    [mySeat?.hand]
  );

  const showdownReason = useMemo(() => {
    if (!table || table.phase !== 'RESULT') return '';
    return explainShowdown(table.seats, table.winnerSeatIndices);
  }, [table]);

  // Loading state while waiting for first multiplayer sync
  if (!table) {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f1217]"
        role="dialog"
        aria-modal="true"
        aria-label="Joining Sabacc Table"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div className="px-7 py-6 border border-[#c9a35a]/70 bg-[#14171d] text-[#f3ead8] text-center shadow-2xl max-w-sm">
          <div className="text-[10px] uppercase tracking-[0.26em] text-[#52cca5]">
            Krayt&apos;s Luck Salon
          </div>
          <div
            style={{ fontFamily: 'Georgia, serif' }}
            className="text-xl font-bold mt-1.5"
          >
            Taking Seat at {cfg.label}
          </div>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setForceSolo(true)}
              className="min-h-[40px] px-4 border border-[#52cca5]/80 bg-[#0d322a] hover:bg-[#14473c] text-xs font-semibold text-[#e6f5ef] whitespace-nowrap cursor-pointer"
            >
              Play Solo
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[40px] px-4 border border-[#c9a35a]/50 bg-[#1d2027] hover:bg-[#2a2e38] text-xs text-[#f3ead8] whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  const toCall = Math.max(0, table.currentBet - (mySeat?.bet ?? 0));
  const occupiedSeats = table.seats.filter((s) => s.playerId !== null);
  const activeSeat = table.turnSeatIndex !== null ? table.seats[table.turnSeatIndex] : null;
  const isDouble = table.cubes[0] === table.cubes[1];
  const minRaiseBump = table.tableStake;
  const maxRaiseBump = Math.max(minRaiseBump, Math.min(credits - toCall, table.maxStake));
  const canRaise = isMyTurn && !mySeat?.hasRaisedThisRound && credits >= toCall + minRaiseBump;
  const timerPct =
    table.turnTimeoutSec > 0
      ? Math.max(0, Math.min(100, (table.turnTimerSec / table.turnTimeoutSec) * 100))
      : 0;
  const currentCamLabel = CAMERA_CYCLE.find((c) => c.id === cameraMode)?.label ?? 'First-Person';

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden bg-[#0f1217] text-[#f3ead8] select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${cfg.label} Sabacc`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Full-Bleed Live 3D First-Person Sabacc Salon */}
      <Sabacc3DScene
        table={table}
        selfPlayerId={effectiveId}
        swapMode={swapMode}
        selectedCardIdx={selectedCardIdx}
        onSelectCard={handleCardSelect}
        shiftFlashSeq={shiftFlashSeq}
        cameraMode={cameraMode}
        victoryBurstSeq={victoryBurstSeq}
      />

      {/* Pointer-Pass-Through Art Deco HUD Frame */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4 safe-modal-inset">
        {/* ==================== TOP BAR (3 CLEAN ZONES) ==================== */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          {/* Zone 1: Table plaque & room code */}
          <div className="pointer-events-auto flex items-center gap-3 bg-[#121419]/92 border border-[#c9a35a]/45 px-3 py-2 shadow-xl">
            <div className="leading-tight">
              <div className="text-[9px] uppercase tracking-[0.22em] text-[#52cca5]">
                {table.humanCount >= 2 ? 'Live Table' : 'Krayt\u2019s Luck'}
              </div>
              <div
                style={{ fontFamily: 'Georgia, serif' }}
                className="text-sm font-semibold text-[#f3ead8] whitespace-nowrap"
              >
                {cfg.label}
              </div>
            </div>
            <span className="h-6 w-px bg-[#c9a35a]/30" />
            <span className="text-[11px] tabular-nums text-[#d6c6a5] whitespace-nowrap">
              {Math.max(table.humanCount, occupancyCount)}/{SABACC_MAX_SEATS} Seated
            </span>
            {useMultiplayerActive && roomCode && (
              <>
                <span className="h-6 w-px bg-[#c9a35a]/30" />
                <button
                  type="button"
                  onClick={handleCopyRoomCode}
                  className="text-[11px] font-medium text-[#e8c87e] hover:text-white whitespace-nowrap cursor-pointer tabular-nums"
                  title="Copy room code"
                >
                  {copiedRoom ? 'Copied' : `Room ${roomCode}`}
                </button>
              </>
            )}
          </div>

          {/* Zone 2: Center Pot, Round & SVG Chance Cubes */}
          <div className="flex items-center gap-3.5 bg-[#121419]/92 border border-[#c9a35a]/45 px-3.5 py-2 shadow-xl">
            <div className="leading-none text-center">
              <div className="text-[9px] uppercase tracking-[0.16em] text-[#c9a35a]">Main Pot</div>
              <div className="text-sm sm:text-base font-bold tabular-nums text-[#f3ead8] mt-1">
                {table.mainPot}
              </div>
            </div>
            <span className="h-6 w-px bg-[#c9a35a]/25" />
            <div className="leading-none text-center">
              <div className="text-[9px] uppercase tracking-[0.16em] text-[#52cca5]">Sabacc Pot</div>
              <div className="text-sm sm:text-base font-bold tabular-nums text-[#94e6cb] mt-1">
                {table.sabaccPot}
              </div>
            </div>
            <span className="h-6 w-px bg-[#c9a35a]/25" />
            <div className="leading-none text-center">
              <div className="text-[9px] uppercase tracking-[0.16em] text-[#b9c2cf]">Round</div>
              <div className="text-sm sm:text-base font-bold tabular-nums text-[#f3ead8] mt-1">
                {table.phase === 'PLAYING'
                  ? `${table.round}/${table.maxRounds}`
                  : table.phase === 'RESULT'
                  ? 'Show'
                  : 'Open'}
              </div>
            </div>
            <span className="hidden sm:block h-6 w-px bg-[#c9a35a]/25" />
            <div className="hidden sm:flex items-center gap-1.5" title={isDouble ? 'Doubles — Sabacc Shift!' : 'Chance Cubes'}>
              <ChanceCubeSVG value={table.cubes[0]} isDouble={isDouble} />
              <ChanceCubeSVG value={table.cubes[1]} isDouble={isDouble} />
            </div>
          </div>

          {/* Zone 3: Credits & Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="bg-[#121419]/92 border border-[#c9a35a]/55 px-3 py-1.5 text-right leading-none shadow-xl">
              <div className="text-[9px] uppercase tracking-[0.16em] text-[#c9a35a]">Credits</div>
              <div className="text-sm font-bold tabular-nums text-[#f3ead8] mt-0.5">
                {credits}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCycleCamera}
              title="Switch camera view [V]"
              className="min-h-[40px] px-2.5 bg-[#121419]/92 hover:bg-[#1e222b] border border-[#c9a35a]/45 text-[11px] font-medium text-[#e8c87e] whitespace-nowrap shrink-0 cursor-pointer shadow-xl"
            >
              {currentCamLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setLogOpen(false);
                setRulesOpen((o) => !o);
              }}
              className={`min-h-[40px] px-2.5 border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer shadow-xl ${
                rulesOpen
                  ? 'bg-[#c9a35a] border-[#f2d99a] text-[#14110c]'
                  : 'bg-[#121419]/92 hover:bg-[#1e222b] border-[#c9a35a]/45 text-[#f3ead8]'
              }`}
            >
              Rules
            </button>
            <button
              type="button"
              onClick={() => {
                setRulesOpen(false);
                setLogOpen((o) => !o);
              }}
              className={`hidden sm:inline-flex items-center min-h-[40px] px-2.5 border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer shadow-xl ${
                logOpen
                  ? 'bg-[#c9a35a] border-[#f2d99a] text-[#14110c]'
                  : 'bg-[#121419]/92 hover:bg-[#1e222b] border-[#c9a35a]/45 text-[#f3ead8]'
              }`}
            >
              Log
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setLocalMuted((m) => !m);
              }}
              aria-label={localMuted ? 'Unmute Sabacc audio' : 'Mute Sabacc audio'}
              className="min-h-[40px] px-2.5 bg-[#121419]/92 hover:bg-[#1e222b] border border-[#c9a35a]/45 text-[11px] text-[#d6c6a5] whitespace-nowrap shrink-0 cursor-pointer shadow-xl"
            >
              {localMuted ? 'Muted' : 'Audio'}
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[40px] px-3 bg-[#36141a]/95 hover:bg-[#4e1d26] border border-[#b85a68]/70 text-[11px] font-semibold text-[#f8e6e9] whitespace-nowrap shrink-0 cursor-pointer shadow-xl"
            >
              Leave
            </button>
          </div>
        </div>

        {/* ==================== MIDDLE: PORTRAIT QUIP + TURN RAIL + BANNER ==================== */}
        <div className="flex-1 flex flex-col justify-between py-2 min-h-0 relative">
          <div className="flex items-start justify-between gap-2">
            {/* Compact Rival Portrait & Reactive Voice Line */}
            <div className="flex flex-col gap-1.5 max-w-[310px]">
              <div className="flex items-center gap-2.5 bg-[#121419]/90 border border-[#c9a35a]/45 p-2 shadow-lg">
                {portraitBroken ? (
                  <DealerCrestFallback label={cfg.opponentName} />
                ) : (
                  <img
                    src={DEALER_PORTRAITS[cfg.dealerKind]}
                    alt={cfg.opponentName}
                    referrerPolicy="no-referrer"
                    onError={() => setPortraitBroken(true)}
                    className="w-11 h-11 object-cover border border-[#c9a35a]/60 shrink-0"
                  />
                )}
                <div className="min-w-0 leading-snug">
                  <div
                    style={{ fontFamily: 'Georgia, serif' }}
                    className="text-xs font-semibold text-[#f3ead8] truncate"
                  >
                    {cfg.opponentName}
                  </div>
                  <p className="text-[11px] text-[#d6c6a5] italic line-clamp-2 mt-0.5">
                    &ldquo;{dealerQuip}&rdquo;
                  </p>
                </div>
              </div>

              {/* Clean unboxed seat status rail */}
              <div className="bg-[#121419]/82 border border-[#c9a35a]/28 px-2.5 py-1.5 space-y-1 text-[11px]">
                {occupiedSeats.map((s) => {
                  const isSelf = s.playerId === effectiveId;
                  const stateLabel =
                    table.phase === 'RESULT' && s.isWinner
                      ? s.isPureSabacc
                        ? 'Pure Sabacc'
                        : `+${s.lastPayout}`
                      : s.isTurn
                      ? isSelf
                        ? 'Your Turn'
                        : `${table.turnTimerSec}s`
                      : s.status === 'folded'
                      ? 'Folded'
                      : s.status === 'stood'
                      ? 'Stood'
                      : s.bet > 0
                      ? `${s.bet} CR`
                      : `${s.wins}W`;

                  return (
                    <div
                      key={s.seatIndex}
                      className={`flex items-center justify-between gap-3 ${
                        s.isTurn
                          ? 'text-[#f2d99a] font-semibold'
                          : s.isWinner && table.phase === 'RESULT'
                          ? 'text-[#7fdcc0] font-semibold'
                          : 'text-[#d4c9b2]'
                      }`}
                    >
                      <span className="truncate max-w-[130px]">
                        {isSelf ? `${s.name} (You)` : s.name}
                      </span>
                      <span className="tabular-nums opacity-90 shrink-0">{stateLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Turn Timer & Quiet Session Stats */}
            <div className="flex flex-col items-end gap-1.5">
              {table.phase === 'PLAYING' && activeSeat && (
                <div className="bg-[#121419]/90 border border-[#c9a35a]/45 px-3 py-2 min-w-[138px] shadow-lg">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#e8c87e]">
                    <span className="truncate max-w-[88px]">
                      {isMyTurn ? 'Your Move' : activeSeat.name}
                    </span>
                    <span className="tabular-nums font-bold">{table.turnTimerSec}s</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        table.turnTimerSec <= 8 ? 'bg-[#d46072]' : 'bg-[#c9a35a]'
                      }`}
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                </div>
              )}

              {stats.handsPlayed > 0 && (
                <div className="bg-[#121419]/80 border border-[#c9a35a]/25 px-2.5 py-1 text-[10px] tabular-nums text-[#cfc2a6] whitespace-nowrap">
                  {stats.handsPlayed}H · {stats.wins}W-{stats.losses}L ·{' '}
                  <span className={stats.netCredits >= 0 ? 'text-[#7fdcc0]' : 'text-[#e08b97]'}>
                    {stats.netCredits >= 0 ? `+${stats.netCredits}` : stats.netCredits} CR
                  </span>
                  {stats.bestStreak >= 2 ? ` · ${stats.bestStreak} Streak` : ''}
                </div>
              )}
            </div>
          </div>

          {/* Center Event Banner (subtle, temporary) */}
          <div className="flex items-center justify-center pointer-events-none">
            {banner && (
              <div
                style={{ fontFamily: 'Georgia, serif' }}
                className={`px-5 py-2 border text-sm sm:text-base font-semibold tracking-wider shadow-2xl ${
                  banner.tone === 'emerald'
                    ? 'bg-[#0b2a22]/94 border-[#52cca5] text-[#e5f7f0]'
                    : banner.tone === 'rose'
                    ? 'bg-[#2f1217]/94 border-[#c96272] text-[#f8e6e9]'
                    : 'bg-[#1f1911]/94 border-[#d4af65] text-[#f5e7c4]'
                }`}
              >
                {banner.text}
              </div>
            )}
          </div>

          {/* Quiet table status / drag-to-look cue */}
          <div className="flex justify-center">
            <div className="px-3 py-1 bg-[#121419]/82 border border-[#c9a35a]/25 text-[11px] text-[#e4d7be] text-center max-w-[600px]">
              {swapMode
                ? 'Select a card in your hand or on the table to swap with the shoe.'
                : cameraMode === 'firstPerson' && table.phase === 'PLAYING'
                ? `${table.statusMessage} · Drag view to look around`
                : table.statusMessage}
            </div>
          </div>

          {/* Collapsible Rules & Hand Hierarchy Drawer */}
          {rulesOpen && (
            <div className="pointer-events-auto absolute right-0 top-0 bottom-0 w-full max-w-[340px] bg-[#121419]/96 border border-[#c9a35a]/60 p-4 shadow-2xl overflow-y-auto z-20">
              <div className="flex items-center justify-between border-b border-[#c9a35a]/30 pb-2">
                <h2 style={{ fontFamily: 'Georgia, serif' }} className="text-base font-semibold text-[#f2d99a]">
                  Sabacc Rules
                </h2>
                <button
                  type="button"
                  onClick={() => setRulesOpen(false)}
                  className="text-xs text-[#d6c6a5] hover:text-white cursor-pointer px-2 py-1"
                >
                  Close
                </button>
              </div>
              <div className="mt-3 space-y-3 text-xs text-[#dfd5c1] leading-relaxed">
                <p>
                  Aim for a hand total closest to <strong className="text-[#f2d99a]">zero</strong> after three rounds. Hitting exact <strong className="text-[#7fdcc0]">0 (Pure Sabacc)</strong> sweeps both the Main Pot and Sabacc Pot.
                </p>
                <div className="border-t border-[#c9a35a]/20 pt-2.5">
                  <div className="text-[10px] uppercase tracking-widest text-[#c9a35a] mb-1.5">
                    Tie-Break Order
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[#d2c6b0]">
                    <li>Smallest distance from zero</li>
                    <li>More cards in hand</li>
                    <li>Positive total beats negative (+2 beats -2)</li>
                    <li>Highest single card value</li>
                  </ol>
                </div>
                <div className="border-t border-[#c9a35a]/20 pt-2.5">
                  <div className="text-[10px] uppercase tracking-widest text-[#c9a35a] mb-1.5">
                    Chance Cubes &amp; Shift
                  </div>
                  <p className="text-[#d2c6b0]">
                    Between rounds, the brass Chance Cubes roll. Any doubles trigger a <strong className="text-[#f2d99a]">Sabacc Shift</strong> — all active hands swap to fresh cards.
                  </p>
                </div>
                <div className="border-t border-[#c9a35a]/20 pt-2.5">
                  <div className="text-[10px] uppercase tracking-widest text-[#c9a35a] mb-1.5">
                    Controls
                  </div>
                  <div className="grid grid-cols-2 gap-y-1 text-[11px] text-[#cfc2a6]">
                    <span>D — Draw</span>
                    <span>W — Swap Mode</span>
                    <span>S — Stand</span>
                    <span>R — Raise Options</span>
                    <span>C — Call</span>
                    <span>F — Fold</span>
                    <span>1–5 — Pick Card</span>
                    <span>V — Camera View</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Collapsible Hand Action Log Drawer */}
          {logOpen && (
            <div className="pointer-events-auto absolute right-0 top-0 bottom-0 w-full max-w-[300px] bg-[#121419]/96 border border-[#c9a35a]/60 p-4 shadow-2xl overflow-y-auto z-20">
              <div className="flex items-center justify-between border-b border-[#c9a35a]/30 pb-2">
                <h2 style={{ fontFamily: 'Georgia, serif' }} className="text-base font-semibold text-[#f2d99a]">
                  Table Log
                </h2>
                <button
                  type="button"
                  onClick={() => setLogOpen(false)}
                  className="text-xs text-[#d6c6a5] hover:text-white cursor-pointer px-2 py-1"
                >
                  Close
                </button>
              </div>
              <div className="mt-2.5 space-y-1.5 text-[11px]">
                {actionLog.length === 0 ? (
                  <p className="text-[#9e9585] italic">No actions recorded yet.</p>
                ) : (
                  actionLog.map((entry) => (
                    <div
                      key={entry.id}
                      className={`border-b border-white/5 pb-1.5 leading-snug ${
                        entry.tone === 'emerald'
                          ? 'text-[#84dfc3]'
                          : entry.tone === 'brass'
                          ? 'text-[#e8c87e]'
                          : entry.tone === 'rose'
                          ? 'text-[#e396a2]'
                          : 'text-[#d8cdb8]'
                      }`}
                    >
                      {entry.text}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* ==================== BOTTOM UNIFIED ACTION DOCK ==================== */}
        <div className="pointer-events-auto bg-[#121419]/94 border border-[#c9a35a]/60 px-3 sm:px-4 py-2.5 shadow-2xl">
          {/* BETTING / LOBBY PHASE */}
          {(table.phase === 'BETTING' || table.phase === 'LOBBY') && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-[0.18em] text-[#c9a35a] mr-1">
                  Ante
                </span>
                {cfg.presets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectStake(amt)}
                    disabled={credits < amt}
                    className={`min-h-[40px] px-3 border text-xs font-semibold tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      selectedStake === amt
                        ? 'bg-[#c9a35a] border-[#f2d99a] text-[#15110a]'
                        : 'bg-[#1a1d24] border-[#c9a35a]/40 text-[#efe5cf] hover:bg-[#262a34]'
                    }`}
                  >
                    {amt} CR
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {table.humanCount >= 2 && (
                  <button
                    type="button"
                    onClick={handleToggleReady}
                    className={`min-h-[42px] px-4 border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      mySeat?.isReady
                        ? 'bg-[#0f4538] border-[#62d2b4] text-[#e8f7f2]'
                        : 'bg-[#1b1e25] border-[#c9a35a]/55 text-[#f3ead8] hover:bg-[#262a34]'
                    }`}
                  >
                    {mySeat?.isReady ? 'Ready' : 'Ready Up'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeal}
                  disabled={credits < selectedStake}
                  data-sabacc-deal="true"
                  className="min-h-[42px] px-6 bg-[#c9a35a] hover:bg-[#dab870] border border-[#f2d99a] text-[#14100a] text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Deal Hand ({selectedStake} CR)
                </button>
              </div>
            </div>
          )}

          {/* PLAYING PHASE */}
          {table.phase === 'PLAYING' && mySeat && (
            <div className="flex flex-col gap-2">
              {/* Raise Sizing Popover Row */}
              {raiseOpen && canRaise && toCall === 0 && (
                <div className="flex flex-wrap items-center justify-end gap-1.5 border-b border-[#c9a35a]/25 pb-2">
                  <span className="text-[10px] uppercase tracking-wider text-[#c9a35a] mr-1">
                    Raise Amount
                  </span>
                  {[
                    { label: `Min +${minRaiseBump}`, amt: minRaiseBump },
                    { label: `2× +${minRaiseBump * 2}`, amt: minRaiseBump * 2 },
                    { label: `Max +${maxRaiseBump}`, amt: maxRaiseBump },
                  ]
                    .filter((opt, idx, arr) => opt.amt <= credits - toCall && arr.findIndex((o) => o.amt === opt.amt) === idx)
                    .map((opt) => (
                      <button
                        key={opt.amt}
                        type="button"
                        onClick={() => handleAction('raise', { amount: opt.amt })}
                        className="min-h-[36px] px-3 bg-[#2c2112] hover:bg-[#3f2f18] border border-[#c9a35a]/65 text-xs font-semibold tabular-nums text-[#f3e1b3] whitespace-nowrap cursor-pointer"
                      >
                        {opt.label}
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => setRaiseOpen(false)}
                    className="min-h-[36px] px-2.5 text-xs text-[#b8afa0] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {/* Compact hand readout + tactical guidance + accessible mini cards */}
                <div className="flex items-center gap-3 overflow-x-auto pb-0.5 sm:pb-0">
                  <div className="shrink-0 pr-3 border-r border-[#c9a35a]/30 leading-tight">
                    <div className="text-[9px] uppercase tracking-[0.18em] text-[#c9a35a]">
                      {handGuidance.statusLabel}
                    </div>
                    <div
                      style={{ fontFamily: 'Georgia, serif' }}
                      className={`text-xl font-bold tabular-nums leading-none mt-0.5 ${
                        handGuidance.isPureSabacc
                          ? 'text-[#7fdcc0]'
                          : handGuidance.tone === 'brass'
                          ? 'text-[#f2d99a]'
                          : 'text-[#d9e1eb]'
                      }`}
                    >
                      {formatSignedTotal(mySeat.handTotal)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {mySeat.hand.map((card, i) => (
                      <MiniArtDecoCard
                        key={card.id}
                        card={card}
                        index={i}
                        compact={cameraMode === 'firstPerson' && !swapMode}
                        selectable={isMyTurn && swapMode && toCall === 0}
                        selected={selectedCardIdx === i}
                        hintSwap={handGuidance.bestSwapIndex === i}
                        onClick={() => handleCardSelect(i)}
                      />
                    ))}
                  </div>
                  <span className="hidden lg:block text-[11px] text-[#c5b9a2] max-w-[200px] leading-snug">
                    {handGuidance.hint}
                  </span>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  {!isMyTurn ? (
                    <div className="px-3 py-2 text-xs text-[#d6c6a5] whitespace-nowrap">
                      Waiting for {activeSeat?.name || 'opponent'}...
                    </div>
                  ) : toCall > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAction('call')}
                        disabled={credits < toCall}
                        className="min-h-[42px] px-4 bg-[#145242] hover:bg-[#1a6a55] border border-[#62d2b4] text-[#ecfaf5] text-xs font-semibold tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-40"
                      >
                        Call +{toCall} [C]
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction('fold')}
                        className="min-h-[42px] px-4 bg-[#3a161d] hover:bg-[#4f1e27] border border-[#c26373] text-[#f8e6e9] text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Fold [F]
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAction('draw')}
                        disabled={mySeat.hand.length >= 5}
                        data-sabacc-action="draw"
                        className="min-h-[42px] px-3.5 bg-[#124a3c] hover:bg-[#196350] border border-[#5ac4a5] text-[#ecf9f5] text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40"
                      >
                        Draw [D]
                      </button>
                      <button
                        type="button"
                        onClick={() => setSwapMode((m) => !m)}
                        data-sabacc-action="swap"
                        className={`min-h-[42px] px-3.5 border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          swapMode
                            ? 'bg-[#c9a35a] border-[#f2d99a] text-[#14100a]'
                            : 'bg-[#1a222b] hover:bg-[#25303d] border-[#6b95b0] text-[#dcebf4]'
                        }`}
                      >
                        {swapMode ? 'Cancel' : 'Swap [W]'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction('stand')}
                        data-sabacc-action="stand"
                        className="min-h-[42px] px-4 bg-[#c9a35a] hover:bg-[#dab870] border border-[#f2d99a] text-[#14100a] text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Stand [S]
                      </button>
                      {canRaise && (
                        <button
                          type="button"
                          onClick={() => setRaiseOpen((o) => !o)}
                          className={`min-h-[42px] px-3 border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                            raiseOpen
                              ? 'bg-[#3d2d15] border-[#f2d99a] text-[#f5e4bc]'
                              : 'bg-[#211b13] hover:bg-[#312718] border-[#c9a35a]/65 text-[#ead4a1]'
                          }`}
                        >
                          Raise [R]
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAction('fold')}
                        className="min-h-[42px] px-3 bg-[#32141a] hover:bg-[#491d26] border border-[#a95462]/80 text-[#f5dfe3] text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Fold [F]
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* RESULT / SHOWDOWN PHASE */}
          {table.phase === 'RESULT' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c9a35a]/25 pb-2">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span
                    style={{ fontFamily: 'Georgia, serif' }}
                    className={`text-base font-bold ${
                      mySeat?.isWinner ? 'text-[#7fdcc0]' : 'text-[#e8c87e]'
                    }`}
                  >
                    {mySeat?.isPureSabacc && mySeat.isWinner
                      ? 'Pure Sabacc'
                      : mySeat?.isWinner
                      ? `Won +${mySeat.lastPayout} CR`
                      : 'Showdown Complete'}
                  </span>
                  <span className="text-xs text-[#d6c6a5]">{showdownReason}</span>
                </div>
                <button
                  type="button"
                  onClick={handleNextHand}
                  data-sabacc-next="true"
                  className="min-h-[42px] px-6 bg-[#c9a35a] hover:bg-[#dab870] border border-[#f2d99a] text-[#14100a] text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap cursor-pointer"
                >
                  Next Hand
                </button>
              </div>

              <div className="flex flex-wrap items-stretch gap-2.5 overflow-x-auto pb-0.5">
                {occupiedSeats
                  .filter((s) => s.status !== 'waiting')
                  .map((s) => (
                    <div
                      key={s.seatIndex}
                      className={`flex flex-col gap-1.5 px-2.5 py-2 border min-w-[140px] ${
                        s.isWinner
                          ? 'bg-[#0b2a22]/85 border-[#52cca5]'
                          : 'bg-[#171920]/85 border-[#c9a35a]/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold truncate max-w-[100px]">
                          {s.playerId === effectiveId ? 'You' : s.name}
                        </span>
                        <span
                          className={`font-bold tabular-nums ${
                            s.isWinner ? 'text-[#7fdcc0]' : 'text-[#d6c6a5]'
                          }`}
                        >
                          {s.status === 'folded' ? 'Fold' : formatSignedTotal(s.handTotal)}
                        </span>
                      </div>
                      {s.status !== 'folded' && s.hand.length > 0 && (
                        <div className="flex items-center gap-1">
                          {s.hand.map((card, i) => (
                            <MiniArtDecoCard key={card.id} card={card} index={i} compact />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
