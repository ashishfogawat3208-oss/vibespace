"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { getSafeUser, supabase } from "@/lib/supabase";
import Navbar from "./Navbar";
import { FadeIn, springSnappy } from "./MotionPrimitives";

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
  const [status, setStatus] = useState<"checking" | "authed" | "guest">(
    "checking"
  );
  const [signingIn, setSigningIn] = useState(false);

  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fallbackTimer = setTimeout(() => {
      if (active) {
        setStatus((prev) => (prev === "checking" ? "guest" : prev));
      }
    }, 2200);

    getSafeUser()
      .then((user) => {
        if (active) setStatus(user ? "authed" : "guest");
      })
      .catch(() => {
        if (active) setStatus("guest");
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setStatus(session?.user ? "authed" : "guest");
    });

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      });
      if (error) {
        setAuthError(error.message);
        setSigningIn(false);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Could not start Google sign-in."
      );
      setSigningIn(false);
    }
  };

  if (status === "checking") {
    return (
      <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
        <div className="max-w-3xl mx-auto">
          <Navbar />
          <div className="glass-card rounded-3xl p-12 flex flex-col items-center justify-center gap-4">
            <div className="h-9 w-9 rounded-full border-2 border-purple-400/30 border-t-purple-400 animate-spin" />
            <p className="text-sm text-white/55">Checking access...</p>
          </div>
        </div>
      </main>
    );
  }

  if (status === "guest") {
    return (
      <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
        <div className="max-w-2xl mx-auto">
          <Navbar />

          <FadeIn>
            <div className="glass-card rounded-3xl p-7 sm:p-10 text-center space-y-5 shadow-2xl shadow-purple-950/30">
              <div className="mx-auto h-16 w-16 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-3xl">
                {icon}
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
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={springSnappy}
                  disabled={signingIn}
                  onClick={signInWithGoogle}
                  className="bg-white text-black px-6 py-3.5 rounded-2xl font-bold text-sm sm:text-base hover:bg-white/90 transition cursor-pointer disabled:opacity-60"
                >
                  {signingIn ? "Redirecting to Google..." : "Continue with Google"}
                </motion.button>

                <Link
                  href="/explore"
                  className="bg-white/10 hover:bg-white/15 border border-white/10 px-6 py-3.5 rounded-2xl font-semibold text-sm sm:text-base transition"
                >
                  📈 Explore Preview (Read-Only)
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
