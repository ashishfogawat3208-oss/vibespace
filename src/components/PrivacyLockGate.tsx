"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Delete, KeyRound, Lock, LogOut, ShieldCheck, Unlock } from "lucide-react";
import VibeLogo from "@/components/VibeLogo";
import { supabase } from "@/lib/supabase";
import {
  MAX_PIN_ATTEMPTS,
  PRIVACY_AUTOLOCK_KEY,
  PRIVACY_CURTAIN_KEY,
  PRIVACY_PIN_ATTEMPTS_KEY,
  PRIVACY_PIN_KEY,
  PRIVACY_SEC_ANSWER_KEY,
  PRIVACY_SEC_QUESTION_KEY,
  hashSecurityAnswer,
  setNativePrivacyCurtain,
} from "@/lib/privacySecurity";
import {
  vibrateError,
  vibrateSelection,
  vibrateSuccess,
  vibrateTap,
} from "@/lib/haptics";

export {
  PRIVACY_PIN_KEY,
  PRIVACY_AUTOLOCK_KEY,
  PRIVACY_CURTAIN_KEY,
  PRIVACY_SEC_QUESTION_KEY,
  PRIVACY_SEC_ANSWER_KEY,
  PRIVACY_PIN_ATTEMPTS_KEY,
  MAX_PIN_ATTEMPTS,
};

declare global {
  interface Window {
    VibeNativePrivacy?: {
      setScreenSecure?: (enabled: boolean) => void;
      isScreenSecure?: () => boolean;
      setPrivacyCurtain?: (enabled: boolean) => void;
      isPrivacyCurtain?: () => boolean;
    };
  }
}

