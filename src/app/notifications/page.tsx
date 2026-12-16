"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

type Notification = {
  id: number;
  sender_id?: string;
  text: string;
  type: string;
  created_at?: string;
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadNotifications = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("receiver_id", user.id)
        .order("id", { ascending: false });

      setNotifications(data || []);
      setLoading(false);
    };

    loadNotifications();
  }, []);

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2">
            🔔 Notifications
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-8">
            Stay in sync with new followers and activity.
          </p>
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
          <FadeIn className="glass-card rounded-3xl p-10 text-center text-white/50">
            No notifications yet 🚀
          </FadeIn>
        ) : (
          <StaggerContainer className="space-y-3">
            {notifications.map((notification) => (
              <StaggerItem key={notification.id}>
                <motion.div
                  whileHover={{ x: 3 }}
                  transition={springSnappy}
                  className="glass-card glass-card-hover rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-purple-500/20 border border-purple-400/30 flex items-center justify-center shrink-0">
                      {notification.type === "follow" ? "👤" : "✨"}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base text-white/90">
                        {notification.text}
                      </p>
                      {notification.created_at && (
                        <span className="text-xs text-white/40">
                          {new Date(notification.created_at).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                  </div>

                  {notification.sender_id && (
                    <Link
                      href={`/user/${notification.sender_id}`}
                      className="text-xs font-semibold text-purple-300 hover:text-purple-200 shrink-0"
                    >
                      View →
                    </Link>
                  )}
                </motion.div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        )}
      </div>
    </main>
  );
}
