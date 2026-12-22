"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  Bookmark,
  Compass,
  Home,
  LogOut,
  MessageCircle,
  Search,
  Sparkles,
  User,
  Wand2,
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
  { href: "/studio", label: "Studio", Icon: Wand2 },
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
    <header className="sticky top-0 sm:top-3 z-40 mb-4 sm:mb-7">
      <nav className="-mx-3 sm:mx-0 liquid-glass border-x-0 border-t-0 sm:border border-b border-white/15 px-3 pt-[calc(env(safe-area-inset-top)+0.55rem)] pb-2.5 sm:px-4 sm:py-3 sm:rounded-2xl flex items-center justify-between gap-2 sm:gap-3">
        <Link
          href="/"
          onClick={() => vibrateTap(6)}
          className="flex items-center gap-2.5 text-lg sm:text-xl font-black tracking-tight text-white hover:opacity-90 transition shrink-0"
        >
          <VibeLogo
            size={30}
            className="rounded-xl shadow-lg shadow-sky-500/20 shrink-0"
          />
          <span className="bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-transparent">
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
                    : "text-white/65 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-pill"
                    transition={springSnappy}
                    className="absolute inset-0 rounded-xl liquid-pill -z-10"
                  />
                )}
                {isProfileItem ? (
                  <Avatar src={userAvatar} name={userName} size="xs" />
                ) : (
                  <item.Icon
                    className="h-4 w-4 shrink-0"
                    strokeWidth={active ? 2.2 : 1.75}
                  />
                )}
                <span>{item.label}</span>
                {badge > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-sky-500 text-[10px] font-bold text-white tabular-nums shadow-sm shadow-sky-500/40">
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
                aria-label="VibeSpace Studio"
                className={`md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition active:scale-95 ${
                  pathname === "/studio"
                    ? "liquid-pill text-white"
                    : "bg-white/[0.07] border-white/15 text-sky-200 hover:bg-white/12"
                }`}
              >
                <Wand2 className="h-4 w-4" strokeWidth={1.9} />
              </Link>

              <Link
                href="/saved"
                prefetch
                onClick={() => vibrateTap(6)}
                aria-label="Saved Posts"
                className={`md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition active:scale-95 ${
                  pathname === "/saved"
                    ? "liquid-pill text-white"
                    : "bg-white/[0.06] border-white/12 text-white/80 hover:bg-white/12"
                }`}
              >
                <Bookmark className="h-4 w-4" strokeWidth={1.85} />
              </Link>

              <Link
                href="/notifications"
                prefetch
                onClick={() => vibrateTap(6)}
                aria-label="Notifications"
                className={`relative md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition active:scale-95 ${
                  pathname === "/notifications"
                    ? "liquid-pill text-white"
                    : "bg-white/[0.06] border-white/12 text-white/80 hover:bg-white/12"
                }`}
              >
                <Bell className="h-4 w-4" strokeWidth={1.85} />
                {unreadAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-sky-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums shadow-sm shadow-sky-500/40">
                    {unreadAlerts > 9 ? "9+" : unreadAlerts}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={logout}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-red-500/12 text-red-300 border border-red-400/25 hover:bg-red-500/22 active:scale-95 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.85} />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onClick={() => vibrateTap(8)}
              className="px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white text-slate-950 hover:bg-white/90 active:scale-95 transition"
            >
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
