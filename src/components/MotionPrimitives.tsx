"use client";

import { useEffect, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { initLiquidTheme } from "@/lib/liquidTheme";

export const springSnappy = {
  type: "spring" as const,
  stiffness: 480,
  damping: 32,
  mass: 0.72,
};

export const easeOutExpo = [0.16, 1, 0.3, 1] as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initLiquidTheme();
  }, []);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden hidden md:block"
    >
      <div
        className="absolute -top-36 -left-24 h-[28rem] w-[28rem] rounded-full opacity-55"
        style={{
          background:
            "radial-gradient(circle, var(--vg-orb-1) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute -bottom-36 -right-24 h-[28rem] w-[28rem] rounded-full opacity-50"
        style={{
          background:
            "radial-gradient(circle, var(--vg-orb-2) 0%, transparent 70%)",
        }}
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
