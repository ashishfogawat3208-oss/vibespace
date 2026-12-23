"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Home,
  MessageCircle,
  Search,
  User,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import Avatar from "@/components/Avatar";
import { vibrateTap } from "@/lib/haptics";

type DockItem = {
  href: string;
  label: string;
  Icon: LucideIcon;
  matchPrefix?: string;
  matchAlso?: string[];
  badgeKey?: "messages";
};

const dockItems: DockItem[] = [
  { href: "/", label: "Home", Icon: Home },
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

export default function MobileBottomDock() {
  const pathname = usePathname();
  const { user, profile, unreadMessages } = useAuth();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const handleResize = () => {
      setKeyboardOpen(window.innerHeight - vv.height > 150);
    };

    vv.addEventListener("resize", handleResize);
    return () => vv.removeEventListener("resize", handleResize);
  }, []);

  if (!user || pathname === "/login" || keyboardOpen) {
    return null;
  }

  const isChatThread =
    pathname.startsWith("/messages/") && pathname !== "/messages";
  if (isChatThread) {
    return null;
  }

  const userName =
    profile?.username ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email ||
    "Me";
  const userAvatar =
    profile?.avatar ||
    (user.user_metadata?.avatar_url as string | undefined) ||
    "";
  const userProfileHref = `/user/${user.id}`;

  const isActive = (item: DockItem) => {
    if (pathname === item.href) return true;
    if (item.matchAlso?.includes(pathname)) return true;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return false;
  };

  return (
    <nav
      aria-label="Mobile Navigation"
      style={{ transform: "translate3d(0, 0, 0)" }}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#060911]/98 border-t border-white/[0.08] px-1 pt-1 pb-[calc(env(safe-area-inset-bottom)+0.3rem)]"
    >
      <div className="grid grid-cols-5 gap-0.5 max-w-md mx-auto">
        {dockItems.map((item) => {
          const active = isActive(item);
          const badge = item.badgeKey === "messages" ? unreadMessages : 0;
          const isProfileTab = item.href === "/profile";
          const targetHref = isProfileTab ? userProfileHref : item.href;

          return (
            <Link
              key={item.href}
              href={targetHref}
              prefetch
              onClick={() => vibrateTap(6)}
              className={`relative flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors active:scale-90 ${
                active
                  ? "text-white"
                  : "text-white/50 hover:text-white/85"
              }`}
            >
              <span className="relative mb-0.5 flex items-center justify-center h-5">
                {isProfileTab ? (
                  <Avatar
                    src={userAvatar}
                    name={userName}
                    size="xs"
                    className={active ? "ring-2 ring-sky-400" : ""}
                  />
                ) : (
                  <item.Icon
                    className="h-[20px] w-[20px]"
                    strokeWidth={active ? 2.4 : 1.7}
                  />
                )}
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-sky-500 text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                    {badge > 9 ? "9+" : badge}
                  </span>
                )}
              </span>
              <span className={active ? "font-bold text-sky-200" : ""}>{item.label}</span>
              {active && (
                <span className="mt-0.5 h-1 w-4 rounded-full bg-sky-400" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
