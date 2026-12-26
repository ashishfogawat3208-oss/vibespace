"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Lock, Smartphone, Sparkles } from "lucide-react";
import Navbar from "@/components/Navbar";
import FeedPost, { type FeedPostItem } from "@/components/FeedPost";
import { useAuth } from "@/components/AuthProvider";
import { FadeIn } from "@/components/MotionPrimitives";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import { hydratePostAuthors } from "@/lib/hydratePosts";
import { dispatchPostOwnershipShield } from "@/lib/privacySecurity";
import { recordPostSignal } from "@/lib/recommendation";
import { supabase } from "@/lib/supabase";

export default function SinglePostPage() {
  const params = useParams();
  const postIdParam = params.id as string;
  const { user, authReady, isNative } = useAuth();

  const [post, setPost] = useState<FeedPostItem | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPost = useCallback(async () => {
    const numericId = Number(postIdParam);
    if (!Number.isFinite(numericId)) {
      setPost(null);
      setLoading(false);
      return;
    }
    if (!authReady) return;

    try {
      const selectFields = user
        ? "*, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id)"
        : "*, post_reactions(user_id, reaction), post_comments(id)";

      const { data } = await supabase
        .from("posts")
        .select(selectFields)
        .eq("id", numericId)
        .single();

      if (data) {
        const [hydrated] = await hydratePostAuthors([
          data as unknown as FeedPostItem,
        ]);
        const resolved = hydrated || (data as unknown as FeedPostItem);
        setPost(resolved);
        dispatchPostOwnershipShield(Boolean(user && resolved.user_id === user.id));
        if (user) recordPostSignal(resolved, "open");
      } else {
        setPost(null);
        dispatchPostOwnershipShield(false);
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, postIdParam, user]);

  useEffect(() => {
    loadPost();
    return () => {
      dispatchPostOwnershipShield(false);
    };
  }, [loadPost]);

  const isGuest = authReady && !user;
  const appDeepLink = `com.vibespace.app://open/post/${postIdParam}`;

  return (
    <main className="min-h-dvh px-2.5 sm:px-6 pt-0 sm:pt-4 pb-24 md:pb-12">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={isGuest ? "/explore" : "/"}
            className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-2 text-xs sm:text-sm font-semibold text-white/85 transition active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{isGuest ? "Explore Vibes" : "Back to Feed"}</span>
          </Link>

          {!isNative && (
            <a
              href={appDeepLink}
              className="inline-flex items-center gap-1.5 rounded-full liquid-pill px-3.5 py-2 text-xs font-semibold text-sky-100 transition"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Open in VibeSpace App</span>
            </a>
          )}
        </div>

        {isGuest && post && (
          <FadeIn className="glass-card rounded-2xl liquid-pill p-4 sm:p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div>
              <div className="text-sm font-bold text-sky-100 flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-sky-300" />
                <span>Read-Only Shared Vibe</span>
              </div>
              <p className="text-xs text-white/65 mt-0.5">
                Sign in with Google on the web (or open in the VibeSpace APK) to react, save, or comment.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                href="/login"
                className="bg-white text-black px-4 py-2 rounded-xl font-bold text-xs hover:bg-white/90 transition"
              >
                Sign in with Google
              </Link>
              <a
                href={APK_DOWNLOAD_URL}
                className="liquid-pill text-sky-100 px-3.5 py-2 rounded-xl font-semibold text-xs hover:bg-white/12 transition"
              >
                Get APK
              </a>
            </div>
          </FadeIn>
        )}

        {loading ? (
          <div className="glass-card rounded-3xl p-6 animate-pulse space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white/10" />
              <div className="h-4 w-36 rounded bg-white/10" />
            </div>
            <div className="h-4 w-4/5 rounded bg-white/10" />
            <div className="h-64 rounded-2xl bg-white/10" />
          </div>
        ) : !post ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl liquid-pill flex items-center justify-center text-sky-200">
              <Sparkles className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold">Vibe not found</h1>
            <p className="text-sm text-white/55">
              This post may have been deleted, expired, or set to private.
            </p>
            <Link
              href="/explore"
              className="inline-block liquid-accent-btn px-5 py-2.5 rounded-xl font-semibold text-sm"
            >
              Explore Vibes
            </Link>
          </FadeIn>
        ) : (
          <FeedPost
            post={post}
            currentUserId={user?.id || ""}
            refreshPosts={loadPost}
            readOnly={isGuest}
          />
        )}
      </div>
    </main>
  );
}
