"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { removeStorageFile } from "@/lib/storage";
import { createNotification, getCurrentActorName } from "@/lib/notifications";
import Avatar from "./Avatar";
import CommentSection from "./CommentSection";
import { easeOutExpo, springSnappy } from "./MotionPrimitives";

export type ReactionType = "heart" | "cry" | "fire" | "hug" | "moon";

export type PostReactionRow = {
  user_id: string;
  reaction: ReactionType;
};

export type FeedPostItem = {
  id: number;
  user_id: string;
  text: string;
  mood: string;
  username: string;
  avatar: string;
  email?: string;
  image_url: string | null;
  created_at?: string;
  post_reactions?: PostReactionRow[];
  post_comments?: Array<{ id: number }>;
  saved_posts?: Array<{ user_id: string }>;
};

type Props = {
  post: FeedPostItem;
  currentUserId: string;
  refreshPosts: () => void;
  rankBadge?: number;
  readOnly?: boolean;
};

const reactionButtons: Array<{
  key: ReactionType;
  emoji: string;
  label: string;
}> = [
  { key: "heart", emoji: "❤️", label: "Like" },
  { key: "cry", emoji: "😭", label: "Cry" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "hug", emoji: "🫂", label: "Hug" },
  { key: "moon", emoji: "🌙", label: "Moon" },
];

