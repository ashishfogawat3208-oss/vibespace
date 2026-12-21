"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Copy,
  Forward,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Reply,
  Trash2,
} from "lucide-react";
import { springSnappy } from "@/components/MotionPrimitives";
import { vibrateTap } from "@/lib/haptics";

const QUICK_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];
const MENU_WIDTH = 240;
const MENU_HEIGHT_OWN = 315;
const MENU_HEIGHT_OTHER = 190;

export type MenuOpenTrigger = {
  seq: number;
  rect: DOMRect;
};

type Props = {
  isOwn: boolean;
  canEdit: boolean;
  hasText?: boolean;
  isPinned?: boolean;
  editMinutesLeft?: number;
  hideTriggerButton?: boolean;
  openTrigger?: MenuOpenTrigger | null;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onForward?: () => void;
  onPin?: () => void;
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
  hasText = false,
  isPinned = false,
  editMinutesLeft,
  hideTriggerButton = false,
  openTrigger,
  onReact,
  onReply,
  onForward,
  onPin,
  onCopy,
  onEdit,
  onUnsend,
}: Props) {
  const [open, setOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState(false);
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
      const estimatedHeight = isOwn ? MENU_HEIGHT_OWN : MENU_HEIGHT_OTHER;
      const bottomSafeMargin = 88;
      const spaceBelow = window.innerHeight - rect.bottom - bottomSafeMargin;
      const openUp =
        spaceBelow < estimatedHeight && rect.top > estimatedHeight + 24;

      let left = isOwn ? rect.right - MENU_WIDTH : rect.left;
      left = Math.max(12, Math.min(left, window.innerWidth - MENU_WIDTH - 12));

      if (openUp) {
        const bottomPos = Math.min(
          window.innerHeight - rect.top + 8,
          window.innerHeight - 24
        );
        setCoords({
          bottom: Math.max(bottomSafeMargin, bottomPos),
          left,
          openUp: true,
        });
      } else {
        const maxTop = Math.max(
          16,
          window.innerHeight - estimatedHeight - bottomSafeMargin
        );
        setCoords({
          top: Math.max(16, Math.min(rect.bottom + 8, maxTop)),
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
      if (hideTriggerButton || window.innerWidth < 640) {
        setSheetMode(true);
      } else {
        setSheetMode(false);
        positionFromRect(openTrigger.rect);
      }
      setOpen(true);
    }, 0);
    return () => clearTimeout(t);
  }, [hideTriggerButton, openTrigger, positionFromRect]);

  useEffect(() => {
    if (!open || sheetMode) return;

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
  }, [open, sheetMode]);

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    vibrateTap(8);

    if (!open && buttonRef.current) {
      setSheetMode(false);
      positionFromRect(buttonRef.current.getBoundingClientRect());
    }

    setOpen((v) => !v);
  };

  const run = (fn: () => void) => {
    vibrateTap(8);
    setOpen(false);
    fn();
  };

  const menuContent = (
    <>
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/10 bg-white/[0.04]">
        {QUICK_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => run(() => onReact(emoji))}
            className="text-xl sm:text-lg hover:scale-125 active:scale-95 transition p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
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
          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/10 active:bg-white/15 transition cursor-pointer"
        >
          <Reply className="h-4 w-4 text-white/70" />
          <span>Reply</span>
        </button>

        {onForward && (
          <button
            type="button"
            onClick={() => run(onForward)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/10 active:bg-white/15 transition cursor-pointer"
          >
            <Forward className="h-4 w-4 text-white/70" />
            <span>Forward</span>
          </button>
        )}

        {onPin && (
          <button
            type="button"
            onClick={() => run(onPin)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/10 active:bg-white/15 transition cursor-pointer"
          >
            {isPinned ? (
              <PinOff className="h-4 w-4 text-purple-300" />
            ) : (
              <Pin className="h-4 w-4 text-purple-300" />
            )}
            <span>{isPinned ? "Unpin message" : "Pin in chat"}</span>
          </button>
        )}

        {onCopy && (
          <button
            type="button"
            onClick={() => run(onCopy)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/10 active:bg-white/15 transition cursor-pointer"
          >
            <Copy className="h-4 w-4 text-white/70" />
            <span>Copy text</span>
          </button>
        )}

        {isOwn && (canEdit || hasText) && (
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              if (canEdit) run(onEdit);
            }}
            className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition ${
              canEdit
                ? "hover:bg-white/10 active:bg-white/15 cursor-pointer"
                : "opacity-45 cursor-not-allowed"
            }`}
          >
            <span className="flex items-center gap-3">
              <Pencil className="h-4 w-4 text-amber-300" />
              <span>Edit message</span>
            </span>
            <span className="text-[11px] text-white/50">
              {canEdit && typeof editMinutesLeft === "number"
                ? `${editMinutesLeft}m left`
                : "15m expired"}
            </span>
          </button>
        )}

        {isOwn && (
          <button
            type="button"
            onClick={() => run(onUnsend)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-red-400 hover:bg-red-500/15 active:bg-red-500/20 transition cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            <span>Unsend message</span>
          </button>
        )}
      </div>
    </>
  );

  const menuPortal =
    mounted &&
    createPortal(
      <AnimatePresence>
        {open &&
          (sheetMode ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[9999] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
            >
              <motion.div
                ref={menuRef}
                initial={{ y: 28, scale: 0.96, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                exit={{ y: 28, scale: 0.96, opacity: 0 }}
                transition={springSnappy}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xs rounded-3xl border border-white/15 bg-zinc-950/95 backdrop-blur-xl shadow-2xl overflow-hidden max-h-[80dvh] overflow-y-auto"
              >
                {menuContent}
              </motion.div>
            </motion.div>
          ) : (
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
                maxHeight: "75dvh",
                overflowY: "auto",
                zIndex: 9999,
              }}
              onClick={(e) => e.stopPropagation()}
              className="rounded-2xl border border-white/15 bg-zinc-950/95 backdrop-blur-xl shadow-2xl"
            >
              {menuContent}
            </motion.div>
          ))}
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
        className="h-8 w-8 rounded-full bg-white/[0.08] hover:bg-white/15 text-white/75 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0 select-none"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {menuPortal}
    </>
  );
}
