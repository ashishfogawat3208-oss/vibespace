import { createClient, type User } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

/**
 * Resolves the current user without hanging on slow/offline mobile networks.
 * Reads the cached local session first (instant), then verifies via getUser()
 * with a short timeout fallback.
 */
export async function getSafeUser(timeoutMs = 5000): Promise<User | null> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) return null;

    const userPromise = supabase.auth
      .getUser()
      .then(({ data }) => data.user ?? session.user)
      .catch(() => session.user);

    const timeoutPromise = new Promise<User>((resolve) => {
      setTimeout(() => resolve(session.user), timeoutMs);
    });

    return await Promise.race([userPromise, timeoutPromise]);
  } catch {
    return null;
  }
}
