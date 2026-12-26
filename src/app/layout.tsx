import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import { AmbientBackdrop, MotionProvider } from "@/components/MotionPrimitives";
import { AuthProvider } from "@/components/AuthProvider";
import BootSplash from "@/components/BootSplash";
import InstallAppBanner from "@/components/InstallAppBanner";
import MobileBottomDock from "@/components/MobileBottomDock";
import NativeDeepLinkHandler from "@/components/NativeDeepLinkHandler";
import PrivacyLockGate from "@/components/PrivacyLockGate";
import ScreenShieldController from "@/components/ScreenShieldController";
import "./globals.css";

const space = Space_Grotesk({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VibeSpace — Share Your Vibes",
  description: "Express emotions, share moments, and connect in real time.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VibeSpace",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#06080f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${space.className} antialiased relative`}>
        <MotionProvider>
          <AuthProvider>
            <NativeDeepLinkHandler />
            <ScreenShieldController />
            <PrivacyLockGate />
            <BootSplash />
            <AmbientBackdrop />
            <div className="relative min-h-dvh overflow-x-clip">{children}</div>
            <MobileBottomDock />
            <InstallAppBanner />
          </AuthProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
