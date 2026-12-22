import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & {
  size?: number;
};

export default function VibeLogo({ size = 34, className = "", ...rest }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      <defs>
        <radialGradient id="vlBg" cx="28%" cy="22%" r="85%">
          <stop offset="0%" stopColor="#13223d" />
          <stop offset="58%" stopColor="#091120" />
          <stop offset="100%" stopColor="#06080f" />
        </radialGradient>
        <linearGradient id="vlMark" x1="120" y1="130" x2="395" y2="380" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="50%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
        <linearGradient id="vlRing" x1="76" y1="76" x2="436" y2="436" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#818cf8" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.8" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="124" fill="url(#vlBg)" />
      <rect
        x="10"
        y="10"
        width="492"
        height="492"
        rx="116"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="8"
      />
      <circle
        cx="256"
        cy="256"
        r="166"
        stroke="url(#vlRing)"
        strokeWidth="14"
        strokeLinecap="round"
        strokeDasharray="760 110"
      />
      <path
        d="M156 178L238 342C245.5 357 266.5 357 274 342L356 178"
        stroke="url(#vlMark)"
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M366 112L375 135L398 144L375 153L366 176L357 153L334 144L357 135L366 112Z"
        fill="#7dd3fc"
      />
      <circle cx="150" cy="316" r="13" fill="#a5b4fc" />
    </svg>
  );
}
