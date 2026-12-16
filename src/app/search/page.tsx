"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

type Profile = {
  id: string;
  username: string;
  avatar: string;
  bio?: string;
};

export default function SearchPage() {
  return (
    <AuthGate
      icon="🔎"
      title="Sign in to search people"
      description="Searching usernames and browsing member profiles requires signing in with Google."
    >
      <SearchContent />
    </AuthGate>
  );
}

function SearchContent() {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setUsers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(async () => {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .ilike("username", `%${trimmed}%`)
        .limit(25);

      setUsers(data || []);
      setLoading(false);
    }, 220);

    return () => clearTimeout(timer);
  }, [search]);

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2">
            🔎 Search Users
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-6 sm:mb-8">
            Find people to follow, view vibes, or start a conversation.
          </p>

          <div className="relative mb-8">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none">
              🔎
            </span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search usernames..."
              className="w-full glass-card rounded-2xl pl-12 pr-12 py-4 text-sm sm:text-base text-white placeholder:text-white/35 focus:border-purple-400/60 outline-none transition"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-white/50 hover:text-white bg-white/10 px-2.5 py-1 rounded-full cursor-pointer"
              >
                Clear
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

        {!loading && search.trim() && users.length === 0 && (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50">
            No users matching &ldquo;{search.trim()}&rdquo;
          </FadeIn>
        )}

        {!loading && !search.trim() && (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/45 text-sm sm:text-base">
            Start typing a name to discover people on VibeSpace ✨
          </FadeIn>
        )}

        {!loading && users.length > 0 && (
          <StaggerContainer className="space-y-3">
            {users.map((user) => (
              <StaggerItem key={user.id}>
                <Link href={`/user/${user.id}`}>
                  <motion.div
                    whileHover={{ x: 4 }}
                    transition={springSnappy}
                    className="glass-card glass-card-hover rounded-2xl p-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar src={user.avatar} name={user.username} size="lg" />
                      <div className="min-w-0">
                        <div className="text-base sm:text-lg font-bold truncate">
                          {user.username}
                        </div>
                        <p className="text-xs sm:text-sm text-white/50 truncate">
                          {user.bio || "View profile"}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-purple-300 shrink-0">
                      Profile →
                    </span>
                  </motion.div>
                </Link>
              </StaggerItem>
            ))}
          </StaggerContainer>
        )}
      </div>
    </main>
  );
}
