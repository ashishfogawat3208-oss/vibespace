"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  Camera,
  Check,
  Clock,
  Globe,
  HeartHandshake,
  Infinity as InfinityIcon,
  Smartphone,
  Sparkles,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { prepareImageForUpload } from "@/lib/imageUpload";
import { vibrateTap } from "@/lib/haptics";
import { useAuth } from "@/components/AuthProvider";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import {
  MOOD_OPTIONS,
  getMoodStyle,
  inferMoodFromText,
  type Mood,
} from "@/lib/moods";
import Avatar from "./Avatar";

const MAX_CHARS = 500;

const DAILY_VIBE_PROMPTS: Array<{ label: string; starter: string; mood: Mood }> = [
  {
    label: "Song on repeat",
    starter: "Track on repeat right now: ",
    mood: "🌙 Midnight Thoughts",
  },
  {
    label: "Today's small win",
    starter: "Small win today: ",
    mood: "🔥 Motivated",
  },
  {
    label: "Peaceful moment",
    starter: "Quiet moment I appreciated today: ",
    mood: "😌 Peaceful",
  },
  {
    label: "Funny realization",
    starter: "Random funny thought: ",
    mood: "😂 Funny",
  },
];

export default function PostComposer() {
  const { user, profile, isNative } = useAuth();
  const [text, setText] = useState("");
  const [mood, setMood] = useState<Mood>("🌙 Midnight Thoughts");
  const [visibility, setVisibility] = useState<
    "public" | "followers" | "close_friends"
  >("public");
  const [ephemeral24h, setEphemeral24h] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [postedBanner, setPostedBanner] = useState(false);

  const displayName =
    profile?.username ||
    user?.user_metadata?.full_name ||
    user?.email ||
    "Share a Vibe";
  const displayAvatar =
    profile?.avatar || user?.user_metadata?.avatar_url || "";

  useEffect(() => {
    if (!image) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(image);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const handleImagePick = (file: File | null) => {
    setError(null);
    if (!file) {
      setImage(null);
      return;
    }

    const looksLikeImage =
      file.type.startsWith("image/") ||
      file.type === "" ||
      /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name);

    if (!looksLikeImage) {
      setError("Please select a valid image file.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError("Image size must be under 20 MB.");
      return;
    }

    setImage(file);
  };

  const handlePost = async () => {
    setError(null);
    if (!user) {
      setError("Please sign in to share a vibe.");
      return;
    }

    if (!text.trim() && !image) {
      setError("Write a thought or attach a photo first.");
      return;
    }

    vibrateTap(12);
    setUploading(true);
    let imageUrl: string | null = null;

    if (image) {
      try {
        const prepared = await prepareImageForUpload(image, 1600);
        const safeName = prepared.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const fileName = `${user.id}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("post-images")
          .upload(fileName, prepared, {
            contentType: prepared.type || "image/jpeg",
            cacheControl: "3600",
          });

        if (uploadError) {
          setError(`Image upload failed: ${uploadError.message}`);
          setUploading(false);
          return;
        }

        const { data } = supabase.storage
          .from("post-images")
          .getPublicUrl(fileName);

        imageUrl = data.publicUrl;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not process image.");
        setUploading(false);
        return;
      }
    }

    const expiresAt = ephemeral24h
      ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      : null;

    const { error: insertError } = await supabase.from("posts").insert([
      {
        text: text.trim(),
        mood,
        visibility,
        expires_at: expiresAt,
        user_id: user.id,
        username: displayName,
        avatar: displayAvatar,
        email: user.email,
        image_url: imageUrl,
        comments: [],
        heart: 0,
        cry: 0,
        fire: 0,
        hug: 0,
        moon: 0,
      },
    ]);

    if (insertError) {
      setError(`Could not publish post: ${insertError.message}`);
      setUploading(false);
      return;
    }

    setText("");
    setImage(null);
    setMood("🌙 Midnight Thoughts");
    setVisibility("public");
    setEphemeral24h(false);
    setUploading(false);
    setPostedBanner(true);
    setTimeout(() => setPostedBanner(false), 2500);
  };

  const activeMoodStyle = getMoodStyle(mood);

  return (
    <div className="glass-card rounded-3xl p-4 sm:p-6 relative overflow-hidden">
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b ${activeMoodStyle.cardGlow} transition-colors duration-300`}
      />

      <div className="relative">
        {/* Studio Header */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={displayAvatar} name={displayName} size="md" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                {displayName}
              </div>
              <div className="text-xs text-white/45">
                Pick a mood & express your moment
              </div>
            </div>
          </div>
          <span
            className={`hidden sm:inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${activeMoodStyle.badge}`}
          >
            {mood}
          </span>
        </div>

        {/* Mood Pills */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-2 mb-2">
          {MOOD_OPTIONS.map((item) => {
            const active = mood === item;
            const style = getMoodStyle(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => setMood(item)}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap border active:scale-95 transition cursor-pointer ${
                  active
                    ? style.activePill
                    : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        {/* Daily Vibe Prompt Starters */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300/80 shrink-0 mr-1">
            Prompts:
          </span>
          {DAILY_VIBE_PROMPTS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                vibrateTap(6);
                setMood(p.mood);
                setText((cur) => (cur.trim() ? cur : p.starter));
              }}
              className="rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/70 hover:text-white whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <textarea
            value={text}
            maxLength={MAX_CHARS}
            onChange={(e) => setText(e.target.value)}
            placeholder="What's on your mind right now?"
            rows={3}
            className="w-full bg-black/35 border border-white/12 rounded-2xl p-4 sm:p-5 text-sm sm:text-base resize-none placeholder:text-white/35 focus:border-sky-400/60 focus:bg-black/50 outline-none transition"
          />
          <span
            className={`absolute bottom-3 right-3.5 text-[11px] tabular-nums ${
              text.length > MAX_CHARS - 50 ? "text-amber-300" : "text-white/35"
            }`}
          >
            {text.length}/{MAX_CHARS}
          </span>
        </div>

        {/* Image Preview */}
        <AnimatePresence>
          {previewUrl && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative mt-4 rounded-2xl overflow-hidden border border-white/15 bg-black/40"
            >
              <img
                src={previewUrl}
                alt="preview"
                className="w-full max-h-72 object-cover"
              />
              <button
                type="button"
                onClick={() => setImage(null)}
                className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500/80 transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs sm:text-sm text-red-200"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Privacy Audience, Vanish Timer & VibeAI */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              vibrateTap(6);
              setVisibility((v) => {
                if (v === "public") return "followers";
                if (v === "followers" && isNative) return "close_friends";
                return "public";
              });
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border active:scale-95 transition cursor-pointer ${
              visibility === "close_friends"
                ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-200"
                : visibility === "followers"
                ? "liquid-pill text-sky-100"
                : "bg-white/5 border-white/10 text-white/65 hover:text-white"
            }`}
          >
            {visibility === "close_friends" ? (
              <>
                <HeartHandshake className="h-3.5 w-3.5" />
                <span>Close Friends</span>
              </>
            ) : visibility === "followers" ? (
              <>
                <Users className="h-3.5 w-3.5" />
                <span>Followers Only</span>
              </>
            ) : (
              <>
                <Globe className="h-3.5 w-3.5" />
                <span>Public Vibe</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              vibrateTap(6);
              setEphemeral24h((e) => !e);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border active:scale-95 transition cursor-pointer ${
              ephemeral24h
                ? "bg-amber-500/20 border-amber-400/45 text-amber-200"
                : "bg-white/5 border-white/10 text-white/65 hover:text-white"
            }`}
          >
            {ephemeral24h ? (
              <>
                <Clock className="h-3.5 w-3.5" />
                <span>Auto-Vanish 24h</span>
              </>
            ) : (
              <>
                <InfinityIcon className="h-3.5 w-3.5" />
                <span>Keep Permanently</span>
              </>
            )}
          </button>

          {isNative ? (
            <button
              type="button"
              disabled={aiBusy}
              onClick={async () => {
                vibrateTap(8);
                setAiBusy(true);
                setError(null);
                try {
                  const res = await fetch("/api/ai", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      task: text.trim() ? "rewrite" : "caption",
                      prompt: text.trim(),
                      mood,
                    }),
                  });
                  const data = await res.json();
                  if (data.results?.[0]) setText(data.results[0]);
                } finally {
                  setAiBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold liquid-pill text-sky-100 hover:bg-white/14 active:scale-95 transition cursor-pointer disabled:opacity-50"
            >
              {aiBusy ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                  <span>Thinking...</span>
                </>
              ) : (
                <>
                  <Bot className="h-3.5 w-3.5" />
                  <span>VibeAI Caption</span>
                </>
              )}
            </button>
          ) : null}

          {isNative ? (
            <button
              type="button"
              disabled={!text.trim()}
              onClick={() => {
                vibrateTap(8);
                setMood(inferMoodFromText(text));
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border border-sky-400/30 bg-sky-500/12 text-sky-200 hover:bg-sky-500/22 active:scale-95 transition cursor-pointer disabled:opacity-45"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Auto Mood</span>
            </button>
          ) : (
            <a
              href={APK_DOWNLOAD_URL}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border border-white/10 bg-white/5 text-white/55 hover:text-sky-200 transition"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Close Friends & VibeAI in App</span>
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-white/10">
          <div className="flex items-center gap-3">
            <input
              id="composer-image"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleImagePick(e.target.files?.[0] || null)}
            />
            <label
              htmlFor="composer-image"
              className="inline-flex items-center gap-2 cursor-pointer rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/10 px-4 py-2.5 text-xs sm:text-sm font-medium active:scale-95 transition"
            >
              <Camera className="h-4 w-4 text-sky-300" />
              <span>{image ? "Change Photo" : "Add Photo"}</span>
            </label>

            <AnimatePresence>
              {postedBanner && (
                <motion.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm text-emerald-300 font-medium"
                >
                  <Check className="h-4 w-4" />
                  <span>Vibe posted!</span>
                  <Link href="/" className="underline text-sky-300 hover:text-sky-200">
                    View Feed
                  </Link>
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            disabled={uploading || (!text.trim() && !image)}
            onClick={handlePost}
            className="liquid-accent-btn hover:opacity-95 active:scale-[0.97] disabled:opacity-45 px-6 py-2.5 sm:py-3 rounded-full text-sm font-bold transition cursor-pointer flex items-center gap-2"
          >
            {uploading ? (
              <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{uploading ? "Posting..." : "Post Vibe"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
