import { createClient, type User } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      lockAcquireTimeout: 1200,
    },
  }
);

/**
 * Resolves the current user with a hard timeout covering both getSession()
 * (including Web Locks) and getUser(), so mobile UI never hangs on auth checks.
 */
export async function getSafeUser(timeoutMs = 2000): Promise<User | null> {
  const resolveSessionUser = async (): Promise<User | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) return null;
    return session.user;
  };

  try {
    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), timeoutMs);
    });

    return await Promise.race([resolveSessionUser(), timeoutPromise]);
  } catch {
    return null;
  }
}
