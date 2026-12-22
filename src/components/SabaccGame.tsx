import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SABACC_MAX_SEATS,
  SABACC_TABLE_CONFIGS,
  SabaccTableEngine,
  getSabaccTableConfig,
  isValidSabaccTableId,
  type SabaccActionKind,
  type SabaccCard,
  type SabaccTableDTO,
  type SabaccTableEvent,
  type SabaccTableId,
} from '../game/sabaccEngine';
import { Sabacc3DScene } from './Sabacc3DScene';

export const SABACC_TABLES = SABACC_TABLE_CONFIGS;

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
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playNoiseSnap(dur: number, freq: number, vol: number, muted: boolean, delay = 0) {
    if (muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
  }

  public cardDeal(muted: boolean) {
    this.playNoiseSnap(0.08, 2200, 0.08, muted, 0);
    this.playNoiseSnap(0.08, 2600, 0.07, muted, 0.09);
  }

  public cardFlip(muted: boolean) {
    this.playNoiseSnap(0.065, 2900, 0.08, muted);
    this.playTone(420, 640, 0.07, 'triangle', 0.035, muted);
  }

  public chipClink(muted: boolean) {
    this.playTone(2150, 1780, 0.07, 'sine', 0.04, muted);
    this.playTone(2780, 2420, 0.08, 'triangle', 0.03, muted, 0.045);
  }

  public cubeRattle(muted: boolean) {
    for (let i = 0; i < 4; i++) {
      this.playNoiseSnap(0.045, 1600 + i * 280, 0.07, muted, i * 0.06);
      this.playTone(620 + i * 110, 420, 0.04, 'square', 0.015, muted, i * 0.06);
    }
  }

  public shift(muted: boolean) {
    this.playTone(280, 920, 0.34, 'triangle', 0.07, muted);
    this.playTone(420, 1240, 0.3, 'sine', 0.05, muted, 0.06);
  }

  public turnChime(muted: boolean) {
    this.playTone(587, 587, 0.09, 'sine', 0.045, muted);
    this.playTone(880, 880, 0.14, 'triangle', 0.04, muted, 0.07);
  }

  public win(muted: boolean) {
    this.playTone(440, 440, 0.12, 'triangle', 0.065, muted, 0);
    this.playTone(554, 554, 0.12, 'triangle', 0.065, muted, 0.09);
    this.playTone(659, 659, 0.28, 'triangle', 0.075, muted, 0.18);
  }

  public pureSabacc(muted: boolean) {
    this.playTone(523, 523, 0.14, 'triangle', 0.08, muted, 0);
    this.playTone(659, 659, 0.14, 'triangle', 0.08, muted, 0.08);
    this.playTone(784, 784, 0.14, 'triangle', 0.08, muted, 0.16);
    this.playTone(1046, 1046, 0.45, 'triangle', 0.09, muted, 0.24);
  }

  public loss(muted: boolean) {
    this.playTone(290, 196, 0.18, 'sawtooth', 0.045, muted, 0);
    this.playTone(196, 130, 0.28, 'sawtooth', 0.045, muted, 0.14);
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

// ============================================================================
// Card Pill Component (Compact Dock Readout — Zero Clutter over 3D Table)
// ============================================================================

function CardChip({
  card,
  index,
  selectable,
  selected,
  onClick,
}: {
  card: SabaccCard;
  index: number;
  selectable: boolean;
  selected: boolean;
  onClick?: () => void;
}) {
  const isSylop = card.value === 0;
  const isPos = card.value > 0;
  const palette = isSylop
    ? 'border-emerald-300 bg-[#0d3b2e] text-emerald-100'
    : isPos
    ? 'border-amber-400 bg-[#321b09] text-amber-100'
    : 'border-sky-400 bg-[#0c2538] text-sky-100';

  const Tag = selectable ? 'button' : 'div';
  return (
    <Tag
      type={selectable ? 'button' : undefined}
      onClick={selectable ? onClick : undefined}
      className={`min-h-[42px] min-w-[50px] px-2 py-1 border-2 flex flex-col items-center justify-center leading-none transition-transform select-none ${palette} ${
        selectable ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : ''
      } ${selected ? 'ring-2 ring-amber-300 -translate-y-1' : ''}`}
      title={selectable ? `Click to swap ${card.label} ${card.suit} [${index + 1}]` : `${card.label} ${card.suit}`}
    >
      <span className="text-sm font-hud-mono font-black tabular-nums">{card.label}</span>
      <span className="text-[9px] font-hud-mono uppercase opacity-80 tracking-wider mt-0.5">
        {isSylop ? 'SYLOP' : card.suit.slice(0, 5)}
      </span>
    </Tag>
  );
}

// ============================================================================
// Main Sabacc Game Component
// ============================================================================

export interface SabaccGameProps {
  tableId: string;
  credits: number;
  muted: boolean;
  isCssRotatedLandscape?: boolean;
  mpSelfId?: string;
  mpStatus?: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  roomCode?: string;
  playerName?: string;
  remoteTable?: SabaccTableDTO | null;
  lastRemoteEvent?: SabaccTableEvent | null;
  occupancyCount?: number;
  onJoinTable?: (tableId: string, stake?: number) => boolean;
  onLeaveTable?: () => void;
  onSetStake?: (stake: number) => void;
  onSetReady?: (ready: boolean) => void;
  onDeal?: (stake?: number) => void;
  onAction?: (action: SabaccActionKind, opts?: { cardIndex?: number; amount?: number }) => void;
  onNextHand?: () => void;
  onCreditsDelta: (delta: number) => void;
  onLeave: () => void;
}

const LOCAL_SELF_ID = '__LOCAL_PLAYER__';

export const SabaccGame: React.FC<SabaccGameProps> = ({
  tableId,
  credits,
  muted,
  isCssRotatedLandscape = false,
  mpSelfId = '',
  mpStatus = 'offline',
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

  // Determine whether we are using live authoritative multiplayer or local solo engine
  const useMultiplayer = mpStatus === 'connected' && Boolean(onJoinTable);
  const effectiveSelfId = useMultiplayer ? mpSelfId : LOCAL_SELF_ID;

  // Local fallback engine for offline / solo mode (same deterministic rules!)
  const localEngineRef = useRef<SabaccTableEngine | null>(null);
  const [localDTO, setLocalDTO] = useState<SabaccTableDTO | null>(null);

  const [selectedStake, setSelectedStake] = useState<number>(cfg.minStake);
  const [swapMode, setSwapMode] = useState(false);
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);
  const [shiftFlashSeq, setShiftFlashSeq] = useState(0);
  const [banner, setBanner] = useState<{ text: string; tone: 'gold' | 'emerald' | 'rose' | 'sky' } | null>(null);
  const [copiedRoom, setCopiedRoom] = useState(false);

  const showBanner = useCallback(
    (text: string, tone: 'gold' | 'emerald' | 'rose' | 'sky', ms = 2200) => {
      setBanner({ text, tone });
      window.setTimeout(() => {
        setBanner((cur) => (cur && cur.text === text ? null : cur));
      }, ms);
    },
    []
  );

  // Sound & flash reaction to an engine event
  const handleEventFX = useCallback(
    (ev: SabaccTableEvent, isSelfTurnNow: boolean) => {
      const a = audioRef.current;
      if (!a) return;
      switch (ev.kind) {
        case 'deal':
          a.cardDeal(localMuted);
          showBanner(`HAND DEALT · ${ev.message.split('Main Pot:')[1]?.trim() || ''}`, 'gold', 1600);
          break;
        case 'draw':
        case 'swap':
          a.cardFlip(localMuted);
          break;
        case 'raise':
        case 'call':
          a.chipClink(localMuted);
          showBanner(ev.message, 'gold', 1700);
          break;
        case 'cubes':
          a.cubeRattle(localMuted);
          break;
        case 'shift':
          a.shift(localMuted);
          setShiftFlashSeq((s) => s + 1);
          showBanner(ev.message, 'gold', 3000);
          break;
        case 'sabacc':
          a.pureSabacc(localMuted);
          setShiftFlashSeq((s) => s + 1);
          showBanner(ev.message, 'emerald', 3800);
          break;
        case 'showdown':
          showBanner(ev.message, 'emerald', 3400);
          break;
        case 'fold':
          showBanner(ev.message, 'rose', 1600);
          break;
        case 'turn':
          if (isSelfTurnNow) a.turnChime(localMuted);
          break;
        case 'error':
          showBanner(ev.message, 'rose', 2000);
          break;
      }
    },
    [localMuted, showBanner]
  );

  // Join multiplayer table when connected (retrying if host handshake just finished),
  // or boot local engine when offline/solo
  const [forceSolo, setForceSolo] = useState(false);
  const useMultiplayerActive = useMultiplayer && !forceSolo;
  const effectiveId = useMultiplayerActive ? mpSelfId : LOCAL_SELF_ID;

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
    eng.join(LOCAL_SELF_ID, playerName || 'Spacer', '#fbbf24', cfg.minStake);
    localEngineRef.current = eng;
    setLocalDTO(eng.getDTOForViewer(LOCAL_SELF_ID));

    const timer = window.setInterval(() => {
      const res = eng.step(0.15);
      if (res.changed || res.payouts.length > 0 || res.events.length > 0) {
        for (const p of res.payouts) {
          onCreditsDelta(p.delta);
        }
        const nextDto = eng.getDTOForViewer(LOCAL_SELF_ID);
        setLocalDTO(nextDto);
        const selfIsTurn = nextDto.seats.some((s) => s.playerId === LOCAL_SELF_ID && s.isTurn);
        for (const ev of res.events) {
          handleEventFX(ev, selfIsTurn);
        }
      }
    }, 150);

    return () => {
      window.clearInterval(timer);
      localEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useMultiplayerActive, safeTableId]);

  // React to incoming remote events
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

  // Play win/loss sting when transitioning into RESULT
  const lastOutcomeHandRef = useRef<number>(-1);
  const table = useMultiplayerActive ? remoteTable : localDTO;

  useEffect(() => {
    if (!table || table.phase !== 'RESULT') return;
    if (lastOutcomeHandRef.current === table.handId) return;
    lastOutcomeHandRef.current = table.handId;
    const me = table.seats.find((s) => s.playerId === effectiveId);
    if (!me || me.status === 'waiting') return;
    if (me.isPureSabacc && me.isWinner) audioRef.current?.pureSabacc(localMuted);
    else if (me.isWinner) audioRef.current?.win(localMuted);
    else audioRef.current?.loss(localMuted);
  }, [table, effectiveId, localMuted]);

  // Clear swap mode when turn ends or phase changes
  const mySeat = useMemo(
    () => table?.seats.find((s) => s.playerId === effectiveId) ?? null,
    [table, effectiveId]
  );
  const isMyTurn = Boolean(table?.phase === 'PLAYING' && mySeat?.isTurn);

  useEffect(() => {
    if (!isMyTurn) {
      setSwapMode(false);
      setSelectedCardIdx(null);
    }
  }, [isMyTurn, table?.round]);

  // Sync local stake display when table stake updates
  useEffect(() => {
    if (table && table.tableStake) {
      setSelectedStake(table.tableStake);
    }
  }, [table?.tableStake]);

  // Dispatch helper for local engine
  const applyLocal = useCallback(
    (fn: (eng: SabaccTableEngine) => ReturnType<SabaccTableEngine['deal']>) => {
      const eng = localEngineRef.current;
      if (!eng) return;
      const res = fn(eng);
      if (res.error) {
        showBanner(res.error.message, 'rose', 1900);
        return;
      }
      for (const p of res.payouts) {
        onCreditsDelta(p.delta);
      }
      const next = eng.getDTOForViewer(LOCAL_SELF_ID);
      setLocalDTO(next);
      const selfIsTurn = next.seats.some((s) => s.playerId === LOCAL_SELF_ID && s.isTurn);
      for (const ev of res.events) {
        handleEventFX(ev, selfIsTurn);
      }
    },
    [onCreditsDelta, handleEventFX, showBanner]
  );

  // Unified player verbs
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
      showBanner(`Need ${selectedStake} CR to ante in!`, 'rose', 2000);
      return;
    }
    setSwapMode(false);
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
          showBanner(`Need ${diff} CR to call!`, 'rose', 1900);
          return;
        }
      }
      if (action === 'raise') {
        const diff = Math.max(0, (table?.currentBet ?? 0) - (mySeat?.bet ?? 0));
        const bump = opts?.amount ?? table?.tableStake ?? cfg.minStake;
        if (credits < diff + bump) {
          showBanner(`Need ${diff + bump} CR to raise!`, 'rose', 1900);
          return;
        }
      }
      setSwapMode(false);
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
    setSelectedCardIdx(null);
    if (useMultiplayerActive) onNextHand?.();
    else applyLocal((e) => e.nextHand(LOCAL_SELF_ID));
  }, [useMultiplayerActive, onNextHand, applyLocal]);

  const handleCopyRoomCode = useCallback(() => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedRoom(true);
    window.setTimeout(() => setCopiedRoom(false), 1600);
  }, [roomCode]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (swapMode) setSwapMode(false);
        else onLeave();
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
        const toCall = Math.max(0, table.currentBet - (mySeat?.bet ?? 0));
        if (toCall > 0) {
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
        else if (k === 'f') handleAction('fold');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [table, isMyTurn, mySeat, swapMode, handleDeal, handleNextHand, handleAction, handleCardSelect, onLeave]);

  // Loading state while waiting for first multiplayer sync
  if (!table) {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0806]"
        role="dialog"
        aria-modal="true"
        aria-label="Joining Sabacc Table"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-2 border-amber-500/80 bg-[#17100b] text-amber-100 text-center shadow-2xl">
          <div className="text-xs font-hud-mono uppercase tracking-[0.22em] text-emerald-400">
            Krayt&apos;s Luck Casino
          </div>
          <div className="text-lg font-bold mt-1">Seating at {cfg.label}...</div>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setForceSolo(true)}
              className="min-h-[38px] px-4 border border-emerald-500/80 bg-emerald-950/90 text-xs font-hud-mono font-bold text-emerald-200 cursor-pointer"
            >
              Play Solo vs House
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[38px] px-4 border border-amber-700 bg-[#261910] text-xs font-hud-mono text-amber-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  const toCall = Math.max(0, table.currentBet - (mySeat?.bet ?? 0));
  const myTotal = mySeat?.handTotal ?? null;
  const occupiedSeats = table.seats.filter((s) => s.playerId !== null);
  const canRaise = isMyTurn && !mySeat?.hasRaisedThisRound && credits >= toCall + table.tableStake;
  const timerPct =
    table.turnTimeoutSec > 0
      ? Math.max(0, Math.min(100, (table.turnTimerSec / table.turnTimeoutSec) * 100))
      : 0;
  const activeSeat =
    table.turnSeatIndex !== null ? table.seats[table.turnSeatIndex] : null;

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden bg-[#0c0705] text-amber-50 select-none ${
        isCssRotatedLandscape ? '' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`${cfg.label} Sabacc`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Full-Bleed Live 3D Octagonal Sabacc Table */}
      <Sabacc3DScene
        table={table}
        selfPlayerId={effectiveId}
        swapMode={swapMode}
        selectedCardIdx={selectedCardIdx}
        onSelectCard={handleCardSelect}
        shiftFlashSeq={shiftFlashSeq}
      />

      {/* Pointer-Pass-Through HUD Frame (Zero backdrop-filter!) */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 sm:p-3.5 safe-modal-inset">
        {/* ==================== TOP BAR ==================== */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          {/* Left: Table plaque + live seats + room invite code */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2 bg-[#140c08]/92 border border-amber-500/70 px-2.5 py-1.5 shadow-lg">
            <div className="pr-2 border-r border-amber-800/60">
              <div className="text-[9px] font-hud-mono uppercase tracking-[0.2em] text-emerald-400 leading-none">
                {table.humanCount >= 2 ? 'Multiplayer Table' : 'Krayt\u2019s Luck'}
              </div>
              <div className="text-xs sm:text-sm font-bold text-amber-200 leading-tight mt-0.5">
                {cfg.label}
              </div>
            </div>

            <div className="px-2 py-0.5 bg-emerald-950/90 border border-emerald-500/60 text-[10px] font-hud-mono font-bold text-emerald-200 tabular-nums">
              {Math.max(table.humanCount, occupancyCount)}/{SABACC_MAX_SEATS} SEATS
            </div>

            {useMultiplayerActive && roomCode && (
              <button
                type="button"
                onClick={handleCopyRoomCode}
                className="px-2 py-0.5 bg-[#20160f] hover:bg-amber-900/60 border border-amber-600/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer tabular-nums"
                title="Copy Room Code so friends can join this table"
              >
                {copiedRoom ? 'COPIED' : `ROOM ${roomCode}`}
              </button>
            )}
          </div>

          {/* Center: Pots & Round Readout */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 bg-[#120b07]/92 border border-amber-600/65 px-2.5 sm:px-3.5 py-1.5 shadow-lg">
            <div className="text-center leading-none">
              <div className="text-[9px] font-hud-mono uppercase text-amber-400/80">Main Pot</div>
              <div className="text-sm sm:text-base font-hud-mono font-black text-amber-200 tabular-nums mt-0.5">
                {table.mainPot}
              </div>
            </div>
            <div className="h-6 w-px bg-amber-800/60" />
            <div className="text-center leading-none">
              <div className="text-[9px] font-hud-mono uppercase text-emerald-400/85">Sabacc Pot</div>
              <div className="text-sm sm:text-base font-hud-mono font-black text-emerald-300 tabular-nums mt-0.5">
                {table.sabaccPot}
              </div>
            </div>
            <div className="h-6 w-px bg-amber-800/60" />
            <div className="text-center leading-none">
              <div className="text-[9px] font-hud-mono uppercase text-sky-300/80">Round</div>
              <div className="text-sm sm:text-base font-hud-mono font-black text-sky-200 tabular-nums mt-0.5">
                {table.phase === 'PLAYING' ? `${table.round}/${table.maxRounds}` : table.phase === 'RESULT' ? 'END' : 'PRE'}
              </div>
            </div>
            <div className="hidden sm:block h-6 w-px bg-amber-800/60" />
            <div className="hidden sm:block text-center leading-none">
              <div className="text-[9px] font-hud-mono uppercase text-amber-300/80">Cubes</div>
              <div className="text-sm font-hud-mono font-black text-amber-300 tabular-nums mt-0.5">
                {table.cubes[0]}·{table.cubes[1]}
              </div>
            </div>
          </div>

          {/* Right: Credits + Mute + Leave */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="bg-[#140c08]/92 border border-amber-500/70 px-2.5 py-1.5 text-right leading-none shadow-lg">
              <div className="text-[9px] font-hud-mono uppercase text-amber-400/80">Credits</div>
              <div className="text-sm font-hud-mono font-black text-amber-200 tabular-nums mt-0.5">
                {credits}
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setLocalMuted((m) => !m);
              }}
              aria-label={localMuted ? 'Unmute Sabacc audio' : 'Mute Sabacc audio'}
              className="min-h-[40px] min-w-[40px] px-2 bg-[#1c120c]/92 hover:bg-amber-900/60 border border-amber-600/65 text-xs font-hud-mono text-amber-200 cursor-pointer flex items-center justify-center shadow-lg"
            >
              {localMuted ? 'OFF' : 'SFX'}
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[40px] px-3 bg-[#28130d]/95 hover:bg-rose-900/70 border border-rose-500/65 text-xs font-hud-mono font-bold text-rose-100 cursor-pointer shadow-lg"
            >
              Leave
            </button>
          </div>
        </div>

        {/* ==================== MIDDLE: SEAT STRIP + DRAMATIC EVENT BANNER ==================== */}
        <div className="flex-1 flex flex-col justify-between py-1.5 min-h-0">
          {/* Compact top-left seat rail showing all players around the table */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap sm:flex-col gap-1 max-w-[340px]">
              {occupiedSeats.map((s) => {
                const isSelf = s.playerId === effectiveId;
                const badgeText =
                  table.phase === 'RESULT' && s.isWinner
                    ? s.isPureSabacc
                      ? 'SABACC!'
                      : `+${s.lastPayout}`
                    : s.isTurn
                    ? isSelf
                      ? 'YOUR TURN'
                      : `TURN ${table.turnTimerSec}s`
                    : s.status === 'folded'
                    ? 'FOLD'
                    : s.status === 'stood'
                    ? 'STOOD'
                    : s.status === 'waiting'
                    ? 'NEXT'
                    : s.isBot
                    ? 'HOUSE AI'
                    : s.isReady
                    ? 'READY'
                    : 'WAIT';

                return (
                  <div
                    key={s.seatIndex}
                    className={`flex items-center gap-2 px-2 py-1 border text-[10px] font-hud-mono leading-none ${
                      s.isTurn
                        ? 'bg-[#2c1a06]/92 border-amber-400 text-amber-100 shadow-md'
                        : s.isWinner && table.phase === 'RESULT'
                        ? 'bg-[#072a20]/92 border-emerald-400 text-emerald-100'
                        : 'bg-[#120b08]/85 border-amber-800/60 text-amber-200/85'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.accentColor }}
                    />
                    <span className="font-bold truncate max-w-[84px]">
                      {isSelf ? `${s.name} (You)` : s.name}
                    </span>
                    <span className="tabular-nums text-amber-300/90">
                      {s.bet > 0 ? `${s.bet}` : `${s.wins}W`}
                    </span>
                    <span
                      className={`px-1 py-0.5 text-[9px] font-bold ${
                        s.isTurn
                          ? 'bg-amber-400 text-[#1a0f04]'
                          : s.isWinner && table.phase === 'RESULT'
                          ? 'bg-emerald-400 text-[#052118]'
                          : 'bg-black/45 text-amber-200/80'
                      }`}
                    >
                      {badgeText}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Right: Active turn timer bar when playing */}
            {table.phase === 'PLAYING' && activeSeat && (
              <div className="bg-[#120b08]/88 border border-amber-600/60 px-2.5 py-1.5 min-w-[126px] shadow-md">
                <div className="flex items-center justify-between text-[9px] font-hud-mono uppercase text-amber-300">
                  <span className="truncate max-w-[84px]">
                    {isMyTurn ? 'Your Move' : activeSeat.name}
                  </span>
                  <span className="tabular-nums font-bold">{table.turnTimerSec}s</span>
                </div>
                <div className="mt-1 h-1.5 w-full bg-black/60 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      table.turnTimerSec <= 8 ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Center dramatic beat banner (only briefly shown on events) */}
          <div className="flex items-center justify-center my-auto">
            {banner && (
              <div
                className={`px-4 py-1.5 border-2 text-xs sm:text-sm font-hud-mono font-black uppercase tracking-wider shadow-2xl ${
                  banner.tone === 'emerald'
                    ? 'bg-[#062b21]/95 border-emerald-400 text-emerald-100'
                    : banner.tone === 'rose'
                    ? 'bg-[#2c0d10]/95 border-rose-400 text-rose-100'
                    : banner.tone === 'sky'
                    ? 'bg-[#092030]/95 border-sky-400 text-sky-100'
                    : 'bg-[#2b1a06]/95 border-amber-400 text-amber-100'
                }`}
              >
                {banner.text}
              </div>
            )}
          </div>

          {/* Status line pinned subtly right above the action dock */}
          <div className="flex justify-center">
            <div className="px-3 py-1 bg-[#120b08]/88 border border-amber-800/65 text-[11px] font-hud-mono text-amber-100/95 text-center max-w-[640px]">
              {swapMode
                ? 'Click one of your cards (on the 3D table or below) to swap it with the deck.'
                : table.statusMessage}
            </div>
          </div>
        </div>

        {/* ==================== BOTTOM UNIFIED ACTION DOCK ==================== */}
        <div className="pointer-events-auto bg-[#140c08]/95 border-2 border-amber-500/80 px-2.5 sm:px-4 py-2 sm:py-2.5 shadow-2xl">
          {/* BETTING / LOBBY PHASE */}
          {(table.phase === 'BETTING' || table.phase === 'LOBBY') && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-400 mr-1">
                  Ante:
                </span>
                {cfg.presets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectStake(amt)}
                    disabled={credits < amt}
                    className={`min-h-[40px] px-3 border text-xs font-hud-mono font-bold tabular-nums cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      selectedStake === amt
                        ? 'bg-amber-500 border-amber-200 text-[#1c1005]'
                        : 'bg-[#23150e] border-amber-700/70 text-amber-200 hover:bg-amber-900/55'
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
                    className={`min-h-[42px] px-3.5 border text-xs font-hud-mono font-bold cursor-pointer ${
                      mySeat?.isReady
                        ? 'bg-emerald-700/90 border-emerald-300 text-emerald-50'
                        : 'bg-[#241710] border-amber-600 text-amber-200 hover:bg-amber-900/55'
                    }`}
                  >
                    {mySeat?.isReady ? 'READY' : 'READY UP'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeal}
                  disabled={credits < selectedStake}
                  data-sabacc-deal="true"
                  className="min-h-[42px] px-5 bg-amber-400 hover:bg-amber-300 border-2 border-amber-100 text-[#1d1004] text-xs sm:text-sm font-hud-mono font-black uppercase tracking-wider cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Deal Hand ({selectedStake} CR)
                </button>
              </div>
            </div>
          )}

          {/* PLAYING PHASE */}
          {table.phase === 'PLAYING' && mySeat && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              {/* Compact hand readout + clickable swap chips */}
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
                <div className="shrink-0 pr-2 border-r border-amber-800/70 leading-tight">
                  <div className="text-[9px] font-hud-mono uppercase text-amber-400/85">
                    Your Hand
                  </div>
                  <div
                    className={`text-lg font-hud-mono font-black tabular-nums ${
                      myTotal === 0
                        ? 'text-emerald-300'
                        : myTotal !== null && Math.abs(myTotal) <= 2
                        ? 'text-amber-200'
                        : 'text-sky-200'
                    }`}
                  >
                    {myTotal === null ? '—' : myTotal > 0 ? `+${myTotal}` : `${myTotal}`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {mySeat.hand.map((card, i) => (
                    <CardChip
                      key={card.id}
                      card={card}
                      index={i}
                      selectable={isMyTurn && swapMode && toCall === 0}
                      selected={selectedCardIdx === i}
                      onClick={() => handleCardSelect(i)}
                    />
                  ))}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                {!isMyTurn ? (
                  <div className="px-3 py-2 border border-amber-800/60 bg-black/40 text-xs font-hud-mono text-amber-200/85">
                    Waiting for {activeSeat?.name || 'opponent'}...
                  </div>
                ) : toCall > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction('call')}
                      disabled={credits < toCall}
                      className="min-h-[42px] px-4 bg-emerald-500 hover:bg-emerald-400 border border-emerald-200 text-[#052118] text-xs font-hud-mono font-black cursor-pointer disabled:opacity-40"
                    >
                      Call +{toCall} [C]
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction('fold')}
                      className="min-h-[42px] px-4 bg-[#381414] hover:bg-rose-800 border border-rose-500 text-rose-100 text-xs font-hud-mono font-bold cursor-pointer"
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
                      className="min-h-[42px] px-3.5 bg-emerald-600 hover:bg-emerald-500 border border-emerald-300 text-white text-xs font-hud-mono font-bold cursor-pointer disabled:opacity-40"
                    >
                      Draw [D]
                    </button>
                    <button
                      type="button"
                      onClick={() => setSwapMode((m) => !m)}
                      data-sabacc-action="swap"
                      className={`min-h-[42px] px-3.5 border text-xs font-hud-mono font-bold cursor-pointer ${
                        swapMode
                          ? 'bg-sky-500 border-sky-200 text-[#051a27]'
                          : 'bg-[#10293a] hover:bg-sky-900 border-sky-400 text-sky-100'
                      }`}
                    >
                      {swapMode ? 'Cancel Swap' : 'Swap [W]'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction('stand')}
                      data-sabacc-action="stand"
                      className="min-h-[42px] px-3.5 bg-amber-500 hover:bg-amber-400 border border-amber-200 text-[#1d1004] text-xs font-hud-mono font-black cursor-pointer"
                    >
                      Stand [S]
                    </button>
                    {canRaise && (
                      <button
                        type="button"
                        onClick={() => handleAction('raise', { amount: table.tableStake })}
                        className="min-h-[42px] px-3 bg-[#35220a] hover:bg-amber-800 border border-amber-500 text-amber-200 text-xs font-hud-mono font-bold cursor-pointer tabular-nums"
                      >
                        Raise +{table.tableStake}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAction('fold')}
                      className="min-h-[42px] px-3 bg-[#381414] hover:bg-rose-800 border border-rose-500/80 text-rose-100 text-xs font-hud-mono font-bold cursor-pointer"
                    >
                      Fold [F]
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* RESULT / SHOWDOWN PHASE */}
          {table.phase === 'RESULT' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span
                  className={`px-2.5 py-1 text-xs font-hud-mono font-black uppercase border ${
                    mySeat?.isWinner
                      ? 'bg-emerald-950 border-emerald-400 text-emerald-200'
                      : 'bg-[#2a1414] border-rose-500/70 text-rose-200'
                  }`}
                >
                  {mySeat?.isPureSabacc && mySeat.isWinner
                    ? 'PURE SABACC!'
                    : mySeat?.isWinner
                    ? `WON +${mySeat.lastPayout} CR`
                    : 'HOUSE / RIVAL WIN'}
                </span>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-hud-mono text-amber-100">
                  {occupiedSeats
                    .filter((s) => s.status !== 'waiting')
                    .map((s) => (
                      <span
                        key={s.seatIndex}
                        className={`px-2 py-0.5 border tabular-nums ${
                          s.isWinner
                            ? 'border-emerald-400 bg-emerald-950/70 text-emerald-100 font-bold'
                            : 'border-amber-800/60 bg-black/35 text-amber-200/80'
                        }`}
                      >
                        {s.playerId === effectiveId ? 'You' : s.name}:{' '}
                        {s.status === 'folded'
                          ? 'Fold'
                          : s.handTotal === null
                          ? '—'
                          : s.handTotal > 0
                          ? `+${s.handTotal}`
                          : s.handTotal}
                      </span>
                    ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextHand}
                data-sabacc-next="true"
                className="min-h-[42px] px-5 bg-amber-400 hover:bg-amber-300 border-2 border-amber-100 text-[#1d1004] text-xs sm:text-sm font-hud-mono font-black uppercase tracking-wider cursor-pointer ml-auto"
              >
                Next Hand
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
