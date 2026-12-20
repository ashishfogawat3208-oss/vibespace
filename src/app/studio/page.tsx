"use client";

import { useState } from "react";
import {
  Bot,
  Mic,
  Shield,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import AppOnlyGate from "@/components/AppOnlyGate";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import { FadeIn } from "@/components/MotionPrimitives";
import AnonAndFriendsPanel from "@/components/studio/AnonAndFriendsPanel";
import InsightsChallengesPanel from "@/components/studio/InsightsChallengesPanel";
import VibeAiAndCardsPanel from "@/components/studio/VibeAiAndCardsPanel";
import VoiceRoomsPanel from "@/components/studio/VoiceRoomsPanel";
import { APP_VERSION, APP_VERSION_LABEL } from "@/lib/appVersion";
import { vibrateTap } from "@/lib/haptics";

type StudioTab = "ai" | "voice" | "insights" | "privacy";

const TABS: Array<{ id: StudioTab; label: string; Icon: LucideIcon }> = [
  { id: "ai", label: "VibeAI & Cards", Icon: Bot },
  { id: "voice", label: "Voice Rooms", Icon: Mic },
  { id: "insights", label: "Insights & Goals", Icon: TrendingUp },
  { id: "privacy", label: "Circle & Data", Icon: Shield },
];

export default function StudioPage() {
  return (
    <AuthGate
      icon="✨"
      title="Sign in to open VibeSpace Studio"
      description="Access VibeAI, Voice Rooms, Mood Insights, Close Friends, Challenges, and Privacy tools."
    >
      <StudioContent />
    </AuthGate>
  );
}

function StudioContent() {
  const [tab, setTab] = useState<StudioTab>("ai");

  return (
    <main className="min-h-dvh px-3 sm:px-6 pt-2 sm:pt-5 pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto">
        <Navbar />

        <FadeIn>
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/15 border border-purple-400/30 px-3 py-1 text-[11px] font-bold text-purple-200 mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{APP_VERSION_LABEL} Hub</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                VibeSpace Studio
              </h1>
              <p className="text-xs sm:text-sm text-white/55 mt-1">
                VibeAI, Voice Rooms, Mood Insights, Close Friends, Q&A, and Privacy Suite.
              </p>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-6">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  vibrateTap(8);
                  setTab(t.id);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap border active:scale-95 transition cursor-pointer ${
                  tab === t.id
                    ? "bg-gradient-to-r from-purple-500 to-pink-500 border-purple-300/40 text-white shadow-lg shadow-purple-500/20"
                    : "glass-card text-white/70 hover:text-white"
                }`}
              >
                <span>
                  <t.Icon className="h-4 w-4" />
                </span>
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </FadeIn>

        {tab === "ai" && (
          <AppOnlyGate
            featureName="VibeAI & AI Vibe Card Generator"
            emoji="🤖"
            description="Generate personalized captions, bios, post ideas, and exportable AI Vibe Cards inside the Android APK."
            previewNode={
              <p className="text-xs text-white/70">
                Web Preview: VibeAI rewrites thoughts & generates custom 900×900 mood artwork cards in the Android App.
              </p>
            }
          >
            <VibeAiAndCardsPanel />
          </AppOnlyGate>
        )}

        {tab === "voice" && (
          <AppOnlyGate
            featureName="Live Voice Rooms"
            emoji="🎙️"
            description={`Host or join real-time WebRTC audio conversations with friends inside the VibeSpace v${APP_VERSION} Android App.`}
            previewNode={
              <p className="text-xs text-white/70">
                Web Preview: Live Audio Rooms with mic controls & hand-raise are unlocked in the Android App.
              </p>
            }
          >
            <VoiceRoomsPanel />
          </AppOnlyGate>
        )}

        {tab === "insights" && (
          <AppOnlyGate
            featureName="Mood Insights, Daily Challenge & Achievements"
            emoji="📈"
            description="Track emotional patterns, complete daily creative vibe challenges, and unlock achievement badges in the Android APK."
            previewNode={
              <p className="text-xs text-white/70">
                Web Preview: Unlock personal mood trends, streak challenges, and all 10 Vibe Badges in the Android App.
              </p>
            }
          >
            <InsightsChallengesPanel />
          </AppOnlyGate>
        )}

        {tab === "privacy" && (
          <AppOnlyGate
            featureName="Close Friends, Anonymous Q&A, Login Activity & Export"
            emoji="🛡️"
            description="Manage Close Friends, Anonymous Questions, Active Sessions, Notification Controls, and Account Data Export in the Android APK."
            previewNode={
              <p className="text-xs text-white/70">
                {`Web Preview: Full privacy & circle suite is unlocked exclusively in the VibeSpace v${APP_VERSION} Android App.`}
              </p>
            }
          >
            <AnonAndFriendsPanel />
          </AppOnlyGate>
        )}
      </div>
    </main>
  );
}
