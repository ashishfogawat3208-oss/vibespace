"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import ChatBubble, {
  type ChatMessage,
  type MessageReaction,
} from "@/components/chat/ChatBubble";
import ChatInput, {
  type SelectedChatMedia,
} from "@/components/chat/ChatInput";
import MessageMenu, { type MenuOpenTrigger } from "@/components/chat/MessageMenu";
import ChatThemeModal from "@/components/chat/ChatThemeModal";
import ChatPollsSection from "@/components/chat/ChatPollsSection";
import ForwardModal from "@/components/chat/ForwardModal";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import { removeStorageFile } from "@/lib/storage";
import { getChatTheme, type ChatPattern } from "@/lib/chatThemes";
import { FadeIn } from "@/components/MotionPrimitives";

const EDIT_WINDOW_MS = 15 * 60 * 1000;

type ReplyPreview = {
  id: number;
  message: string;
  media_type?: "image" | "video" | "audio" | null;
};

type OtherProfile = {
  id: string;
  username: string;
  avatar: string;
};

function getRemainingMinutes(createdAt: string, nowMs: number) {
  const remaining = EDIT_WINDOW_MS - (nowMs - new Date(createdAt).getTime());
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / 60000);
}

export default function ChatPage() {
  return (
    <AuthGate
      icon="💬"
      title="Sign in to chat"
      description="Personal messages are private. Sign in with Google to send or view messages."
    >
      <ChatContent />
    </AuthGate>
  );
}

