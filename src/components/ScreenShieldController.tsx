"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import {
  PRIVACY_CURTAIN_KEY,
  setNativePrivacyCurtain,
  setNativeScreenSecure,
} from "@/lib/privacySecurity";

/**
 * Enforces hardware FLAG_SECURE screenshot & screen-recording protection
 * by default across the entire app, allowing capture ONLY on:
 * - User's own profile (`/profile` or `/user/<ownId>`)
 * - User's own single post (`/post/<id>` verified via `vibespace:post-shield`)
 */
export default function ScreenShieldController() {
  const pathname = usePathname();
  const { user, authReady } = useAuth();
  const ownPostAllowedRef = useRef(false);

  // Sync persisted App Switcher Privacy Curtain preference to native Android layer on mount
  useEffect(() => {
    try {
      const enabled = localStorage.getItem(PRIVACY_CURTAIN_KEY) === "1";
      setNativePrivacyCurtain(enabled);
    } catch {
      setNativePrivacyCurtain(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) {
      setNativeScreenSecure(true);
      return;
    }

    const userId = user?.id || "";
    const isOwnProfileRoute =
      Boolean(userId) &&
      (pathname === "/profile" || pathname === `/user/${userId}`);
    const isPostDetailRoute =
      Boolean(userId) && pathname.startsWith("/post/") && pathname !== "/post";

    if (!isPostDetailRoute) {
      ownPostAllowedRef.current = false;
    }

    const shouldBlock = isOwnProfileRoute
      ? false
      : isPostDetailRoute
      ? !ownPostAllowedRef.current
      : true;

    setNativeScreenSecure(shouldBlock);
  }, [authReady, pathname, user?.id]);

  // Listen for dynamic ownership confirmation on `/post/[id]`
  useEffect(() => {
    const onPostShield = (event: Event) => {
      const detail = (event as CustomEvent<{ allow?: boolean }>).detail;
      const allow = Boolean(detail?.allow && user?.id);
      ownPostAllowedRef.current = allow;
      setNativeScreenSecure(!allow);
    };

    window.addEventListener("vibespace:post-shield", onPostShield);
    return () => {
      window.removeEventListener("vibespace:post-shield", onPostShield);
    };
  }, [user?.id]);

  // Re-secure when leaving the app/tab and re-evaluate cleanly on return
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setNativeScreenSecure(true);
        return;
      }
      const userId = user?.id || "";
      const isOwnProfileRoute =
        Boolean(userId) &&
        (pathname === "/profile" || pathname === `/user/${userId}`);
      const isOwnPostDetail =
        Boolean(userId) &&
        pathname.startsWith("/post/") &&
        pathname !== "/post" &&
        ownPostAllowedRef.current;

      setNativeScreenSecure(!(isOwnProfileRoute || isOwnPostDetail));
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname, user?.id]);

  return null;
}
