export type Mood =
  | "💔 Heartbroken"
  | "😌 Peaceful"
  | "🔥 Motivated"
  | "🌙 Midnight Thoughts"
  | "😂 Funny"
  | "😤 Frustrated";

export const MOOD_OPTIONS: Mood[] = [
  "🌙 Midnight Thoughts",
  "🔥 Motivated",
  "😌 Peaceful",
  "😂 Funny",
  "💔 Heartbroken",
  "😤 Frustrated",
];

export type MoodStyle = {
  badge: string;
  cardGlow: string;
  activePill: string;
};

const MOOD_STYLE_MAP: Record<string, MoodStyle> = {
  "🌙 Midnight Thoughts": {
    badge: "bg-indigo-500/15 text-indigo-200 border-indigo-400/30",
    cardGlow: "from-indigo-500/10 via-purple-500/5 to-transparent",
    activePill: "bg-gradient-to-r from-indigo-500 to-purple-500 border-indigo-300/50 text-white shadow-lg shadow-indigo-500/25",
  },
  "🔥 Motivated": {
    badge: "bg-amber-500/15 text-amber-200 border-amber-400/30",
    cardGlow: "from-amber-500/10 via-orange-500/5 to-transparent",
    activePill: "bg-gradient-to-r from-amber-500 to-orange-500 border-amber-300/50 text-white shadow-lg shadow-amber-500/25",
  },
  "😌 Peaceful": {
    badge: "bg-emerald-500/15 text-emerald-200 border-emerald-400/30",
    cardGlow: "from-emerald-500/10 via-teal-500/5 to-transparent",
    activePill: "bg-gradient-to-r from-emerald-500 to-teal-500 border-emerald-300/50 text-white shadow-lg shadow-emerald-500/25",
  },
  "😂 Funny": {
    badge: "bg-yellow-500/15 text-yellow-200 border-yellow-400/30",
    cardGlow: "from-yellow-500/10 via-pink-500/5 to-transparent",
    activePill: "bg-gradient-to-r from-yellow-500 to-pink-500 border-yellow-300/50 text-white shadow-lg shadow-yellow-500/25",
  },
  "💔 Heartbroken": {
    badge: "bg-rose-500/15 text-rose-200 border-rose-400/30",
    cardGlow: "from-rose-500/10 via-pink-500/5 to-transparent",
    activePill: "bg-gradient-to-r from-rose-500 to-pink-500 border-rose-300/50 text-white shadow-lg shadow-rose-500/25",
  },
  "😤 Frustrated": {
    badge: "bg-red-500/15 text-red-200 border-red-400/30",
    cardGlow: "from-red-500/10 via-orange-500/5 to-transparent",
    activePill: "bg-gradient-to-r from-red-500 to-orange-500 border-red-300/50 text-white shadow-lg shadow-red-500/25",
  },
};

export function inferMoodFromText(text: string): Mood {
  const lower = text.toLowerCase();
  if (/(miss|cry|broken|alone|hurt|tear|goodbye|pain)/.test(lower)) {
    return "💔 Heartbroken";
  }
  if (/(win|grind|goal|hustle|focus|gym|work|build|proud|fire)/.test(lower)) {
    return "🔥 Motivated";
  }
  if (/(calm|peace|breathe|tea|coffee|sunset|breeze|relax|chill)/.test(lower)) {
    return "😌 Peaceful";
  }
  if (/(haha|lol|lmao|joke|meme|funny|bro|crazy|wild)/.test(lower)) {
    return "😂 Funny";
  }
  if (/(annoy|tired|hate|mad|ugh|stress|angry|stuck)/.test(lower)) {
    return "😤 Frustrated";
  }
  return "🌙 Midnight Thoughts";
}

export function getMoodStyle(mood?: string): MoodStyle {
  return (
    (mood && MOOD_STYLE_MAP[mood]) || {
      badge: "bg-purple-500/15 text-purple-200 border-purple-400/30",
      cardGlow: "from-purple-500/10 via-fuchsia-500/5 to-transparent",
      activePill: "bg-gradient-to-r from-purple-500 to-pink-500 border-purple-300/50 text-white shadow-lg shadow-purple-500/25",
    }
  );
}
