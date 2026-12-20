"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Trash2 } from "lucide-react";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import { createNotification, getCurrentActorName } from "@/lib/notifications";
import Avatar from "./Avatar";

const EDIT_WINDOW_MS = 15 * 60 * 1000;

export type PostComment = {
  id: number;
  post_id: number;
  user_id: string;
  text: string;
  edited: boolean;
  created_at: string;
  updated_at: string | null;
  username?: string;
  avatar?: string;
};

type Props = {
  postId: number;
  postOwnerId: string;
  currentUserId: string;
  onCountChange?: (count: number) => void;
};

function getRemainingMinutes(createdAt: string, nowMs: number) {
  const elapsed = nowMs - new Date(createdAt).getTime();
  const remaining = EDIT_WINDOW_MS - elapsed;
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / 60000);
}

export default function CommentSection({
  postId,
  postOwnerId,
  currentUserId,
  onCountChange,
}: Props) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(interval);
  }, []);

  const loadComments = useCallback(async () => {
    const { data, error: fetchError } = await supabase
      .from("post_comments")
      .select("*")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const rows = data || [];
    const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
    let profileMap = new Map<string, { username: string; avatar: string }>();

    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id,username,avatar")
        .in("id", userIds);

      profileMap = new Map(
        (profiles || []).map((p) => [
          p.id,
          { username: p.username || "Vibe User", avatar: p.avatar || "" },
        ])
      );
    }

    const enriched: PostComment[] = rows.map((row) => ({
      ...row,
      username: profileMap.get(row.user_id)?.username || "Vibe User",
      avatar: profileMap.get(row.user_id)?.avatar || "",
    }));

    setComments(enriched);
    onCountChange?.(enriched.length);
    setLoading(false);
  }, [onCountChange, postId]);

  useEffect(() => {
    loadComments();

    const channel = supabase
      .channel(`post-comments-${postId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "post_comments",
          filter: `post_id=eq.${postId}`,
        },
        () => {
          loadComments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadComments, postId]);

  const handleAdd = async () => {
    setError(null);
    const trimmed = newComment.trim();
    if (!trimmed) return;

    if (!currentUserId) {
      setError("Please sign in to comment.");
      return;
    }

    setSubmitting(true);
    const { error: insertError } = await supabase.from("post_comments").insert([
      {
        post_id: postId,
        user_id: currentUserId,
        text: trimmed,
      },
    ]);

    if (insertError) {
      setError(insertError.message);
    } else {
      setNewComment("");
      await loadComments();
      if (postOwnerId && postOwnerId !== currentUserId) {
        const actorName = await getCurrentActorName(currentUserId);
        await createNotification({
          senderId: currentUserId,
          receiverId: postOwnerId,
          type: "comment",
          postId,
          text: `${actorName} commented on your vibe: "${trimmed.slice(0, 50)}${
            trimmed.length > 50 ? "…" : ""
          }" 💬`,
        });
      }
    }
    setSubmitting(false);
  };

  const handleSaveEdit = async (comment: PostComment) => {
    setError(null);
    const trimmed = editText.trim();
    if (!trimmed) return;

    if (getRemainingMinutes(comment.created_at, Date.now()) <= 0) {
      setError("Comments can only be edited within 15 minutes of posting.");
      setEditingId(null);
      return;
    }

    setSavingEdit(true);
    const { data, error: updateError } = await supabase
      .from("post_comments")
      .update({
        text: trimmed,
        edited: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", comment.id)
      .eq("user_id", currentUserId)
      .select();

    if (updateError) {
      setError(updateError.message);
    } else if (!data || data.length === 0) {
      setError("Edit window expired (15 minutes limit).");
    } else {
      setEditingId(null);
      setEditText("");
      await loadComments();
    }
    setSavingEdit(false);
  };

  const handleDelete = async (commentId: number) => {
    setError(null);
    const next = comments.filter((c) => c.id !== commentId);
    setComments(next);
    onCountChange?.(next.length);

    const { error: deleteError } = await supabase
      .from("post_comments")
      .delete()
      .eq("id", commentId)
      .eq("user_id", currentUserId);

    if (deleteError) {
      setError(deleteError.message);
      loadComments();
    }
  };

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      {loading ? (
        <div className="space-y-2 mb-3">
          <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
          <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
        </div>
      ) : comments.length > 0 ? (
        <div className="space-y-2.5 mb-3 max-h-72 overflow-y-auto pr-1">
          <AnimatePresence initial={false}>
            {comments.map((item) => {
              const isOwn = currentUserId === item.user_id;
              const minsLeft = getRemainingMinutes(item.created_at, nowMs);
              const canEdit = isOwn && minsLeft > 0;
              const isEditing = editingId === item.id;

              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="bg-white/5 border border-white/10 rounded-2xl p-3 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/user/${item.user_id}`}
                      className="flex items-center gap-2 min-w-0 hover:text-purple-300 transition"
                    >
                      <Avatar src={item.avatar} name={item.username} size="sm" />
                      <div className="min-w-0">
                        <span className="font-semibold text-xs sm:text-sm truncate block">
                          {item.username}
                        </span>
                        <span className="text-[11px] text-white/40">
                          {new Date(item.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          {item.edited ? " · edited" : ""}
                        </span>
                      </div>
                    </Link>

                    {isOwn && !isEditing && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              vibrateTap(6);
                              setEditingId(item.id);
                              setEditText(item.text);
                              setError(null);
                            }}
                            title={`${minsLeft}m left to edit`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-purple-300 bg-purple-500/15 border border-purple-400/25 px-2.5 py-1 rounded-full hover:bg-purple-500/25 transition cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit ({minsLeft}m)</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            vibrateTap(10);
                            handleDelete(item.id);
                          }}
                          aria-label="Delete comment"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-red-300 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-full hover:bg-red-500/20 transition cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
                      <input
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveEdit(item);
                        }}
                        className="flex-1 bg-black/40 border border-purple-400/40 rounded-xl px-3 py-2 text-sm outline-none"
                      />
                      <div className="flex gap-1.5 justify-end">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(item)}
                          className="bg-purple-500 hover:bg-purple-400 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {savingEdit ? "..." : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditText("");
                          }}
                          className="bg-white/10 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-white/90 whitespace-pre-wrap break-words">
                      {item.text}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      ) : (
        <p className="text-xs text-white/40 mb-3">
          No comments yet — start the conversation.
        </p>
      )}

      {error && (
        <div className="mb-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="flex gap-2">
        <input
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleAdd();
          }}
          placeholder={
            currentUserId ? "Write a comment..." : "Sign in to write a comment..."
          }
          disabled={!currentUserId || submitting}
          className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-sm placeholder:text-white/35 focus:border-purple-400/60 outline-none disabled:opacity-50"
        />

        <button
          type="button"
          disabled={!currentUserId || submitting || !newComment.trim()}
          onClick={handleAdd}
          className="bg-purple-500 hover:bg-purple-400 active:scale-95 disabled:opacity-45 px-4 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer shrink-0"
        >
          {submitting ? "..." : "Send"}
        </button>
      </div>
    </div>
  );
}
