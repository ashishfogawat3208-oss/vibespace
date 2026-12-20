"use client";

import type { ReactNode } from "react";
import { Download, Eye, Smartphone } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { APP_VERSION_LABEL } from "@/lib/appVersion";

export const APK_DOWNLOAD_URL =
  "https://github.com/ashishfogawat3208-oss/vibespace/releases/download/android-latest/VibeSpace.apk";

type Props = {
  children: ReactNode;
  featureName: string;
  emoji?: string;
  description?: string;
  previewNode?: ReactNode;
};

export default function AppOnlyGate({
  children,
  featureName,
  description = "This full v4.0 experience is unlocked exclusively in the VibeSpace Android App.",
  previewNode,
}: Props) {
  const { isNative } = useAuth();

  if (isNative) {
    return <>{children}</>;
  }

  return (
    <div className="space-y-4">
      {previewNode && (
        <div className="relative rounded-3xl border border-white/10 bg-white/[0.03] p-4 overflow-hidden">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
            <Eye className="h-3 w-3" />
            <span>Limited Web Preview</span>
          </div>
          {previewNode}
        </div>
      )}

      <div className="glass-card rounded-3xl border border-purple-400/35 bg-gradient-to-br from-purple-500/15 via-black/40 to-pink-500/15 p-6 text-center space-y-3.5 shadow-xl">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-purple-500/20 border border-purple-400/35 flex items-center justify-center text-purple-200">
          <Smartphone className="h-6 w-6" />
        </div>
        <div>
          <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-200 mb-1.5">
            Android App Exclusive · {APP_VERSION_LABEL}
          </span>
          <h3 className="text-lg font-black text-white">{featureName}</h3>
          <p className="text-xs sm:text-sm text-white/65 max-w-md mx-auto mt-1">
            {description}
          </p>
        </div>
        <div className="pt-1 flex flex-wrap justify-center gap-2.5">
          <a
            href={APK_DOWNLOAD_URL}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-purple-500 via-fuchsia-500 to-pink-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-purple-500/25 hover:opacity-95 active:scale-95 transition"
          >
            <Download className="h-4 w-4" />
            <span>Download VibeSpace Android APK</span>
          </a>
        </div>
      </div>
    </div>
  );
}
