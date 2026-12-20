"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Hand, LogOut, Mic, MicOff, Radio, Sparkles } from "lucide-react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { MOOD_OPTIONS } from "@/lib/moods";
import { supabase } from "@/lib/supabase";

type VoiceRoom = {
  id: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  title: string;
  topic: string;
  mood: string;
  is_live: boolean;
  created_at: string;
};

type Participant = {
  id: number;
  room_id: string;
  user_id: string;
  username: string;
  avatar: string;
  is_muted: boolean;
  hand_raised: boolean;
};

const ICE_SERVERS = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export default function VoiceRoomsPanel() {
  const { user, profile } = useAuth();
  const userId = user?.id || "";

  const [rooms, setRooms] = useState<VoiceRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<VoiceRoom | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("Late night thoughts");
  const [mood, setMood] = useState<string>(MOOD_OPTIONS[0]);
  const [creating, setCreating] = useState(false);

  const [isMuted, setIsMuted] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [micStatus, setMicStatus] = useState<string>("Mic standby");

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const loadRooms = useCallback(async () => {
    try {
      const { data } = await supabase
        .from("voice_rooms")
        .select("*")
        .eq("is_live", true)
        .order("created_at", { ascending: false })
        .limit(25);
      setRooms((data as VoiceRoom[]) || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadParticipants = useCallback(async (roomId: string) => {
    const { data } = await supabase
      .from("voice_room_participants")
      .select("*")
      .eq("room_id", roomId)
      .order("joined_at", { ascending: true });
    setParticipants((data as Participant[]) || []);
  }, []);

  useEffect(() => {
    loadRooms();
    const ch = supabase
      .channel("voice-rooms-directory")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "voice_rooms" },
        () => loadRooms()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [loadRooms]);

  const cleanupAudioMesh = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    audioElsRef.current.forEach((el) => {
      el.srcObject = null;
    });
    audioElsRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cleanupAudioMesh();
  }, [cleanupAudioMesh]);

  const leaveRoom = async () => {
    if (!activeRoom || !userId) return;
    vibrateTap(10);
    const roomId = activeRoom.id;
    const wasHost = activeRoom.host_id === userId;

    cleanupAudioMesh();
    setActiveRoom(null);
    setParticipants([]);
    setMicStatus("Mic standby");

    await supabase
      .from("voice_room_participants")
      .delete()
      .eq("room_id", roomId)
      .eq("user_id", userId);

    if (wasHost) {
      await supabase
        .from("voice_rooms")
        .update({ is_live: false })
        .eq("id", roomId);
    }
    loadRooms();
  };

  const joinRoom = async (room: VoiceRoom) => {
    if (!userId) return;
    vibrateTap(12);
    cleanupAudioMesh();
    setActiveRoom(room);

    // Acquire mic cleanly when supported
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      setMicStatus("🎙️ Live microphone active");
    } catch {
      setMicStatus("🔇 Listening mode (mic permission off)");
    }

    await supabase.from("voice_room_participants").upsert(
      {
        room_id: room.id,
        user_id: userId,
        username: profile?.username || user?.user_metadata?.full_name || "Listener",
        avatar: profile?.avatar || user?.user_metadata?.avatar_url || "",
        is_muted: !localStreamRef.current,
        hand_raised: false,
      },
      { onConflict: "room_id,user_id" }
    );

    await loadParticipants(room.id);

    const createPeer = (targetUid: string, channel: ReturnType<typeof supabase.channel>) => {
      const existing = peersRef.current.get(targetUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      localStreamRef.current?.getTracks().forEach((track) => {
        if (localStreamRef.current) {
          pc.addTrack(track, localStreamRef.current);
        }
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          channel.send({
            type: "broadcast",
            event: "rtc-ice",
            payload: { from: userId, to: targetUid, candidate: ev.candidate },
          });
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0];
        if (!remoteStream) return;
        let audio = audioElsRef.current.get(targetUid);
        if (!audio) {
          audio = new Audio();
          audio.autoplay = true;
          audioElsRef.current.set(targetUid, audio);
        }
        audio.srcObject = remoteStream;
      };

      peersRef.current.set(targetUid, pc);
      return pc;
    };

    const ch = supabase.channel(`voice-room-${room.id}`);
    ch.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "voice_room_participants",
        filter: `room_id=eq.${room.id}`,
      },
      () => loadParticipants(room.id)
    )
      .on("broadcast", { event: "rtc-hello" }, async ({ payload }) => {
        if (!payload?.from || payload.from === userId) return;
        const pc = createPeer(payload.from, ch);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ch.send({
          type: "broadcast",
          event: "rtc-offer",
          payload: { from: userId, to: payload.from, offer },
        });
      })
      .on("broadcast", { event: "rtc-offer" }, async ({ payload }) => {
        if (payload?.to !== userId || !payload?.from) return;
        const pc = createPeer(payload.from, ch);
        await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        ch.send({
          type: "broadcast",
          event: "rtc-answer",
          payload: { from: userId, to: payload.from, answer },
        });
      })
      .on("broadcast", { event: "rtc-answer" }, async ({ payload }) => {
        if (payload?.to !== userId || !payload?.from) return;
        const pc = peersRef.current.get(payload.from);
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
        }
      })
      .on("broadcast", { event: "rtc-ice" }, async ({ payload }) => {
        if (payload?.to !== userId || !payload?.from || !payload?.candidate) return;
        const pc = peersRef.current.get(payload.from);
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          ch.send({
            type: "broadcast",
            event: "rtc-hello",
            payload: { from: userId },
          });
        }
      });

    channelRef.current = ch;
  };

  const hostRoom = async () => {
    if (!userId || !title.trim() || creating) return;
    vibrateTap(12);
    setCreating(true);

    const { data, error } = await supabase
      .from("voice_rooms")
      .insert([
        {
          host_id: userId,
          host_name: profile?.username || user?.user_metadata?.full_name || "Host",
          host_avatar: profile?.avatar || user?.user_metadata?.avatar_url || "",
          title: title.trim(),
          topic: topic.trim() || "Open Voice Chat",
          mood,
          is_live: true,
        },
      ])
      .select("*")
      .single();

    setCreating(false);
    if (!error && data) {
      setTitle("");
      await joinRoom(data as VoiceRoom);
    }
  };

  const toggleMute = async () => {
    vibrateTap(8);
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (activeRoom && userId) {
      await supabase
        .from("voice_room_participants")
        .update({ is_muted: nextMuted })
        .eq("room_id", activeRoom.id)
        .eq("user_id", userId);
    }
  };

  const toggleHand = async () => {
    vibrateTap(8);
    const next = !handRaised;
    setHandRaised(next);
    if (activeRoom && userId) {
      await supabase
        .from("voice_room_participants")
        .update({ hand_raised: next })
        .eq("room_id", activeRoom.id)
        .eq("user_id", userId);
    }
  };

  if (activeRoom) {
    return (
      <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5 border border-purple-400/35">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-400/35 px-2.5 py-0.5 text-[11px] font-bold text-rose-200 mb-2">
              <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
              <span>LIVE VOICE ROOM</span>
            </div>
            <h2 className="text-xl font-black">{activeRoom.title}</h2>
            <p className="text-xs text-white/55 mt-0.5">
              {activeRoom.mood} · {activeRoom.topic}
            </p>
          </div>

          <button
            type="button"
            onClick={leaveRoom}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/20 border border-red-400/35 px-3.5 py-2 text-xs font-bold text-red-200 active:scale-95 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{activeRoom.host_id === userId ? "End Room" : "Leave"}</span>
          </button>
        </div>

        <div className="rounded-2xl bg-black/35 border border-white/10 px-4 py-2.5 text-xs text-purple-200">
          {micStatus}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {participants.map((p) => (
            <div
              key={p.user_id}
              className="rounded-2xl bg-white/5 border border-white/10 p-3 flex flex-col items-center text-center gap-1.5"
            >
              <div className="relative">
                <Avatar src={p.avatar} name={p.username} size="md" />
                <span
                  className={`absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-black/85 border flex items-center justify-center ${
                    p.hand_raised
                      ? "border-amber-400/60 text-amber-300"
                      : p.is_muted
                      ? "border-red-400/50 text-red-300"
                      : "border-emerald-400/60 text-emerald-300"
                  }`}
                >
                  {p.hand_raised ? (
                    <Hand className="h-3 w-3" />
                  ) : p.is_muted ? (
                    <MicOff className="h-3 w-3" />
                  ) : (
                    <Mic className="h-3 w-3 animate-pulse" />
                  )}
                </span>
              </div>
              <span className="text-xs font-semibold truncate w-full">
                {p.username}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={toggleMute}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-bold border active:scale-95 transition cursor-pointer ${
              isMuted
                ? "bg-red-500/20 border-red-400/40 text-red-200"
                : "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
            }`}
          >
            {isMuted ? (
              <>
                <MicOff className="h-4 w-4" />
                <span>Unmute Mic</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" />
                <span>Mic Live</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={toggleHand}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-bold border active:scale-95 transition cursor-pointer ${
              handRaised
                ? "bg-amber-500/25 border-amber-400/45 text-amber-100"
                : "bg-white/10 border-white/15 text-white/80"
            }`}
          >
            <Hand className="h-4 w-4" />
            <span>{handRaised ? "Hand Raised" : "Raise Hand"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-5 space-y-3.5 border border-purple-400/25">
        <h2 className="text-lg font-black flex items-center gap-2">
          <Radio className="h-5 w-5 text-purple-300" />
          <span>Host a Live Voice Room</span>
        </h2>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Room title (e.g. Midnight Lo-Fi & Real Talks)"
          className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400/60"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic..."
            className="rounded-xl bg-black/40 border border-white/15 px-3.5 py-2 text-sm outline-none"
          />
          <select
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-sm outline-none"
          >
            {MOOD_OPTIONS.map((m) => (
              <option key={m} value={m} className="bg-zinc-950">
                {m}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={!title.trim() || creating}
          onClick={hostRoom}
          className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-purple-500 to-pink-500 py-3 rounded-2xl text-sm font-bold shadow-lg active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
        >
          <Mic className="h-4 w-4" />
          <span>{creating ? "Starting Room..." : "Go Live with Audio"}</span>
        </button>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-white/50 px-1">
          Live Audio Rooms Now
        </h3>
        {loading ? (
          <div className="glass-card rounded-2xl p-6 text-center text-sm text-white/50">
            Scanning live voice rooms...
          </div>
        ) : rooms.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 flex flex-col items-center gap-2 text-center text-sm text-white/55">
            <Sparkles className="h-5 w-5 text-purple-300/70" />
            <span>No live rooms open right now — start one above</span>
          </div>
        ) : (
          rooms.map((r) => (
            <div
              key={r.id}
              className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={r.host_avatar} name={r.host_name} size="md" />
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{r.title}</div>
                  <div className="text-xs text-white/55 truncate">
                    {r.host_name} · {r.mood}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => joinRoom(r)}
                className="rounded-xl bg-purple-500 hover:bg-purple-400 px-4 py-2 text-xs font-bold active:scale-95 transition cursor-pointer shrink-0"
              >
                Join Live
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
