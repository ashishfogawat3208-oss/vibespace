"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Check,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import { useAuth } from "@/components/AuthProvider";
import { springSnappy } from "@/components/MotionPrimitives";
import { APP_VERSION } from "@/lib/appVersion";
import { vibrateHeavy, vibrateSuccess, vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

export type PollRow = {
  id: string;
  creator_id?: string;
  question: string;
  options: string[];
  created_at: string;
  chat_poll_votes?: Array<{ user_id: string; option_index: number }>;
};

export function ChatPollCard({
  poll,
  userId,
  isNative,
  onVote,
  onChanged,
}: {
  poll: PollRow;
  userId: string;
  isNative: boolean;
  onVote: (pollId: string, optionIndex: number) => Promise<void> | void;
  onChanged: () => void;
}) {
  const isCreator = Boolean(userId && poll.creator_id === userId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editQ, setEditQ] = useState(poll.question);
  const [editOpts, setEditOpts] = useState<string[]>(poll.options || []);
  const [busy, setBusy] = useState(false);

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const clearHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isCreator || e.button === 2) return;
    holdStartRef.current = { x: e.clientX, y: e.clientY };
    clearHold();
    holdTimerRef.current = setTimeout(() => {
      vibrateHeavy();
      setMenuOpen(true);
    }, 390);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!holdTimerRef.current) return;
    if (
      Math.hypot(
        e.clientX - holdStartRef.current.x,
        e.clientY - holdStartRef.current.y
      ) > 12
    ) {
      clearHold();
    }
  };

  const saveModify = async () => {
    const cleanQ = editQ.trim();
    const cleanOpts = editOpts.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2 || busy) return;

    setBusy(true);
    const { error } = await supabase
      .from("chat_polls")
      .update({
        question: cleanQ,
        options: cleanOpts,
      })
      .eq("id", poll.id)
      .eq("creator_id", userId);

    setBusy(false);
    if (!error) {
      vibrateSuccess();
      setEditing(false);
      setMenuOpen(false);
      onChanged();
    }
  };

  const unsendPoll = async () => {
    if (!isCreator || busy) return;
    setBusy(true);
    const { error } = await supabase
      .from("chat_polls")
      .delete()
      .eq("id", poll.id)
      .eq("creator_id", userId);

    setBusy(false);
    if (!error) {
      vibrateSuccess();
      setMenuOpen(false);
      onChanged();
    }
  };

  const votes = poll.chat_poll_votes || [];
  const totalVotes = votes.length;
  const myVote = votes.find((v) => v.user_id === userId)?.option_index;

  return (
    <>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={clearHold}
        onPointerCancel={clearHold}
        onContextMenu={(e) => {
          if (!isCreator) return;
          e.preventDefault();
          vibrateHeavy();
          setMenuOpen(true);
        }}
        className={`animate-msg-pop my-2 rounded-[22px] bg-[#131122]/90 border border-purple-400/30 p-3.5 sm:p-4 space-y-2.5 max-w-[88%] sm:max-w-[78%] shadow-lg ${
          isCreator ? "ml-auto" : "mr-auto"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-7 w-7 rounded-full bg-purple-500/20 border border-purple-400/35 flex items-center justify-center text-purple-200 shrink-0">
              <BarChart3 className="h-3.5 w-3.5" />
            </span>
            <div className="text-xs sm:text-sm font-bold text-white leading-snug">
              {poll.question}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] text-white/50 tabular-nums">
              {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
            </span>
            {isCreator && (
              <button
                type="button"
                aria-label="Poll options"
                onClick={(e) => {
                  e.stopPropagation();
                  vibrateTap(8);
                  setMenuOpen(true);
                }}
                className="h-6 w-6 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          {(poll.options || []).map((opt, idx) => {
            const count = votes.filter((v) => v.option_index === idx).length;
            const pct = totalVotes ? Math.round((count / totalVotes) * 100) : 0;
            const picked = myVote === idx;

            return (
              <button
                key={`${poll.id}-${idx}`}
                type="button"
                disabled={!isNative}
                onClick={() => onVote(poll.id, idx)}
                className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                  picked
                    ? "border-purple-400/60 bg-purple-500/20 text-white"
                    : "border-white/10 bg-white/5 text-white/85"
                } ${isNative ? "cursor-pointer active:scale-[0.99]" : "opacity-85"}`}
              >
                <div
                  style={{ width: `${pct}%` }}
                  className="absolute inset-y-0 left-0 bg-purple-500/25 transition-all duration-300"
                />
                <div className="relative flex items-center justify-between gap-2">
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    {picked && <Check className="h-3.5 w-3.5 text-purple-300" />}
                    <span>{opt}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-white/70">
                    {pct}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] text-white/45">
          <span>
            {new Date(poll.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
          {!isNative ? (
            <span className="inline-flex items-center gap-1 text-purple-200/80">
              <Smartphone className="h-3 w-3" />
              <span>Vote in Android App</span>
            </span>
          ) : (
            isCreator && <span>Hold to modify or unsend</span>
          )}
        </div>
      </div>

      {/* Long-press Action Sheet & Modify Modal for Poll Creator */}
      <AnimatePresence>
        {(menuOpen || editing) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setMenuOpen(false);
              setEditing(false);
            }}
            className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="glass-card rounded-t-3xl sm:rounded-3xl max-w-sm w-full p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:pb-5 border border-white/15 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-base font-black flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-purple-300" />
                  <span>{editing ? "Modify Poll" : "Poll Options"}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditing(false);
                  }}
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {editing ? (
                <div className="space-y-3">
                  <input
                    value={editQ}
                    onChange={(e) => setEditQ(e.target.value)}
                    placeholder="Poll question..."
                    className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400/60"
                  />
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {editOpts.map((opt, idx) => (
                      <input
                        key={idx}
                        value={opt}
                        onChange={(e) =>
                          setEditOpts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? e.target.value : item
                            )
                          )
                        }
                        placeholder={`Option ${idx + 1}`}
                        className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2 text-xs outline-none focus:border-purple-400/60"
                      />
                    ))}
                  </div>
                  {editOpts.length < 5 && (
                    <button
                      type="button"
                      onClick={() => setEditOpts((p) => [...p, ""])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:text-purple-200 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Option</span>
                    </button>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy || !editQ.trim()}
                      onClick={saveModify}
                      className="flex-1 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {busy ? "Saving..." : "Save Poll"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap(8);
                      setEditQ(poll.question);
                      setEditOpts([...(poll.options || [])]);
                      setEditing(true);
                    }}
                    className="w-full rounded-2xl bg-white/[0.06] hover:bg-white/10 border border-white/10 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-white cursor-pointer"
                  >
                    <Pencil className="h-4 w-4 text-purple-300" />
                    <span>Modify Poll</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={unsendPoll}
                    className="w-full rounded-2xl bg-red-500/12 hover:bg-red-500/20 border border-red-500/25 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-red-300 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>{busy ? "Unsending..." : "Unsend Poll"}</span>
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

