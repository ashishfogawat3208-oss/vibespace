"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import { supabase } from "@/lib/supabase";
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
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    const { data: messages } = await supabase
      .from("messages")
      .select("*")
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order("created_at", { ascending: false });

    if (!messages || messages.length === 0) {
      setConversations([]);
      setLoading(false);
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
      setLoading(false);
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
    setLoading(false);
  }, []);

  useEffect(() => {
    loadConversations();

    const channel = supabase
      .channel("messages-inbox-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        () => loadConversations()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadConversations]);

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <div className="flex items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-3xl sm:text-5xl font-black mb-1">
                💬 Messages
              </h1>
              <p className="text-sm sm:text-base text-white/50">
                Your direct conversations in real time.
              </p>
            </div>
            <Link
              href="/search"
              className="bg-white/10 hover:bg-white/15 border border-white/10 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition shrink-0"
            >
              + New Chat
            </Link>
          </div>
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
        ) : conversations.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="text-4xl">💬</div>
            <p className="text-white/55">No conversations yet.</p>
            <Link
              href="/search"
              className="inline-block bg-purple-500 hover:bg-purple-400 px-5 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              Find someone to message
            </Link>
          </FadeIn>
        ) : (
          <StaggerContainer className="space-y-3">
            {conversations.map((chat) => (
              <StaggerItem key={chat.id}>
                <Link href={`/messages/${chat.id}`}>
                  <motion.div
                    whileHover={{ x: 4 }}
                    transition={springSnappy}
                    className={`glass-card glass-card-hover rounded-2xl p-4 flex items-center justify-between gap-4 ${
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
                  </motion.div>
                </Link>
              </StaggerItem>
            ))}
          </StaggerContainer>
        )}
      </div>
    </main>
  );
}
