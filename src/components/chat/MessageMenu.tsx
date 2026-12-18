"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy } from "@/components/MotionPrimitives";
import { vibrateTap } from "@/lib/haptics";

const QUICK_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];
const MENU_WIDTH = 228;

export type MenuOpenTrigger = {
  seq: number;
  rect: DOMRect;
};

type Props = {
  isOwn: boolean;
  canEdit: boolean;
  editMinutesLeft?: number;
  hideTriggerButton?: boolean;
  openTrigger?: MenuOpenTrigger | null;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onForward?: () => void;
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
  hideTriggerButton = false,
  openTrigger,
  onReact,
  onReply,
  onForward,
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
  const lastSeqRef = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const positionFromRect = useCallback(
    (rect: DOMRect) => {
      const estimatedHeight = isOwn ? 245 : 155;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

      let left = isOwn ? rect.right - MENU_WIDTH : rect.left;
      left = Math.max(12, Math.min(left, window.innerWidth - MENU_WIDTH - 12));

      if (openUp) {
        setCoords({
          bottom: window.innerHeight - rect.top + 8,
          left,
          openUp: true,
        });
      } else {
        setCoords({
          top: Math.min(
            rect.bottom + 8,
            window.innerHeight - estimatedHeight - 12
          ),
          left,
          openUp: false,
        });
      }
    },
    [isOwn]
  );

  useEffect(() => {
    if (!openTrigger || openTrigger.seq === lastSeqRef.current) return;
    lastSeqRef.current = openTrigger.seq;
    const t = setTimeout(() => {
      positionFromRect(openTrigger.rect);
      setOpen(true);
    }, 0);
    return () => clearTimeout(t);
  }, [openTrigger, positionFromRect]);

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
      positionFromRect(buttonRef.current.getBoundingClientRect());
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
              zIndex: 9999,
            }}
            onClick={(e) => e.stopPropagation()}
            className="rounded-2xl border border-white/15 bg-zinc-950/95 backdrop-blur-xl shadow-2xl overflow-hidden"
          >
            {/* Quick Emoji Reaction Bar */}
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/10 bg-white/[0.04]">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => run(() => onReact(emoji))}
                  className="text-lg hover:scale-125 active:scale-95 transition p-1 rounded-full hover:bg-white/10 cursor-pointer"
                  aria-label={`React with ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            <div className="py-1 text-sm">
              <button
                type="button"
                onClick={() => run(onReply)}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
              >
                <span>↩️</span>
                <span>Reply</span>
              </button>

              {onForward && (
                <button
                  type="button"
                  onClick={() => run(onForward)}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
                >
                  <span>📤</span>
                  <span>Forward</span>
                </button>
              )}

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

              {canEdit && (
                <button
                  type="button"
                  onClick={() => run(onEdit)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-white/10 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span>✏️</span>
                    <span>Edit</span>
                  </span>
                  {typeof editMinutesLeft === "number" && (
                    <span className="text-[11px] text-white/45">
                      {editMinutesLeft}m left
                    </span>
                  )}
                </button>
              )}

              {isOwn && (
                <button
                  type="button"
                  onClick={() => run(onUnsend)}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-red-400 hover:bg-red-500/15 transition cursor-pointer"
                >
                  <span>🗑️</span>
                  <span>Unsend</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    );

  if (hideTriggerButton) {
    return <>{menuPortal}</>;
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Message actions"
        aria-expanded={open}
        onClick={toggleMenu}
        className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center text-sm transition cursor-pointer shrink-0 select-none"
      >
        •••
      </button>

      {menuPortal}
    </>
  );
}
