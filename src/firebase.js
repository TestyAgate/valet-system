import { Capacitor } from "@capacitor/core";
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getDatabase } from "firebase/database";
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

// Web uses reCAPTCHA Enterprise; native iOS/Android require native App Check (App Attest / Play Integrity)
export const appCheck =
  typeof window !== "undefined" && !isNative
    ? initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      })
    : null;

export const db = getDatabase(app);

// Native (iOS/Android) persists across app restarts; Web clears when the tab closes
export const auth = isNative
  ? initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence]
    })
  : initializeAuth(app, {
      persistence: browserSessionPersistence
    });