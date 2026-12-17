"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy } from "@/components/MotionPrimitives";
import { vibrateTap } from "@/lib/haptics";

const QUICK_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];
const MENU_WIDTH = 224;

type Props = {
  isOwn: boolean;
  canEdit: boolean;
  editMinutesLeft?: number;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy?: () => void;
  onEdit: () => void;
  onUnsend: () => void;
};

type MenuPosition = {
  top?: number;
  bottom?: number;
  left: number;
  openUp: boolean;
};

export default function MessageMenu({
  isOwn,
  canEdit,
  editMinutesLeft,
  onReact,
  onReply,
  onCopy,
  onEdit,
  onUnsend,
}: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<MenuPosition>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const close = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const closeOnResize = () => setOpen(false);

    document.addEventListener("pointerdown", close);
    window.addEventListener("resize", closeOnResize);

    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("resize", closeOnResize);
    };
  }, [open]);

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    vibrateTap(8);

    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const estimatedHeight = isOwn ? 195 : 110;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

      let left = isOwn ? rect.right - MENU_WIDTH : rect.left;
      left = Math.max(
        12,
        Math.min(left, window.innerWidth - MENU_WIDTH - 12)
      );

      if (openUp) {
        setCoords({
          bottom: window.innerHeight - rect.top + 8,
          left,
          openUp: true,
        });
      } else {
        setCoords({
          top: rect.bottom + 8,
          left,
          openUp: false,
        });
      }
    }

    setOpen((v) => !v);
  };

  const run = (fn: () => void) => {
    vibrateTap(8);
    setOpen(false);
    fn();
  };

  const menuPortal =
    mounted &&
    createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.92, y: coords.openUp ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: coords.openUp ? 6 : -6 }}
            transition={springSnappy}
            style={{
              position: "fixed",
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: MENU_WIDTH,
            }}
            className="overflow-hidden rounded-2xl border border-white/15 bg-zinc-900/95 shadow-2xl backdrop-blur-xl z-[9999] text-sm"
          >
            {/* Quick Emoji Reaction Bar */}
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/10 bg-white/5">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => run(() => onReact(emoji))}
                  className="h-7 w-7 rounded-full hover:bg-white/20 active:scale-90 flex items-center justify-center text-base transition cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => run(onReply)}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
            >
              <span>↩️</span>
              <span>Reply</span>
            </button>

            {onCopy && (
              <button
                type="button"
                onClick={() => run(onCopy)}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
              >
                <span>📋</span>
                <span>Copy text</span>
              </button>
            )}

            {isOwn && canEdit && (
              <button
                type="button"
                onClick={() => run(onEdit)}
                className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <span>✏️</span>
                  <span>Edit</span>
                </span>
                {editMinutesLeft ? (
                  <span className="text-[11px] text-purple-300">
                    {editMinutesLeft}m left
                  </span>
                ) : null}
              </button>
            )}

            {isOwn && (
              <button
                type="button"
                onClick={() => run(onUnsend)}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-red-400 hover:bg-red-500/20 transition cursor-pointer"
              >
                <span>🚫</span>
                <span>Unsend</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    );

  return (
    <div className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Message actions"
        aria-expanded={open}
        onClick={toggleMenu}
        className={`rounded-full h-8 w-8 flex items-center justify-center border active:scale-95 transition cursor-pointer text-xs ${
          open
            ? "bg-purple-500/40 border-purple-400/60 text-white"
            : "bg-black/45 border-white/15 text-white/80 hover:bg-white/20 hover:text-white"
        }`}
      >
        ⋯
      </button>
      {menuPortal}
    </div>
  );
}
