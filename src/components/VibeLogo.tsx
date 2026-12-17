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
        <radialGradient id="vlBg" cx="30%" cy="20%" r="85%">
          <stop offset="0%" stopColor="#1b1033" />
          <stop offset="60%" stopColor="#0b0816" />
          <stop offset="100%" stopColor="#050508" />
        </radialGradient>
        <linearGradient id="vlMark" x1="120" y1="130" x2="395" y2="380" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="50%" stopColor="#e879f9" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
        <linearGradient id="vlRing" x1="76" y1="76" x2="436" y2="436" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a855f7" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#ec4899" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="url(#vlBg)" />
      <circle cx="256" cy="256" r="166" stroke="url(#vlRing)" strokeWidth="14" strokeLinecap="round" strokeDasharray="760 110" />
      <path
        d="M156 178L238 342C245.5 357 266.5 357 274 342L356 178"
        stroke="url(#vlMark)"
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M366 112L375 135L398 144L375 153L366 176L357 153L334 144L357 135L366 112Z"
        fill="#f472b6"
      />
      <circle cx="150" cy="316" r="13" fill="#c084fc" />
    </svg>
  );
}
