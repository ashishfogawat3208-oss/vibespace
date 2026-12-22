"use client";

import { useEffect, useState } from "react";
import { APP_VERSION } from "@/lib/appVersion";
import VibeLogo from "./VibeLogo";

export default function BootSplash() {
  const [phase, setPhase] = useState<"hidden" | "show" | "fading">("hidden");

  useEffect(() => {
    try {
      if (sessionStorage.getItem("vibespace_booted")) {
        return;
      }
      sessionStorage.setItem("vibespace_booted", "1");
    } catch {
      return;
    }

    const startTimer = setTimeout(() => setPhase("show"), 0);
    const fadeTimer = setTimeout(() => setPhase("fading"), 340);
    const unmountTimer = setTimeout(() => setPhase("hidden"), 560);

    return () => {
      clearTimeout(startTimer);
      clearTimeout(fadeTimer);
      clearTimeout(unmountTimer);
    };
  }, []);

  if (phase === "hidden") return null;

  return (
    <div
      style={{
        opacity: phase === "fading" ? 0 : 1,
        transform: phase === "fading" ? "scale(1.02)" : "scale(1)",
        transition: "opacity 210ms cubic-bezier(0.16, 1, 0.3, 1), transform 210ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
      className="fixed inset-0 z-[200] bg-[#06080f] flex flex-col items-center justify-between py-12 px-6 select-none pointer-events-none will-change-transform"
    >
      <div />

      {/* GPU-composited radial aura (no expensive CSS blur filter on startup) */}
      <div className="relative flex flex-col items-center">
        <div
          aria-hidden="true"
          className="absolute -inset-12 rounded-full pointer-events-none"
          style={{
            background:
              "radial-gradient(circle, rgba(56,189,248,0.24) 0%, rgba(99,102,241,0.12) 45%, transparent 72%)",
          }}
        />
        <div className="relative">
          <VibeLogo size={84} className="drop-shadow-2xl" />
        </div>
      </div>

      <div className="text-center pb-[env(safe-area-inset-bottom)]">
        <div className="text-[11px] text-white/40 uppercase tracking-widest mb-0.5">
          from
        </div>
        <div className="text-base font-black tracking-wide bg-gradient-to-r from-sky-200 via-white to-indigo-300 bg-clip-text text-transparent">
          VibeSpace · v{APP_VERSION}
        </div>
      </div>
    </div>
  );
}
