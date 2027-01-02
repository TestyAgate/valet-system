import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { FirebaseMessaging } from "@capacitor-firebase/messaging";
import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { signOut as firebaseSignOut } from "firebase/auth";
import { ref, set, remove } from "firebase/database";
import { app, auth, db, VAPID_KEY } from "../firebase";
import {
  triggerPushNotification,
  dispatchNotificationAction,
  clearAllNotificationInboxes
} from "./notifications";

const TOKEN_STORAGE_KEY = "tapbring_fcm_token";
const LAST_UID_STORAGE_KEY = "tapbring_fcm_uid";
const FCM_STORAGE_PREFIX = "tapbring_fcm_";
const isNative = () => Capacitor.isNativePlatform();

function getFcmStorage() {
  if (typeof window === "undefined") return null;
  try {
    return isNative() ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function readFcmStorage(key) {
  try {
    return getFcmStorage()?.getItem(key) || null;
  } catch {
    return null;
  }
}

function writeFcmStorage(key, value) {
  try {
    getFcmStorage()?.setItem(key, value);
  } catch {
    // Ignore restricted WebView storage errors
  }
}

function removeFcmStorage(key) {
  try {
    getFcmStorage()?.removeItem(key);
  } catch {
    // Ignore restricted WebView storage errors
  }
}

function clearAllFcmMetadata() {
  if (typeof window === "undefined") return;
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const keysToRemove = [];
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k && k.startsWith(FCM_STORAGE_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => store.removeItem(k));
    } catch {
      // Ignore restricted WebView storage errors
    }
  }
}

let messagingInstance = null;
let foregroundUnsub = null;
let nativeListenersBound = false;
let lastLocalToastAt = 0;
let androidChannelReady = false;
let lastSyncContext = null;

async function ensureAndroidNotificationChannel() {
  if (androidChannelReady || Capacitor.getPlatform() !== "android") return;
  try {
    await FirebaseMessaging.createChannel({
      id: "tapbring_alerts",
      name: "Tapbring Valet Alerts",
      description: "Live vehicle status, retrieval requests, and concierge alerts",
      importance: 4,
      visibility: 1,
      sound: "default",
      vibration: true
    });
    androidChannelReady = true;
  } catch (err) {
    console.error("Android channel setup failed:", err?.message || err);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("sky-valet-notify", () => {
    lastLocalToastAt = Date.now();
  });
}

function makeTokenKey(token) {
  let hash = 0;
  for (let i = 0; i < token.length; i++) {
    hash = (hash * 31 + token.charCodeAt(i)) | 0;
  }
  const safeTail = token.slice(-16).replace(/[^a-zA-Z0-9_-]/g, "_");
  return `tok_${Math.abs(hash).toString(36)}_${safeTail}`;
}

function shouldAcceptPushForCurrentRole(data = {}) {
  const activeRole = typeof window !== "undefined" ? window.__tapbringActiveRole : null;
  const targetRole = data?.targetRole || null;

  if (activeRole === "developer") {
    return targetRole === "developer";
  }
  if (targetRole === "developer") {
    return false;
  }
  if (!targetRole) return true;
  if (targetRole === "customer") {
    return !activeRole || activeRole === "customer";
  }
  if (!activeRole || activeRole === "customer") {
    return false;
  }
  if (targetRole === "staff" || activeRole === "master_admin" || activeRole === "group_admin") {
    return true;
  }
  return activeRole === targetRole;
}

async function getMessagingSafe() {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return null;
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;
  if (!messagingInstance) {
    messagingInstance = getMessaging(app);
  }
  return messagingInstance;
}

async function fetchDeviceToken() {
  if (isNative()) {
    const { token } = await FirebaseMessaging.getToken();
    if (token) {
      writeFcmStorage(TOKEN_STORAGE_KEY, token);
    }
    return token || null;
  }

  const messaging = await getMessagingSafe();
  if (!messaging) return null;

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
    scope: "/"
  });
  await navigator.serviceWorker.ready;

  const token = await getToken(messaging, {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: registration
  });

  if (token) {
    writeFcmStorage(TOKEN_STORAGE_KEY, token);
  }
  return token || null;
}

async function saveTokenToDb(token, { uid, ticketId }) {
  if (!token) return;
  const key = makeTokenKey(token);
  const payload = {
    token,
    updatedAt: Date.now(),
    platform: isNative() ? Capacitor.getPlatform() : (navigator.userAgent?.slice(0, 120) || "web")
  };

  if (uid) {
    try {
      const prevUid = readFcmStorage(LAST_UID_STORAGE_KEY);
      if (prevUid && prevUid !== uid) {
        await remove(ref(db, `users/${prevUid}/fcmTokens/${key}`)).catch(() => { });
      }
      writeFcmStorage(LAST_UID_STORAGE_KEY, uid);
    } catch {
      // Ignore storage access errors
    }
    await set(ref(db, `users/${uid}/fcmTokens/${key}`), payload);
  }
  if (ticketId && !uid) {
    await set(ref(db, `tickets/${ticketId}/guestFcmTokens/${key}`), payload);
  }
}

