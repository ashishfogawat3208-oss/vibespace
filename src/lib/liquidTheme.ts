export type LiquidThemeId = "cobalt" | "glacier" | "emerald" | "amber" | "graphite";

export type LiquidThemeOption = {
  id: LiquidThemeId;
  name: string;
  subtitle: string;
  swatch: string;
  orb1: string;
  orb2: string;
  orb3: string;
  accent: string;
  accentStrong: string;
  rim: string;
};

export const LIQUID_THEMES: LiquidThemeOption[] = [
  {
    id: "cobalt",
    name: "Obsidian Cobalt",
    subtitle: "Deep sapphire & ice refraction",
    swatch: "linear-gradient(135deg, #38bdf8 0%, #6366f1 100%)",
    orb1: "rgba(56, 189, 248, 0.14)",
    orb2: "rgba(99, 102, 241, 0.15)",
    orb3: "rgba(14, 165, 233, 0.08)",
    accent: "#38bdf8",
    accentStrong: "#6366f1",
    rim: "rgba(125, 211, 252, 0.34)",
  },
  {
    id: "glacier",
    name: "Glacier Cyan",
    subtitle: "Crisp arctic frost & teal glass",
    swatch: "linear-gradient(135deg, #22d3ee 0%, #0ea5e9 100%)",
    orb1: "rgba(34, 211, 238, 0.15)",
    orb2: "rgba(20, 184, 166, 0.13)",
    orb3: "rgba(56, 189, 248, 0.08)",
    accent: "#22d3ee",
    accentStrong: "#0ea5e9",
    rim: "rgba(103, 232, 249, 0.35)",
  },
  {
    id: "emerald",
    name: "Aurora Mint",
    subtitle: "Deep botanical jade & crystal",
    swatch: "linear-gradient(135deg, #34d399 0%, #0d9488 100%)",
    orb1: "rgba(52, 211, 153, 0.14)",
    orb2: "rgba(13, 148, 136, 0.14)",
    orb3: "rgba(56, 189, 248, 0.07)",
    accent: "#34d399",
    accentStrong: "#0d9488",
    rim: "rgba(110, 231, 183, 0.34)",
  },
  {
    id: "amber",
    name: "Solar Titanium",
    subtitle: "Warm brushed champagne & dusk",
    swatch: "linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)",
    orb1: "rgba(251, 191, 36, 0.13)",
    orb2: "rgba(249, 115, 22, 0.12)",
    orb3: "rgba(56, 189, 248, 0.07)",
    accent: "#fbbf24",
    accentStrong: "#ea580c",
    rim: "rgba(252, 211, 77, 0.34)",
  },
  {
    id: "graphite",
    name: "Graphite Smoked",
    subtitle: "Monochrome silver obsidian",
    swatch: "linear-gradient(135deg, #e2e8f0 0%, #64748b 100%)",
    orb1: "rgba(226, 232, 240, 0.10)",
    orb2: "rgba(148, 163, 184, 0.09)",
    orb3: "rgba(100, 116, 139, 0.06)",
    accent: "#e2e8f0",
    accentStrong: "#94a3b8",
    rim: "rgba(226, 232, 240, 0.32)",
  },
];

const STORAGE_KEY = "vibespace_liquid_theme";

export function getSavedLiquidTheme(): LiquidThemeId {
  if (typeof window === "undefined") return "cobalt";
  try {
    const val = localStorage.getItem(STORAGE_KEY) as LiquidThemeId | null;
    if (val && LIQUID_THEMES.some((t) => t.id === val)) {
      return val;
    }
  } catch {
    // ignore storage restriction
  }
  return "cobalt";
}

export function applyLiquidTheme(id: LiquidThemeId, persist = true) {
  const theme = LIQUID_THEMES.find((t) => t.id === id) || LIQUID_THEMES[0];
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.style.setProperty("--vg-orb-1", theme.orb1);
    root.style.setProperty("--vg-orb-2", theme.orb2);
    root.style.setProperty("--vg-orb-3", theme.orb3);
    root.style.setProperty("--vg-accent", theme.accent);
    root.style.setProperty("--vg-accent-strong", theme.accentStrong);
    root.style.setProperty("--vg-rim", theme.rim);
  }
  if (persist && typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, theme.id);
    } catch {
      // ignore storage restriction
    }
  }
}

export function initLiquidTheme() {
  applyLiquidTheme(getSavedLiquidTheme(), false);
}
