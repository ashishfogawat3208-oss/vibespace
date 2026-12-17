"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  CHAT_PATTERNS,
  CHAT_THEMES,
  getChatTheme,
  type ChatPattern,
} from "@/lib/chatThemes";
import { springSnappy } from "@/components/MotionPrimitives";

type Props = {
  open: boolean;
  activeThemeId: string;
  activePattern: ChatPattern;
  saving?: boolean;
  onSelectTheme: (themeId: string) => void;
  onSelectPattern: (pattern: ChatPattern) => void;
  onClose: () => void;
};

export default function ChatThemeModal({
  open,
  activeThemeId,
  activePattern,
  saving = false,
  onSelectTheme,
  onSelectPattern,
  onClose,
}: Props) {
  const activeTheme = getChatTheme(activeThemeId);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={springSnappy}
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[88dvh] overflow-y-auto shadow-2xl border border-white/15"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-black flex items-center gap-2">
                  <span>🎨</span>
                  <span>Chat Theme</span>
                </h2>
                <p className="text-xs text-white/55">
                  Shared live with everyone in this conversation
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/10 hover:bg-white/20 px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>

            {/* Live Mini Preview */}
            <div
              style={{ background: activeTheme.windowGradient }}
              className={`rounded-2xl border border-white/10 p-4 mb-5 space-y-2.5 overflow-hidden ${
                activePattern === "dots"
                  ? "chat-pattern-dots"
                  : activePattern === "grid"
                  ? "chat-pattern-grid"
                  : ""
              }`}
            >
              <div className="flex justify-start">
                <div
                  className={`rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs max-w-[75%] ${activeTheme.otherBubble}`}
                >
                  Hey! How does this vibe look? ✨
                </div>
              </div>
              <div className="flex justify-end">
                <div
                  className={`rounded-2xl rounded-br-sm px-3.5 py-2 text-xs max-w-[75%] shadow-md ${activeTheme.ownBubble}`}
                >
                  {activeTheme.emoji} {activeTheme.name} looks clean!
                </div>
              </div>
            </div>

            {/* Wallpaper Pattern Selector */}
            <div className="mb-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/45 mb-2">
                Wallpaper Pattern
              </div>
              <div className="grid grid-cols-4 gap-2">
                {CHAT_PATTERNS.map((p) => {
                  const selected = activePattern === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={saving}
                      onClick={() => onSelectPattern(p.id)}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-medium flex flex-col items-center gap-1 active:scale-95 transition cursor-pointer ${
                        selected
                          ? "bg-purple-500/25 border-purple-400/60 text-white"
                          : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                      }`}
                    >
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Theme Swatches Grid */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-white/45 mb-2.5">
                Color Themes
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CHAT_THEMES.map((theme) => {
                  const selected = activeThemeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={saving}
                      onClick={() => onSelectTheme(theme.id)}
                      className={`flex items-center gap-3 rounded-2xl border p-3 text-left active:scale-[0.98] transition cursor-pointer ${
                        selected
                          ? "bg-white/12 border-purple-400/60 shadow-lg shadow-purple-950/30"
                          : "bg-white/[0.04] border-white/10 hover:bg-white/[0.08]"
                      }`}
                    >
                      <span
                        className={`h-10 w-10 rounded-xl bg-gradient-to-br ${theme.swatchGradient} flex items-center justify-center text-base shrink-0 shadow-md`}
                      >
                        {theme.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate flex items-center justify-between gap-2">
                          <span>{theme.name}</span>
                          {selected && (
                            <span className="text-xs text-purple-300">✓</span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/50 truncate">
                          {theme.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
