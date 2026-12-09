import { useState, useEffect } from 'react';

export const playNotificationChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (e) { /* Ignore audio autoplay restrictions */ }
};

export const triggerPushNotification = async (title, body) => {
  playNotificationChime();
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);

  window.dispatchEvent(new CustomEvent('sky-valet-notify', { detail: { title, body, id: Date.now() } }));

  if (!('Notification' in window)) return;

  let permission = Notification.permission;
  if (permission === 'default') {
    try { permission = await Notification.requestPermission(); } catch (e) {}
  }
  if (permission !== 'granted') return;

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    vibrate: [200, 100, 200],
    tag: 'sky-valet-' + Date.now(),
    renotify: true
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch (e) { /* Fallback below */ }

  try {
    new Notification(title, options);
  } catch (e) { /* Fallback handled by in-app banner */ }
};

export function LiveNotificationToast() {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    if ('Notification' in window && Notification.permission === 'default') {
      const askPermissionOnTap = () => {
        Notification.requestPermission().catch(() => {});
        window.removeEventListener('click', askPermissionOnTap);
      };
      window.addEventListener('click', askPermissionOnTap);
    }
    const handler = (e) => {
      setToast(e.detail);
      setTimeout(() => {
        setToast(prev => (prev?.id === e.detail.id ? null : prev));
      }, 6000);
    };
    window.addEventListener('sky-valet-notify', handler);
    return () => window.removeEventListener('sky-valet-notify', handler);
  }, []);

  if (!toast) return null;
  return (
    <div
      onClick={() => setToast(null)}
      style={{
        position: 'fixed', top: '16px', left: '16px', right: '16px',
        margin: '0 auto', maxWidth: '420px', boxSizing: 'border-box',
        zIndex: 99999,
        background: 'rgba(15, 23, 42, 0.96)', color: 'white',
        padding: '16px 20px', borderRadius: '18px',
        boxShadow: '0 20px 40px rgba(0,0,0,0.35)', border: '1px solid rgba(52, 211, 153, 0.5)',
        backdropFilter: 'blur(12px)', cursor: 'pointer',
        display: 'flex', alignItems: 'center', gap: '14px',
        animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards'
      }}
    >
      <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--accent-green)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem', flexShrink: 0 }}>
        🔔
      </div>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#34d399', marginBottom: '2px', wordBreak: 'break-word' }}>{toast.title}</div>
        <div style={{ fontWeight: 500, fontSize: '0.88rem', color: '#f8fafc', lineHeight: 1.35, wordBreak: 'break-word' }}>{toast.body}</div>
      </div>
    </div>
  );
}
