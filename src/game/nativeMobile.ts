import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function initNativeMobile(): Promise<void> {
  if (!isNativeMobileApp()) return;
  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // ignore orientation lock failure on unsupported devices
  }
  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.hide();
  } catch {
    // ignore status bar errors
  }
}

export function triggerHaptic(level: 'light' | 'medium' | 'heavy' = 'light'): void {
  if (isNativeMobileApp()) {
    const style =
      level === 'heavy'
        ? ImpactStyle.Heavy
        : level === 'medium'
          ? ImpactStyle.Medium
          : ImpactStyle.Light;
    void Haptics.impact({ style }).catch(() => {});
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(level === 'heavy' ? 24 : level === 'medium' ? 14 : 8);
    }
  } catch {
    // ignore vibration failure
  }
}

/**
 * Registers Android hardware/gesture back button handler inside Capacitor APK/AAB.
 * Callback returns true if handled in-app (e.g. close GPS/pause), false to exit app.
 */
export function registerNativeBackButton(onBack: () => boolean): () => void {
  if (!isNativeMobileApp()) {
    return () => {};
  }
  let handle: { remove: () => Promise<void> } | null = null;
  void CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.exitApp();
    }
  }).then((listener) => {
    handle = listener;
  });

  return () => {
    void handle?.remove();
  };
}
