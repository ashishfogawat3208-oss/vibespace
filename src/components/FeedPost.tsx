"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import Avatar from "./Avatar";
import CommentSection from "./CommentSection";
import { easeOutExpo, springSnappy } from "./MotionPrimitives";

type Post = {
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

type Props = {
  post: Post;
  currentUserId: string;
  currentUserEmail: string;
  refreshPosts: () => void;
};

const reactionButtons: Array<{
  key: "heart" | "cry" | "fire" | "hug" | "moon";
  emoji: string;
}> = [
  { key: "heart", emoji: "❤️" },
  { key: "cry", emoji: "😭" },
  { key: "fire", emoji: "🔥" },
  { key: "hug", emoji: "🫂" },
  { key: "moon", emoji: "🌙" },
];

export default function FeedPost({
  post,
  currentUserId,
  currentUserEmail,
  refreshPosts,
}: Props) {
  const [openComments, setOpenComments] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isOwner =
    (currentUserId && currentUserId === post.user_id) ||
    (currentUserEmail && currentUserEmail === post.email);

  const react = async (
    reaction: "heart" | "cry" | "fire" | "hug" | "moon"
  ) => {
    await supabase
      .from("posts")
      .update({
        [reaction]: (post[reaction] || 0) + 1,
      })
      .eq("id", post.id);

    refreshPosts();
  };

  const deletePost = async () => {
    await supabase.from("posts").delete().eq("id", post.id);
    refreshPosts();
  };

  const addComment = async (comment: string) => {
    const updatedComments = [...(post.comments || []), comment];

    await supabase
      .from("posts")
      .update({
        comments: updatedComments,
      })
      .eq("id", post.id);

    refreshPosts();
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.35, ease: easeOutExpo }}
      className="glass-card glass-card-hover rounded-3xl p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <Link
          href={`/user/${post.user_id}`}
          className="flex items-center gap-3 min-w-0 group"
        >
          <Avatar src={post.avatar} name={post.username} size="md" />
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-base truncate group-hover:text-purple-300 transition">
              {post.username}
            </div>
            <div className="text-xs text-purple-300/80">{post.mood}</div>
          </div>
        </Link>

        {isOwner && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmDelete ? (
              <>
                <button
                  onClick={deletePost}
                  className="text-xs font-semibold bg-red-500/20 text-red-300 border border-red-500/30 px-3 py-1.5 rounded-full hover:bg-red-500/30 transition cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-white/50 hover:text-white px-2 py-1 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete post"
                className="text-xs text-white/40 hover:text-red-300 px-2.5 py-1.5 rounded-xl hover:bg-red-500/10 transition cursor-pointer"
              >
                🗑️
              </button>
            )}
          </div>
        )}
      </div>

      {/* Text */}
      {post.text && (
        <p className="text-base sm:text-lg text-white/95 leading-relaxed whitespace-pre-wrap">
          {post.text}
        </p>
      )}

      {/* Image */}
      {post.image_url && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-black/40">
          <img
            src={post.image_url}
            alt="post"
            className="w-full max-h-[480px] object-cover"
          />
        </div>
      )}

      {/* Reactions + Comments Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-white/10">
        <div className="flex gap-2 flex-wrap">
          {reactionButtons.map(({ key, emoji }) => (
            <motion.button
              key={key}
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.88 }}
              transition={springSnappy}
              onClick={() => react(key)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 px-3 py-1.5 text-xs sm:text-sm tabular-nums transition cursor-pointer"
            >
              <span>{emoji}</span>
              <span>{post[key] || 0}</span>
            </motion.button>
          ))}
        </div>

        <button
          className="text-xs sm:text-sm font-semibold text-purple-300 hover:text-purple-200 bg-purple-500/10 border border-purple-400/20 px-3.5 py-1.5 rounded-full transition cursor-pointer"
          onClick={() => setOpenComments(!openComments)}
        >
          💬 {(post.comments || []).length}{" "}
          {(post.comments || []).length === 1 ? "comment" : "comments"}
        </button>
      </div>

      {/* Expandable Comments */}
      <AnimatePresence>
        {openComments && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: easeOutExpo }}
            className="overflow-hidden"
          >
            <CommentSection
              comments={post.comments || []}
              onAddComment={addComment}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
