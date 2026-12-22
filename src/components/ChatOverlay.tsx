import React, { useEffect, useRef, useState } from 'react';
import { getClassDef } from '../game/classes';
import { EMOTE_DEFS, type ChatChannel, type ChatMessagePayload } from '../game/socialTypes';

export interface ChatOverlayProps {
  connected: boolean;
  hasParty: boolean;
  messages: ChatMessagePayload[];
  chatOpen: boolean;
  onToggleChat: (open: boolean) => void;
  onSendChat: (channel: ChatChannel, text: string) => void;
  onOpenEmoteWheel: () => void;
  touchEnabled?: boolean;
  focusTrigger?: number;
}

const CHANNEL_LABELS: { id: ChatChannel; label: string }[] = [
  { id: 'room', label: 'Room' },
  { id: 'zone', label: 'Zone' },
  { id: 'party', label: 'Party' },
];

export function ChatOverlay({
  connected,
  hasParty,
  messages,
  chatOpen,
  onToggleChat,
  onSendChat,
  onOpenEmoteWheel,
  touchEnabled = false,
  focusTrigger = 0,
}: ChatOverlayProps) {
  const [channel, setChannel] = useState<ChatChannel>('room');
  const [draft, setDraft] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const prevLenRef = useRef(messages.length);

  useEffect(() => {
    if (chatOpen) {
      setUnreadCount(0);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    }
  }, [chatOpen, focusTrigger]);

  useEffect(() => {
    if (messages.length > prevLenRef.current) {
      if (!chatOpen) {
        setUnreadCount((c) => Math.min(99, c + (messages.length - prevLenRef.current)));
      }
      if (logRef.current) {
        logRef.current.scrollTop = logRef.current.scrollHeight;
      }
    }
    prevLenRef.current = messages.length;
  }, [messages.length, chatOpen]);

  useEffect(() => {
    if (channel === 'party' && !hasParty) {
      setChannel('room');
    }
  }, [channel, hasParty]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendChat(channel, trimmed);
    setDraft('');
  };

  const recentPreview = messages.slice(-3);

  return (
    <div
      className="absolute z-20 flex flex-col items-start gap-1.5 pointer-events-auto"
      style={
        touchEnabled
          ? {
              top: 'calc(4.9rem + var(--safe-top, 0.5rem))',
              left: 'var(--safe-left, 0.5rem)',
            }
          : {
              bottom: 'calc(2.55rem + var(--safe-bottom, 0.5rem))',
              left: 'var(--safe-left, 0.5rem)',
            }
      }
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Collapsed Recent Chat Feed Preview */}
      {!chatOpen && recentPreview.length > 0 && (
        <div className="w-[260px] sm:w-[320px] bg-[#120c08]/78 border border-amber-800/45 px-2.5 py-1.5 space-y-0.5 pointer-events-none">
          {recentPreview.map((m) => {
            const cls = getClassDef(m.classId);
            return (
              <div key={m.id} className="text-[11px] leading-snug text-amber-100/90 truncate">
                <span className="text-[9px] font-hud-mono text-amber-400/80 uppercase mr-1">
                  [{m.channel}]
                </span>
                <span className="font-bold mr-1" style={{ color: cls.boltColorCss }}>
                  {m.senderName}:
                </span>
                <span>{m.text}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Expanded Interactive Chat Drawer */}
      {chatOpen && (
        <div
          className="w-[295px] sm:w-[352px] bg-[#120c08]/95 border border-amber-600/80 shadow-2xl flex flex-col overflow-hidden"
          role="region"
          aria-label="Comms Chat"
        >
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-amber-800/60 bg-[#0d0805]">
            <div className="flex items-center gap-1" role="tablist" aria-label="Chat channel">
              {CHANNEL_LABELS.map((c) => {
                const disabled = c.id === 'party' && !hasParty;
                const active = channel === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setChannel(c.id)}
                    className={`px-2 py-1 text-[10px] font-hud-mono font-bold border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                      active
                        ? 'bg-amber-600 border-amber-300 text-[#120b06]'
                        : 'bg-[#1c130d] border-amber-800/60 text-amber-200 hover:bg-amber-900/50'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onToggleChat(false)}
              className="px-2 py-0.5 bg-[#1e140e] hover:bg-amber-900/60 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
            >
              Hide
            </button>
          </div>

          <div
            ref={logRef}
            className="h-36 sm:h-44 overflow-y-auto px-2.5 py-2 space-y-1.5 text-xs"
          >
            {messages.length === 0 ? (
              <div className="text-[11px] text-amber-300/65 py-4 text-center">
                {connected
                  ? 'No comms yet. Say hello or press [B] for an emote.'
                  : 'Connecting to room comms...'}
              </div>
            ) : (
              messages.map((m) => {
                const cls = getClassDef(m.classId);
                const isEmoteAction = m.text.startsWith('* ') && m.text.endsWith(' *');
                return (
                  <div
                    key={m.id}
                    className={`leading-snug break-words ${
                      isEmoteAction ? 'text-amber-300/90 italic' : 'text-amber-50'
                    }`}
                  >
                    <span className="text-[9px] font-hud-mono text-amber-400/75 uppercase mr-1">
                      [{m.channel}]
                    </span>
                    <span className="font-bold mr-1" style={{ color: cls.boltColorCss }}>
                      {m.senderName}
                      {isEmoteAction ? ' ' : ': '}
                    </span>
                    <span>
                      {isEmoteAction ? m.text.slice(2, -2) : m.text}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 p-2 border-t border-amber-800/60 bg-[#0d0805]"
          >
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 160))}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleChat(false);
                }
              }}
              placeholder={
                connected
                  ? `Message ${channel}...`
                  : 'Offline — join a room to chat'
              }
              maxLength={160}
              disabled={!connected}
              className="flex-1 min-w-0 min-h-[36px] bg-[#1a110b] border border-amber-700/70 px-2.5 text-xs text-amber-50 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!connected || !draft.trim()}
              className="min-h-[36px] px-3 bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-xs font-bold text-[#140d07] cursor-pointer whitespace-nowrap"
            >
              Send
            </button>
          </form>
        </div>
      )}

      {/* Compact Action Strip */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onToggleChat(!chatOpen)}
          className={`min-h-[32px] px-2.5 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer shadow-md whitespace-nowrap ${
            chatOpen
              ? 'bg-amber-700/85 border-amber-300 text-white font-bold'
              : 'bg-[#14100d]/90 hover:bg-[#1e140e] border-amber-700/65 text-amber-200'
          }`}
        >
          {chatOpen
            ? 'Close Chat'
            : unreadCount > 0
            ? `Chat (${unreadCount})`
            : touchEnabled
            ? 'Chat'
            : 'Chat [Enter]'}
        </button>
        <button
          type="button"
          onClick={onOpenEmoteWheel}
          className="min-h-[32px] px-2.5 py-1 bg-[#14100d]/90 hover:bg-[#1e140e] border border-amber-700/65 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 cursor-pointer shadow-md whitespace-nowrap"
          title={`Trigger Emote (${Object.keys(EMOTE_DEFS).length} available)`}
        >
          {touchEnabled ? 'Emote' : 'Emotes [B]'}
        </button>
      </div>
    </div>
  );
}
