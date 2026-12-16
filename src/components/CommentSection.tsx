"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { springSnappy } from "./MotionPrimitives";

type Props = {
  comments: string[];
  onAddComment: (comment: string) => void;
};

export default function CommentSection({ comments, onAddComment }: Props) {
  const [comment, setComment] = useState("");

  const submit = () => {
    const trimmed = comment.trim();
    if (!trimmed) return;
    onAddComment(trimmed);
    setComment("");
  };

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      {comments.length > 0 && (
        <div className="space-y-2 mb-3 max-h-56 overflow-y-auto pr-1">
          {comments.map((item, index) => (
            <motion.div
              key={`${index}-${item.slice(0, 12)}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white/5 border border-white/5 rounded-xl px-3.5 py-2.5 text-sm text-white/90"
            >
              {item}
            </motion.div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              submit();
            }
          }}
          placeholder="Write a comment..."
          className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-sm placeholder:text-white/35 focus:border-purple-400/60 outline-none"
        />

        <motion.button
          whileTap={{ scale: 0.95 }}
          transition={springSnappy}
          onClick={submit}
          className="bg-purple-500 hover:bg-purple-400 px-4 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer shrink-0"
        >
          Send
        </motion.button>
      </div>
    </div>
  );
}