export default function PrivacyLockGate() {
  const [locked, setLocked] = useState(false);
  const [curtain, setCurtain] = useState(false);
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [savedQuestion, setSavedQuestion] = useState<string | null>(null);
  const [savedAnswerHash, setSavedAnswerHash] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [entry, setEntry] = useState("");
  const [shake, setShake] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  // Security Question Recovery state (after 5 wrong attempts)
  const [recoveryAnswer, setRecoveryAnswer] = useState("");
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [verifyingRecovery, setVerifyingRecovery] = useState(false);
  const [resetToast, setResetToast] = useState(false);

  const lockedRef = useRef(false);
  const wasHiddenRef = useRef(false);

  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  const hydrateLockState = useCallback(() => {
    try {
      const pin = localStorage.getItem(PRIVACY_PIN_KEY);
      if (pin && /^\d{4}$/.test(pin)) {
        const storedAttempts = Number(
          localStorage.getItem(PRIVACY_PIN_ATTEMPTS_KEY) || "0"
        );
        setSavedPin(pin);
        setSavedQuestion(localStorage.getItem(PRIVACY_SEC_QUESTION_KEY));
        setSavedAnswerHash(localStorage.getItem(PRIVACY_SEC_ANSWER_KEY));
        setAttempts(Number.isFinite(storedAttempts) ? storedAttempts : 0);
        setEntry("");
        setShake(false);
        setUnlocking(false);
        setRecoveryAnswer("");
        setRecoveryError(null);
        setLocked(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      hydrateLockState();
      try {
        const useCurtain = localStorage.getItem(PRIVACY_CURTAIN_KEY) === "1";
        setNativePrivacyCurtain(useCurtain);
      } catch {
        setNativePrivacyCurtain(false);
      }
    }, 0);

    const isCurtainEnabled = () => {
      try {
        return localStorage.getItem(PRIVACY_CURTAIN_KEY) === "1";
      } catch {
        return false;
      }
    };

    const showCurtain = () => {
      wasHiddenRef.current = true;
      if (isCurtainEnabled()) setCurtain(true);
    };

    const hideCurtainAndMaybeRelock = () => {
      setCurtain(false);
      if (!wasHiddenRef.current) return;
      wasHiddenRef.current = false;
      try {
        const pin = localStorage.getItem(PRIVACY_PIN_KEY);
        const autoLock = localStorage.getItem(PRIVACY_AUTOLOCK_KEY) === "1";
        if (pin && /^\d{4}$/.test(pin) && autoLock && !lockedRef.current) {
          hydrateLockState();
        }
      } catch {
        // Ignore storage errors
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        showCurtain();
      } else if (document.visibilityState === "visible") {
        hideCurtainAndMaybeRelock();
      }
    };

    const onBlur = () => {
      if (isCurtainEnabled()) setCurtain(true);
    };

    const onFocus = () => {
      if (document.visibilityState === "visible") {
        hideCurtainAndMaybeRelock();
      }
    };

    const onPageHide = () => showCurtain();
    const onPageShow = () => hideCurtainAndMaybeRelock();

    const onLockNow = () => {
      hydrateLockState();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("vibespace:lock-now", onLockNow);

    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("vibespace:lock-now", onLockNow);
    };
  }, [hydrateLockState]);

  const inRecoveryMode = locked && attempts >= MAX_PIN_ATTEMPTS;

  const handleDigit = useCallback(
    (digit: string) => {
      if (!savedPin || inRecoveryMode || entry.length >= 4 || unlocking || shake) {
        return;
      }
      vibrateSelection();
      const next = entry + digit;
      setEntry(next);

      if (next.length === 4) {
        if (next === savedPin) {
          vibrateSuccess();
          try {
            localStorage.setItem(PRIVACY_PIN_ATTEMPTS_KEY, "0");
          } catch {}
          setAttempts(0);
          setUnlocking(true);
          setTimeout(() => {
            lockedRef.current = false;
            setLocked(false);
            setUnlocking(false);
            setEntry("");
          }, 160);
        } else {
          vibrateError();
          const nextAttempts = attempts + 1;
          try {
            localStorage.setItem(PRIVACY_PIN_ATTEMPTS_KEY, String(nextAttempts));
          } catch {}
          setShake(true);
          setTimeout(() => {
            setShake(false);
            setEntry("");
            setAttempts(nextAttempts);
          }, 320);
        }
      }
    },
    [attempts, entry, inRecoveryMode, savedPin, shake, unlocking]
  );

  const handleBackspace = useCallback(() => {
    if (unlocking || shake || inRecoveryMode || entry.length === 0) return;
    vibrateTap(6);
    setEntry((e) => e.slice(0, -1));
  }, [entry.length, inRecoveryMode, shake, unlocking]);

  useEffect(() => {
    if (!locked || inRecoveryMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBackspace, handleDigit, inRecoveryMode, locked]);

  const verifySecurityAnswer = async () => {
    if (!recoveryAnswer.trim() || verifyingRecovery) return;
    if (!savedAnswerHash) {
      setRecoveryError("No security question was saved for this PIN. Please sign out to reset.");
      return;
    }

    setVerifyingRecovery(true);
    setRecoveryError(null);
    const candidateHash = await hashSecurityAnswer(recoveryAnswer);

    if (candidateHash === savedAnswerHash) {
      vibrateSuccess();
      try {
        localStorage.removeItem(PRIVACY_PIN_KEY);
        localStorage.removeItem(PRIVACY_AUTOLOCK_KEY);
        localStorage.removeItem(PRIVACY_SEC_QUESTION_KEY);
        localStorage.removeItem(PRIVACY_SEC_ANSWER_KEY);
        localStorage.setItem(PRIVACY_PIN_ATTEMPTS_KEY, "0");
      } catch {}
      setAttempts(0);
      setRecoveryAnswer("");
      lockedRef.current = false;
      setLocked(false);
      setResetToast(true);
      setTimeout(() => setResetToast(false), 3200);
    } else {
      vibrateError();
      setRecoveryError("Incorrect answer. Please try again.");
    }
    setVerifyingRecovery(false);
  };

  const signOutAndReset = async () => {
    vibrateTap(10);
    try {
      localStorage.removeItem(PRIVACY_PIN_KEY);
      localStorage.removeItem(PRIVACY_AUTOLOCK_KEY);
      localStorage.removeItem(PRIVACY_SEC_QUESTION_KEY);
      localStorage.removeItem(PRIVACY_SEC_ANSWER_KEY);
      localStorage.setItem(PRIVACY_PIN_ATTEMPTS_KEY, "0");
    } catch {}
    await supabase.auth.signOut();
    lockedRef.current = false;
    setAttempts(0);
    setLocked(false);
  };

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

  if (!locked) {
    return resetToast ? (
      <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[195] rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-2 text-xs font-semibold text-emerald-100 shadow-xl">
        App Lock PIN reset — set a new PIN anytime in Privacy &amp; Security
      </div>
    ) : null;
  }

  const remaining = Math.max(0, MAX_PIN_ATTEMPTS - attempts);

  return (
    <div className="fixed inset-0 z-[190] bg-[#060911] flex flex-col items-center justify-center px-6 select-none touch-manipulation">
      <div className="relative flex flex-col items-center mb-5">
        <div
          aria-hidden="true"
          className="absolute -inset-8 rounded-full pointer-events-none"
          style={{
            background: unlocking
              ? "radial-gradient(circle, rgba(52,211,153,0.26) 0%, transparent 70%)"
              : shake || inRecoveryMode
              ? "radial-gradient(circle, rgba(245,158,11,0.24) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(56,189,248,0.2) 0%, transparent 70%)",
          }}
        />

        <div className="relative flex flex-col items-center gap-3">
          <VibeLogo size={54} />
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wide transition-colors ${
              unlocking
                ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-200"
                : inRecoveryMode
                ? "bg-amber-500/20 border-amber-400/45 text-amber-200"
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
            ) : inRecoveryMode ? (
              <>
                <KeyRound className="h-3.5 w-3.5" />
                <span>Security Recovery</span>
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

      {inRecoveryMode ? (
        <div className="w-full max-w-xs space-y-4 text-center">
          <div>
            <h2 className="text-xl font-black text-white mb-1 tracking-tight">
              PIN Locked (5 Wrong Attempts)
            </h2>
            <p className="text-xs text-white/55">
              Answer your security question to unlock and reset your PIN.
            </p>
          </div>

          {savedQuestion && savedAnswerHash ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verifySecurityAnswer();
              }}
              className="space-y-3 text-left"
            >
              <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300 mb-1">
                  Security Question
                </div>
                <p className="text-sm font-semibold text-white">{savedQuestion}</p>
              </div>

              <input
                type="text"
                autoComplete="off"
                value={recoveryAnswer}
                onChange={(e) => {
                  setRecoveryAnswer(e.target.value);
                  setRecoveryError(null);
                }}
                placeholder="Enter your answer..."
                className="w-full rounded-2xl bg-black/50 border border-white/15 px-4 py-3 text-sm text-white placeholder:text-white/40 outline-none focus:border-sky-400/60"
              />

              {recoveryError && (
                <p className="text-xs text-red-300 text-center">{recoveryError}</p>
              )}

              <button
                type="submit"
                disabled={verifyingRecovery || !recoveryAnswer.trim()}
                className="w-full rounded-2xl liquid-accent-btn py-3 text-sm font-bold text-white disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
              >
                {verifyingRecovery ? "Verifying..." : "Verify & Reset PIN"}
              </button>
            </form>
          ) : (
            <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-4 text-xs text-white/70">
              No security question was configured for this older PIN. Sign out safely to clear it.
            </div>
          )}

          <button
            type="button"
            onClick={signOutAndReset}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white/50 hover:text-red-200 transition cursor-pointer pt-1"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out &amp; reset PIN</span>
          </button>
        </div>
      ) : (
        <>
          <h2 className="text-xl font-black text-white mb-1 tracking-tight">
            {unlocking ? "Welcome back" : "VibeSpace Locked"}
          </h2>
          <p className="text-xs text-white/55 mb-7 text-center">
            {attempts > 0
              ? `Incorrect PIN · ${remaining} ${remaining === 1 ? "attempt" : "attempts"} left before security question`
              : "Enter your 4-digit privacy passcode"}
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
                  className={`h-4 w-4 rounded-full border transition-transform duration-100 ${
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
              title="Forgot PIN? Sign out"
              onClick={signOutAndReset}
              className="h-14 rounded-2xl bg-white/[0.03] hover:bg-red-500/15 border border-white/10 flex items-center justify-center text-white/45 hover:text-red-200 active:scale-90 transition cursor-pointer"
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
        </>
      )}
    </div>
  );
}
