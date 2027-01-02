importScripts("https://www.gstatic.com/firebasejs/13.2.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.2.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBPR7DRnmDBP0IKcA83xwN2-455XEreSuY",
  authDomain: "valet-system-ef398.firebaseapp.com",
  databaseURL: "https://valet-system-ef398-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "valet-system-ef398",
  storageBucket: "valet-system-ef398.firebasestorage.app",
  messagingSenderId: "396451578572",
  appId: "1:396451578572:web:71209464845cfb585fb869"
});

const messaging = firebase.messaging();

// Fallback display only for data-only pushes (prevents duplicate alerts when payload.notification exists)
messaging.onBackgroundMessage((payload) => {
  if (payload?.notification) return;
  const title = payload?.data?.title || "Tapbring";
  const body = payload?.data?.body || "";
  const link = payload?.data?.link || "/?mode=app";

  self.registration.showNotification(title, {
    body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    vibrate: [120, 60, 120],
    tag: payload?.data?.tag || "tapbring-alert",
    renotify: true,
    data: { link }
  });
});

// Focus existing Tapbring window or open the exact ticket link on tap
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawTargetUrl =
    event.notification?.data?.FCM_MSG?.data?.link ||
    event.notification?.data?.link ||
    "/?mode=app";

  let targetUrl = "/?mode=app";
  try {
    const parsed = new URL(String(rawTargetUrl), self.location.origin);
    if (parsed.origin === self.location.origin) {
      targetUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    targetUrl = "/?mode=app";
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});