export type DailyChallenge = {
  dateKey: string;
  title: string;
  prompt: string;
  mood: string;
  xp: number;
};

const CHALLENGE_POOL: Array<Omit<DailyChallenge, "dateKey">> = [
  {
    title: "Golden Hour Gratitude",
    prompt: "Share one quiet thing from today that genuinely made you smile.",
    mood: "😌 Peaceful",
    xp: 25,
  },
  {
    title: "Midnight Unfiltered",
    prompt: "Write one honest thought you normally keep in your Notes app.",
    mood: "🌙 Midnight Thoughts",
    xp: 30,
  },
  {
    title: "Small Win Spotlight",
    prompt: "Celebrate a tiny win or habit you completed today — no win is too small.",
    mood: "🔥 Motivated",
    xp: 25,
  },
  {
    title: "Plot Twist Comedy",
    prompt: "Describe the funniest minor inconvenience of your week in two lines.",
    mood: "😂 Funny",
    xp: 20,
  },
  {
    title: "Inner Circle Check-In",
    prompt: "Post a mood update strictly for your Close Friends or Followers.",
    mood: "😌 Peaceful",
    xp: 35,
  },
  {
    title: "Zero-Scroll Reset",
    prompt: "Share what helped you unplug from noise and stay grounded today.",
    mood: "🌙 Midnight Thoughts",
    xp: 30,
  },
  {
    title: "Song In Your Head",
    prompt: "Drop one lyric or vibe matching the soundtrack of your day.",
    mood: "🔥 Motivated",
    xp: 25,
  },
];

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getTodayChallenge(): DailyChallenge {
  const dateKey = getTodayDateKey();
  const daysSinceEpoch = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  const item = CHALLENGE_POOL[daysSinceEpoch % CHALLENGE_POOL.length];
  return {
    dateKey,
    ...item,
  };
}

export type AchievementDef = {
  key: string;
  icon: string;
  title: string;
  description: string;
  target: number;
  metric: keyof AchievementMetrics;
};

export type AchievementMetrics = {
  posts: number;
  stories: number;
  closeFriends: number;
  polls: number;
  questionsAnswered: number;
  challenges: number;
  voiceRooms: number;
  messagesSent: number;
  followers: number;
  following: number;
};

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  {
    key: "first_vibe",
    icon: "✨",
    title: "First Vibe",
    description: "Share your very first vibe post.",
    target: 1,
    metric: "posts",
  },
  {
    key: "vibe_creator",
    icon: "🌟",
    title: "Vibe Creator",
    description: "Publish 5 posts on VibeSpace.",
    target: 5,
    metric: "posts",
  },
  {
    key: "storyteller",
    icon: "⭕",
    title: "Storyteller",
    description: "Post at least 1 24-hour story.",
    target: 1,
    metric: "stories",
  },
  {
    key: "inner_circle",
    icon: "💚",
    title: "Inner Circle",
    description: "Add someone to your Close Friends list.",
    target: 1,
    metric: "closeFriends",
  },
  {
    key: "poll_starter",
    icon: "📊",
    title: "Poll Starter",
    description: "Create a live poll inside DMs or a group chat.",
    target: 1,
    metric: "polls",
  },
  {
    key: "anon_host",
    icon: "🎭",
    title: "Candid Host",
    description: "Answer an anonymous question.",
    target: 1,
    metric: "questionsAnswered",
  },
  {
    key: "challenge_keeper",
    icon: "🏆",
    title: "Daily Challenger",
    description: "Complete your first Daily Vibe Challenge.",
    target: 1,
    metric: "challenges",
  },
  {
    key: "voice_pioneer",
    icon: "🎙️",
    title: "Voice Host",
    description: "Host a Live Voice Room.",
    target: 1,
    metric: "voiceRooms",
  },
  {
    key: "social_connector",
    icon: "💬",
    title: "Real Connector",
    description: "Send 10 messages across DMs or groups.",
    target: 10,
    metric: "messagesSent",
  },
  {
    key: "community_circle",
    icon: "🫂",
    title: "Growing Circle",
    description: "Connect with at least 3 followers or friends.",
    target: 3,
    metric: "followers",
  },
];

export const DEVICE_KEY_STORAGE = "vibespace_device_key";

export function getDeviceMetadata(isNative: boolean) {
  let deviceKey = "web-default";
  try {
    const existing = localStorage.getItem(DEVICE_KEY_STORAGE);
    if (existing) {
      deviceKey = existing;
    } else {
      deviceKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(DEVICE_KEY_STORAGE, deviceKey);
    }
  } catch {
    // Fallback
  }

  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isMobileBrowser = /Android|iPhone|iPad|Mobile/i.test(ua);
  const platform = isNative
    ? "Android App"
    : isMobileBrowser
    ? "Mobile Web"
    : "Desktop Web";

  const deviceName = isNative
    ? "VibeSpace Android APK"
    : /Chrome/i.test(ua)
    ? "Chrome Browser"
    : /Safari/i.test(ua)
    ? "Safari Browser"
    : /Firefox/i.test(ua)
    ? "Firefox Browser"
    : "Web Browser";

  return { deviceKey, deviceName, platform };
}
