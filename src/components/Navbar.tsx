"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  Bookmark,
  Check,
  Compass,
  Droplets,
  Home,
  LogOut,
  MessageCircle,
  Plus,
  PlusSquare,
  Search,
  Sparkles,
  User,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { vibrateTap } from "@/lib/haptics";
import {
  LIQUID_THEMES,
  applyLiquidTheme,
  getSavedLiquidTheme,
  type LiquidThemeId,
} from "@/lib/liquidTheme";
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
  { href: "/", label: "Home", Icon: Sparkles },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/post", label: "Post", Icon: PlusSquare },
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

  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState<LiquidThemeId>("cobalt");

  useEffect(() => {
    setActiveTheme(getSavedLiquidTheme());
  }, []);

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
    <header className="sticky top-0 sm:top-2.5 z-40 mb-2.5 sm:mb-5">
      <nav className="-mx-2.5 sm:mx-0 liquid-glass border-x-0 border-t-0 sm:border border-b border-white/15 px-2.5 pt-[calc(env(safe-area-inset-top)+0.35rem)] pb-1.5 sm:px-3.5 sm:py-2 sm:rounded-2xl flex items-center justify-between gap-2">
        <Link
          href="/"
          onClick={() => vibrateTap(6)}
          className="flex items-center gap-2 text-[15px] sm:text-lg font-black tracking-tight text-white hover:opacity-90 transition shrink-0"
        >
          <VibeLogo size={24} className="rounded-lg shrink-0" />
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
                className={`relative shrink-0 px-2 py-1.5 rounded-xl text-xs lg:text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 ${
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
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={active ? 2.2 : 1.75}
                  />
                )}
                <span>{item.label}</span>
                {badge > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-sky-500 text-[9px] font-bold text-white tabular-nums">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Right compact action bar: Create Post, Theme Changer, Saved, Notifications */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isLoggedIn ? (
            <>
              <Link
                href="/post"
                prefetch
                onClick={() => vibrateTap(6)}
                aria-label="Create new post"
                title="Create post"
                className={`md:hidden inline-flex items-center justify-center h-7 w-7 rounded-lg border transition active:scale-92 ${
                  pathname === "/post"
                    ? "liquid-accent-btn border-sky-300/50 text-white"
                    : "bg-white/[0.07] border-white/15 text-sky-200 hover:bg-white/12"
                }`}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.3} />
              </Link>

              <button
                type="button"
                onClick={() => {
                  vibrateTap(6);
                  setThemeMenuOpen((o) => !o);
                }}
                aria-label="Change Liquid Glass theme"
                title="Theme Changer"
                className={`inline-flex items-center justify-center h-7 w-7 rounded-lg border transition active:scale-92 cursor-pointer ${
                  themeMenuOpen
                    ? "liquid-pill text-white"
                    : "bg-white/[0.06] border-white/12 text-sky-200 hover:bg-white/12"
                }`}
              >
                <Droplets className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>

              <Link
                href="/saved"
                prefetch
                onClick={() => vibrateTap(6)}
                aria-label="Saved Posts"
                className={`md:hidden inline-flex items-center justify-center h-7 w-7 rounded-lg border transition active:scale-92 ${
                  pathname === "/saved"
                    ? "liquid-pill text-white"
                    : "bg-white/[0.06] border-white/12 text-white/80 hover:bg-white/12"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" strokeWidth={1.85} />
              </Link>

              <Link
                href="/notifications"
                prefetch
                onClick={() => vibrateTap(6)}
                aria-label="Notifications"
                className={`relative md:hidden inline-flex items-center justify-center h-7 w-7 rounded-lg border transition active:scale-92 ${
                  pathname === "/notifications"
                    ? "liquid-pill text-white"
                    : "bg-white/[0.06] border-white/12 text-white/80 hover:bg-white/12"
                }`}
              >
                <Bell className="h-3.5 w-3.5" strokeWidth={1.85} />
                {unreadAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-sky-500 text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                    {unreadAlerts > 9 ? "9+" : unreadAlerts}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={logout}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-500/12 text-red-300 border border-red-400/25 hover:bg-red-500/22 active:scale-95 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.85} />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onClick={() => vibrateTap(8)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-950 hover:bg-white/90 active:scale-95 transition"
            >
              Sign in
            </Link>
          )}
        </div>
      </nav>

      {/* Compact Top Liquid Glass Theme Changer Popover */}
      {themeMenuOpen && (
        <>
          <div
            onClick={() => setThemeMenuOpen(false)}
            className="fixed inset-0 z-40"
          />
          <div className="absolute right-0 sm:right-2 mt-1.5 z-50 w-64 rounded-2xl liquid-glass p-3 space-y-2 shadow-2xl">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                Theme Changer
              </span>
              <Link
                href="/studio"
                onClick={() => setThemeMenuOpen(false)}
                className="text-[10px] font-semibold text-sky-300 hover:underline"
              >
                Open Studio
              </Link>
            </div>
            <div className="space-y-1">
              {LIQUID_THEMES.map((t) => {
                const active = activeTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      vibrateTap(6);
                      setActiveTheme(t.id);
                      applyLiquidTheme(t.id, true);
                      setThemeMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs border transition cursor-pointer ${
                      active
                        ? "liquid-pill text-white"
                        : "border-transparent hover:bg-white/[0.06] text-white/80"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-4 w-4 rounded-full border border-white/25 shrink-0"
                        style={{ background: t.swatch }}
                      />
                      <span className="truncate font-semibold">{t.name}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-sky-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </header>
  );
}
