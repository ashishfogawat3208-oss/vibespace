"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Lock, RefreshCw, Search, Sparkles, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { MOOD_OPTIONS, getMoodStyle } from "@/lib/moods";
import { vibrateTap } from "@/lib/haptics";
import { hydratePostAuthors } from "@/lib/hydratePosts";
import FeedPost, { type FeedPostItem } from "./FeedPost";
import { FadeIn } from "./MotionPrimitives";

export default function FeedList() {
  const { user, authReady } = useAuth();
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"following" | "foryou">("foryou");
  const [selectedMood, setSelectedMood] = useState("All");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadPosts = useCallback(
    async (silent = false) => {
      if (!authReady) return;
      if (!user) {
        setLoading(false);
        return;
      }

      if (!silent) setRefreshing(true);

      try {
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
        const hydrated = await hydratePostAuthors(
          (data as FeedPostItem[]) || []
        );
        setPosts(hydrated);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authReady, tab, user]
  );

  useEffect(() => {
    loadPosts(true);

    const scheduleReload = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        loadPosts(true);
      }, 350);
    };

    const channel = supabase
      .channel("feed-realtime")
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_comments" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  const filteredPosts =
    selectedMood === "All"
      ? posts
      : posts.filter((p) => p.mood === selectedMood);

  if (loading || !authReady) {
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

  if (!user) {
    return (
      <FadeIn className="glass-card rounded-3xl p-8 text-center space-y-4">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-200">
          <Lock className="h-7 w-7" />
        </div>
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
      {/* Feed Mode + Refresh + Mood Filter Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl bg-white/5 border border-white/10 p-1">
            <button
              type="button"
              onClick={() => {
                vibrateTap(8);
                setTab("foryou");
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                tab === "foryou"
                  ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-md shadow-purple-500/20"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>For You</span>
            </button>
            <button
              type="button"
              onClick={() => {
                vibrateTap(8);
                setTab("following");
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                tab === "following"
                  ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-md shadow-purple-500/20"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Following</span>
            </button>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              vibrateTap(8);
              loadPosts(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-xs font-semibold text-white/75 active:scale-95 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>{refreshing ? "Syncing..." : "Refresh"}</span>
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
          <div className="mx-auto h-14 w-14 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-200">
            <Sparkles className="h-7 w-7" />
          </div>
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
                onClick={() => {
                  vibrateTap(8);
                  setTab("foryou");
                }}
                className="inline-flex items-center gap-1.5 bg-purple-500/20 border border-purple-400/30 hover:bg-purple-500/30 px-4 py-2 rounded-xl text-sm font-semibold text-purple-200 transition cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>Switch to For You</span>
              </button>
            )}
            <Link
              href="/search"
              onClick={() => vibrateTap(8)}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 px-4 py-2 rounded-xl text-sm font-semibold transition"
            >
              <Search className="h-4 w-4" />
              <span>Find People</span>
            </Link>
          </div>
        </FadeIn>
      )}

      {filteredPosts.map((post) => (
        <FeedPost
          key={post.id}
          post={post}
          currentUserId={user.id}
          refreshPosts={() => loadPosts(true)}
        />
      ))}
    </div>
  );
}
