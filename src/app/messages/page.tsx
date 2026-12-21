"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  Film,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { vibrateHeavy, vibrateSuccess, vibrateTap } from "@/lib/haptics";
import type { NotificationPrefs } from "@/lib/notifications";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

type Conversation = {
  id: string;
  username: string;
  avatar: string;
  lastMessage: string;
  createdAt: string;
  unreadCount: number;
};

type GroupItem = {
  id: string;
  name: string;
  avatar: string;
  created_at: string;
  lastMessage: string;
  lastTime: string;
  memberCount: number;
};

type MemberCandidate = {
  id: string;
  username: string;
  avatar: string;
};

export default function MessagesPage() {
  return (
    <AuthGate
      icon="💬"
      title="Sign in to view messages"
      description="Personal messages and group chats are private. Sign in with Google to chat with people on VibeSpace."
    >
      <MessagesContent />
    </AuthGate>
  );
}

function MessagesContent() {
  const router = useRouter();
  const { user, profile, authReady, isNative, refreshProfile, refreshBadges } =
    useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [filter, setFilter] = useState("");
  const [inboxTab, setInboxTab] = useState<"all" | "unread" | "groups" | "muted">("all");
  const [loading, setLoading] = useState(true);

  const prefs = (profile?.notification_prefs || {}) as NotificationPrefs;
  const mutedChats = prefs.muted_chats || [];
  const mutedGroups = prefs.muted_groups || [];
  const pinnedChats = prefs.pinned_chats || [];
  const pinnedGroups = prefs.pinned_groups || [];

  // Long-press / context sheet state
  const [actionTarget, setActionTarget] = useState<{
    kind: "dm" | "group";
    id: string;
    name: string;
  } | null>(null);
  const [confirmDeleteChat, setConfirmDeleteChat] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const skipNextClickRef = useRef(false);

  // Create Group modal state
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [candidates, setCandidates] = useState<MemberCandidate[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    if (!authReady) return;
    try {
      if (!user) return;

      const clearedDmMap = prefs.chat_cleared_at || {};
      const clearedGroupMap = prefs.hidden_groups_at || {};

      const [{ data: messages }, { data: memberRows }] = await Promise.all([
        supabase
          .from("messages")
          .select("*")
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .order("created_at", { ascending: false }),
        supabase
          .from("group_members")
          .select("group_id, groups(id, name, avatar, created_at)")
          .eq("user_id", user.id),
      ]);

      // 1. Direct Messages
      const latestByUser = new Map<
        string,
        { lastMessage: string; createdAt: string; unreadCount: number }
      >();

      for (const msg of messages || []) {
        if (msg.deleted) continue;
        const otherUser =
          msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;

        const clearedAt = clearedDmMap[otherUser];
        if (clearedAt && msg.created_at <= clearedAt) continue;

        const isUnread = msg.receiver_id === user.id && !msg.seen;

        const existing = latestByUser.get(otherUser);
        if (existing) {
          if (isUnread) existing.unreadCount += 1;
          continue;
        }

        const mediaPreview =
          msg.media_type === "video"
            ? "Video clip"
            : msg.media_type === "audio"
            ? "Voice note"
            : msg.media_url || msg.image_url
            ? "Photo"
            : "";

        const rawText = typeof msg.message === "string" ? msg.message : "";
        const safeText = rawText.startsWith("[whisper]")
          ? "Whisper secret message"
          : rawText;

        latestByUser.set(otherUser, {
          lastMessage: safeText || mediaPreview,
          createdAt: msg.created_at,
          unreadCount: isUnread ? 1 : 0,
        });
      }

      const otherIds = Array.from(latestByUser.keys());
      if (otherIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id,username,avatar")
          .in("id", otherIds);

        const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

        const list: Conversation[] = otherIds.map((id) => {
          const p = profileMap.get(id);
          const latest = latestByUser.get(id)!;
          return {
            id,
            username: p?.username || "Vibe User",
            avatar: p?.avatar || "",
            lastMessage: latest.lastMessage,
            createdAt: latest.createdAt,
            unreadCount: latest.unreadCount,
          };
        });

        setConversations(list);
      } else {
        setConversations([]);
      }

      // 2. Group Chats
      const joinedGroups = (
        (memberRows as unknown as Array<{
          groups: {
            id: string;
            name: string;
            avatar: string;
            created_at: string;
          } | null;
        }>) || []
      )
        .map((r) => r.groups)
        .filter((g): g is NonNullable<typeof g> => Boolean(g));

      if (joinedGroups.length > 0) {
        const groupIds = joinedGroups.map((g) => g.id);
        const [{ data: groupMsgs }, { data: allMembers }] = await Promise.all([
          supabase
            .from("group_messages")
            .select("group_id, sender_name, message, media_type, created_at, deleted")
            .in("group_id", groupIds)
            .order("created_at", { ascending: false })
            .limit(80),
          supabase
            .from("group_members")
            .select("group_id")
            .in("group_id", groupIds),
        ]);

        const countMap = new Map<string, number>();
        for (const m of allMembers || []) {
          countMap.set(m.group_id, (countMap.get(m.group_id) || 0) + 1);
        }

        const latestGroupMsg = new Map<
          string,
          { text: string; created_at: string }
        >();
        for (const gm of groupMsgs || []) {
          if (gm.deleted || latestGroupMsg.has(gm.group_id)) continue;
          const hiddenAt = clearedGroupMap[gm.group_id];
          if (hiddenAt && gm.created_at <= hiddenAt) continue;
          const rawGm = typeof gm.message === "string" ? gm.message : "";
          const safeGm = rawGm.startsWith("[whisper]")
            ? "Whisper secret message"
            : rawGm;
          const preview =
            safeGm ||
            (gm.media_type === "video"
              ? "Video clip"
              : gm.media_type === "audio"
              ? "Voice note"
              : "Photo");
          latestGroupMsg.set(gm.group_id, {
            text: gm.sender_name ? `${gm.sender_name}: ${preview}` : preview,
            created_at: gm.created_at,
          });
        }

        const groupItems: GroupItem[] = joinedGroups
          .filter((g) => {
            const hiddenAt = clearedGroupMap[g.id];
            if (!hiddenAt) return true;
            return latestGroupMsg.has(g.id);
          })
          .map((g) => {
            const latest = latestGroupMsg.get(g.id);
            return {
              id: g.id,
              name: g.name,
              avatar: g.avatar,
              created_at: g.created_at,
              lastMessage: latest?.text || "Tap to start group chatting",
              lastTime: latest?.created_at || g.created_at,
              memberCount: countMap.get(g.id) || 1,
            };
          })
          .sort(
            (a, b) =>
              new Date(b.lastTime).getTime() - new Date(a.lastTime).getTime()
          );

        setGroups(groupItems);
      } else {
        setGroups([]);
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, prefs.chat_cleared_at, prefs.hidden_groups_at, user]);

  useEffect(() => {
    loadConversations();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadConversations();
      }, 300);
    };

    const channel = supabase
      .channel("messages-inbox-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_messages" },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_members" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [loadConversations]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const startHoldRow = (
    e: React.PointerEvent,
    target: { kind: "dm" | "group"; id: string; name: string }
  ) => {
    if (e.button === 2) return;
    if ((e.target as HTMLElement)?.closest("button")) return;
    holdStartRef.current = { x: e.clientX, y: e.clientY };
    skipNextClickRef.current = false;
    clearHoldTimer();
    holdTimerRef.current = setTimeout(() => {
      skipNextClickRef.current = true;
      vibrateHeavy();
      setConfirmDeleteChat(false);
      setActionTarget(target);
    }, 420);
  };

  const moveHoldRow = (e: React.PointerEvent) => {
    if (!holdTimerRef.current) return;
    const dist = Math.hypot(
      e.clientX - holdStartRef.current.x,
      e.clientY - holdStartRef.current.y
    );
    if (dist > 12) clearHoldTimer();
  };

  const toggleMuteTarget = async () => {
    if (!user || !actionTarget || actionBusy) return;
    setActionBusy(true);
    try {
      const nextPrefs: NotificationPrefs = { ...prefs };
      if (actionTarget.kind === "dm") {
        const current = new Set(nextPrefs.muted_chats || []);
        if (current.has(actionTarget.id)) current.delete(actionTarget.id);
        else current.add(actionTarget.id);
        nextPrefs.muted_chats = Array.from(current);
      } else {
        const current = new Set(nextPrefs.muted_groups || []);
        if (current.has(actionTarget.id)) current.delete(actionTarget.id);
        else current.add(actionTarget.id);
        nextPrefs.muted_groups = Array.from(current);
      }

      await supabase
        .from("profiles")
        .update({ notification_prefs: nextPrefs })
        .eq("id", user.id);

      vibrateSuccess();
      await Promise.all([refreshProfile(), refreshBadges()]);
      setActionTarget(null);
    } finally {
      setActionBusy(false);
    }
  };

  const togglePinTarget = async () => {
    if (!user || !actionTarget || actionBusy || !isNative) return;
    setActionBusy(true);
    try {
      const nextPrefs: NotificationPrefs = { ...prefs };
      if (actionTarget.kind === "dm") {
        const current = new Set(nextPrefs.pinned_chats || []);
        if (current.has(actionTarget.id)) current.delete(actionTarget.id);
        else current.add(actionTarget.id);
        nextPrefs.pinned_chats = Array.from(current);
      } else {
        const current = new Set(nextPrefs.pinned_groups || []);
        if (current.has(actionTarget.id)) current.delete(actionTarget.id);
        else current.add(actionTarget.id);
        nextPrefs.pinned_groups = Array.from(current);
      }

      await supabase
        .from("profiles")
        .update({ notification_prefs: nextPrefs })
        .eq("id", user.id);

      vibrateSuccess();
      await refreshProfile();
      setActionTarget(null);
    } finally {
      setActionBusy(false);
    }
  };

  const deleteWholeChatTarget = async () => {
    if (!user || !actionTarget || actionBusy) return;
    setActionBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const nextPrefs: NotificationPrefs = { ...prefs };

      if (actionTarget.kind === "dm") {
        nextPrefs.chat_cleared_at = {
          ...(nextPrefs.chat_cleared_at || {}),
          [actionTarget.id]: nowIso,
        };
        await supabase
          .from("messages")
          .update({ seen: true })
          .eq("sender_id", actionTarget.id)
          .eq("receiver_id", user.id)
          .eq("seen", false);
      } else {
        nextPrefs.hidden_groups_at = {
          ...(nextPrefs.hidden_groups_at || {}),
          [actionTarget.id]: nowIso,
        };
      }

      await supabase
        .from("profiles")
        .update({ notification_prefs: nextPrefs })
        .eq("id", user.id);

      vibrateSuccess();
      const deletedKind = actionTarget.kind;
      const deletedId = actionTarget.id;
      setConfirmDeleteChat(false);
      setActionTarget(null);
      if (deletedKind === "dm") {
        setConversations((prev) => prev.filter((c) => c.id !== deletedId));
      } else {
        setGroups((prev) => prev.filter((g) => g.id !== deletedId));
      }
      await Promise.all([refreshProfile(), refreshBadges()]);
    } finally {
      setActionBusy(false);
    }
  };

  const openGroupCreator = async () => {
    if (!user) return;
    vibrateTap(8);
    setGroupError(null);
    setGroupName("");
    setMemberSearch("");
    setSelectedMemberIds([]);
    setGroupModalOpen(true);

    const { data } = await supabase
      .from("profiles")
      .select("id, username, avatar")
      .neq("id", user.id)
      .limit(50);

    setCandidates((data as MemberCandidate[]) || []);
  };

  const toggleMember = (id: string) => {
    vibrateTap(6);
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateGroup = async () => {
    if (!user) return;
    const trimmed = groupName.trim();
    if (!trimmed) {
      setGroupError("Please enter a group name.");
      return;
    }
    if (selectedMemberIds.length === 0) {
      setGroupError("Select at least 1 friend to add to the group.");
      return;
    }

    setCreatingGroup(true);
    setGroupError(null);

    try {
      const { data: created, error: createErr } = await supabase
        .from("groups")
        .insert([
          {
            name: trimmed,
            created_by: user.id,
          },
        ])
        .select("id")
        .single();

      if (createErr || !created) {
        throw new Error(createErr?.message || "Could not create group.");
      }

      const memberRows = [
        { group_id: created.id, user_id: user.id, role: "admin" },
        ...selectedMemberIds.map((uid) => ({
          group_id: created.id,
          user_id: uid,
          role: "member",
        })),
      ];

      const { error: memErr } = await supabase
        .from("group_members")
        .insert(memberRows);

      if (memErr) {
        throw new Error(memErr.message);
      }

      await supabase.from("group_messages").insert([
        {
          group_id: created.id,
          sender_id: user.id,
          sender_name:
            profile?.username || user.user_metadata?.full_name || "Admin",
          sender_avatar:
            profile?.avatar || user.user_metadata?.avatar_url || "",
          message: `Created group "${trimmed}" 🎉`,
        },
      ]);

      vibrateTap(14);
      setGroupModalOpen(false);
      router.push(`/messages/group/${created.id}`);
    } catch (err) {
      setGroupError(
        err instanceof Error ? err.message : "Could not create group."
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const q = filter.trim().toLowerCase();
  const baseChats = q
    ? conversations.filter((c) => c.username.toLowerCase().includes(q))
    : conversations;
  const baseGroups = q
    ? groups.filter((g) => g.name.toLowerCase().includes(q))
    : groups;

  const filteredChats = (
    inboxTab === "groups"
      ? []
      : inboxTab === "unread"
      ? baseChats.filter((c) => c.unreadCount > 0 && !mutedChats.includes(c.id))
      : inboxTab === "muted"
      ? baseChats.filter((c) => mutedChats.includes(c.id))
      : baseChats
  ).sort((a, b) => {
    const aPin = pinnedChats.includes(a.id) ? 1 : 0;
    const bPin = pinnedChats.includes(b.id) ? 1 : 0;
    return bPin - aPin;
  });

  const filteredGroups = (
    inboxTab === "unread"
      ? []
      : inboxTab === "muted"
      ? baseGroups.filter((g) => mutedGroups.includes(g.id))
      : baseGroups
  ).sort((a, b) => {
    const aPin = pinnedGroups.includes(a.id) ? 1 : 0;
    const bPin = pinnedGroups.includes(b.id) ? 1 : 0;
    return bPin - aPin;
  });

  const filteredCandidates = memberSearch.trim()
    ? candidates.filter((c) =>
        c.username.toLowerCase().includes(memberSearch.trim().toLowerCase())
      )
    : candidates;

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-3 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-3xl sm:text-5xl font-black mb-1 flex items-center gap-3">
                <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-2xl bg-gradient-to-br from-purple-500/25 to-pink-500/20 border border-purple-400/35 inline-flex items-center justify-center text-purple-200 shrink-0">
                  <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6" />
                </span>
                <span>Messages</span>
              </h1>
              <p className="text-xs sm:text-base text-white/55">
                Swipe to reply, double-tap to like, hold for reactions, DMs & groups.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openGroupCreator}
                className="inline-flex items-center gap-1.5 bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/35 px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-purple-100 active:scale-95 transition cursor-pointer"
              >
                <Users className="h-4 w-4" />
                <span>New Group</span>
              </button>
              <Link
                href="/search"
                onClick={() => vibrateTap(8)}
                className="inline-flex items-center gap-1.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-95 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold shadow-lg shadow-purple-500/20 active:scale-95 transition"
              >
                <Plus className="h-4 w-4" />
                <span>New Chat</span>
              </Link>
            </div>
          </div>

          {(conversations.length > 0 || groups.length > 0) && (
            <div className="space-y-3 mb-6">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter chats and groups..."
                  className="w-full bg-white/[0.06] backdrop-blur-xl border border-white/12 rounded-full pl-11 pr-10 py-3 text-sm placeholder:text-white/40 focus:border-purple-400/60 outline-none transition"
                />
                {filter && (
                  <button
                    type="button"
                    onClick={() => setFilter("")}
                    aria-label="Clear filter"
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "unread", label: "Unread" },
                    { id: "groups", label: "Groups" },
                    { id: "muted", label: "Muted" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      vibrateTap(6);
                      setInboxTab(t.id);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition cursor-pointer shrink-0 active:scale-95 ${
                      inboxTab === t.id
                        ? "bg-gradient-to-r from-purple-500 to-pink-500 border-purple-300/40 text-white shadow"
                        : "bg-white/[0.05] border-white/10 text-white/65 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isNative && (
            <div className="mb-5 rounded-2xl border border-purple-400/30 bg-purple-500/10 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  <span>Full Messaging Suite in Android APK</span>
                </div>
                <p className="text-[11px] text-white/60 mt-0.5 truncate">
                  Pin chats, in-chat search, pinned messages, whisper mode &amp; live polls.
                </p>
              </div>
              <a
                href={APK_DOWNLOAD_URL}
                className="shrink-0 rounded-full bg-purple-500 hover:bg-purple-400 px-3 py-1.5 text-[11px] font-bold text-white transition"
              >
                Get APK
              </a>
            </div>
          )}
        </FadeIn>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-card rounded-2xl p-4 flex items-center gap-4 animate-pulse"
              >
                <div className="h-14 w-14 rounded-full bg-white/10" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-32 rounded bg-white/10" />
                  <div className="h-3 w-48 rounded bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredChats.length === 0 && filteredGroups.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-200">
              <MessageCircle className="h-7 w-7" />
            </div>
            <p className="text-white/60">
              {conversations.length === 0 && groups.length === 0
                ? "No conversations or groups yet."
                : "No chats match that name."}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={openGroupCreator}
                className="inline-flex items-center gap-1.5 bg-purple-500/25 border border-purple-400/35 hover:bg-purple-500/35 px-5 py-2.5 rounded-full text-sm font-semibold transition cursor-pointer"
              >
                <Users className="h-4 w-4" />
                <span>Create Group Chat</span>
              </button>
              <Link
                href="/search"
                onClick={() => vibrateTap(8)}
                className="inline-flex items-center gap-1.5 bg-purple-500 hover:bg-purple-400 px-5 py-2.5 rounded-full text-sm font-semibold transition"
              >
                <Search className="h-4 w-4" />
                <span>Find someone to message</span>
              </Link>
            </div>
          </FadeIn>
        ) : (
          <div className="space-y-6">
            {filteredGroups.length > 0 && (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-purple-300 mb-2.5 px-1 inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>Group Chats</span>
                </h2>
                <StaggerContainer className="space-y-2.5">
                  {filteredGroups.map((group) => {
                    const isMuted = mutedGroups.includes(group.id);
                    const isPinned = pinnedGroups.includes(group.id);
                    return (
                      <StaggerItem key={group.id}>
                        <div
                          onPointerDown={(e) =>
                            startHoldRow(e, {
                              kind: "group",
                              id: group.id,
                              name: group.name,
                            })
                          }
                          onPointerMove={moveHoldRow}
                          onPointerUp={clearHoldTimer}
                          onPointerCancel={clearHoldTimer}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            vibrateHeavy();
                            setConfirmDeleteChat(false);
                            setActionTarget({
                              kind: "group",
                              id: group.id,
                              name: group.name,
                            });
                          }}
                          className="glass-card glass-card-hover rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 active:scale-[0.985] transition border-purple-400/20 overflow-hidden"
                        >
                          <Link
                            href={`/messages/group/${group.id}`}
                            onClick={(e) => {
                              if (skipNextClickRef.current) {
                                e.preventDefault();
                                skipNextClickRef.current = false;
                                return;
                              }
                              vibrateTap(8);
                            }}
                            className="flex items-center gap-3.5 flex-1 min-w-0"
                          >
                            <div className="h-12 w-12 sm:h-13 sm:w-13 rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-500 to-pink-500 flex items-center justify-center text-white ring-2 ring-white/15 shrink-0 shadow-lg shadow-purple-500/20">
                              <Users className="h-5 w-5 sm:h-6 sm:w-6" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h3 className="font-bold text-base sm:text-lg truncate min-w-0">
                                  {group.name}
                                </h3>
                                <span className="text-[10px] rounded-full bg-purple-500/20 border border-purple-400/30 px-2 py-0.5 text-purple-200 shrink-0 tabular-nums">
                                  {group.memberCount}
                                </span>
                                {isPinned && (
                                  <Pin
                                    aria-label="Pinned"
                                    className="h-3.5 w-3.5 text-purple-300 shrink-0"
                                  />
                                )}
                                {isMuted && (
                                  <BellOff
                                    aria-label="Muted"
                                    className="h-3.5 w-3.5 text-white/40 shrink-0"
                                  />
                                )}
                              </div>
                              <p className="text-xs sm:text-sm text-white/55 flex items-center gap-1 w-full min-w-0">
                                {group.lastMessage === "Video clip" && (
                                  <Film className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {group.lastMessage === "Voice note" && (
                                  <Mic className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {group.lastMessage === "Photo" && (
                                  <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {group.lastMessage === "Whisper secret message" && (
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                                )}
                                <span className="truncate block min-w-0 flex-1">
                                  {group.lastMessage}
                                </span>
                              </p>
                            </div>
                          </Link>

                          <div className="text-right shrink-0 flex items-center gap-2">
                            <div className="flex flex-col items-end gap-1">
                              <div className="text-[11px] text-white/40 tabular-nums">
                                {new Date(group.lastTime).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                              <Link
                                href={`/messages/group/${group.id}`}
                                onClick={() => vibrateTap(8)}
                                className="inline-flex items-center gap-1 text-xs text-purple-300 font-medium"
                              >
                                <span>Open</span>
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            </div>
                            {!isNative && (
                              <button
                                type="button"
                                aria-label="Group options"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  vibrateTap(8);
                                  setConfirmDeleteChat(false);
                                  setActionTarget({
                                    kind: "group",
                                    id: group.id,
                                    name: group.name,
                                  });
                                }}
                                className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </StaggerItem>
                    );
                  })}
                </StaggerContainer>
              </div>
            )}

            {filteredChats.length > 0 && (
              <div>
                {filteredGroups.length > 0 && (
                  <h2 className="text-xs font-bold uppercase tracking-wider text-white/45 mb-2.5 px-1 inline-flex items-center gap-1.5">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Direct Messages</span>
                  </h2>
                )}
                <StaggerContainer className="space-y-2.5">
                  {filteredChats.map((chat) => {
                    const isMuted = mutedChats.includes(chat.id);
                    const isPinned = pinnedChats.includes(chat.id);
                    return (
                      <StaggerItem key={chat.id}>
                        <div
                          onPointerDown={(e) =>
                            startHoldRow(e, {
                              kind: "dm",
                              id: chat.id,
                              name: chat.username,
                            })
                          }
                          onPointerMove={moveHoldRow}
                          onPointerUp={clearHoldTimer}
                          onPointerCancel={clearHoldTimer}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            vibrateHeavy();
                            setConfirmDeleteChat(false);
                            setActionTarget({
                              kind: "dm",
                              id: chat.id,
                              name: chat.username,
                            });
                          }}
                          className={`glass-card glass-card-hover rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 active:scale-[0.985] transition overflow-hidden ${
                            chat.unreadCount > 0 && !isMuted
                              ? "border-purple-400/45 bg-purple-500/10"
                              : ""
                          }`}
                        >
                          <Link
                            href={`/messages/${chat.id}`}
                            onClick={(e) => {
                              if (skipNextClickRef.current) {
                                e.preventDefault();
                                skipNextClickRef.current = false;
                                return;
                              }
                              vibrateTap(8);
                            }}
                            className="flex items-center gap-3.5 flex-1 min-w-0"
                          >
                            <Avatar
                              src={chat.avatar}
                              name={chat.username}
                              size="lg"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h3 className="font-bold text-base sm:text-lg truncate min-w-0">
                                  {chat.username}
                                </h3>
                                {isPinned && (
                                  <Pin
                                    aria-label="Pinned"
                                    className="h-3.5 w-3.5 text-purple-300 shrink-0"
                                  />
                                )}
                                {isMuted && (
                                  <BellOff
                                    aria-label="Muted"
                                    className="h-3.5 w-3.5 text-white/40 shrink-0"
                                  />
                                )}
                              </div>
                              <p
                                className={`text-xs sm:text-sm flex items-center gap-1 w-full min-w-0 ${
                                  chat.unreadCount > 0 && !isMuted
                                    ? "text-white font-medium"
                                    : "text-white/55"
                                }`}
                              >
                                {chat.lastMessage === "Video clip" && (
                                  <Film className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {chat.lastMessage === "Voice note" && (
                                  <Mic className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {chat.lastMessage === "Photo" && (
                                  <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {chat.lastMessage === "Whisper secret message" && (
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                                )}
                                <span className="truncate block min-w-0 flex-1">
                                  {chat.lastMessage}
                                </span>
                              </p>
                            </div>
                          </Link>

                          <div className="text-right shrink-0 flex items-center gap-2">
                            <div className="flex flex-col items-end gap-1.5">
                              <div className="text-[11px] text-white/40 tabular-nums">
                                {new Date(chat.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                              {chat.unreadCount > 0 ? (
                                <span
                                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold text-white tabular-nums ${
                                    isMuted
                                      ? "bg-white/20 text-white/70"
                                      : "bg-gradient-to-r from-purple-500 to-pink-500 shadow-sm shadow-pink-500/30"
                                  }`}
                                >
                                  {chat.unreadCount}
                                </span>
                              ) : (
                                <Link
                                  href={`/messages/${chat.id}`}
                                  onClick={() => vibrateTap(8)}
                                  className="inline-flex items-center gap-1 text-xs text-purple-300 font-medium"
                                >
                                  <span>Open</span>
                                  <ArrowRight className="h-3 w-3" />
                                </Link>
                              )}
                            </div>
                            {!isNative && (
                              <button
                                type="button"
                                aria-label="Chat options"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  vibrateTap(8);
                                  setConfirmDeleteChat(false);
                                  setActionTarget({
                                    kind: "dm",
                                    id: chat.id,
                                    name: chat.username,
                                  });
                                }}
                                className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </StaggerItem>
                    );
                  })}
                </StaggerContainer>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Long-Press Chat Options Sheet (Mute/Unmute & Delete Chat) */}
      <AnimatePresence>
        {actionTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setConfirmDeleteChat(false);
              setActionTarget(null);
            }}
            className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#100e1d]/[0.98] rounded-t-3xl sm:rounded-3xl max-w-sm w-full p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:pb-5 border border-white/15 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-wider text-white/45 font-bold">
                    {actionTarget.kind === "dm" ? "Direct Chat" : "Group Chat"}
                  </div>
                  <h3 className="text-base font-black text-white truncate">
                    {actionTarget.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActionTarget(null)}
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {(() => {
                const isPinned =
                  actionTarget.kind === "dm"
                    ? pinnedChats.includes(actionTarget.id)
                    : pinnedGroups.includes(actionTarget.id);
                return isNative ? (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={togglePinTarget}
                    className="w-full rounded-2xl bg-white/[0.06] hover:bg-white/10 border border-white/10 px-4 py-3.5 flex items-center justify-between text-sm font-semibold text-white active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {isPinned ? (
                        <PinOff className="h-4 w-4 text-white/70" />
                      ) : (
                        <Pin className="h-4 w-4 text-purple-300" />
                      )}
                      <span>{isPinned ? "Unpin Chat" : "Pin Chat to Top"}</span>
                    </span>
                    <span className="text-[11px] text-white/45">
                      {isPinned ? "Pinned" : "Pin"}
                    </span>
                  </button>
                ) : (
                  <a
                    href={APK_DOWNLOAD_URL}
                    className="w-full rounded-2xl bg-purple-500/10 border border-purple-400/25 px-4 py-3 flex items-center justify-between text-xs font-semibold text-purple-200"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Pin className="h-3.5 w-3.5" />
                      <span>Pin Chat to Top</span>
                    </span>
                    <span className="text-[10px] rounded-full bg-purple-500/25 px-2 py-0.5">
                      APK Only
                    </span>
                  </a>
                );
              })()}

              {(() => {
                const isMuted =
                  actionTarget.kind === "dm"
                    ? mutedChats.includes(actionTarget.id)
                    : mutedGroups.includes(actionTarget.id);
                return (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={toggleMuteTarget}
                    className="w-full rounded-2xl bg-white/[0.06] hover:bg-white/10 border border-white/10 px-4 py-3.5 flex items-center justify-between text-sm font-semibold text-white active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {isMuted ? (
                        <Bell className="h-4 w-4 text-purple-300" />
                      ) : (
                        <BellOff className="h-4 w-4 text-amber-300" />
                      )}
                      <span>
                        {isMuted ? "Unmute Notifications" : "Mute Notifications"}
                      </span>
                    </span>
                    <span className="text-[11px] text-white/45">
                      {isMuted ? "Muted" : "Active"}
                    </span>
                  </button>
                );
              })()}

              {!confirmDeleteChat ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    vibrateTap(8);
                    setConfirmDeleteChat(true);
                  }}
                  className="w-full rounded-2xl bg-red-500/12 hover:bg-red-500/20 border border-red-500/25 px-4 py-3.5 flex items-center gap-2.5 text-sm font-semibold text-red-300 active:scale-[0.98] transition cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Whole Chat</span>
                </button>
              ) : (
                <div className="rounded-2xl bg-red-500/15 border border-red-500/35 p-3.5 space-y-2.5">
                  <p className="text-xs text-red-100 font-medium">
                    Remove all messages in this chat from your inbox?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={deleteWholeChatTarget}
                      className="flex-1 rounded-xl bg-red-500 hover:bg-red-400 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {actionBusy ? "Deleting..." : "Confirm Delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChat(false)}
                      className="flex-1 rounded-xl bg-white/10 hover:bg-white/15 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create Group Modal */}
      <AnimatePresence>
        {groupModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setGroupModalOpen(false)}
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="glass-card rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden border border-white/15 shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Users className="h-5 w-5 text-purple-300" />
                  <span>Create Group Chat</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  aria-label="Close"
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 border-b border-white/10">
                <input
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Group name (e.g. Night Owls 🌙)"
                  maxLength={50}
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400/60"
                />
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search people to add..."
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2 text-sm outline-none focus:border-purple-400/60"
                />
                {groupError && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                    {groupError}
                  </div>
                )}
              </div>

              <div className="overflow-y-auto p-3 space-y-1.5 flex-1">
                {filteredCandidates.map((person) => {
                  const selected = selectedMemberIds.includes(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => toggleMember(person.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition cursor-pointer ${
                        selected
                          ? "bg-purple-500/25 border border-purple-400/45"
                          : "bg-white/5 border border-transparent hover:bg-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={person.avatar}
                          name={person.username}
                          size="sm"
                        />
                        <span className="text-sm font-semibold truncate">
                          {person.username}
                        </span>
                      </div>
                      <span
                        className={`h-5 w-5 rounded-full flex items-center justify-center ${
                          selected
                            ? "bg-purple-500 text-white"
                            : "border border-white/25 text-transparent"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 border-t border-white/10 flex items-center justify-between gap-3">
                <span className="text-xs text-white/55">
                  {selectedMemberIds.length} selected
                </span>
                <button
                  type="button"
                  disabled={creatingGroup}
                  onClick={handleCreateGroup}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-purple-500 to-pink-500 px-5 py-2.5 rounded-full text-sm font-bold shadow-lg active:scale-95 transition cursor-pointer disabled:opacity-55"
                >
                  <span>{creatingGroup ? "Creating..." : "Create Group"}</span>
                  {!creatingGroup && <ArrowRight className="h-4 w-4" />}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
