"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { easeOutExpo } from "@/components/MotionPrimitives";
import { getChatTheme, type ChatTheme } from "@/lib/chatThemes";
import { vibrateTap } from "@/lib/haptics";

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
  onReplyClick?: () => void;
  onToggleReaction?: (emoji: string) => void;
  onSwipeReply?: () => void;
  onDoubleTapHeart?: () => void;
  onLongPress?: (rect: DOMRect) => void;
};

const SWIPE_THRESHOLD = 40;
const HOLD_DURATION_MS = 380;
const HOLD_MOVE_TOLERANCE = 14;

export default function ChatBubble({
  message,
  isOwn,
  currentUserId,
  theme,
  showSenderName = false,
  showStatus = true,
  onReplyClick,
  onToggleReaction,
  onSwipeReply,
  onDoubleTapHeart,
  onLongPress,
}: Props) {
  const activeTheme = theme || getChatTheme();
  const mediaSrc = message.media_url || message.image_url;
  const mediaKind =
    message.media_type || (message.image_url ? "image" : null);

  const [swipeX, setSwipeX] = useState(0);
  const [heartBurst, setHeartBurst] = useState(false);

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
        vibrateTap(16);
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

    if (Math.abs(dx) > HOLD_MOVE_TOLERANCE || Math.abs(dy) > HOLD_MOVE_TOLERANCE) {
      clearLongPress();
    }

    if (
      onSwipeReply &&
      dx > 8 &&
      Math.abs(dx) > Math.abs(dy) * 1.1
    ) {
      const clamped = Math.min(68, dx);
      setSwipeX(clamped);
      if (clamped >= SWIPE_THRESHOLD && !swipeTriggeredRef.current) {
        swipeTriggeredRef.current = true;
        vibrateTap(12);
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
        vibrateTap(14);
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
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: easeOutExpo }}
      className={`relative flex flex-col touch-pan-y select-none ${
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
          className="absolute -left-9 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-purple-500/30 border border-purple-400/50 flex items-center justify-center text-xs text-purple-100 pointer-events-none"
        >
          ↩️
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
          transition: swipeX ? "none" : "transform 180ms cubic-bezier(0.22,1,0.36,1)",
        }}
        className={`relative max-w-full rounded-2xl px-4 py-3 shadow-lg ${
          isOwn
            ? `${activeTheme.ownBubble} rounded-br-sm`
            : `${activeTheme.otherBubble} rounded-bl-sm`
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
            className={`mb-2.5 w-full rounded-xl border-l-4 ${activeTheme.replyBorder} bg-black/25 px-3 py-2 text-left transition hover:bg-black/35 cursor-pointer`}
          >
            <div className={`text-[11px] font-semibold ${activeTheme.accentText}`}>
              ↩ Reply
            </div>
            <div className="truncate text-xs opacity-80">
              {message.reply.message ||
                (message.reply.media_type === "video"
                  ? "🎬 Video"
                  : message.reply.media_type === "audio"
                  ? "🎙️ Voice note"
                  : "📷 Photo")}
            </div>
          </button>
        )}

        {mediaSrc && mediaKind === "image" && (
          <img
            src={mediaSrc}
            alt="Chat photo"
            loading="lazy"
            decoding="async"
            className="mb-2 w-full max-h-72 rounded-xl object-cover border border-white/10"
          />
        )}

        {mediaSrc && mediaKind === "video" && (
          <video
            src={mediaSrc}
            controls
            playsInline
            preload="metadata"
            className="mb-2 w-full max-h-72 rounded-xl border border-white/10 bg-black"
          />
        )}

        {mediaSrc && mediaKind === "audio" && (
          <div className="mb-2 rounded-xl bg-black/30 border border-white/10 p-2">
            <div className="text-[11px] opacity-80 mb-1 flex items-center gap-1.5">
              <span>🎙️</span>
              <span>Voice note</span>
            </div>
            <audio
              src={mediaSrc}
              controls
              className="w-56 sm:w-64 max-w-full h-9"
            />
          </div>
        )}

        {message.message && (
          <p className="text-sm sm:text-base whitespace-pre-wrap break-words leading-relaxed select-text">
            {message.message}
          </p>
        )}

        <div className="mt-2 flex items-center justify-between gap-3 text-[11px] opacity-75">
          <span>
            {new Date(message.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
            {message.edited ? " · edited" : ""}
            {message.expires_at ? " · ⏳" : ""}
          </span>

          {isOwn && showStatus && (
            <span>{message.seen ? "✓✓ Seen" : "✓ Sent"}</span>
          )}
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
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border active:scale-90 transition cursor-pointer ${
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
    </motion.div>
  );
}
