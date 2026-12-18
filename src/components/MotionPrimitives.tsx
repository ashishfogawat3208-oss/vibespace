"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

export const springSnappy = {
  type: "spring" as const,
  stiffness: 440,
  damping: 28,
  mass: 0.78,
};

export const easeOutExpo = [0.22, 1, 0.36, 1] as const;

export function MotionProvider({ children }: { children: ReactNode }) {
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
            "radial-gradient(circle, rgba(147,51,234,0.22) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute -bottom-36 -right-24 h-[28rem] w-[28rem] rounded-full opacity-50"
        style={{
          background:
            "radial-gradient(circle, rgba(219,39,119,0.18) 0%, transparent 70%)",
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
