export type ChatPattern = "none" | "dots" | "grid" | "glow";

export type ChatTheme = {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  swatchGradient: string;
  windowGradient: string;
  headerBorder: string;
  accentText: string;
  ownBubble: string;
  otherBubble: string;
  replyBorder: string;
  sendButton: string;
};

export const CHAT_PATTERNS: Array<{
  id: ChatPattern;
  label: string;
  icon: string;
}> = [
  { id: "glow", label: "Ambient", icon: "✨" },
  { id: "dots", label: "Starfield", icon: "✦" },
  { id: "grid", label: "Mesh", icon: "▦" },
  { id: "none", label: "Clean", icon: "◻" },
];

export const CHAT_THEMES: ChatTheme[] = [
  {
    id: "midnight-violet",
    name: "Midnight Violet",
    emoji: "✨",
    tagline: "Signature obsidian & violet silk",
    swatchGradient: "from-purple-600 via-fuchsia-600 to-pink-500",
    windowGradient:
      "radial-gradient(circle at 18% 15%, rgba(168,85,247,0.22), transparent 45%), radial-gradient(circle at 85% 85%, rgba(236,72,153,0.16), transparent 45%), rgba(12,10,20,0.86)",
    headerBorder: "border-purple-400/25",
    accentText: "text-purple-300",
    ownBubble:
      "bg-gradient-to-br from-purple-600 via-fuchsia-600 to-pink-600 text-white shadow-purple-900/40",
    otherBubble: "bg-white/[0.08] border border-white/12 text-white",
    replyBorder: "border-purple-300",
    sendButton: "from-purple-500 via-fuchsia-500 to-pink-500",
  },
  {
    id: "aurora-cyber",
    name: "Aurora Cyber",
    emoji: "🌌",
    tagline: "Northern lights & electric cyan",
    swatchGradient: "from-teal-400 via-cyan-500 to-blue-600",
    windowGradient:
      "radial-gradient(circle at 15% 20%, rgba(20,184,166,0.22), transparent 45%), radial-gradient(circle at 82% 80%, rgba(59,130,246,0.20), transparent 48%), rgba(7,16,24,0.88)",
    headerBorder: "border-cyan-400/25",
    accentText: "text-cyan-300",
    ownBubble:
      "bg-gradient-to-br from-teal-500 via-cyan-600 to-blue-600 text-white shadow-cyan-950/50",
    otherBubble: "bg-cyan-950/45 border border-cyan-400/15 text-white",
    replyBorder: "border-cyan-300",
    sendButton: "from-teal-400 via-cyan-500 to-blue-600",
  },
  {
    id: "sunset-velvet",
    name: "Sunset Velvet",
    emoji: "🌅",
    tagline: "Warm amber dusk & coral glow",
    swatchGradient: "from-amber-500 via-orange-500 to-rose-600",
    windowGradient:
      "radial-gradient(circle at 20% 15%, rgba(245,158,11,0.22), transparent 45%), radial-gradient(circle at 80% 85%, rgba(244,63,94,0.20), transparent 45%), rgba(22,12,16,0.88)",
    headerBorder: "border-amber-400/25",
    accentText: "text-amber-300",
    ownBubble:
      "bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 text-white shadow-orange-950/50",
    otherBubble: "bg-orange-950/40 border border-amber-400/15 text-white",
    replyBorder: "border-amber-300",
    sendButton: "from-amber-500 via-orange-500 to-rose-500",
  },
  {
    id: "rose-quartz",
    name: "Rose Quartz",
    emoji: "🌸",
    tagline: "Soft blush & velvet crimson",
    swatchGradient: "from-pink-400 via-rose-500 to-fuchsia-600",
    windowGradient:
      "radial-gradient(circle at 18% 18%, rgba(244,114,182,0.22), transparent 45%), radial-gradient(circle at 80% 80%, rgba(225,29,72,0.18), transparent 45%), rgba(24,10,18,0.88)",
    headerBorder: "border-pink-400/25",
    accentText: "text-pink-300",
    ownBubble:
      "bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 text-white shadow-rose-950/50",
    otherBubble: "bg-rose-950/40 border border-pink-400/15 text-white",
    replyBorder: "border-pink-300",
    sendButton: "from-pink-500 via-rose-500 to-fuchsia-600",
  },
  {
    id: "oceanic-abyss",
    name: "Oceanic Abyss",
    emoji: "🌊",
    tagline: "Deep sapphire & cobalt current",
    swatchGradient: "from-sky-400 via-blue-500 to-indigo-600",
    windowGradient:
      "radial-gradient(circle at 15% 15%, rgba(56,189,248,0.20), transparent 45%), radial-gradient(circle at 85% 85%, rgba(99,102,241,0.22), transparent 45%), rgba(8,14,28,0.88)",
    headerBorder: "border-sky-400/25",
    accentText: "text-sky-300",
    ownBubble:
      "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 text-white shadow-blue-950/50",
    otherBubble: "bg-slate-900/75 border border-sky-400/15 text-white",
    replyBorder: "border-sky-300",
    sendButton: "from-sky-500 via-blue-500 to-indigo-600",
  },
  {
    id: "matcha-zen",
    name: "Matcha Zen",
    emoji: "🍃",
    tagline: "Calm emerald forest & sage",
    swatchGradient: "from-lime-400 via-emerald-500 to-teal-600",
    windowGradient:
      "radial-gradient(circle at 20% 15%, rgba(16,185,129,0.20), transparent 45%), radial-gradient(circle at 82% 85%, rgba(132,204,22,0.14), transparent 45%), rgba(8,20,16,0.88)",
    headerBorder: "border-emerald-400/25",
    accentText: "text-emerald-300",
    ownBubble:
      "bg-gradient-to-br from-emerald-500 via-green-600 to-teal-600 text-white shadow-emerald-950/50",
    otherBubble: "bg-emerald-950/45 border border-emerald-400/15 text-white",
    replyBorder: "border-emerald-300",
    sendButton: "from-emerald-500 to-teal-500",
  },
  {
    id: "starlight-gold",
    name: "Starlight Gold",
    emoji: "⭐",
    tagline: "Champagne gold on onyx black",
    swatchGradient: "from-yellow-300 via-amber-400 to-orange-500",
    windowGradient:
      "radial-gradient(circle at 20% 15%, rgba(251,191,36,0.18), transparent 45%), radial-gradient(circle at 85% 85%, rgba(217,119,6,0.14), transparent 45%), rgba(16,13,9,0.90)",
    headerBorder: "border-amber-300/30",
    accentText: "text-amber-200",
    ownBubble:
      "bg-gradient-to-br from-amber-400 via-yellow-500 to-orange-500 text-zinc-950 font-medium shadow-amber-950/50",
    otherBubble: "bg-zinc-900/80 border border-amber-300/20 text-white",
    replyBorder: "border-amber-300",
    sendButton: "from-amber-400 via-yellow-500 to-orange-500 text-zinc-950",
  },
  {
    id: "monochrome-noir",
    name: "Monochrome Noir",
    emoji: "🖤",
    tagline: "Minimalist silver & slate",
    swatchGradient: "from-zinc-300 via-zinc-500 to-zinc-700",
    windowGradient:
      "radial-gradient(circle at 20% 15%, rgba(255,255,255,0.08), transparent 45%), rgba(10,10,12,0.92)",
    headerBorder: "border-white/20",
    accentText: "text-zinc-300",
    ownBubble:
      "bg-gradient-to-br from-zinc-200 to-zinc-400 text-zinc-950 font-medium shadow-black/40",
    otherBubble: "bg-zinc-900/90 border border-white/15 text-white",
    replyBorder: "border-zinc-300",
    sendButton: "from-zinc-200 to-zinc-400 text-zinc-950",
  },
];

export function getChatTheme(themeId?: string | null): ChatTheme {
  return (
    CHAT_THEMES.find((t) => t.id === themeId) || CHAT_THEMES[0]
  );
}
