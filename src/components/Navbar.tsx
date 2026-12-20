"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  Bookmark,
  Bot,
  Compass,
  Home,
  LogOut,
  MessageCircle,
  Search,
  Sparkles,
  User,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { vibrateTap } from "@/lib/haptics";
import { useAuth } from "@/components/AuthProvider";
import { springSnappy } from "@/components/MotionPrimitives";
import Avatar from "@/components/Avatar";
import VibeLogo from "@/components/VibeLogo";

type NavItem = {
  href: string;
  label: string;
  Icon: LucideIcon;
  matchPrefix?: string;
  matchAlso?: string[];
  badgeKey?: "messages" | "notifications";
};

const navItems: NavItem[] = [
  { href: "/post", label: "Feed", Icon: Sparkles, matchAlso: ["/"] },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/studio", label: "Studio", Icon: Bot },
  { href: "/saved", label: "Saved", Icon: Bookmark },
  { href: "/search", label: "Search", Icon: Search },
  {
    href: "/messages",
    label: "Messages",
    Icon: MessageCircle,
    matchPrefix: "/messages",
    badgeKey: "messages",
  },
  {
    href: "/notifications",
    label: "Alerts",
    Icon: Bell,
    badgeKey: "notifications",
  },
  { href: "/profile", label: "Profile", Icon: User, matchPrefix: "/user" },
];

const guestNavItems: NavItem[] = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/explore", label: "Explore Preview", Icon: Compass },
];

