"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import type { User } from "@supabase/supabase-js";
import { getSafeUser, startGoogleSignIn, supabase } from "@/lib/supabase";
import { MOOD_OPTIONS, getMoodStyle, type Mood } from "@/lib/moods";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
} from "@/components/MotionPrimitives";

const moodShowcase: Record<
  Mood,
  { author: string; text: string; stats: string }
> = {
  "🌙 Midnight Thoughts": {
    author: "Aarav · 2:14 AM",
    text: "City lights, lo-fi beats, and finally feeling at peace with how fast this year moved.",
    stats: "❤️ 84 · 🔥 29 · 🌙 46",
  },
  "🔥 Motivated": {
    author: "Maya · 7:40 AM",
    text: "Day 12 of showing up before everyone else wakes up. Small wins stack fast.",
    stats: "🔥 112 · ❤️ 61 · 🫂 19",
  },
  "😌 Peaceful": {
    author: "Kabir · Golden Hour",
    text: "Phone on silent, chai on the balcony, watching the sky turn violet.",
    stats: "❤️ 95 · 🌙 31 · 🫂 24",
  },
  "😂 Funny": {
    author: "Riya · 5 mins ago",
    text: "Told myself 'one quick nap' and woke up wondering what century it was.",
    stats: "😂 143 · ❤️ 72 · 🔥 18",
  },
  "💔 Heartbroken": {
    author: "Anonymous Vibe",
    text: "Crazy how someone goes from your daily notification to a stranger you scroll past.",
    stats: "🫂 98 · ❤️ 64 · 😭 41",
  },
  "😤 Frustrated": {
    author: "Dev · Late Night",
    text: "Fixed one bug, unlocked three secret boss bugs. We go again tomorrow.",
    stats: "🫂 53 · 🔥 28 · 😂 34",
  },
};

const highlights = [
  {
    icon: "🎭",
    title: "Mood-Coded Feeds",
    desc: "Every vibe carries its own mood aura. Filter For You, Following, and Trending moods effortlessly.",
  },
  {
    icon: "🎨",
    title: "Custom DM Themes",
    desc: "Personalize every 1-on-1 chat with 8 luxury themes, custom wallpapers, voice notes, and 1-min video clips.",
  },
  {
    icon: "⚡",
    title: "Realtime Everything",
    desc: "Live typing indicators, online presence, instant reactions, 15-min edit windows, and saved bookmarks.",
  },
];

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeMood, setActiveMood] = useState<Mood>("🌙 Midnight Thoughts");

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
    const { error } = await startGoogleSignIn("/post");
    if (error) {
      setAuthError(error);
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const displayName =
    user?.user_metadata?.full_name || user?.email || "Vibe Explorer";

  const activeShowcase = moodShowcase[activeMood];
  const activeMoodStyle = getMoodStyle(activeMood);

  return (
    <main className="min-h-dvh flex flex-col justify-center px-4 sm:px-6 py-12 sm:py-16">
      <div className="max-w-5xl mx-auto w-full text-center">
        <FadeIn>
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/30 bg-purple-500/10 px-4 py-1.5 text-xs sm:text-sm font-medium text-purple-200 mb-6">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Your mood-driven social universe</span>
          </div>

          <h1 className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight mb-5 leading-[1.03]">
            <span className="bg-gradient-to-r from-white via-purple-100 to-pink-200 bg-clip-text text-transparent">
              VibeSpace
            </span>{" "}
            <span className="inline-block">✨</span>
          </h1>

          <p className="text-lg sm:text-2xl text-white/80 mb-3 max-w-2xl mx-auto font-medium">
            Share real moods. Connect in custom-themed chats.
          </p>

          <p className="text-sm sm:text-base text-white/45 mb-8 max-w-lg mx-auto">
            Tap any mood below to preview the feed, or sign in with Google to post, react, and message in real time.
          </p>
        </FadeIn>

        {/* Interactive Mood Selector + Live Preview Card */}
        <FadeIn delay={0.08}>
          <div className="flex justify-center gap-2 sm:gap-2.5 flex-wrap mb-6">
            {MOOD_OPTIONS.map((mood) => {
              const active = activeMood === mood;
              const style = getMoodStyle(mood);
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => setActiveMood(mood)}
                  className={`px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium border active:scale-95 transition cursor-pointer ${
                    active
                      ? style.activePill
                      : "glass-card text-white/75 hover:text-white"
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>

          <div className="glass-card rounded-3xl p-5 sm:p-6 max-w-xl mx-auto mb-10 text-left relative overflow-hidden">
            <div
              className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${activeMoodStyle.cardGlow}`}
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${activeMoodStyle.badge}`}
                >
                  {activeMood}
                </span>
                <span className="text-xs text-white/45">
                  {activeShowcase.author}
                </span>
              </div>
              <p className="text-sm sm:text-base text-white/95 leading-relaxed mb-3">
                &ldquo;{activeShowcase.text}&rdquo;
              </p>
              <div className="text-xs text-white/50">{activeShowcase.stats}</div>
            </div>
          </div>
        </FadeIn>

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
                type="button"
                onClick={logout}
                className="mt-4 text-xs text-red-300/80 hover:text-red-300 underline-offset-4 hover:underline cursor-pointer"
              >
                Sign out of account
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row justify-center items-center gap-3 sm:gap-4 mb-12">
              <button
                type="button"
                disabled={authLoading}
                onClick={signInWithGoogle}
                className="w-full sm:w-auto min-h-[50px] bg-white text-black px-7 py-3.5 rounded-2xl font-bold text-base shadow-xl shadow-white/10 hover:bg-white/95 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                {authLoading ? "Connecting..." : "Continue with Google"}
              </button>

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

              {!Capacitor.isNativePlatform() && (
                <a
                  href="https://github.com/ashishfogawat3208-oss/vibespace/releases/download/android-latest/VibeSpace.apk"
                  className="w-full sm:w-auto border border-purple-400/30 bg-purple-500/15 hover:bg-purple-500/25 px-6 py-3.5 rounded-2xl font-semibold text-base text-purple-200 transition"
                >
                  📲 Download Android APK
                </a>
              )}
            </div>
          )}
        </FadeIn>

        <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left mt-4">
          {highlights.map((item) => (
            <StaggerItem key={item.title}>
              <div className="glass-card glass-card-hover rounded-3xl p-6 h-full">
                <div className="h-11 w-11 rounded-2xl bg-purple-500/15 border border-purple-400/25 flex items-center justify-center text-2xl mb-4">
                  {item.icon}
                </div>
                <h3 className="font-bold text-base sm:text-lg mb-1.5">
                  {item.title}
                </h3>
                <p className="text-sm text-white/55 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </main>
  );
}
