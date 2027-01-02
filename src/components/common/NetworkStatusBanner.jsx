import { useState, useEffect, useRef } from 'react';
import { WifiOff, Wifi, RefreshCw } from 'lucide-react';
import { db } from '../../firebase';
import { ref, onValue } from 'firebase/database';
import { useLanguage } from '../../context/LanguageContext';

const STARTUP_GRACE_MS = 4000;
const RESUME_GRACE_MS = 3500;
const DB_DROP_GRACE_MS = 3000;
const BROWSER_OFFLINE_GRACE_MS = 800;
const RESTORE_BANNER_MS = 3200;

export default function NetworkStatusBanner({ enabled = true, stacked = false }) {
  if (!enabled) return null;
  return <NetworkStatusBannerActive stacked={stacked} />;
}

function NetworkStatusBannerActive({ stacked = false }) {
  const { t } = useLanguage();
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [bannerState, setBannerState] = useState('hidden'); // 'hidden' | 'offline' | 'restored'
  const [viewportOffsetTop, setViewportOffsetTop] = useState(0);

  const bootReadyRef = useRef(false);
  const dbConnectedRef = useRef(false);
  const browserOnlineRef = useRef(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const wasConfirmedOfflineRef = useRef(false);
  const offlineTimerRef = useRef(null);
  const restoreTimerRef = useRef(null);

  useEffect(() => {
    const clearOfflineTimer = () => {
      if (offlineTimerRef.current) {
        clearTimeout(offlineTimerRef.current);
        offlineTimerRef.current = null;
      }
    };

    const clearRestoreTimer = () => {
      if (restoreTimerRef.current) {
        clearTimeout(restoreTimerRef.current);
        restoreTimerRef.current = null;
      }
    };

    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState === 'visible';

    const scheduleOfflineCheck = (delayMs) => {
      if (!isVisible()) return;
      clearOfflineTimer();
      offlineTimerRef.current = setTimeout(() => {
        offlineTimerRef.current = null;
        if (!isVisible() || !bootReadyRef.current) return;
        if (!browserOnlineRef.current || !dbConnectedRef.current) {
          wasConfirmedOfflineRef.current = true;
          clearRestoreTimer();
          setBannerState('offline');
        }
      }, delayMs);
    };

    const checkRecovered = () => {
      if (!browserOnlineRef.current || !dbConnectedRef.current) return;
      clearOfflineTimer();
      if (wasConfirmedOfflineRef.current) {
        wasConfirmedOfflineRef.current = false;
        setBannerState('restored');
        clearRestoreTimer();
        restoreTimerRef.current = setTimeout(() => {
          setBannerState('hidden');
        }, RESTORE_BANNER_MS);
      } else {
        setBannerState('hidden');
      }
    };

    const handleOnline = () => {
      browserOnlineRef.current = true;
      setBrowserOnline(true);
      checkRecovered();
    };

    const handleOffline = () => {
      browserOnlineRef.current = false;
      setBrowserOnline(false);
      if (bootReadyRef.current) {
        scheduleOfflineCheck(BROWSER_OFFLINE_GRACE_MS);
      }
    };

    const handleVisibilityChange = () => {
      if (!isVisible()) {
        clearOfflineTimer();
        return;
      }

      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      browserOnlineRef.current = onlineNow;
      setBrowserOnline(onlineNow);

      if (onlineNow && dbConnectedRef.current) {
        checkRecovered();
      } else if (bootReadyRef.current) {
        scheduleOfflineCheck(RESUME_GRACE_MS);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const startupTimer = setTimeout(() => {
      bootReadyRef.current = true;
      if (isVisible() && (!browserOnlineRef.current || !dbConnectedRef.current)) {
        scheduleOfflineCheck(BROWSER_OFFLINE_GRACE_MS);
      }
    }, STARTUP_GRACE_MS);

    const unsubConnected = onValue(ref(db, '.info/connected'), (snap) => {
      const connected = snap.val() === true;
      dbConnectedRef.current = connected;

      if (connected) {
        checkRecovered();
      } else if (bootReadyRef.current && isVisible()) {
        scheduleOfflineCheck(DB_DROP_GRACE_MS);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearTimeout(startupTimer);
      clearOfflineTimer();
      clearRestoreTimer();
      unsubConnected();
    };
  }, []);

  // Keep banner pinned to the top of the visible screen when the iOS keyboard opens
  useEffect(() => {
    if (stacked || bannerState === 'hidden' || typeof window === 'undefined' || !window.visualViewport) {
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
    vv.addEventListener('resize', syncOffset);
    vv.addEventListener('scroll', syncOffset);
    window.addEventListener('scroll', syncOffset, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', syncOffset);
      vv.removeEventListener('scroll', syncOffset);
      window.removeEventListener('scroll', syncOffset);
    };
  }, [bannerState, stacked]);

  if (bannerState === 'hidden') return null;

  const isOffline = bannerState === 'offline';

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
        style={
          stacked
            ? {
                width: '100%',
                maxWidth: '460px',
                pointerEvents: 'none',
                display: 'flex',
                justifyContent: 'center'
              }
            : {
                position: 'fixed',
                top: 'calc(10px + env(safe-area-inset-top, 0px))',
                left: '50%',
                transform: `translate3d(-50%, ${viewportOffsetTop}px, 0)`,
                zIndex: 99998,
                width: 'calc(100% - 28px)',
                maxWidth: '460px',
                pointerEvents: 'none',
                display: 'flex',
                justifyContent: 'center',
                willChange: 'transform'
              }
        }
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
                {!browserOnline ? t('offlineQueued') : t('weakSignalReconnecting')}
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
              <span>{t('backOnlineRestored')}</span>
            </>
          )}
        </div>
      </div>
    </>
  );
}