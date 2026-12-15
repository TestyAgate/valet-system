import { useState, useEffect, useRef } from 'react';
import { WifiOff, Wifi, RefreshCw } from 'lucide-react';
import { db } from '../../firebase';
import { ref, onValue } from 'firebase/database';

export default function NetworkStatusBanner() {
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [dbConnected, setDbConnected] = useState(true);
  const [readyToWarn, setReadyToWarn] = useState(false);
  const [showRestored, setShowRestored] = useState(false);

  const wasOfflineRef = useRef(false);
  const restoreTimerRef = useRef(null);

  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => {
      setBrowserOnline(false);
      setReadyToWarn(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const startupTimer = setTimeout(() => setReadyToWarn(true), 2500);

    const unsubConnected = onValue(ref(db, '.info/connected'), (snap) => {
      const connected = snap.val() === true;
      setDbConnected(connected);
      if (connected) {
        setReadyToWarn(true);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearTimeout(startupTimer);
      clearTimeout(restoreTimerRef.current);
      unsubConnected();
    };
  }, []);

  const isOffline = !browserOnline || (readyToWarn && !dbConnected);

  useEffect(() => {
    if (isOffline) {
      wasOfflineRef.current = true;
      setShowRestored(false);
      clearTimeout(restoreTimerRef.current);
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowRestored(true);
      restoreTimerRef.current = setTimeout(() => setShowRestored(false), 3200);
    }
  }, [isOffline]);

  if (!isOffline && !showRestored) return null;

  return (
    <>
      <style>{`
        @keyframes skySpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed',
          top: 'max(12px, env(safe-area-inset-top))',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 99998,
          width: 'calc(100% - 28px)',
          maxWidth: '460px',
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center'
        }}
      >
        <div
          className="animate-slide-up"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 16px',
            borderRadius: '999px',
            background: isOffline ? 'rgba(15, 23, 42, 0.94)' : 'rgba(6, 95, 70, 0.95)',
            color: '#ffffff',
            border: isOffline ? '1.5px solid #f59e0b' : '1.5px solid #34d399',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.28)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            fontSize: '0.84rem',
            fontWeight: 800,
            fontFamily: 'var(--font-ui)',
            lineHeight: 1.3
          }}
        >
          {isOffline ? (
            <>
              <WifiOff size={16} strokeWidth={2.4} color="#fbbf24" style={{ flexShrink: 0 }} />
              <span>
                {!browserOnline
                  ? 'Offline — Updates queued until signal returns'
                  : 'Weak Garage Signal — Reconnecting live sync...'}
              </span>
              <RefreshCw
                size={14}
                strokeWidth={2.5}
                color="#fbbf24"
                style={{ flexShrink: 0, animation: 'skySpin 1.1s linear infinite' }}
              />
            </>
          ) : (
            <>
              <Wifi size={16} strokeWidth={2.4} color="#34d399" style={{ flexShrink: 0 }} />
              <span>Back Online — Live Valet Sync Restored</span>
            </>
          )}
        </div>
      </div>
    </>
  );
}