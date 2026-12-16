"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { getSafeUser, supabase } from "@/lib/supabase";
import Navbar from "@/components/Navbar";
import FeedPost, { type FeedPostItem } from "@/components/FeedPost";
import { FadeIn, springSnappy } from "@/components/MotionPrimitives";

const GUEST_PREVIEW_LIMIT = 6;

const moodOptions = [
  "All",
  "💔 Heartbroken",
  "😌 Peaceful",
  "🔥 Motivated",
  "🌙 Midnight Thoughts",
  "😂 Funny",
  "😤 Frustrated",
];

export default function ExplorePage() {
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedMood, setSelectedMood] = useState("All");

  const loadPosts = useCallback(async () => {
    try {
      const user = await getSafeUser();
      const uid = user?.id || "";
      setCurrentUserId(uid);

      const selectCols = uid
        ? "id, user_id, text, mood, username, avatar, image_url, created_at, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id)"
        : "id, user_id, text, mood, username, avatar, image_url, created_at, post_reactions(user_id, reaction)";

      const { data, error } = await supabase.from("posts").select(selectCols);

      if (!error && data) {
        const sortedPosts = [...(data as unknown as FeedPostItem[])].sort(
          (a, b) => {
            const scoreA = a.post_reactions?.length ?? 0;
            const scoreB = b.post_reactions?.length ?? 0;
            if (scoreB !== scoreA) return scoreB - scoreA;
            return b.id - a.id;
          }
        );

        setPosts(uid ? sortedPosts : sortedPosts.slice(0, GUEST_PREVIEW_LIMIT));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();

    const channel = supabase
      .channel("explore-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "posts" },
        () => loadPosts()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_reactions" },
        () => loadPosts()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  const isGuest = !loading && !currentUserId;

  const filteredPosts =
    isGuest || selectedMood === "All"
      ? posts
      : posts.filter((post) => post.mood === selectedMood);

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-4xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2">
            Trending Vibes 📈
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-6">
            {isGuest
              ? "Limited read-only preview — sign in with Google for full access."
              : "Discover, like, save, and comment on the top vibes across VibeSpace."}
          </p>

          {isGuest && (
            <div className="glass-card rounded-2xl border-purple-400/35 bg-purple-500/10 p-4 sm:p-5 mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-purple-200">
                  🔒 Read-Only Guest Preview
                </div>
                <p className="text-xs sm:text-sm text-white/65 mt-0.5">
                  Showing up to {GUEST_PREVIEW_LIMIT} trending vibes. Sign in with Google to react, comment, search people, and message.
                </p>
              </div>
              <Link
                href="/login"
                className="bg-white text-black px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm hover:bg-white/90 transition text-center shrink-0"
              >
                Continue with Google
              </Link>
            </div>
          )}

          {!isGuest && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-2 mb-8">
              {moodOptions.map((mood) => {
                const active = selectedMood === mood;
                return (
                  <button
                    key={mood}
                    onClick={() => setSelectedMood(mood)}
                    className={`relative px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap border transition cursor-pointer ${
                      active
                        ? "border-purple-400/50 text-white"
                        : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="explore-mood-pill"
                        transition={springSnappy}
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 -z-10 shadow-lg shadow-purple-500/25"
                      />
                    )}
                    {mood}
                  </button>
                );
              })}
            </div>
          )}
        </FadeIn>

        {loading ? (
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
        ) : filteredPosts.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50">
            No trending vibes available yet ✨
          </FadeIn>
        ) : (
          <div className="space-y-5">
            <AnimatePresence initial={false}>
              {filteredPosts.map((post, index) => (
                <FeedPost
                  key={post.id}
                  post={post}
                  currentUserId={currentUserId}
                  refreshPosts={loadPosts}
                  rankBadge={index + 1}
                  readOnly={isGuest}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </main>
  );
}
