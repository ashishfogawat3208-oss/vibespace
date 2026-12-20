"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Forward, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { springSnappy } from "@/components/MotionPrimitives";
import type { ChatMessage } from "@/components/chat/ChatBubble";
import { useAuth } from "@/components/AuthProvider";
import { vibrateTap } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

type TargetUser = {
  id: string;
  username: string;
  avatar: string;
};

type TargetGroup = {
  id: string;
  name: string;
  avatar: string;
};

type Props = {
  message: ChatMessage | null;
  onClose: () => void;
  onForwarded: (label: string) => void;
};

export default function ForwardModal({ message, onClose, onForwarded }: Props) {
  const { user, profile } = useAuth();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<TargetUser[]>([]);
  const [groups, setGroups] = useState<TargetGroup[]>([]);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!message || !user) return;
    let active = true;
    setLoading(true);

    const loadTargets = async () => {
      try {
        const [{ data: profilesData }, { data: memberRows }] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, username, avatar")
            .neq("id", user.id)
            .limit(40),
          supabase
            .from("group_members")
            .select("group_id, groups(id, name, avatar)")
            .eq("user_id", user.id),
        ]);

        if (!active) return;

        setUsers((profilesData as TargetUser[]) || []);
        const groupList = (
          (memberRows as unknown as Array<{ groups: TargetGroup | null }>) || []
        )
          .map((row) => row.groups)
          .filter((g): g is TargetGroup => Boolean(g));
        setGroups(groupList);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadTargets();
    return () => {
      active = false;
    };
  }, [message, user]);

  const forwardToUser = async (target: TargetUser) => {
    if (!message || !user || sendingTo) return;
    vibrateTap(10);
    setSendingTo(`u:${target.id}`);

    const mediaUrl = message.media_url || message.image_url || null;
    const mediaType =
      message.media_type || (message.image_url ? "image" : null);

    const { error } = await supabase.from("messages").insert([
      {
        sender_id: user.id,
        receiver_id: target.id,
        message: message.message || "",
        image_url: mediaType === "image" ? mediaUrl : null,
        media_url: mediaUrl,
        media_type: mediaType,
        seen: false,
        edited: false,
        deleted: false,
      },
    ]);

    setSendingTo(null);
    if (!error) {
      onForwarded(target.username);
      onClose();
    }
  };

  const forwardToGroup = async (target: TargetGroup) => {
    if (!message || !user || sendingTo) return;
    vibrateTap(10);
    setSendingTo(`g:${target.id}`);

    const mediaUrl = message.media_url || message.image_url || null;
    const mediaType =
      message.media_type || (message.image_url ? "image" : null);

    const { error } = await supabase.from("group_messages").insert([
      {
        group_id: target.id,
        sender_id: user.id,
        sender_name:
          profile?.username || user.user_metadata?.full_name || "Member",
        sender_avatar:
          profile?.avatar || user.user_metadata?.avatar_url || "",
        message: message.message || "",
        media_url: mediaUrl,
        media_type: mediaType,
        edited: false,
        deleted: false,
      },
    ]);

    setSendingTo(null);
    if (!error) {
      onForwarded(target.name);
      onClose();
    }
  };

  const q = query.trim().toLowerCase();
  const filteredUsers = q
    ? users.filter((u) => u.username.toLowerCase().includes(q))
    : users;
  const filteredGroups = q
    ? groups.filter((g) => g.name.toLowerCase().includes(q))
    : groups;

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={springSnappy}
            onClick={(e) => e.stopPropagation()}
            className="glass-card rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[80dvh] flex flex-col overflow-hidden shadow-2xl border border-white/15"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Forward className="h-5 w-5 text-purple-300" />
                  <span>Forward Message</span>
                </h2>
                <p className="text-xs text-white/50 truncate max-w-[240px]">
                  {message.message ||
                    (message.media_type === "video"
                      ? "Video clip"
                      : message.media_type === "audio"
                      ? "Voice note"
                      : "Photo")}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 border-b border-white/10">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search people or groups..."
                className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm outline-none focus:border-purple-400/60"
              />
            </div>

            <div className="overflow-y-auto p-3 space-y-4">
              {loading ? (
                <div className="py-10 text-center text-sm text-white/50">
                  Loading contacts...
                </div>
              ) : (
                <>
                  {filteredGroups.length > 0 && (
                    <div>
                      <div className="px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-purple-300">
                        Groups
                      </div>
                      <div className="space-y-1.5">
                        {filteredGroups.map((g) => (
                          <div
                            key={g.id}
                            className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-3 py-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar src={g.avatar} name={g.name} size="sm" />
                              <span className="text-sm font-semibold truncate">
                                {g.name}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={sendingTo !== null}
                              onClick={() => forwardToGroup(g)}
                              className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3 py-1.5 text-xs font-bold active:scale-95 transition cursor-pointer disabled:opacity-50"
                            >
                              {sendingTo === `g:${g.id}` ? "Sending..." : "Send"}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-white/45">
                      People
                    </div>
                    {filteredUsers.length === 0 ? (
                      <div className="px-2 py-4 text-xs text-white/45">
                        No matching people found.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredUsers.map((u) => (
                          <div
                            key={u.id}
                            className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-3 py-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar src={u.avatar} name={u.username} size="sm" />
                              <span className="text-sm font-semibold truncate">
                                {u.username}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={sendingTo !== null}
                              onClick={() => forwardToUser(u)}
                              className="rounded-xl bg-white text-black hover:bg-white/90 px-3 py-1.5 text-xs font-bold active:scale-95 transition cursor-pointer disabled:opacity-50"
                            >
                              {sendingTo === `u:${u.id}` ? "Sending..." : "Send"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
