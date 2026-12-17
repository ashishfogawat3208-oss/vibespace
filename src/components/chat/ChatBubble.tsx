"use client";

import { motion } from "framer-motion";
import { easeOutExpo } from "@/components/MotionPrimitives";
import { getChatTheme, type ChatTheme } from "@/lib/chatThemes";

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
  receiver_id: string;
  message: string;
  image_url: string | null;
  media_url?: string | null;
  media_type?: "image" | "video" | "audio" | null;
  created_at: string;
  seen?: boolean;
  seen_at?: string | null;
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
  onReplyClick?: () => void;
  onToggleReaction?: (emoji: string) => void;
};

export default function ChatBubble({
  message,
  isOwn,
  currentUserId,
  theme,
  onReplyClick,
  onToggleReaction,
}: Props) {
  const activeTheme = theme || getChatTheme();
  const mediaSrc = message.media_url || message.image_url;
  const mediaKind =
    message.media_type || (message.image_url ? "image" : null);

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
      transition={{ duration: 0.25, ease: easeOutExpo }}
      className={`flex flex-col ${isOwn ? "items-end" : "items-start"}`}
    >
      <div
        className={`max-w-full rounded-2xl px-4 py-3 shadow-lg ${
          isOwn
            ? `${activeTheme.ownBubble} rounded-br-sm`
            : `${activeTheme.otherBubble} rounded-bl-sm`
        }`}
      >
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
          <p className="text-sm sm:text-base whitespace-pre-wrap break-words leading-relaxed">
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
          </span>

          {isOwn && <span>{message.seen ? "✓✓ Seen" : "✓ Sent"}</span>}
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