type Props = {
  scope: "dm" | "group";
  otherUserId?: string;
  groupId?: string;
  createOpen: boolean;
  onCloseCreate: () => void;
  clearedAfter?: string;
  refreshSignal?: number;
  onPollsChange?: (polls: PollRow[]) => void;
  onPollCreated?: () => void;
};

export default function ChatPollsSection({
  scope,
  otherUserId,
  groupId,
  createOpen,
  onCloseCreate,
  clearedAfter,
  refreshSignal = 0,
  onPollsChange,
  onPollCreated,
}: Props) {
  const { user, isNative } = useAuth();
  const userId = user?.id || "";

  const [question, setQuestion] = useState("");
  const [optionsText, setOptionsText] = useState(["Yes", "No", "Maybe"]);
  const [creating, setCreating] = useState(false);

  const loadPolls = useCallback(async () => {
    if (!userId) return;
    let query = supabase
      .from("chat_polls")
      .select(
        "id, creator_id, question, options, created_at, chat_poll_votes(user_id, option_index)"
      )
      .order("created_at", { ascending: true })
      .limit(30);

    if (scope === "dm" && otherUserId) {
      const [a, b] = [userId, otherUserId].sort();
      query = query
        .eq("scope", "dm")
        .eq("dm_user_a", a)
        .eq("dm_user_b", b);
    } else if (scope === "group" && groupId) {
      query = query.eq("scope", "group").eq("group_id", groupId);
    } else {
      return;
    }

    const { data } = await query;
    const rows = ((data as unknown as PollRow[]) || []).filter((p) => {
      if (clearedAfter && p.created_at <= clearedAfter) return false;
      return true;
    });
    onPollsChange?.(rows);
  }, [clearedAfter, groupId, onPollsChange, otherUserId, scope, userId]);

  useEffect(() => {
    loadPolls();

    const channel = supabase
      .channel(`polls-${scope}-${otherUserId || groupId || "all"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_polls" },
        () => loadPolls()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_poll_votes" },
        () => loadPolls()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, loadPolls, otherUserId, refreshSignal, scope]);

  const createPoll = async () => {
    if (!userId || !isNative || creating) return;
    const cleanQ = question.trim();
    const cleanOpts = optionsText.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) return;

    vibrateTap(12);
    setCreating(true);

    const payload: Record<string, unknown> = {
      scope,
      creator_id: userId,
      question: cleanQ,
      options: cleanOpts,
    };

    if (scope === "dm" && otherUserId) {
      const [a, b] = [userId, otherUserId].sort();
      payload.dm_user_a = a;
      payload.dm_user_b = b;
    } else if (scope === "group" && groupId) {
      payload.group_id = groupId;
    }

    await supabase.from("chat_polls").insert([payload]);

    setCreating(false);
    setQuestion("");
    setOptionsText(["Yes", "No", "Maybe"]);
    onCloseCreate();
    await loadPolls();
    onPollCreated?.();
  };

  return (
    <AnimatePresence>
      {createOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCloseCreate}
          className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={springSnappy}
            onClick={(e) => e.stopPropagation()}
            className="glass-card rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:pb-5 space-y-4 border border-white/15"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-purple-300" />
                <span>Create Chat Poll</span>
              </h2>
              <button
                type="button"
                onClick={onCloseCreate}
                aria-label="Close"
                className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isNative ? (
              <div className="text-center space-y-3 py-3">
                <p className="text-sm text-white/75">
                  Interactive live Chat Polls are exclusive to the VibeSpace v{APP_VERSION} Android App.
                </p>
                <a
                  href={APK_DOWNLOAD_URL}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 px-5 py-2.5 text-xs font-bold text-white"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Android APK</span>
                </a>
              </div>
            ) : (
              <>
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question..."
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400/60"
                />
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {optionsText.map((opt, idx) => (
                    <input
                      key={idx}
                      value={opt}
                      onChange={(e) =>
                        setOptionsText((prev) =>
                          prev.map((item, i) =>
                            i === idx ? e.target.value : item
                          )
                        )
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2 text-xs outline-none focus:border-purple-400/60"
                    />
                  ))}
                </div>
                {optionsText.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setOptionsText((p) => [...p, ""])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:text-purple-200 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Option</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={creating || !question.trim()}
                  onClick={createPoll}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{creating ? "Posting Poll..." : "Send Poll to Chat"}</span>
                </button>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
