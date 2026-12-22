"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, MessageSquareQuote, Plus, Smartphone, Trash2, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/components/AuthProvider";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import { springSnappy } from "@/components/MotionPrimitives";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

type VibeNoteUser = {
  id: string;
  username: string;
  avatar: string;
  status_note: string;
  status_note_updated_at: string;
};

export default function VibeNotesStrip() {
  const { user, profile, isNative, refreshProfile } = useAuth();
  const [notes, setNotes] = useState<VibeNoteUser[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadNotes = useCallback(async () => {
    if (!user?.id) return;
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data } = await supabase
      .from("profiles")
      .select("id, username, avatar, status_note, status_note_updated_at")
      .not("status_note", "is", null)
      .neq("status_note", "")
      .gt("status_note_updated_at", cutoff)
      .order("status_note_updated_at", { ascending: false })
      .limit(20);

    if (data) {
      setNotes(data as VibeNoteUser[]);
    }
  }, [user?.id]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const myActiveNote = notes.find((n) => n.id === user?.id)?.status_note || "";

  const openEditor = () => {
    vibrateTap(8);
    setNoteInput(myActiveNote);
    setModalOpen(true);
  };

  const saveNote = async (nextText: string) => {
    if (!user?.id || saving) return;
    setSaving(true);
    vibrateTap(10);
    const trimmed = nextText.trim().slice(0, 60);
    await supabase
      .from("profiles")
      .update({
        status_note: trimmed || null,
        status_note_updated_at: trimmed ? new Date().toISOString() : null,
      })
      .eq("id", user.id);

    await Promise.all([refreshProfile(), loadNotes()]);
    setSaving(false);
    setModalOpen(false);
  };

  if (!user) return null;

  const myName =
    profile?.username ||
    (user.user_metadata?.full_name as string | undefined) ||
    "You";
  const myAvatar =
    profile?.avatar ||
    (user.user_metadata?.avatar_url as string | undefined) ||
    "";

  const otherNotes = notes.filter((n) => n.id !== user.id);

  return (
    <>
      <div className="glass-card rounded-3xl px-3.5 py-3 mb-5">
        <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200/85">
            <MessageSquareQuote className="h-3.5 w-3.5 text-sky-300" />
            <span>24h Vibe Notes</span>
          </div>
          {!isNative && (
            <span className="text-[10px] font-semibold text-white/45">
              Post notes in Android App
            </span>
          )}
        </div>

        <div className="flex items-end gap-3.5 overflow-x-auto no-scrollbar pt-1">
          {/* Your Vibe Note */}
          <button
            type="button"
            onClick={openEditor}
            className="flex flex-col items-center gap-1.5 shrink-0 max-w-[84px] cursor-pointer active:scale-95 transition group"
          >
            <div className="relative mb-0.5 rounded-2xl liquid-pill px-2.5 py-1 text-[10px] font-semibold text-white/90 max-w-[84px] truncate">
              {myActiveNote || "Share note..."}
            </div>
            <div className="relative">
              <Avatar src={myAvatar} name={myName} size="md" />
              <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full liquid-accent-btn border-2 border-[#070a13] flex items-center justify-center text-white">
                <Plus className="h-3 w-3" strokeWidth={2.6} />
              </span>
            </div>
            <span className="text-[11px] text-white/70 font-medium truncate max-w-[74px]">
              Your Note
            </span>
          </button>

          {otherNotes.map((item) => (
            <Link
              key={item.id}
              href={`/messages/${item.id}`}
              onClick={() => vibrateTap(6)}
              className="flex flex-col items-center gap-1.5 shrink-0 max-w-[88px] active:scale-95 transition"
            >
              <div className="mb-0.5 rounded-2xl bg-white/[0.09] border border-white/15 px-2.5 py-1 text-[10px] font-medium text-white/90 max-w-[88px] truncate shadow-sm">
                {item.status_note}
              </div>
              <Avatar src={item.avatar} name={item.username} size="md" />
              <span className="text-[11px] text-white/75 font-medium truncate max-w-[76px]">
                {item.username}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {mounted && typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {modalOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setModalOpen(false)}
                  className="fixed inset-0 z-[9998] bg-[#04070e]/90 backdrop-blur-xl flex items-center justify-center p-4"
                >
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    transition={springSnappy}
                    onClick={(e) => e.stopPropagation()}
                    className="liquid-glass rounded-3xl max-w-sm w-full p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-black flex items-center gap-2">
                        <MessageSquareQuote className="h-4 w-4 text-sky-300" />
                        <span>Your 24h Vibe Note</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        className="h-8 w-8 rounded-full bg-white/10 inline-flex items-center justify-center cursor-pointer"
                        aria-label="Close"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {!isNative ? (
                      <div className="space-y-3 text-center py-2">
                        <p className="text-xs text-white/65">
                          Posting custom 24h Vibe Notes is unlocked in the VibeSpace Android App.
                        </p>
                        <a
                          href={APK_DOWNLOAD_URL}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl liquid-accent-btn px-4 py-3 text-xs font-bold text-white"
                        >
                          <Smartphone className="h-4 w-4" />
                          <span>Get VibeSpace Android APK</span>
                        </a>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <input
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            maxLength={60}
                            placeholder="Listening to late-night lo-fi..."
                            className="w-full rounded-2xl bg-black/45 border border-white/15 px-4 py-3 text-sm text-white placeholder:text-white/40 outline-none focus:border-sky-400/60"
                          />
                          <div className="flex justify-between text-[11px] text-white/45 px-1">
                            <span>Visible for 24 hours in Messages</span>
                            <span className="tabular-nums">{noteInput.length}/60</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {myActiveNote && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => saveNote("")}
                              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-red-500/15 border border-red-400/30 px-4 py-3 text-xs font-bold text-red-200 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Clear</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={saving || !noteInput.trim()}
                            onClick={() => saveNote(noteInput)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl liquid-accent-btn py-3 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="h-4 w-4" />
                            <span>{saving ? "Saving..." : "Share Note"}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  );
}
