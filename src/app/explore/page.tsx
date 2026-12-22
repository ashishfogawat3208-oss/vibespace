"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CloudSun, Flame, Lock, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { MOOD_OPTIONS, getMoodStyle } from "@/lib/moods";
import { hydratePostAuthors } from "@/lib/hydratePosts";
import { rankPostsForUser } from "@/lib/recommendation";
import Navbar from "@/components/Navbar";
import FeedPost, { type FeedPostItem } from "@/components/FeedPost";
import { FadeIn } from "@/components/MotionPrimitives";

const GUEST_PREVIEW_LIMIT = 6;
const exploreMoods = ["All", ...MOOD_OPTIONS];

export default function ExplorePage() {
  const { user, authReady } = useAuth();
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMood, setSelectedMood] = useState("All");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadPosts = useCallback(async () => {
    if (!authReady) return;
    try {
      const uid = user?.id || "";

      const selectCols = uid
        ? "id, user_id, text, mood, username, avatar, image_url, created_at, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id)"
        : "id, user_id, text, mood, username, avatar, image_url, created_at, post_reactions(user_id, reaction)";

      const { data, error } = await supabase
        .from("posts")
        .select(selectCols)
        .eq("visibility", "public")
        .limit(60);

      if (!error && data) {
        const sortedPosts = [...(data as unknown as FeedPostItem[])].sort(
          (a, b) => {
            const scoreA = a.post_reactions?.length ?? 0;
            const scoreB = b.post_reactions?.length ?? 0;
            if (scoreB !== scoreA) return scoreB - scoreA;
            return b.id - a.id;
          }
        );

        const hydrated = await hydratePostAuthors(sortedPosts);
        setPosts(uid ? hydrated : hydrated.slice(0, GUEST_PREVIEW_LIMIT));
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, user?.id]);

  useEffect(() => {
    loadPosts();

    const scheduleReload = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        loadPosts();
      }, 400);
    };

    const channel = supabase
      .channel("explore-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "posts" },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_reactions" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  const currentUserId = user?.id || "";
  const isGuest = authReady && !loading && !currentUserId;

  const baseFiltered =
    isGuest || selectedMood === "All"
      ? posts
      : posts.filter((post) => post.mood === selectedMood);

  const rankedExplore =
    currentUserId && !isGuest
      ? rankPostsForUser(baseFiltered, currentUserId)
      : baseFiltered.map((post) => ({ post, reason: undefined }));

  // Unique VibeSpace Community Mood Weather calculation
  const moodStats = MOOD_OPTIONS.map((mood) => {
    const count = posts.filter((p) => p.mood === mood).length;
    const pct = posts.length ? Math.round((count / posts.length) * 100) : 0;
    return { mood, count, pct };
  })
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  return (
    <main className="min-h-dvh px-3 sm:px-6 pt-0 sm:pt-5 pb-28 md:pb-14">
      <div className="max-w-4xl mx-auto">
        <Navbar />

        <FadeIn>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full liquid-pill px-3 py-1 text-xs font-semibold text-sky-100 mb-3">
                <Flame className="h-3.5 w-3.5 text-sky-300" />
                <span>Live Community Pulse</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight mb-1.5">
                Trending Vibes
              </h1>
              <p className="text-sm sm:text-base text-white/50">
                {isGuest
                  ? "Limited read-only preview — sign in with Google for full access."
                  : "Discover, like, save, and comment on the top vibes across VibeSpace."}
              </p>
            </div>
          </div>

          {isGuest && (
            <div className="glass-card rounded-2xl liquid-pill p-4 sm:p-5 mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-sky-100 flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-sky-300" />
                  <span>Read-Only Guest Preview</span>
                </div>
                <p className="text-xs sm:text-sm text-white/65 mt-0.5">
                  Showing up to {GUEST_PREVIEW_LIMIT} trending vibes. Sign in with Google to react, comment, search people, and message.
                </p>
              </div>
              <Link
                href="/login"
                className="bg-white text-slate-950 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm hover:bg-white/90 transition text-center shrink-0"
              >
                Continue with Google
              </Link>
            </div>
          )}

          {!loading && moodStats.length > 0 && (
            <div className="glass-card rounded-3xl p-4 sm:p-5 mb-6">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="text-xs sm:text-sm font-bold text-sky-200 flex items-center gap-1.5">
                  <CloudSun className="h-4 w-4 text-sky-300" />
                  <span>Live Community Mood Weather</span>
                </div>
                <span className="text-[11px] text-white/45">
                  {posts.length} active vibes
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {moodStats.map((stat) => (
                  <button
                    key={stat.mood}
                    type="button"
                    disabled={isGuest}
                    onClick={() => setSelectedMood(stat.mood)}
                    className="rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-2.5 text-left transition cursor-pointer disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold truncate mb-1.5">
                      <span className="truncate">{stat.mood}</span>
                      <span className="text-sky-200 tabular-nums ml-1">
                        {stat.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(8, stat.pct)}%` }}
                        className="h-full rounded-full liquid-accent-btn"
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isGuest && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-2 mb-8">
              {exploreMoods.map((mood) => {
                const active = selectedMood === mood;
                const style = getMoodStyle(mood);
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setSelectedMood(mood)}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap border active:scale-95 transition cursor-pointer ${
                      active
                        ? style.activePill
                        : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          )}
        </FadeIn>

        {loading || !authReady ? (
          <div className="space-y-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-card rounded-3xl p-6 animate-pulse space-y-4"
              >
                <div className="flex justify-between">
                  <div className="h-4 w-24 rounded bg-white/10" />
                  <div className="h-4 w-20 rounded bg-white/10" />
                </div>
                <div className="h-5 w-3/4 rounded bg-white/10" />
                <div className="h-40 rounded-2xl bg-white/10" />
              </div>
            ))}
          </div>
        ) : rankedExplore.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50 flex flex-col items-center gap-2">
            <Sparkles className="h-6 w-6 text-sky-300" />
            <span>No trending vibes available yet</span>
          </FadeIn>
        ) : (
          <div className="space-y-5">
            {rankedExplore.map(({ post, reason }, index) => (
              <FeedPost
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                refreshPosts={loadPosts}
                rankBadge={index + 1}
                recommendReason={!isGuest ? reason : undefined}
                readOnly={isGuest}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
