"use client";

import { memo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCheck,
  Clock,
  CornerUpLeft,
  Eye,
  EyeOff,
  Mic,
  Pin,
} from "lucide-react";
import { getChatTheme, type ChatTheme } from "@/lib/chatThemes";
import {
  vibrateHeavy,
  vibrateSelection,
  vibrateSuccess,
} from "@/lib/haptics";

export type MessageReaction = {
  id?: number;
  user_id: string;
  emoji: string;
};

type ReplyMessage = {
  id: number;
  message: string;
  media_type?: "image" | "video" | "audio" | null;
};

export type ChatMessage = {
  id: number;
  sender_id: string;
  receiver_id?: string;
  sender_name?: string;
  sender_avatar?: string;
  message: string;
  image_url?: string | null;
  media_url?: string | null;
  media_type?: "image" | "video" | "audio" | null;
  created_at: string;
  seen?: boolean;
  seen_at?: string | null;
  expires_at?: string | null;
  edited?: boolean;
  deleted?: boolean;
  view_once?: boolean;
  view_once_opened?: boolean;
  reply_to?: number | null;
  reply?: ReplyMessage | null;
  message_reactions?: MessageReaction[];
};

type Props = {
  message: ChatMessage;
  isOwn: boolean;
  currentUserId: string;
  theme?: ChatTheme;
  showSenderName?: boolean;
  showStatus?: boolean;
  isPinned?: boolean;
  onReplyClick?: () => void;
  onToggleReaction?: (emoji: string) => void;
  onSwipeReply?: () => void;
  onDoubleTapHeart?: () => void;
  onLongPress?: (rect: DOMRect) => void;
  onOpenViewOnce?: () => void;
};

const SWIPE_THRESHOLD = 40;
const HOLD_DURATION_MS = 380;
const HOLD_MOVE_TOLERANCE = 14;

