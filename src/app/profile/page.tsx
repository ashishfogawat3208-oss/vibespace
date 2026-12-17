"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function ProfilePage() {
  const router = useRouter();
  const { user, authReady } = useAuth();

  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    router.replace(`/user/${user.id}`);
  }, [authReady, router, user]);

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 px-4">
      <div className="h-10 w-10 rounded-full border-2 border-purple-400/30 border-t-purple-400 animate-spin" />
      <p className="text-sm text-white/60">Opening your profile...</p>
    </main>
  );
}
