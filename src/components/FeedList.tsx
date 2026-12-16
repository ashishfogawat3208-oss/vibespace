"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import FeedPost from "./FeedPost";
import { FadeIn } from "./MotionPrimitives";

type DbPost = {
  id: number;
  user_id: string;
  text: string;
  mood: string;
  username: string;
  avatar: string;
  email: string;
  image_url: string | null;
  comments: string[];
  heart: number;
  cry: number;
  fire: number;
  hug: number;
  moon: number;
};

export default function FeedList() {
  const [posts, setPosts] = useState<DbPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(true);
  const [currentUserId, setCurrentUserId] = useState("");
  const [currentUserEmail, setCurrentUserEmail] = useState("");

  const loadPosts = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setIsSignedIn(false);
      setLoading(false);
      return;
    }

    setIsSignedIn(true);
    setCurrentUserId(user.id);
    setCurrentUserEmail(user.email || "");

    const { data: follows } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", user.id);

    const ids = follows?.map((item) => item.following_id) || [];
    ids.push(user.id);

    const { data } = await supabase
      .from("posts")
      .select("*")
      .in("user_id", ids)
      .order("id", { ascending: false });

    setPosts(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPosts();

    const channel = supabase
      .channel("posts-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "posts",
        },
        () => {
          loadPosts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  if (loading) {
    return (
      <div className="space-y-5">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="glass-card rounded-3xl p-6 animate-pulse space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white/10" />
              <div className="h-4 w-32 rounded bg-white/10" />
            </div>
            <div className="h-4 w-4/5 rounded bg-white/10" />
            <div className="h-44 rounded-2xl bg-white/10" />
          </div>
        ))}
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <FadeIn className="glass-card rounded-3xl p-8 text-center space-y-4">
        <div className="text-4xl">🔐</div>
        <h2 className="text-xl font-bold">Sign in to view your feed</h2>
        <p className="text-sm text-white/55">
          Follow friends, react to vibes, and share your own moments.
        </p>
        <Link
          href="/login"
          className="inline-block bg-white text-black px-6 py-3 rounded-xl font-bold text-sm hover:bg-white/90 transition"
        >
          Continue to Sign In
        </Link>
      </FadeIn>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {posts.length === 0 && (
        <FadeIn className="glass-card rounded-3xl p-8 sm:p-10 text-center space-y-4">
          <div className="text-4xl">🚀</div>
          <h2 className="text-xl font-bold">Your feed is waiting</h2>
          <p className="text-sm text-white/55 max-w-sm mx-auto">
            Post your first vibe above or discover people to follow!
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/explore"
              className="bg-purple-500/20 border border-purple-400/30 hover:bg-purple-500/30 px-4 py-2 rounded-xl text-sm font-semibold text-purple-200 transition"
            >
              📈 Explore Trending
            </Link>
            <Link
              href="/search"
              className="bg-white/10 hover:bg-white/15 px-4 py-2 rounded-xl text-sm font-semibold transition"
            >
              🔎 Find People
            </Link>
          </div>
        </FadeIn>
      )}

      <AnimatePresence initial={false}>
        {posts.map((post) => (
          <FeedPost
            key={post.id}
            post={post}
            currentUserId={currentUserId}
            currentUserEmail={currentUserEmail}
            refreshPosts={loadPosts}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
