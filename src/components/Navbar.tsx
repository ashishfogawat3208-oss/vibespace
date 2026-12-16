"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { springSnappy } from "@/components/MotionPrimitives";

type NavItem = {
  href: string;
  label: string;
  icon: string;
  matchPrefix?: string;
};

const navItems: NavItem[] = [
  { href: "/post", label: "Feed", icon: "✨" },
  { href: "/explore", label: "Explore", icon: "📈" },
  { href: "/search", label: "Search", icon: "🔎" },
  { href: "/messages", label: "Messages", icon: "💬", matchPrefix: "/messages" },
  { href: "/notifications", label: "Alerts", icon: "🔔" },
  { href: "/profile", label: "Profile", icon: "👤", matchPrefix: "/user" },
];

const mobileDockItems: NavItem[] = [
  { href: "/post", label: "Feed", icon: "✨" },
  { href: "/explore", label: "Explore", icon: "📈" },
  { href: "/search", label: "Search", icon: "🔎" },
  { href: "/messages", label: "Chat", icon: "💬", matchPrefix: "/messages" },
  { href: "/profile", label: "Profile", icon: "👤", matchPrefix: "/user" },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (active) setIsLoggedIn(!!user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setIsLoggedIn(!!session?.user);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const logout = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  const isActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return false;
  };

  return (
    <>
      <header className="sticky top-3 z-40 mb-6 sm:mb-8">
        <nav className="glass-card rounded-2xl px-3 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-3 shadow-2xl shadow-black/50">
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
          <div className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative px-3.5 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 ${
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
                </Link>
              );
            })}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/notifications"
              aria-label="Notifications"
              className={`md:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border transition ${
                pathname === "/notifications"
                  ? "bg-purple-500/25 border-purple-400/40 text-white"
                  : "bg-white/5 border-white/10 text-white/75 hover:bg-white/10"
              }`}
            >
              🔔
            </Link>

            {isLoggedIn === true && (
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={logout}
                className="px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-red-500/15 text-red-300 border border-red-500/25 hover:bg-red-500/25 transition cursor-pointer"
              >
                Logout
              </motion.button>
            )}

            {isLoggedIn === false && (
              <Link
                href="/login"
                className="px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white text-black hover:bg-white/90 transition"
              >
                Sign in
              </Link>
            )}
          </div>
        </nav>
      </header>

      {/* Mobile Bottom Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-3 inset-x-3 z-50 glass-card rounded-2xl px-2 py-1.5 shadow-2xl shadow-black/70 border border-white/15"
      >
        <div className="grid grid-cols-5 gap-1">
          {mobileDockItems.map((item) => {
            const active = isActive(item);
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
                <span className="text-base leading-none mb-1">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
