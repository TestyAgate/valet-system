import { useState, useEffect, useCallback, useRef } from "react";
import { Bell, X } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { SettingsLauncher } from "@capawesome/capacitor-settings-launcher";
import {
  getPushPermissionState,
  enablePushNotifications,
  syncExistingPushToken
} from "../../utils/fcm";
import { getAppPlatform } from "../../utils/platform";
import { useLanguage } from "../../context/LanguageContext";

const DISMISS_KEY = "tapbring_push_prompt_dismissed";
const INITIAL_ASKED_KEY = "tapbring_initial_push_asked";

export default function PushPermissionBanner({ uid, ticketId, introDone = true, stacked = false }) {
  const { t } = useLanguage();
  const isNative = Capacitor.isNativePlatform();
  const platform = getAppPlatform();
  const [visible, setVisible] = useState(false);
  const [permState, setPermState] = useState("default");
  const [busy, setBusy] = useState(false);
  const [viewportOffsetTop, setViewportOffsetTop] = useState(0);
  const initialPromptRanRef = useRef(false);

  const checkPermission = useCallback(
    async ({ allowAutoPrompt = false } = {}) => {
      const perm = await getPushPermissionState();
      setPermState(perm);

      if (perm === "granted") {
        setVisible(false);
        if (uid || ticketId) {
          syncExistingPushToken({ uid, ticketId });
        }
        return;
      }

      if (perm === "unsupported") {
        setVisible(false);
        return;
      }

      if (isNative) {
        if (
          allowAutoPrompt &&
          perm === "default" &&
          !initialPromptRanRef.current &&
          localStorage.getItem(INITIAL_ASKED_KEY) !== "1"
        ) {
          initialPromptRanRef.current = true;
          try {
            localStorage.setItem(INITIAL_ASKED_KEY, "1");
          } catch {}

          const res = await enablePushNotifications({ uid, ticketId });
          if (res.status === "granted") {
            setPermState("granted");
            setVisible(false);
          } else {
            const updated = await getPushPermissionState();
            setPermState(updated);
            setVisible(updated !== "granted");
          }
          return;
        }

        // Keep banner visible on native until notifications are enabled
        setVisible(true);
        return;
      }

      // Web fallback: only show after login or on a live ticket
      if (!uid && !ticketId) {
        setVisible(false);
        return;
      }
      if (perm === "default") {
        const dismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
        setVisible(!dismissed);
      } else {
        setVisible(false);
      }
    },
    [isNative, uid, ticketId]
  );

  // Trigger first-launch native prompt once intro splash finishes, and re-sync on login
  useEffect(() => {
    if (!introDone) return;
    checkPermission({ allowAutoPrompt: isNative });
  }, [introDone, isNative, checkPermission]);

  // Re-check immediately when returning from iOS/Android Settings
  useEffect(() => {
    if (!isNative) return;
    let listenerHandle = null;

    CapApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) {
        checkPermission({ allowAutoPrompt: false });
      }
    })
      .then((handle) => {
        listenerHandle = handle;
      })
      .catch(() => {});

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkPermission({ allowAutoPrompt: false });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (listenerHandle) listenerHandle.remove();
    };
  }, [isNative, checkPermission]);

  // Keep banner pinned when the iOS keyboard opens
  useEffect(() => {
    if (stacked || !visible || typeof window === "undefined" || !window.visualViewport) {
      return undefined;
    }

    const vv = window.visualViewport;
    let rafId = null;

    const syncOffset = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setViewportOffsetTop(Math.max(0, Math.round(vv.offsetTop)));
      });
    };

    syncOffset();
    vv.addEventListener("resize", syncOffset);
    vv.addEventListener("scroll", syncOffset);
    window.addEventListener("scroll", syncOffset, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener("resize", syncOffset);
      vv.removeEventListener("scroll", syncOffset);
      window.removeEventListener("scroll", syncOffset);
    };
  }, [visible, stacked]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const currentPerm = await getPushPermissionState();
      setPermState(currentPerm);

      if (currentPerm === "granted") {
        setVisible(false);
        if (uid || ticketId) syncExistingPushToken({ uid, ticketId });
        return;
      }

      if (isNative && (currentPerm === "denied" || permState === "denied")) {
        try {
          await SettingsLauncher.openNotificationSettings();
        } catch {
          try {
            await SettingsLauncher.openAppSettings();
          } catch {
            // Safe fallback if OEM settings activity is unavailable
          }
        }
        return;
      }

      const res = await enablePushNotifications({ uid, ticketId });
      if (res.status === "granted") {
        setPermState("granted");
        setVisible(false);
      } else {
        const updated = await getPushPermissionState();
        setPermState(updated);
        if (!isNative && updated === "denied") {
          setVisible(false);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setVisible(false);
  };

  if (!visible) return null;

  const deniedCopyKey =
    platform === "ios"
      ? "pushDeniedIos"
      : platform === "android"
        ? "pushDeniedAndroid"
        : "pushDeniedWeb";

  return (
    <div
      style={
        stacked
          ? {
              width: "100%",
              maxWidth: "430px",
              pointerEvents: "auto"
            }
          : {
              position: "fixed",
              top: "calc(10px + env(safe-area-inset-top, 0px))",
              left: "50%",
              transform: `translate3d(-50%, ${viewportOffsetTop}px, 0)`,
              zIndex: 99990,
              width: "calc(100% - 28px)",
              maxWidth: "430px",
              willChange: "transform"
            }
      }
    >
      <div
        className="animate-slide-up"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          padding: "11px 13px",
          borderRadius: "16px",
          background: "rgba(8, 13, 26, 0.94)",
          border: "1.5px solid rgba(16, 185, 129, 0.45)",
          color: "#ffffff",
          boxShadow: "0 14px 32px rgba(0, 0, 0, 0.35)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          fontFamily: "var(--font-ui)"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <span
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "10px",
              background: "rgba(16, 185, 129, 0.18)",
              color: "#34d399",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}
          >
            <Bell size={18} strokeWidth={2.3} />
          </span>
          <div style={{ minWidth: 0, textAlign: "start" }}>
            <div style={{ fontSize: "0.84rem", fontWeight: 800, lineHeight: 1.2 }}>
              {t("pushBannerTitle")}
            </div>
            <div style={{ fontSize: "0.74rem", color: "#94a3b8", fontWeight: 500, marginTop: "2px" }}>
              {permState === "denied" ? t(deniedCopyKey) : t("pushBannerDesc")}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          <button
            type="button"
            onClick={handleEnable}
            disabled={busy}
            className="btn-green"
            style={{
              width: "auto",
              padding: "7px 13px",
              fontSize: "0.78rem",
              borderRadius: "10px",
              boxShadow: "none"
            }}
          >
            {busy ? "..." : isNative && permState === "denied" ? t("openSettingsBtn") : t("enableBtn")}
          </button>
          {!isNative && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label={t("close")}
              style={{
                background: "transparent",
                border: "none",
                color: "#94a3b8",
                padding: "4px",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center"
              }}
            >
              <X size={16} strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}