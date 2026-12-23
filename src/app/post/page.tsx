"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import PostComposer from "@/components/PostComposer";
import { FadeIn } from "@/components/MotionPrimitives";
import { vibrateTap } from "@/lib/haptics";

export default function PostPage() {
  return (
    <AuthGate
      icon="✨"
      title="Sign in to share a vibe"
      description="Sign in with Google to create posts, share photos, and connect with your circle."
    >
      <main className="min-h-dvh px-2.5 sm:px-6 pt-0 sm:pt-4 pb-24 md:pb-12">
        <div className="max-w-2xl mx-auto">
          <Navbar />

          <div className="mb-3 flex items-center justify-between gap-3">
            <Link
              href="/"
              onClick={() => vibrateTap(6)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] hover:bg-white/12 border border-white/12 px-3.5 py-1.5 text-xs font-semibold text-white/85 active:scale-95 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Feed</span>
            </Link>
          </div>

          <FadeIn>
            <PostComposer />
          </FadeIn>
        </div>
      </main>
    </AuthGate>
  );
}
