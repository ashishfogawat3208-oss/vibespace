"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy } from "@/components/MotionPrimitives";

type ReplyMessage = {
  id: number;
  message: string;
};

type Props = {
  onSend: (text: string, image: File | null) => Promise<void>;
  sending: boolean;
  replyingTo: ReplyMessage | null;
  onCancelReply: () => void;
};

export default function ChatInput({
  onSend,
  sending,
  replyingTo,
  onCancelReply,
}: Props) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!image) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(image);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  async function send() {
    if ((!text.trim() && !image) || sending) return;
    await onSend(text, image);
    setText("");
    setImage(null);
  }

  return (
    <div className="mt-3 space-y-2.5">
      <AnimatePresence>
        {replyingTo && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-2.5 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs text-purple-300 font-semibold">
                ↩ Replying
              </div>
              <div className="text-xs sm:text-sm text-white/80 truncate">
                {replyingTo.message || "📷 Photo"}
              </div>
            </div>

            <button
              type="button"
              onClick={onCancelReply}
              className="text-red-300 hover:text-red-200 text-sm cursor-pointer shrink-0"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewUrl && image && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-xl bg-white/10 border border-white/10 px-3 py-2 flex justify-between items-center gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={previewUrl}
                alt="selected"
                className="h-10 w-10 rounded-lg object-cover shrink-0"
              />
              <span className="truncate text-xs sm:text-sm text-white/85">
                {image.name}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setImage(null)}
              className="text-red-300 hover:text-red-200 text-sm cursor-pointer shrink-0"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2 sm:gap-3">
        <input
          id="chat-image"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              setImage(e.target.files[0]);
            }
          }}
        />

        <label
          htmlFor="chat-image"
          aria-label="Attach photo"
          className="cursor-pointer rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 px-3.5 sm:px-4 py-3 text-base transition shrink-0"
        >
          📷
        </label>

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={replyingTo ? "Write a reply..." : "Type a message..."}
          className="flex-1 min-w-0 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm sm:text-base placeholder:text-white/35 focus:border-purple-400/60 outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              send();
            }
          }}
        />

        <motion.button
          whileTap={{ scale: 0.94 }}
          transition={springSnappy}
          disabled={sending || (!text.trim() && !image)}
          onClick={send}
          className="rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 px-4 sm:px-6 py-3 text-sm font-bold hover:opacity-95 disabled:opacity-45 transition cursor-pointer shrink-0"
        >
          {sending ? "..." : "Send"}
        </motion.button>
      </div>
    </div>
  );
}
