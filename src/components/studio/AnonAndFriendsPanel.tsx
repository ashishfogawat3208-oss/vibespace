"use client";

import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  Bell,
  Check,
  Download,
  Heart,
  HeartHandshake,
  HelpCircle,
  Mail,
  MessageCircle,
  Mic,
  Package,
  Plus,
  Shield,
  Trash2,
  UserPlus,
} from "lucide-react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/components/AuthProvider";
import {
  buildAccountDataExport,
  triggerJsonDownload,
} from "@/lib/dataExport";
import { vibrateTap } from "@/lib/haptics";
import type { NotificationPrefs } from "@/lib/notifications";
import { supabase } from "@/lib/supabase";
import { getDeviceMetadata } from "@/lib/vibeFeatures";

type Person = {
  id: string;
  username: string;
  avatar: string;
};

type AnonQuestion = {
  id: number;
  question: string;
  answer: string | null;
  is_public: boolean;
  created_at: string;
};

type LoginSession = {
  id: string;
  device_key: string;
  device_name: string;
  platform: string;
  app_version: string;
  is_active: boolean;
  last_active_at: string;
};

export default function AnonAndFriendsPanel() {
  const { user, profile, refreshProfile } = useAuth();
  const userId = user?.id || "";

  // Close Friends (#1)
  const [friends, setFriends] = useState<Person[]>([]);
  const [closeFriendIds, setCloseFriendIds] = useState<Set<string>>(new Set());
  const [friendSearch, setFriendSearch] = useState("");

  // Anonymous Questions (#8)
  const [questions, setQuestions] = useState<AnonQuestion[]>([]);
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});

  // Login Activity (#6)
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [currentDeviceKey, setCurrentDeviceKey] = useState("");

  // Advanced Notification Controls (#10)
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    follows: true,
    reactions: true,
    comments: true,
    messages: true,
    anonymous_questions: true,
    voice_rooms: true,
    challenges: true,
  });

  // Data Export (#11)
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const showMsg = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2400);
  };

  const loadAll = useCallback(async () => {
    if (!userId) return;

    const meta = getDeviceMetadata(Capacitor.isNativePlatform());
    setCurrentDeviceKey(meta.deviceKey);

    const [{ data: profs }, { data: cfRows }, { data: qRows }, { data: sessRows }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, avatar")
          .neq("id", userId)
          .limit(50),
        supabase
          .from("close_friends")
          .select("friend_id")
          .eq("owner_id", userId),
        supabase
          .from("anonymous_questions")
          .select("id, question, answer, is_public, created_at")
          .eq("receiver_id", userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("login_sessions")
          .select("*")
          .eq("user_id", userId)
          .order("last_active_at", { ascending: false }),
      ]);

    setFriends((profs as Person[]) || []);
    setCloseFriendIds(new Set((cfRows || []).map((r) => r.friend_id)));
    setQuestions((qRows as AnonQuestion[]) || []);
    setSessions((sessRows as LoginSession[]) || []);
    if (profile?.notification_prefs) {
      setPrefs((prev) => ({ ...prev, ...profile.notification_prefs }));
    }
  }, [profile?.notification_prefs, userId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleCloseFriend = async (targetId: string) => {
    if (!userId) return;
    vibrateTap(10);
    const has = closeFriendIds.has(targetId);

    if (has) {
      setCloseFriendIds((prev) => {
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
      await supabase
        .from("close_friends")
        .delete()
        .eq("owner_id", userId)
        .eq("friend_id", targetId);
    } else {
      setCloseFriendIds((prev) => new Set(prev).add(targetId));
      await supabase
        .from("close_friends")
        .insert([{ owner_id: userId, friend_id: targetId }]);
    }
  };

  const submitAnswer = async (qId: number, makePublic: boolean) => {
    const answerText = (answerDrafts[qId] || "").trim();
    if (!answerText) return;
    vibrateTap(12);

    await supabase
      .from("anonymous_questions")
      .update({
        answer: answerText,
        is_public: makePublic,
        answered_at: new Date().toISOString(),
      })
      .eq("id", qId)
      .eq("receiver_id", userId);

    showMsg("✓ Question answered!");
    loadAll();
  };

  const deleteQuestion = async (qId: number) => {
    vibrateTap(8);
    setQuestions((prev) => prev.filter((q) => q.id !== qId));
    await supabase
      .from("anonymous_questions")
      .delete()
      .eq("id", qId)
      .eq("receiver_id", userId);
  };

  const revokeSession = async (sessionId: string) => {
    vibrateTap(10);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    await supabase
      .from("login_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", userId);
    showMsg("✓ Device session removed");
  };

  const toggleNotifPref = async (key: keyof NotificationPrefs) => {
    if (!userId) return;
    vibrateTap(8);
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    await supabase
      .from("profiles")
      .update({ notification_prefs: updated })
      .eq("id", userId);
    await refreshProfile();
    showMsg("✓ Notification controls saved");
  };

  const handleDataExport = async () => {
    if (!userId || exporting) return;
    vibrateTap(12);
    setExporting(true);
    try {
      const bundle = await buildAccountDataExport(userId, user?.email);
      triggerJsonDownload(
        bundle,
        `vibespace-data-${new Date().toISOString().slice(0, 10)}.json`
      );
      showMsg("✓ Account data JSON downloaded");
    } finally {
      setExporting(false);
    }
  };

  const filteredFriends = friendSearch.trim()
    ? friends.filter((f) =>
        f.username.toLowerCase().includes(friendSearch.trim().toLowerCase())
      )
    : friends;

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Feature #1: Close Friends */}
      <div className="glass-card rounded-3xl p-5 space-y-3.5 border border-emerald-400/25">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black flex items-center gap-2">
              <HeartHandshake className="h-5 w-5 text-emerald-300" />
              <span>Close Friends</span>
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Share exclusive posts & green-ring stories with selected friends.
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-200">
            {closeFriendIds.size} selected
          </span>
        </div>

        <input
          value={friendSearch}
          onChange={(e) => setFriendSearch(e.target.value)}
          placeholder="Search people for your Close Friends list..."
          className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2 text-xs outline-none"
        />

        <div className="max-h-52 overflow-y-auto space-y-1.5">
          {filteredFriends.map((person) => {
            const added = closeFriendIds.has(person.id);
            return (
              <div
                key={person.id}
                className="flex items-center justify-between rounded-2xl bg-white/5 px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={person.avatar} name={person.username} size="sm" />
                  <span className="text-xs sm:text-sm font-semibold truncate">
                    {person.username}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCloseFriend(person.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold cursor-pointer active:scale-95 transition ${
                    added
                      ? "bg-emerald-500 text-black"
                      : "bg-white/10 text-white/80 hover:bg-white/15"
                  }`}
                >
                  {added ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>Close Friend</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Feature #8: Anonymous Questions Inbox */}
      <div className="glass-card rounded-3xl p-5 space-y-3.5 border border-fuchsia-400/25">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-fuchsia-300" />
            <span>Anonymous Questions</span>
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Senders stay hidden. Reply privately or publish on your profile.
          </p>
        </div>

        {questions.length === 0 ? (
          <div className="rounded-2xl bg-white/5 p-5 text-center text-xs text-white/55">
            No anonymous questions yet — friends can ask from your Profile page!
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-white">
                    &ldquo;{q.question}&rdquo;
                  </p>
                  <button
                    type="button"
                    aria-label="Delete question"
                    onClick={() => deleteQuestion(q.id)}
                    className="text-white/45 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {q.answer ? (
                  <div className="rounded-xl bg-purple-500/15 border border-purple-400/25 px-3 py-2 text-xs text-purple-100">
                    <span className="font-bold">Your answer: </span>
                    {q.answer}{" "}
                    <span className="text-[10px] text-white/50">
                      ({q.is_public ? "Public on profile" : "Private"})
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      value={answerDrafts[q.id] || ""}
                      onChange={(e) =>
                        setAnswerDrafts((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Write your reply..."
                      className="w-full rounded-xl bg-black/40 border border-white/15 px-3 py-2 text-xs outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => submitAnswer(q.id, true)}
                        className="rounded-xl bg-purple-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Answer Publicly
                      </button>
                      <button
                        type="button"
                        onClick={() => submitAnswer(q.id, false)}
                        className="rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/80 cursor-pointer"
                      >
                        Save Privately
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Feature #10: Advanced Notification Controls */}
      <div className="glass-card rounded-3xl p-5 space-y-3 border border-blue-400/20">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <Bell className="h-5 w-5 text-blue-300" />
            <span>Advanced Notification Controls</span>
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Choose exactly which activities can notify you.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(
            [
              { key: "follows", label: "New Followers", Icon: UserPlus },
              { key: "reactions", label: "Post Reactions", Icon: Heart },
              { key: "comments", label: "Post Comments", Icon: MessageCircle },
              { key: "messages", label: "DM & Poll Alerts", Icon: Mail },
              { key: "anonymous_questions", label: "Anonymous Questions", Icon: HelpCircle },
              { key: "voice_rooms", label: "Live Voice Rooms", Icon: Mic },
            ] as const
          ).map((item) => {
            const on = prefs[item.key] !== false;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleNotifPref(item.key)}
                className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <item.Icon className="h-3.5 w-3.5 text-white/70" />
                  <span>{item.label}</span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    on
                      ? "bg-emerald-500 text-black"
                      : "bg-white/10 text-white/50"
                  }`}
                >
                  {on ? "ON" : "OFF"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feature #6: Login Activity */}
      <div className="glass-card rounded-3xl p-5 space-y-3 border border-white/15">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <Shield className="h-5 w-5 text-purple-300" />
            <span>Login Activity & Sessions</span>
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Active devices signed into your VibeSpace account.
          </p>
        </div>

        <div className="space-y-2">
          {sessions.map((s) => {
            const isCurrent = s.device_key === currentDeviceKey;
            return (
              <div
                key={s.id}
                className="rounded-2xl bg-white/5 border border-white/10 px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                    <span className="truncate">{s.device_name}</span>
                    {isCurrent && (
                      <span className="rounded-full bg-emerald-500/20 text-emerald-200 px-2 py-0.5 text-[10px]">
                        This device
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-white/50">
                    {s.platform} · v{s.app_version} · Last active{" "}
                    {new Date(s.last_active_at).toLocaleDateString()}
                  </div>
                </div>
                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => revokeSession(s.id)}
                    className="rounded-xl bg-red-500/15 text-red-200 border border-red-500/30 px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Feature #11: Account Data Export */}
      <div className="glass-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-purple-400/25">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <Package className="h-5 w-5 text-purple-300" />
            <span>Account Data Export</span>
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Download a portable JSON copy of your profile, posts, stories, messages, and achievements.
          </p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={handleDataExport}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-white text-black px-5 py-3 text-xs font-bold shadow-lg active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-55"
        >
          <Download className="h-4 w-4" />
          <span>{exporting ? "Preparing JSON..." : "Download My Data"}</span>
        </button>
      </div>
    </div>
  );
}
