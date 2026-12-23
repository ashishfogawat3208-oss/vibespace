"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import { Compass, Download, Palette, Plus, Sparkles, Zap } from "lucide-react";
import { startGoogleSignIn } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { MOOD_OPTIONS, getMoodStyle, type Mood } from "@/lib/moods";
import FeedList from "@/components/FeedList";
import { APP_VERSION, APP_VERSION_LABEL } from "@/lib/appVersion";
import Navbar from "@/components/Navbar";
import StoriesBar from "@/components/StoriesBar";
import VibeLogo from "@/components/VibeLogo";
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
    Icon: Sparkles,
    title: "Mood-Coded Feeds",
    desc: "Every vibe carries its own mood aura. Filter For You, Following, and Trending moods effortlessly.",
  },
  {
    Icon: Palette,
    title: "Custom DM Themes",
    desc: "Personalize every 1-on-1 chat with 8 luxury themes, custom wallpapers, voice notes, and 1-min video clips.",
  },
  {
    Icon: Zap,
    title: "Realtime Everything",
    desc: "Live typing indicators, online presence, instant reactions, 15-min edit windows, and saved bookmarks.",
  },
];

export default function HomePage() {
  const { user, authReady } = useAuth();
  const [isNative, setIsNative] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeMood, setActiveMood] = useState<Mood>("🌙 Midnight Thoughts");

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform());

    const onPageShow = () => setAuthLoading(false);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  const signInWithGoogle = async () => {
    vibrateTap(12);
    setAuthError(null);
    setAuthLoading(true);
    const { error } = await startGoogleSignIn("/");
    if (error) {
      setAuthError(error);
      setAuthLoading(false);
    }
  };

  const activeShowcase = moodShowcase[activeMood];
  const activeMoodStyle = getMoodStyle(activeMood);

  // Avoid flashing the signed-out hero before cached session resolves
  if (!authReady) {
    return (
      <main className="min-h-dvh px-3 sm:px-6 pt-safe pb-24 flex flex-col">
        <div className="max-w-2xl mx-auto w-full pt-3 sm:pt-5 space-y-5">
          <div className="glass-card rounded-2xl h-14 animate-pulse" />
          <div className="glass-card rounded-3xl p-5 animate-pulse space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-white/10" />
              <div className="space-y-2">
                <div className="h-4 w-32 rounded bg-white/10" />
                <div className="h-3 w-20 rounded bg-white/10" />
              </div>
            </div>
            <div className="h-20 rounded-2xl bg-white/5" />
          </div>
        </div>
      </main>
    );
  }

  // Authenticated experience: full-screen fit Feed with dedicated + Post action
  if (user) {
    return (
      <main className="min-h-dvh px-2.5 sm:px-6 pt-0 sm:pt-4 pb-24 md:pb-12">
        <div className="max-w-3xl mx-auto">
          <Navbar />

          <FadeIn>
            <StoriesBar />
          </FadeIn>

          <FeedList />
        </div>

        {/* Dedicated Quick Create Post Floating Button (Mobile/APK) */}
        <Link
          href="/post"
          onClick={() => vibrateTap(10)}
          aria-label="Create new post"
          className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom)+4.35rem)] right-3.5 z-30 h-12 w-12 rounded-2xl liquid-accent-btn flex items-center justify-center shadow-2xl active:scale-90 transition"
        >
          <Plus className="h-6 w-6 text-white" strokeWidth={2.5} />
        </Link>
      </main>
    );
  }

  // Native Android Signed-Out Welcome Screen (clean mobile app onboarding, not web marketing)
  if (isNative) {
    return (
      <main className="min-h-dvh flex flex-col justify-between px-5 pt-10 pb-8 max-w-md mx-auto">
        <FadeIn className="flex flex-col items-center text-center pt-4">
          <VibeLogo size={76} className="mb-4 shadow-2xl shadow-sky-500/20" />
          <div className="inline-flex items-center gap-1.5 rounded-full liquid-pill px-3 py-1 text-[11px] font-semibold text-sky-100 mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>VibeSpace {APP_VERSION_LABEL}</span>
          </div>
          <h1 className="text-4xl font-black tracking-tight bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-transparent mb-2">
            VibeSpace
          </h1>
          <p className="text-sm text-white/60 max-w-xs">
            Share real moods, customize 1-on-1 DM themes, and connect in real time.
          </p>
        </FadeIn>

        <FadeIn delay={0.08} className="my-6">
          <div className="flex justify-center gap-1.5 flex-wrap mb-4">
            {MOOD_OPTIONS.slice(0, 4).map((mood) => {
              const active = activeMood === mood;
              const style = getMoodStyle(mood);
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => {
                    vibrateTap(6);
                    setActiveMood(mood);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border active:scale-95 transition ${
                    active
                      ? style.activePill
                      : "glass-card text-white/70"
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>

          <div className="glass-card rounded-3xl p-4 relative overflow-hidden">
            <div
              className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b ${activeMoodStyle.cardGlow}`}
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${activeMoodStyle.badge}`}
                >
                  {activeMood}
                </span>
                <span className="text-[11px] text-white/45">
                  {activeShowcase.author}
                </span>
              </div>
              <p className="text-sm text-white/95 leading-relaxed mb-2">
                &ldquo;{activeShowcase.text}&rdquo;
              </p>
              <div className="text-[11px] text-white/50">
                {activeShowcase.stats}
              </div>
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.12} className="space-y-3">
          {authError && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200 text-center">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={signInWithGoogle}
            className="w-full min-h-[52px] bg-white text-black px-6 py-3.5 rounded-2xl font-bold text-base shadow-xl shadow-white/10 active:scale-[0.98] transition disabled:opacity-60"
          >
            {authLoading ? "Connecting to Google..." : "Continue with Google"}
          </button>

          <Link
            href="/explore"
            onClick={() => vibrateTap(8)}
            className="flex items-center justify-center gap-2 w-full text-center glass-card py-3.5 rounded-2xl font-semibold text-sm text-sky-200 active:scale-[0.98] transition"
          >
            <Compass className="h-4 w-4" />
            <span>Preview Trending Vibes (Read-Only)</span>
          </Link>
        </FadeIn>
      </main>
    );
  }

  return (
    <main className="min-h-dvh flex flex-col justify-center px-4 sm:px-6 py-12 sm:py-16">
      <div className="max-w-5xl mx-auto w-full text-center">
        <FadeIn>
          <div className="inline-flex items-center gap-2 rounded-full liquid-pill px-4 py-1.5 text-xs sm:text-sm font-medium text-sky-100 mb-6">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Your mood-driven social universe · {APP_VERSION_LABEL}</span>
          </div>

          <h1 className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight mb-5 leading-[1.03] flex items-center justify-center gap-3">
            <span className="bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-transparent">
              VibeSpace
            </span>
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
              className="w-full sm:w-auto glass-card hover:bg-white/10 px-7 py-3.5 rounded-2xl font-semibold text-base text-sky-200 transition"
            >
              Explore Preview (Read-Only) →
            </Link>

            <a
              href="https://github.com/ashishfogawat3208-oss/vibespace/releases/download/android-latest/VibeSpace.apk"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 liquid-pill hover:bg-white/12 px-6 py-3.5 rounded-2xl font-semibold text-base text-sky-100 transition"
            >
              <Download className="h-4 w-4" />
              <span>Download Android APK (v{APP_VERSION})</span>
            </a>
          </div>
        </FadeIn>

        <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left mt-4">
          {highlights.map((item) => (
            <StaggerItem key={item.title}>
              <div className="glass-card glass-card-hover rounded-3xl p-6 h-full">
                <div className="h-11 w-11 rounded-2xl liquid-pill flex items-center justify-center text-sky-200 mb-4">
                  <item.Icon className="h-5 w-5" />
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
