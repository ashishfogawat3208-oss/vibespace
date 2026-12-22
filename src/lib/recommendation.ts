import type { FeedPostItem } from "@/components/FeedPost";

const STORAGE_KEY = "vibespace_taste_signals_v1";

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "have", "just", "from", "your",
  "you", "are", "was", "were", "what", "when", "where", "which", "who", "will",
  "would", "could", "should", "about", "into", "over", "after", "before", "been",
  "being", "here", "there", "they", "them", "their", "then", "than", "some",
  "more", "most", "very", "much", "also", "only", "even", "like", "really",
  "still", "make", "made", "know", "think", "feel", "feeling", "vibe", "vibes",
  "post", "good", "time", "today", "right", "now", "all", "can", "cant", "not",
]);

export type TasteSignalState = {
  moods: Record<string, number>;
  keywords: Record<string, number>;
  creators: Record<string, number>;
  recentSearches: string[];
  viewedPostIds: number[];
  updatedAt: number;
};

const EMPTY_STATE: TasteSignalState = {
  moods: {},
  keywords: {},
  creators: {},
  recentSearches: [],
  viewedPostIds: [],
  updatedAt: 0,
};

function readSignals(): TasteSignalState {
  if (typeof window === "undefined") return { ...EMPTY_STATE };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE };
    const parsed = JSON.parse(raw) as Partial<TasteSignalState>;
    return {
      moods: parsed.moods || {},
      keywords: parsed.keywords || {},
      creators: parsed.creators || {},
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : [],
      viewedPostIds: Array.isArray(parsed.viewedPostIds) ? parsed.viewedPostIds : [],
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

function writeSignals(state: TasteSignalState) {
  if (typeof window === "undefined") return;
  try {
    // Keep maps compact & bounded so localStorage stays fast
    const trimTop = (map: Record<string, number>, maxEntries: number) =>
      Object.fromEntries(
        Object.entries(map)
          .sort((a, b) => b[1] - a[1])
          .slice(0, maxEntries)
      );

    const compact: TasteSignalState = {
      moods: trimTop(state.moods, 12),
      keywords: trimTop(state.keywords, 48),
      creators: trimTop(state.creators, 36),
      recentSearches: state.recentSearches.slice(0, 12),
      viewedPostIds: state.viewedPostIds.slice(-80),
      updatedAt: Date.now(),
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage errors
  }
}

export function extractKeywords(text: string): string[] {
  if (!text) return [];
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s#]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^#+/, ""))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(cleaned)).slice(0, 14);
}

function bumpMap(map: Record<string, number>, key: string, weight: number) {
  if (!key) return;
  map[key] = Math.min(200, (map[key] || 0) + weight);
}

export function recordSearchSignal(query: string, tab: "users" | "vibes" = "vibes") {
  const trimmed = query.trim();
  if (trimmed.length < 2) return;
  const state = readSignals();
  const tokens = extractKeywords(trimmed);
  for (const tok of tokens) {
    bumpMap(state.keywords, tok, tab === "vibes" ? 6 : 4);
  }
  const lower = trimmed.toLowerCase();
  state.recentSearches = [
    lower,
    ...state.recentSearches.filter((s) => s !== lower),
  ].slice(0, 12);
  writeSignals(state);
}

export function recordPostSignal(
  post: {
    id: number;
    user_id?: string;
    mood?: string;
    text?: string;
    username?: string;
  },
  kind: "dwell" | "open" | "like" | "save" | "comment" | "share"
) {
  const weightMap = {
    dwell: 1.5,
    open: 3,
    comment: 4.5,
    share: 4.5,
    save: 5.5,
    like: 6,
  } as const;
  const w = weightMap[kind];
  const state = readSignals();

  if (post.mood) bumpMap(state.moods, post.mood, w);
  if (post.user_id) bumpMap(state.creators, post.user_id, w * 0.9);
  if (post.username) {
    for (const tok of extractKeywords(post.username)) {
      bumpMap(state.keywords, tok, w * 0.4);
    }
  }
  for (const tok of extractKeywords(post.text || "")) {
    bumpMap(state.keywords, tok, w * 0.75);
  }

  if (post.id && !state.viewedPostIds.includes(post.id)) {
    state.viewedPostIds.push(post.id);
  }

  writeSignals(state);
}

export function recordMoodFilterSignal(mood: string) {
  if (!mood || mood === "All") return;
  const state = readSignals();
  bumpMap(state.moods, mood, 2.5);
  writeSignals(state);
}

export function getTopTasteSummary(): {
  topMoods: string[];
  topKeywords: string[];
  recentSearches: string[];
} {
  const state = readSignals();
  const topMoods = Object.entries(state.moods)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => k);
  const topKeywords = Object.entries(state.keywords)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k);
  return {
    topMoods,
    topKeywords,
    recentSearches: state.recentSearches.slice(0, 3),
  };
}

export function clearTasteSignals() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export type RankedFeedPost = {
  post: FeedPostItem;
  score: number;
  reason?: string;
};

/**
 * Ranks posts using a combined affinity graph from:
 * 1) User's past Supabase likes & saves on visible posts
 * 2) User's local viewed/dwelled major posts & mood history
 * 3) Recent search queries + topics
 * 4) Following circle + freshness decay + community engagement
 */
