export const PRIVACY_PIN_KEY = "vibespace_privacy_pin";
export const PRIVACY_AUTOLOCK_KEY = "vibespace_privacy_autolock";
export const PRIVACY_CURTAIN_KEY = "vibespace_privacy_curtain";
export const PRIVACY_SEC_QUESTION_KEY = "vibespace_privacy_sec_q";
export const PRIVACY_SEC_ANSWER_KEY = "vibespace_privacy_sec_a";
export const PRIVACY_PIN_ATTEMPTS_KEY = "vibespace_privacy_attempts";
export const MAX_PIN_ATTEMPTS = 5;

export const SECURITY_QUESTIONS = [
  "What was the name of your first pet?",
  "What city were you born in?",
  "What was your first school's name?",
  "What is your favorite childhood memory?",
  "What is your mother's maiden name?",
] as const;

export function normalizeSecurityAnswer(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function hashSecurityAnswer(raw: string): Promise<string> {
  const normalized = `vibespace-sec-v1:${normalizeSecurityAnswer(raw)}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    try {
      const buf = new TextEncoder().encode(normalized);
      const digest = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // Fallback below
    }
  }
  // Lightweight deterministic fallback hash
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb-${(h >>> 0).toString(16)}`;
}

export function setNativeScreenSecure(blockCapture: boolean) {
  try {
    window.VibeNativePrivacy?.setScreenSecure?.(blockCapture);
  } catch {
    // Ignore bridge errors on web
  }
}

export function setNativePrivacyCurtain(enabled: boolean) {
  try {
    window.VibeNativePrivacy?.setPrivacyCurtain?.(enabled);
  } catch {
    // Ignore bridge errors on web
  }
}

export function dispatchPostOwnershipShield(allowCapture: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("vibespace:post-shield", { detail: { allow: allowCapture } })
  );
}
