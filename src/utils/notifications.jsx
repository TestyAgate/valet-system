import { useState, useEffect, useRef } from 'react';
import { BRAND_CONFIG } from '../config/brandConfig';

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

export function triggerPushNotification(title, body = '') {
  if (!title) return;

  window.dispatchEvent(
    new CustomEvent('sky-valet-notify', {
      detail: { title, body }
    })
  );

  playNotificationChime();

  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate([35, 30, 35]);
  }

  // Also trigger OS notification if tab is in the background and permission was granted
  if (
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

  const hideTimerRef = useRef(null);
  const clearTimerRef = useRef(null);
  const touchStartYRef = useRef(0);

  const dismiss = () => {
    clearTimeout(hideTimerRef.current);
    clearTimeout(clearTimerRef.current);
    setVisible(false);
    clearTimerRef.current = setTimeout(() => setToast(null), 300);
  };

  useEffect(() => {
    const onNotify = (e) => {
      const detail = e.detail || {};
      if (!detail.title) return;

      clearTimeout(hideTimerRef.current);
      clearTimeout(clearTimerRef.current);

      setToast({
        id: Date.now(),
        title: detail.title,
        body: detail.body || ''
      });

      // Trigger slide-down animation on next frame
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

  return (
    <div
      role="alert"
      aria-live="assertive"
      onClick={dismiss}
      onTouchStart={(e) => {
        touchStartYRef.current = e.touches[0].clientY;
      }}
      onTouchEnd={(e) => {
        const swipeUpDist = touchStartYRef.current - e.changedTouches[0].clientY;
        if (swipeUpDist > 24) dismiss();
      }}
      style={{
        position: 'fixed',
        top: 'max(12px, env(safe-area-inset-top))',
        left: '50%',
        transform: visible
          ? 'translate(-50%, 0) scale(1)'
          : 'translate(-50%, -140%) scale(0.96)',
        opacity: visible ? 1 : 0,
        transition: 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease',
        zIndex: 999999,
        width: 'calc(100% - 24px)',
        maxWidth: '420px',
        cursor: 'pointer',
        userSelect: 'none'
      }}
    >
      <div
        style={{
          background: 'rgba(15, 23, 42, 0.92)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: '20px',
          padding: '13px 15px 10px 14px',
          boxShadow: '0 18px 42px rgba(0, 0, 0, 0.36)',
          color: '#ffffff',
          fontFamily: 'var(--font-ui)'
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
                now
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
                  lineHeight: 1.35,
                  marginTop: '2px',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}
              >
                {toast.body}
              </div>
            )}
          </div>
        </div>

        {/* Native-style swipe-up grab handle */}
        <div
          style={{
            width: '34px',
            height: '3.5px',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.22)',
            margin: '9px auto 0 auto'
          }}
        />
      </div>
    </div>
  );
}