import { useState, useEffect } from 'react';
import TapbringMark from './TapbringMark';
import { BRAND_CONFIG } from '../../config/brandConfig';

export default function AppIntroSplash({ ready = true, onFinish }) {
  const [stage, setStage] = useState(0); // 0: origin, 1: expand letters, 2: tagline, 3: fade out
  const [minAnimDone, setMinAnimDone] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  // Live-sync with device Dark/Light system setting
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setIsDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // 3-step choreography: bp origin -> Ta & ring expand -> tagline reveal
  useEffect(() => {
    const t1 = setTimeout(() => setStage(1), 650);
    const t2 = setTimeout(() => setStage(2), 1250);
    const t3 = setTimeout(() => setMinAnimDone(true), 2150);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  // Exit smoothly once both the animation and Firebase Auth are ready
  useEffect(() => {
    if (!minAnimDone || !ready) return;
    setStage(3);
    const exitTimer = setTimeout(() => {
      if (onFinish) onFinish();
    }, 420);
    return () => clearTimeout(exitTimer);
  }, [minAnimDone, ready, onFinish]);

  const bg = isDark
    ? 'radial-gradient(circle at 50% 45%, #111c33 0%, #080d1a 72%)'
    : 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f1f5f9 100%)';

  const wordColor = isDark ? '#ffffff' : '#0b1220';
  const taglineColor = isDark ? '#94a3b8' : '#475569';

  return (
    <>
      <style>{`
        @keyframes tbLogoOrigin {
          0% { opacity: 0; transform: scale(0.74); }
          100% { opacity: 1; transform: scale(1); }
        }
        .tb-splash-root {
          position: fixed;
          inset: 0;
          z-index: 999999;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 24px;
          transition: opacity 0.42s ease, transform 0.42s ease;
          user-select: none;
        }
        .tb-word-row {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          direction: ltr;
        }
        .tb-wing {
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          padding: 6px 0;
          max-width: 0;
          opacity: 0;
          transition:
            max-width 0.68s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.52s ease;
        }
        .tb-wing-left.expanded {
          max-width: 90px;
          opacity: 1;
        }
        .tb-wing-right.expanded {
          max-width: 150px;
          opacity: 1;
        }
        .tb-letters {
          font-family: 'Poppins', system-ui, -apple-system, sans-serif;
          font-size: 52px;
          font-weight: 600;
          letter-spacing: -0.025em;
          line-height: 1.25;
          white-space: nowrap;
          display: inline-block;
          transition: transform 0.68s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tb-letters-left {
          padding-right: 1px;
          transform: translateX(26px);
        }
        .tb-wing-left.expanded .tb-letters-left {
          transform: translateX(0);
        }
        .tb-letters-right {
          padding-left: 1px;
          transform: translateX(-26px);
        }
        .tb-wing-right.expanded .tb-letters-right {
          transform: translateX(0);
        }
        .tb-mark-center {
          position: relative;
          top: 4px;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin: 0 -1px;
          animation: tbLogoOrigin 0.58s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .tb-tagline {
          margin-top: 10px;
          font-family: 'Poppins', system-ui, -apple-system, sans-serif;
          font-size: 0.72rem;
          font-weight: 400;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          transition: opacity 0.55s ease, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        }
      `}</style>

      <div
        className="tb-splash-root"
        style={{
          background: bg,
          opacity: stage === 3 ? 0 : 1,
          transform: stage === 3 ? 'scale(1.03)' : 'scale(1)',
          pointerEvents: stage === 3 ? 'none' : 'auto'
        }}
      >
        <div className="tb-word-row">
          {/* Left wing: "Ta" slides out to the left */}
          <div className={`tb-wing tb-wing-left ${stage >= 1 ? 'expanded' : ''}`}>
            <span className="tb-letters tb-letters-left" style={{ color: wordColor }}>
              Ta
            </span>
          </div>

          {/* Center origin: glowing emerald "bp" monogram */}
          <div className="tb-mark-center">
            <TapbringMark height={62} dark={isDark} glow={true} />
          </div>

          {/* Right wing: "ring" slides out to the right */}
          <div className={`tb-wing tb-wing-right ${stage >= 1 ? 'expanded' : ''}`}>
            <span className="tb-letters tb-letters-right" style={{ color: wordColor }}>
              ring
            </span>
          </div>
        </div>

        <div
          className="tb-tagline"
          style={{
            color: taglineColor,
            opacity: stage >= 2 ? 1 : 0,
            transform: stage >= 2 ? 'translateY(0)' : 'translateY(8px)'
          }}
        >
          {BRAND_CONFIG.tagline}
        </div>
      </div>
    </>
  );
}