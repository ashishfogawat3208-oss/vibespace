"use client";

import { useEffect, useState } from "react";

type AvatarProps = {
  src?: string | null;
  name?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
};

const sizeMap = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-9 h-9 text-sm",
  md: "w-11 h-11 text-base",
  lg: "w-14 h-14 text-lg",
  xl: "w-24 h-24 sm:w-32 sm:h-32 text-3xl sm:text-4xl",
};

export default function Avatar({
  src,
  name,
  size = "md",
  className = "",
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  // Reset error flag whenever the avatar URL changes (e.g. Google fallback -> custom avatar)
  useEffect(() => {
    setImgError(false);
  }, [src]);

  const initial = (name || "V").trim().charAt(0).toUpperCase();
  const showImage = Boolean(src && !imgError);

  if (showImage) {
    return (
      <img
        src={src!}
        alt={name || "avatar"}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => setImgError(true)}
        className={`${sizeMap[size]} rounded-full object-cover ring-2 ring-white/15 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name || "avatar"}
      className={`${sizeMap[size]} rounded-full bg-gradient-to-br from-purple-500 via-fuchsia-500 to-pink-500 flex items-center justify-center font-bold text-white ring-2 ring-white/15 shrink-0 select-none ${className}`}
    >
      {initial}
    </div>
  );
}
