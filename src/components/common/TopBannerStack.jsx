import { useState, useEffect } from 'react';

export default function TopBannerStack({ children }) {
  const [viewportOffsetTop, setViewportOffsetTop] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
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
  }, []);

  return (
    <div
      style={{
        position: 'fixed',
        top: 'calc(10px + env(safe-area-inset-top, 0px))',
        insetInline: 0,
        transform: `translate3d(0, ${viewportOffsetTop}px, 0)`,
        zIndex: 99998,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        paddingInline: '14px',
        pointerEvents: 'none',
        willChange: 'transform',
        boxSizing: 'border-box'
      }}
    >
      {children}
    </div>
  );
}
