"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  HeartHandshake,
  ImagePlus,
  Plus,
  SendHorizontal,
  Sparkles,
  Trash2,
  Type,
  X,
} from "lucide-react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/components/AuthProvider";
import { springSnappy } from "@/components/MotionPrimitives";
import { vibrateTap } from "@/lib/haptics";
import { prepareImageForUpload } from "@/lib/imageUpload";
import { removeStorageFile } from "@/lib/storage";
import { supabase } from "@/lib/supabase";

type StoryRow = {
  id: number;
  user_id: string;
  media_url: string | null;
  media_type: "text" | "image" | "video";
  caption: string;
  bg_style: string;
  visibility?: "public" | "close_friends";
  created_at: string;
  expires_at: string;
};

type StoryGroup = {
  userId: string;
  username: string;
  avatar: string;
  stories: StoryRow[];
  hasUnseen: boolean;
  hasCloseFriends: boolean;
};

const BG_THEMES = [
  {
    id: "from-slate-900 via-indigo-950 to-sky-900",
    label: "Cobalt",
  },
  {
    id: "from-cyan-700 via-sky-700 to-indigo-800",
    label: "Glacier",
  },
  {
    id: "from-emerald-700 via-teal-800 to-slate-900",
    label: "Aurora",
  },
  {
    id: "from-amber-600 via-orange-700 to-slate-900",
    label: "Solar",
  },
  {
    id: "from-zinc-800 via-slate-900 to-black",
    label: "Obsidian",
  },
];

function formatStoryAgo(iso: string) {
  const sec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return "Just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h`;
}

