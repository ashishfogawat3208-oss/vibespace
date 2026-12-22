"use client";

import { Sparkles } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import PostComposer from "@/components/PostComposer";
import StoriesBar from "@/components/StoriesBar";
import FeedList from "@/components/FeedList";
import { FadeIn } from "@/components/MotionPrimitives";

export default function PostPage() {
  return (
    <AuthGate
      icon="✨"
      title="Sign in to open your feed"
      description="Guests only have limited read-only access to Explore. Sign in with Google to post and interact."
    >
      <main className="min-h-dvh px-3 sm:px-6 pt-0 sm:pt-5 pb-28 md:pb-14">
        <div className="max-w-2xl mx-auto">
          <Navbar />

          <FadeIn>
            <h1 className="text-3xl sm:text-5xl font-black mb-2 flex items-center gap-3">
              <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-2xl bg-purple-500/20 border border-purple-400/30 inline-flex items-center justify-center text-purple-200 shrink-0">
                <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <span>Home Feed</span>
            </h1>
            <p className="text-sm sm:text-base text-white/50 mb-7 sm:mb-9">
              Posts from people you follow and your own moments.
            </p>

            <StoriesBar />

            <PostComposer />
          </FadeIn>

          <div className="mt-8 sm:mt-10">
            <FeedList />
          </div>
        </div>
      </main>
    </AuthGate>
  );
}
