"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { APP_VERSION } from "@/lib/appVersion";
import VibeLogo from "./VibeLogo";

export default function BootSplash() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("vibespace_booted")) {
        return;
      }
      sessionStorage.setItem("vibespace_booted", "1");
    } catch {
      return;
    }

    const showTimer = setTimeout(() => setVisible(true), 0);
    const hideTimer = setTimeout(() => setVisible(false), 780);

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
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[200] bg-[#050508] flex flex-col items-center justify-between py-12 px-6 select-none pointer-events-none"
        >
          <div />

          {/* Centered Instagram-style Icon Pop */}
          <div className="relative flex flex-col items-center">
            <motion.div
              animate={{ scale: [0.95, 1.18, 0.98], opacity: [0.35, 0.65, 0.35] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -inset-5 rounded-full bg-gradient-to-tr from-purple-600/45 via-fuchsia-500/35 to-pink-500/40 blur-2xl"
            />
            <motion.div
              initial={{ scale: 0.65, opacity: 0, rotate: -6 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 20, mass: 0.75 }}
              className="relative"
            >
              <VibeLogo size={88} className="drop-shadow-2xl" />
            </motion.div>
          </div>

          {/* Minimal Bottom Brand Signature */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14, duration: 0.3 }}
            className="text-center pb-[env(safe-area-inset-bottom)]"
          >
            <div className="text-[11px] text-white/40 uppercase tracking-widest mb-0.5">
              from
            </div>
            <div className="text-base font-black tracking-wide bg-gradient-to-r from-purple-300 via-fuchsia-300 to-pink-300 bg-clip-text text-transparent">
              VibeSpace · v{APP_VERSION}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
