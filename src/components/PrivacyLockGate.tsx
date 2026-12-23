"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Delete, Lock, LogOut, ShieldCheck, Unlock } from "lucide-react";
import VibeLogo from "@/components/VibeLogo";
import { supabase } from "@/lib/supabase";
import {
  vibrateError,
  vibrateSelection,
  vibrateSuccess,
  vibrateTap,
} from "@/lib/haptics";

export const PRIVACY_PIN_KEY = "vibespace_privacy_pin";
export const PRIVACY_AUTOLOCK_KEY = "vibespace_privacy_autolock";
export const PRIVACY_CURTAIN_KEY = "vibespace_privacy_curtain";
export const PRIVACY_SCREEN_SECURE_KEY = "vibespace_screen_secure";

declare global {
  interface Window {
    VibeNativePrivacy?: {
      setScreenSecure?: (enabled: boolean) => void;
      isScreenSecure?: () => boolean;
    };
  }
}

export default function PrivacyLockGate() {
  const [locked, setLocked] = useState(false);
  const [curtain, setCurtain] = useState(false);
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
        const screenSecure = localStorage.getItem(PRIVACY_SCREEN_SECURE_KEY) === "1";
        window.VibeNativePrivacy?.setScreenSecure?.(screenSecure);
      } catch {
        // Ignore storage errors
      }
    }, 0);

    const onVisibilityChange = () => {
      let useCurtain = false;
      try {
        useCurtain = localStorage.getItem(PRIVACY_CURTAIN_KEY) === "1";
      } catch {
        useCurtain = false;
      }

      if (document.visibilityState === "hidden") {
        wasHiddenRef.current = true;
        if (useCurtain) setCurtain(true);
        return;
      }

      if (document.visibilityState === "visible") {
        setCurtain(false);
        if (wasHiddenRef.current) {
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
          }, 180);
        } else {
          vibrateError();
          setShake(true);
          setTimeout(() => {
            setShake(false);
            setEntry("");
          }, 360);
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

  if (curtain && !locked) {
    return (
      <div className="fixed inset-0 z-[185] bg-[#060911] flex flex-col items-center justify-center gap-3 select-none">
        <VibeLogo size={56} />
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200">
          <ShieldCheck className="h-4 w-4 text-sky-300" />
          <span>VibeSpace Privacy Shield</span>
        </div>
      </div>
    );
  }

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-[190] bg-[#060911] flex flex-col items-center justify-center px-6 select-none touch-manipulation">
      <div className="relative flex flex-col items-center mb-5">
        <div
          aria-hidden="true"
          className="absolute -inset-8 rounded-full pointer-events-none"
          style={{
            background: unlocking
              ? "radial-gradient(circle, rgba(52,211,153,0.28) 0%, transparent 70%)"
              : shake
              ? "radial-gradient(circle, rgba(239,68,68,0.28) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(56,189,248,0.22) 0%, transparent 70%)",
          }}
        />

        <div className="relative flex flex-col items-center gap-3">
          <VibeLogo size={54} />
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wide transition-colors ${
              unlocking
                ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-200"
                : shake
                ? "bg-red-500/20 border-red-400/45 text-red-200"
                : "liquid-pill text-sky-100"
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
          </div>
        </div>
      </div>

      <h2 className="text-xl font-black text-white mb-1 tracking-tight">
        {unlocking ? "Welcome back" : "VibeSpace Locked"}
      </h2>
      <p className="text-xs text-white/55 mb-7">
        {shake ? "Try your 4-digit passcode again" : "Enter your 4-digit privacy passcode"}
      </p>

      <div
        className={`flex gap-4 mb-8 transition-transform duration-150 ${
          shake ? "translate-x-2" : ""
        }`}
      >
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < entry.length;
          return (
            <div
              key={idx}
              className={`h-4 w-4 rounded-full border transition-all duration-100 ${
                unlocking
                  ? "bg-emerald-400 border-emerald-200 scale-110"
                  : shake && filled
                  ? "bg-red-500 border-red-300"
                  : filled
                  ? "bg-sky-400 border-sky-200 scale-110"
                  : "border-white/25 bg-white/5"
              }`}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDigit(d)}
            className="h-14 rounded-2xl bg-white/[0.07] hover:bg-white/[0.14] active:scale-90 active:bg-sky-500/25 border border-white/10 text-xl font-bold text-white transition cursor-pointer"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          title="Sign out to reset PIN"
          onClick={async () => {
            vibrateTap(10);
            try {
              localStorage.removeItem(PRIVACY_PIN_KEY);
              localStorage.removeItem(PRIVACY_AUTOLOCK_KEY);
            } catch {}
            await supabase.auth.signOut();
            lockedRef.current = false;
            setLocked(false);
          }}
          className="h-14 rounded-2xl bg-white/[0.03] hover:bg-red-500/15 border border-white/10 flex items-center justify-center text-white/50 hover:text-red-200 active:scale-90 transition cursor-pointer"
          aria-label="Sign out to reset PIN"
        >
          <LogOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => handleDigit("0")}
          className="h-14 rounded-2xl bg-white/[0.07] hover:bg-white/[0.14] active:scale-90 active:bg-sky-500/25 border border-white/10 text-xl font-bold text-white transition cursor-pointer"
        >
          0
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          aria-label="Delete digit"
          className="h-14 rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-90 border border-white/10 flex items-center justify-center text-white/75 hover:text-white transition cursor-pointer"
        >
          <Delete className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
