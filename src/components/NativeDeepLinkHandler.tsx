"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { supabase } from "@/lib/supabase";

export default function NativeDeepLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const urlListener = App.addListener("appUrlOpen", async ({ url }) => {
      // Handle OAuth callback deep link
      if (url.startsWith("com.vibespace.app://auth-callback")) {
        try {
          await Browser.close();
        } catch {
          // Browser may already be closed
        }

        try {
          const parsed = new URL(url);
          const code = parsed.searchParams.get("code");

          if (code) {
            await supabase.auth.exchangeCodeForSession(code);
            router.replace("/");
            return;
          }

          if (parsed.hash) {
            const hashParams = new URLSearchParams(parsed.hash.slice(1));
            const accessToken = hashParams.get("access_token");
            const refreshToken = hashParams.get("refresh_token");
            if (accessToken && refreshToken) {
              await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
              router.replace("/");
            }
          }
        } catch {
          router.replace("/login");
        }
        return;
      }

      // Handle shared HTTPS App Link or custom scheme open link (e.g. /post/123)
      try {
        const parsed = new URL(url);
        if (
          parsed.hostname === "vibespace-pi.vercel.app" ||
          (parsed.protocol === "com.vibespace.app:" && parsed.hostname === "open")
        ) {
          const targetPath = `${parsed.pathname || "/"}${parsed.search || ""}`;
          router.push(targetPath || "/");
        }
      } catch {
        // Ignore malformed deep links
      }
    });

    const backListener = App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack && window.location.pathname !== "/") {
        router.back();
      } else {
        App.exitApp();
      }
    });

    return () => {
      urlListener.then((handle) => handle.remove());
      backListener.then((handle) => handle.remove());
    };
  }, [router]);

  return null;
}
