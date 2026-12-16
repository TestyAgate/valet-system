import { useId } from 'react';

export default function TapbringMark({ height = 64, dark = true, glow = false }) {
  const uid = useId().replace(/:/g, '');
  const stemGrad = `tb-stem-${uid}`;
  const loopGrad = `tb-loop-${uid}`;
  const shadowFilter = `tb-shadow-${uid}`;

  return (
    <svg
      height={height}
      viewBox="0 0 92 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Tapbring monogram"
      style={{
        display: 'block',
        overflow: 'visible',
        filter: glow
          ? dark
            ? 'drop-shadow(0 0 22px rgba(16, 185, 129, 0.55))'
            : 'drop-shadow(0 8px 18px rgba(16, 185, 129, 0.25))'
          : 'none'
      }}
    >
      <defs>
        <linearGradient id={stemGrad} x1="20" y1="8" x2="20" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="52%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        <linearGradient id={loopGrad} x1="24" y1="36" x2="84" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="48%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>

        <filter id={shadowFilter} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="3"
            floodColor={dark ? '#020617' : '#064e3b'}
            floodOpacity={dark ? '0.55' : '0.24'}
          />
        </filter>
      </defs>

      {/* Upper ascender stem (forms the 'b') */}
      <rect x="14" y="10" width="16" height="62" rx="8" fill={`url(#${stemGrad})`} />

      {/* Emerald ring loop */}
      <circle
        cx="50"
        cy="64"
        r="27"
        stroke={`url(#${loopGrad})`}
        strokeWidth="15.5"
        filter={`url(#${shadowFilter})`}
      />

      {/* Overlapping lower descender stem (forms the 'p') */}
      <path
        d="M22 64 V110"
        stroke={`url(#${stemGrad})`}
        strokeWidth="16"
        strokeLinecap="round"
        filter={`url(#${shadowFilter})`}
      />
    </svg>
  );
}