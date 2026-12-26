"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ban,
  Camera,
  Check,
  EyeOff,
  Ghost,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { APK_DOWNLOAD_URL } from "@/components/AppOnlyGate";
import {
  PRIVACY_AUTOLOCK_KEY,
  PRIVACY_CURTAIN_KEY,
  PRIVACY_PIN_ATTEMPTS_KEY,
  PRIVACY_PIN_KEY,
  PRIVACY_SEC_ANSWER_KEY,
  PRIVACY_SEC_QUESTION_KEY,
  SECURITY_QUESTIONS,
  hashSecurityAnswer,
  setNativePrivacyCurtain,
} from "@/lib/privacySecurity";
import { APP_VERSION_LABEL } from "@/lib/appVersion";
import { vibrateError, vibrateSuccess, vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import { removeStorageFile } from "@/lib/storage";
import { prepareImageForUpload } from "@/lib/imageUpload";
import {
  createNotification,
  getCurrentActorName,
  type NotificationPrefs,
} from "@/lib/notifications";
import { computeVibeMatch } from "@/lib/recommendation";
import AuthGate from "@/components/AuthGate";
import Navbar from "@/components/Navbar";
import Avatar from "@/components/Avatar";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  springSnappy,
} from "@/components/MotionPrimitives";

type Profile = {
  id: string;
  username: string;
  avatar: string;
  bio: string;
  cover_url?: string | null;
  is_private?: boolean;
  hide_activity?: boolean;
  notification_prefs?: NotificationPrefs;
};

type Post = {
  id: number;
  user_id: string;
  text: string;
  mood?: string;
  image_url: string | null;
  post_reactions?: Array<{ user_id: string; reaction: string }>;
  post_comments?: Array<{ id: number }>;
};

export default function UserPage() {
  return (
    <AuthGate
      icon="👤"
      title="Sign in to view profiles"
      description="User profiles, followers, and posts are only visible after signing in with Google."
    >
      <UserProfileContent />
    </AuthGate>
  );
}

