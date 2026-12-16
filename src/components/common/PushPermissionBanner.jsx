import { useState, useEffect, useRef } from "react";
import { Bell, X } from "lucide-react";
import {
  getPushPermissionState,
  enablePushNotifications,
  syncExistingPushToken,
  removeUserPushToken
} from "../../utils/fcm";

const DISMISS_KEY = "tapbring_push_prompt_dismissed";

export default function PushPermissionBanner({ uid, ticketId }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const prevUidRef = useRef(uid);

  // Clean up old user's device token on sign-out
  useEffect(() => {
    const prevUid = prevUidRef.current;
    if (prevUid && !uid) {
      removeUserPushToken(prevUid);
    }
    prevUidRef.current = uid;
  }, [uid]);

  // Sync automatically if already granted, or show prompt when logged in / viewing ticket
  // Replace the second useEffect with:
  useEffect(() => {
    if (!uid && !ticketId) {
      setVisible(false);
      return;
    }

    let active = true;
    (async () => {
      const perm = await getPushPermissionState();
      if (!active) return;

      if (perm === "granted") {
        setVisible(false);
        syncExistingPushToken({ uid, ticketId });
      } else if (perm === "default") {
        const dismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
        if (!dismissed) setVisible(true);
      } else {
        setVisible(false);
      }
    })();

    return () => { active = false; };
  }, [uid, ticketId]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const res = await enablePushNotifications({ uid, ticketId });
      if (res.status === "granted" || res.status === "denied") {
        setVisible(false);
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

  return (
    <div
      style={{
        position: "fixed",
        top: "max(12px, env(safe-area-inset-top))",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 99990,
        width: "calc(100% - 28px)",
        maxWidth: "430px"
      }}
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
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "0.84rem", fontWeight: 800, lineHeight: 1.2 }}>
              Enable Lock-Screen Alerts
            </div>
            <div style={{ fontSize: "0.74rem", color: "#94a3b8", fontWeight: 500, marginTop: "2px" }}>
              Get instant updates even when closed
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
            {busy ? "..." : "Enable"}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss"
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
        </div>
      </div>
    </div>
  );
}