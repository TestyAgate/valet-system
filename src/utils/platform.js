import { Capacitor } from '@capacitor/core';

export function getAppPlatform() {
  if (typeof window === 'undefined') return 'web';
  try {
    const platform = Capacitor?.getPlatform?.();
    if (platform === 'ios' || platform === 'android' || platform === 'web') {
      return platform;
    }
  } catch {
    // Fallback to runtime window bridge check below
  }
  const winPlatform = window.Capacitor?.getPlatform?.();
  if (winPlatform === 'ios' || winPlatform === 'android' || winPlatform === 'web') {
    return winPlatform;
  }
  return 'web';
}

export function isNativeApp() {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform()) {
      return true;
    }
  } catch {
    // Fallback to runtime window/protocol checks below
  }
  if (window.Capacitor?.isNativePlatform?.()) {
    return true;
  }
  return window.location.protocol === 'capacitor:';
}

export function detectAppMode() {
  if (typeof window === 'undefined') return false;

  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'app') {
    sessionStorage.setItem('sky_force_app_mode', '1');
    return true;
  }
  if (params.get('mode') === 'web') {
    sessionStorage.removeItem('sky_force_app_mode');
    return false;
  }
  if (sessionStorage.getItem('sky_force_app_mode') === '1') return true;

  // Native Capacitor shell
  if (isNativeApp()) {
    return true;
  }

  // Installed standalone PWA / Android TWA
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://');

  return isStandalone;
}