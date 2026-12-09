import { useEffect, useState } from 'react';

export default function AppIntroSplash({ ready, onFinish }) {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinTimePassed(true), 1350);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready && minTimePassed && !fadingOut) {
      setFadingOut(true);
      const doneTimer = setTimeout(() => {
        if (onFinish) onFinish();
      }, 420);
      return () => clearTimeout(doneTimer);
    }
  }, [ready, minTimePassed, fadingOut, onFinish]);

  return (
    <div className={`intro-splash ${fadingOut ? 'intro-splash-exit' : ''}`}>
      <div className="intro-ambient-glow" />

      <div className="intro-logo-stage">
        <div className="intro-ring" />
        <img
          src="/icon-512.png"
          alt="Sky Valet"
          className="intro-logo-img"
        />
      </div>

      <div className="intro-wordmark">
        <span className="intro-title">SKY VALET</span>
        <span className="intro-subtitle">VIP MOBILITY & FLEET</span>
      </div>

      <div className="intro-loader-track">
        <div className="intro-loader-bar" />
      </div>
    </div>
  );
}