export default function FeedPost({
  post,
  currentUserId,
  refreshPosts,
  rankBadge,
  readOnly = false,
}: Props) {
  const [openComments, setOpenComments] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reactions, setReactions] = useState<PostReactionRow[]>(
    post.post_reactions || []
  );
  const [commentCount, setCommentCount] = useState(
    post.post_comments?.length ?? 0
  );
  const [isSaved, setIsSaved] = useState(
    Boolean(
      currentUserId &&
        post.saved_posts?.some((s) => s.user_id === currentUserId)
    )
  );
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setReactions(post.post_reactions || []);
  }, [post.post_reactions]);

  useEffect(() => {
    setCommentCount(post.post_comments?.length ?? 0);
  }, [post.post_comments]);

  useEffect(() => {
    setIsSaved(
      Boolean(
        currentUserId &&
          post.saved_posts?.some((s) => s.user_id === currentUserId)
      )
    );
  }, [currentUserId, post.saved_posts]);

  const isOwner = Boolean(currentUserId && currentUserId === post.user_id);

  const toggleReaction = async (reaction: ReactionType) => {
    setActionError(null);
    if (!currentUserId) {
      setActionError("Please sign in to like or react to posts.");
      return;
    }

    const alreadyReacted = reactions.some(
      (r) => r.user_id === currentUserId && r.reaction === reaction
    );

    if (alreadyReacted) {
      setReactions((prev) =>
        prev.filter(
          (r) => !(r.user_id === currentUserId && r.reaction === reaction)
        )
      );

      const { error } = await supabase
        .from("post_reactions")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", currentUserId)
        .eq("reaction", reaction);

      if (error) {
        setActionError(error.message);
        refreshPosts();
      }
    } else {
      setReactions((prev) => [
        ...prev,
        { user_id: currentUserId, reaction },
      ]);

      const { error } = await supabase.from("post_reactions").insert([
        {
          post_id: post.id,
          user_id: currentUserId,
          reaction,
        },
      ]);

      if (error) {
        setActionError(error.message);
        refreshPosts();
      } else if (post.user_id && post.user_id !== currentUserId) {
        const emoji =
          reactionButtons.find((b) => b.key === reaction)?.emoji || "❤️";
        const actorName = await getCurrentActorName(currentUserId);
        await createNotification({
          senderId: currentUserId,
          receiverId: post.user_id,
          type: "reaction",
          postId: post.id,
          text: `${actorName} reacted ${emoji} to your vibe`,
        });
      }
    }
  };

  const toggleSave = async () => {
    setActionError(null);
    if (!currentUserId) {
      setActionError("Please sign in to save posts.");
      return;
    }

    if (isSaved) {
      setIsSaved(false);
      const { error } = await supabase
        .from("saved_posts")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", currentUserId);

      if (error) {
        setIsSaved(true);
        setActionError(error.message);
      } else {
        refreshPosts();
      }
    } else {
      setIsSaved(true);
      const { error } = await supabase.from("saved_posts").insert([
        {
          post_id: post.id,
          user_id: currentUserId,
        },
      ]);

      if (error) {
        setIsSaved(false);
        setActionError(error.message);
      }
    }
  };

  const deletePost = async () => {
    if (!isOwner || deleting) return;
    setDeleting(true);
    setActionError(null);

    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("user_id", currentUserId);

    if (error) {
      setActionError(error.message);
      setDeleting(false);
      return;
    }

    await removeStorageFile(post.image_url, "post-images");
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
        <div className="flex items-center gap-3 min-w-0">
          {rankBadge !== undefined && (
            <span className="inline-flex items-center justify-center h-8 px-3 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-300 text-xs font-black tabular-nums shrink-0">
              #{rankBadge}
            </span>
          )}

          {readOnly ? (
            <div className="flex items-center gap-3 min-w-0">
              <Avatar src={post.avatar} name={post.username} size="md" />
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base truncate">
                  {post.username}
                </div>
                <div className="text-xs text-purple-300/80 flex items-center gap-2">
                  <span>{post.mood}</span>
                  {post.created_at && (
                    <span className="text-white/35">
                      ·{" "}
                      {new Date(post.created_at).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <Link
              href={`/user/${post.user_id}`}
              className="flex items-center gap-3 min-w-0 group"
            >
              <Avatar src={post.avatar} name={post.username} size="md" />
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base truncate group-hover:text-purple-300 transition">
                  {post.username}
                </div>
                <div className="text-xs text-purple-300/80 flex items-center gap-2">
                  <span>{post.mood}</span>
                  {post.created_at && (
                    <span className="text-white/35">
                      ·{" "}
                      {new Date(post.created_at).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          )}
        </div>

        {!readOnly && isOwner && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={deletePost}
                  className="text-xs font-semibold bg-red-500/20 text-red-300 border border-red-500/30 px-3 py-1.5 rounded-full hover:bg-red-500/30 transition cursor-pointer disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Confirm"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-white/50 hover:text-white px-2 py-1 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete post"
                className="text-xs text-white/45 hover:text-red-300 px-2.5 py-1.5 rounded-xl hover:bg-red-500/10 transition cursor-pointer"
              >
                🗑️ Delete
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

      {actionError && (
        <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {actionError}
        </div>
      )}

      {/* Reactions + Comments + Save */}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-white/10">
        {readOnly ? (
          <>
            <div className="flex gap-2 flex-wrap">
              {reactionButtons.map(({ key, emoji }) => {
                const count = reactions.filter((r) => r.reaction === key).length;
                return (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs sm:text-sm tabular-nums text-white/65"
                  >
                    <span>{emoji}</span>
                    <span>{count}</span>
                  </span>
                );
              })}
            </div>
            <Link
              href="/login"
              className="text-xs font-semibold text-purple-300 hover:text-purple-200 bg-purple-500/10 border border-purple-400/20 px-3.5 py-1.5 rounded-full transition"
            >
              🔒 Sign in to interact
            </Link>
          </>
        ) : (
          <>
            <div className="flex gap-2 flex-wrap">
              {reactionButtons.map(({ key, emoji, label }) => {
                const count = reactions.filter((r) => r.reaction === key).length;
                const active =
                  Boolean(currentUserId) &&
                  reactions.some(
                    (r) => r.user_id === currentUserId && r.reaction === key
                  );

                return (
                  <motion.button
                    key={key}
                    type="button"
                    aria-label={label}
                    aria-pressed={active}
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.88 }}
                    transition={springSnappy}
                    onClick={() => toggleReaction(key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs sm:text-sm tabular-nums transition cursor-pointer ${
                      active
                        ? "bg-purple-500/25 border-purple-400/50 text-white shadow-sm shadow-purple-500/20"
                        : "bg-white/5 hover:bg-white/15 border-white/10 text-white/80"
                    }`}
                  >
                    <span>{emoji}</span>
                    <span>{count}</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={springSnappy}
                aria-pressed={isSaved}
                onClick={toggleSave}
                className={`text-xs sm:text-sm font-semibold border px-3 py-1.5 rounded-full transition cursor-pointer ${
                  isSaved
                    ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                    : "bg-white/5 hover:bg-white/15 border-white/10 text-white/75"
                }`}
              >
                {isSaved ? "🔖 Saved" : "🔖 Save"}
              </motion.button>

              <button
                type="button"
                className="text-xs sm:text-sm font-semibold text-purple-300 hover:text-purple-200 bg-purple-500/10 border border-purple-400/20 px-3.5 py-1.5 rounded-full transition cursor-pointer"
                onClick={() => setOpenComments(!openComments)}
              >
                💬 {commentCount} {commentCount === 1 ? "comment" : "comments"}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Expandable Comments */}
      <AnimatePresence>
        {!readOnly && openComments && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: easeOutExpo }}
            className="overflow-hidden"
          >
            <CommentSection
              postId={post.id}
              postOwnerId={post.user_id}
              currentUserId={currentUserId}
              onCountChange={setCommentCount}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
