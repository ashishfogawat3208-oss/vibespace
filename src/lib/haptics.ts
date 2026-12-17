/**
 * Triggers a light tactile vibration on supported Android/mobile devices.
 */
export function vibrateTap(ms = 10) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported environments
  }
}
