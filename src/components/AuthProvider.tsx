"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Capacitor } from "@capacitor/core";
import type { User } from "@supabase/supabase-js";
import { APP_VERSION } from "@/lib/appVersion";
import type { NotificationPrefs } from "@/lib/notifications";
import { getSafeUser, supabase } from "@/lib/supabase";
import { getDeviceMetadata } from "@/lib/vibeFeatures";

export type AuthProfile = {
  id: string;
  username: string;
  avatar: string;
  bio?: string;
  cover_url?: string | null;
  is_private?: boolean;
  hide_activity?: boolean;
  notification_prefs?: NotificationPrefs;
};

type AuthContextValue = {
  user: User | null;
  profile: AuthProfile | null;
  authReady: boolean;
  isNative: boolean;
  unreadAlerts: number;
  unreadMessages: number;
  refreshBadges: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  authReady: false,
  isNative: false,
  unreadAlerts: 0,
  unreadMessages: 0,
  refreshBadges: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isNative, setIsNative] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const badgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadProfileFor = useCallback(async (targetUser: User) => {
    const { data } = await supabase
      .from("profiles")
      .select(
        "id, username, avatar, bio, cover_url, is_private, hide_activity, notification_prefs"
      )
      .eq("id", targetUser.id)
      .single();

    if (data) {
      setProfile(data);
      return;
    }

    const fallbackProfile: AuthProfile = {
      id: targetUser.id,
      username:
        (targetUser.user_metadata?.full_name as string | undefined) ||
        targetUser.email ||
        "Vibe Explorer",
      avatar: (targetUser.user_metadata?.avatar_url as string | undefined) || "",
      bio: "",
      cover_url: null,
      is_private: false,
      hide_activity: false,
    };

    const { data: inserted } = await supabase
      .from("profiles")
      .upsert(fallbackProfile, { onConflict: "id" })
      .select("id, username, avatar, bio, cover_url, is_private, hide_activity")
      .single();

    setProfile(inserted || fallbackProfile);
  }, []);

  const loadBadgesFor = useCallback(async (uid: string) => {
    const [{ count: alertCount }, { data: unreadMsgs }, { data: myProf }] =
      await Promise.all([
        supabase
          .from("notifications")
          .select("*", { count: "exact", head: true })
          .eq("receiver_id", uid)
          .eq("is_read", false),
        supabase
          .from("messages")
          .select("sender_id, created_at")
          .eq("receiver_id", uid)
          .eq("seen", false)
          .eq("deleted", false),
        supabase
          .from("profiles")
          .select("notification_prefs")
          .eq("id", uid)
          .single(),
      ]);

    const prefs = (myProf?.notification_prefs || {}) as NotificationPrefs;
    const mutedSet = new Set(prefs.muted_chats || []);
    const clearedMap = prefs.chat_cleared_at || {};

    const visibleUnreadCount = (unreadMsgs || []).filter((m) => {
      if (mutedSet.has(m.sender_id)) return false;
      const clearedAt = clearedMap[m.sender_id];
      if (clearedAt && m.created_at <= clearedAt) return false;
      return true;
    }).length;

    setUnreadAlerts(alertCount || 0);
    setUnreadMessages(visibleUnreadCount);
  }, []);

  const refreshBadges = useCallback(async () => {
    if (user?.id) await loadBadgesFor(user.id);
  }, [loadBadgesFor, user?.id]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfileFor(user);
  }, [loadProfileFor, user]);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const setupForUser = (nextUser: User | null) => {
      if (!active) return;
      const nativeFlag = Capacitor.isNativePlatform();
      setIsNative(nativeFlag);
      setUser(nextUser);
      setAuthReady(true);

      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }

      if (!nextUser) {
        setProfile(null);
        setUnreadAlerts(0);
        setUnreadMessages(0);
        return;
      }

      loadProfileFor(nextUser);
      loadBadgesFor(nextUser.id);

      const meta = getDeviceMetadata(nativeFlag);
      supabase
        .from("login_sessions")
        .upsert(
          {
            user_id: nextUser.id,
            device_key: meta.deviceKey,
            device_name: meta.deviceName,
            platform: meta.platform,
            app_version: APP_VERSION,
            is_active: true,
            last_active_at: new Date().toISOString(),
          },
          { onConflict: "user_id,device_key" }
        )
        .then(() => {});

      const scheduleBadgeSync = () => {
        if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
        badgeTimerRef.current = setTimeout(() => {
          loadBadgesFor(nextUser.id);
        }, 300);
      };

      channel = supabase
        .channel(`global-user-${nextUser.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `receiver_id=eq.${nextUser.id}`,
          },
          scheduleBadgeSync
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "messages",
            filter: `receiver_id=eq.${nextUser.id}`,
          },
          scheduleBadgeSync
        )
        .subscribe();
    };

    getSafeUser()
      .then((u) => setupForUser(u))
      .catch(() => {
        if (active) setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setupForUser(session?.user ?? null);
    });

    return () => {
      active = false;
      if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
      subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadBadgesFor, loadProfileFor]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isNative,
        unreadAlerts,
        unreadMessages,
        refreshBadges,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
