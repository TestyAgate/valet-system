import { useState, useEffect, useRef, useCallback } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ArrowUpCircle, ExternalLink, Loader2, Sparkles, X } from 'lucide-react';
import TapbringMark from './TapbringMark';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  checkNativeAppVersion,
  getNativePlatformIfSupported,
  isSoftUpdateDismissed,
  setDismissedRecommendedBuild
} from '../../utils/versionGate';

const RESUME_COOLDOWN_MS = 15000;
const STORE_LAUNCH_COOLDOWN_MS = 1500;

export default function AppVersionGate({ introDone = true, onHardGateChange }) {
  const { t, dir } = useLanguage();
  const { isDark } = useTheme();
  const nativePlatform = getNativePlatformIfSupported();

  const [gateState, setGateState] = useState({
    status: 'ok',
    platform: null,
    currentBuild: null,
    minBuild: 0,
    recommendedBuild: 0,
    storeUrl: '',
    message: null,
    appVersion: ''
  });
  const [dismissedSoftBuild, setDismissedSoftBuild] = useState(0);
  const [openingStore, setOpeningStore] = useState(false);
  const [viewportOffsetTop, setViewportOffsetTop] = useState(0);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const lastCheckedAtRef = useRef(0);
  const statusRef = useRef('ok');
  const openingTimerRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (openingTimerRef.current) {
        clearTimeout(openingTimerRef.current);
        openingTimerRef.current = null;
      }
    };
  }, []);

  const runVersionCheck = useCallback(
    async ({ force = false } = {}) => {
      if (!nativePlatform || inFlightRef.current) return;

      const now = Date.now();
      if (
        !force &&
        statusRef.current !== 'hard' &&
        now - lastCheckedAtRef.current < RESUME_COOLDOWN_MS
      ) {
        return;
      }

      inFlightRef.current = true;
      try {
        const result = await checkNativeAppVersion();
        lastCheckedAtRef.current = Date.now();
        if (!mountedRef.current) return;

        // Only update state on a confirmed live read so offline/timeouts fail open
        // on startup and do not unlock an already-confirmed hard gate on resume.
        if (result.ok) {
          statusRef.current = result.status;
          setGateState(result);
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [nativePlatform]
  );

  // Check on startup and whenever the native app resumes to the foreground
  useEffect(() => {
    if (!nativePlatform) return;

    let cancelled = false;
    let stateListenerHandle = null;

    runVersionCheck({ force: true });

    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive && !cancelled) {
        runVersionCheck();
      }
    })
      .then((handle) => {
        if (cancelled) {
          handle.remove();
        } else {
          stateListenerHandle = handle;
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (stateListenerHandle) {
        stateListenerHandle.remove();
      }
    };
  }, [nativePlatform, runVersionCheck]);

  const isHardActive = Boolean(nativePlatform && gateState.status === 'hard');

  useEffect(() => {
    if (onHardGateChange) {
      onHardGateChange(isHardActive);
    }
  }, [isHardActive, onHardGateChange]);

  const showHardModal = isHardActive && introDone;

  // Lock background scroll and consume Android hardware back button while hard-gated
  useEffect(() => {
    if (!showHardModal) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let cancelled = false;
    let backListenerHandle = null;

    if (nativePlatform === 'android') {
      CapApp.addListener('backButton', () => {
        // Non-dismissible hard update gate: intentionally consume back press
      })
        .then((handle) => {
          if (cancelled) {
            handle.remove();
          } else {
            backListenerHandle = handle;
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      if (backListenerHandle) {
        backListenerHandle.remove();
      }
    };
  }, [showHardModal, nativePlatform]);

  const isSoftDismissed =
    gateState.status === 'soft' &&
    (dismissedSoftBuild >= gateState.recommendedBuild ||
      isSoftUpdateDismissed(nativePlatform, gateState.recommendedBuild));

  const showSoftBanner = Boolean(
    nativePlatform && introDone && gateState.status === 'soft' && !isSoftDismissed
  );

  // Keep soft banner pinned cleanly when the iOS keyboard adjusts visualViewport
  useEffect(() => {
    if (!showSoftBanner || typeof window === 'undefined' || !window.visualViewport) {
      return;
    }

    const vv = window.visualViewport;
    let rafId = null;

    const syncOffset = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (mountedRef.current) {
          setViewportOffsetTop(Math.max(0, Math.round(vv.offsetTop)));
        }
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
  }, [showSoftBanner]);

  const handleStoreLinkClick = (e) => {
    if (!gateState.storeUrl || openingStore) {
      e.preventDefault();
      return;
    }
    setOpeningStore(true);
    if (openingTimerRef.current) {
      clearTimeout(openingTimerRef.current);
    }
    openingTimerRef.current = setTimeout(() => {
      openingTimerRef.current = null;
      if (mountedRef.current) {
        setOpeningStore(false);
      }
    }, STORE_LAUNCH_COOLDOWN_MS);
  };

  const handleDismissSoft = () => {
    if (!nativePlatform || !gateState.recommendedBuild) return;
    setDismissedRecommendedBuild(nativePlatform, gateState.recommendedBuild);
    setDismissedSoftBuild(gateState.recommendedBuild);
  };

  if (!nativePlatform || (!showHardModal && !showSoftBanner)) {
    return null;
  }

  if (showHardModal) {
    const buildSummary = gateState.appVersion
      ? `v${gateState.appVersion} (#${gateState.currentBuild})`
      : `#${gateState.currentBuild}`;

    return (
      <>
        <style>{`
          @keyframes tbVersionSpin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          .tb-version-cta {
            transition: transform 180ms ease-out, filter 180ms ease-out, opacity 180ms ease-out;
          }
          .tb-version-cta:active {
            transform: scale(0.985);
          }
        `}</style>
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="tb-hard-update-title"
          aria-describedby="tb-hard-update-desc"
          dir={dir}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000000,
            background:
              'radial-gradient(circle at 50% 24%, rgba(16, 185, 129, 0.12) 0%, #070D19 58%)',
            backgroundColor: '#070D19',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 'max(24px, env(safe-area-inset-top))',
            paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
            paddingInline: '20px',
            overflowY: 'auto',
            boxSizing: 'border-box',
            fontFamily: 'var(--font-ui)'
          }}
        >
          <div
            className="animate-scale-in"
            style={{
              width: '100%',
              maxWidth: '410px',
              background: '#0F172A',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '20px',
              paddingBlock: '30px',
              paddingInline: '24px',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center'
            }}
          >
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '18px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '18px'
              }}
            >
              <TapbringMark height={40} dark={true} glow={true} />
            </div>

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                paddingBlock: '6px',
                paddingInline: '12px',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#6EE7B7',
                fontSize: '0.76rem',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                marginBottom: '14px'
              }}
            >
              <ArrowUpCircle size={14} strokeWidth={2.4} aria-hidden="true" />
              <span>{t('updateRequiredBadge')}</span>
            </span>

            <h1
              id="tb-hard-update-title"
              style={{
                margin: '0 0 10px 0',
                fontSize: '1.45rem',
                fontWeight: 800,
                lineHeight: 1.25,
                color: '#F8FAFC',
                letterSpacing: '-0.02em'
              }}
            >
              {t('updateRequiredTitle')}
            </h1>

            <p
              id="tb-hard-update-desc"
              style={{
                margin: '0 0 22px 0',
                fontSize: '0.94rem',
                lineHeight: 1.55,
                color: '#CBD5E1',
                fontWeight: 400
              }}
            >
              {gateState.message || t('updateRequiredDesc')}
            </p>

            <a
              href={gateState.storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleStoreLinkClick}
              aria-disabled={openingStore}
              className="tb-version-cta"
              style={{
                width: '100%',
                minHeight: '50px',
                paddingBlock: '12px',
                paddingInline: '20px',
                borderRadius: '12px',
                background: '#10B981',
                color: '#070D19',
                fontWeight: 800,
                fontSize: '0.98rem',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxSizing: 'border-box',
                boxShadow: '0 8px 24px rgba(16, 185, 129, 0.3)',
                opacity: openingStore ? 0.82 : 1,
                cursor: openingStore ? 'wait' : 'pointer'
              }}
            >
              {openingStore ? (
                <>
                  <Loader2
                    size={18}
                    strokeWidth={2.5}
                    aria-hidden="true"
                    style={{ animation: 'tbVersionSpin 0.9s linear infinite' }}
                  />
                  <span>{t('updateOpeningStore')}</span>
                </>
              ) : (
                <>
                  <span>{t('updateNowCta')}</span>
                  <ExternalLink size={17} strokeWidth={2.4} aria-hidden="true" />
                </>
              )}
            </a>

            <div
              style={{
                marginTop: '16px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.78rem',
                color: '#94A3B8',
                fontWeight: 500
              }}
            >
              <span>{t('updateBuildLabel')}:</span>
              <span
                dir="ltr"
                style={{
                  unicodeBidi: 'isolate',
                  fontVariantNumeric: 'tabular-nums',
                  color: '#CBD5E1',
                  fontWeight: 700
                }}
              >
                {buildSummary}
              </span>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Soft update dismissible top banner
  const effectiveOffsetTop = showSoftBanner ? viewportOffsetTop : 0;
  const bannerSurface = isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.98)';
  const bannerBorder = isDark ? 'rgba(255, 255, 255, 0.12)' : '#CBD5E1';
  const bannerTitleColor = isDark ? '#F8FAFC' : '#0F172A';
  const bannerDescColor = isDark ? '#CBD5E1' : '#475569';
  const iconBg = isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5';
  const iconColor = isDark ? '#34D399' : '#047857';
  const dismissColor = isDark ? '#CBD5E1' : '#334155';

  return (
    <>
      <style>{`
        @keyframes tbVersionSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .tb-soft-update-cta {
          transition: transform 180ms ease-out, filter 180ms ease-out, opacity 180ms ease-out;
        }
        .tb-soft-update-cta:active {
          transform: scale(0.97);
        }
      `}</style>
      <div
        role="region"
        aria-label={t('updateAvailableTitle')}
        dir={dir}
        style={{
          position: 'fixed',
          top: 'max(12px, env(safe-area-inset-top))',
          insetInlineStart: '50%',
          transform: `translate3d(${dir === 'rtl' ? '50%' : '-50%'}, ${effectiveOffsetTop}px, 0)`,
          zIndex: 99992,
          width: 'calc(100% - 28px)',
          maxWidth: '460px',
          willChange: 'transform',
          fontFamily: 'var(--font-ui)'
        }}
      >
        <div
          className="animate-slide-up"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            paddingBlock: '10px',
            paddingInlineStart: '12px',
            paddingInlineEnd: '8px',
            borderRadius: '16px',
            background: bannerSurface,
            border: `1px solid ${bannerBorder}`,
            boxShadow: isDark
              ? '0 14px 36px rgba(0, 0, 0, 0.42)'
              : '0 12px 30px rgba(15, 23, 42, 0.14)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              minWidth: 0,
              flex: 1,
              textAlign: 'start'
            }}
          >
            <span
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: iconBg,
                color: iconColor,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Sparkles size={18} strokeWidth={2.3} aria-hidden="true" />
            </span>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  lineHeight: 1.25,
                  color: bannerTitleColor
                }}
              >
                {t('updateAvailableTitle')}
              </div>
              <div
                style={{
                  fontSize: '0.76rem',
                  lineHeight: 1.35,
                  color: bannerDescColor,
                  fontWeight: 500,
                  marginTop: '2px'
                }}
              >
                {gateState.message || t('updateAvailableDesc')}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0
            }}
          >
            <a
              href={gateState.storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleStoreLinkClick}
              aria-disabled={openingStore}
              className="tb-soft-update-cta"
              style={{
                minHeight: '44px',
                paddingInline: '14px',
                borderRadius: '12px',
                background: '#10B981',
                color: '#070D19',
                fontWeight: 800,
                fontSize: '0.82rem',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                opacity: openingStore ? 0.82 : 1,
                cursor: openingStore ? 'wait' : 'pointer'
              }}
            >
              {openingStore ? (
                <Loader2
                  size={15}
                  strokeWidth={2.5}
                  aria-hidden="true"
                  style={{ animation: 'tbVersionSpin 0.9s linear infinite' }}
                />
              ) : (
                <span>{t('updateSoftCta')}</span>
              )}
            </a>

            <button
              type="button"
              onClick={handleDismissSoft}
              aria-label={t('updateDismissAria')}
              style={{
                minWidth: '44px',
                minHeight: '44px',
                background: 'transparent',
                border: 'none',
                borderRadius: '10px',
                color: dismissColor,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0
              }}
            >
              <X size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
