"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import ChatBubble from "@/components/chat/ChatBubble";
import ChatInput from "@/components/chat/ChatInput";
import MessageMenu from "@/components/chat/MessageMenu";
import { supabase } from "@/lib/supabase";
import { FadeIn, springSnappy } from "@/components/MotionPrimitives";

type ReplyPreview = {
  id: number;
  message: string;
};

type Message = {
  id: number;
  sender_id: string;
  receiver_id: string;
  message: string;
  image_url: string | null;
  created_at: string;
  seen: boolean;
  seen_at: string | null;
  edited: boolean;
  deleted: boolean;
  reply_to: number | null;
  reply: ReplyPreview | null;
};

type OtherProfile = {
  id: string;
  username: string;
  avatar: string;
};

export default function ChatPage() {
  const params = useParams();
  const otherUser = params.id as string;

  const [messages, setMessages] = useState<Message[]>([]);
  const [otherProfile, setOtherProfile] = useState<OtherProfile | null>(null);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editText, setEditText] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<ReplyPreview | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  const markSeen = useCallback(
    async (list: Message[], currentUser: string) => {
      const unseen = list
        .filter(
          (m) =>
            m.receiver_id === currentUser &&
            m.sender_id === otherUser &&
            !m.seen
        )
        .map((m) => m.id);

      if (!unseen.length) return;

      await supabase
        .from("messages")
        .update({
          seen: true,
          seen_at: new Date().toISOString(),
        })
        .in("id", unseen);
    },
    [otherUser]
  );

  const loadMessages = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const [{ data }, { data: profileData }] = await Promise.all([
      supabase
        .from("messages")
        .select("*")
        .or(
          `and(sender_id.eq.${user.id},receiver_id.eq.${otherUser}),and(sender_id.eq.${otherUser},receiver_id.eq.${user.id})`
        )
        .order("created_at", { ascending: true }),
      supabase
        .from("profiles")
        .select("id,username,avatar")
        .eq("id", otherUser)
        .single(),
    ]);

    if (profileData) {
      setOtherProfile(profileData);
    }

    const rows = (data || []).filter((m) => !m.deleted);

    const replyMap = new Map(
      rows.map((m) => [
        m.id,
        {
          id: m.id,
          message: m.message,
        },
      ])
    );

    const list: Message[] = rows.map((m) => ({
      ...m,
      reply: m.reply_to ? replyMap.get(m.reply_to) || null : null,
    }));

    setMessages(list);
    setLoading(false);
    await markSeen(list, user.id);
  }, [markSeen, otherUser]);

  useEffect(() => {
    loadMessages();

    const channel = supabase
      .channel(`chat-${otherUser}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
        },
        () => {
          loadMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadMessages, otherUser]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function uploadImage(file: File, currentUserId: string) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `${currentUserId}/${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)}-${safeName}`;

    const { error } = await supabase.storage
      .from("post-images")
      .upload(fileName, file);

    if (error) return null;

    return supabase.storage.from("post-images").getPublicUrl(fileName).data
      .publicUrl;
  }

  async function sendMessage(text: string, image: File | null) {
    if (!text.trim() && !image) return;
    setSending(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      let imageUrl: string | null = null;
      if (image) {
        imageUrl = await uploadImage(image, user.id);
      }

      const optimistic: Message = {
        id: Date.now(),
        sender_id: user.id,
        receiver_id: otherUser,
        message: text,
        image_url: imageUrl,
        created_at: new Date().toISOString(),
        seen: false,
        seen_at: null,
        edited: false,
        deleted: false,
        reply_to: replyingTo?.id ?? null,
        reply: replyingTo,
      };

      setMessages((prev) => [...prev, optimistic]);

      const { error } = await supabase.from("messages").insert([
        {
          sender_id: user.id,
          receiver_id: otherUser,
          message: text,
          image_url: imageUrl,
          reply_to: replyingTo?.id ?? null,
          seen: false,
          edited: false,
          deleted: false,
        },
      ]);

      if (error) {
        setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
        console.error(error);
      } else {
        setReplyingTo(null);
      }
    } finally {
      setSending(false);
    }
  }

  async function submitEdit() {
    if (!editingMsg) return;
    const trimmed = editText.trim();
    if (!trimmed) return;

    const targetId = editingMsg.id;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === targetId ? { ...m, message: trimmed, edited: true } : m
      )
    );
    setEditingMsg(null);
    setEditText("");

    const { error } = await supabase
      .from("messages")
      .update({
        message: trimmed,
        edited: true,
      })
      .eq("id", targetId);

    if (error) {
      console.error(error);
      loadMessages();
    }
  }

  async function confirmDelete(id: number) {
    setDeletingId(null);
    setMessages((prev) => prev.filter((m) => m.id !== id));

    const { error } = await supabase
      .from("messages")
      .update({ deleted: true })
      .eq("id", id);

    if (error) {
      console.error(error);
      loadMessages();
    }
  }

  return (
    <main className="min-h-dvh px-3 sm:px-6 pt-3 sm:pt-6 pb-24 md:pb-10">
      <div className="max-w-3xl mx-auto flex flex-col">
        <Navbar />

        {/* Chat Header */}
        <FadeIn>
          <div className="glass-card rounded-2xl px-4 py-3 mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/messages"
                aria-label="Back to messages"
                className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-sm transition shrink-0"
              >
                ←
              </Link>

              <Link
                href={`/user/${otherUser}`}
                className="flex items-center gap-3 min-w-0 hover:opacity-90 transition"
              >
                <Avatar
                  src={otherProfile?.avatar}
                  name={otherProfile?.username || "Chat"}
                  size="md"
                />
                <div className="min-w-0">
                  <h1 className="font-bold text-base sm:text-lg truncate">
                    {otherProfile?.username || "Direct Chat"}
                  </h1>
                  <p className="text-[11px] text-emerald-300/80">
                    ● Realtime active
                  </p>
                </div>
              </Link>
            </div>

            <Link
              href={`/user/${otherUser}`}
              className="text-xs font-semibold text-purple-300 bg-purple-500/15 border border-purple-400/25 px-3 py-1.5 rounded-full hover:bg-purple-500/25 transition shrink-0"
            >
              Profile
            </Link>
          </div>
        </FadeIn>

        {/* Messages Window */}
        <div className="glass-card rounded-3xl p-4 sm:p-6 h-[56dvh] sm:h-[60dvh] overflow-y-auto flex flex-col">
          {loading ? (
            <div className="space-y-3 my-auto">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`h-12 w-48 rounded-2xl bg-white/10 animate-pulse ${
                    i % 2 === 0 ? "ml-auto" : ""
                  }`}
                />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-white/45 gap-2">
              <span className="text-3xl">👋</span>
              <p className="text-sm sm:text-base">
                Start your conversation with{" "}
                {otherProfile?.username || "this user"}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.sender_id === userId;

              return (
                <div
                  key={msg.id}
                  id={`message-${msg.id}`}
                  className="group relative"
                >
                  <ChatBubble
                    message={msg}
                    isOwn={isOwn}
                    onReplyClick={() => {
                      if (!msg.reply) return;
                      document
                        .getElementById(`message-${msg.reply.id}`)
                        ?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                    }}
                  />

                  <div
                    className={`absolute top-2 ${
                      isOwn ? "right-2" : "left-2"
                    } opacity-100 md:opacity-0 md:group-hover:opacity-100 transition`}
                  >
                    <MessageMenu
                      isOwn={isOwn}
                      onReply={() =>
                        setReplyingTo({ id: msg.id, message: msg.message })
                      }
                      onEdit={() => {
                        setEditingMsg(msg);
                        setEditText(msg.message);
                      }}
                      onDelete={() => setDeletingId(msg.id)}
                    />
                  </div>
                </div>
              );
            })
          )}

          <div ref={bottomRef} />
        </div>

        {/* Inline Edit Banner */}
        <AnimatePresence>
          {editingMsg && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mt-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitEdit();
                }}
                placeholder="Edit message..."
                className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-amber-300/60"
              />
              <div className="flex gap-2 justify-end">
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  transition={springSnappy}
                  onClick={submitEdit}
                  className="bg-amber-400 text-black px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Save
                </motion.button>
                <button
                  onClick={() => {
                    setEditingMsg(null);
                    setEditText("");
                  }}
                  className="bg-white/10 px-3 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline Delete Confirmation */}
        <AnimatePresence>
          {deletingId !== null && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3"
            >
              <span className="text-xs sm:text-sm text-red-200">
                Delete this message?
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => confirmDelete(deletingId)}
                  className="bg-red-500 hover:bg-red-400 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Delete
                </button>
                <button
                  onClick={() => setDeletingId(null)}
                  className="bg-white/10 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <ChatInput
          onSend={sendMessage}
          sending={sending}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
        />
      </div>
    </main>
  );
}
