import { useState, useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { X } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brandConfig';

export const NOTIF_INBOX_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
let pendingNotificationAction = null;

const NOTIF_INBOX_PREFIX = 'tapbring_notif_inbox_';

function getInboxStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return Capacitor.isNativePlatform() ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function getActiveUid(explicitUid) {
  if (explicitUid) return explicitUid;
  if (typeof window !== 'undefined' && window.__tapbringActiveUid) {
    return window.__tapbringActiveUid;
  }
  return 'guest';
}

function getInboxStorageKey(uid) {
  return `${NOTIF_INBOX_PREFIX}${getActiveUid(uid)}`;
}

function emitInboxUpdated(uid) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('tapbring-inbox-updated', { detail: { uid: getActiveUid(uid) } })
  );
}

export function getNotificationInbox(uid) {
  const store = getInboxStorage();
  if (!store) return [];
  const key = getInboxStorageKey(uid);
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - NOTIF_INBOX_TTL_MS;
    const fresh = parsed.filter((item) => item && typeof item.createdAt === 'number' && item.createdAt > cutoff);
    if (fresh.length !== parsed.length) {
      store.setItem(key, JSON.stringify(fresh));
    }
    return fresh;
  } catch {
    return [];
  }
}

export function addNotificationToInbox(uid, { id, title, body = '', action = null }) {
  const store = getInboxStorage();
  if (!store || !title) return id || null;
  const key = getInboxStorageKey(uid);
  const current = getNotificationInbox(uid);
  const now = Date.now();

  // Prevent duplicate entries if local listener + FCM fire together within 3s
  const dup = current.find(
    (item) => item.title === title && item.body === body && now - item.createdAt < 3000
  );
  if (dup) return dup.id;

  const entryId = id || `n_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const next = [
    {
      id: entryId,
      title,
      body,
      action: action || null,
      createdAt: now,
      read: false
    },
    ...current
  ].slice(0, 40);

  try {
    store.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  emitInboxUpdated(uid);
  return entryId;
}

export function removeNotificationFromInbox(uid, notifId) {
  const store = getInboxStorage();
  if (!store || !notifId) return;
  const key = getInboxStorageKey(uid);
  const current = getNotificationInbox(uid);
  const next = current.filter((item) => item.id !== notifId);
  try {
    store.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  emitInboxUpdated(uid);
}

export function markNotificationInboxRead(uid) {
  const store = getInboxStorage();
  if (!store) return;
  const key = getInboxStorageKey(uid);
  const current = getNotificationInbox(uid);
  const next = current.map((item) => ({ ...item, read: true }));
  try {
    store.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  emitInboxUpdated(uid);
}

export function clearNotificationInbox(uid) {
  const store = getInboxStorage();
  if (!store) return;
  const key = getInboxStorageKey(uid);
  try {
    store.setItem(key, JSON.stringify([]));
  } catch {
    // Ignore storage quota errors
  }
  emitInboxUpdated(uid);
}

export function clearAllNotificationInboxes() {
  if (typeof window === 'undefined') return;
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const keysToRemove = [];
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k && k.startsWith(NOTIF_INBOX_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => store.removeItem(k));
    } catch {
      // Ignore storage access errors
    }
  }
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [880, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.24);
    });
  } catch {
    // Ignore if browser blocks audio before user interaction
  }
}

export function normalizeNotificationAction(raw) {
  if (!raw || typeof raw !== 'object') return null;

  let ticketId = raw.ticketId || raw.ticket || null;
  if (!ticketId && typeof raw.link === 'string' && raw.link.includes('ticket=')) {
    const qs = raw.link.split('?')[1] || '';
    ticketId = new URLSearchParams(qs).get('ticket');
  }

  const action = {
    type: raw.type || (ticketId ? 'ticket' : null),
    ticketId: ticketId || null,
    targetRole: raw.targetRole || null,
    tab: raw.tab || null,
    route: raw.route || null,
    link: raw.link || null,
    title: raw.title || null,
    body: raw.body || null
  };

  if (!action.type && !action.ticketId && !action.tab && !action.route && !action.link) {
    return null;
  }
  return action;
}

export function consumePendingNotificationAction() {
  const action = pendingNotificationAction;
  pendingNotificationAction = null;
  return action;
}

export function dispatchNotificationAction(rawAction) {
  const action = normalizeNotificationAction(rawAction);
  if (!action || typeof window === 'undefined') return;

  pendingNotificationAction = action;
  window.dispatchEvent(
    new CustomEvent('tapbring-notification-action', { detail: action })
  );
}
if (typeof window !== 'undefined') {
  window.__tapbringReceiveNativeAction = (rawAction) => {
    dispatchNotificationAction(rawAction);
    return true;
  };
}

export function triggerPushNotification(title, body = '', action = null) {
  if (!title) return;
  if (typeof window !== 'undefined' && window.__tapbringActiveRole === 'developer') return;

  const normalized = normalizeNotificationAction(
    action ? { ...action, title, body } : null
  );

  const notifId = addNotificationToInbox(null, { title, body, action: normalized });

  window.dispatchEvent(
    new CustomEvent('sky-valet-notify', {
      detail: { id: notifId, title, body, action: normalized }
    })
  );

  playNotificationChime();

  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate([35, 30, 35]);
  }

  // Web-only OS notification when browser tab is in the background
  if (
    !Capacitor.isNativePlatform() &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted' &&
    document.hidden
  ) {
    try {
      new Notification(title, { body, icon: '/icon-192.png' });
    } catch {
      // Ignore on unsupported mobile browsers
    }
  }
}

export function LiveNotificationToast({ isAppMode = false }) {
  const [toast, setToast] = useState(null);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const hideTimerRef = useRef(null);
  const clearTimerRef = useRef(null);
  const touchStartYRef = useRef(0);
  const touchMaxMoveRef = useRef(0);
  const handledByTouchRef = useRef(false);

  const dismiss = () => {
    clearTimeout(hideTimerRef.current);
    clearTimeout(clearTimerRef.current);
    setVisible(false);
    setExpanded(false);
    setDragY(0);
    setDragging(false);
    clearTimerRef.current = setTimeout(() => setToast(null), 300);
  };

  // Tapping the notification removes it from the 24h inbox and runs its action
  const runTapAction = () => {
    if (toast?.id) {
      removeNotificationFromInbox(null, toast.id);
    }
    if (toast?.action) {
      dispatchNotificationAction(toast.action);
    }
    dismiss();
  };

  const handleClick = () => {
    if (handledByTouchRef.current) {
      handledByTouchRef.current = false;
      return;
    }
    if (touchMaxMoveRef.current >= 14) return;
    runTapAction();
  };

  useEffect(() => {
    const onNotify = (e) => {
      if (window.__tapbringActiveRole === 'developer') return;
      const detail = e.detail || {};
      if (!detail.title) return;

      clearTimeout(hideTimerRef.current);
      clearTimeout(clearTimerRef.current);

      setExpanded(false);
      setDragY(0);
      setDragging(false);
      setToast({
        id: detail.id || `n_${Date.now()}`,
        title: detail.title,
        body: detail.body || '',
        action: detail.action || null
      });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });

      hideTimerRef.current = setTimeout(() => {
        dismiss();
      }, 4500);
    };

    window.addEventListener('sky-valet-notify', onNotify);
    return () => {
      window.removeEventListener('sky-valet-notify', onNotify);
      clearTimeout(hideTimerRef.current);
      clearTimeout(clearTimerRef.current);
    };
  }, []);

  if (!toast) return null;

  const hasAction = Boolean(toast.action);

  // DESKTOP / WEBSITE TOAST STYLE (?mode=web across Admin, Valet, Customer, etc.)
  if (!isAppMode) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        onClick={handleClick}
        style={{
          position: 'fixed',
          top: '20px',
          insetInlineEnd: '20px',
          transform: visible ? 'translateX(0) scale(1)' : 'translateX(24px) scale(0.97)',
          opacity: visible ? 1 : 0,
          transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease',
          zIndex: 999999,
          width: '370px',
          maxWidth: 'calc(100vw - 32px)',
          cursor: 'pointer',
          userSelect: 'none'
        }}
      >
        <div
          style={{
            background: 'var(--card-bg, #ffffff)',
            color: 'var(--text-main, #0f172a)',
            border: '1px solid var(--card-border, #e2e8f0)',
            borderInlineStart: '4px solid var(--accent-green, #10b981)',
            borderRadius: '14px',
            padding: '14px 16px',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.18)',
            fontFamily: 'var(--font-ui)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px'
          }}
        >
          <img
            src="/icon-192.png"
            alt={BRAND_CONFIG.appName}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9px',
              objectFit: 'cover',
              flexShrink: 0
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.8px', color: 'var(--accent-green, #10b981)', textTransform: 'uppercase' }}>
                {BRAND_CONFIG.appName}
              </span>
              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted, #64748b)' }}>
                now
              </span>
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main, #0f172a)', lineHeight: 1.3 }}>
              {toast.title}
            </div>
            {toast.body && (
              <div
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 500,
                  color: 'var(--text-muted, #475569)',
                  lineHeight: 1.4,
                  marginTop: '3px'
                }}
              >
                {toast.body}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted, #64748b)',
              cursor: 'pointer',
              padding: '2px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <X size={16} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    );
  }

  // MOBILE APP PILL STYLE (?mode=app & Native iOS/Android)
  return (
    <div
      role="alert"
      aria-live="assertive"
      onClick={handleClick}
      onTouchStart={(e) => {
        touchStartYRef.current = e.touches[0].clientY;
        touchMaxMoveRef.current = 0;
        handledByTouchRef.current = false;
        setDragging(true);
      }}
      onTouchMove={(e) => {
        const deltaY = e.touches[0].clientY - touchStartYRef.current;
        touchMaxMoveRef.current = Math.max(touchMaxMoveRef.current, Math.abs(deltaY));
        if (deltaY < 0) {
          setDragY(deltaY);
        } else {
          setDragY(Math.min(deltaY * 0.45, 42));
        }
      }}
      onTouchEnd={(e) => {
        const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
        setDragging(false);
        setDragY(0);

        if (deltaY < -24) {
          // Swipe up hides banner ONLY — keeps notification in 24h bell inbox
          handledByTouchRef.current = true;
          dismiss();
        } else if (deltaY > 24) {
          handledByTouchRef.current = true;
          clearTimeout(hideTimerRef.current);
          setExpanded(true);
        } else if (touchMaxMoveRef.current < 14) {
          handledByTouchRef.current = true;
          runTapAction();
        }
      }}
      style={{
        position: 'fixed',
        top: 'max(12px, env(safe-area-inset-top))',
        left: '50%',
        transform: visible
          ? `translate(-50%, ${dragY}px) scale(1)`
          : 'translate(-50%, -140%) scale(0.96)',
        opacity: visible ? 1 : 0,
        transition: dragging
          ? 'none'
          : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease',
        zIndex: 999999,
        width: 'calc(100% - 24px)',
        maxWidth: '420px',
        cursor: 'pointer',
        userSelect: 'none',
        touchAction: 'none'
      }}
    >
      <div
        style={{
          background: 'rgba(15, 23, 42, 0.94)',
          backdropFilter: 'blur(22px)',
          WebkitBackdropFilter: 'blur(22px)',
          border: expanded
            ? '1px solid rgba(52, 211, 153, 0.4)'
            : '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: '20px',
          padding: '13px 15px 10px 14px',
          boxShadow: '0 18px 42px rgba(0, 0, 0, 0.38)',
          color: '#ffffff',
          fontFamily: 'var(--font-ui)',
          transition: 'border-color 0.25s ease'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <img
            src="/icon-192.png"
            alt={BRAND_CONFIG.appName}
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              objectFit: 'cover',
              flexShrink: 0,
              boxShadow: '0 2px 8px rgba(0,0,0,0.25)'
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.9px', color: '#34d399', textTransform: 'uppercase' }}>
                {BRAND_CONFIG.appName.toUpperCase()}
              </span>
              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#94a3b8' }}>
                {expanded ? 'Expanded' : 'now'}
              </span>
            </div>
            <div style={{ fontSize: '0.94rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.25 }}>
              {toast.title}
            </div>
            {toast.body && (
              <div
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 500,
                  color: '#cbd5e1',
                  lineHeight: 1.4,
                  marginTop: '3px',
                  whiteSpace: expanded ? 'pre-wrap' : 'normal',
                  maxHeight: expanded ? '48vh' : 'none',
                  overflowY: expanded ? 'auto' : 'hidden',
                  ...(expanded
                    ? {}
                    : {
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden'
                      })
                }}
              >
                {toast.body}
              </div>
            )}
          </div>
        </div>

        {expanded && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '10px',
              paddingTop: '8px',
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
              fontSize: '0.74rem',
              fontWeight: 700
            }}
          >
            <span style={{ color: hasAction ? '#34d399' : '#94a3b8' }}>
              {hasAction ? 'Tap to open' : 'Tap to close'}
            </span>
            <span style={{ color: '#94a3b8' }}>Swipe up to hide</span>
          </div>
        )}

        <div
          style={{
            width: '34px',
            height: '3.5px',
            borderRadius: '999px',
            background: expanded ? 'rgba(52, 211, 153, 0.55)' : 'rgba(255, 255, 255, 0.24)',
            margin: '9px auto 0 auto'
          }}
        />
      </div>
    </div>
  );
}