export function rankPostsForUser(
  posts: FeedPostItem[],
  currentUserId: string,
  followingIds: Set<string> = new Set()
): RankedFeedPost[] {
  if (!posts.length) return [];

  const local = readSignals();
  const moodScores: Record<string, number> = { ...local.moods };
  const keywordScores: Record<string, number> = { ...local.keywords };
  const creatorScores: Record<string, number> = { ...local.creators };

  // Enrich live from user's actual historical likes & saves in DB
  if (currentUserId) {
    for (const p of posts) {
      const likedByMe = p.post_reactions?.some(
        (r) => r.user_id === currentUserId
      );
      const savedByMe = p.saved_posts?.some(
        (s) => s.user_id === currentUserId
      );

      if (likedByMe || savedByMe) {
        const boost = (likedByMe ? 7 : 0) + (savedByMe ? 8 : 0);
        if (p.mood) bumpMap(moodScores, p.mood, boost);
        if (p.user_id && p.user_id !== currentUserId) {
          bumpMap(creatorScores, p.user_id, boost * 0.85);
        }
        for (const tok of extractKeywords(p.text || "")) {
          bumpMap(keywordScores, tok, boost * 0.65);
        }
      }
    }
  }

  const searchTokens = new Set(
    local.recentSearches.flatMap((q) => extractKeywords(q))
  );

  const nowMs = Date.now();

  return posts
    .map((post) => {
      const ageHours = post.created_at
        ? Math.max(0.2, (nowMs - new Date(post.created_at).getTime()) / 3600000)
        : 48;

      // Recency curve: fresh posts get up to +26 pts, tapering gracefully
      const recency = 26 / Math.pow(1 + ageHours / 14, 0.72);

      // Community quality engagement
      const reactCount = post.post_reactions?.length ?? 0;
      const commentCount = post.post_comments?.length ?? 0;
      const saveCount = post.saved_posts?.length ?? 0;
      const engagement = Math.min(
        34,
        reactCount * 2.4 + commentCount * 3.2 + saveCount * 2.5 + (post.image_url ? 2.5 : 0)
      );

      // Mood affinity
      const moodWeight = Math.min(28, (moodScores[post.mood] || 0) * 1.45);

      // Keyword & Search query overlap
      const postTokens = extractKeywords(`${post.text || ""} ${post.username || ""}`);
      let keywordMatch = 0;
      let matchedSearchTerm = "";
      for (const tok of postTokens) {
        if (searchTokens.has(tok)) {
          keywordMatch += 12;
          if (!matchedSearchTerm) matchedSearchTerm = tok;
        } else if (keywordScores[tok]) {
          keywordMatch += Math.min(9, keywordScores[tok] * 0.85);
        }
      }
      keywordMatch = Math.min(36, keywordMatch);

      // Creator affinity + Following circle
      const creatorAff =
        (followingIds.has(post.user_id) ? 10 : 0) +
        Math.min(18, (creatorScores[post.user_id] || 0) * 1.1);

      // Slight novelty adjustment for posts already interacted heavily, keeping feed fresh
      const alreadyLiked = Boolean(
        currentUserId &&
          post.post_reactions?.some((r) => r.user_id === currentUserId)
      );
      const noveltyPenalty = alreadyLiked ? -6 : 0;

      const score =
        recency +
        engagement +
        moodWeight +
        keywordMatch +
        creatorAff +
        noveltyPenalty;

      let reason: string | undefined;
      if (matchedSearchTerm) {
        reason = `Matches search "${matchedSearchTerm}"`;
      } else if (keywordMatch >= 10) {
        reason = "Inspired by vibes you engage with";
      } else if (moodWeight >= 12) {
        reason = `Matches your ${post.mood.split(" ").slice(1).join(" ") || post.mood} vibe`;
      } else if (creatorAff >= 12 && post.user_id !== currentUserId) {
        reason = "From a creator you interact with";
      } else if (engagement >= 16) {
        reason = "Trending on VibeSpace";
      }

      return { post, score, reason };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Computes real-time Vibe Compatibility % between two users' posts & mood histories.
 */
export function computeVibeMatch(
  myPosts: Array<{ mood?: string; text?: string }>,
  otherPosts: Array<{ mood?: string; text?: string }>
): { percent: number; sharedMood: string | null; label: string } {
  const local = readSignals();
  const myMoodCounts: Record<string, number> = {};
  for (const [m, score] of Object.entries(local.moods)) {
    myMoodCounts[m] = score;
  }
  for (const p of myPosts) {
    if (p.mood) myMoodCounts[p.mood] = (myMoodCounts[p.mood] || 0) + 4;
  }

  const otherMoodCounts: Record<string, number> = {};
  for (const p of otherPosts) {
    if (p.mood) otherMoodCounts[p.mood] = (otherMoodCounts[p.mood] || 0) + 4;
  }

  const allMoods = Array.from(
    new Set([...Object.keys(myMoodCounts), ...Object.keys(otherMoodCounts)])
  );

  if (!allMoods.length || !otherPosts.length) {
    return { percent: 74, sharedMood: null, label: "Rising Vibe" };
  }

  let dot = 0;
  let magA = 0;
  let magB = 0;
  let bestMood: string | null = null;
  let bestOverlap = 0;

  for (const m of allMoods) {
    const a = myMoodCounts[m] || 0;
    const b = otherMoodCounts[m] || 0;
    dot += a * b;
    magA += a * a;
    magB += b * b;
    const overlap = Math.min(a, b);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestMood = m;
    }
  }

  const cos = magA > 0 && magB > 0 ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0.45;
  const percent = Math.min(98, Math.max(58, Math.round(56 + cos * 42)));
  const label =
    percent >= 88
      ? "Soulmate Frequency"
      : percent >= 76
      ? "Strong Vibe Sync"
      : "Complementary Energy";

  return { percent, sharedMood: bestMood, label };
}
