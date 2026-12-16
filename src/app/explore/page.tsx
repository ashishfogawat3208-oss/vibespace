"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

const moodOptions = [
  "All",
  "💔 Heartbroken",
  "😌 Peaceful",
  "🔥 Motivated",
  "🌙 Midnight Thoughts",
  "😂 Funny",
  "😤 Frustrated",
];

type Post = {
  id: number;
  user_id?: string;
  username?: string;
  avatar?: string;
  text: string;
  mood: string;
  image_url?: string | null;
  comments: string[];
  heart: number;
  cry: number;
  fire: number;
  hug: number;
  moon: number;
};

export default function ExplorePage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMood, setSelectedMood] = useState("All");

  useEffect(() => {
    const loadPosts = async () => {
      const { data, error } = await supabase.from("posts").select("*");

      if (!error && data) {
        const sortedPosts = [...data].sort((a, b) => {
          const scoreA =
            (a.heart || 0) +
            (a.cry || 0) +
            (a.fire || 0) +
            (a.hug || 0) +
            (a.moon || 0);

          const scoreB =
            (b.heart || 0) +
            (b.cry || 0) +
            (b.fire || 0) +
            (b.hug || 0) +
            (b.moon || 0);

          return scoreB - scoreA;
        });

        setPosts(sortedPosts as Post[]);
      }

      setLoading(false);
    };

    loadPosts();
  }, []);

  const filteredPosts =
    selectedMood === "All"
      ? posts
      : posts.filter((post) => post.mood === selectedMood);

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-4xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2">
            Trending Vibes 📈
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-6 sm:mb-8">
            Discover the most reacted vibes across VibeSpace.
          </p>

          {/* Scrollable / Responsive Mood Tabs */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-2 mb-8">
            {moodOptions.map((mood) => {
              const active = selectedMood === mood;
              return (
                <button
                  key={mood}
                  onClick={() => setSelectedMood(mood)}
                  className={`relative px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap border transition cursor-pointer ${
                    active
                      ? "border-purple-400/50 text-white"
                      : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="explore-mood-pill"
                      transition={springSnappy}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 -z-10 shadow-lg shadow-purple-500/25"
                    />
                  )}
                  {mood}
                </button>
              );
            })}
          </div>
        </FadeIn>

        {loading ? (
          <div className="space-y-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-card rounded-3xl p-6 animate-pulse space-y-4"
              >
                <div className="flex justify-between">
                  <div className="h-4 w-24 rounded bg-white/10" />
                  <div className="h-4 w-20 rounded bg-white/10" />
                </div>
                <div className="h-5 w-3/4 rounded bg-white/10" />
                <div className="h-40 rounded-2xl bg-white/10" />
              </div>
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50">
            No trending vibes for this mood yet ✨
          </FadeIn>
        ) : (
          <StaggerContainer className="space-y-5">
            {filteredPosts.map((post, index) => {
              const totalReactions =
                (post.heart || 0) +
                (post.cry || 0) +
                (post.fire || 0) +
                (post.hug || 0) +
                (post.moon || 0);

              return (
                <StaggerItem key={post.id}>
                  <motion.article
                    whileHover={{ y: -2 }}
                    transition={springSnappy}
                    className="glass-card glass-card-hover rounded-3xl p-5 sm:p-6"
                  >
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex items-center justify-center h-8 px-3 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-300 text-xs font-black tabular-nums">
                          #{index + 1}
                        </span>
                        {post.user_id && (
                          <Link
                            href={`/user/${post.user_id}`}
                            className="flex items-center gap-2 min-w-0 hover:text-purple-300 transition"
                          >
                            <Avatar
                              src={post.avatar}
                              name={post.username}
                              size="sm"
                            />
                            <span className="text-sm font-bold truncate">
                              {post.username || "Vibe User"}
                            </span>
                          </Link>
                        )}
                      </div>

                      <span className="text-xs sm:text-sm text-white/50 tabular-nums shrink-0">
                        ✨ {totalReactions} reactions
                      </span>
                    </div>

                    <div className="mb-3">
                      <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-purple-200">
                        {post.mood}
                      </span>
                    </div>

                    {post.text && (
                      <p className="text-base sm:text-lg text-white/95 leading-relaxed mb-4">
                        {post.text}
                      </p>
                    )}

                    {post.image_url && (
                      <img
                        src={post.image_url}
                        alt="trending post"
                        className="mb-4 rounded-2xl w-full max-h-[440px] object-cover border border-white/10"
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs sm:text-sm text-white/60">
                      <div className="flex items-center gap-3">
                        <span>❤️ {post.heart || 0}</span>
                        <span>😭 {post.cry || 0}</span>
                        <span>🔥 {post.fire || 0}</span>
                        <span>🫂 {post.hug || 0}</span>
                        <span>🌙 {post.moon || 0}</span>
                      </div>
                      <span>💬 {(post.comments || []).length} comments</span>
                    </div>
                  </motion.article>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        )}
      </div>
    </main>
  );
}
