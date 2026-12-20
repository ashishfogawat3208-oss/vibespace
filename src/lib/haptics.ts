import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

function webVibrate(pattern: number | number[]) {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported environments
  }
}

/**
 * Triggers crisp native Capacitor Haptics inside the Android APK,
 * falling back to Web Vibration API in mobile browsers.
 */
export function vibrateTap(ms = 10) {
  if (Capacitor.isNativePlatform()) {
    const style =
      ms >= 16
        ? ImpactStyle.Heavy
        : ms >= 11
        ? ImpactStyle.Medium
        : ImpactStyle.Light;
    void Haptics.impact({ style }).catch(() => webVibrate(ms));
    return;
  }
  webVibrate(ms);
}

export function vibrateSelection() {
  if (Capacitor.isNativePlatform()) {
    void Haptics.selectionChanged().catch(() => webVibrate(6));
    return;
  }
  webVibrate(6);
}

export function vibrateSuccess() {
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() =>
      webVibrate([12, 30, 18])
    );
    return;
  }
  webVibrate([12, 30, 18]);
}

export function vibrateError() {
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Error }).catch(() =>
      webVibrate([24, 40, 24])
    );
    return;
  }
  webVibrate([24, 40, 24]);
}

export function vibrateHeavy() {
  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() =>
      webVibrate(20)
    );
    return;
  }
  webVibrate(20);
}
