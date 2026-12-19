import { useState, useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { BRAND_CONFIG } from '../config/brandConfig';

let pendingNotificationAction = null;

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

  const normalized = normalizeNotificationAction(
    action ? { ...action, title, body } : null
  );

  window.dispatchEvent(
    new CustomEvent('sky-valet-notify', {
      detail: { title, body, action: normalized }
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

export function LiveNotificationToast() {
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

  const runTapAction = () => {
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
      const detail = e.detail || {};
      if (!detail.title) return;

      clearTimeout(hideTimerRef.current);
      clearTimeout(clearTimerRef.current);

      setExpanded(false);
      setDragY(0);
      setDragging(false);
      setToast({
        id: Date.now(),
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