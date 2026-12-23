"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Compass, Lock, Search, X } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import FeedPost, { type FeedPostItem } from "@/components/FeedPost";
import { useAuth } from "@/components/AuthProvider";
import { FadeIn } from "@/components/MotionPrimitives";
import { hydratePostAuthors } from "@/lib/hydratePosts";
import { MOOD_OPTIONS, getMoodStyle } from "@/lib/moods";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

type SavedRow = {
  id: number;
  post_id: number;
  posts: FeedPostItem | null;
};

export default function SavedPage() {
  return (
    <AuthGate
      icon="🔖"
      title="Sign in to view saved vibes"
      description="Your saved bookmarks are private to your account."
    >
      <SavedContent />
    </AuthGate>
  );
}

function SavedContent() {
  const { user, authReady } = useAuth();
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(true);
  const [selectedMood, setSelectedMood] = useState("All");
  const [savedQuery, setSavedQuery] = useState("");

  const loadSaved = useCallback(async () => {
    if (!authReady) return;
    try {
      if (!user) {
        setIsSignedIn(false);
        return;
      }

      setIsSignedIn(true);
      setCurrentUserId(user.id);

      const { data } = await supabase
        .from("saved_posts")
        .select(
          "id, post_id, posts(*, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id))"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      const items = ((data as unknown as SavedRow[]) || [])
        .map((row) => row.posts)
        .filter((p): p is FeedPostItem => Boolean(p));

      const hydrated = await hydratePostAuthors(items);
      setPosts(hydrated);
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    loadSaved();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadSaved();
      }, 300);
    };

    const channel = supabase
      .channel("saved-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "saved_posts" },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_reactions" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [loadSaved]);

  return (
    <main className="min-h-dvh px-2.5 sm:px-6 pt-0 sm:pt-4 pb-24 md:pb-12">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2 flex items-center gap-3">
            <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 inline-flex items-center justify-center text-amber-200 shrink-0">
              <Bookmark className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span>Saved Vibes</span>
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-8">
            Your personal collection of bookmarked posts.
          </p>
        </FadeIn>

        {loading ? (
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
              </div>
            ))}
          </div>
        ) : !isSignedIn ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-200">
              <Lock className="h-7 w-7" />
            </div>
            <p className="text-white/60">Sign in to view your saved posts.</p>
            <Link
              href="/login"
              className="inline-block bg-white text-black px-6 py-3 rounded-xl font-bold text-sm"
            >
              Sign In
            </Link>
          </FadeIn>
        ) : posts.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-200">
              <Bookmark className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-bold">No saved vibes yet</h2>
            <p className="text-sm text-white/55">
              Tap &ldquo;Save&rdquo; on any post in your Feed or Explore to bookmark it here.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 bg-purple-500 hover:bg-purple-400 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              <Compass className="h-4 w-4" />
              <span>Browse Explore</span>
            </Link>
          </FadeIn>
        ) : (
          <div className="space-y-5">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <input
                value={savedQuery}
                onChange={(e) => setSavedQuery(e.target.value)}
                placeholder="Search saved vibes or authors..."
                className="w-full glass-card rounded-2xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-sky-400/60 outline-none"
              />
              {savedQuery && (
                <button
                  type="button"
                  onClick={() => setSavedQuery("")}
                  aria-label="Clear saved filter"
                  className="absolute right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-white/10 inline-flex items-center justify-center text-white/70 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {["All", ...MOOD_OPTIONS].map((m) => {
                const active = selectedMood === m;
                const style = getMoodStyle(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      vibrateTap(6);
                      setSelectedMood(m);
                    }}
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
            {(selectedMood === "All"
              ? posts
              : posts.filter((p) => p.mood === selectedMood)
            )
              .filter((p) => {
                const q = savedQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  (p.text || "").toLowerCase().includes(q) ||
                  (p.username || "").toLowerCase().includes(q) ||
                  (p.mood || "").toLowerCase().includes(q)
                );
              })
              .map((post) => (
                <FeedPost
                  key={post.id}
                  post={post}
                  currentUserId={currentUserId}
                  refreshPosts={loadSaved}
                />
              ))}
          </div>
        )}
      </div>
    </main>
  );
}
