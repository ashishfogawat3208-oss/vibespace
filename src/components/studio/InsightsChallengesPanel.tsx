"use client";

import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Flame, TrendingUp } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { MOOD_OPTIONS } from "@/lib/moods";
import { supabase } from "@/lib/supabase";
import {
  ACHIEVEMENT_CATALOG,
  getTodayChallenge,
  type AchievementMetrics,
} from "@/lib/vibeFeatures";

type PostSummary = {
  id: number;
  mood: string;
  created_at: string;
};

type ChallengeRow = {
  id: number;
  challenge_date: string;
  challenge_title: string;
  reflection: string;
};

export default function InsightsChallengesPanel() {
  const { user, profile } = useAuth();
  const userId = user?.id || "";

  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [unlockedSet, setUnlockedSet] = useState<Set<string>>(new Set());
  const [metrics, setMetrics] = useState<AchievementMetrics>({
    posts: 0,
    stories: 0,
    closeFriends: 0,
    polls: 0,
    questionsAnswered: 0,
    challenges: 0,
    voiceRooms: 0,
    messagesSent: 0,
    followers: 0,
    following: 0,
  });

  const [reflection, setReflection] = useState("");
  const [completing, setCompleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const today = getTodayChallenge();

  const loadAnalytics = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    try {
      const [
        { data: myPosts },
        { count: storyCount },
        { count: cfCount },
        { count: pollCount },
        { count: qaCount },
        { data: challengeRows },
        { count: voiceCount },
        { count: msgCount },
        { count: followerCount },
        { count: followingCount },
        { data: unlockedRows },
      ] = await Promise.all([
        supabase
          .from("posts")
          .select("id, mood, created_at")
          .eq("user_id", userId)
          .order("id", { ascending: false })
          .limit(100),
        supabase
          .from("stories")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId),
        supabase
          .from("close_friends")
          .select("*", { count: "exact", head: true })
          .eq("owner_id", userId),
        supabase
          .from("chat_polls")
          .select("*", { count: "exact", head: true })
          .eq("creator_id", userId),
        supabase
          .from("anonymous_questions")
          .select("*", { count: "exact", head: true })
          .eq("receiver_id", userId)
          .not("answer", "is", null),
        supabase
          .from("challenge_completions")
          .select("id, challenge_date, challenge_title, reflection")
          .eq("user_id", userId)
          .order("challenge_date", { ascending: false }),
        supabase
          .from("voice_rooms")
          .select("*", { count: "exact", head: true })
          .eq("host_id", userId),
        supabase
          .from("messages")
          .select("*", { count: "exact", head: true })
          .eq("sender_id", userId),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("following_id", userId),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", userId),
        supabase
          .from("user_achievements")
          .select("badge_key")
          .eq("user_id", userId),
      ]);

      const postList = (myPosts as PostSummary[]) || [];
      const challengeList = (challengeRows as ChallengeRow[]) || [];
      setPosts(postList);
      setChallenges(challengeList);

      const nextMetrics: AchievementMetrics = {
        posts: postList.length,
        stories: storyCount || 0,
        closeFriends: cfCount || 0,
        polls: pollCount || 0,
        questionsAnswered: qaCount || 0,
        challenges: challengeList.length,
        voiceRooms: voiceCount || 0,
        messagesSent: msgCount || 0,
        followers: followerCount || 0,
        following: followingCount || 0,
      };
      setMetrics(nextMetrics);

      const alreadyUnlocked = new Set(
        (unlockedRows || []).map((r) => r.badge_key)
      );
      const newlyUnlocked: string[] = [];

      for (const badge of ACHIEVEMENT_CATALOG) {
        if (
          nextMetrics[badge.metric] >= badge.target &&
          !alreadyUnlocked.has(badge.key)
        ) {
          alreadyUnlocked.add(badge.key);
          newlyUnlocked.push(badge.key);
        }
      }
      setUnlockedSet(alreadyUnlocked);

      if (newlyUnlocked.length > 0) {
        await supabase.from("user_achievements").upsert(
          newlyUnlocked.map((key) => ({ user_id: userId, badge_key: key })),
          { onConflict: "user_id,badge_key" }
        );
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const completedToday = challenges.some(
    (c) => c.challenge_date === today.dateKey
  );

  const completeChallenge = async () => {
    if (!userId || completedToday || completing) return;
    vibrateTap(14);
    setCompleting(true);

    const textBody = reflection.trim() || today.prompt;

    const { data: postRow } = await supabase
      .from("posts")
      .insert([
        {
          text: `🏆 Daily Vibe Challenge (${today.title}): ${textBody}`,
          mood: today.mood,
          visibility: "public",
          user_id: userId,
          username:
            profile?.username || user?.user_metadata?.full_name || "Challenger",
          avatar: profile?.avatar || user?.user_metadata?.avatar_url || "",
          email: user?.email,
          comments: [],
          heart: 0,
          cry: 0,
          fire: 0,
          hug: 0,
          moon: 0,
        },
      ])
      .select("id")
      .single();

    await supabase.from("challenge_completions").insert([
      {
        user_id: userId,
        challenge_date: today.dateKey,
        challenge_title: today.title,
        reflection: textBody,
        post_id: postRow?.id ?? null,
      },
    ]);

    setReflection("");
    setStatusMsg(`✓ Daily Challenge completed! +${today.xp} Vibe XP`);
    setCompleting(false);
    loadAnalytics();
  };

  const totalPosts = posts.length;
  const moodBreakdown = MOOD_OPTIONS.map((m) => {
    const count = posts.filter((p) => p.mood === m).length;
    const pct = totalPosts ? Math.round((count / totalPosts) * 100) : 0;
    return { mood: m, count, pct };
  }).sort((a, b) => b.count - a.count);
  const topMood = moodBreakdown[0];

  if (loading) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center text-sm text-white/50">
        Loading mood insights & achievements...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Feature #4: Personal Mood Insights */}
      <div className="glass-card rounded-3xl p-5 space-y-4 border border-purple-400/25">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-purple-300" />
              <span>Personal Mood Insights</span>
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Your emotional patterns and activity balance over time.
            </p>
          </div>
          {topMood && topMood.count > 0 && (
            <span className="rounded-full bg-purple-500/20 border border-purple-400/35 px-3 py-1 text-xs font-bold text-purple-100">
              Top: {topMood.mood}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="text-xl font-black tabular-nums">{totalPosts}</div>
            <div className="text-[11px] text-white/50">Vibes Shared</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="text-xl font-black tabular-nums">
              {metrics.stories}
            </div>
            <div className="text-[11px] text-white/50">Stories</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="text-xl font-black tabular-nums">
              {metrics.messagesSent}
            </div>
            <div className="text-[11px] text-white/50">Messages</div>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {moodBreakdown.map((item) => (
            <div key={item.mood} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-white/85 font-medium">{item.mood}</span>
                <span className="text-white/55 tabular-nums">
                  {item.count} ({item.pct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${item.pct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-purple-500 via-fuchsia-500 to-pink-500"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature #5: Daily Vibe Challenge */}
      <div className="glass-card rounded-3xl p-5 space-y-4 border border-amber-400/25">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-amber-500/20 border border-amber-400/35 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 mb-1.5">
              DAILY CHALLENGE · +{today.xp} XP
            </span>
            <h2 className="text-lg font-black">{today.title}</h2>
            <p className="text-xs sm:text-sm text-white/70 mt-1">
              {today.prompt}
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="inline-flex items-center gap-1 text-lg font-black text-amber-300 tabular-nums">
              <Flame className="h-4 w-4" />
              <span>{challenges.length}</span>
            </div>
            <div className="text-[10px] text-white/45">Completed</div>
          </div>
        </div>

        {completedToday ? (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Today&apos;s challenge is complete! Come back tomorrow for a new prompt.</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <textarea
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              rows={2}
              placeholder="Write your response to today's challenge..."
              className="w-full rounded-2xl bg-black/40 border border-white/15 p-3 text-sm outline-none focus:border-amber-400/60 resize-none"
            />
            <button
              type="button"
              disabled={completing}
              onClick={completeChallenge}
              className="w-full bg-gradient-to-r from-amber-500 to-pink-500 py-3 rounded-2xl text-xs sm:text-sm font-bold text-white shadow-lg active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
            >
              {completing
                ? "Completing..."
                : `Complete & Share to Feed (${today.mood})`}
            </button>
          </div>
        )}
      </div>

      {/* Feature #9: Vibe Achievements */}
      <div className="glass-card rounded-3xl p-5 space-y-4 border border-emerald-400/20">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black flex items-center gap-2">
              <Award className="h-5 w-5 text-emerald-300" />
              <span>Vibe Achievements</span>
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Unlock badges automatically as you explore VibeSpace.
            </p>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold tabular-nums">
            {unlockedSet.size} / {ACHIEVEMENT_CATALOG.length}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ACHIEVEMENT_CATALOG.map((badge) => {
            const current = metrics[badge.metric];
            const unlocked = unlockedSet.has(badge.key) || current >= badge.target;
            const pct = Math.min(100, Math.round((current / badge.target) * 100));

            return (
              <div
                key={badge.key}
                className={`rounded-2xl border p-3.5 space-y-2 transition ${
                  unlocked
                    ? "bg-purple-500/15 border-purple-400/40"
                    : "bg-white/[0.03] border-white/10 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl">{badge.icon}</span>
                    <span className="text-sm font-bold truncate">
                      {badge.title}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold">
                    {unlocked ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-emerald-300" />
                        <span>UNLOCKED</span>
                      </>
                    ) : (
                      `${current}/${badge.target}`
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-white/60">{badge.description}</p>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-purple-400 to-emerald-400"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
