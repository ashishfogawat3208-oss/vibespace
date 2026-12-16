"use client";

import { MotionConfig, motion } from "framer-motion";
import type { ReactNode } from "react";

export const springSnappy = {
  type: "spring" as const,
  stiffness: 420,
  damping: 30,
};

export const easeOutExpo = [0.22, 1, 0.36, 1] as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Lightweight mobile-safe ambient glow */}
      <div className="absolute -top-32 -left-24 h-72 w-72 sm:h-[26rem] sm:w-[26rem] rounded-full bg-purple-600/20 blur-[72px] sm:blur-[110px]" />
      <div className="hidden sm:block absolute -bottom-32 -right-24 h-[26rem] w-[26rem] rounded-full bg-pink-600/15 blur-[115px]" />
      <motion.div
        animate={{ opacity: [0.35, 0.6, 0.35] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        className="hidden md:block absolute top-1/3 left-1/2 -translate-x-1/2 h-80 w-80 rounded-full bg-fuchsia-600/10 blur-[120px]"
      />
    </div>
  );
}

export function FadeIn({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return (
    <div
      style={delay ? { animationDelay: `${delay}s` } : undefined}
      className={`animate-vibe-fade ${className}`}
    >
      {children}
    </div>
  );
}

export function StaggerContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`animate-vibe-fade ${className}`}>{children}</div>;
}
