"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy } from "@/components/MotionPrimitives";

type Props = {
  isOwn: boolean;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export default function MessageMenu({
  isOwn,
  onReply,
  onEdit,
  onDelete,
}: Props) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={menuRef} className="relative inline-block">
      <button
        type="button"
        aria-label="Message actions"
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg h-7 w-7 flex items-center justify-center bg-black/35 text-white/75 hover:bg-white/15 hover:text-white transition cursor-pointer"
      >
        ⋮
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -4 }}
            transition={springSnappy}
            className={`absolute ${
              isOwn ? "right-0" : "left-0"
            } mt-1.5 w-44 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900/95 shadow-2xl backdrop-blur-xl z-50 text-sm`}
          >
            <button
              type="button"
              onClick={() => run(onReply)}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
            >
              <span>↩️</span>
              <span>Reply</span>
            </button>

            {isOwn && (
              <>
                <button
                  type="button"
                  onClick={() => run(onEdit)}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
                >
                  <span>✏️</span>
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => run(onDelete)}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-red-400 hover:bg-red-500/20 transition cursor-pointer"
                >
                  <span>🗑</span>
                  <span>Delete</span>
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
