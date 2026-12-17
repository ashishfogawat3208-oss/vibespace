"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { AnimatePresence, motion } from "framer-motion";
import VibeLogo from "./VibeLogo";

export default function BootSplash() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      // Android APK already shows a native splash screen; skip double-splash lag
      if (Capacitor.isNativePlatform()) {
        return;
      }
      if (sessionStorage.getItem("vibespace_booted")) {
        return;
      }
      sessionStorage.setItem("vibespace_booted", "1");
    } catch {
      return;
    }

    const showTimer = setTimeout(() => setVisible(true), 0);
    const hideTimer = setTimeout(() => setVisible(false), 400);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[200] bg-[#050508] flex flex-col items-center justify-center px-6 select-none pointer-events-none"
        >
          {/* Ambient radial glow */}
          <div className="absolute h-72 w-72 rounded-full bg-purple-600/25 blur-[95px]" />

          <motion.div
            initial={{ scale: 0.72, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 22 }}
            className="relative mb-5"
          >
            {/* Pulsing outer halo */}
            <motion.div
              animate={{ scale: [1, 1.18, 1], opacity: [0.45, 0.15, 0.45] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -inset-3 rounded-[2rem] bg-gradient-to-tr from-purple-500/40 to-pink-500/40 blur-xl"
            />
            <VibeLogo size={88} className="relative drop-shadow-2xl" />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18, duration: 0.35 }}
            className="text-center"
          >
            <div className="text-3xl font-black tracking-tight bg-gradient-to-r from-white via-purple-200 to-pink-200 bg-clip-text text-transparent">
              VibeSpace
            </div>
            <div className="text-xs text-white/45 mt-1 tracking-widest uppercase">
              Share your vibes
            </div>
          </motion.div>

          {/* Animated boot progress bar */}
          <div className="mt-7 w-36 h-1 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: "0%" }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full rounded-full bg-gradient-to-r from-purple-500 via-fuchsia-500 to-pink-500"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
