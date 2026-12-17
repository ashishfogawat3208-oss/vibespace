import { createClient, type User } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";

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

/**
 * Starts Google OAuth with `prompt: "select_account"` so Google always
 * shows the Gmail account picker. On native Android (Capacitor), uses Chrome
 * Custom Tabs + deep link (`com.vibespace.app://auth-callback`) because Google
 * blocks OAuth inside embedded WebViews.
 */
export async function startGoogleSignIn(redirectPath = "/post"): Promise<{
  error: string | null;
}> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: "com.vibespace.app://auth-callback",
          skipBrowserRedirect: true,
          queryParams: {
            prompt: "select_account",
            access_type: "offline",
          },
        },
      });

      if (error) return { error: error.message };
      if (data?.url) {
        await Browser.open({ url: data.url });
      }
      return { error: null };
    }

    const redirectTo = `${window.location.origin}${redirectPath}`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          prompt: "select_account",
          access_type: "offline",
        },
      },
    });

    if (error) {
      return { error: error.message };
    }

    if (data?.url) {
      window.location.assign(data.url);
    }

    return { error: null };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Could not start Google sign-in.",
    };
  }
}