function ChatContent() {
  const params = useParams();
  const otherUser = params.id as string;
  const { user, profile: myProfile, isNative, refreshBadges } = useAuth();
  const userId = user?.id || "";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [otherProfile, setOtherProfile] = useState<OtherProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState("");
  const [unsendingId, setUnsendingId] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<ReplyPreview | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [holdTrigger, setHoldTrigger] = useState<
    (MenuOpenTrigger & { msgId: number }) | null
  >(null);
  const menuSeqRef = useRef(0);
  const [otherOnline, setOtherOnline] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Chat theme & disappearing timer state
  const [themeId, setThemeId] = useState("midnight-violet");
  const [pattern, setPattern] = useState<ChatPattern>("glow");
  const [disappearHours, setDisappearHours] = useState(0);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const roomChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(
    null
  );
  const lastTypingSentRef = useRef(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressRealtimeUntilRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const markSeen = useCallback(
    async (list: ChatMessage[], currentUser: string) => {
      const unseen = list
        .filter(
          (m) =>
            m.receiver_id === currentUser &&
            m.sender_id === otherUser &&
            !m.seen
        )
        .map((m) => m.id);

      if (!unseen.length) return;

      suppressRealtimeUntilRef.current = Date.now() + 1200;

      await supabase
        .from("messages")
        .update({
          seen: true,
          seen_at: new Date().toISOString(),
        })
        .in("id", unseen);

      refreshBadges();
    },
    [otherUser, refreshBadges]
  );

  const loadTheme = useCallback(
    async (uid: string) => {
      if (!uid || !otherUser) return;
      const [userA, userB] = [uid, otherUser].sort();
      const pairKey = `${userA}:${userB}`;

      const { data } = await supabase
        .from("chat_themes")
        .select("theme_id, pattern, disappear_hours")
        .eq("pair_key", pairKey)
        .single();

      if (data) {
        setThemeId(data.theme_id);
        setPattern((data.pattern as ChatPattern) || "glow");
        setDisappearHours(data.disappear_hours || 0);
      }
    },
    [otherUser]
  );

  const loadMessages = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    try {
      const [{ data }, { data: profileData }] = await Promise.all([
        supabase
          .from("messages")
          .select("*, message_reactions(id, user_id, emoji)")
          .or(
            `and(sender_id.eq.${userId},receiver_id.eq.${otherUser}),and(sender_id.eq.${otherUser},receiver_id.eq.${userId})`
          )
          .order("created_at", { ascending: true }),
        supabase
          .from("profiles")
          .select("id,username,avatar")
          .eq("id", otherUser)
          .single(),
        loadTheme(userId),
      ]);

      if (profileData) {
        setOtherProfile(profileData);
      }

      const nowTs = Date.now();
      const rows = ((data as ChatMessage[]) || []).filter(
        (m) =>
          !m.deleted &&
          (!m.expires_at || new Date(m.expires_at).getTime() > nowTs)
      );

      const replyMap = new Map<number, ReplyPreview>(
        rows.map((m) => [
          m.id,
          {
            id: m.id,
            message: m.message,
            media_type: m.media_type || (m.image_url ? "image" : null),
          },
        ])
      );

      const list: ChatMessage[] = rows.map((m) => ({
        ...m,
        reply: m.reply_to ? replyMap.get(m.reply_to) || null : null,
      }));

      setMessages(list);
      await markSeen(list, userId);
    } finally {
      setLoading(false);
    }
  }, [loadTheme, markSeen, otherUser, userId]);

  useEffect(() => {
    loadMessages();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (Date.now() < suppressRealtimeUntilRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadMessages();
      }, 200);
    };

    const channel = supabase
      .channel(`chat-${otherUser}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [loadMessages, otherUser]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, otherTyping]);

  useEffect(() => {
    if (!userId || !otherUser) return;

    const [userA, userB] = [userId, otherUser].sort();
    const pairKey = `${userA}:${userB}`;
    const roomChannel = supabase.channel(`dm-room-${userA}-${userB}`, {
      config: { presence: { key: userId } },
    });

    roomChannel
      .on("presence", { event: "sync" }, () => {
        const state = roomChannel.presenceState();
        setOtherOnline(Boolean(state[otherUser]?.length));
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload?.senderId === otherUser) {
          setOtherTyping(true);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => {
            setOtherTyping(false);
          }, 2600);
        }
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_themes",
          filter: `pair_key=eq.${pairKey}`,
        },
        (payload) => {
          const next = payload.new as {
            theme_id?: string;
            pattern?: ChatPattern;
            disappear_hours?: number;
          };
          if (next?.theme_id) setThemeId(next.theme_id);
          if (next?.pattern) setPattern(next.pattern);
          if (typeof next?.disappear_hours === "number") {
            setDisappearHours(next.disappear_hours);
          }
        }
      )
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED" && !myProfile?.hide_activity) {
          await roomChannel.track({ online_at: new Date().toISOString() });
        }
      });

    roomChannelRef.current = roomChannel;

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      roomChannelRef.current = null;
      supabase.removeChannel(roomChannel);
    };
  }, [myProfile?.hide_activity, otherUser, userId]);

  const notifyTyping = useCallback(() => {
    if (myProfile?.hide_activity) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 1200) return;
    lastTypingSentRef.current = now;
    roomChannelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { senderId: userId },
    });
  }, [myProfile?.hide_activity, userId]);

  const saveThemeSettings = async (
    nextThemeId: string,
    nextPattern: ChatPattern,
    nextDisappearHours = disappearHours
  ) => {
    if (!userId || !otherUser) return;
    setThemeId(nextThemeId);
    setPattern(nextPattern);
    setDisappearHours(nextDisappearHours);
    setSavingTheme(true);

    const [userA, userB] = [userId, otherUser].sort();
    const pairKey = `${userA}:${userB}`;

    const { error } = await supabase.from("chat_themes").upsert(
      {
        pair_key: pairKey,
        user_a: userA,
        user_b: userB,
        theme_id: nextThemeId,
        pattern: nextPattern,
        disappear_hours: nextDisappearHours,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "pair_key" }
    );

    if (error) {
      setChatError(error.message);
    }
    setSavingTheme(false);
  };

  const cycleDisappearMode = async () => {
    vibrateTap(10);
    const nextHours =
      disappearHours === 0 ? 24 : disappearHours === 24 ? 168 : 0;
    await saveThemeSettings(themeId, pattern, nextHours);
    setNoticeBanner(
      nextHours === 0
        ? "⏱️ Disappearing messages turned off"
        : nextHours === 24
        ? "⏱️ Messages will auto-vanish after 24h"
        : "⏱️ Messages will auto-vanish after 7 days"
    );
    setTimeout(() => setNoticeBanner(null), 2200);
  };

  async function uploadMedia(file: File, currentUserId: string) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `${currentUserId}/${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)}-${safeName}`;

    const cleanContentType = file.type ? file.type.split(";")[0] : undefined;

    const { error } = await supabase.storage
      .from("chat-media")
      .upload(fileName, file, {
        contentType: cleanContentType,
        cacheControl: "3600",
      });

    if (error) {
      throw new Error(error.message);
    }

    return supabase.storage.from("chat-media").getPublicUrl(fileName).data
      .publicUrl;
  }

  async function sendMessage(text: string, media: SelectedChatMedia | null) {
    if (!text.trim() && !media) return;
    if (!userId) {
      setChatError("Please sign in to send messages.");
      return;
    }

    vibrateTap(10);
    setChatError(null);
    setSending(true);

    try {
      let mediaUrl: string | null = null;
      let mediaType: "image" | "video" | "audio" | null = null;

      if (media) {
        mediaUrl = await uploadMedia(media.file, userId);
        mediaType = media.type;
      }

      const expiresAt =
        disappearHours > 0
          ? new Date(Date.now() + disappearHours * 60 * 60 * 1000).toISOString()
          : null;

      const optimistic: ChatMessage = {
        id: Date.now(),
        sender_id: userId,
        receiver_id: otherUser,
        message: text.trim(),
        image_url: mediaType === "image" ? mediaUrl : null,
        media_url: mediaUrl,
        media_type: mediaType,
        created_at: new Date().toISOString(),
        seen: false,
        seen_at: null,
        expires_at: expiresAt,
        edited: false,
        deleted: false,
        reply_to: replyingTo?.id ?? null,
        reply: replyingTo,
        message_reactions: [],
      };

      setMessages((prev) => [...prev, optimistic]);

      const { error } = await supabase.from("messages").insert([
        {
          sender_id: userId,
          receiver_id: otherUser,
          message: text.trim(),
          image_url: mediaType === "image" ? mediaUrl : null,
          media_url: mediaUrl,
          media_type: mediaType,
          reply_to: replyingTo?.id ?? null,
          expires_at: expiresAt,
          seen: false,
          edited: false,
          deleted: false,
        },
      ]);

      if (error) {
        setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
        setChatError(error.message);
      } else {
        setReplyingTo(null);
      }
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Failed to upload media."
      );
    } finally {
      setSending(false);
    }
  }

  async function submitEdit() {
    if (!editingMsg) return;
    const trimmed = editText.trim();
    if (!trimmed) return;

    if (getRemainingMinutes(editingMsg.created_at, Date.now()) <= 0) {
      setChatError("Messages can only be edited within 15 minutes.");
      setEditingMsg(null);
      setEditText("");
      return;
    }

    const targetId = editingMsg.id;
    setChatError(null);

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
      .eq("id", targetId)
      .eq("sender_id", userId);

    if (error) {
      setChatError(error.message);
      loadMessages();
    }
  }

  async function confirmUnsend(msg: ChatMessage) {
    setUnsendingId(null);
    setChatError(null);
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));

    const { error } = await supabase
      .from("messages")
      .update({
        deleted: true,
        message: "",
        image_url: null,
        media_url: null,
        media_type: null,
      })
      .eq("id", msg.id)
      .eq("sender_id", userId);

    if (error) {
      setChatError(error.message);
      loadMessages();
      return;
    }

    await removeStorageFile(msg.media_url, "chat-media");
    await removeStorageFile(msg.image_url, "post-images");
  }

  async function toggleReaction(messageId: number, emoji: string) {
    if (!userId) return;
    vibrateTap(10);
    setChatError(null);

    const target = messages.find((m) => m.id === messageId);
    const currentReactions = target?.message_reactions || [];
    const alreadyReacted = currentReactions.some(
      (r) => r.user_id === userId && r.emoji === emoji
    );

    if (alreadyReacted) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                message_reactions: (m.message_reactions || []).filter(
                  (r) => !(r.user_id === userId && r.emoji === emoji)
                ),
              }
            : m
        )
      );

      const { error } = await supabase
        .from("message_reactions")
        .delete()
        .eq("message_id", messageId)
        .eq("user_id", userId)
        .eq("emoji", emoji);

      if (error) {
        setChatError(error.message);
        loadMessages();
      }
    } else {
      const optimisticReaction: MessageReaction = {
        user_id: userId,
        emoji,
      };
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                message_reactions: [
                  ...(m.message_reactions || []),
                  optimisticReaction,
                ],
              }
            : m
        )
      );

      const { error } = await supabase.from("message_reactions").insert([
        {
          message_id: messageId,
          user_id: userId,
          emoji,
        },
      ]);

      if (error) {
        setChatError(error.message);
        loadMessages();
      }
    }
  }

  const activeTheme = getChatTheme(themeId);
  const patternClass =
    pattern === "dots"
      ? "chat-pattern-dots"
      : pattern === "grid"
      ? "chat-pattern-grid"
      : "";

  const unsendingMessage =
    unsendingId !== null ? messages.find((m) => m.id === unsendingId) : null;

  return (
    <main className="min-h-dvh px-3 sm:px-6 pt-3 sm:pt-6 pb-24 md:pb-10">
      <div className="max-w-3xl mx-auto flex flex-col">
        <Navbar />

        <FadeIn>
          <div
            className={`glass-card rounded-2xl px-4 py-3 mb-4 flex items-center justify-between gap-3 ${activeTheme.headerBorder}`}
          >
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
                  <p
                    className={`text-[11px] ${
                      otherTyping
                        ? `${activeTheme.accentText} font-medium`
                        : otherOnline
                        ? "text-emerald-300"
                        : "text-white/45"
                    }`}
                  >
                    {otherTyping
                      ? "✍️ Typing..."
                      : otherOnline
                      ? "● Online now"
                      : "● Realtime active"}
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  vibrateTap(8);
                  setPollModalOpen(true);
                }}
                title="Create a chat poll"
                className="inline-flex items-center gap-1 text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 sm:px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
              >
                <span>📊</span>
                <span className="hidden sm:inline">Poll</span>
              </button>

              <button
                type="button"
                onClick={cycleDisappearMode}
                title="Toggle disappearing messages"
                className={`inline-flex items-center gap-1 text-xs font-semibold border px-2.5 sm:px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer ${
                  disappearHours > 0
                    ? "bg-amber-500/20 border-amber-400/45 text-amber-200"
                    : "bg-white/10 hover:bg-white/15 border-white/15 text-white/80"
                }`}
              >
                <span>⏱️</span>
                <span className="hidden sm:inline">
                  {disappearHours === 0
                    ? "Vanish"
                    : disappearHours === 24
                    ? "24h"
                    : "7d"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setThemeModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 sm:px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
              >
                <span>🎨</span>
                <span className="hidden sm:inline">Theme</span>
              </button>

              <Link
                href={`/user/${otherUser}`}
                className={`text-xs font-semibold bg-white/10 hover:bg-white/15 border ${activeTheme.headerBorder} ${activeTheme.accentText} px-3 py-1.5 rounded-full transition`}
              >
                Profile
              </Link>
            </div>
          </div>
        </FadeIn>

        {/* Themed Messages Window */}
        <div
          style={{
            background:
              pattern === "none" ? "rgba(10, 10, 16, 0.85)" : activeTheme.windowGradient,
          }}
          className={`rounded-3xl border ${activeTheme.headerBorder} p-4 sm:p-6 h-[56dvh] sm:h-[60dvh] overflow-y-auto flex flex-col shadow-2xl transition-all duration-300 ${patternClass}`}
        >
          {/* Active Theme Pill */}
          <div className="flex justify-center mb-4">
            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              className="rounded-full bg-black/35 hover:bg-black/55 border border-white/10 px-3 py-1 text-[11px] text-white/60 hover:text-white transition cursor-pointer"
            >
              {activeTheme.emoji} {activeTheme.name} theme · Tap to customize
            </button>
          </div>

          <ChatPollsSection
            scope="dm"
            otherUserId={otherUser}
            createOpen={pollModalOpen}
            onCloseCreate={() => setPollModalOpen(false)}
          />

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
            <div className="h-full flex flex-col items-center justify-center text-center text-white/50 gap-2">
              <span className="text-3xl">{activeTheme.emoji}</span>
              <p className="text-sm sm:text-base">
                Start your conversation with{" "}
                {otherProfile?.username || "this user"}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.sender_id === userId;
              const minsLeft = getRemainingMinutes(msg.created_at, nowMs);
              const canEdit = Boolean(isOwn && msg.message && minsLeft > 0);
              const replyPayload = {
                id: msg.id,
                message: msg.message,
                media_type:
                  msg.media_type || (msg.image_url ? ("image" as const) : null),
              };
              const showNotice = (text: string) => {
                setNoticeBanner(text);
                setTimeout(() => setNoticeBanner(null), 1800);
              };

              return (
                <div
                  key={msg.id}
                  id={`message-${msg.id}`}
                  className={`group mb-3.5 flex items-start gap-2 ${
                    isOwn ? "justify-end" : "justify-start"
                  }`}
                >
                  {isOwn && (
                    <div
                      className={
                        isNative
                          ? "contents"
                          : "pt-2 opacity-100 md:opacity-65 md:group-hover:opacity-100 focus-within:opacity-100 transition shrink-0"
                      }
                    >
                      <MessageMenu
                        isOwn={isOwn}
                        canEdit={canEdit}
                        hasText={Boolean(msg.message)}
                        editMinutesLeft={minsLeft}
                        hideTriggerButton={isNative}
                        openTrigger={
                          holdTrigger?.msgId === msg.id ? holdTrigger : null
                        }
                        onReact={(emoji) => toggleReaction(msg.id, emoji)}
                        onReply={() => setReplyingTo(replyPayload)}
                        onForward={() => setForwardingMsg(msg)}
                        onCopy={
                          msg.message
                            ? () => {
                                navigator.clipboard?.writeText(msg.message);
                                showNotice("✓ Message copied to clipboard");
                              }
                            : undefined
                        }
                        onEdit={() => {
                          setEditingMsg(msg);
                          setEditText(msg.message);
                        }}
                        onUnsend={() => setUnsendingId(msg.id)}
                      />
                    </div>
                  )}

                  <div className="max-w-[82%] sm:max-w-[74%]">
                    <ChatBubble
                      message={msg}
                      isOwn={isOwn}
                      currentUserId={userId}
                      theme={activeTheme}
                      onSwipeReply={() => setReplyingTo(replyPayload)}
                      onDoubleTapHeart={() => toggleReaction(msg.id, "❤️")}
                      onLongPress={(rect) => {
                        menuSeqRef.current += 1;
                        setHoldTrigger({
                          msgId: msg.id,
                          seq: menuSeqRef.current,
                          rect,
                        });
                      }}
                      onToggleReaction={(emoji) =>
                        toggleReaction(msg.id, emoji)
                      }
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
                  </div>

                  {!isOwn && (
                    <div
                      className={
                        isNative
                          ? "contents"
                          : "pt-2 opacity-100 md:opacity-65 md:group-hover:opacity-100 focus-within:opacity-100 transition shrink-0"
                      }
                    >
                      <MessageMenu
                        isOwn={isOwn}
                        canEdit={canEdit}
                        hasText={Boolean(msg.message)}
                        editMinutesLeft={minsLeft}
                        hideTriggerButton={isNative}
                        openTrigger={
                          holdTrigger?.msgId === msg.id ? holdTrigger : null
                        }
                        onReact={(emoji) => toggleReaction(msg.id, emoji)}
                        onReply={() => setReplyingTo(replyPayload)}
                        onForward={() => setForwardingMsg(msg)}
                        onCopy={
                          msg.message
                            ? () => {
                                navigator.clipboard?.writeText(msg.message);
                                showNotice("✓ Message copied to clipboard");
                              }
                            : undefined
                        }
                        onEdit={() => {
                          setEditingMsg(msg);
                          setEditText(msg.message);
                        }}
                        onUnsend={() => setUnsendingId(msg.id)}
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}

          <AnimatePresence>
            {otherTyping && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="flex justify-start mb-2"
              >
                <div
                  className={`rounded-2xl rounded-bl-sm px-4 py-2.5 text-xs ${activeTheme.otherBubble} ${activeTheme.accentText} flex items-center gap-2`}
                >
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" />
                  </span>
                  <span>{otherProfile?.username || "User"} is typing</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={bottomRef} />
        </div>

        <AnimatePresence>
          {noticeBanner && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-2 self-center rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-medium text-emerald-200"
            >
              {noticeBanner}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {chatError && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs sm:text-sm text-red-200 flex items-center justify-between"
            >
              <span>{chatError}</span>
              <button
                type="button"
                onClick={() => setChatError(null)}
                className="cursor-pointer"
              >
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>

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
                <button
                  type="button"
                  onClick={submitEdit}
                  className="bg-amber-400 text-black active:scale-95 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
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

        {/* Inline Unsend Confirmation */}
        <AnimatePresence>
          {unsendingMessage && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3"
            >
              <span className="text-xs sm:text-sm text-red-200">
                Unsend this message for everyone?
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => confirmUnsend(unsendingMessage)}
                  className="bg-red-500 hover:bg-red-400 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Unsend
                </button>
                <button
                  type="button"
                  onClick={() => setUnsendingId(null)}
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
          onTyping={notifyTyping}
          sending={sending}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          sendButtonClass={activeTheme.sendButton}
        />
      </div>

      <ChatThemeModal
        open={themeModalOpen}
        activeThemeId={themeId}
        activePattern={pattern}
        saving={savingTheme}
        onSelectTheme={(id) => saveThemeSettings(id, pattern)}
        onSelectPattern={(pat) => saveThemeSettings(themeId, pat)}
        onClose={() => setThemeModalOpen(false)}
      />

      <ForwardModal
        message={forwardingMsg}
        onClose={() => setForwardingMsg(null)}
        onForwarded={(label) => {
          setNoticeBanner(`✓ Forwarded to ${label}`);
          setTimeout(() => setNoticeBanner(null), 2000);
        }}
      />
    </main>
  );
}
