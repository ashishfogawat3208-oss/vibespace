"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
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
import MessageMenu, {
  type MenuOpenTrigger,
} from "@/components/chat/MessageMenu";
import ChatThemeModal from "@/components/chat/ChatThemeModal";
import ChatPollsSection from "@/components/chat/ChatPollsSection";
import ForwardModal from "@/components/chat/ForwardModal";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import { removeStorageFile } from "@/lib/storage";
import { getChatTheme, type ChatPattern } from "@/lib/chatThemes";
import { FadeIn, springSnappy } from "@/components/MotionPrimitives";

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
  const [savingTheme, setSavingTheme] = useState(false);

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
            .select("id, name, avatar, theme_id, pattern")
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
        (m) => !m.deleted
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
  }, [groupId, userId]);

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
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-500 to-pink-500 flex items-center justify-center text-lg shrink-0">
                👥
              </div>
              <div className="min-w-0">
                <h1 className="font-bold text-base sm:text-lg truncate">
                  {group?.name || "Group Chat"}
                </h1>
                <p className="text-[11px] text-white/55">
                  {members.length} {members.length === 1 ? "member" : "members"} · Live group chat
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  vibrateTap(8);
                  setPollModalOpen(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 sm:px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
              >
                <span>📊</span>
                <span className="hidden sm:inline">Poll</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
              >
                <span>🎨</span>
                <span className="hidden sm:inline">Theme</span>
              </button>
              <button
                type="button"
                onClick={openMembersDrawer}
                className={`text-xs font-semibold bg-white/10 hover:bg-white/15 border ${activeTheme.headerBorder} ${activeTheme.accentText} px-3 py-1.5 rounded-full active:scale-95 transition cursor-pointer`}
              >
                👥 Members
              </button>
            </div>
          </div>
        </FadeIn>

        <div
          style={{
            background:
              pattern === "none"
                ? "rgba(10, 10, 16, 0.85)"
                : activeTheme.windowGradient,
          }}
          className={`rounded-3xl border ${activeTheme.headerBorder} p-4 sm:p-6 h-[56dvh] sm:h-[60dvh] overflow-y-auto flex flex-col shadow-2xl transition-all duration-300 ${patternClass}`}
        >
          <div className="flex justify-center mb-4">
            <span className="rounded-full bg-black/35 border border-white/10 px-3 py-1 text-[11px] text-white/60">
              Swipe right to reply · Double-tap ❤️ · Hold for reactions
            </span>
          </div>

          <ChatPollsSection
            scope="group"
            groupId={groupId}
            createOpen={pollModalOpen}
            onCloseCreate={() => setPollModalOpen(false)}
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
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-white/50 gap-2">
              <span className="text-3xl">👥</span>
              <p className="text-sm">Say hello to {group?.name || "the group"}!</p>
            </div>
          ) : (
            messages.map((msg) => {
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
                  className={`group mb-3.5 flex items-start gap-2 ${
                    isOwn ? "justify-end" : "justify-start"
                  }`}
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

        {chatError && (
          <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 flex items-center justify-between">
            <span>{chatError}</span>
            <button
              type="button"
              onClick={() => setChatError(null)}
              className="cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {editingMsg && (
          <div className="mt-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 flex flex-col sm:flex-row gap-2">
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
          <div className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3">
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
          sending={sending}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          sendButtonClass={activeTheme.sendButton}
        />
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
                <h2 className="text-lg font-black">
                  👥 {group?.name || "Group"} ({members.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setMembersOpen(false)}
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-sm cursor-pointer"
                >
                  ✕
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
