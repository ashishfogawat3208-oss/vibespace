import { supabase } from "./supabase";

export type NotificationPrefs = {
  follows?: boolean;
  reactions?: boolean;
  comments?: boolean;
  messages?: boolean;
  anonymous_questions?: boolean;
  voice_rooms?: boolean;
  challenges?: boolean;
  hide_read_receipts?: boolean;
  hide_stats?: boolean;
  muted_chats?: string[];
  muted_groups?: string[];
  pinned_chats?: string[];
  pinned_groups?: string[];
  chat_cleared_at?: Record<string, string>;
  hidden_groups_at?: Record<string, string>;
};

const TYPE_TO_PREF: Record<string, keyof NotificationPrefs> = {
  follow: "follows",
  reaction: "reactions",
  comment: "comments",
  question: "anonymous_questions",
  voice: "voice_rooms",
  poll: "messages",
};

export async function createNotification({
  senderId,
  receiverId,
  type,
  text,
  postId,
}: {
  senderId: string;
  receiverId: string;
  type: "follow" | "reaction" | "comment" | "question" | "voice" | "poll";
  text: string;
  postId?: number;
}) {
  if (!senderId || !receiverId || senderId === receiverId) return;

  try {
    const prefKey = TYPE_TO_PREF[type];
    if (prefKey) {
      const { data: receiverProfile } = await supabase
        .from("profiles")
        .select("notification_prefs")
        .eq("id", receiverId)
        .single();

      const prefs = (receiverProfile?.notification_prefs || {}) as NotificationPrefs;
      if (prefs[prefKey] === false) {
        return;
      }
    }
  } catch {
    // Allow notification if preference lookup fails
  }

  await supabase.from("notifications").insert([
    {
      sender_id: senderId,
      receiver_id: receiverId,
      type,
      text,
      post_id: postId ?? null,
    },
  ]);
}

export async function getCurrentActorName(userId: string): Promise<string> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .single();

  if (profile?.username) return profile.username;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user?.user_metadata?.full_name || user?.email || "Someone";
}
