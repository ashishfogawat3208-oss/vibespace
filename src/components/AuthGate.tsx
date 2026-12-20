"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bell,
  Bookmark,
  Compass,
  Lock,
  MessageCircle,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { vibrateTap } from "@/lib/haptics";
import { startGoogleSignIn } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import Navbar from "./Navbar";
import { FadeIn } from "./MotionPrimitives";

type AuthGateProps = {
  children: ReactNode;
  icon?: string;
  title?: string;
  description?: string;
};

export default function AuthGate({
  children,
  icon = "🔒",
  title = "Sign in with Google to continue",
  description = "Guests only have limited read-only access to Explore. Sign in with Google to unlock search, profiles, posting, and personal messages.",
}: AuthGateProps) {
  const { user, authReady } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const renderIcon = () => {
    if (icon === "💬") return <MessageCircle className="h-7 w-7 text-purple-200" />;
    if (icon === "🔖") return <Bookmark className="h-7 w-7 text-purple-200" />;
    if (icon === "🔎") return <Search className="h-7 w-7 text-purple-200" />;
    if (icon === "🔔") return <Bell className="h-7 w-7 text-purple-200" />;
    if (icon === "👥") return <Users className="h-7 w-7 text-purple-200" />;
    if (icon === "✨") return <Sparkles className="h-7 w-7 text-purple-200" />;
    return <Lock className="h-7 w-7 text-purple-200" />;
  };

  const signInWithGoogle = async () => {
    vibrateTap(12);
    setAuthError(null);
    setSigningIn(true);
    const { error } = await startGoogleSignIn(window.location.pathname);
    if (error) {
      setAuthError(error);
      setSigningIn(false);
    }
  };

  if (!authReady) {
    return (
      <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
        <div className="max-w-3xl mx-auto">
          <Navbar />
          <div className="glass-card rounded-3xl p-12 flex flex-col items-center justify-center gap-4">
            <div className="h-9 w-9 rounded-full border-2 border-purple-400/30 border-t-purple-400 animate-spin" />
            <p className="text-sm text-white/55">Loading VibeSpace...</p>
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
        <div className="max-w-2xl mx-auto">
          <Navbar />

          <FadeIn>
            <div className="glass-card rounded-3xl p-7 sm:p-10 text-center space-y-5 shadow-2xl shadow-purple-950/30">
              <div className="mx-auto h-16 w-16 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center">
                {renderIcon()}
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black">{title}</h1>
                <p className="text-sm sm:text-base text-white/60 max-w-md mx-auto leading-relaxed">
                  {description}
                </p>
              </div>

              {authError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs sm:text-sm text-red-200">
                  {authError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signInWithGoogle}
                  className="min-h-[48px] bg-white text-black px-6 py-3.5 rounded-2xl font-bold text-sm sm:text-base hover:bg-white/90 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                >
                  {signingIn ? "Redirecting to Google..." : "Continue with Google"}
                </button>

                <Link
                  href="/explore"
                  onClick={() => vibrateTap(8)}
                  className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 border border-white/10 px-6 py-3.5 rounded-2xl font-semibold text-sm sm:text-base transition"
                >
                  <Compass className="h-4 w-4 text-purple-300" />
                  <span>Explore Preview (Read-Only)</span>
                </Link>
              </div>
            </div>
          </FadeIn>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
