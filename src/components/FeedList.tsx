"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import { getSafeUser, supabase } from "@/lib/supabase";
import { MOOD_OPTIONS, getMoodStyle } from "@/lib/moods";
import FeedPost, { type FeedPostItem } from "./FeedPost";
import { FadeIn } from "./MotionPrimitives";

export default function FeedList() {
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(true);
  const [currentUserId, setCurrentUserId] = useState("");
  const [tab, setTab] = useState<"following" | "foryou">("foryou");
  const [selectedMood, setSelectedMood] = useState("All");

  const loadPosts = useCallback(async () => {
    try {
      const user = await getSafeUser();

      if (!user) {
        setIsSignedIn(false);
        return;
      }

      setIsSignedIn(true);
      setCurrentUserId(user.id);

      let query = supabase
        .from("posts")
        .select(
          "*, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id)"
        )
        .order("id", { ascending: false })
        .limit(50);

      if (tab === "following") {
        const { data: follows } = await supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", user.id);

        const ids = follows?.map((item) => item.following_id) || [];
        ids.push(user.id);
        query = query.in("user_id", ids);
      }

      const { data } = await query;
      setPosts((data as FeedPostItem[]) || []);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadPosts();

    const channel = supabase
      .channel("feed-realtime")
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_comments" },
        () => loadPosts()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  const filteredPosts =
    selectedMood === "All"
      ? posts
      : posts.filter((p) => p.mood === selectedMood);

  if (loading) {
    return (
      <div className="space-y-5">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="glass-card rounded-3xl p-6 animate-pulse space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white/10" />
              <div className="h-4 w-32 rounded bg-white/10" />
            </div>
            <div className="h-4 w-4/5 rounded bg-white/10" />
            <div className="h-44 rounded-2xl bg-white/10" />
          </div>
        ))}
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <FadeIn className="glass-card rounded-3xl p-8 text-center space-y-4">
        <div className="text-4xl">🔐</div>
        <h2 className="text-xl font-bold">Sign in to view your feed</h2>
        <p className="text-sm text-white/55">
          Follow friends, react to vibes, and share your own moments.
        </p>
        <Link
          href="/login"
          className="inline-block bg-white text-black px-6 py-3 rounded-xl font-bold text-sm hover:bg-white/90 transition"
        >
          Continue to Sign In
        </Link>
      </FadeIn>
    );
  }

  return (
    <div className="space-y-5">
      {/* Feed Mode + Mood Filter Bar */}
      <div className="space-y-3">
        <div className="inline-flex rounded-2xl bg-white/5 border border-white/10 p-1">
          <button
            type="button"
            onClick={() => setTab("foryou")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
              tab === "foryou"
                ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-md shadow-purple-500/20"
                : "text-white/60 hover:text-white"
            }`}
          >
            ✨ For You
          </button>
          <button
            type="button"
            onClick={() => setTab("following")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
              tab === "following"
                ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-md shadow-purple-500/20"
                : "text-white/60 hover:text-white"
            }`}
          >
            👥 Following
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {["All", ...MOOD_OPTIONS].map((m) => {
            const active = selectedMood === m;
            const style = getMoodStyle(m);
            return (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMood(m)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border active:scale-95 transition cursor-pointer ${
                  active
                    ? style.activePill
                    : "border-white/10 bg-white/5 text-white/65 hover:bg-white/10"
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </div>

      {filteredPosts.length === 0 && (
        <FadeIn className="glass-card rounded-3xl p-8 sm:p-10 text-center space-y-4">
          <div className="text-4xl">🚀</div>
          <h2 className="text-xl font-bold">
            {tab === "following"
              ? "Your Following feed is quiet"
              : "No vibes in this mood yet"}
          </h2>
          <p className="text-sm text-white/55 max-w-sm mx-auto">
            {tab === "following"
              ? "Switch to For You or discover people to follow!"
              : "Be the first to share a vibe in this mood above."}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            {tab === "following" && (
              <button
                type="button"
                onClick={() => setTab("foryou")}
                className="bg-purple-500/20 border border-purple-400/30 hover:bg-purple-500/30 px-4 py-2 rounded-xl text-sm font-semibold text-purple-200 transition cursor-pointer"
              >
                ✨ Switch to For You
              </button>
            )}
            <Link
              href="/search"
              className="bg-white/10 hover:bg-white/15 px-4 py-2 rounded-xl text-sm font-semibold transition"
            >
              🔎 Find People
            </Link>
          </div>
        </FadeIn>
      )}

      <AnimatePresence initial={false}>
        {filteredPosts.map((post) => (
          <FeedPost
            key={post.id}
            post={post}
            currentUserId={currentUserId}
            refreshPosts={loadPosts}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
