import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { ref, get } from 'firebase/database';
import { db } from '../firebase.js';
import { BRAND_CONFIG } from '../config/brandConfig.js';
import { isNativeApp } from './platform.js';

const DEFAULT_TIMEOUT_MS = 4000;
const DISMISS_STORAGE_PREFIX = 'tapbring_soft_update_dismissed_';
const ALLOWED_HTTPS_HOSTS = new Set([
  'apps.apple.com',
  'play.google.com',
  'tapbring.com'
]);
const ALLOWED_NATIVE_PROTOCOLS = new Set(['itms-apps:', 'market:']);

export function parseBuildNumber(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    return null;
  }
  return num;
}

export function getFallbackStoreUrl(platform) {
  if (platform === 'ios') return BRAND_CONFIG.appStoreUrl;
  if (platform === 'android') return BRAND_CONFIG.playStoreUrl;
  return BRAND_CONFIG.domain;
}

export function sanitizeStoreUrl(rawUrl, platform) {
  const fallback = getFallbackStoreUrl(platform);
  if (typeof rawUrl !== 'string') return fallback;

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 300) return fallback;

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      ALLOWED_HTTPS_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return parsed.toString();
    }
    if (ALLOWED_NATIVE_PROTOCOLS.has(parsed.protocol)) {
      return trimmed;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

export function sanitizeRemoteMessage(rawMessage) {
  if (typeof rawMessage !== 'string') return null;
  const trimmed = rawMessage.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 300);
}

export function evaluateVersionGate({ currentBuild, remoteConfig, platform }) {
  const build = parseBuildNumber(currentBuild);
  if (build === null || build <= 0) {
    return { status: 'ok', reason: 'invalid_current_build', platform };
  }

  if (!remoteConfig || typeof remoteConfig !== 'object') {
    return {
      status: 'ok',
      reason: 'missing_config',
      platform,
      currentBuild: build
    };
  }

  const minBuild = parseBuildNumber(remoteConfig.minBuild) ?? 0;
  const recommendedBuild = parseBuildNumber(remoteConfig.recommendedBuild) ?? 0;
  const storeUrl = sanitizeStoreUrl(remoteConfig.storeUrl, platform);
  const message = sanitizeRemoteMessage(remoteConfig.message);

  if (minBuild > 0 && build < minBuild) {
    return {
      status: 'hard',
      platform,
      currentBuild: build,
      minBuild,
      recommendedBuild,
      storeUrl,
      message
    };
  }

  if (recommendedBuild > 0 && build < recommendedBuild) {
    return {
      status: 'soft',
      platform,
      currentBuild: build,
      minBuild,
      recommendedBuild,
      storeUrl,
      message
    };
  }

  return {
    status: 'ok',
    platform,
    currentBuild: build,
    minBuild,
    recommendedBuild,
    storeUrl,
    message
  };
}

export function getDismissedRecommendedBuild(platform) {
  if (typeof window === 'undefined' || !platform) return 0;
  try {
    const raw = window.localStorage.getItem(`${DISMISS_STORAGE_PREFIX}${platform}`);
    return parseBuildNumber(raw) ?? 0;
  } catch {
    return 0;
  }
}

export function setDismissedRecommendedBuild(platform, recommendedBuild) {
  if (typeof window === 'undefined' || !platform) return;
  const parsed = parseBuildNumber(recommendedBuild);
  if (!parsed || parsed <= 0) return;
  try {
    window.localStorage.setItem(`${DISMISS_STORAGE_PREFIX}${platform}`, String(parsed));
  } catch {
    // Ignore storage quota or restricted WebView storage errors
  }
}

export function isSoftUpdateDismissed(platform, recommendedBuild) {
  const target = parseBuildNumber(recommendedBuild) ?? 0;
  if (target <= 0) return false;
  return getDismissedRecommendedBuild(platform) >= target;
}

export function withTimeout(promise, timeoutMs = DEFAULT_TIMEOUT_MS) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error('version_gate_timeout'));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  });
}

export function getNativePlatformIfSupported() {
  if (!isNativeApp()) return null;
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'ios' || platform === 'android') {
      return platform;
    }
  } catch {
    return null;
  }
  return null;
}

export async function checkNativeAppVersion({ timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const platform = getNativePlatformIfSupported();
  if (!platform) {
    return { ok: false, skipped: true, status: 'ok' };
  }

  let currentBuild;
  let appVersion;
  try {
    const info = await CapApp.getInfo();
    currentBuild = parseBuildNumber(Number(info?.build));
    appVersion = typeof info?.version === 'string' ? info.version.trim() : '';
  } catch {
    return { ok: false, status: 'ok', reason: 'app_info_unavailable', platform };
  }

  if (!currentBuild || currentBuild <= 0) {
    return { ok: false, status: 'ok', reason: 'invalid_current_build', platform };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      status: 'ok',
      reason: 'offline',
      platform,
      currentBuild,
      appVersion
    };
  }

  try {
    const snap = await withTimeout(
      get(ref(db, `appConfig/clientVersions/${platform}`)),
      timeoutMs
    );

    if (!snap.exists()) {
      return {
        ok: true,
        status: 'ok',
        reason: 'missing_node',
        platform,
        currentBuild,
        appVersion
      };
    }

    const evaluation = evaluateVersionGate({
      currentBuild,
      remoteConfig: snap.val(),
      platform
    });

    return {
      ok: true,
      appVersion,
      ...evaluation
    };
  } catch {
    return {
      ok: false,
      status: 'ok',
      reason: 'fetch_failed',
      platform,
      currentBuild,
      appVersion
    };
  }
}
