"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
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
};

type Post = {
  id: number;
  text: string;
  mood?: string;
  image_url: string | null;
  heart?: number;
  cry?: number;
  fire?: number;
  hug?: number;
  moon?: number;
};

export default function UserPage() {
  const params = useParams();
  const id = params.id as string;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<Post[]>([]);

  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);

  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(false);

  const [bio, setBio] = useState("");
  const [editingBio, setEditingBio] = useState(false);
  const [savingBio, setSavingBio] = useState(false);
  const [bioSaved, setBioSaved] = useState(false);
  const [previewPost, setPreviewPost] = useState<Post | null>(null);

  const loadUser = useCallback(async () => {
    if (!id) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    setIsOwnProfile(user?.id === id);

    const [
      { data: profileData },
      { data: userPosts },
      { count: followersCount },
      { count: followingCount },
    ] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).single(),
      supabase
        .from("posts")
        .select("*")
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
    ]);

    if (profileData) {
      setProfile(profileData);
      setBio(profileData.bio || "");
    } else {
      setProfile(null);
    }

    setPosts(userPosts || []);
    setFollowers(followersCount || 0);
    setFollowing(followingCount || 0);

    if (user && user.id !== id) {
      const { data } = await supabase
        .from("follows")
        .select("*")
        .eq("follower_id", user.id)
        .eq("following_id", id)
        .single();

      setIsFollowing(!!data);
    }

    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const follow = async () => {
    setFollowBusy(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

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

    await supabase.from("notifications").insert([
      {
        sender_id: user.id,
        receiver_id: id,
        type: "follow",
        text: `${
          user.user_metadata?.full_name || user.email
        } started following you 👤`,
      },
    ]);

    await loadUser();
    setFollowBusy(false);
  };

  const unfollow = async () => {
    setFollowBusy(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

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

  const saveBio = async () => {
    if (!profile) return;
    setSavingBio(true);

    await supabase
      .from("profiles")
      .update({ bio })
      .eq("id", profile.id);

    setProfile({ ...profile, bio });
    setSavingBio(false);
    setEditingBio(false);
    setBioSaved(true);
    setTimeout(() => setBioSaved(false), 2500);
  };

  return (
    <main className="min-h-dvh px-4 sm:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">
      <div className="max-w-4xl mx-auto">
        <Navbar />

        {loading ? (
          <div className="glass-card rounded-3xl p-8 animate-pulse space-y-6">
            <div className="h-28 rounded-2xl bg-white/10" />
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
            {/* Profile Hero Card */}
            <FadeIn>
              <div className="glass-card rounded-3xl overflow-hidden shadow-2xl shadow-black/40">
                <div className="h-28 sm:h-36 bg-gradient-to-r from-purple-600/40 via-fuchsia-600/30 to-pink-600/35 relative">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.16),transparent_60%)]" />
                </div>

                <div className="px-5 sm:px-8 pb-8 -mt-12 sm:-mt-16 flex flex-col items-center text-center relative">
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={springSnappy}
                    className="rounded-full p-1 bg-black/70 backdrop-blur-md mb-4"
                  >
                    <Avatar
                      src={profile.avatar}
                      name={profile.username}
                      size="xl"
                    />
                  </motion.div>

                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight mb-2">
                    {profile.username}
                  </h1>

                  {/* Bio Section */}
                  {isOwnProfile ? (
                    <div className="w-full max-w-lg mb-6">
                      {editingBio ? (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="space-y-3"
                        >
                          <textarea
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            rows={3}
                            className="w-full bg-black/40 border border-white/15 rounded-2xl p-4 text-sm sm:text-base resize-none focus:border-purple-400/60 outline-none"
                            placeholder="Tell people about yourself..."
                          />
                          <div className="flex justify-center gap-2">
                            <motion.button
                              whileTap={{ scale: 0.96 }}
                              disabled={savingBio}
                              onClick={saveBio}
                              className="bg-purple-500 hover:bg-purple-400 px-5 py-2 rounded-xl text-sm font-semibold transition cursor-pointer disabled:opacity-60"
                            >
                              {savingBio ? "Saving..." : "Save Bio"}
                            </motion.button>
                            <button
                              onClick={() => {
                                setBio(profile.bio || "");
                                setEditingBio(false);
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
                            {profile.bio || "No bio yet. Add a short intro about your vibe."}
                          </p>
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => setEditingBio(true)}
                              className="text-xs font-semibold text-purple-300 hover:text-purple-200 bg-purple-500/15 border border-purple-400/25 px-3.5 py-1.5 rounded-full transition cursor-pointer"
                            >
                              ✏️ Edit Bio
                            </button>
                            <AnimatePresence>
                              {bioSaved && (
                                <motion.span
                                  initial={{ opacity: 0, scale: 0.9 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0 }}
                                  className="text-xs text-emerald-300 font-medium"
                                >
                                  ✓ Bio updated
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm sm:text-base text-white/65 max-w-md mb-6">
                      {profile.bio || "Just vibing on VibeSpace ✨"}
                    </p>
                  )}

                  {/* Stats Row */}
                  <div className="grid grid-cols-3 gap-3 sm:gap-6 w-full max-w-md rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-3.5 mb-6">
                    <div>
                      <div className="font-black text-lg sm:text-2xl tabular-nums">
                        {posts.length}
                      </div>
                      <div className="text-xs sm:text-sm text-white/50">Posts</div>
                    </div>
                    <div className="border-x border-white/10">
                      <div className="font-black text-lg sm:text-2xl tabular-nums">
                        {followers}
                      </div>
                      <div className="text-xs sm:text-sm text-white/50">
                        Followers
                      </div>
                    </div>
                    <div>
                      <div className="font-black text-lg sm:text-2xl tabular-nums">
                        {following}
                      </div>
                      <div className="text-xs sm:text-sm text-white/50">
                        Following
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  {!isOwnProfile ? (
                    <div className="flex flex-wrap justify-center gap-3 w-full sm:w-auto">
                      {isFollowing ? (
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          disabled={followBusy}
                          onClick={unfollow}
                          className="flex-1 sm:flex-initial bg-white/10 hover:bg-red-500/20 hover:text-red-200 border border-white/15 hover:border-red-400/30 px-6 py-3 rounded-xl font-semibold text-sm transition cursor-pointer"
                        >
                          {followBusy ? "..." : "Following ✓"}
                        </motion.button>
                      ) : (
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          disabled={followBusy}
                          onClick={follow}
                          className="flex-1 sm:flex-initial bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-95 px-6 py-3 rounded-xl font-semibold text-sm shadow-lg shadow-purple-500/25 transition cursor-pointer"
                        >
                          {followBusy ? "..." : "+ Follow"}
                        </motion.button>
                      )}

                      <Link
                        href={`/messages/${profile.id}`}
                        className="flex-1 sm:flex-initial bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 border border-blue-400/30 px-6 py-3 rounded-xl font-semibold text-sm transition text-center"
                      >
                        💬 Message
                      </Link>
                    </div>
                  ) : (
                    <Link
                      href="/post"
                      className="bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-95 px-6 py-2.5 rounded-xl font-semibold text-sm shadow-lg shadow-purple-500/20 transition"
                    >
                      ➕ Create New Vibe
                    </Link>
                  )}
                </div>
              </div>
            </FadeIn>

            {/* Posts Grid */}
            <div className="mt-10">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl sm:text-3xl font-black">📸 Posts</h2>
                <span className="text-xs sm:text-sm text-white/45">
                  {posts.length} {posts.length === 1 ? "vibe" : "vibes"}
                </span>
              </div>

              {posts.length === 0 ? (
                <div className="glass-card rounded-3xl p-10 text-center text-white/50">
                  No posts shared yet ✨
                </div>
              ) : (
                <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {posts.map((post) => {
                    const reactions =
                      (post.heart || 0) +
                      (post.cry || 0) +
                      (post.fire || 0) +
                      (post.hug || 0) +
                      (post.moon || 0);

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
                              <span className="text-4xl mb-2">✨</span>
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
                              <span>❤️ {reactions} reactions</span>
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

      {/* Post Lightbox Modal */}
      <AnimatePresence>
        {previewPost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewPost(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="glass-card rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl"
            >
              {previewPost.image_url && (
                <img
                  src={previewPost.image_url}
                  alt="post preview"
                  className="w-full max-h-[60vh] object-cover"
                />
              )}
              <div className="p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-purple-300 bg-purple-500/15 border border-purple-400/25 px-3 py-1 rounded-full">
                    {previewPost.mood || "✨ Vibe"}
                  </span>
                  <button
                    onClick={() => setPreviewPost(null)}
                    className="text-sm text-white/60 hover:text-white cursor-pointer"
                  >
                    ✕ Close
                  </button>
                </div>
                <p className="text-base sm:text-lg text-white/95 whitespace-pre-wrap">
                  {previewPost.text}
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
