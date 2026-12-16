"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type { User } from "@supabase/supabase-js";
import { getSafeUser, supabase } from "@/lib/supabase";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

const moods = [
  "💔 Heartbroken",
  "😌 Peaceful",
  "🔥 Motivated",
  "🌙 Midnight Thoughts",
  "😂 Funny",
  "😤 Frustrated",
];

const highlights = [
  {
    icon: "🎭",
    title: "Mood-First Posts",
    desc: "Tag every post with how you actually feel and filter trending vibes by mood.",
  },
  {
    icon: "📸",
    title: "Visual Moments",
    desc: "Upload photos directly to your feed or drop snapshots right inside chats.",
  },
  {
    icon: "⚡",
    title: "Realtime DMs",
    desc: "Instant replies, edits, seen receipts, and live feed updates powered by Supabase.",
  },
];

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const syncProfile = async (currentUser: User) => {
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("id", currentUser.id)
          .single();

        if (!profile) {
          await supabase.from("profiles").insert([
            {
              id: currentUser.id,
              username:
                currentUser.user_metadata?.full_name || currentUser.email,
              avatar: currentUser.user_metadata?.avatar_url || "",
              bio: "",
            },
          ]);
        }
      } catch {
        // Ignore non-fatal profile sync error on home screen
      }
    };

    getSafeUser().then((currentUser) => {
      if (!active) return;
      setUser(currentUser);
      if (currentUser) {
        syncProfile(currentUser);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        syncProfile(nextUser);
      }
    });

    const onPageShow = () => setAuthLoading(false);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      active = false;
      window.removeEventListener("pageshow", onPageShow);
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/post`,
        },
      });
      if (error) {
        setAuthError(error.message);
        setAuthLoading(false);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Could not start Google sign-in."
      );
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const displayName =
    user?.user_metadata?.full_name || user?.email || "Vibe Explorer";

  return (
    <main className="min-h-dvh flex flex-col justify-center px-4 sm:px-6 py-12 sm:py-16">
      <div className="max-w-4xl mx-auto w-full text-center">
        <FadeIn>
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/30 bg-purple-500/10 px-4 py-1.5 text-xs sm:text-sm font-medium text-purple-200 mb-6">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Your mood-driven social space</span>
          </div>

          <h1 className="text-5xl sm:text-7xl font-black tracking-tight mb-5">
            <span className="bg-gradient-to-r from-white via-purple-100 to-pink-200 bg-clip-text text-transparent">
              VibeSpace
            </span>{" "}
            <span className="inline-block">✨</span>
          </h1>

          <p className="text-lg sm:text-2xl text-white/75 mb-3 max-w-xl mx-auto">
            Share your vibes without fear.
          </p>

          <p className="text-sm sm:text-base text-white/45 mb-8 max-w-lg mx-auto">
            Express emotions, share moments with friends, and discover trending moods in real time.
          </p>
        </FadeIn>

        <StaggerContainer className="flex justify-center gap-2 sm:gap-3 flex-wrap mb-10">
          {moods.map((mood) => (
            <StaggerItem key={mood}>
              <motion.span
                whileHover={{ y: -3, scale: 1.05 }}
                transition={springSnappy}
                className="inline-block glass-card px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm text-white/85 cursor-default"
              >
                {mood}
              </motion.span>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <FadeIn delay={0.15}>
          {authError && (
            <div className="mb-4 max-w-md mx-auto rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm text-red-200">
              {authError}
            </div>
          )}

          {user ? (
            <div className="glass-card rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto mb-12">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6">
                <Avatar
                  src={user.user_metadata?.avatar_url}
                  name={displayName}
                  size="lg"
                />
                <div className="text-center sm:text-left">
                  <p className="text-xs uppercase tracking-wider text-purple-300 font-semibold">
                    Signed in
                  </p>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    Welcome back, {displayName} 👋
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Link
                  href="/post"
                  className="bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-95 px-4 py-3 rounded-xl font-semibold text-sm transition shadow-lg shadow-purple-500/25"
                >
                  ✨ Share Post
                </Link>
                <Link
                  href="/explore"
                  className="bg-white/10 hover:bg-white/15 px-4 py-3 rounded-xl font-medium text-sm transition"
                >
                  📈 Explore
                </Link>
                <Link
                  href="/messages"
                  className="bg-white/10 hover:bg-white/15 px-4 py-3 rounded-xl font-medium text-sm transition"
                >
                  💬 Messages
                </Link>
                <Link
                  href="/profile"
                  className="bg-white/10 hover:bg-white/15 px-4 py-3 rounded-xl font-medium text-sm transition"
                >
                  👤 Profile
                </Link>
              </div>

              <button
                onClick={logout}
                className="mt-4 text-xs text-red-300/80 hover:text-red-300 underline-offset-4 hover:underline cursor-pointer"
              >
                Sign out of account
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row justify-center items-center gap-3 sm:gap-4 mb-12">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                transition={springSnappy}
                disabled={authLoading}
                onClick={signInWithGoogle}
                className="w-full sm:w-auto bg-white text-black px-7 py-3.5 rounded-2xl font-bold text-base shadow-xl shadow-white/10 hover:bg-white/95 transition cursor-pointer disabled:opacity-60"
              >
                {authLoading ? "Connecting..." : "Continue with Google"}
              </motion.button>

              <Link
                href="/login"
                className="w-full sm:w-auto glass-card hover:bg-white/10 px-7 py-3.5 rounded-2xl font-semibold text-base transition"
              >
                Login Page
              </Link>

              <Link
                href="/explore"
                className="w-full sm:w-auto glass-card hover:bg-white/10 px-7 py-3.5 rounded-2xl font-semibold text-base text-purple-200 transition"
              >
                Explore Preview (Read-Only) →
              </Link>
            </div>
          )}
        </FadeIn>

        <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left mt-4">
          {highlights.map((item) => (
            <StaggerItem key={item.title}>
              <motion.div
                whileHover={{ y: -4 }}
                transition={springSnappy}
                className="glass-card glass-card-hover rounded-2xl p-5 h-full"
              >
                <div className="text-2xl mb-3">{item.icon}</div>
                <h3 className="font-bold text-base mb-1">{item.title}</h3>
                <p className="text-sm text-white/55 leading-relaxed">
                  {item.desc}
                </p>
              </motion.div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </main>
  );
}
