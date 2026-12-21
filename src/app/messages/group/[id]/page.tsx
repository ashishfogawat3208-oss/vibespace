"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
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
  Users,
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
import MessageMenu, {
  type MenuOpenTrigger,
} from "@/components/chat/MessageMenu";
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
import { springSnappy } from "@/components/MotionPrimitives";

const EDIT_WINDOW_MS = 15 * 60 * 1000;

type ReplyPreview = {
  id: number;
  message: string;
  media_type?: "image" | "video" | "audio" | null;
};

type GroupInfo = {
  id: string;
  name: string;
  avatar: string;
  theme_id: string;
  pattern: string;
  pinned_message_id?: number | null;
};

type MemberProfile = {
  id: string;
  username: string;
  avatar: string;
  role: string;
};

type GroupMessageRow = {
  id: number;
  group_id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar: string;
  message: string;
  media_url: string | null;
  media_type: "image" | "video" | "audio" | null;
  reply_to: number | null;
  edited: boolean;
  deleted: boolean;
  created_at: string;
  group_message_reactions?: MessageReaction[];
};

function getRemainingMinutes(createdAt: string, nowMs: number) {
  const remaining = EDIT_WINDOW_MS - (nowMs - new Date(createdAt).getTime());
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / 60000);
}

export default function GroupChatPage() {
  return (
    <AuthGate
      icon="👥"
      title="Sign in to view group chat"
      description="Group chats are only accessible to invited VibeSpace members."
    >
      <GroupChatContent />
    </AuthGate>
  );
}

