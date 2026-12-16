import { useId } from 'react';

export default function TapbringMark({ height = 62, dark = true, glow = false }) {
  const uid = useId().replace(/:/g, '');
  const upperStemGrad = `tb-up-${uid}`;
  const ringGrad = `tb-ring-${uid}`;
  const frontRibbonGrad = `tb-front-${uid}`;
  const ribbonShadow = `tb-shad-${uid}`;

  return (
    <svg
      height={height}
      viewBox="10 0 68 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Tapbring monogram"
      style={{
        display: 'block',
        overflow: 'visible',
        filter: glow
          ? dark
            ? 'drop-shadow(0 0 18px rgba(16, 185, 129, 0.45))'
            : 'drop-shadow(0 6px 14px rgba(16, 185, 129, 0.22))'
          : 'none'
      }}
    >
      <defs>
        {/* Upper 'b' ascender stem — shades darker where the front loop crosses over it */}
        <linearGradient id={upperStemGrad} x1="21.5" y1="8" x2="21.5" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="58%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        {/* Circular emerald ring */}
        <linearGradient id={ringGrad} x1="36" y1="36" x2="62" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="48%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        {/* Continuous front 'p' stem curving seamlessly into the top-left of the ring */}
        <linearGradient id={frontRibbonGrad} x1="44" y1="41" x2="21.5" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="42%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        {/* userSpaceOnUse prevents Chrome/Android from clipping paths with filters */}
        <filter
          id={ribbonShadow}
          filterUnits="userSpaceOnUse"
          x="-10"
          y="-10"
          width="108"
          height="148"
        >
          <feDropShadow
            dx="1.5"
            dy="2.5"
            stdDeviation="2.6"
            floodColor={dark ? '#020617' : '#064e3b'}
            floodOpacity={dark ? '0.62' : '0.26'}
          />
        </filter>
      </defs>

      {/* Layer 1: Upper 'b' stem sitting behind the folded loop */}
      <rect x="14" y="8" width="15" height="58" rx="7.5" fill={`url(#${upperStemGrad})`} />

      {/* Layer 2: Full emerald ring loop */}
      <circle
        cx="44"
        cy="64"
        r="22.5"
        stroke={`url(#${ringGrad})`}
        strokeWidth="15"
      />

      {/* Subtle shadow where the bottom of the ring tucks behind the front 'p' stem */}
      <path
        d="M 35 84.5 A 22.5 22.5 0 0 1 21.5 64"
        stroke="#022c22"
        strokeOpacity={dark ? '0.52' : '0.32'}
        strokeWidth="15"
        strokeLinecap="butt"
      />

      {/* Layer 3: Front 'p' descender stem sweeping up and over the 'b' stem */}
      <path
        d="M 21.5 112.5 L 21.5 64 A 22.5 22.5 0 0 1 44 41.5"
        stroke={`url(#${frontRibbonGrad})`}
        strokeWidth="15"
        strokeLinecap="round"
        filter={`url(#${ribbonShadow})`}
      />

      {/* Subtle glossy highlight along the folded ribbon crest */}
      <path
        d="M 18 106 L 18 64 A 26 26 0 0 1 42 38.2"
        stroke="#ffffff"
        strokeOpacity="0.18"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TapbringWordmark({ size = 24, dark = false, glow = false, lowercase = false }) {
  const markHeight = Math.round(size * 1.18);
  const baselineOffset = -Number(((markHeight * 34) / 128).toFixed(2));
  const tightKern = -Math.max(1, Math.round(size * 0.04));

  return (
    <span
      dir="ltr"
      aria-label="Tapbring"
      style={{
        display: 'inline-block',
        fontFamily: 'var(--font-ui)',
        fontWeight: 800,
        fontSize: `${size}px`,
        lineHeight: 1.05,
        letterSpacing: '-0.035em',
        textTransform: 'none',
        color: dark ? '#f8fafc' : '#0f172a',
        whiteSpace: 'nowrap',
        userSelect: 'none',
        flexShrink: 0
      }}
    >
      <span>{lowercase ? 'ta' : 'Ta'}</span>
      <span
        style={{
          display: 'inline-block',
          verticalAlign: `${baselineOffset}px`,
          marginInline: `${tightKern}px`
        }}
      >
        <TapbringMark height={markHeight} dark={dark} glow={glow} />
      </span>
      <span>ring</span>
    </span>
  );
}