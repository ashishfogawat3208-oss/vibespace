import type { HTMLAttributes } from "react";

type Props = HTMLAttributes<HTMLSpanElement> & {
  size?: number;
};

export default function VibeLogo({ size = 34, className = "", style, ...rest }: Props) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, ...style }}
      className={`inline-flex items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#06080f] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] shrink-0 ${className}`}
      {...rest}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/icon-192.png"
        alt="VibeSpace"
        width={size}
        height={size}
        className="h-full w-full object-cover select-none"
      />
    </span>
  );
}