export default function StoriesBar() {
  const { user, profile, isNative } = useAuth();
  const userId = user?.id || "";

  const [mounted, setMounted] = useState(false);
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [viewerCounts, setViewerCounts] = useState<Map<number, number>>(new Map());
  const [loading, setLoading] = useState(true);

  // Story Creator modal
  const [createOpen, setCreateOpen] = useState(false);
  const [mode, setMode] = useState<"text" | "media">("text");
  const [caption, setCaption] = useState("");
  const [bgStyle, setBgStyle] = useState(BG_THEMES[0].id);
  const [storyVisibility, setStoryVisibility] = useState<"public" | "close_friends">("public");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video">("image");
  const [publishing, setPublishing] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Story Viewer state
  const [activeGroupIndex, setActiveGroupIndex] = useState<number | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replySent, setReplySent] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadStories = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    try {
      const nowIso = new Date().toISOString();
      const { data: storyRows } = await supabase
        .from("stories")
        .select("*")
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: true });

      const rows = (storyRows as StoryRow[]) || [];
      if (!rows.length) {
        setGroups([]);
        return;
      }

      const storyIds = rows.map((r) => r.id);
      const authorIds = Array.from(new Set(rows.map((r) => r.user_id)));

      const [{ data: profiles }, { data: views }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, avatar")
          .in("id", authorIds),
        supabase
          .from("story_views")
          .select("story_id, viewer_id")
          .in("story_id", storyIds),
      ]);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
      const myViewedSet = new Set(
        (views || []).filter((v) => v.viewer_id === userId).map((v) => v.story_id)
      );

      const countMap = new Map<number, number>();
      for (const v of views || []) {
        if (v.viewer_id !== userId) {
          countMap.set(v.story_id, (countMap.get(v.story_id) || 0) + 1);
        }
      }
      setViewerCounts(countMap);

      const grouped = new Map<string, StoryGroup>();
      for (const row of rows) {
        const prof = profileMap.get(row.user_id);
        const existing = grouped.get(row.user_id);
        const unseen = row.user_id !== userId && !myViewedSet.has(row.id);
        const isCf = row.visibility === "close_friends";

        if (existing) {
          existing.stories.push(row);
          if (unseen) existing.hasUnseen = true;
          if (isCf) existing.hasCloseFriends = true;
        } else {
          grouped.set(row.user_id, {
            userId: row.user_id,
            username:
              row.user_id === userId
                ? "Your Story"
                : prof?.username || "Vibe Member",
            avatar: prof?.avatar || "",
            stories: [row],
            hasUnseen: unseen,
            hasCloseFriends: isCf,
          });
        }
      }

      const list = Array.from(grouped.values()).sort((a, b) => {
        if (a.userId === userId) return -1;
        if (b.userId === userId) return 1;
        if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
        return 0;
      });

      setGroups(list);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadStories();

    const scheduleReload = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        loadStories();
      }, 400);
    };

    const channel = supabase
      .channel("stories-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stories" },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [loadStories]);

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreview(null);
      return;
    }
    const url = URL.createObjectURL(mediaFile);
    setMediaPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaFile]);

  const activeGroup =
    activeGroupIndex !== null ? groups[activeGroupIndex] || null : null;
  const activeStory = activeGroup?.stories[activeSlideIndex] || null;

  // Lock background page scroll cleanly while Story Studio or Story Viewer is open
  useEffect(() => {
    const isOverlayOpen = createOpen || Boolean(activeGroup && activeStory);
    if (!isOverlayOpen) return;

    const prevDocOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      document.documentElement.style.overflow = prevDocOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [activeGroup, activeStory, createOpen]);

  // Record view when viewing someone else's story
  useEffect(() => {
    if (!activeStory || !userId || activeStory.user_id === userId) return;
    supabase
      .from("story_views")
      .upsert(
        { story_id: activeStory.id, viewer_id: userId },
        { onConflict: "story_id,viewer_id" }
      )
      .then(() => {});
  }, [activeStory, userId]);

  const goNextSlide = useCallback(() => {
    if (activeGroupIndex === null || !activeGroup) return;
    if (activeSlideIndex < activeGroup.stories.length - 1) {
      setActiveSlideIndex((i) => i + 1);
    } else if (activeGroupIndex < groups.length - 1) {
      setActiveGroupIndex((g) => (g !== null ? g + 1 : null));
      setActiveSlideIndex(0);
    } else {
      setActiveGroupIndex(null);
      loadStories();
    }
  }, [activeGroup, activeGroupIndex, activeSlideIndex, groups.length, loadStories]);

  const goPrevSlide = useCallback(() => {
    if (activeGroupIndex === null) return;
    if (activeSlideIndex > 0) {
      setActiveSlideIndex((i) => i - 1);
    } else if (activeGroupIndex > 0) {
      const prevGroup = groups[activeGroupIndex - 1];
      setActiveGroupIndex((g) => (g !== null ? g - 1 : null));
      setActiveSlideIndex(Math.max(0, (prevGroup?.stories.length || 1) - 1));
    }
  }, [activeGroupIndex, activeSlideIndex, groups]);

  // Escape & arrow navigation for Website / desktop
  useEffect(() => {
    if (!createOpen && !activeStory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCreateOpen(false);
        setActiveGroupIndex(null);
      } else if (activeStory && e.key === "ArrowRight") {
        goNextSlide();
      } else if (activeStory && e.key === "ArrowLeft") {
        goPrevSlide();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeStory, createOpen, goNextSlide, goPrevSlide]);

  // Auto-advance text/image stories every 5s
  useEffect(() => {
    if (!activeStory || paused || activeStory.media_type === "video") return;
    const t = setTimeout(goNextSlide, 5000);
    return () => clearTimeout(t);
  }, [activeStory, goNextSlide, paused]);

  const handlePickMedia = (file: File | null) => {
    setCreateError(null);
    if (!file) {
      setMediaFile(null);
      return;
    }

    const isVid =
      file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name);
    if (isVid) {
      if (file.size > 35 * 1024 * 1024) {
        setCreateError("Story video must be under 35 MB.");
        return;
      }
      setMediaKind("video");
      setMediaFile(file);
      setMode("media");
    } else {
      setMediaKind("image");
      setMediaFile(file);
      setMode("media");
    }
  };

  const publishStory = async () => {
    if (!userId || publishing) return;
    setCreateError(null);

    if (mode === "text" && !caption.trim()) {
      setCreateError("Write a status update first.");
      return;
    }
    if (mode === "media" && !mediaFile) {
      setCreateError("Choose a photo or video to share.");
      return;
    }

    vibrateTap(12);
    setPublishing(true);

    try {
      let mediaUrl: string | null = null;
      let finalType: "text" | "image" | "video" = "text";

      if (mode === "media" && mediaFile) {
        if (mediaKind === "image") {
          const prepared = await prepareImageForUpload(mediaFile, 1440);
          const safeName = prepared.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const path = `${userId}/story-${Date.now()}-${safeName}`;
          const { error: upErr } = await supabase.storage
            .from("post-images")
            .upload(path, prepared, {
              contentType: prepared.type || "image/jpeg",
              cacheControl: "3600",
            });
          if (upErr) throw new Error(upErr.message);
          mediaUrl = supabase.storage.from("post-images").getPublicUrl(path).data
            .publicUrl;
          finalType = "image";
        } else {
          const safeName = mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const path = `${userId}/story-vid-${Date.now()}-${safeName}`;
          const { error: upErr } = await supabase.storage
            .from("chat-media")
            .upload(path, mediaFile, {
              contentType: mediaFile.type || "video/mp4",
              cacheControl: "3600",
            });
          if (upErr) throw new Error(upErr.message);
          mediaUrl = supabase.storage.from("chat-media").getPublicUrl(path).data
            .publicUrl;
          finalType = "video";
        }
      }

      const { error } = await supabase.from("stories").insert([
        {
          user_id: userId,
          media_url: mediaUrl,
          media_type: finalType,
          caption: caption.trim(),
          bg_style: bgStyle,
          visibility: storyVisibility,
        },
      ]);

      if (error) throw new Error(error.message);

      setCaption("");
      setMediaFile(null);
      setStoryVisibility("public");
      setCreateOpen(false);
      await loadStories();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Could not share story."
      );
    } finally {
      setPublishing(false);
    }
  };

  const deleteActiveStory = async () => {
    if (!activeStory || activeStory.user_id !== userId) return;
    vibrateTap(12);
    const bucket = activeStory.media_type === "video" ? "chat-media" : "post-images";
    await supabase.from("stories").delete().eq("id", activeStory.id).eq("user_id", userId);
    await removeStorageFile(activeStory.media_url, bucket);
    setActiveGroupIndex(null);
    loadStories();
  };

  const sendStoryReply = async () => {
    if (!userId || !activeStory || !replyText.trim()) return;
    vibrateTap(10);
    const label = activeStory.caption
      ? `Replied to your story ("${activeStory.caption.slice(0, 40)}"): ${replyText.trim()}`
      : `Replied to your story: ${replyText.trim()}`;

    await supabase.from("messages").insert([
      {
        sender_id: userId,
        receiver_id: activeStory.user_id,
        message: label,
        seen: false,
        edited: false,
        deleted: false,
      },
    ]);

    setReplyText("");
    setReplySent(true);
    setTimeout(() => setReplySent(false), 1600);
  };

  const myGroupIndex = useMemo(
    () => groups.findIndex((g) => g.userId === userId),
    [groups, userId]
  );

  const myAvatar = profile?.avatar || user?.user_metadata?.avatar_url || "";
  const myName = profile?.username || user?.user_metadata?.full_name || "You";

  if (!userId) return null;

  const portalContent = (
    <>
      {/* Full-Screen Add Story Creator Modal */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCreateOpen(false)}
            className="fixed inset-0 z-[9999] bg-[#04070e]/97 sm:backdrop-blur-2xl flex items-center justify-center p-0 sm:p-5 overflow-hidden"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass w-full h-full sm:h-auto sm:max-h-[92dvh] sm:max-w-md sm:rounded-[32px] overflow-y-auto flex flex-col justify-between border-0 sm:border sm:border-white/15 shadow-2xl"
            >
              <div>
                <div className="px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-4 border-b border-white/10 flex items-center justify-between">
                  <h2 className="text-lg font-black flex items-center gap-2 text-white">
                    <Sparkles className="h-5 w-5 text-sky-300" />
                    <span>Share a 24h Story</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    aria-label="Close"
                    className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/[0.06] border border-white/10 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        vibrateTap(6);
                        setMode("text");
                        setMediaFile(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        mode === "text"
                          ? "liquid-accent-btn text-white"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      <Type className="h-3.5 w-3.5" />
                      <span>Status Text</span>
                    </button>
                    <label
                      className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-center transition cursor-pointer ${
                        mode === "media"
                          ? "liquid-accent-btn text-white"
                          : "bg-white/[0.05] hover:bg-white/10 text-white/85"
                      }`}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Photo / Video</span>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={(e) => {
                          handlePickMedia(e.target.files?.[0] || null);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>

                  {mode === "text" ? (
                    <>
                      <div
                        className={`rounded-3xl bg-gradient-to-br ${bgStyle} border border-white/15 p-6 min-h-[240px] sm:min-h-[210px] flex items-center justify-center shadow-inner`}
                      >
                        <textarea
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          maxLength={220}
                          placeholder="Type what's on your mind for the next 24h..."
                          rows={4}
                          className="w-full bg-transparent text-center text-lg sm:text-xl font-bold text-white placeholder:text-white/60 resize-none outline-none"
                        />
                      </div>
                      <div className="flex items-center justify-center gap-2.5">
                        {BG_THEMES.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setBgStyle(t.id)}
                            aria-label={t.label}
                            className={`h-8 w-8 rounded-full bg-gradient-to-br ${t.id} border-2 cursor-pointer transition ${
                              bgStyle === t.id
                                ? "border-sky-300 scale-110 shadow-lg shadow-sky-500/25"
                                : "border-white/15 opacity-75"
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      {mediaPreview && mediaKind === "image" && (
                        <img
                          src={mediaPreview}
                          alt="Story preview"
                          className="w-full max-h-[45dvh] rounded-2xl object-cover border border-white/15"
                        />
                      )}
                      {mediaPreview && mediaKind === "video" && (
                        <video
                          src={mediaPreview}
                          controls
                          playsInline
                          className="w-full max-h-[45dvh] rounded-2xl bg-black border border-white/15"
                        />
                      )}
                      <input
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        maxLength={140}
                        placeholder="Add a caption (optional)..."
                        className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-sky-400/60"
                      />
                    </div>
                  )}

                  {isNative && (
                    <div className="flex items-center justify-between rounded-2xl bg-white/[0.05] border border-white/12 px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-white/80">
                        Audience
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          vibrateTap(6);
                          setStoryVisibility((v) =>
                            v === "public" ? "close_friends" : "public"
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold border cursor-pointer transition ${
                          storyVisibility === "close_friends"
                            ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                            : "liquid-pill text-white/90"
                        }`}
                      >
                        {storyVisibility === "close_friends" ? (
                          <>
                            <HeartHandshake className="h-3.5 w-3.5" />
                            <span>Close Friends</span>
                          </>
                        ) : (
                          <>
                            <Globe className="h-3.5 w-3.5" />
                            <span>Everyone</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {createError && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      {createError}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] border-t border-white/10">
                <button
                  type="button"
                  disabled={publishing}
                  onClick={publishStory}
                  className="w-full liquid-accent-btn py-3.5 rounded-2xl font-bold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{publishing ? "Posting Story..." : "Share to Your Story"}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Story Viewer (Mobile/APK + Website Desktop Theater) */}
      <AnimatePresence>
        {activeGroup && activeStory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setActiveGroupIndex(null);
              loadStories();
            }}
            className="fixed inset-0 z-[9999] bg-[#03050a]/98 sm:backdrop-blur-2xl flex items-center justify-center p-0 sm:p-6 overflow-hidden"
          >
            {/* Desktop Previous Group / Slide button */}
            <button
              type="button"
              aria-label="Previous story"
              onClick={(e) => {
                e.stopPropagation();
                goPrevSlide();
              }}
              className="hidden sm:flex mr-4 h-11 w-11 rounded-full liquid-glass items-center justify-center text-white/85 hover:text-white active:scale-95 transition cursor-pointer shrink-0"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <motion.div
              initial={{ scale: 0.97, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerCancel={() => setPaused(false)}
              className="relative w-full h-full sm:h-[90dvh] sm:max-w-[440px] sm:rounded-[32px] overflow-hidden bg-[#060913] sm:border sm:border-white/15 shadow-2xl flex flex-col justify-between select-none"
            >
              {/* Progress Bars + Header */}
              <div className="relative z-20 px-3.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] space-y-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent pb-4">
                <div className="flex gap-1.5">
                  {activeGroup.stories.map((st, idx) => (
                    <div
                      key={st.id}
                      className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden"
                    >
                      <div
                        className={`h-full bg-sky-300 rounded-full transition-all ${
                          idx < activeSlideIndex
                            ? "w-full"
                            : idx === activeSlideIndex
                            ? "w-full duration-[5000ms] ease-linear"
                            : "w-0"
                        }`}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Link
                    href={`/user/${activeGroup.userId}`}
                    onClick={() => setActiveGroupIndex(null)}
                    className="flex items-center gap-2.5 min-w-0"
                  >
                    <Avatar
                      src={
                        activeGroup.userId === userId
                          ? myAvatar
                          : activeGroup.avatar
                      }
                      name={
                        activeGroup.userId === userId
                          ? myName
                          : activeGroup.username
                      }
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {activeGroup.userId === userId
                          ? "Your Story"
                          : activeGroup.username}
                      </div>
                      <div className="text-[11px] text-white/65">
                        {formatStoryAgo(activeStory.created_at)} ago
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2">
                    {activeStory.user_id === userId && (
                      <>
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/55 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/85">
                          <Eye className="h-3 w-3 text-sky-300" />
                          <span>{viewerCounts.get(activeStory.id) || 0}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteActiveStory();
                          }}
                          className="h-8 w-8 rounded-full bg-red-500/25 border border-red-400/35 text-red-200 flex items-center justify-center cursor-pointer"
                          aria-label="Delete story"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveGroupIndex(null);
                        loadStories();
                      }}
                      className="h-8 w-8 rounded-full bg-white/15 border border-white/20 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Close story"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Story Body + Left/Right Tap Areas */}
              <div className="absolute inset-0 flex items-center justify-center">
                {activeStory.media_type === "image" && activeStory.media_url ? (
                  <img
                    src={activeStory.media_url}
                    alt="Story"
                    className="w-full h-full object-cover"
                  />
                ) : activeStory.media_type === "video" && activeStory.media_url ? (
                  <video
                    src={activeStory.media_url}
                    autoPlay
                    playsInline
                    onEnded={goNextSlide}
                    className="w-full h-full object-cover bg-black"
                  />
                ) : (
                  <div
                    className={`w-full h-full bg-gradient-to-br ${activeStory.bg_style} flex items-center justify-center p-8 text-center`}
                  >
                    <p className="text-2xl sm:text-3xl font-black text-white leading-snug drop-shadow">
                      {activeStory.caption}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  aria-label="Previous story"
                  onClick={goPrevSlide}
                  className="absolute inset-y-20 left-0 w-1/3 z-10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Next story"
                  onClick={goNextSlide}
                  className="absolute inset-y-20 right-0 w-2/3 z-10 cursor-pointer"
                />
              </div>

              {/* Caption + Reply Bar */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-20 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-6 bg-gradient-to-t from-black/85 via-black/45 to-transparent space-y-3"
              >
                {activeStory.media_type !== "text" && activeStory.caption && (
                  <p className="text-sm sm:text-base text-white text-center font-medium drop-shadow">
                    {activeStory.caption}
                  </p>
                )}

                {activeStory.user_id !== userId && (
                  <div className="flex items-center gap-2">
                    <input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onFocus={() => setPaused(true)}
                      onBlur={() => setPaused(false)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") sendStoryReply();
                      }}
                      placeholder={
                        replySent
                          ? "Reply sent to DMs!"
                          : `Reply to ${activeGroup.username}...`
                      }
                      className="flex-1 rounded-full bg-black/55 border border-white/25 px-4 py-2.5 text-sm text-white placeholder:text-white/60 outline-none focus:border-sky-400/60"
                    />
                    <button
                      type="button"
                      onClick={sendStoryReply}
                      aria-label="Send story reply"
                      className="h-10 w-10 rounded-full liquid-accent-btn flex items-center justify-center text-white active:scale-95 transition cursor-pointer shrink-0"
                    >
                      <SendHorizontal className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>

            {/* Desktop Next Group / Slide button */}
            <button
              type="button"
              aria-label="Next story"
              onClick={(e) => {
                e.stopPropagation();
                goNextSlide();
              }}
              className="hidden sm:flex ml-4 h-11 w-11 rounded-full liquid-glass items-center justify-center text-white/85 hover:text-white active:scale-95 transition cursor-pointer shrink-0"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  return (
    <>
      <div className="glass-card rounded-3xl px-3.5 py-3 mb-5">
        <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar">
          {/* Your Story / Add Story */}
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  vibrateTap(8);
                  if (myGroupIndex >= 0) {
                    setActiveGroupIndex(myGroupIndex);
                    setActiveSlideIndex(0);
                  } else {
                    setCreateOpen(true);
                  }
                }}
                className={`p-[2.5px] rounded-full cursor-pointer active:scale-95 transition ${
                  myGroupIndex >= 0
                    ? "bg-gradient-to-tr from-sky-400 via-indigo-400 to-cyan-300"
                    : "bg-white/15"
                }`}
              >
                <div className="rounded-full p-[2px] bg-[#070a13]">
                  <Avatar src={myAvatar} name={myName} size="lg" />
                </div>
              </button>

              <button
                type="button"
                aria-label="Add story"
                onClick={() => {
                  vibrateTap(8);
                  setCreateOpen(true);
                }}
                className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full liquid-accent-btn border-2 border-[#070a13] flex items-center justify-center text-white cursor-pointer active:scale-90 transition"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.75} />
              </button>
            </div>
            <span className="text-[11px] text-white/75 font-medium max-w-[64px] truncate">
              {myGroupIndex >= 0 ? "Your Story" : "Add Story"}
            </span>
          </div>

          {loading ? (
            [1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 shrink-0 animate-pulse">
                <div className="h-[62px] w-[62px] rounded-full bg-white/10" />
                <div className="h-2.5 w-11 rounded bg-white/10" />
              </div>
            ))
          ) : (
            groups
              .filter((g) => g.userId !== userId)
              .map((g) => {
                const groupIndex = groups.findIndex((item) => item.userId === g.userId);
                return (
                  <button
                    key={g.userId}
                    type="button"
                    onClick={() => {
                      vibrateTap(8);
                      setActiveGroupIndex(groupIndex);
                      setActiveSlideIndex(0);
                    }}
                    className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition"
                  >
                    <div
                      className={`p-[2.5px] rounded-full ${
                        g.hasUnseen
                          ? g.hasCloseFriends
                            ? "bg-gradient-to-tr from-emerald-400 via-teal-400 to-green-500"
                            : "bg-gradient-to-tr from-sky-400 via-indigo-400 to-cyan-300"
                          : "bg-white/20"
                      }`}
                    >
                      <div className="rounded-full p-[2px] bg-[#070a13]">
                        <Avatar src={g.avatar} name={g.username} size="lg" />
                      </div>
                    </div>
                    <span className="text-[11px] text-white/80 font-medium max-w-[66px] truncate">
                      {g.username}
                    </span>
                  </button>
                );
              })
          )}
        </div>
      </div>

      {mounted && typeof document !== "undefined"
        ? createPortal(portalContent, document.body)
        : null}
    </>
  );
}
