"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Home,
  Palette,
  Pin,
  Search,
  Timer,
  User as UserIcon,
  X,
} from "lucide-react";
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
import ChatPollsSection, {
  ChatPollCard,
  type PollRow,
} from "@/components/chat/ChatPollsSection";
import ForwardModal from "@/components/chat/ForwardModal";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import type { NotificationPrefs } from "@/lib/notifications";
import { supabase } from "@/lib/supabase";
import { removeStorageFile } from "@/lib/storage";
import { getChatTheme, type ChatPattern } from "@/lib/chatThemes";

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
  const [polls, setPolls] = useState<PollRow[]>([]);
  const [pollRefreshKey, setPollRefreshKey] = useState(0);
  const [pinnedMessageId, setPinnedMessageId] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatQuery, setChatQuery] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);
  const [savingTheme, setSavingTheme] = useState(false);
  const [viewOnceMsg, setViewOnceMsg] = useState<ChatMessage | null>(null);

  const clearedAfter = (
    (myProfile?.notification_prefs as NotificationPrefs | undefined)
      ?.chat_cleared_at || {}
  )[otherUser];
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [aiSuggestLoading, setAiSuggestLoading] = useState(false);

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
      if (myProfile?.notification_prefs?.hide_read_receipts) return;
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
    [myProfile?.notification_prefs?.hide_read_receipts, otherUser, refreshBadges]
  );

  const loadTheme = useCallback(
    async (uid: string) => {
      if (!uid || !otherUser) return;
      const [userA, userB] = [uid, otherUser].sort();
      const pairKey = `${userA}:${userB}`;

      const { data } = await supabase
        .from("chat_themes")
        .select("theme_id, pattern, disappear_hours, pinned_message_id")
        .eq("pair_key", pairKey)
        .single();

      if (data) {
        setThemeId(data.theme_id);
        setPattern((data.pattern as ChatPattern) || "glow");
        setDisappearHours(data.disappear_hours || 0);
        setPinnedMessageId(data.pinned_message_id ?? null);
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
          (!clearedAfter || m.created_at > clearedAfter) &&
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
  }, [clearedAfter, loadTheme, markSeen, otherUser, userId]);

  const votePoll = async (pollId: string, optionIndex: number) => {
    if (!userId || !isNative) return;
    vibrateTap(10);
    setPolls((prev) =>
      prev.map((p) => {
        if (p.id !== pollId) return p;
        const others = (p.chat_poll_votes || []).filter(
          (v) => v.user_id !== userId
        );
        return {
          ...p,
          chat_poll_votes: [...others, { user_id: userId, option_index: optionIndex }],
        };
      })
    );
    await supabase.from("chat_poll_votes").upsert(
      {
        poll_id: pollId,
        user_id: userId,
        option_index: optionIndex,
      },
      { onConflict: "poll_id,user_id" }
    );
  };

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
            pinned_message_id?: number | null;
          };
          if (next?.theme_id) setThemeId(next.theme_id);
          if (next?.pattern) setPattern(next.pattern);
          if (typeof next?.disappear_hours === "number") {
            setDisappearHours(next.disappear_hours);
          }
          if ("pinned_message_id" in (next || {})) {
            setPinnedMessageId(next.pinned_message_id ?? null);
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

  const togglePinMessage = async (msgId: number) => {
    if (!userId || !otherUser || !isNative) return;
    const nextPinned = pinnedMessageId === msgId ? null : msgId;
    setPinnedMessageId(nextPinned);
    vibrateTap(10);

    const [userA, userB] = [userId, otherUser].sort();
    const pairKey = `${userA}:${userB}`;

    await supabase.from("chat_themes").upsert(
      {
        pair_key: pairKey,
        user_a: userA,
        user_b: userB,
        theme_id: themeId,
        pattern,
        disappear_hours: disappearHours,
        pinned_message_id: nextPinned,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "pair_key" }
    );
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

  async function sendMessage(
    text: string,
    media: SelectedChatMedia | null,
    options?: { viewOnce?: boolean }
  ) {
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

      const isViewOnce = Boolean(
        options?.viewOnce &&
          mediaUrl &&
          (mediaType === "image" || mediaType === "video")
      );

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
        view_once: isViewOnce,
        view_once_opened: false,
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
          view_once: isViewOnce,
          view_once_opened: false,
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

  const requestAiReplies = async () => {
    if (aiSuggestLoading) return;
    setAiSuggestLoading(true);
    try {
      const lastIncoming =
        [...messages]
          .reverse()
          .find((m) => m.sender_id !== userId && m.message)?.message || "";
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "dm_reply",
          prompt: lastIncoming,
          tone: "authentic",
        }),
      });
      const data = await res.json();
      setAiSuggestions(Array.isArray(data.results) ? data.results.slice(0, 3) : []);
    } finally {
      setAiSuggestLoading(false);
    }
  };

  const activeTheme = getChatTheme(themeId);
  const patternClass =
    pattern === "dots"
      ? "chat-pattern-dots"
      : pattern === "grid"
      ? "chat-pattern-grid"
      : "";

  const unsendingMessage =
    unsendingId !== null ? messages.find((m) => m.id === unsendingId) : null;

  const pinnedMsg =
    pinnedMessageId !== null
      ? messages.find((m) => m.id === pinnedMessageId) || null
      : null;

  const trimmedQuery = chatQuery.trim().toLowerCase();
  const matchingIds = trimmedQuery
    ? messages
        .filter((m) => (m.message || "").toLowerCase().includes(trimmedQuery))
        .map((m) => m.id)
    : [];
  const activeMatchId = matchingIds[matchIdx] ?? null;

  const jumpToMatch = (nextIdx: number) => {
    if (matchingIds.length === 0) return;
    const wrapped = (nextIdx + matchingIds.length) % matchingIds.length;
    setMatchIdx(wrapped);
    const id = matchingIds[wrapped];
    document.getElementById(`message-${id}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  return (
    <main
      style={{
        background:
          pattern === "none" ? "#050508" : activeTheme.windowGradient,
      }}
      className={`h-dvh flex flex-col overflow-hidden ${patternClass}`}
    >
      <div className="max-w-3xl w-full mx-auto flex-1 min-h-0 flex flex-col">
        <div className="hidden md:block px-4 pt-3 shrink-0">
          <Navbar />
        </div>

        {/* Sleek Floating Translucent Chat Header */}
        <header className="px-3 sm:px-5 pt-[calc(env(safe-area-inset-top)+0.55rem)] pb-2 shrink-0">
          <div className="rounded-full bg-[#090913]/80 backdrop-blur-xl border border-white/10 px-2.5 sm:px-3.5 py-2 flex items-center justify-between gap-2 shadow-lg shadow-black/40">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/messages"
                aria-label="Back to messages"
                className="h-9 w-9 rounded-full bg-white/[0.08] hover:bg-white/15 flex items-center justify-center transition shrink-0 active:scale-92"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>

              <Link
                href="/"
                aria-label="Home feed"
                className="md:hidden h-9 w-9 rounded-full bg-white/[0.08] hover:bg-white/15 flex items-center justify-center transition shrink-0 active:scale-92"
              >
                <Home className="h-4 w-4 text-white/85" />
              </Link>

              <Link
                href={`/user/${otherUser}`}
                className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition"
              >
                <Avatar
                  src={otherProfile?.avatar}
                  name={otherProfile?.username || "Chat"}
                  size="sm"
                />
                <div className="min-w-0">
                  <h1 className="font-bold text-sm sm:text-base truncate leading-tight">
                    {otherProfile?.username || "Direct Chat"}
                  </h1>
                  <p
                    className={`text-[11px] leading-tight ${
                      otherTyping
                        ? `${activeTheme.accentText} font-medium`
                        : otherOnline
                        ? "text-emerald-300"
                        : "text-white/45"
                    }`}
                  >
                    {otherTyping
                      ? "Typing..."
                      : otherOnline
                      ? "Online now"
                      : disappearHours > 0
                      ? `Vanish ${disappearHours === 24 ? "24h" : "7d"}`
                      : "Realtime"}
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {isNative && (
                <button
                  type="button"
                  onClick={() => {
                    vibrateTap(6);
                    setSearchOpen((v) => !v);
                    setChatQuery("");
                    setMatchIdx(0);
                  }}
                  title="Search in chat"
                  aria-label="Search in chat"
                  className={`h-8 w-8 sm:h-9 sm:w-9 rounded-full border inline-flex items-center justify-center transition cursor-pointer active:scale-92 ${
                    searchOpen
                      ? "bg-purple-500/30 border-purple-400/50 text-white"
                      : "bg-white/[0.07] hover:bg-white/15 border-white/10 text-white/80"
                  }`}
                >
                  <Search className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  vibrateTap(8);
                  setPollModalOpen(true);
                }}
                title="Create chat poll"
                aria-label="Create chat poll"
                className="h-8 w-8 sm:h-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-92 transition cursor-pointer"
              >
                <BarChart3 className="h-4 w-4 text-purple-200" />
                <span className="hidden sm:inline">Poll</span>
              </button>

              <button
                type="button"
                onClick={cycleDisappearMode}
                title="Disappearing messages timer"
                aria-label="Disappearing messages timer"
                className={`h-8 w-8 sm:h-9 sm:w-auto sm:px-3 rounded-full border inline-flex items-center justify-center gap-1 text-xs font-semibold active:scale-92 transition cursor-pointer ${
                  disappearHours > 0
                    ? "bg-amber-500/20 border-amber-400/45 text-amber-200"
                    : "bg-white/[0.07] hover:bg-white/15 border-white/10 text-white/80"
                }`}
              >
                <Timer className="h-4 w-4" />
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
                title="Chat theme"
                aria-label="Chat theme"
                className="h-8 w-8 sm:h-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-92 transition cursor-pointer"
              >
                <Palette className="h-4 w-4 text-pink-200" />
                <span className="hidden sm:inline">Theme</span>
              </button>

              <Link
                href={`/user/${otherUser}`}
                title="View profile"
                aria-label="View profile"
                className={`hidden sm:inline-flex h-9 px-3 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 items-center justify-center gap-1.5 text-xs font-semibold ${activeTheme.accentText} active:scale-92 transition`}
              >
                <UserIcon className="h-4 w-4" />
                <span>Profile</span>
              </Link>
            </div>
          </div>

          <AnimatePresence>
            {searchOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-2 rounded-full bg-[#090913]/90 border border-purple-400/30 px-3 py-1.5 flex items-center gap-2 shadow-lg"
              >
                <Search className="h-3.5 w-3.5 text-purple-300 shrink-0" />
                <input
                  value={chatQuery}
                  onChange={(e) => {
                    setChatQuery(e.target.value);
                    setMatchIdx(0);
                  }}
                  placeholder="Search messages..."
                  autoFocus
                  className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-white/40 outline-none"
                />
                {trimmedQuery && (
                  <span className="text-[10px] text-white/60 tabular-nums shrink-0">
                    {matchingIds.length > 0
                      ? `${matchIdx + 1}/${matchingIds.length}`
                      : "0"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => jumpToMatch(matchIdx - 1)}
                  className="h-6 w-6 rounded-full bg-white/10 flex items-center justify-center text-white/80 cursor-pointer"
                  aria-label="Previous match"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToMatch(matchIdx + 1)}
                  className="h-6 w-6 rounded-full bg-white/10 flex items-center justify-center text-white/80 cursor-pointer"
                  aria-label="Next match"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {pinnedMsg && (
            <div className="mt-2 rounded-2xl bg-[#110f1d]/90 border border-purple-400/30 px-3 py-2 flex items-center justify-between gap-2 shadow-md">
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById(`message-${pinnedMsg.id}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "center" })
                }
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
              >
                <Pin className="h-3.5 w-3.5 text-purple-300 shrink-0" />
                <span className="text-xs text-white/85 truncate">
                  {pinnedMsg.message?.startsWith("[whisper]")
                    ? "Pinned whisper message"
                    : pinnedMsg.message || "Pinned media"}
                </span>
              </button>
              {isNative && (
                <button
                  type="button"
                  onClick={() => togglePinMessage(pinnedMsg.id)}
                  aria-label="Unpin message"
                  className="h-6 w-6 rounded-full bg-white/10 flex items-center justify-center text-white/65 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </header>

        {/* Borderless Seamless Message Canvas */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 flex flex-col">
          <div className="flex justify-center mb-4">
            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              className="rounded-full bg-black/30 hover:bg-black/50 border border-white/10 px-3 py-1 text-[11px] text-white/55 hover:text-white transition cursor-pointer"
            >
              {activeTheme.name} theme
            </button>
          </div>

          <ChatPollsSection
            scope="dm"
            otherUserId={otherUser}
            createOpen={pollModalOpen}
            onCloseCreate={() => setPollModalOpen(false)}
            clearedAfter={clearedAfter}
            refreshSignal={pollRefreshKey}
            onPollsChange={setPolls}
            onPollCreated={() =>
              setTimeout(
                () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
                120
              )
            }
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
          ) : messages.length === 0 && polls.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-white/50 gap-2">
              <span className="text-3xl">{activeTheme.emoji}</span>
              <p className="text-sm sm:text-base">
                Start your conversation with{" "}
                {otherProfile?.username || "this user"}
              </p>
            </div>
          ) : (
            [
              ...messages.map((msg) => ({
                kind: "msg" as const,
                ts: new Date(msg.created_at).getTime(),
                msg,
              })),
              ...polls.map((poll) => ({
                kind: "poll" as const,
                ts: new Date(poll.created_at).getTime(),
                poll,
              })),
            ]
              .sort((a, b) => a.ts - b.ts)
              .map((entry) => {
                if (entry.kind === "poll") {
                  return (
                    <ChatPollCard
                      key={`poll-${entry.poll.id}`}
                      poll={entry.poll}
                      userId={userId}
                      isNative={isNative}
                      onVote={votePoll}
                      onChanged={() => setPollRefreshKey((k) => k + 1)}
                    />
                  );
                }

                const msg = entry.msg;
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
                  className={`group mb-3.5 flex items-start gap-2 rounded-3xl transition ${
                    activeMatchId === msg.id ? "ring-2 ring-amber-400/70 p-1" : ""
                  } ${isOwn ? "justify-end" : "justify-start"}`}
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
                        isPinned={pinnedMessageId === msg.id}
                        editMinutesLeft={minsLeft}
                        hideTriggerButton={isNative}
                        openTrigger={
                          holdTrigger?.msgId === msg.id ? holdTrigger : null
                        }
                        onReact={(emoji) => toggleReaction(msg.id, emoji)}
                        onReply={() => setReplyingTo(replyPayload)}
                        onForward={() => setForwardingMsg(msg)}
                        onPin={isNative ? () => togglePinMessage(msg.id) : undefined}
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
                      isPinned={pinnedMessageId === msg.id}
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
                      onOpenViewOnce={() => setViewOnceMsg(msg)}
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
                        isPinned={pinnedMessageId === msg.id}
                        editMinutesLeft={minsLeft}
                        hideTriggerButton={isNative}
                        openTrigger={
                          holdTrigger?.msgId === msg.id ? holdTrigger : null
                        }
                        onReact={(emoji) => toggleReaction(msg.id, emoji)}
                        onReply={() => setReplyingTo(replyPayload)}
                        onForward={() => setForwardingMsg(msg)}
                        onPin={isNative ? () => togglePinMessage(msg.id) : undefined}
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

        <div className="px-3 sm:px-5 pb-[calc(env(safe-area-inset-bottom)+0.65rem)] pt-1 shrink-0 space-y-2">
          <AnimatePresence>
            {aiSuggestions.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="flex gap-1.5 overflow-x-auto no-scrollbar items-center"
              >
                {aiSuggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={async () => {
                      setAiSuggestions([]);
                      await sendMessage(s, null);
                    }}
                    className="shrink-0 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/35 px-3 py-1.5 text-xs text-fuchsia-100 hover:bg-fuchsia-500/30 active:scale-95 transition cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAiSuggestions([])}
                  aria-label="Close AI suggestions"
                  className="shrink-0 rounded-full bg-white/10 p-1 text-white/60 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {noticeBanner && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mx-auto w-fit rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-medium text-emerald-200"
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
                className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs sm:text-sm text-red-200 flex items-center justify-between"
              >
                <span>{chatError}</span>
                <button
                  type="button"
                  onClick={() => setChatError(null)}
                  className="cursor-pointer"
                >
                  <X className="h-4 w-4" />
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
                className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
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
                className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3"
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
            onAiSuggest={isNative ? requestAiReplies : undefined}
            aiLoading={aiSuggestLoading}
            allowWhisper={isNative}
            sending={sending}
            replyingTo={replyingTo}
            onCancelReply={() => setReplyingTo(null)}
            sendButtonClass={activeTheme.sendButton}
          />
        </div>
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

      {typeof document !== "undefined" && viewOnceMsg
        ? createPortal(
            <div
              onClick={async () => {
                const target = viewOnceMsg;
                setViewOnceMsg(null);
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === target.id
                      ? { ...m, view_once_opened: true, media_url: null, image_url: null }
                      : m
                  )
                );
                await supabase
                  .from("messages")
                  .update({
                    view_once_opened: true,
                    media_url: null,
                    image_url: null,
                  })
                  .eq("id", target.id);
                await removeStorageFile(target.media_url, "chat-media");
              }}
              className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center p-4"
            >
              <div className="w-full max-w-md flex items-center justify-between mb-3 text-xs text-white/75">
                <span className="font-bold uppercase tracking-wider text-sky-300">
                  View-Once Whisper
                </span>
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    const target = viewOnceMsg;
                    setViewOnceMsg(null);
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === target.id
                          ? { ...m, view_once_opened: true, media_url: null, image_url: null }
                          : m
                      )
                    );
                    await supabase
                      .from("messages")
                      .update({
                        view_once_opened: true,
                        media_url: null,
                        image_url: null,
                      })
                      .eq("id", target.id);
                    await removeStorageFile(target.media_url, "chat-media");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 font-semibold text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Seal &amp; Close</span>
                </button>
              </div>
              <div
                onClick={(e) => e.stopPropagation()}
                className="max-w-md w-full rounded-3xl overflow-hidden border border-white/15 bg-black shadow-2xl"
              >
                {(viewOnceMsg.media_type === "video" && viewOnceMsg.media_url) ? (
                  <video
                    src={viewOnceMsg.media_url}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[75dvh] bg-black"
                  />
                ) : (viewOnceMsg.media_url || viewOnceMsg.image_url) ? (
                  <img
                    src={viewOnceMsg.media_url || viewOnceMsg.image_url || ""}
                    alt="View once media"
                    className="w-full max-h-[75dvh] object-contain"
                  />
                ) : null}
              </div>
            </div>,
            document.body
          )
        : null}
    </main>
  );
}