function ChatBubble({
  message,
  isOwn,
  currentUserId,
  theme,
  showSenderName = false,
  showStatus = true,
  isPinned = false,
  onReplyClick,
  onToggleReaction,
  onSwipeReply,
  onDoubleTapHeart,
  onLongPress,
  onOpenViewOnce,
}: Props) {
  const activeTheme = theme || getChatTheme();
  const mediaSrc = message.media_url || message.image_url;
  const mediaKind =
    message.media_type || (message.image_url ? "image" : null);

  const [swipeX, setSwipeX] = useState(0);
  const [heartBurst, setHeartBurst] = useState(false);
  const [whisperRevealed, setWhisperRevealed] = useState(false);
  const [audioSpeed, setAudioSpeed] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement>(null);

  const isWhisper = Boolean(message.message?.startsWith("[whisper]"));
  const displayMessageText = isWhisper
    ? message.message.slice("[whisper]".length)
    : message.message;

  const bubbleRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swipeTriggeredRef = useRef(false);
  const longPressTriggeredRef = useRef(false);
  const lastTapRef = useRef(0);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const isInteractiveTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest("button, a, audio, video, input"));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) return;
    startRef.current = { x: e.clientX, y: e.clientY, active: true };
    swipeTriggeredRef.current = false;
    longPressTriggeredRef.current = false;

    clearLongPress();
    if (onLongPress) {
      longPressTimerRef.current = setTimeout(() => {
        longPressTriggeredRef.current = true;
        vibrateHeavy();
        if (bubbleRef.current) {
          onLongPress(bubbleRef.current.getBoundingClientRect());
        }
      }, HOLD_DURATION_MS);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current.active) return;

    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;

    if (
      Math.abs(dx) > HOLD_MOVE_TOLERANCE ||
      Math.abs(dy) > HOLD_MOVE_TOLERANCE
    ) {
      clearLongPress();
    }

    if (onSwipeReply && dx > 8 && Math.abs(dx) > Math.abs(dy) * 1.1) {
      const clamped = Math.min(68, dx);
      setSwipeX(clamped);
      if (clamped >= SWIPE_THRESHOLD && !swipeTriggeredRef.current) {
        swipeTriggeredRef.current = true;
        vibrateSelection();
      }
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPress();
    const wasSwiped = swipeTriggeredRef.current;
    const wasLongPress = longPressTriggeredRef.current;
    const movedDist = Math.hypot(
      e.clientX - startRef.current.x,
      e.clientY - startRef.current.y
    );

    startRef.current.active = false;
    setSwipeX(0);

    if (wasSwiped && onSwipeReply) {
      onSwipeReply();
      return;
    }

    if (
      !wasLongPress &&
      movedDist < 10 &&
      onDoubleTapHeart &&
      !isInteractiveTarget(e.target)
    ) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        vibrateSuccess();
        setHeartBurst(true);
        setTimeout(() => setHeartBurst(false), 650);
        onDoubleTapHeart();
      } else {
        lastTapRef.current = now;
      }
    }
  };

  const groupedReactions = (message.message_reactions || []).reduce<
    Array<{ emoji: string; count: number; mine: boolean }>
  >((acc, r) => {
    const existing = acc.find((item) => item.emoji === r.emoji);
    const isMine = r.user_id === currentUserId;
    if (existing) {
      existing.count += 1;
      if (isMine) existing.mine = true;
    } else {
      acc.push({ emoji: r.emoji, count: 1, mine: isMine });
    }
    return acc;
  }, []);

  return (
    <div
      className={`animate-msg-pop relative flex flex-col touch-pan-y select-none ${
        isOwn ? "items-end" : "items-start"
      }`}
    >
      {/* Swipe-to-Reply Indicator */}
      {swipeX > 12 && (
        <div
          style={{
            opacity: Math.min(1, swipeX / SWIPE_THRESHOLD),
            transform: `scale(${0.8 + Math.min(0.25, swipeX / 200)})`,
          }}
          className="absolute -left-9 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-purple-500/30 border border-purple-400/50 flex items-center justify-center text-purple-100 pointer-events-none"
        >
          <CornerUpLeft className="h-3.5 w-3.5" />
        </div>
      )}

      <div
        ref={bubbleRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={() => {
          clearLongPress();
          startRef.current.active = false;
          setSwipeX(0);
        }}
        onContextMenu={(e) => {
          if (onLongPress && bubbleRef.current) {
            e.preventDefault();
            onLongPress(bubbleRef.current.getBoundingClientRect());
          }
        }}
        style={{
          transform: swipeX ? `translateX(${swipeX}px)` : undefined,
          transition: swipeX
            ? "none"
            : "transform 180ms cubic-bezier(0.22,1,0.36,1)",
        }}
        className={`relative max-w-full rounded-[22px] px-4 py-2.5 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.65)] ${
          isOwn
            ? `${activeTheme.ownBubble} rounded-br-[6px]`
            : `${activeTheme.otherBubble} rounded-bl-[6px]`
        }`}
      >
        <AnimatePresence>
          {heartBurst && (
            <motion.span
              initial={{ scale: 0.4, opacity: 0, y: 8 }}
              animate={{ scale: 1.35, opacity: 1, y: -12 }}
              exit={{ scale: 0.9, opacity: 0, y: -22 }}
              transition={{ duration: 0.45 }}
              className="pointer-events-none absolute -top-3 right-3 text-2xl drop-shadow-lg z-20"
            >
              ❤️
            </motion.span>
          )}
        </AnimatePresence>

        {showSenderName && !isOwn && message.sender_name && (
          <div className={`text-[11px] font-bold mb-1 ${activeTheme.accentText}`}>
            {message.sender_name}
          </div>
        )}

        {message.reply && (
          <button
            type="button"
            onClick={onReplyClick}
            className={`mb-2 w-full rounded-xl border-l-[3px] ${activeTheme.replyBorder} bg-black/25 px-3 py-1.5 text-left transition hover:bg-black/35 cursor-pointer`}
          >
            <div
              className={`text-[10px] font-semibold flex items-center gap-1 ${activeTheme.accentText}`}
            >
              <CornerUpLeft className="h-2.5 w-2.5" />
              <span>Reply</span>
            </div>
            <div className="truncate text-xs opacity-80">
              {(message.reply.message?.startsWith("[whisper]")
                ? "Whisper message"
                : message.reply.message) ||
                (message.reply.media_type === "video"
                  ? "Video clip"
                  : message.reply.media_type === "audio"
                  ? "Voice note"
                  : "Photo")}
            </div>
          </button>
        )}

        {message.view_once ? (
          <div className="mb-2">
            {isOwn ? (
              <div className="rounded-2xl bg-black/30 border border-white/15 px-3.5 py-2.5 flex items-center gap-2 text-xs text-white/85">
                <EyeOff className="h-4 w-4 text-sky-300 shrink-0" />
                <span>
                  {message.view_once_opened
                    ? `View-once ${mediaKind === "video" ? "video" : "photo"} opened`
                    : `View-once ${mediaKind === "video" ? "video" : "photo"} sent`}
                </span>
              </div>
            ) : message.view_once_opened || !mediaSrc ? (
              <div className="rounded-2xl bg-black/25 border border-white/10 px-3.5 py-2.5 flex items-center gap-2 text-xs text-white/55">
                <EyeOff className="h-4 w-4 shrink-0" />
                <span>Whisper media opened &amp; cleared</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  vibrateSelection();
                  onOpenViewOnce?.();
                }}
                className="w-full rounded-2xl liquid-pill px-4 py-3 flex items-center gap-2.5 text-left active:scale-[0.98] transition cursor-pointer"
              >
                <span className="h-8 w-8 rounded-full liquid-accent-btn flex items-center justify-center shrink-0">
                  <Eye className="h-4 w-4 text-white" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    View-Once {mediaKind === "video" ? "Video" : "Photo"}
                  </div>
                  <div className="text-[10px] text-sky-200/80">
                    Tap to view once · Auto-clears on close
                  </div>
                </div>
              </button>
            )}
          </div>
        ) : (
          <>
            {mediaSrc && mediaKind === "image" && (
              <img
                src={mediaSrc}
                alt="Chat photo"
                loading="lazy"
                decoding="async"
                className="mb-2 w-full max-h-72 rounded-2xl object-cover border border-white/10"
              />
            )}

            {mediaSrc && mediaKind === "video" && (
              <video
                src={mediaSrc}
                controls
                playsInline
                preload="metadata"
                className="mb-2 w-full max-h-72 rounded-2xl border border-white/10 bg-black"
              />
            )}
          </>
        )}

        {mediaSrc && mediaKind === "audio" && (
          <div className="mb-2 rounded-2xl bg-black/30 border border-white/10 p-2.5">
            <div className="text-[11px] opacity-85 mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-3 w-3" />
                <span>Voice note</span>
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = audioSpeed === 1 ? 1.5 : audioSpeed === 1.5 ? 2 : 1;
                  setAudioSpeed(next);
                  if (audioRef.current) {
                    audioRef.current.playbackRate = next;
                  }
                }}
                className="rounded-full bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[10px] font-bold tabular-nums cursor-pointer"
              >
                {audioSpeed}x
              </button>
            </div>
            <audio
              ref={audioRef}
              src={mediaSrc}
              controls
              onPlay={() => {
                if (audioRef.current) {
                  audioRef.current.playbackRate = audioSpeed;
                }
              }}
              className="w-56 sm:w-64 max-w-full h-9"
            />
          </div>
        )}

        {displayMessageText && (
          isWhisper ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                vibrateSelection();
                setWhisperRevealed((r) => !r);
              }}
              className="text-left group/whisper cursor-pointer w-full"
            >
              <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200/85 mb-1">
                {whisperRevealed ? (
                  <Eye className="h-3 w-3" />
                ) : (
                  <EyeOff className="h-3 w-3" />
                )}
                <span>{whisperRevealed ? "Whisper (tap to hide)" : "Tap to reveal whisper"}</span>
              </div>
              <p
                className={`text-sm sm:text-[15px] whitespace-pre-wrap break-words leading-relaxed transition-all duration-300 ${
                  whisperRevealed
                    ? "blur-0 opacity-100 select-text"
                    : "blur-[6px] opacity-65 select-none"
                }`}
              >
                {displayMessageText}
              </p>
            </button>
          ) : (
            <p className="text-sm sm:text-[15px] whitespace-pre-wrap break-words leading-relaxed select-text">
              {displayMessageText}
            </p>
          )
        )}

        <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] opacity-70">
          <span>
            {new Date(message.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
            {message.edited ? " · edited" : ""}
          </span>
          {isPinned && <Pin className="h-2.5 w-2.5 text-sky-300" />}
          {message.expires_at && <Clock className="h-2.5 w-2.5" />}

          {isOwn &&
            showStatus &&
            (message.seen ? (
              <CheckCheck className="h-3 w-3 text-sky-200" />
            ) : (
              <Check className="h-3 w-3" />
            ))}
        </div>
      </div>

      {/* Reactions Row */}
      {groupedReactions.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1 px-1">
          {groupedReactions.map((r) => (
            <button
              key={r.emoji}
              type="button"
              onClick={() => onToggleReaction?.(r.emoji)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs border active:scale-90 transition cursor-pointer ${
                r.mine
                  ? "bg-purple-500/30 border-purple-400/60 text-white"
                  : "bg-white/10 border-white/15 text-white/85 hover:bg-white/15"
              }`}
            >
              <span>{r.emoji}</span>
              {r.count > 1 && <span className="tabular-nums">{r.count}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default memo(ChatBubble);
