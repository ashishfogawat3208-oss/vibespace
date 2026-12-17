"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
} from "@/components/MotionPrimitives";

type Conversation = {
  id: string;
  username: string;
  avatar: string;
  lastMessage: string;
  createdAt: string;
  unreadCount: number;
};

export default function MessagesPage() {
  return (
    <AuthGate
      icon="💬"
      title="Sign in to view messages"
      description="Personal messages are private. Sign in with Google to chat with people on VibeSpace."
    >
      <MessagesContent />
    </AuthGate>
  );
}

function MessagesContent() {
  const { user, authReady } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    if (!authReady) return;
    try {
      if (!user) return;

      const { data: messages } = await supabase
        .from("messages")
        .select("*")
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order("created_at", { ascending: false });

      if (!messages || messages.length === 0) {
        setConversations([]);
        return;
      }

      const latestByUser = new Map<
        string,
        { lastMessage: string; createdAt: string; unreadCount: number }
      >();

      for (const msg of messages) {
        if (msg.deleted) continue;
        const otherUser =
          msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;

        const isUnread = msg.receiver_id === user.id && !msg.seen;

        const existing = latestByUser.get(otherUser);
        if (existing) {
          if (isUnread) existing.unreadCount += 1;
          continue;
        }

        const mediaPreview =
          msg.media_type === "video"
            ? "🎬 Video"
            : msg.media_type === "audio"
            ? "🎙️ Voice note"
            : msg.media_url || msg.image_url
            ? "📷 Photo"
            : "";

        latestByUser.set(otherUser, {
          lastMessage: msg.message || mediaPreview,
          createdAt: msg.created_at,
          unreadCount: isUnread ? 1 : 0,
        });
      }

      const otherIds = Array.from(latestByUser.keys());
      if (otherIds.length === 0) {
        setConversations([]);
        return;
      }

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id,username,avatar")
        .in("id", otherIds);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

      const list: Conversation[] = otherIds.map((id) => {
        const profile = profileMap.get(id);
        const latest = latestByUser.get(id)!;
        return {
          id,
          username: profile?.username || "Vibe User",
          avatar: profile?.avatar || "",
          lastMessage: latest.lastMessage,
          createdAt: latest.createdAt,
          unreadCount: latest.unreadCount,
        };
      });

      setConversations(list);
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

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
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [loadConversations]);

  const filteredChats = filter.trim()
    ? conversations.filter((c) =>
        c.username.toLowerCase().includes(filter.trim().toLowerCase())
      )
    : conversations;

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-3xl sm:text-5xl font-black mb-1">
                💬 Messages
              </h1>
              <p className="text-sm sm:text-base text-white/50">
                Realtime DMs with voice notes, clips, and custom chat themes.
              </p>
            </div>
            <Link
              href="/search"
              className="bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-95 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-purple-500/20 transition shrink-0"
            >
              + New Chat
            </Link>
          </div>

          {conversations.length > 0 && (
            <div className="relative mb-6">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none">
                🔎
              </span>
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter conversations..."
                className="w-full glass-card rounded-2xl pl-11 pr-4 py-3.5 text-sm placeholder:text-white/35 focus:border-purple-400/60 outline-none"
              />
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
        ) : filteredChats.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="text-4xl">💬</div>
            <p className="text-white/55">
              {conversations.length === 0
                ? "No conversations yet."
                : "No chats match that name."}
            </p>
            {conversations.length === 0 && (
              <Link
                href="/search"
                className="inline-block bg-purple-500 hover:bg-purple-400 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
              >
                Find someone to message
              </Link>
            )}
          </FadeIn>
        ) : (
          <StaggerContainer className="space-y-3">
            {filteredChats.map((chat) => (
              <StaggerItem key={chat.id}>
                <Link
                  href={`/messages/${chat.id}`}
                  onClick={() => vibrateTap(8)}
                >
                  <div
                    className={`glass-card glass-card-hover rounded-2xl p-4 flex items-center justify-between gap-4 active:scale-[0.99] transition ${
                      chat.unreadCount > 0
                        ? "border-purple-400/45 bg-purple-500/10"
                        : ""
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar
                        src={chat.avatar}
                        name={chat.username}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h2 className="font-bold text-base sm:text-lg truncate">
                          {chat.username}
                        </h2>
                        <p
                          className={`text-xs sm:text-sm truncate max-w-xs sm:max-w-md ${
                            chat.unreadCount > 0
                              ? "text-white font-medium"
                              : "text-white/55"
                          }`}
                        >
                          {chat.lastMessage}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                      <div className="text-[11px] text-white/40">
                        {new Date(chat.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      {chat.unreadCount > 0 ? (
                        <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-pink-500 text-[11px] font-bold text-white tabular-nums">
                          {chat.unreadCount}
                        </span>
                      ) : (
                        <div className="text-xs text-purple-300">Open →</div>
                      )}
                    </div>
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </StaggerContainer>
        )}
      </div>
    </main>
  );
}
