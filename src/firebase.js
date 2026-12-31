import { Capacitor } from "@capacitor/core";
import { FirebaseAppCheck } from "@capacitor-firebase/app-check";
import { initializeApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  CustomProvider
} from "firebase/app-check";
import { getDatabase } from "firebase/database";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from "firebase/auth";

export const firebaseConfig = {
  apiKey: "AIzaSyBPR7DRnmDBP0IKcA83xwN2-455XEreSuY",
  authDomain: "valet-system-ef398.firebaseapp.com",
  databaseURL: "https://valet-system-ef398-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "valet-system-ef398",
  storageBucket: "valet-system-ef398.firebasestorage.app",
  messagingSenderId: "396451578572",
  appId: "1:396451578572:web:71209464845cfb585fb869"
};

export const VAPID_KEY =
  "BIZn6i2jsk6Ixmlo19NP-Ht0cVhKZ9SWfb2qiRAb7qdx82fig9MZRGML7nga5zpii23vO7sFxE3hGFJX_97eCOs";

export const RECAPTCHA_ENTERPRISE_SITE_KEY =
  "6Le2hkkuAAAAAPm-9hICepAqPWN0_Z-5OfdkKzQh";

export const app = initializeApp(firebaseConfig);

const isNative = Capacitor.isNativePlatform();

let nativeAppCheckInitPromise = null;

function ensureNativeAppCheckInitialized() {
  if (!nativeAppCheckInitPromise) {
    nativeAppCheckInitPromise = FirebaseAppCheck.initialize({
      debug: false,
      isTokenAutoRefreshEnabled: true
    }).catch((err) => {
      nativeAppCheckInitPromise = null;
      throw err;
    });
  }
  return nativeAppCheckInitPromise;
}

function parseJwtExpiryMs(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof json.exp === "number") return json.exp * 1000;
  } catch {}
  return null;
}

// Web uses Fraud Defense (reCAPTCHA Enterprise); Native iOS/Android use App Attest / Play Integrity
export const appCheck =
  typeof window === "undefined"
    ? null
    : isNative
    ? initializeAppCheck(app, {
        provider: new CustomProvider({
          getToken: async () => {
            await ensureNativeAppCheckInitialized();
            const res = await FirebaseAppCheck.getToken({ forceRefresh: false });
            const expireTimeMillis =
              typeof res?.expireTimeMillis === "number"
                ? res.expireTimeMillis
                : parseJwtExpiryMs(res?.token) || Date.now() + 55 * 60 * 1000;
            return {
              token: res.token,
              expireTimeMillis
            };
          }
        }),
        isTokenAutoRefreshEnabled: true
      })
    : initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      });

export const db = getDatabase(app);
export const functions = getFunctions(app, "europe-west1");
export const storage = getStorage(app);

// Native (iOS/Android) persists across app restarts; Web clears when the tab closes
export const auth = isNative
  ? initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence]
    })
  : initializeAuth(app, {
      persistence: browserSessionPersistence
    });