"use client";

import { useEffect, useState } from "react";
import VibeLogo from "./VibeLogo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register PWA service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    // Do not show install banner inside standalone PWA or Capacitor native shell
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

    if (isStandalone) return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const installApp = async () => {
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-5 right-3 left-3 md:left-auto md:max-w-sm z-40 glass-card rounded-2xl border border-purple-400/35 p-3.5 shadow-2xl flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <VibeLogo size={38} className="shrink-0" />
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-white truncate">
            Install VibeSpace App
          </div>
          <div className="text-[11px] text-white/55 truncate">
            Add to your phone for full-screen vibes
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={installApp}
          className="bg-gradient-to-r from-purple-500 to-pink-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold active:scale-95 transition cursor-pointer"
        >
          Install
        </button>
        <button
          type="button"
          aria-label="Dismiss install banner"
          onClick={() => setDismissed(true)}
          className="text-xs text-white/45 hover:text-white px-2 py-1.5 cursor-pointer"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
