"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Delete, Lock, ShieldCheck, Unlock } from "lucide-react";
import { springSnappy } from "@/components/MotionPrimitives";
import VibeLogo from "@/components/VibeLogo";
import {
  vibrateError,
  vibrateSelection,
  vibrateSuccess,
  vibrateTap,
} from "@/lib/haptics";

export const PRIVACY_PIN_KEY = "vibespace_privacy_pin";
export const PRIVACY_AUTOLOCK_KEY = "vibespace_privacy_autolock";

export default function PrivacyLockGate() {
  const [locked, setLocked] = useState(false);
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [entry, setEntry] = useState("");
  const [shake, setShake] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const lockedRef = useRef(false);
  const wasHiddenRef = useRef(false);

  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const pin = localStorage.getItem(PRIVACY_PIN_KEY);
        if (pin && /^\d{4}$/.test(pin)) {
          setSavedPin(pin);
          setEntry("");
          setShake(false);
          setUnlocking(false);
          setLocked(true);
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wasHiddenRef.current = true;
        return;
      }
      if (document.visibilityState === "visible" && wasHiddenRef.current) {
        wasHiddenRef.current = false;
        try {
          const pin = localStorage.getItem(PRIVACY_PIN_KEY);
          const autoLock = localStorage.getItem(PRIVACY_AUTOLOCK_KEY) === "1";
          if (pin && /^\d{4}$/.test(pin) && autoLock && !lockedRef.current) {
            setSavedPin(pin);
            setUnlocking(false);
            setShake(false);
            setEntry("");
            setLocked(true);
          }
        } catch {
          // Ignore storage errors
        }
      }
    };

    const onLockNow = () => {
      try {
        const pin = localStorage.getItem(PRIVACY_PIN_KEY);
        if (pin && /^\d{4}$/.test(pin)) {
          setSavedPin(pin);
          setUnlocking(false);
          setShake(false);
          setEntry("");
          setLocked(true);
        }
      } catch {
        // Ignore storage errors
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("vibespace:lock-now", onLockNow);

    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("vibespace:lock-now", onLockNow);
    };
  }, []);

  const handleDigit = useCallback(
    (digit: string) => {
      if (!savedPin || entry.length >= 4 || unlocking || shake) return;
      vibrateSelection();
      const next = entry + digit;
      setEntry(next);

      if (next.length === 4) {
        if (next === savedPin) {
          vibrateSuccess();
          setUnlocking(true);
          setTimeout(() => {
            lockedRef.current = false;
            setLocked(false);
            setUnlocking(false);
            setEntry("");
          }, 260);
        } else {
          vibrateError();
          setShake(true);
          setTimeout(() => {
            setShake(false);
            setEntry("");
          }, 420);
        }
      }
    },
    [entry, savedPin, shake, unlocking]
  );

  const handleBackspace = useCallback(() => {
    if (unlocking || shake || entry.length === 0) return;
    vibrateTap(6);
    setEntry((e) => e.slice(0, -1));
  }, [entry.length, shake, unlocking]);

  useEffect(() => {
    if (!locked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBackspace, handleDigit, locked]);

  return (
    <AnimatePresence>
      {locked && (
        <motion.div
          initial={{ opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[190] bg-[#050508]/[0.98] backdrop-blur-2xl flex flex-col items-center justify-center px-6 select-none touch-manipulation"
        >
          <div className="relative flex flex-col items-center mb-5">
            <motion.div
              animate={
                unlocking
                  ? { scale: 1.35, opacity: 0.75 }
                  : shake
                  ? { scale: 1.1, opacity: 0.65 }
                  : { scale: [0.95, 1.12, 0.95], opacity: [0.3, 0.55, 0.3] }
              }
              transition={
                unlocking || shake
                  ? { duration: 0.22 }
                  : { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
              }
              className={`absolute -inset-4 rounded-full blur-2xl ${
                unlocking
                  ? "bg-emerald-500/45"
                  : shake
                  ? "bg-red-500/45"
                  : "bg-purple-500/40"
              }`}
            />

            <div className="relative flex flex-col items-center gap-3">
              <VibeLogo size={54} className="shadow-xl shadow-purple-500/30" />
              <motion.div
                key={unlocking ? "unlocked" : shake ? "error" : "locked"}
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={springSnappy}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wide ${
                  unlocking
                    ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-200"
                    : shake
                    ? "bg-red-500/20 border-red-400/45 text-red-200"
                    : "bg-purple-500/15 border-purple-400/35 text-purple-200"
                }`}
              >
                {unlocking ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    <span>Vault Unlocked</span>
                  </>
                ) : shake ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Wrong Passcode</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Privacy Lock</span>
                  </>
                )}
              </motion.div>
            </div>
          </div>

          <h2 className="text-xl font-black text-white mb-1 tracking-tight">
            {unlocking ? "Welcome back" : "VibeSpace Locked"}
          </h2>
          <p className="text-xs text-white/55 mb-7">
            {shake
              ? "Try your 4-digit passcode again"
              : "Enter your 4-digit privacy passcode"}
          </p>

          <motion.div
            animate={
              shake
                ? { x: [-12, 12, -9, 9, -5, 5, 0] }
                : unlocking
                ? { scale: [1, 1.12, 1] }
                : { x: 0 }
            }
            transition={{ duration: 0.34 }}
            className="flex gap-4 mb-8"
          >
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < entry.length;
              return (
                <motion.div
                  key={idx}
                  initial={false}
                  animate={
                    unlocking
                      ? { scale: 1.22 }
                      : filled
                      ? { scale: [1, 1.3, 1.15] }
                      : { scale: 1 }
                  }
                  transition={springSnappy}
                  className={`h-4 w-4 rounded-full border transition-colors duration-150 ${
                    unlocking
                      ? "bg-emerald-400 border-emerald-200 shadow-[0_0_14px_rgba(52,211,153,0.7)]"
                      : shake && filled
                      ? "bg-red-500 border-red-300 shadow-[0_0_14px_rgba(239,68,68,0.65)]"
                      : filled
                      ? "bg-gradient-to-r from-purple-400 to-pink-400 border-purple-200 shadow-[0_0_12px_rgba(192,132,252,0.55)]"
                      : "border-white/25 bg-white/5"
                  }`}
                />
              );
            })}
          </motion.div>

          <div className="grid grid-cols-3 gap-3.5 w-full max-w-[264px]">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <motion.button
                key={d}
                type="button"
                whileTap={{ scale: 0.88 }}
                transition={{ duration: 0.08 }}
                onClick={() => handleDigit(d)}
                className="h-14 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] active:bg-purple-500/30 border border-white/10 active:border-purple-400/50 text-xl font-bold text-white transition-colors cursor-pointer"
              >
                {d}
              </motion.button>
            ))}
            <div />
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={{ duration: 0.08 }}
              onClick={() => handleDigit("0")}
              className="h-14 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] active:bg-purple-500/30 border border-white/10 active:border-purple-400/50 text-xl font-bold text-white transition-colors cursor-pointer"
            >
              0
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={{ duration: 0.08 }}
              onClick={handleBackspace}
              aria-label="Delete digit"
              className="h-14 rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
            >
              <Delete className="h-5 w-5" />
            </motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
