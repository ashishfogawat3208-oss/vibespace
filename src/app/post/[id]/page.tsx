"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import FeedPost, { type FeedPostItem } from "@/components/FeedPost";
import { useAuth } from "@/components/AuthProvider";
import { FadeIn } from "@/components/MotionPrimitives";
import { hydratePostAuthors } from "@/lib/hydratePosts";
import { supabase } from "@/lib/supabase";

export default function SinglePostPage() {
  return (
    <AuthGate
      icon="✨"
      title="Sign in to view this vibe"
      description="Sign in with Google to view, react, and comment on shared VibeSpace posts."
    >
      <SinglePostContent />
    </AuthGate>
  );
}

function SinglePostContent() {
  const params = useParams();
  const postIdParam = params.id as string;
  const { user, authReady } = useAuth();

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
      const { data } = await supabase
        .from("posts")
        .select(
          "*, post_reactions(user_id, reaction), post_comments(id), saved_posts(user_id)"
        )
        .eq("id", numericId)
        .single();

      if (data) {
        const [hydrated] = await hydratePostAuthors([data as FeedPostItem]);
        setPost(hydrated || (data as FeedPostItem));
      } else {
        setPost(null);
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, postIdParam]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-2 text-xs sm:text-sm font-semibold text-white/85 transition active:scale-95"
          >
            ← Back to Feed
          </Link>
        </div>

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
            <div className="text-4xl">✨</div>
            <h1 className="text-2xl font-bold">Vibe not found</h1>
            <p className="text-sm text-white/55">
              This post may have been deleted or doesn&apos;t exist.
            </p>
            <Link
              href="/explore"
              className="inline-block bg-gradient-to-r from-purple-500 to-pink-500 px-5 py-2.5 rounded-xl font-semibold text-sm"
            >
              Explore Vibes
            </Link>
          </FadeIn>
        ) : (
          <FeedPost
            post={post}
            currentUserId={user?.id || ""}
            refreshPosts={loadPost}
          />
        )}
      </div>
    </main>
  );
}
