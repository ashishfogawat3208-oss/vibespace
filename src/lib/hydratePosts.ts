import type { FeedPostItem } from "@/components/FeedPost";
import { supabase } from "@/lib/supabase";

/**
 * Merges the latest live username & avatar from `profiles` into fetched posts
 * so homepage, feed, explore, saved, and search always display updated photos.
 */
export async function hydratePostAuthors(
  posts: FeedPostItem[]
): Promise<FeedPostItem[]> {
  if (!posts.length) return posts;

  const userIds = Array.from(
    new Set(posts.map((p) => p.user_id).filter(Boolean))
  );
  if (!userIds.length) return posts;

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, username, avatar")
    .in("id", userIds);

  if (!profiles?.length) return posts;

  const profileMap = new Map(profiles.map((pr) => [pr.id, pr]));

  return posts.map((post) => {
    const profile = profileMap.get(post.user_id);
    if (!profile) return post;
    return {
      ...post,
      username: profile.username || post.username,
      avatar: profile.avatar || post.avatar,
    };
  });
}
