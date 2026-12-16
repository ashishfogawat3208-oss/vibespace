import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import { AmbientBackdrop, MotionProvider } from "@/components/MotionPrimitives";
import "./globals.css";

const space = Space_Grotesk({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VibeSpace — Share Your Vibes",
  description: "Express emotions, share moments, and connect in real time.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050508",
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
          <AmbientBackdrop />
          <div className="relative z-10 min-h-dvh">{children}</div>
        </MotionProvider>
      </body>
    </html>
  );
}
