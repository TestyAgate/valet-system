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
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
    return true;
  }

  // Installed standalone PWA / Android TWA
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://');

  return isStandalone;
}