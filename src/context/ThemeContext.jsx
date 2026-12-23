import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'tapbring_theme_mode'; // 'system' | 'light' | 'dark'

const detectAppMode = () => {
  if (typeof window === 'undefined') return false;
  const modeParam = new URLSearchParams(window.location.search).get('mode');
  if (modeParam === 'web') return false;
  if (modeParam === 'app') return true;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
};

const getSystemPrefersDark = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const getInitialThemeMode = () => {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
  } catch {}
  return 'system';
};

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(getInitialThemeMode);
  const [systemDark, setSystemDark] = useState(getSystemPrefersDark);
  const isAppMode = detectAppMode();
  const splashHiddenRef = useRef(false);

  // Listen live to device Dark/Light system changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);

    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  // Manual 'dark' / 'light' choice works everywhere (including Desktop Master Admin).
  // 'system' follows device preference in App Mode and defaults to 'light' on public Web.
  const effectiveTheme =
    themeMode === 'dark' || themeMode === 'light'
      ? themeMode
      : isAppMode && systemDark
        ? 'dark'
        : 'light';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    document.documentElement.style.colorScheme = effectiveTheme;

    let metaTheme = document.querySelector('meta[name="theme-color"][data-dynamic="true"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.name = 'theme-color';
      metaTheme.setAttribute('data-dynamic', 'true');
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute('content', effectiveTheme === 'dark' ? '#080d1a' : '#f4f7f6');

    if (Capacitor.isNativePlatform()) {
      const dark = effectiveTheme === 'dark';
      StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
      if (Capacitor.getPlatform() === 'android') {
        StatusBar.setBackgroundColor({ color: dark ? '#080d1a' : '#f4f7f6' }).catch(() => {});
      }
      if (!splashHiddenRef.current) {
        splashHiddenRef.current = true;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});
          });
        });
      }
    }
  }, [effectiveTheme]);

  const setTheme = useCallback((nextMode) => {
    const valid = nextMode === 'dark' || nextMode === 'light' || nextMode === 'system'
      ? nextMode
      : 'system';
    setThemeModeState(valid);
    try {
      if (valid === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, valid);
      }
    } catch {}
  }, []);

  const toggleTheme = useCallback(() => {
    const next = effectiveTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [effectiveTheme, setTheme]);

  const resetToSystem = useCallback(() => {
    setTheme('system');
  }, [setTheme]);

  const value = useMemo(
    () => ({
      theme: effectiveTheme,
      isDark: effectiveTheme === 'dark',
      themeMode,
      isSystem: themeMode === 'system',
      isAppMode,
      setTheme,
      toggleTheme,
      resetToSystem
    }),
    [effectiveTheme, themeMode, isAppMode, setTheme, toggleTheme, resetToSystem]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside a ThemeProvider');
  return ctx;
}