function UserProfileContent() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const {
    user: authUser,
    profile: cachedAuthProfile,
    authReady,
    isNative,
    refreshProfile,
  } = useAuth();

  const isOwnCached = Boolean(authUser?.id && authUser.id === id && cachedAuthProfile);

  const [profile, setProfile] = useState<Profile | null>(() =>
    isOwnCached && cachedAuthProfile
      ? {
          id: cachedAuthProfile.id,
          username: cachedAuthProfile.username,
          avatar: cachedAuthProfile.avatar,
          bio: cachedAuthProfile.bio || "",
          cover_url: cachedAuthProfile.cover_url || null,
        }
      : null
  );
  const [loading, setLoading] = useState(!isOwnCached);
  const [posts, setPosts] = useState<Post[]>([]);

  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);

  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(
    Boolean(authUser?.id && authUser.id === id)
  );
  const [currentUserId, setCurrentUserId] = useState(authUser?.id || "");

  const [usernameDraft, setUsernameDraft] = useState(
    isOwnCached && cachedAuthProfile ? cachedAuthProfile.username : ""
  );
  const [bioDraft, setBioDraft] = useState(
    isOwnCached && cachedAuthProfile ? cachedAuthProfile.bio || "" : ""
  );
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [aiBioBusy, setAiBioBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [previewPost, setPreviewPost] = useState<Post | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<number | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [hasPinLock, setHasPinLock] = useState(false);
  const [autoLock, setAutoLock] = useState(false);
  const [privacyCurtain, setPrivacyCurtain] = useState(false);
  const [hasSecurityQuestion, setHasSecurityQuestion] = useState(false);
  const [secQuestionDraft, setSecQuestionDraft] = useState<string>(SECURITY_QUESTIONS[0]);
  const [secAnswerDraft, setSecAnswerDraft] = useState("");
  const [anonQuestion, setAnonQuestion] = useState("");
  const [sendingAnon, setSendingAnon] = useState(false);
  const [publicQa, setPublicQa] = useState<
    Array<{ id: number; question: string; answer: string }>
  >([]);
  const [vibeMatch, setVibeMatch] = useState<{
    percent: number;
    sharedMood: string | null;
    label: string;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setHasPinLock(Boolean(localStorage.getItem(PRIVACY_PIN_KEY)));
        setAutoLock(localStorage.getItem(PRIVACY_AUTOLOCK_KEY) === "1");
        setPrivacyCurtain(localStorage.getItem(PRIVACY_CURTAIN_KEY) === "1");
        setHasSecurityQuestion(
          Boolean(
            localStorage.getItem(PRIVACY_SEC_QUESTION_KEY) &&
              localStorage.getItem(PRIVACY_SEC_ANSWER_KEY)
          )
        );
      } catch {
        // Ignore storage error
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const showStatus = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 2600);
  };

  const loadUser = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    if (!authReady) return;

    try {
      const user = authUser;

      setCurrentUserId(user?.id || "");
      setIsOwnProfile(user?.id === id);

      const [
        { data: profileData },
        { data: userPosts },
        { count: followersCount },
        { count: followingCount },
        { data: qaRows },
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", id).single(),
        supabase
          .from("posts")
          .select("*, post_reactions(user_id, reaction), post_comments(id)")
          .eq("user_id", id)
          .order("id", { ascending: false }),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("following_id", id),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", id),
        supabase
          .from("anonymous_questions")
          .select("id, question, answer")
          .eq("receiver_id", id)
          .eq("is_public", true)
          .not("answer", "is", null)
          .order("answered_at", { ascending: false })
          .limit(6),
      ]);

      setPublicQa(
        (qaRows as Array<{ id: number; question: string; answer: string }>) || []
      );

      if (profileData) {
        setProfile(profileData);
        setUsernameDraft(profileData.username || "");
        setBioDraft(profileData.bio || "");
      } else {
        setProfile(null);
      }

      setPosts((userPosts as Post[]) || []);
      setFollowers(followersCount || 0);
      setFollowing(followingCount || 0);

      if (user && user.id !== id) {
        const [{ data: followRow }, { data: blockRow }, { data: myPosts }] = await Promise.all([
          supabase
            .from("follows")
            .select("id")
            .eq("follower_id", user.id)
            .eq("following_id", id)
            .single(),
          supabase
            .from("blocked_users")
            .select("id")
            .eq("blocker_id", user.id)
            .eq("blocked_id", id)
            .single(),
          supabase
            .from("posts")
            .select("mood, text")
            .eq("user_id", user.id)
            .order("id", { ascending: false })
            .limit(20),
        ]);

        setIsFollowing(!!followRow);
        setIsBlocked(!!blockRow);
        setVibeMatch(
          computeVibeMatch(
            (myPosts as Array<{ mood?: string; text?: string }>) || [],
            (userPosts as Post[]) || []
          )
        );
      } else {
        setVibeMatch(null);
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, authUser, id]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const follow = async () => {
    vibrateTap(12);
    setFollowBusy(true);
    const user = authUser;

    if (!user || !profile) {
      setFollowBusy(false);
      return;
    }

    await supabase.from("follows").insert([
      {
        follower_id: user.id,
        following_id: id,
      },
    ]);

    const actorName = await getCurrentActorName(user.id);
    await createNotification({
      senderId: user.id,
      receiverId: id,
      type: "follow",
      text: `${actorName} started following you 👤`,
    });

    await loadUser();
    setFollowBusy(false);
  };

  const unfollow = async () => {
    vibrateTap(10);
    setFollowBusy(true);
    const user = authUser;

    if (!user) {
      setFollowBusy(false);
      return;
    }

    await supabase
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("following_id", id);

    await loadUser();
    setFollowBusy(false);
  };

  const uploadProfileImage = async (
    file: File | null,
    kind: "avatar" | "cover"
  ) => {
    if (!file || !profile || !isOwnProfile || !currentUserId) return;
    setProfileError(null);
    vibrateTap(8);

    if (kind === "avatar") setUploadingAvatar(true);
    else setUploadingCover(true);

    try {
      const preparedFile = await prepareImageForUpload(
        file,
        kind === "avatar" ? 900 : 1600
      );

      if (preparedFile.size > 9.5 * 1024 * 1024) {
        throw new Error("Image must be under 9.5 MB.");
      }

      const safeName = preparedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${currentUserId}/${kind}-${Date.now()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("post-images")
        .upload(path, preparedFile, {
          contentType: preparedFile.type || "image/jpeg",
          cacheControl: "3600",
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("post-images").getPublicUrl(path);

      if (kind === "avatar") {
        const prevAvatar = profile.avatar;
        const { error: dbErr } = await supabase
          .from("profiles")
          .update({ avatar: publicUrl })
          .eq("id", profile.id)
          .select("id")
          .single();

        if (dbErr) {
          throw new Error(dbErr.message);
        }

        setProfile((prev) => (prev ? { ...prev, avatar: publicUrl } : prev));
        showStatus("✓ Profile picture updated");

        await Promise.allSettled([
          supabase
            .from("posts")
            .update({ avatar: publicUrl })
            .eq("user_id", profile.id),
          removeStorageFile(prevAvatar, "post-images"),
          refreshProfile(),
        ]);
      } else {
        const prevCover = profile.cover_url;
        const { error: dbErr } = await supabase
          .from("profiles")
          .update({ cover_url: publicUrl })
          .eq("id", profile.id)
          .select("id")
          .single();

        if (dbErr) {
          throw new Error(dbErr.message);
        }

        setProfile((prev) => (prev ? { ...prev, cover_url: publicUrl } : prev));
        showStatus("✓ Cover photo updated");

        await Promise.allSettled([
          removeStorageFile(prevCover, "post-images"),
          refreshProfile(),
        ]);
      }
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Could not upload image."
      );
    } finally {
      if (kind === "avatar") setUploadingAvatar(false);
      else setUploadingCover(false);
    }
  };

  const saveProfileDetails = async () => {
    if (!profile) return;
    setProfileError(null);
    const trimmedName = usernameDraft.trim();
    if (!trimmedName) {
      setProfileError("Username cannot be empty.");
      return;
    }

    setSavingProfile(true);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        username: trimmedName,
        bio: bioDraft.trim(),
      })
      .eq("id", profile.id);

    if (updateError) {
      setProfileError(updateError.message);
      setSavingProfile(false);
      return;
    }

    await supabase
      .from("posts")
      .update({ username: trimmedName })
      .eq("user_id", profile.id);

    setProfile({
      ...profile,
      username: trimmedName,
      bio: bioDraft.trim(),
    });
    await refreshProfile();
    setSavingProfile(false);
    setEditingProfile(false);
    showStatus("✓ Profile updated");
  };

  const togglePrivacyFlag = async (field: "is_private" | "hide_activity") => {
    if (!profile || !isOwnProfile || savingPrivacy) return;
    vibrateTap(10);
    const nextVal = !profile[field];
    setSavingPrivacy(true);
    const { error } = await supabase
      .from("profiles")
      .update({ [field]: nextVal })
      .eq("id", profile.id);

    if (!error) {
      vibrateSuccess();
      setProfile({ ...profile, [field]: nextVal });
      await refreshProfile();
      showStatus("Privacy updated");
    }
    setSavingPrivacy(false);
  };

  const togglePrivacyPref = async (
    key: "hide_read_receipts" | "hide_stats"
  ) => {
    if (!profile || !isOwnProfile || savingPrivacy) return;
    vibrateTap(10);
    const cur = (profile.notification_prefs || {}) as NotificationPrefs;
    const nextPrefs: NotificationPrefs = { ...cur, [key]: !cur[key] };
    setSavingPrivacy(true);
    const { error } = await supabase
      .from("profiles")
      .update({ notification_prefs: nextPrefs })
      .eq("id", profile.id);

    if (!error) {
      vibrateSuccess();
      setProfile({ ...profile, notification_prefs: nextPrefs });
      await refreshProfile();
      showStatus("Privacy updated");
    }
    setSavingPrivacy(false);
  };

  const togglePrivacyCurtain = () => {
    const next = !privacyCurtain;
    setPrivacyCurtain(next);
    vibrateTap(10);
    try {
      localStorage.setItem(PRIVACY_CURTAIN_KEY, next ? "1" : "0");
    } catch {}
    setNativePrivacyCurtain(next);
    showStatus(next ? "App Switcher Curtain enabled" : "App Switcher Curtain off");
  };

  const toggleBlockUser = async () => {
    if (!authUser || isOwnProfile || blockBusy) return;
    vibrateTap(12);
    setBlockBusy(true);

    if (isBlocked) {
      await supabase
        .from("blocked_users")
        .delete()
        .eq("blocker_id", authUser.id)
        .eq("blocked_id", id);
      setIsBlocked(false);
      showStatus("✓ User unblocked");
    } else {
      await supabase
        .from("blocked_users")
        .insert([{ blocker_id: authUser.id, blocked_id: id }]);
      setIsBlocked(true);
      setIsFollowing(false);
      showStatus("🚫 User blocked");
    }
    setBlockBusy(false);
  };

  const savePinLock = async () => {
    if (!/^\d{4}$/.test(pinInput)) {
      vibrateError();
      setProfileError("PIN must be exactly 4 digits.");
      return;
    }
    if (!secAnswerDraft.trim() || secAnswerDraft.trim().length < 2) {
      vibrateError();
      setProfileError("Please add an answer to your recovery security question.");
      return;
    }
    try {
      const answerHash = await hashSecurityAnswer(secAnswerDraft);
      localStorage.setItem(PRIVACY_PIN_KEY, pinInput);
      localStorage.setItem(PRIVACY_SEC_QUESTION_KEY, secQuestionDraft);
      localStorage.setItem(PRIVACY_SEC_ANSWER_KEY, answerHash);
      localStorage.setItem(PRIVACY_PIN_ATTEMPTS_KEY, "0");
      setHasPinLock(true);
      setHasSecurityQuestion(true);
      setPinInput("");
      setSecAnswerDraft("");
      setProfileError(null);
      vibrateSuccess();
      showStatus("App Lock & security question saved");
    } catch {
      vibrateError();
      setProfileError("Could not save PIN on this device.");
    }
  };

  const saveSecurityQuestionOnly = async () => {
    if (!secAnswerDraft.trim() || secAnswerDraft.trim().length < 2) {
      vibrateError();
      setProfileError("Please enter a valid security answer.");
      return;
    }
    try {
      const answerHash = await hashSecurityAnswer(secAnswerDraft);
      localStorage.setItem(PRIVACY_SEC_QUESTION_KEY, secQuestionDraft);
      localStorage.setItem(PRIVACY_SEC_ANSWER_KEY, answerHash);
      setHasSecurityQuestion(true);
      setSecAnswerDraft("");
      setProfileError(null);
      vibrateSuccess();
      showStatus("Security question saved");
    } catch {
      vibrateError();
      setProfileError("Could not save security question.");
    }
  };

  const clearPinLock = () => {
    try {
      localStorage.removeItem(PRIVACY_PIN_KEY);
      localStorage.removeItem(PRIVACY_AUTOLOCK_KEY);
      localStorage.removeItem(PRIVACY_SEC_QUESTION_KEY);
      localStorage.removeItem(PRIVACY_SEC_ANSWER_KEY);
      localStorage.setItem(PRIVACY_PIN_ATTEMPTS_KEY, "0");
      setHasPinLock(false);
      setHasSecurityQuestion(false);
      setAutoLock(false);
      vibrateTap(8);
      showStatus("App Lock removed");
    } catch {
      // Ignore storage error
    }
  };

  const toggleAutoLock = () => {
    const next = !autoLock;
    setAutoLock(next);
    vibrateTap(10);
    try {
      localStorage.setItem(PRIVACY_AUTOLOCK_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  };

  const sendAnonymousQuestion = async () => {
    if (!authUser || isOwnProfile || !anonQuestion.trim() || sendingAnon) return;
    vibrateTap(12);
    setSendingAnon(true);

    const { error } = await supabase.from("anonymous_questions").insert([
      {
        receiver_id: id,
        sender_id: authUser.id,
        question: anonQuestion.trim(),
      },
    ]);

    if (!error) {
      await createNotification({
        senderId: authUser.id,
        receiverId: id,
        type: "question",
        text: "Someone sent you an anonymous question 🎭",
      });
      setAnonQuestion("");
      showStatus("✓ Anonymous question sent!");
    } else {
      setProfileError(error.message);
    }
    setSendingAnon(false);
  };

  const deleteOwnPost = async (post: Post) => {
    if (!isOwnProfile || !currentUserId) return;
    setDeletingPostId(post.id);

    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("user_id", currentUserId);

    if (!error) {
      await removeStorageFile(post.image_url, "post-images");
      setPreviewPost(null);
      await loadUser();
    }

    setDeletingPostId(null);
  };

  return (
    <main className="min-h-dvh px-2.5 sm:px-6 pt-0 sm:pt-4 pb-24 md:pb-12">
      <div className="max-w-4xl mx-auto">
        <Navbar />

        {loading ? (
          <div className="glass-card rounded-3xl p-8 animate-pulse space-y-6">
            <div className="h-32 rounded-2xl bg-white/10" />
            <div className="flex flex-col items-center gap-3 -mt-16">
              <div className="h-28 w-28 rounded-full bg-white/15 ring-4 ring-black" />
              <div className="h-7 w-44 rounded-lg bg-white/10" />
              <div className="h-4 w-64 rounded-lg bg-white/10" />
            </div>
          </div>
        ) : !profile ? (
          <FadeIn className="glass-card rounded-3xl p-10 text-center space-y-4">
            <div className="text-4xl">👤</div>
            <h1 className="text-2xl font-bold">Profile not found</h1>
            <p className="text-sm text-white/55">
              This user profile may not exist yet.
            </p>
            <Link
              href="/search"
              className="inline-block bg-purple-500 hover:bg-purple-400 px-5 py-2.5 rounded-xl font-semibold text-sm transition"
            >
              Search Users
            </Link>
          </FadeIn>
        ) : (
          <>
            <FadeIn>
              <div className="glass-card rounded-3xl overflow-hidden shadow-2xl shadow-black/40">
                {/* Cover Banner */}
                <div className="h-32 sm:h-44 bg-gradient-to-r from-sky-900/50 via-indigo-900/45 to-slate-900/60 relative overflow-hidden">
                  {profile.cover_url ? (
                    <img
                      src={profile.cover_url}
                      alt="Profile cover"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.16),transparent_60%)]" />
                  )}

                  {isOwnProfile && (
                    <>
                      <input
                        id="cover-upload-input"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          uploadProfileImage(
                            e.target.files?.[0] || null,
                            "cover"
                          );
                          e.currentTarget.value = "";
                        }}
                      />
                      <label
                        htmlFor="cover-upload-input"
                        className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer transition"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>{uploadingCover ? "Uploading..." : "Edit Cover"}</span>
                      </label>
                    </>
                  )}
                </div>

                <div className="px-5 sm:px-8 pb-8 -mt-12 sm:-mt-16 flex flex-col items-center text-center relative">
                  {/* Avatar + Upload Trigger */}
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={springSnappy}
                    className="relative rounded-full p-1 bg-black/70 backdrop-blur-md mb-4"
                  >
                    {isOwnProfile ? (
                      <>
                        <input
                          id="avatar-upload-input"
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            uploadProfileImage(
                              e.target.files?.[0] || null,
                              "avatar"
                            );
                            e.currentTarget.value = "";
                          }}
                        />
                        <label
                          htmlFor="avatar-upload-input"
                          title="Tap to change profile photo"
                          className="block relative cursor-pointer group active:scale-95 transition"
                        >
                          <Avatar
                            src={profile.avatar}
                            name={profile.username}
                            size="xl"
                          />
                          <span className="absolute bottom-1 right-1 h-9 w-9 rounded-full liquid-accent-btn border-2 border-black flex items-center justify-center text-white transition">
                            {uploadingAvatar ? (
                              <span className="text-xs">…</span>
                            ) : (
                              <Camera className="h-4 w-4" />
                            )}
                          </span>
                        </label>
                      </>
                    ) : (
                      <Avatar
                        src={profile.avatar}
                        name={profile.username}
                        size="xl"
                      />
                    )}
                  </motion.div>

                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight mb-2">
                    {profile.username}
                  </h1>

                  <AnimatePresence>
                    {profileError && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-200"
                      >
                        {profileError}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {isOwnProfile ? (
                    <div className="w-full max-w-lg mb-6">
                      {editingProfile ? (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="space-y-3 text-left"
                        >
                          <div>
                            <label className="block text-xs text-white/55 mb-1">
                              Display Name
                            </label>
                            <input
                              value={usernameDraft}
                              onChange={(e) => setUsernameDraft(e.target.value)}
                              className="w-full bg-black/40 border border-white/15 rounded-xl px-4 py-2.5 text-sm sm:text-base focus:border-sky-400/60 outline-none"
                              placeholder="Your username"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <label className="block text-xs text-white/55">
                                Bio
                              </label>
                              {isNative && (
                                <button
                                  type="button"
                                  disabled={aiBioBusy}
                                  onClick={async () => {
                                    vibrateTap(8);
                                    setAiBioBusy(true);
                                    try {
                                      const res = await fetch("/api/ai", {
                                        method: "POST",
                                        headers: {
                                          "Content-Type": "application/json",
                                        },
                                        body: JSON.stringify({
                                          task: "bio",
                                          prompt:
                                            bioDraft.trim() ||
                                            usernameDraft.trim(),
                                          mood: "🌙 Midnight Thoughts",
                                        }),
                                      });
                                      const data = await res.json();
                                      if (data.results?.[0]) {
                                        setBioDraft(data.results[0]);
                                      }
                                    } finally {
                                      setAiBioBusy(false);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full liquid-pill px-2.5 py-0.5 text-[11px] font-semibold text-sky-100 hover:bg-white/12 transition cursor-pointer disabled:opacity-50"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>
                                    {aiBioBusy ? "Writing..." : "VibeAI Bio"}
                                  </span>
                                </button>
                              )}
                            </div>
                            <textarea
                              value={bioDraft}
                              onChange={(e) => setBioDraft(e.target.value)}
                              rows={3}
                              className="w-full bg-black/40 border border-white/15 rounded-2xl p-4 text-sm sm:text-base resize-none focus:border-sky-400/60 outline-none"
                              placeholder="Tell people about yourself..."
                            />
                          </div>
                          <div className="flex justify-center gap-2">
                            <button
                              type="button"
                              disabled={savingProfile}
                              onClick={saveProfileDetails}
                              className="liquid-accent-btn hover:opacity-95 active:scale-95 px-5 py-2 rounded-xl text-sm font-semibold transition cursor-pointer disabled:opacity-60"
                            >
                              {savingProfile ? "Saving..." : "Save Profile"}
                            </button>
                            <button
                              onClick={() => {
                                setUsernameDraft(profile.username || "");
                                setBioDraft(profile.bio || "");
                                setEditingProfile(false);
                                setProfileError(null);
                              }}
                              className="bg-white/10 hover:bg-white/15 px-4 py-2 rounded-xl text-sm transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex flex-col items-center gap-2">
                          <p className="text-sm sm:text-base text-white/65 max-w-md">
                            {profile.bio ||
                              "No bio yet. Add a short intro about your vibe."}
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setEditingProfile(true)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-100 hover:text-white liquid-pill px-3.5 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit Profile</span>
                            </button>
                            <label
                              htmlFor="avatar-upload-input"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white bg-white/[0.08] border border-white/15 px-3.5 py-1.5 rounded-full active:scale-95 transition cursor-pointer"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>
                                {uploadingAvatar
                                  ? "Uploading photo..."
                                  : "Change Photo"}
                              </span>
                            </label>
                            <AnimatePresence>
                              {statusBanner && (
                                <motion.span
                                  initial={{ opacity: 0, scale: 0.9 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0 }}
                                  className="text-xs text-emerald-300 font-medium"
                                >
                                  {statusBanner}
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm sm:text-base text-white/65 max-w-md mb-6">
                      {profile.bio || "Just vibing on VibeSpace"}
                    </p>
                  )}

                  {!isOwnProfile && vibeMatch && (
                    <div className="w-full max-w-md rounded-2xl liquid-pill px-4 py-3 mb-5 text-left">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-100">
                          <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                          <span>{vibeMatch.percent}% Vibe Match · {vibeMatch.label}</span>
                        </span>
                        {vibeMatch.sharedMood && (
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/85 truncate max-w-[140px]">
                            {vibeMatch.sharedMood}
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 rounded-full bg-black/35 overflow-hidden">
                        <div
                          style={{ width: `${vibeMatch.percent}%` }}
                          className="h-full rounded-full liquid-accent-btn"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3 sm:gap-6 w-full max-w-md rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-3.5 mb-6">
                    <div>
                      <div className="font-black text-lg sm:text-2xl tabular-nums">
                        {posts.length}
                      </div>
                      <div className="text-xs sm:text-sm text-white/50">Posts</div>
                    </div>
                    <div className="border-x border-white/10">
                      <div className="font-black text-lg sm:text-2xl tabular-nums">
                        {!isOwnProfile &&
                        (profile.notification_prefs as NotificationPrefs | undefined)
                          ?.hide_stats
                          ? "Hidden"
                          : followers}
                      </div>
                      <div className="text-xs sm:text-sm text-white/50">
                        Followers
                      </div>
                    </div>
                    <div>
                      <div className="font-black text-lg sm:text-2xl tabular-nums">
                        {!isOwnProfile &&
                        (profile.notification_prefs as NotificationPrefs | undefined)
                          ?.hide_stats
                          ? "Hidden"
                          : following}
                      </div>
                      <div className="text-xs sm:text-sm text-white/50">
                        Following
                      </div>
                    </div>
                  </div>

                  {!isOwnProfile ? (
                    <div className="flex flex-wrap justify-center gap-3 w-full sm:w-auto">
                      {isFollowing ? (
                        <button
                          type="button"
                          disabled={followBusy}
                          onClick={unfollow}
                          className="flex-1 sm:flex-initial bg-white/10 hover:bg-red-500/20 hover:text-red-200 border border-white/15 hover:border-red-400/30 active:scale-95 px-6 py-3 rounded-xl font-semibold text-sm transition cursor-pointer"
                        >
                          {followBusy ? "..." : "Following ✓"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={followBusy}
                          onClick={follow}
                          className="flex-1 sm:flex-initial liquid-accent-btn hover:opacity-95 active:scale-95 px-6 py-3 rounded-xl font-semibold text-sm transition cursor-pointer"
                        >
                          {followBusy ? "..." : "+ Follow"}
                        </button>
                      )}

                      <Link
                        href={`/messages/${profile.id}`}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 border border-blue-400/30 px-6 py-3 rounded-xl font-semibold text-sm transition text-center"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Message</span>
                      </Link>

                      <button
                        type="button"
                        onClick={async () => {
                          if (!profile) return;
                          vibrateTap(8);
                          const url = `https://vibespace-pi.vercel.app/user/${profile.id}`;
                          const text = `Check out ${profile.username} on VibeSpace`;
                          if (Capacitor.isNativePlatform()) {
                            try {
                              await Share.share({
                                title: `${profile.username} on VibeSpace`,
                                text,
                                url,
                                dialogTitle: "Share Profile via...",
                              });
                              return;
                            } catch {
                              // Fallback
                            }
                          }
                          if (
                            typeof navigator !== "undefined" &&
                            typeof navigator.share === "function"
                          ) {
                            try {
                              await navigator.share({
                                title: `${profile.username} on VibeSpace`,
                                text,
                                url,
                              });
                              return;
                            } catch {
                              // Fallback
                            }
                          }
                          await navigator.clipboard?.writeText(url);
                          showStatus("Profile link copied");
                        }}
                        className="inline-flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 active:scale-95 px-4 py-3 rounded-xl font-semibold text-sm transition cursor-pointer"
                      >
                        <Share2 className="h-4 w-4" />
                        <span>Share</span>
                      </button>

                      <button
                        type="button"
                        disabled={blockBusy}
                        onClick={toggleBlockUser}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl font-semibold text-sm border active:scale-95 transition cursor-pointer ${
                          isBlocked
                            ? "bg-red-500/25 border-red-400/45 text-red-100"
                            : "bg-white/5 hover:bg-red-500/15 border-white/15 text-white/75 hover:text-red-200"
                        }`}
                      >
                        {!blockBusy && !isBlocked && <Ban className="h-4 w-4" />}
                        <span>{blockBusy ? "..." : isBlocked ? "Unblock" : "Block"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap justify-center gap-3">
                      <Link
                        href="/post"
                        onClick={() => vibrateTap(8)}
                        className="inline-flex items-center gap-1.5 liquid-accent-btn hover:opacity-95 active:scale-95 px-5 py-2.5 rounded-xl font-semibold text-sm transition"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Create Vibe</span>
                      </Link>
                      <Link
                        href="/studio"
                        onClick={() => vibrateTap(8)}
                        className="inline-flex items-center gap-1.5 liquid-pill hover:bg-white/12 text-sky-100 active:scale-95 px-5 py-2.5 rounded-xl font-semibold text-sm transition"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>Vibe Studio</span>
                      </Link>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!profile) return;
                          vibrateTap(8);
                          const url = `https://vibespace-pi.vercel.app/user/${profile.id}`;
                          if (Capacitor.isNativePlatform()) {
                            try {
                              await Share.share({
                                title: `${profile.username} on VibeSpace`,
                                text: `Follow me on VibeSpace`,
                                url,
                                dialogTitle: "Share Profile via...",
                              });
                              return;
                            } catch {
                              // Fallback
                            }
                          }
                          if (
                            typeof navigator !== "undefined" &&
                            typeof navigator.share === "function"
                          ) {
                            try {
                              await navigator.share({
                                title: `${profile.username} on VibeSpace`,
                                url,
                              });
                              return;
                            } catch {
                              // Fallback
                            }
                          }
                          await navigator.clipboard?.writeText(url);
                          showStatus("Profile link copied");
                        }}
                        className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 active:scale-95 px-4 py-2.5 rounded-xl font-semibold text-sm transition cursor-pointer"
                      >
                        <Share2 className="h-4 w-4" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrateTap(8);
                          setPrivacyOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 bg-purple-500/15 hover:bg-purple-500/25 text-purple-100 border border-purple-400/30 active:scale-95 px-5 py-2.5 rounded-xl font-semibold text-sm transition cursor-pointer"
                      >
                        <Shield className="h-4 w-4" />
                        <span>Privacy & App</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          vibrateTap(12);
                          await supabase.auth.signOut();
                          router.replace("/");
                        }}
                        className="bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/25 active:scale-95 px-5 py-2.5 rounded-xl font-semibold text-sm transition cursor-pointer"
                      >
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </FadeIn>

            {/* Anonymous Questions Box + Public Q&A */}
            {!isOwnProfile && (
              <div className="mt-6 glass-card rounded-3xl p-5 border border-fuchsia-400/25 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-fuchsia-300" />
                    <span>Ask {profile.username} Anonymously</span>
                  </h2>
                  <span className="text-[11px] text-fuchsia-200/80">
                    100% Anonymous
                  </span>
                </div>

                {isNative ? (
                  <div className="flex gap-2">
                    <input
                      value={anonQuestion}
                      onChange={(e) => setAnonQuestion(e.target.value)}
                      maxLength={240}
                      placeholder="Send an anonymous question..."
                      className="flex-1 rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-fuchsia-400/60"
                    />
                    <button
                      type="button"
                      disabled={sendingAnon || !anonQuestion.trim()}
                      onClick={sendAnonymousQuestion}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{sendingAnon ? "..." : "Send"}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3 text-xs text-white/70">
                    <span className="inline-flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-purple-300 shrink-0" />
                      <span>Anonymous Questions are exclusive to the VibeSpace Android App.</span>
                    </span>
                    <a
                      href={APK_DOWNLOAD_URL}
                      className="rounded-xl bg-purple-500 px-3 py-1.5 font-bold text-white"
                    >
                      Get App
                    </a>
                  </div>
                )}
              </div>
            )}

            {publicQa.length > 0 && (
              <div className="mt-6 space-y-2.5">
                <h2 className="text-lg font-black px-1 flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-fuchsia-300" />
                  <span>Public Q&amp;A</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {publicQa.map((qa) => (
                    <div
                      key={qa.id}
                      className="glass-card rounded-2xl p-4 space-y-1.5 border border-fuchsia-400/20"
                    >
                      <div className="text-xs text-white/55">
                        Anonymous asked: &ldquo;{qa.question}&rdquo;
                      </div>
                      <div className="text-sm font-semibold text-white">
                        {qa.answer}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-10">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
                  <ImageIcon className="h-6 w-6 text-purple-300" />
                  <span>Posts</span>
                </h2>
                <span className="text-xs sm:text-sm text-white/45">
                  {posts.length} {posts.length === 1 ? "vibe" : "vibes"}
                </span>
              </div>

              {profile.is_private && !isOwnProfile && !isFollowing ? (
                <div className="glass-card rounded-3xl p-10 text-center space-y-3">
                  <div className="mx-auto h-14 w-14 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-200">
                    <Lock className="h-7 w-7" />
                  </div>
                  <h3 className="text-lg font-bold">This account is private</h3>
                  <p className="text-sm text-white/55">
                    Follow {profile.username} to view their vibes and private moments.
                  </p>
                </div>
              ) : posts.length === 0 ? (
                <div className="glass-card rounded-3xl p-10 text-center text-white/50">
                  No posts shared yet
                </div>
              ) : (
                <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {posts.map((post) => {
                    const reactionsCount = post.post_reactions?.length ?? 0;
                    const commentsCount = post.post_comments?.length ?? 0;

                    return (
                      <StaggerItem key={post.id}>
                        <motion.article
                          whileHover={{ y: -4 }}
                          transition={springSnappy}
                          onClick={() => setPreviewPost(post)}
                          className="glass-card glass-card-hover rounded-3xl overflow-hidden flex flex-col h-full cursor-pointer group"
                        >
                          {post.image_url ? (
                            <div className="relative h-56 overflow-hidden bg-black/40">
                              <img
                                src={post.image_url}
                                alt="post"
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
                              />
                              {post.mood && (
                                <span className="absolute top-3 left-3 rounded-full bg-black/60 backdrop-blur-md border border-white/15 px-3 py-1 text-xs font-medium">
                                  {post.mood}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="h-44 bg-gradient-to-br from-purple-500/15 via-black/40 to-pink-500/15 flex flex-col items-center justify-center p-4 relative">
                              <Sparkles className="h-8 w-8 text-purple-300/80 mb-2" />
                              {post.mood && (
                                <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-purple-200">
                                  {post.mood}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <p className="text-sm sm:text-base text-white/90 line-clamp-3">
                              {post.text || "Shared a moment"}
                            </p>
                            <div className="text-xs text-white/45 flex items-center justify-between pt-2 border-t border-white/10">
                              <span className="inline-flex items-center gap-3 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Heart className="h-3.5 w-3.5 text-pink-300" />
                                  {reactionsCount}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <MessageCircle className="h-3.5 w-3.5 text-purple-300" />
                                  {commentsCount}
                                </span>
                              </span>
                              <span className="text-purple-300 opacity-0 group-hover:opacity-100 transition">
                                View →
                              </span>
                            </div>
                          </div>
                        </motion.article>
                      </StaggerItem>
                    );
                  })}
                </StaggerContainer>
              )}
            </div>
          </>
        )}
      </div>

      {/* Privacy & App Settings Modal (Zero-lag CSS transition without mobile blur) */}
      {privacyOpen && isOwnProfile && profile && (
        <div
          onClick={() => setPrivacyOpen(false)}
          className="fixed inset-0 z-50 bg-[#04070e]/92 sm:backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-vibe-fade glass-card rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 border border-white/15 shadow-2xl max-h-[88dvh] overflow-y-auto"
          >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-sky-300" />
                  <span>Privacy &amp; Security</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(false)}
                  aria-label="Close"
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={savingPrivacy}
                  onClick={() => togglePrivacyFlag("is_private")}
                  className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl liquid-pill flex items-center justify-center text-sky-200 shrink-0 mt-0.5">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold">Private Account</div>
                      <div className="text-xs text-white/55">
                        Hide your posts from public Explore &amp; non-followers
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                      profile.is_private
                        ? "liquid-accent-btn justify-end"
                        : "bg-white/15 justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </div>
                </button>

                <button
                  type="button"
                  disabled={savingPrivacy}
                  onClick={() => togglePrivacyFlag("hide_activity")}
                  className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-200 shrink-0 mt-0.5">
                      <Ghost className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold">Ghost Mode</div>
                      <div className="text-xs text-white/55">
                        Hide live Online status &amp; Typing indicators in DMs
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                      profile.hide_activity
                        ? "bg-emerald-500 justify-end"
                        : "bg-white/15 justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </div>
                </button>

                <button
                  type="button"
                  disabled={savingPrivacy}
                  onClick={() => togglePrivacyPref("hide_read_receipts")}
                  className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl liquid-pill flex items-center justify-center text-sky-200 shrink-0 mt-0.5">
                      <EyeOff className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold">Stealth Read Receipts</div>
                      <div className="text-xs text-white/55">
                        Read personal messages without sending seen checkmarks
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                      (profile.notification_prefs as NotificationPrefs | undefined)
                        ?.hide_read_receipts
                        ? "liquid-accent-btn justify-end"
                        : "bg-white/15 justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </div>
                </button>

                <button
                  type="button"
                  disabled={savingPrivacy}
                  onClick={() => togglePrivacyPref("hide_stats")}
                  className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl liquid-pill flex items-center justify-center text-sky-200 shrink-0 mt-0.5">
                      <Shield className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold">Private Follower Stats</div>
                      <div className="text-xs text-white/55">
                        Hide follower &amp; following numbers from profile visitors
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                      (profile.notification_prefs as NotificationPrefs | undefined)
                        ?.hide_stats
                        ? "liquid-accent-btn justify-end"
                        : "bg-white/15 justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={togglePrivacyCurtain}
                  className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl liquid-pill flex items-center justify-center text-sky-200 shrink-0 mt-0.5">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold">App Switcher Curtain</div>
                      <div className="text-xs text-white/55">
                        Hide screen preview when switching apps or tabs
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                      privacyCurtain
                        ? "liquid-accent-btn justify-end"
                        : "bg-white/15 justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </div>
                </button>

                <div className="w-full rounded-2xl bg-sky-500/[0.08] border border-sky-400/25 p-3.5 flex items-start gap-3">
                  <div className="h-9 w-9 rounded-xl liquid-pill flex items-center justify-center text-sky-200 shrink-0 mt-0.5">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-sky-100 flex items-center gap-2">
                      <span>Capture Shield</span>
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        Always On
                      </span>
                    </div>
                    <div className="text-xs text-white/60 mt-0.5">
                      Screenshots &amp; screen recording are automatically blocked on other users&apos; posts, profiles, and chats. Allowed only on your own profile &amp; posts.
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="h-9 w-9 rounded-xl liquid-pill flex items-center justify-center text-sky-200 shrink-0 mt-0.5">
                        <KeyRound className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-sm font-bold">4-Digit App Lock</div>
                        <div className="text-xs text-white/55">
                          Require passcode when opening VibeSpace
                        </div>
                      </div>
                    </div>
                    {hasPinLock && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            vibrateTap(10);
                            setPrivacyOpen(false);
                            window.dispatchEvent(new Event("vibespace:lock-now"));
                          }}
                          className="rounded-full liquid-pill text-sky-100 px-3 py-1 text-xs font-semibold cursor-pointer"
                        >
                          Lock Now
                        </button>
                        <button
                          type="button"
                          onClick={clearPinLock}
                          className="rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-200 px-3 py-1 text-xs font-semibold cursor-pointer"
                        >
                          Disable
                        </button>
                      </div>
                    )}
                  </div>

                  {hasPinLock ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={toggleAutoLock}
                        className="w-full rounded-xl bg-black/30 hover:bg-black/45 border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="text-xs font-bold text-white/90">
                            Auto-Lock on App Resume
                          </div>
                          <div className="text-[11px] text-white/50">
                            Re-lock instantly when switching back to VibeSpace
                          </div>
                        </div>
                        <div
                          className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                            autoLock
                              ? "liquid-accent-btn justify-end"
                              : "bg-white/15 justify-start"
                          }`}
                        >
                          <span className="h-5 w-5 rounded-full bg-white shadow" />
                        </div>
                      </button>

                      {hasSecurityQuestion ? (
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3 py-2 text-[11px] text-emerald-200 flex items-center gap-1.5">
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span>5-attempt recovery security question is configured</span>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3 space-y-2">
                          <div className="text-[11px] font-bold text-amber-200">
                            Add a Security Question (for 5 failed PIN attempts)
                          </div>
                          <select
                            value={secQuestionDraft}
                            onChange={(e) => setSecQuestionDraft(e.target.value)}
                            className="w-full rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs text-white outline-none"
                          >
                            {SECURITY_QUESTIONS.map((q) => (
                              <option key={q} value={q} className="bg-slate-950">
                                {q}
                              </option>
                            ))}
                          </select>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={secAnswerDraft}
                              onChange={(e) => setSecAnswerDraft(e.target.value)}
                              placeholder="Your secret answer..."
                              className="flex-1 rounded-xl bg-black/45 border border-white/15 px-3 py-2 text-xs outline-none focus:border-sky-400/60"
                            />
                            <button
                              type="button"
                              onClick={saveSecurityQuestionOnly}
                              className="rounded-xl liquid-accent-btn px-3 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-center gap-3 py-1">
                        {[0, 1, 2, 3].map((idx) => {
                          const filled = idx < pinInput.length;
                          return (
                            <div
                              key={idx}
                              className={`h-3.5 w-3.5 rounded-full border transition-all duration-100 ${
                                filled
                                  ? "bg-sky-400 border-sky-200 scale-110"
                                  : "border-white/25 bg-white/5"
                              }`}
                            />
                          );
                        })}
                      </div>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinInput}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "");
                          if (val.length !== pinInput.length) vibrateTap(6);
                          setPinInput(val);
                        }}
                        placeholder="Enter 4-digit PIN"
                        className="w-full rounded-xl bg-black/40 border border-white/15 px-3 py-2 text-sm tracking-widest outline-none focus:border-sky-400/60"
                      />
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-white/65">
                          Recovery Question (asked after 5 wrong PIN attempts)
                        </div>
                        <select
                          value={secQuestionDraft}
                          onChange={(e) => setSecQuestionDraft(e.target.value)}
                          className="w-full rounded-xl bg-black/45 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-sky-400/60"
                        >
                          {SECURITY_QUESTIONS.map((q) => (
                            <option key={q} value={q} className="bg-slate-950">
                              {q}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={secAnswerDraft}
                          onChange={(e) => setSecAnswerDraft(e.target.value)}
                          placeholder="Enter your recovery answer..."
                          className="w-full rounded-xl bg-black/40 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-white/40 outline-none focus:border-sky-400/60"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={savePinLock}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl liquid-accent-btn px-4 py-2.5 text-xs font-bold text-white cursor-pointer active:scale-[0.98] transition"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Set PIN &amp; Security Question</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-white/45">
                <span>VibeSpace App</span>
                <span className="font-semibold text-sky-300">
                  {APP_VERSION_LABEL}
                </span>
              </div>
          </div>
        </div>
      )}

      {/* Post Lightbox Modal (Zero-lag CSS transition) */}
      {previewPost && (
        <div
          onClick={() => setPreviewPost(null)}
          className="fixed inset-0 z-50 bg-[#04070e]/92 sm:backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-vibe-fade glass-card rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
              {previewPost.image_url && (
                <img
                  src={previewPost.image_url}
                  alt="post preview"
                  loading="lazy"
                  decoding="async"
                  onContextMenu={(e) => {
                    if (!isOwnProfile) e.preventDefault();
                  }}
                  className="w-full max-h-[60vh] object-cover select-none"
                />
              )}
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-sky-200 liquid-pill px-3 py-1 rounded-full">
                    {previewPost.mood || "Vibe"}
                  </span>
                  <div className="flex items-center gap-3">
                    {isOwnProfile && (
                      <button
                        type="button"
                        disabled={deletingPostId === previewPost.id}
                        onClick={() => deleteOwnPost(previewPost)}
                        className="text-xs font-semibold text-red-300 bg-red-500/15 border border-red-500/30 px-3 py-1 rounded-full hover:bg-red-500/25 transition cursor-pointer disabled:opacity-50"
                      >
                        {deletingPostId === previewPost.id
                          ? "Deleting..."
                          : "🗑️ Delete Post"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewPost(null)}
                      className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                      <span>Close</span>
                    </button>
                  </div>
                </div>
                <p className="text-base sm:text-lg text-white/95 whitespace-pre-wrap">
                  {previewPost.text}
                </p>
              </div>
          </div>
        </div>
      )}
    </main>
  );
}
