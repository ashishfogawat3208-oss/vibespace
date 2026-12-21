"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Check,
  Heart,
  MessageCircle,
  Sparkles,
  UserPlus,
} from "lucide-react";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import {
  FadeIn,
  springSnappy,
} from "@/components/MotionPrimitives";

type Notification = {
  id: number;
  sender_id?: string;
  receiver_id?: string;
  post_id?: number | null;
  text: string;
  type: string;
  is_read?: boolean;
  created_at?: string;
};

function renderTypeIcon(type: string) {
  if (type === "follow") return <UserPlus className="h-4 w-4 text-purple-200" />;
  if (type === "reaction") return <Heart className="h-4 w-4 text-pink-300" />;
  if (type === "comment") return <MessageCircle className="h-4 w-4 text-blue-200" />;
  return <Sparkles className="h-4 w-4 text-purple-200" />;
}

export default function NotificationsPage() {
  return (
    <AuthGate
      icon="🔔"
      title="Sign in to view notifications"
      description="Sign in with Google to see follows, reactions, and comments."
    >
      <NotificationsContent />
    </AuthGate>
  );
}

function NotificationsContent() {
  const { user, authReady, refreshBadges } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<"all" | "follow" | "reaction" | "comment">("all");

  const loadNotifications = useCallback(async () => {
    if (!authReady) return;
    try {
      if (!user) return;

      setUserId(user.id);

      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("receiver_id", user.id)
        .order("id", { ascending: false });

      setNotifications(data || []);
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    loadNotifications();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadNotifications();
      }, 300);
    };

    const channel = supabase
      .channel("notifications-page-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [loadNotifications]);

  const markAsRead = async (id: number) => {
    vibrateTap(8);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("receiver_id", userId);
    refreshBadges();
  };

  const markAllRead = async () => {
    if (!userId) return;
    vibrateTap(10);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("receiver_id", userId)
      .eq("is_read", false);
    refreshBadges();
  };

  const deleteNotification = async (id: number) => {
    vibrateTap(8);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    await supabase
      .from("notifications")
      .delete()
      .eq("id", id)
      .eq("receiver_id", userId);
    refreshBadges();
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-3xl sm:text-5xl font-black mb-1 flex items-center gap-3">
                <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-2xl bg-purple-500/20 border border-purple-400/30 inline-flex items-center justify-center text-purple-200 shrink-0">
                  <Bell className="h-5 w-5 sm:h-6 sm:w-6" />
                </span>
                <span>Notifications</span>
              </h1>
              <p className="text-sm sm:text-base text-white/50">
                Follows, reactions, and comments in real time.
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1.5 bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-400/30 active:scale-95 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>Mark all read ({unreadCount})</span>
              </button>
            )}
          </div>
        </FadeIn>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-card rounded-2xl p-5 animate-pulse h-16"
              />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50 flex flex-col items-center gap-3">
            <Bell className="h-8 w-8 text-white/30" />
            <span>No notifications yet</span>
          </FadeIn>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "follow", label: "Follows" },
                  { id: "reaction", label: "Reactions" },
                  { id: "comment", label: "Comments" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    vibrateTap(6);
                    setFilterType(t.id);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition cursor-pointer shrink-0 active:scale-95 ${
                    filterType === t.id
                      ? "bg-gradient-to-r from-purple-500 to-pink-500 border-purple-300/40 text-white shadow"
                      : "bg-white/[0.05] border-white/10 text-white/65 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              <AnimatePresence initial={false}>
                {(filterType === "all"
                  ? notifications
                  : notifications.filter((n) => n.type === filterType)
                ).map((notification) => {
                  const unread = !notification.is_read;
                return (
                  <motion.div
                    key={notification.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    whileHover={{ x: 3 }}
                    transition={springSnappy}
                    onClick={() => {
                      if (unread) markAsRead(notification.id);
                    }}
                    className={`glass-card glass-card-hover rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer ${
                      unread ? "border-purple-400/45 bg-purple-500/10" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative h-10 w-10 rounded-full bg-purple-500/20 border border-purple-400/30 flex items-center justify-center shrink-0">
                        {renderTypeIcon(notification.type)}
                        {unread && (
                          <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-pink-500 ring-2 ring-black" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm sm:text-base text-white/95">
                          {notification.text}
                        </p>
                        {notification.created_at && (
                          <span className="text-xs text-white/40">
                            {new Date(notification.created_at).toLocaleString(
                              [],
                              {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {notification.sender_id && (
                        <Link
                          href={`/user/${notification.sender_id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (unread) markAsRead(notification.id);
                          }}
                          className="text-xs font-semibold text-purple-300 hover:text-purple-200 px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 transition"
                        >
                          View →
                        </Link>
                      )}
                      <button
                        type="button"
                        aria-label="Remove notification"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(notification.id);
                        }}
                        className="text-xs text-white/40 hover:text-red-300 px-2 py-1 rounded-lg hover:bg-red-500/10 transition cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </motion.div>
                );
              })}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
