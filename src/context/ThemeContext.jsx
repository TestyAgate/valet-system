import { createContext, useContext, useState, useEffect, useMemo } from 'react';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'sky_valet_theme';

const detectAppMode = () => {
  if (typeof window === 'undefined') return false;
  const modeParam = new URLSearchParams(window.location.search).get('mode');
  if (modeParam === 'web') return false;
  if (modeParam === 'app') return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
};

const getInitialTheme = () => {
  if (typeof window === 'undefined') return 'light';
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const isAppMode = detectAppMode();
  const effectiveTheme = isAppMode && theme === 'dark' ? 'dark' : 'light';

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, theme);
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', effectiveTheme === 'dark' ? '#0f172a' : '#f8fafc');
    }
  }, [theme, effectiveTheme]);

  const toggleTheme = () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const value = useMemo(
    () => ({
      theme: effectiveTheme,
      isDark: effectiveTheme === 'dark',
      setTheme: setThemeState,
      toggleTheme
    }),
    [effectiveTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside a ThemeProvider');
  return ctx;
}