const mobileDockItems: NavItem[] = [
  { href: "/", label: "Home", Icon: Home, matchAlso: ["/post"] },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/search", label: "Search", Icon: Search },
  {
    href: "/messages",
    label: "Chat",
    Icon: MessageCircle,
    matchPrefix: "/messages",
    badgeKey: "messages",
  },
  { href: "/profile", label: "Profile", Icon: User, matchPrefix: "/user" },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, unreadAlerts, unreadMessages } = useAuth();
  const isLoggedIn = Boolean(user);

  const userName =
    profile?.username ||
    user?.user_metadata?.full_name ||
    user?.email ||
    "Me";
  const userAvatar =
    profile?.avatar || user?.user_metadata?.avatar_url || "";

  const logout = async () => {
    vibrateTap(12);
    await supabase.auth.signOut();
    router.push("/");
  };

  const isActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.matchAlso?.includes(pathname)) return true;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return false;
  };

  const getBadgeCount = (key?: "messages" | "notifications") => {
    if (key === "messages") return unreadMessages;
    if (key === "notifications") return unreadAlerts;
    return 0;
  };

  const userProfileHref = user?.id ? `/user/${user.id}` : "/profile";
  const visibleDesktopItems = isLoggedIn ? navItems : guestNavItems;

  return (
    <>
      <header className="sticky top-0 sm:top-3 z-40 mb-5 sm:mb-8">
        <nav className="-mx-3 sm:mx-0 bg-[#07070e]/92 sm:bg-transparent backdrop-blur-lg sm:backdrop-blur-none border-b border-white/10 sm:border-0 px-3 pt-[calc(env(safe-area-inset-top)+0.6rem)] pb-2.5 sm:p-0 sm:glass-card sm:rounded-2xl sm:px-4 sm:py-3 flex items-center justify-between gap-2 sm:gap-3 shadow-2xl shadow-black/50">
          <Link
            href="/"
            onClick={() => vibrateTap(6)}
            className="flex items-center gap-2 text-lg sm:text-xl font-black tracking-tight text-white hover:opacity-90 transition shrink-0"
          >
            <VibeLogo
              size={30}
              className="rounded-xl shadow-lg shadow-purple-500/25 shrink-0"
            />
            <span className="bg-gradient-to-r from-white via-purple-100 to-purple-300 bg-clip-text text-transparent">
              VibeSpace
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-0.5 lg:gap-1 min-w-0 overflow-x-auto no-scrollbar">
            {visibleDesktopItems.map((item) => {
              const active = isActive(item);
              const badge = getBadgeCount(item.badgeKey);
              const isProfileItem = item.href === "/profile" && isLoggedIn;
              const targetHref =
                item.href === "/profile" ? userProfileHref : item.href;

              return (
                <Link
                  key={item.href}
                  href={targetHref}
                  prefetch
                  className={`relative shrink-0 px-2 lg:px-2.5 py-2 rounded-xl text-xs lg:text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 ${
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
                  {isProfileItem ? (
                    <Avatar src={userAvatar} name={userName} size="xs" />
                  ) : (
                    <item.Icon
                      className="h-4 w-4 shrink-0"
                      strokeWidth={active ? 2.25 : 1.85}
                    />
                  )}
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
            {isLoggedIn ? (
              <>
                <Link
                  href="/studio"
                  prefetch
                  onClick={() => vibrateTap(6)}
                  aria-label="VibeSpace v4.0 Studio"
                  className={`md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition active:scale-95 ${
                    pathname === "/studio"
                      ? "bg-purple-500/30 border-purple-400/45 text-white"
                      : "bg-purple-500/15 border-purple-400/25 text-purple-200"
                  }`}
                >
                  <Sparkles className="h-4 w-4" strokeWidth={2} />
                </Link>

                <Link
                  href="/saved"
                  prefetch
                  onClick={() => vibrateTap(6)}
                  aria-label="Saved Posts"
                  className={`md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition active:scale-95 ${
                    pathname === "/saved"
                      ? "bg-purple-500/25 border-purple-400/40 text-white"
                      : "bg-white/5 border-white/10 text-white/75"
                  }`}
                >
                  <Bookmark className="h-4 w-4" strokeWidth={1.9} />
                </Link>

                <Link
                  href="/notifications"
                  prefetch
                  onClick={() => vibrateTap(6)}
                  aria-label="Notifications"
                  className={`relative md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition active:scale-95 ${
                    pathname === "/notifications"
                      ? "bg-purple-500/25 border-purple-400/40 text-white"
                      : "bg-white/5 border-white/10 text-white/75"
                  }`}
                >
                  <Bell className="h-4 w-4" strokeWidth={1.9} />
                  {unreadAlerts > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                      {unreadAlerts > 9 ? "9+" : unreadAlerts}
                    </span>
                  )}
                </Link>

                {/* Mobile live avatar quick-link to profile */}
                <Link
                  href={userProfileHref}
                  prefetch
                  onClick={() => vibrateTap(6)}
                  aria-label="Open Profile"
                  className="md:hidden inline-flex items-center justify-center rounded-full active:scale-95 transition"
                >
                  <Avatar src={userAvatar} name={userName} size="sm" />
                </Link>

                <button
                  type="button"
                  onClick={logout}
                  className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-red-500/15 text-red-300 border border-red-500/25 hover:bg-red-500/25 active:scale-95 transition cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => vibrateTap(8)}
                className="px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white text-black hover:bg-white/90 active:scale-95 transition"
              >
                Sign in
              </Link>
            )}
          </div>
        </nav>
      </header>

      {/* Mobile Native-Style Bottom Tab Bar (Authenticated Users Only) */}
      {isLoggedIn && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#07070f]/95 backdrop-blur-xl border-t border-white/10 px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.4rem)] shadow-[0_-12px_32px_rgba(0,0,0,0.65)]"
        >
          <div className="grid grid-cols-5 gap-1">
            {mobileDockItems.map((item) => {
              const active = isActive(item);
              const badge = getBadgeCount(item.badgeKey);
              const isProfileTab = item.href === "/profile";
              const targetHref = isProfileTab ? userProfileHref : item.href;

              return (
                <Link
                  key={item.href}
                  href={targetHref}
                  prefetch
                  onClick={() => vibrateTap(8)}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition-transform active:scale-95 ${
                    active
                      ? "bg-purple-500/20 border border-purple-400/35 text-white"
                      : "text-white/55 border border-transparent hover:text-white/85"
                  }`}
                >
                  <span className="relative mb-1 flex items-center justify-center h-5">
                    {isProfileTab ? (
                      <Avatar
                        src={userAvatar}
                        name={userName}
                        size="xs"
                        className={active ? "ring-purple-400" : ""}
                      />
                    ) : (
                      <item.Icon
                        className="h-[19px] w-[19px]"
                        strokeWidth={active ? 2.3 : 1.85}
                      />
                    )}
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
