"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { motion } from "framer-motion";
import { Compass, Download } from "lucide-react";
import { getSafeUser, startGoogleSignIn, supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { APP_VERSION } from "@/lib/appVersion";
import VibeLogo from "@/components/VibeLogo";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

const sampleVibes = [
  {
    mood: "🌙 Midnight Thoughts",
    text: "2 AM clarity hits different when the city finally goes quiet.",
    reactions: "❤️ 42 · 🔥 18 · 🌙 29",
    accent: "from-purple-500/20 to-indigo-500/10 border-purple-400/25",
  },
  {
    mood: "🔥 Motivated",
    text: "Shipping the next chapter one small step at a time.",
    reactions: "🔥 64 · ❤️ 31 · 🫂 12",
    accent: "from-orange-500/20 to-pink-500/10 border-orange-400/25",
  },
  {
    mood: "😌 Peaceful",
    text: "Golden hour walk, iced coffee, zero notifications.",
    reactions: "❤️ 55 · 🫂 19 · 🌙 8",
    accent: "from-emerald-500/15 to-cyan-500/10 border-emerald-400/25",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { user: authUser } = useAuth();
  const [isNative, setIsNative] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform());
  }, []);

  useEffect(() => {
    if (authUser) {
      router.replace("/");
    }
  }, [authUser, router]);

  useEffect(() => {
    let active = true;

    getSafeUser().then((user) => {
      if (active && user) {
        router.replace("/");
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session?.user) {
        router.replace("/");
      }
    });

    const onPageShow = () => setLoading(false);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      active = false;
      window.removeEventListener("pageshow", onPageShow);
      subscription.unsubscribe();
    };
  }, [router]);

  const signInWithGoogle = async () => {
    setError(null);
    setLoading(true);

    const { error: authError } = await startGoogleSignIn("/post");
    if (authError) {
      setError(authError);
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh flex items-center justify-center px-4 sm:px-6 py-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
        {/* Left: Brand & Live Vibe Preview */}
        <FadeIn className="space-y-6 text-center lg:text-left">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm text-white/80 hover:bg-white/10 transition"
          >
            <span>←</span>
            <span>Back to VibeSpace</span>
          </Link>

          <div className="space-y-3">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-tight">
              Feel seen.{" "}
              <span className="bg-gradient-to-r from-purple-400 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent">
                Share real vibes.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-white/60 max-w-md mx-auto lg:mx-0">
              Post your mood, share photo moments, and message friends in real time.
            </p>
          </div>

          <StaggerContainer className="hidden sm:grid gap-3 pt-2">
            {sampleVibes.map((vibe) => (
              <StaggerItem key={vibe.mood}>
                <motion.div
                  whileHover={{ y: -2, scale: 1.01 }}
                  transition={springSnappy}
                  className={`rounded-2xl border bg-gradient-to-br ${vibe.accent} p-4 text-left backdrop-blur-md`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-white/80 mb-1.5">
                    <span>{vibe.mood}</span>
                    <span className="text-white/50">{vibe.reactions}</span>
                  </div>
                  <p className="text-sm text-white/85">{vibe.text}</p>
                </motion.div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </FadeIn>

        {/* Right: Auth Card */}
        <FadeIn delay={0.1}>
          <div className="glass-card rounded-3xl p-6 sm:p-10 shadow-2xl shadow-purple-950/30 relative overflow-hidden">
            <div className="absolute -top-20 -right-20 h-44 w-44 rounded-full bg-purple-500/20 blur-3xl pointer-events-none" />

            <div className="flex items-center gap-3 mb-6">
              <VibeLogo size={44} className="rounded-2xl shadow-lg shadow-purple-500/25 shrink-0" />
              <div>
                <h2 className="text-2xl font-black">Welcome back</h2>
                <p className="text-sm text-white/55">
                  Sign in to post, react, and chat
                </p>
              </div>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
              >
                {error}
              </motion.div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={signInWithGoogle}
              className="w-full min-h-[52px] flex items-center justify-center gap-3 rounded-2xl bg-white text-black px-6 py-4 font-bold text-base shadow-lg shadow-white/10 hover:bg-white/95 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer"
            >
              {loading ? (
                <span className="h-5 w-5 rounded-full border-2 border-black/30 border-t-black animate-spin" />
              ) : (
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
              )}
              <span>
                {loading ? "Redirecting to Google..." : "Continue with Google"}
              </span>
            </button>

            <div className="my-6 flex items-center gap-3 text-xs text-white/35">
              <div className="h-px flex-1 bg-white/10" />
              <span>GUEST PREVIEW</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <Link
              href="/explore"
              className="w-full flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white/85 hover:bg-white/10 transition"
            >
              <Compass className="h-4 w-4 text-purple-300" />
              <span>Explore Trending (Limited Read-Only)</span>
            </Link>

            {!isNative && (
              <a
                href="https://github.com/ashishfogawat3208-oss/vibespace/releases/download/android-latest/VibeSpace.apk"
                className="mt-3 w-full flex items-center justify-center gap-2 rounded-2xl border border-purple-400/25 bg-purple-500/10 px-4 py-3 text-sm font-semibold text-purple-200 hover:bg-purple-500/20 transition"
              >
                <Download className="h-4 w-4" />
                <span>Download Android App v{APP_VERSION} (.apk)</span>
              </a>
            )}

            <p className="mt-6 text-center text-xs text-white/40">
              One-click Google sign-in creates your VibeSpace profile automatically.
            </p>
          </div>
        </FadeIn>
      </div>
    </main>
  );
}
