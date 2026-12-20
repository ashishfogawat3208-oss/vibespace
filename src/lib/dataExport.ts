import { APP_VERSION } from "./appVersion";
import { supabase } from "./supabase";

export async function buildAccountDataExport(userId: string, email?: string) {
  const [
    { data: profile },
    { data: posts },
    { data: comments },
    { data: saved },
    { data: messages },
    { data: stories },
    { data: closeFriends },
    { data: anonQuestions },
    { data: challenges },
    { data: achievements },
    { data: sessions },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("posts").select("*").eq("user_id", userId),
    supabase.from("post_comments").select("*").eq("user_id", userId),
    supabase.from("saved_posts").select("*").eq("user_id", userId),
    supabase
      .from("messages")
      .select("id, sender_id, receiver_id, message, media_type, created_at, edited, deleted")
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`),
    supabase.from("stories").select("*").eq("user_id", userId),
    supabase.from("close_friends").select("*").eq("owner_id", userId),
    supabase
      .from("anonymous_questions")
      .select("id, receiver_id, question, answer, is_public, created_at, answered_at")
      .eq("receiver_id", userId),
    supabase.from("challenge_completions").select("*").eq("user_id", userId),
    supabase.from("user_achievements").select("*").eq("user_id", userId),
    supabase.from("login_sessions").select("*").eq("user_id", userId),
  ]);

  return {
    exported_at: new Date().toISOString(),
    app: `VibeSpace v${APP_VERSION}`,
    account: { id: userId, email: email || null },
    profile: profile || null,
    posts: posts || [],
    comments: comments || [],
    saved_posts: saved || [],
    messages: messages || [],
    stories: stories || [],
    close_friends: closeFriends || [],
    anonymous_questions: anonQuestions || [],
    daily_challenges: challenges || [],
    achievements: achievements || [],
    login_sessions: sessions || [],
  };
}

export function triggerJsonDownload(data: unknown, filename: string) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