function GroupChatContent() {
  const params = useParams();
  const router = useRouter();
  const groupId = params.id as string;
  const { user, profile, isNative } = useAuth();
  const userId = user?.id || "";

  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [replyingTo, setReplyingTo] = useState<ReplyPreview | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState("");
  const [unsendingId, setUnsendingId] = useState<number | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);

  const [chatError, setChatError] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [themeId, setThemeId] = useState("midnight-violet");
  const [pattern, setPattern] = useState<ChatPattern>("glow");
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [polls, setPolls] = useState<PollRow[]>([]);
  const [pollRefreshKey, setPollRefreshKey] = useState(0);
  const [pinnedMessageId, setPinnedMessageId] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatQuery, setChatQuery] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);
  const [savingTheme, setSavingTheme] = useState(false);

  const clearedAfter = (
    (profile?.notification_prefs as NotificationPrefs | undefined)
      ?.hidden_groups_at || {}
  )[groupId];

  const [membersOpen, setMembersOpen] = useState(false);
  const [inviteList, setInviteList] = useState<
    Array<{ id: string; username: string; avatar: string }>
  >([]);
  const [holdTrigger, setHoldTrigger] = useState<
    (MenuOpenTrigger & { msgId: number }) | null
  >(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const menuSeqRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const showNotice = (text: string) => {
    setNoticeBanner(text);
    setTimeout(() => setNoticeBanner(null), 1800);
  };

  const loadGroupData = useCallback(async () => {
    if (!userId || !groupId) {
      setLoading(false);
      return;
    }

    try {
      const [{ data: groupData }, { data: memberRows }, { data: msgRows }] =
        await Promise.all([
          supabase
            .from("groups")
            .select("id, name, avatar, theme_id, pattern, pinned_message_id")
            .eq("id", groupId)
            .single(),
          supabase
            .from("group_members")
            .select("user_id, role")
            .eq("group_id", groupId),
          supabase
            .from("group_messages")
            .select("*, group_message_reactions(id, user_id, emoji)")
            .eq("group_id", groupId)
            .order("created_at", { ascending: true }),
        ]);

      if (groupData) {
        setGroup(groupData as GroupInfo);
        setThemeId(groupData.theme_id || "midnight-violet");
        setPattern((groupData.pattern as ChatPattern) || "glow");
        setPinnedMessageId(groupData.pinned_message_id ?? null);
      }

      const memberIds = (memberRows || []).map((m) => m.user_id);
      if (memberIds.length > 0) {
        const { data: profilesData } = await supabase
          .from("profiles")
          .select("id, username, avatar")
          .in("id", memberIds);

        const roleMap = new Map(
          (memberRows || []).map((m) => [m.user_id, m.role])
        );
        const list = (profilesData || []).map((p) => ({
          id: p.id,
          username: p.username || "Member",
          avatar: p.avatar || "",
          role: roleMap.get(p.id) || "member",
        }));
        setMembers(list);
      }

      const rows = ((msgRows as GroupMessageRow[]) || []).filter(
        (m) => !m.deleted && (!clearedAfter || m.created_at > clearedAfter)
      );
      const replyMap = new Map<number, ReplyPreview>(
        rows.map((m) => [
          m.id,
          {
            id: m.id,
            message: m.message,
            media_type: m.media_type,
          },
        ])
      );

      const formatted: ChatMessage[] = rows.map((m) => ({
        id: m.id,
        sender_id: m.sender_id,
        sender_name: m.sender_name,
        sender_avatar: m.sender_avatar,
        message: m.message,
        media_url: m.media_url,
        media_type: m.media_type,
        created_at: m.created_at,
        edited: m.edited,
        deleted: m.deleted,
        reply_to: m.reply_to,
        reply: m.reply_to ? replyMap.get(m.reply_to) || null : null,
        message_reactions: m.group_message_reactions || [],
      }));

      setMessages(formatted);
    } finally {
      setLoading(false);
    }
  }, [clearedAfter, groupId, userId]);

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
    loadGroupData();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadGroupData();
      }, 220);
    };

    const channel = supabase
      .channel(`group-chat-${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "group_messages",
          filter: `group_id=eq.${groupId}`,
        },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_message_reactions" },
        scheduleReload
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "groups",
          filter: `id=eq.${groupId}`,
        },
        (payload) => {
          const next = payload.new as Partial<GroupInfo>;
          if (next.theme_id) setThemeId(next.theme_id);
          if (next.pattern) setPattern(next.pattern as ChatPattern);
        }
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [groupId, loadGroupData]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const uploadMedia = async (file: File, uid: string) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `${uid}/${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)}-${safeName}`;
    const cleanContentType = file.type ? file.type.split(";")[0] : undefined;

    const { error } = await supabase.storage
      .from("chat-media")
      .upload(fileName, file, {
        contentType: cleanContentType,
        cacheControl: "3600",
      });

    if (error) throw new Error(error.message);
    return supabase.storage.from("chat-media").getPublicUrl(fileName).data
      .publicUrl;
  };

  const sendMessage = async (text: string, media: SelectedChatMedia | null) => {
    if (!text.trim() && !media) return;
    if (!userId) return;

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

      const senderName =
        profile?.username || user?.user_metadata?.full_name || "Member";
      const senderAvatar =
        profile?.avatar || user?.user_metadata?.avatar_url || "";

      const optimistic: ChatMessage = {
        id: Date.now(),
        sender_id: userId,
        sender_name: senderName,
        sender_avatar: senderAvatar,
        message: text.trim(),
        media_url: mediaUrl,
        media_type: mediaType,
        created_at: new Date().toISOString(),
        edited: false,
        deleted: false,
        reply_to: replyingTo?.id ?? null,
        reply: replyingTo,
        message_reactions: [],
      };

      setMessages((prev) => [...prev, optimistic]);

      const { error } = await supabase.from("group_messages").insert([
        {
          group_id: groupId,
          sender_id: userId,
          sender_name: senderName,
          sender_avatar: senderAvatar,
          message: text.trim(),
          media_url: mediaUrl,
          media_type: mediaType,
          reply_to: replyingTo?.id ?? null,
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
        err instanceof Error ? err.message : "Failed to send message."
      );
    } finally {
      setSending(false);
    }
  };

  const submitEdit = async () => {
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
    setMessages((prev) =>
      prev.map((m) =>
        m.id === targetId ? { ...m, message: trimmed, edited: true } : m
      )
    );
    setEditingMsg(null);
    setEditText("");

    const { error } = await supabase
      .from("group_messages")
      .update({ message: trimmed, edited: true })
      .eq("id", targetId)
      .eq("sender_id", userId);

    if (error) {
      setChatError(error.message);
      loadGroupData();
    }
  };

  const confirmUnsend = async (msg: ChatMessage) => {
    setUnsendingId(null);
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));

    const { error } = await supabase
      .from("group_messages")
      .update({
        deleted: true,
        message: "",
        media_url: null,
        media_type: null,
      })
      .eq("id", msg.id)
      .eq("sender_id", userId);

    if (error) {
      setChatError(error.message);
      loadGroupData();
      return;
    }

    await removeStorageFile(msg.media_url, "chat-media");
  };

  const toggleReaction = async (messageId: number, emoji: string) => {
    if (!userId) return;
    vibrateTap(10);

    const target = messages.find((m) => m.id === messageId);
    const alreadyReacted = (target?.message_reactions || []).some(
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

      await supabase
        .from("group_message_reactions")
        .delete()
        .eq("message_id", messageId)
        .eq("user_id", userId)
        .eq("emoji", emoji);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                message_reactions: [
                  ...(m.message_reactions || []),
                  { user_id: userId, emoji },
                ],
              }
            : m
        )
      );

      await supabase.from("group_message_reactions").insert([
        {
          message_id: messageId,
          user_id: userId,
          emoji,
        },
      ]);
    }
  };

  const saveThemeSettings = async (
    nextThemeId: string,
    nextPattern: ChatPattern
  ) => {
    setThemeId(nextThemeId);
    setPattern(nextPattern);
    setSavingTheme(true);
    await supabase
      .from("groups")
      .update({ theme_id: nextThemeId, pattern: nextPattern })
      .eq("id", groupId);
    setSavingTheme(false);
  };

  const openMembersDrawer = async () => {
    vibrateTap(8);
    setMembersOpen(true);
    const memberIds = new Set(members.map((m) => m.id));
    const { data } = await supabase
      .from("profiles")
      .select("id, username, avatar")
      .limit(40);
    setInviteList((data || []).filter((p) => !memberIds.has(p.id)));
  };

  const addMember = async (person: {
    id: string;
    username: string;
    avatar: string;
  }) => {
    vibrateTap(10);
    const { error } = await supabase
      .from("group_members")
      .insert([{ group_id: groupId, user_id: person.id, role: "member" }]);

    if (!error) {
      setMembers((prev) => [...prev, { ...person, role: "member" }]);
      setInviteList((prev) => prev.filter((p) => p.id !== person.id));
      showNotice(`✓ Added ${person.username}`);
    }
  };

  const leaveGroup = async () => {
    if (!userId) return;
    vibrateTap(12);
    await supabase
      .from("group_members")
      .delete()
      .eq("group_id", groupId)
      .eq("user_id", userId);
    router.replace("/messages");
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

  const togglePinMessage = async (msgId: number) => {
    if (!groupId || !isNative) return;
    const nextPinned = pinnedMessageId === msgId ? null : msgId;
    setPinnedMessageId(nextPinned);
    vibrateTap(10);
    await supabase
      .from("groups")
      .update({ pinned_message_id: nextPinned })
      .eq("id", groupId);
  };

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
              <div className="h-9 w-9 rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-500 to-pink-500 flex items-center justify-center shrink-0">
                <Users className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="font-bold text-sm sm:text-base truncate leading-tight">
                  {group?.name || "Group Chat"}
                </h1>
                <p className="text-[11px] text-white/55 leading-tight">
                  {members.length} {members.length === 1 ? "member" : "members"}
                </p>
              </div>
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
                  aria-label="Search in group"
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
                aria-label="Create poll"
                className="h-9 w-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-92 transition cursor-pointer"
              >
                <BarChart3 className="h-4 w-4 text-purple-200" />
                <span className="hidden sm:inline">Poll</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeModalOpen(true)}
                aria-label="Group theme"
                className="h-9 w-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-92 transition cursor-pointer"
              >
                <Palette className="h-4 w-4 text-pink-200" />
                <span className="hidden sm:inline">Theme</span>
              </button>
              <button
                type="button"
                onClick={openMembersDrawer}
                aria-label="Group members"
                className={`h-9 w-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold ${activeTheme.accentText} active:scale-92 transition cursor-pointer`}
              >
                <Users className="h-4 w-4" />
                <span className="hidden sm:inline">Members</span>
              </button>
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
                  placeholder="Search group messages..."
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

        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 flex flex-col">
          <div className="flex justify-center mb-4">
            <span className="rounded-full bg-black/30 border border-white/10 px-3 py-1 text-[11px] text-white/55">
              Swipe right to reply · Double-tap heart · Hold for options
            </span>
          </div>

          <ChatPollsSection
            scope="group"
            groupId={groupId}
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
                  className="h-12 w-48 rounded-2xl bg-white/10 animate-pulse"
                />
              ))}
            </div>
          ) : messages.length === 0 && polls.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-white/50 gap-2.5">
              <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center text-purple-200">
                <Users className="h-6 w-6" />
              </div>
              <p className="text-sm">Say hello to {group?.name || "the group"}!</p>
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
                  media_type: msg.media_type ?? null,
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
                          : "pt-2 opacity-100 md:opacity-65 md:group-hover:opacity-100 transition shrink-0"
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
                                showNotice("✓ Copied text");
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

                  {!isOwn && (
                    <div className="pt-1 shrink-0">
                      <Avatar
                        src={msg.sender_avatar}
                        name={msg.sender_name || "Member"}
                        size="sm"
                      />
                    </div>
                  )}

                  <div className="max-w-[78%] sm:max-w-[72%]">
                    <ChatBubble
                      message={msg}
                      isOwn={isOwn}
                      currentUserId={userId}
                      theme={activeTheme}
                      showSenderName
                      showStatus={false}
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
                          : "pt-2 opacity-100 md:opacity-65 md:group-hover:opacity-100 transition shrink-0"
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
                                showNotice("✓ Copied text");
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
          <div ref={bottomRef} />
        </div>

        <div className="px-3 sm:px-5 pb-[calc(env(safe-area-inset-bottom)+0.65rem)] pt-1 shrink-0 space-y-2">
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

          {chatError && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 flex items-center justify-between">
              <span>{chatError}</span>
              <button
                type="button"
                onClick={() => setChatError(null)}
                className="cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {editingMsg && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 flex flex-col sm:flex-row gap-2">
              <input
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitEdit();
                }}
                placeholder="Edit message..."
                className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-sm outline-none"
              />
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={submitEdit}
                  className="bg-amber-400 text-black px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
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
            </div>
          )}

          {unsendingMessage && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-xs sm:text-sm text-red-200">
                Unsend this message for everyone?
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => confirmUnsend(unsendingMessage)}
                  className="bg-red-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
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
            </div>
          )}

          <ChatInput
            onSend={sendMessage}
            allowWhisper={isNative}
            sending={sending}
            replyingTo={replyingTo}
            onCancelReply={() => setReplyingTo(null)}
            sendButtonClass={activeTheme.sendButton}
          />
        </div>
      </div>

      {/* Group Members & Add Members Drawer */}
      <AnimatePresence>
        {membersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMembersOpen(false)}
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="glass-card rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[82dvh] flex flex-col overflow-hidden border border-white/15"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Users className="h-5 w-5 text-purple-300" />
                  <span>
                    {group?.name || "Group"} ({members.length})
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setMembersOpen(false)}
                  aria-label="Close"
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto p-4 space-y-4">
                <div className="space-y-2">
                  {members.map((m) => (
                    <Link
                      key={m.id}
                      href={`/user/${m.id}`}
                      className="flex items-center justify-between rounded-2xl bg-white/5 px-3 py-2.5 hover:bg-white/10 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={m.avatar} name={m.username} size="sm" />
                        <span className="text-sm font-semibold truncate">
                          {m.username}
                        </span>
                      </div>
                      <span className="text-[11px] text-purple-300 capitalize">
                        {m.role}
                      </span>
                    </Link>
                  ))}
                </div>

                {inviteList.length > 0 && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-white/45 mb-2">
                      Add people to group
                    </div>
                    <div className="space-y-2">
                      {inviteList.slice(0, 12).map((person) => (
                        <div
                          key={person.id}
                          className="flex items-center justify-between rounded-2xl bg-white/5 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              src={person.avatar}
                              name={person.username}
                              size="sm"
                            />
                            <span className="text-sm truncate">
                              {person.username}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => addMember(person)}
                            className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3 py-1 text-xs font-bold cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={leaveGroup}
                  className="w-full rounded-2xl border border-red-500/30 bg-red-500/15 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/25 cursor-pointer"
                >
                  Leave Group
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
        onForwarded={(label) => showNotice(`✓ Forwarded to ${label}`)}
      />
    </main>
  );
}
