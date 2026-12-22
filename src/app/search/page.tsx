"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, Sparkles, Users, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { hydratePostAuthors } from "@/lib/hydratePosts";
import { recordSearchSignal } from "@/lib/recommendation";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import FeedPost, { type FeedPostItem } from "@/components/FeedPost";
import { FadeIn } from "@/components/MotionPrimitives";

type Profile = {
  id: string;
  username: string;
  avatar: string;
  bio?: string;
};

type SearchTab = "users" | "vibes";

export default function SearchPage() {
  return (
    <AuthGate
      icon="🔎"
      title="Sign in to search VibeSpace"
      description="Searching usernames, browsing member profiles, and finding vibes requires signing in with Google."
    >
      <SearchContent />
    </AuthGate>
  );
}

function SearchContent() {
  const { user } = useAuth();
  const [tab, setTab] = useState<SearchTab>("users");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<Profile[]>([]);
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = useCallback(async () => {
    const trimmed = search.trim();
    if (!trimmed) {
      setUsers([]);
      setPosts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      recordSearchSignal(trimmed, tab);
      if (tab === "users") {
        const { data } = await supabase
          .from("profiles")
          .select("*")
          .ilike("username", `%${trimmed}%`)
          .limit(25);
        setUsers(data || []);
      } else {
        const { data } = await supabase
          .from("posts")
          .select(
            "*, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id)"
          )
          .or(`text.ilike.%${trimmed}%,mood.ilike.%${trimmed}%`)
          .order("id", { ascending: false })
          .limit(25);
        const hydrated = await hydratePostAuthors(
          (data as FeedPostItem[]) || []
        );
        setPosts(hydrated);
      }
    } finally {
      setLoading(false);
    }
  }, [search, tab]);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setUsers([]);
      setPosts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(() => {
      runSearch();
    }, 220);

    return () => clearTimeout(timer);
  }, [runSearch, search, tab]);

  return (
    <main className="min-h-dvh px-3 sm:px-6 pt-0 sm:pt-5 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2 flex items-center gap-3">
            <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-2xl liquid-pill inline-flex items-center justify-center text-sky-200 shrink-0">
              <Search className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span>Search VibeSpace</span>
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-5 sm:mb-6">
            Find people to follow or discover vibes by keyword and mood.
          </p>

          <div className="inline-flex rounded-2xl bg-white/5 border border-white/10 p-1 mb-5 gap-1">
            {(
              [
                { id: "users", label: "People", Icon: Users },
                { id: "vibes", label: "Vibes", Icon: Sparkles },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  vibrateTap(8);
                  setTab(item.id);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  tab === item.id
                    ? "liquid-accent-btn text-white"
                    : "text-white/60 hover:text-white"
                }`}
              >
                <item.Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="relative mb-8">
            <Search className="h-4 w-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === "users"
                  ? "Search usernames..."
                  : "Search vibes, captions, or moods..."
              }
              className="w-full glass-card rounded-2xl pl-12 pr-14 py-4 text-sm sm:text-base text-white placeholder:text-white/35 focus:border-sky-400/60 outline-none transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-4 top-1/2 -translate-y-1/2 h-7 w-7 text-white/60 hover:text-white bg-white/10 rounded-full inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </FadeIn>

        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-card rounded-2xl p-4 flex items-center gap-4 animate-pulse"
              >
                <div className="h-12 w-12 rounded-full bg-white/10" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-36 rounded bg-white/10" />
                  <div className="h-3 w-48 rounded bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading &&
          search.trim() &&
          ((tab === "users" && users.length === 0) ||
            (tab === "vibes" && posts.length === 0)) && (
            <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50">
              No {tab === "users" ? "people" : "vibes"} matching &ldquo;
              {search.trim()}&rdquo;
            </FadeIn>
          )}

        {!loading && !search.trim() && (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50 text-sm sm:text-base flex flex-col items-center gap-2">
            <Sparkles className="h-6 w-6 text-sky-300" />
            <span>
              {tab === "users"
                ? "Start typing a name to discover people on VibeSpace"
                : "Type a keyword or mood (e.g. chill, travel, music) to tune your recommendations"}
            </span>
          </FadeIn>
        )}

        {!loading && tab === "users" && users.length > 0 && (
          <div className="space-y-3">
            {users.map((profile) => (
              <Link
                key={profile.id}
                href={`/user/${profile.id}`}
                onClick={() => vibrateTap(6)}
                className="block glass-card glass-card-hover rounded-2xl p-4 flex items-center justify-between gap-4 active:scale-[0.99] transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar
                    src={profile.avatar}
                    name={profile.username}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="text-base sm:text-lg font-bold truncate">
                      {profile.username}
                    </div>
                    <p className="text-xs sm:text-sm text-white/50 truncate">
                      {profile.bio || "View profile"}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-200 shrink-0">
                  <span>Profile</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        )}

        {!loading && tab === "vibes" && posts.length > 0 && (
          <div className="space-y-6">
            {posts.map((post) => (
              <FeedPost
                key={post.id}
                post={post}
                currentUserId={user?.id || ""}
                refreshPosts={runSearch}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
