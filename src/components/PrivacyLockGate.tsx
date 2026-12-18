"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy } from "@/components/MotionPrimitives";
import VibeLogo from "@/components/VibeLogo";
import { vibrateTap } from "@/lib/haptics";

export const PRIVACY_PIN_KEY = "vibespace_privacy_pin";

export default function PrivacyLockGate() {
  const [locked, setLocked] = useState(false);
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [entry, setEntry] = useState("");
  const [shake, setShake] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const pin = localStorage.getItem(PRIVACY_PIN_KEY);
        if (pin && /^\d{4}$/.test(pin)) {
          setSavedPin(pin);
          setLocked(true);
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleDigit = (digit: string) => {
    if (!savedPin || entry.length >= 4) return;
    vibrateTap(8);
    const next = entry + digit;
    setEntry(next);

    if (next.length === 4) {
      if (next === savedPin) {
        vibrateTap(15);
        setLocked(false);
        setEntry("");
      } else {
        vibrateTap(30);
        setShake(true);
        setTimeout(() => {
          setShake(false);
          setEntry("");
        }, 420);
      }
    }
  };

  return (
    <AnimatePresence>
      {locked && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[190] bg-[#050508]/98 backdrop-blur-2xl flex flex-col items-center justify-center px-6 select-none"
        >
          <VibeLogo size={56} className="mb-4 shadow-xl shadow-purple-500/30" />
          <h2 className="text-xl font-black text-white mb-1">
            🔐 VibeSpace Locked
          </h2>
          <p className="text-xs text-white/50 mb-6">
            Enter your 4-digit privacy passcode
          </p>

          <motion.div
            animate={shake ? { x: [-8, 8, -6, 6, 0] } : { x: 0 }}
            transition={{ duration: 0.35 }}
            className="flex gap-3.5 mb-8"
          >
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-4 w-4 rounded-full border transition-all ${
                  idx < entry.length
                    ? "bg-gradient-to-r from-purple-400 to-pink-400 border-purple-300 scale-110"
                    : "border-white/25 bg-white/5"
                }`}
              />
            ))}
          </motion.div>

          <motion.div
            transition={springSnappy}
            className="grid grid-cols-3 gap-3 w-full max-w-[260px]"
          >
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="h-14 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-92 text-xl font-bold text-white transition cursor-pointer"
              >
                {d}
              </button>
            ))}
            <div />
            <button
              type="button"
              onClick={() => handleDigit("0")}
              className="h-14 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-92 text-xl font-bold text-white transition cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => {
                vibrateTap(6);
                setEntry((e) => e.slice(0, -1));
              }}
              className="h-14 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-92 text-sm font-semibold text-white/70 transition cursor-pointer"
            >
              ⌫
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
