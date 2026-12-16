"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { getSafeUser, supabase } from "@/lib/supabase";
import { springSnappy } from "@/components/MotionPrimitives";

type NavItem = {
  href: string;
  label: string;
  icon: string;
  matchPrefix?: string;
  badgeKey?: "messages" | "notifications";
};

const navItems: NavItem[] = [
  { href: "/post", label: "Feed", icon: "✨" },
  { href: "/explore", label: "Explore", icon: "📈" },
  { href: "/saved", label: "Saved", icon: "🔖" },
  { href: "/search", label: "Search", icon: "🔎" },
  {
    href: "/messages",
    label: "Messages",
    icon: "💬",
    matchPrefix: "/messages",
    badgeKey: "messages",
  },
  {
    href: "/notifications",
    label: "Alerts",
    icon: "🔔",
    badgeKey: "notifications",
  },
  { href: "/profile", label: "Profile", icon: "👤", matchPrefix: "/user" },
];

const guestNavItems: NavItem[] = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/explore", label: "Explore Preview", icon: "📈" },
];

const mobileDockItems: NavItem[] = [
  { href: "/post", label: "Feed", icon: "✨" },
  { href: "/explore", label: "Explore", icon: "📈" },
  { href: "/search", label: "Search", icon: "🔎" },
  {
    href: "/messages",
    label: "Chat",
    icon: "💬",
    matchPrefix: "/messages",
    badgeKey: "messages",
  },
  { href: "/profile", label: "Profile", icon: "👤", matchPrefix: "/user" },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const loadBadges = useCallback(async (uid: string) => {
    const [{ count: alertCount }, { count: msgCount }] = await Promise.all([
      supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("receiver_id", uid)
        .eq("is_read", false),
      supabase
        .from("messages")
        .select("*", { count: "exact", head: true })
        .eq("receiver_id", uid)
        .eq("seen", false)
        .eq("deleted", false),
    ]);

    setUnreadAlerts(alertCount || 0);
    setUnreadMessages(msgCount || 0);
  }, []);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const subscribeForUser = (uid: string) => {
      if (channel) supabase.removeChannel(channel);
      loadBadges(uid);

      channel = supabase
        .channel(`nav-badges-${uid}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications" },
          () => loadBadges(uid)
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "messages" },
          () => loadBadges(uid)
        )
        .subscribe();
    };

    getSafeUser()
      .then((user) => {
        if (!active) return;
        setIsLoggedIn(!!user);
        if (user) {
          subscribeForUser(user.id);
        }
      })
      .catch(() => {
        if (active) setIsLoggedIn(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setIsLoggedIn(!!session?.user);
      if (session?.user) {
        subscribeForUser(session.user.id);
      } else {
        setUnreadAlerts(0);
        setUnreadMessages(0);
        if (channel) {
          supabase.removeChannel(channel);
          channel = null;
        }
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadBadges]);

  const logout = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  const isActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return false;
  };

  const getBadgeCount = (key?: "messages" | "notifications") => {
    if (key === "messages") return unreadMessages;
    if (key === "notifications") return unreadAlerts;
    return 0;
  };

  const visibleDesktopItems =
    isLoggedIn === true ? navItems : isLoggedIn === false ? guestNavItems : [];

  return (
    <>
      <header className="sticky top-3 z-40 mb-6 sm:mb-8">
        <nav className="glass-card rounded-2xl px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3 shadow-2xl shadow-black/50">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg sm:text-xl font-black tracking-tight text-white hover:opacity-90 transition shrink-0"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 text-sm shadow-lg shadow-purple-500/30">
              ✨
            </span>
            <span className="bg-gradient-to-r from-white via-purple-100 to-purple-300 bg-clip-text text-transparent">
              VibeSpace
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-0.5 lg:gap-1 min-w-0 overflow-x-auto no-scrollbar">
            {visibleDesktopItems.map((item) => {
              const active = isActive(item);
              const badge = getBadgeCount(item.badgeKey);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative shrink-0 px-2 lg:px-2.5 py-2 rounded-xl text-xs lg:text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-1 ${
                    active
                      ? "text-white"
                      : "text-white/65 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={springSnappy}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-purple-500/30 to-pink-500/25 border border-purple-400/40 -z-10"
                    />
                  )}
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                  {badge > 0 && (
                    <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white tabular-nums">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2 shrink-0">
            {isLoggedIn === true && (
              <>
                <Link
                  href="/saved"
                  aria-label="Saved Posts"
                  className={`md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition ${
                    pathname === "/saved"
                      ? "bg-purple-500/25 border-purple-400/40 text-white"
                      : "bg-white/5 border-white/10 text-white/75 hover:bg-white/10"
                  }`}
                >
                  🔖
                </Link>

                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className={`relative md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition ${
                    pathname === "/notifications"
                      ? "bg-purple-500/25 border-purple-400/40 text-white"
                      : "bg-white/5 border-white/10 text-white/75 hover:bg-white/10"
                  }`}
                >
                  <span>🔔</span>
                  {unreadAlerts > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                      {unreadAlerts > 9 ? "9+" : unreadAlerts}
                    </span>
                  )}
                </Link>

                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={logout}
                  className="px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-red-500/15 text-red-300 border border-red-500/25 hover:bg-red-500/25 transition cursor-pointer"
                >
                  Logout
                </motion.button>
              </>
            )}

            {isLoggedIn === false && (
              <Link
                href="/login"
                className="px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white text-black hover:bg-white/90 transition"
              >
                Sign in with Google
              </Link>
            )}
          </div>
        </nav>
      </header>

      {/* Mobile Bottom Dock (Authenticated Users Only) */}
      {isLoggedIn === true && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-3 inset-x-3 z-50 glass-card rounded-2xl px-2 py-1.5 shadow-2xl shadow-black/70 border border-white/15"
        >
          <div className="grid grid-cols-5 gap-1">
            {mobileDockItems.map((item) => {
              const active = isActive(item);
              const badge = getBadgeCount(item.badgeKey);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
                    active ? "text-white" : "text-white/55 hover:text-white/85"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={springSnappy}
                      className="absolute inset-0 rounded-xl bg-purple-500/25 border border-purple-400/35 -z-10"
                    />
                  )}
                  <span className="relative text-base leading-none mb-1">
                    {item.icon}
                    {badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-pink-500 text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                        {badge > 9 ? "9+" : badge}
                      </span>
                    )}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
