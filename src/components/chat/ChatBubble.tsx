"use client";

import { motion } from "framer-motion";
import { easeOutExpo } from "@/components/MotionPrimitives";

type ReplyMessage = {
  id: number;
  message: string;
};

type Message = {
  id: number;
  sender_id: string;
  receiver_id: string;
  message: string;
  image_url: string | null;
  created_at: string;
  seen?: boolean;
  edited?: boolean;
  reply?: ReplyMessage | null;
};

type Props = {
  message: Message;
  isOwn: boolean;
  onReplyClick?: () => void;
};

export default function ChatBubble({
  message,
  isOwn,
  onReplyClick,
}: Props) {
  return (
    <motion.div
      id={`message-${message.id}`}
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.25, ease: easeOutExpo }}
      className={`mb-3 flex ${isOwn ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 shadow-lg ${
          isOwn
            ? "bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white rounded-br-sm"
            : "bg-white/10 border border-white/10 text-white rounded-bl-sm"
        }`}
      >
        {message.reply && (
          <button
            type="button"
            onClick={onReplyClick}
            className="mb-2.5 w-full rounded-xl border-l-4 border-purple-300 bg-black/25 px-3 py-2 text-left transition hover:bg-black/35 cursor-pointer"
          >
            <div className="text-[11px] font-semibold text-purple-200">
              ↩ Reply
            </div>
            <div className="truncate text-xs opacity-80">
              {message.reply.message || "📷 Photo"}
            </div>
          </button>
        )}

        {message.message && (
          <p className="text-sm sm:text-base whitespace-pre-wrap break-words leading-relaxed">
            {message.message}
          </p>
        )}

        {message.image_url && (
          <img
            src={message.image_url}
            alt="Chat attachment"
            className="mt-2.5 w-full max-h-72 rounded-xl object-cover border border-white/10"
          />
        )}

        <div className="mt-2 flex items-center justify-between gap-3 text-[11px] opacity-75">
          <span>
            {new Date(message.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
            {message.edited ? " · edited" : ""}
          </span>

          {isOwn && (
            <span>{message.seen ? "✓✓ Seen" : "✓ Sent"}</span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
