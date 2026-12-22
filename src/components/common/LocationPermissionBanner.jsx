import { useState, useEffect, useCallback, useRef } from 'react';
import { MapPin, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Geolocation } from '@capacitor/geolocation';
import { SettingsLauncher } from '@capawesome/capacitor-settings-launcher';
import { useLanguage } from '../../context/LanguageContext';

const INITIAL_LOC_ASKED_KEY = 'tapbring_initial_location_asked';
const DISMISS_LOC_KEY = 'tapbring_location_prompt_dismissed';

async function getLocationPermissionState(isNative) {
  if (isNative) {
    try {
      const status = await Geolocation.checkPermissions();
      const loc = status?.location || status?.coarseLocation;
      if (loc === 'granted') return 'granted';
      if (loc === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return 'unsupported';
  }
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (status?.state === 'granted' || status?.state === 'denied' || status?.state === 'prompt') {
        return status.state;
      }
    }
  } catch {
    // Fallback on browsers without Permissions API support
  }
  return 'prompt';
}

export default function LocationPermissionBanner({ active = false, onCoords }) {
  const { t } = useLanguage();
  const isNative = Capacitor.isNativePlatform();
  const [visible, setVisible] = useState(false);
  const [permState, setPermState] = useState('prompt');
  const [busy, setBusy] = useState(false);
  const initialPromptRanRef = useRef(false);

  const requestCoords = useCallback(async () => {
    if (isNative) {
      try {
        let status = await Geolocation.checkPermissions();
        let loc = status?.location || status?.coarseLocation;
        if (loc !== 'granted') {
          status = await Geolocation.requestPermissions();
          loc = status?.location || status?.coarseLocation;
        }
        if (loc !== 'granted') {
          const next = loc === 'denied' ? 'denied' : 'prompt';
          setPermState(next);
          return next;
        }
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000
        });
        onCoords?.({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setPermState('granted');
        setVisible(false);
        return 'granted';
      } catch (err) {
        const msg = String(err?.message || '').toLowerCase();
        if (msg.includes('denied') || msg.includes('permission')) {
          setPermState('denied');
          return 'denied';
        }
        return 'prompt';
      }
    }

    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve('unsupported');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          onCoords?.({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setPermState('granted');
          setVisible(false);
          resolve('granted');
        },
        (err) => {
          if (err?.code === 1) {
            setPermState('denied');
            resolve('denied');
          } else {
            resolve('prompt');
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
      );
    });
  }, [isNative, onCoords]);

  const checkPermission = useCallback(
    async ({ allowAutoPrompt = false } = {}) => {
      if (!active) return;

      const perm = await getLocationPermissionState(isNative);
      setPermState(perm);

      if (perm === 'unsupported') {
        setVisible(false);
        return;
      }

      if (perm === 'granted') {
        setVisible(false);
        await requestCoords();
        return;
      }

      const dismissed = sessionStorage.getItem(DISMISS_LOC_KEY) === '1';

      if (
        allowAutoPrompt &&
        perm === 'prompt' &&
        !initialPromptRanRef.current &&
        localStorage.getItem(INITIAL_LOC_ASKED_KEY) !== '1'
      ) {
        initialPromptRanRef.current = true;
        try {
          localStorage.setItem(INITIAL_LOC_ASKED_KEY, '1');
        } catch {}

        const res = await requestCoords();
        if (res !== 'granted') {
          setVisible(!dismissed);
        }
        return;
      }

      setVisible(!dismissed);
    },
    [active, isNative, requestCoords]
  );

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    checkPermission({ allowAutoPrompt: true });
  }, [active, checkPermission]);

  useEffect(() => {
    if (!active) return;
    let listenerHandle = null;

    if (isNative) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          checkPermission({ allowAutoPrompt: false });
        }
      })
        .then((handle) => {
          listenerHandle = handle;
        })
        .catch(() => {});
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPermission({ allowAutoPrompt: false });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (listenerHandle) listenerHandle.remove();
    };
  }, [active, isNative, checkPermission]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const currentPerm = await getLocationPermissionState(isNative);
      if (currentPerm === 'granted') {
        await requestCoords();
        return;
      }

      if (isNative && (currentPerm === 'denied' || permState === 'denied')) {
        try {
          await SettingsLauncher.openAppSettings();
        } catch {}
        return;
      }

      const res = await requestCoords();
      if (res === 'denied' && isNative) {
        setPermState('denied');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_LOC_KEY, '1');
    } catch {}
    setVisible(false);
  };

  if (!active || !visible) return null;

  const isDenied = permState === 'denied';

  return (
    <div
      className="animate-slide-up"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '11px 13px',
        borderRadius: '16px',
        background: 'rgba(8, 13, 26, 0.94)',
        border: '1.5px solid rgba(16, 185, 129, 0.45)',
        color: '#ffffff',
        boxShadow: '0 10px 24px rgba(0, 0, 0, 0.25)',
        fontFamily: 'var(--font-ui)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        <span
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.18)',
            color: '#34d399',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <MapPin size={18} strokeWidth={2.3} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 800, lineHeight: 1.2 }}>
            {t('enableLocationTitle')}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500, marginTop: '2px' }}>
            {isDenied ? t('enableLocationDeniedDesc') : t('enableLocationDesc')}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={handleEnable}
          disabled={busy}
          className="btn-green"
          style={{
            width: 'auto',
            padding: '7px 13px',
            fontSize: '0.78rem',
            borderRadius: '10px',
            boxShadow: 'none'
          }}
        >
          {busy ? '...' : isNative && isDenied ? t('openSettingsBtn') : t('enableBtn')}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            padding: '4px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center'
          }}
        >
          <X size={16} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}