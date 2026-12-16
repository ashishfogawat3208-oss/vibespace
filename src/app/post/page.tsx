"use client";

import Navbar from "@/components/Navbar";
import PostComposer from "@/components/PostComposer";
import FeedList from "@/components/FeedList";
import { FadeIn } from "@/components/MotionPrimitives";

export default function PostPage() {
  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-2xl mx-auto">
        <Navbar />

        <FadeIn>
          <h1 className="text-3xl sm:text-5xl font-black mb-2">
            Home Feed ✨
          </h1>
          <p className="text-sm sm:text-base text-white/50 mb-7 sm:mb-9">
            Posts from people you follow and your own moments.
          </p>

          <PostComposer />
        </FadeIn>

        <div className="mt-8 sm:mt-10">
          <FeedList />
        </div>
      </div>
    </main>
  );
}
