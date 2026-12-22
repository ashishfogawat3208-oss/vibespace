"use client";

import { memo, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Clock,
  Heart,
  HeartHandshake,
  Lock,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { removeStorageFile } from "@/lib/storage";
import { createNotification, getCurrentActorName } from "@/lib/notifications";
import { getMoodStyle } from "@/lib/moods";
import { vibrateSuccess, vibrateTap } from "@/lib/haptics";
import { recordPostSignal } from "@/lib/recommendation";
import Avatar from "./Avatar";
import CommentSection from "./CommentSection";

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
  visibility?: "public" | "followers" | "close_friends" | string;
  expires_at?: string | null;
  post_reactions?: PostReactionRow[];
  post_comments?: Array<{ id: number }>;
  saved_posts?: Array<{ user_id: string }>;
};

type Props = {
  post: FeedPostItem;
  currentUserId: string;
  refreshPosts: () => void;
  rankBadge?: number;
  recommendReason?: string;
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

function formatRelativeTime(iso?: string) {
  if (!iso) return "";
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function FeedPost({
  post,
  currentUserId,
  refreshPosts,
  rankBadge,
  recommendReason,
  readOnly = false,
}: Props) {
  const cardRef = useRef<HTMLElement>(null);
  const dwelledRef = useRef(false);
  const [openComments, setOpenComments] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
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
  const [heartBurst, setHeartBurst] = useState(false);
  const lastCardTapRef = useRef(0);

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

  // Dwell view telemetry for personalized recommendation engine
  useEffect(() => {
    if (readOnly || dwelledRef.current || typeof IntersectionObserver === "undefined") {
      return;
    }
    const el = cardRef.current;
    if (!el) return;

    let dwellTimer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting;
        if (visible && !dwelledRef.current) {
          dwellTimer = setTimeout(() => {
            dwelledRef.current = true;
            recordPostSignal(post, "dwell");
            observer.disconnect();
          }, 1600);
        } else if (!visible && dwellTimer) {
          clearTimeout(dwellTimer);
          dwellTimer = null;
        }
      },
      { threshold: 0.55 }
    );

    observer.observe(el);
    return () => {
      if (dwellTimer) clearTimeout(dwellTimer);
      observer.disconnect();
    };
  }, [post, readOnly]);

  const isOwner = Boolean(currentUserId && currentUserId === post.user_id);
  const moodStyle = getMoodStyle(post.mood);

  const toggleReaction = async (reaction: ReactionType) => {
    setActionError(null);
    if (!currentUserId) {
      setActionError("Please sign in to like or react to posts.");
      return;
    }

    vibrateTap(10);

    const alreadySameReaction = reactions.some(
      (r) => r.user_id === currentUserId && r.reaction === reaction
    );
    const hadAnyReaction = reactions.some((r) => r.user_id === currentUserId);

    if (alreadySameReaction) {
      setReactions((prev) => prev.filter((r) => r.user_id !== currentUserId));

      const { error } = await supabase
        .from("post_reactions")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", currentUserId);

      if (error) {
        setActionError(error.message);
        refreshPosts();
      }
    } else {
      // One reaction per user per post: replace any previous reaction cleanly
      setReactions((prev) => [
        ...prev.filter((r) => r.user_id !== currentUserId),
        { user_id: currentUserId, reaction },
      ]);

      const { error } = await supabase.from("post_reactions").upsert(
        {
          post_id: post.id,
          user_id: currentUserId,
          reaction,
        },
        { onConflict: "post_id,user_id" }
      );

      if (error) {
        setActionError(error.message);
        refreshPosts();
      } else {
        recordPostSignal(post, "like");
        if (!hadAnyReaction && post.user_id && post.user_id !== currentUserId) {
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
    }
  };

  const toggleSave = async () => {
    setActionError(null);
    if (!currentUserId) {
      setActionError("Please sign in to save posts.");
      return;
    }

    vibrateTap(10);

    if (isSaved) {
      setIsSaved(false);
      const { error } = await supabase
        .from("saved_posts")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", currentUserId);

      if (error) {
        setIsSaved(true);
      recordPostSignal(post, "save");
        setActionError(error.message);
      } else {
        refreshPosts();
      }
    } else {
      setIsSaved(true);
      recordPostSignal(post, "save");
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

  const sharePost = async () => {
    vibrateTap(8);
    recordPostSignal(post, "share");
    const shareUrl = `https://vibespace-pi.vercel.app/post/${post.id}`;
    const shareText = `${post.username} (${post.mood}): ${post.text || "Check out this vibe on VibeSpace"}`;

    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: "VibeSpace Vibe",
          text: shareText,
          url: shareUrl,
          dialogTitle: "Share this Vibe via...",
        });
        return;
      } catch {
        // User cancelled or native share failed -> fall through
      }
    }

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "VibeSpace Vibe",
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or native share unsupported -> fallback to copy
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const triggerDoubleTapHeart = () => {
    if (readOnly || !currentUserId) return;
    vibrateSuccess();
    setHeartBurst(true);
    setTimeout(() => setHeartBurst(false), 680);
    const alreadyHearted = reactions.some(
      (r) => r.user_id === currentUserId && r.reaction === "heart"
    );
    if (!alreadyHearted) {
      void toggleReaction("heart");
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

  const authorMeta = (
    <div className="flex items-center gap-3 min-w-0">
      <Avatar src={post.avatar} name={post.username} size="md" />
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-sm sm:text-base truncate group-hover:text-sky-300 transition">
            {post.username}
          </span>
          {post.created_at && (
            <span className="text-[11px] text-white/40 shrink-0">
              · {formatRelativeTime(post.created_at)}
            </span>
          )}
          {post.visibility === "followers" && (
            <span
              title="Visible to followers only"
              className="inline-flex items-center gap-1 rounded-full liquid-pill px-2 py-0.5 text-[10px] font-semibold text-sky-100 shrink-0"
            >
              <Users className="h-3 w-3" />
              <span>Private</span>
            </span>
          )}
          {post.visibility === "close_friends" && (
            <span
              title="Visible to Close Friends only"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 shrink-0"
            >
              <HeartHandshake className="h-3 w-3" />
              <span>Close Friends</span>
            </span>
          )}
          {post.expires_at && (
            <span
              title="24h vanishing vibe"
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-semibold text-amber-200 shrink-0"
            >
              <Clock className="h-3 w-3" />
              <span>24h</span>
            </span>
          )}
        </div>
        <span
          className={`mt-1 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${moodStyle.badge}`}
        >
          {post.mood}
        </span>
      </div>
    </div>
  );

  return (
    <>
      <article
        ref={cardRef}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement)?.closest("button, a, input, textarea")) return;
          triggerDoubleTapHeart();
        }}
        onPointerUp={(e) => {
          if (readOnly || (e.target as HTMLElement)?.closest("button, a, input, textarea")) {
            return;
          }
          const now = Date.now();
          if (now - lastCardTapRef.current < 280) {
            lastCardTapRef.current = 0;
            triggerDoubleTapHeart();
          } else {
            lastCardTapRef.current = now;
          }
        }}
        className="vibe-card-perf animate-vibe-fade glass-card glass-card-hover rounded-3xl p-5 sm:p-6 relative overflow-hidden"
      >
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${moodStyle.cardGlow}`}
        />

        <AnimatePresence>
          {heartBurst && (
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.6, 1.3, 1.1], opacity: [0, 1, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            >
              <div className="h-20 w-20 rounded-full liquid-glass flex items-center justify-center shadow-2xl shadow-sky-500/30">
                <Heart className="h-10 w-10 text-rose-400 fill-rose-400" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="relative">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              {rankBadge !== undefined && (
                <span className="inline-flex items-center justify-center h-8 px-3 rounded-full liquid-pill text-sky-100 text-xs font-black tabular-nums shrink-0">
                  #{rankBadge}
                </span>
              )}

              {readOnly ? (
                authorMeta
              ) : (
                <Link href={`/user/${post.user_id}`} className="min-w-0 group">
                  {authorMeta}
                </Link>
              )}
            </div>

            {!readOnly && (
              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  href={`/post/${post.id}`}
                  onClick={() => recordPostSignal(post, "open")}
                  aria-label="Open post"
                  className="inline-flex items-center justify-center text-white/45 hover:text-sky-300 p-1.5 rounded-xl hover:bg-white/[0.06] transition"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </Link>

                {isOwner && (
                  <>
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
                        className="inline-flex items-center justify-center text-white/45 hover:text-red-300 p-1.5 rounded-xl hover:bg-red-500/10 transition cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {recommendReason && (
            <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] border border-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200/85">
              <Sparkles className="h-3 w-3 text-sky-300" />
              <span>{recommendReason}</span>
            </div>
          )}

          {/* Text */}
          {post.text && (
            <p className="text-base sm:text-[17px] text-white/95 leading-relaxed whitespace-pre-wrap">
              {post.text}
            </p>
          )}

          {/* Image with Lightbox */}
          {post.image_url && (
            <button
              type="button"
              onClick={() => {
                recordPostSignal(post, "open");
                setLightboxOpen(true);
              }}
              className="mt-4 block w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40 group cursor-zoom-in"
            >
              <img
                src={post.image_url}
                alt="post"
                loading="lazy"
                decoding="async"
                className="w-full max-h-[480px] object-cover transition duration-500 group-hover:scale-[1.02]"
              />
            </button>
          )}

          {actionError && (
            <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {actionError}
            </div>
          )}

          {/* Reactions + Comments + Save + Share */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 mt-5 pt-4 border-t border-white/10">
            {readOnly ? (
              <>
                <div className="flex gap-1.5 sm:gap-2 flex-wrap">
                  {reactionButtons.map(({ key, emoji }) => {
                    const count = reactions.filter(
                      (r) => r.reaction === key
                    ).length;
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
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200 hover:text-white liquid-pill px-3.5 py-1.5 rounded-full transition"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Sign in to interact</span>
                </Link>
              </>
            ) : (
              <>
                <div className="flex gap-1.5 sm:gap-2 flex-wrap">
                  {reactionButtons.map(({ key, emoji, label }) => {
                    const count = reactions.filter(
                      (r) => r.reaction === key
                    ).length;
                    const active =
                      Boolean(currentUserId) &&
                      reactions.some(
                        (r) =>
                          r.user_id === currentUserId && r.reaction === key
                      );

                    return (
                      <button
                        key={key}
                        type="button"
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => toggleReaction(key)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs sm:text-sm tabular-nums active:scale-90 transition cursor-pointer ${
                          active
                            ? "liquid-pill text-white"
                            : "bg-white/[0.05] hover:bg-white/12 border-white/10 text-white/80"
                        }`}
                      >
                        <span>{emoji}</span>
                        <span>{count}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={sharePost}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold border border-white/10 bg-white/5 hover:bg-white/15 text-white/75 px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
                  >
                    {copiedShare ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    aria-pressed={isSaved}
                    onClick={toggleSave}
                    className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold border px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer ${
                      isSaved
                        ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                        : "bg-white/5 hover:bg-white/15 border-white/10 text-white/75"
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${isSaved ? "fill-current" : ""}`}
                    />
                    {!isSaved && <span>Save</span>}
                  </button>

                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sky-200 hover:text-white liquid-pill px-3.5 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
                    onClick={() => {
                      vibrateTap(6);
                      if (!openComments) recordPostSignal(post, "comment");
                      setOpenComments(!openComments);
                    }}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{commentCount}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Expandable Comments (GPU-only reveal without layout-thrashing height animation) */}
          {!readOnly && openComments && (
            <div className="animate-vibe-fade">
              <CommentSection
                postId={post.id}
                postOwnerId={post.user_id}
                currentUserId={currentUserId}
                onCountChange={setCommentCount}
              />
            </div>
          )}
        </div>
      </article>

      {/* Fullscreen Image Lightbox */}
      <AnimatePresence>
        {lightboxOpen && post.image_url && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="fixed top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
            <img
              src={post.image_url}
              alt="Full post"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85dvh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default memo(FeedPost);
