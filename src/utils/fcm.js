import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { ref, set, remove } from "firebase/database";
import { app, db, VAPID_KEY } from "../firebase";
import { triggerPushNotification } from "./notifications";

const TOKEN_STORAGE_KEY = "tapbring_fcm_token";
let messagingInstance = null;
let foregroundUnsub = null;
let lastLocalToastAt = 0;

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
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } catch {}
  }
  return token || null;
}

async function saveTokenToDb(token, { uid, ticketId }) {
  if (!token) return;
  const key = makeTokenKey(token);
  const payload = {
    token,
    updatedAt: Date.now(),
    platform: navigator.userAgent?.slice(0, 120) || "web"
  };

  if (uid) {
    await set(ref(db, `users/${uid}/fcmTokens/${key}`), payload);
  }
  if (ticketId) {
    await set(ref(db, `tickets/${ticketId}/guestFcmTokens/${key}`), payload);
  }
}

// Call on user button tap to prompt OS permission and register token
export async function enablePushNotifications({ uid, ticketId }) {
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
  startForegroundPushListener();
  return { status: "granted", token };
}

// Silent sync on app load / login when permission was already granted
export async function syncExistingPushToken({ uid, ticketId }) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    const token = await fetchDeviceToken();
    if (token) {
      await saveTokenToDb(token, { uid, ticketId });
      startForegroundPushListener();
    }
  } catch (err) {
    console.warn("FCM silent sync skipped:", err?.message || err);
  }
}

// Clean up token from the previous user's record on logout
export async function removeUserPushToken(uid) {
  if (!uid) return;
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return;
    await remove(ref(db, `users/${uid}/fcmTokens/${makeTokenKey(token)}`));
  } catch {}
}

// Route foreground FCM messages to LiveNotificationToast (skipping duplicates)
export async function startForegroundPushListener() {
  if (foregroundUnsub) return;
  const messaging = await getMessagingSafe();
  if (!messaging) return;

  foregroundUnsub = onMessage(messaging, (payload) => {
    const title = payload?.notification?.title || payload?.data?.title;
    const body = payload?.notification?.body || payload?.data?.body || "";
    if (!title) return;

    // Avoid double banner if an active RTDB listener already fired a toast <2s ago
    if (Date.now() - lastLocalToastAt < 2000) return;
    triggerPushNotification(title, body);
  });
}