import { supabase } from "./supabase";

export async function createNotification({
  senderId,
  receiverId,
  type,
  text,
  postId,
}: {
  senderId: string;
  receiverId: string;
  type: "follow" | "reaction" | "comment";
  text: string;
  postId?: number;
}) {
  if (!senderId || !receiverId || senderId === receiverId) return;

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