export async function getPushPermissionState() {
  if (isNative()) {
    try {
      const { receive } = await FirebaseMessaging.checkPermissions();
      if (receive === "granted") return "granted";
      if (receive === "denied") return "denied";
      return "default";
    } catch {
      return "unsupported";
    }
  }
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function enablePushNotifications({ uid, ticketId } = {}) {
  if (uid || ticketId) {
    lastSyncContext = { uid, ticketId };
  }

  if (isNative()) {
    try {
      const { receive } = await FirebaseMessaging.requestPermissions();
      if (receive !== "granted") return { status: receive };

      await ensureAndroidNotificationChannel();

      try {
        const token = await fetchDeviceToken();
        if (token && (uid || ticketId)) {
          await saveTokenToDb(token, { uid, ticketId });
        }
        await startForegroundPushListener();
        return { status: "granted", token: token || null };
      } catch (tokenErr) {
        console.error("Native FCM token sync failed:", tokenErr?.message || tokenErr);
        return { status: "granted", token: null };
      }
    } catch (err) {
      console.error("Native FCM enable failed:", err?.message || err);
      return { status: "failed" };
    }
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    return { status: "unsupported" };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return { status: permission };
  }

  const token = await fetchDeviceToken();
  if (!token) return { status: "failed" };

  await saveTokenToDb(token, { uid, ticketId });
  await startForegroundPushListener();
  return { status: "granted", token };
}

export async function syncExistingPushToken({ uid, ticketId }) {
  if (uid || ticketId) {
    lastSyncContext = { uid, ticketId };
  }

  let perm = await getPushPermissionState();

  // On Android, automatically request POST_NOTIFICATIONS when a signed-in user hasn't decided yet
  if (isNative() && Capacitor.getPlatform() === "android" && perm === "default" && uid) {
    try {
      const { receive } = await FirebaseMessaging.requestPermissions();
      perm = receive === "granted" ? "granted" : receive;
    } catch (err) {
      console.error("Android permission request failed:", err?.message || err);
    }
  }

  if (perm !== "granted") return;

  try {
    await ensureAndroidNotificationChannel();
    const token = await fetchDeviceToken();
    if (token) {
      await saveTokenToDb(token, { uid, ticketId });
      await startForegroundPushListener();
    }
  } catch (err) {
    console.error("FCM silent sync failed:", err?.message || err);
  }
}

export async function removeUserPushToken(uid) {
  if (!uid) return;
  try {
    let token = readFcmStorage(TOKEN_STORAGE_KEY);
    if (!token) {
      token = await fetchDeviceToken().catch(() => null);
    }
    if (!token) return;
    await remove(ref(db, `users/${uid}/fcmTokens/${makeTokenKey(token)}`));
    if (readFcmStorage(LAST_UID_STORAGE_KEY) === uid) {
      removeFcmStorage(LAST_UID_STORAGE_KEY);
    }
  } catch {
    // Ignore cleanup errors on sign-out
  }
}

export async function signOutAndUnbindPush() {
  lastSyncContext = null;
  try {
    const uid = auth.currentUser?.uid || readFcmStorage(LAST_UID_STORAGE_KEY);
    if (uid) {
      await removeUserPushToken(uid);
    }
  } catch {
    // Ignore unbind errors during sign-out
  }
  clearAllFcmMetadata();
  clearAllNotificationInboxes();
  await firebaseSignOut(auth);
}

export async function initNativePushListeners() {
  if (!isNative() || nativeListenersBound) return;
  nativeListenersBound = true;

  await ensureAndroidNotificationChannel();

  await FirebaseMessaging.addListener("tokenReceived", async (event) => {
    const token = event?.token;
    if (!token) return;
    writeFcmStorage(TOKEN_STORAGE_KEY, token);
    const ctx = lastSyncContext || (auth.currentUser?.uid ? { uid: auth.currentUser.uid } : null);
    if (ctx) {
      await saveTokenToDb(token, ctx).catch((err) => {
        console.error("Failed saving refreshed FCM token:", err?.message || err);
      });
    }
  });

  await CapApp.addListener("appStateChange", ({ isActive }) => {
    if (!isActive) return;
    const ctx = lastSyncContext || (auth.currentUser?.uid ? { uid: auth.currentUser.uid } : null);
    if (ctx) {
      syncExistingPushToken(ctx);
    }
  });

  await FirebaseMessaging.addListener("notificationReceived", (event) => {
    const n = event?.notification;
    const data = n?.data || event?.data || {};
    if (!shouldAcceptPushForCurrentRole(data)) return;
    const title = n?.title || data.title;
    const body = n?.body || data.body || "";
    if (!title) return;
    if (Date.now() - lastLocalToastAt < 2000) return;
    triggerPushNotification(title, body, data);
  });

  await FirebaseMessaging.addListener("notificationActionPerformed", (event) => {
    const data = event?.notification?.data || event?.data || {};
    dispatchNotificationAction(data);
  });
}

export async function startForegroundPushListener() {
  if (isNative()) {
    await initNativePushListeners();
    return;
  }

  if (foregroundUnsub) return;
  const messaging = await getMessagingSafe();
  if (!messaging) return;

  foregroundUnsub = onMessage(messaging, (payload) => {
    const data = payload?.data || {};
    if (!shouldAcceptPushForCurrentRole(data)) return;
    const title = payload?.notification?.title || data.title;
    const body = payload?.notification?.body || data.body || "";
    if (!title) return;

    if (Date.now() - lastLocalToastAt < 2000) return;
    triggerPushNotification(title, body, data);
  });
}