"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, X } from "lucide-react";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import { useAuth } from "@/components/AuthProvider";
import { springSnappy } from "@/components/MotionPrimitives";
import { APP_VERSION } from "@/lib/appVersion";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

type PollRow = {
  id: string;
  question: string;
  options: string[];
  created_at: string;
  chat_poll_votes?: Array<{ user_id: string; option_index: number }>;
};

type Props = {
  scope: "dm" | "group";
  otherUserId?: string;
  groupId?: string;
  createOpen: boolean;
  onCloseCreate: () => void;
};

export default function ChatPollsSection({
  scope,
  otherUserId,
  groupId,
  createOpen,
  onCloseCreate,
}: Props) {
  const { user, isNative } = useAuth();
  const userId = user?.id || "";

  const [polls, setPolls] = useState<PollRow[]>([]);
  const [question, setQuestion] = useState("");
  const [optionsText, setOptionsText] = useState(["Yes", "No", "Maybe"]);
  const [creating, setCreating] = useState(false);

  const loadPolls = useCallback(async () => {
    if (!userId) return;
    let query = supabase
      .from("chat_polls")
      .select("id, question, options, created_at, chat_poll_votes(user_id, option_index)")
      .order("created_at", { ascending: false })
      .limit(5);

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
    setPolls((data as unknown as PollRow[]) || []);
  }, [groupId, otherUserId, scope, userId]);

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
  }, [groupId, loadPolls, otherUserId, scope]);

  const vote = async (pollId: string, optionIndex: number) => {
    if (!userId || !isNative) return;
    vibrateTap(10);
    await supabase.from("chat_poll_votes").upsert(
      {
        poll_id: pollId,
        user_id: userId,
        option_index: optionIndex,
      },
      { onConflict: "poll_id,user_id" }
    );
    loadPolls();
  };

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
    loadPolls();
  };

  return (
    <>
      {polls.length > 0 && (
        <div className="mb-4 space-y-2.5">
          {polls.map((poll) => {
            const votes = poll.chat_poll_votes || [];
            const totalVotes = votes.length;
            const myVote = votes.find((v) => v.user_id === userId)?.option_index;

            return (
              <div
                key={poll.id}
                className="rounded-2xl bg-black/45 border border-purple-400/30 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-bold text-white">
                    📊 {poll.question}
                  </div>
                  <span className="text-[10px] text-white/50 shrink-0">
                    {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
                  </span>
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
                        onClick={() => vote(poll.id, idx)}
                        className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                          picked
                            ? "border-purple-400/60 bg-purple-500/20 text-white"
                            : "border-white/10 bg-white/5 text-white/85"
                        } ${isNative ? "cursor-pointer active:scale-[0.99]" : "opacity-85"}`}
                      >
                        <div
                          style={{ width: `${pct}%` }}
                          className="absolute inset-y-0 left-0 bg-purple-500/25 transition-all"
                        />
                        <div className="relative flex items-center justify-between gap-2">
                          <span className="font-semibold">
                            {picked ? "✓ " : ""}
                            {opt}
                          </span>
                          <span className="text-[11px] tabular-nums text-white/70">
                            {pct}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {!isNative && (
                  <p className="text-[10px] text-purple-200/80">
                    📲 Vote & create chat polls inside the VibeSpace Android App.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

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
              className="glass-card rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 border border-white/15"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black">📊 Create Chat Poll</h2>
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
                    className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none"
                  />
                  <div className="space-y-2">
                    {optionsText.map((opt, idx) => (
                      <input
                        key={idx}
                        value={opt}
                        onChange={(e) =>
                          setOptionsText((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                        placeholder={`Option ${idx + 1}`}
                        className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2 text-xs outline-none"
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={creating || !question.trim()}
                    onClick={createPoll}
                    className="w-full rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {creating ? "Posting Poll..." : "Send Poll to Chat 📊"}
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
