"use client";

import { useEffect, useState } from "react";
import { Check, Droplets } from "lucide-react";
import { vibrateTap } from "@/lib/haptics";
import {
  LIQUID_THEMES,
  applyLiquidTheme,
  getSavedLiquidTheme,
  type LiquidThemeId,
} from "@/lib/liquidTheme";

export default function LiquidGlassPicker() {
  const [selected, setSelected] = useState<LiquidThemeId>("cobalt");

  useEffect(() => {
    setSelected(getSavedLiquidTheme());
  }, []);

  const choose = (id: LiquidThemeId) => {
    vibrateTap(8);
    setSelected(id);
    applyLiquidTheme(id, true);
  };

  return (
    <div className="glass-card rounded-3xl p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-2xl liquid-pill flex items-center justify-center text-sky-200">
            <Droplets className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-white">
              Liquid Glass Atmosphere
            </h3>
            <p className="text-[11px] text-white/55">
              Customize your glass refraction tint across VibeSpace.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {LIQUID_THEMES.map((theme) => {
          const active = selected === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => choose(theme.id)}
              className={`flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left border transition active:scale-[0.98] cursor-pointer ${
                active
                  ? "liquid-pill text-white"
                  : "bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/[0.08]"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-7 w-7 rounded-full border border-white/25 shrink-0 shadow-inner"
                  style={{ background: theme.swatch }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{theme.name}</div>
                  <div className="text-[10px] text-white/50 truncate">
                    {theme.subtitle}
                  </div>
                </div>
              </div>
              {active && <Check className="h-4 w-4 text-sky-300 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
