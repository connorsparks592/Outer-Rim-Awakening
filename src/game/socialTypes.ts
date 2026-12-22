import type { ClassId } from './classes.ts';

export type ChatChannel = 'room' | 'zone' | 'party';

export type EmoteId = 'wave' | 'salute' | 'toast' | 'dance' | 'holo';

export interface EmoteDef {
  id: EmoteId;
  label: string;
  actionText: string;
  durationSec: number;
  hotkey: string;
  accentCss: string;
}

export const EMOTE_ORDER: EmoteId[] = ['wave', 'salute', 'toast', 'dance', 'holo'];

export const EMOTE_DEFS: Record<EmoteId, EmoteDef> = {
  wave: {
    id: 'wave',
    label: 'Wave',
    actionText: 'waves',
    durationSec: 2.3,
    hotkey: '1',
    accentCss: 'text-amber-300 border-amber-500/70',
  },
  salute: {
    id: 'salute',
    label: 'Salute',
    actionText: 'salutes',
    durationSec: 2.4,
    hotkey: '2',
    accentCss: 'text-sky-300 border-sky-500/70',
  },
  toast: {
    id: 'toast',
    label: 'Cantina Toast',
    actionText: 'raises a glass',
    durationSec: 2.8,
    hotkey: '3',
    accentCss: 'text-emerald-300 border-emerald-500/70',
  },
  dance: {
    id: 'dance',
    label: 'Groove',
    actionText: 'hits a cantina groove',
    durationSec: 4.5,
    hotkey: '4',
    accentCss: 'text-fuchsia-300 border-fuchsia-500/70',
  },
  holo: {
    id: 'holo',
    label: 'Holo-Check',
    actionText: 'checks holo-comm',
    durationSec: 3.1,
    hotkey: '5',
    accentCss: 'text-cyan-300 border-cyan-500/70',
  },
};

export function isValidEmoteId(val: unknown): val is EmoteId {
  return typeof val === 'string' && val in EMOTE_DEFS;
}

export function isValidChatChannel(val: unknown): val is ChatChannel {
  return val === 'room' || val === 'zone' || val === 'party';
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

export interface ChatMessagePayload {
  id: string;
  senderId: string;
  senderName: string;
  classId: ClassId;
  channel: ChatChannel;
  zone: string;
  text: string;
  ts: number;
}

export interface EmoteEventPayload {
  playerId: string;
  playerName: string;
  classId: ClassId;
  zone: string;
  emoteId: EmoteId;
  startedAt: number;
  durationMs: number;
}

export interface TradeItemEntry {
  id: string;
  qty: number;
}

export interface TradeParticipantOffer {
  playerId: string;
  playerName: string;
  credits: number;
  items: TradeItemEntry[];
  locked: boolean;
  confirmed: boolean;
}

export interface TradeSessionDTO {
  tradeId: string;
  roomCode: string;
  status: 'pending' | 'active';
  initiatorId: string;
  targetId: string;
  a: TradeParticipantOffer;
  b: TradeParticipantOffer;
  updatedAt: number;
}

export interface TradeCommittedPayload {
  txId: string;
  tradeId: string;
  partnerId: string;
  partnerName: string;
  sentCredits: number;
  receivedCredits: number;
  sentItems: TradeItemEntry[];
  receivedItems: TradeItemEntry[];
}
