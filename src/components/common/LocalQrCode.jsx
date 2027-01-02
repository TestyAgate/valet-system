import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Renders a crisp, 100% client-side QR code as a local PNG data URL.
 * Works completely offline (e.g. underground garages) and never sends
 * ticket URLs or VIP pass codes to any external QR API.
 */
export default function LocalQrCode({
  value,
  size = 220,
  alt = 'QR Code',
  margin = 1,
  darkColor = '#070D19',
  lightColor = '#FFFFFF',
  className = '',
  style
}) {
  const cleanValue = String(value || '').trim();
  const [qrState, setQrState] = useState({
    value: '',
    dataUrl: '',
    error: false
  });

  useEffect(() => {
    if (!cleanValue) return undefined;

    let cancelled = false;
    QRCode.toDataURL(cleanValue, {
      width: Math.max(160, Number(size) * 2),
      margin,
      errorCorrectionLevel: 'M',
      color: {
        dark: darkColor,
        light: lightColor
      }
    })
      .then((url) => {
        if (!cancelled) {
          setQrState({ value: cleanValue, dataUrl: url, error: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState({ value: cleanValue, dataUrl: '', error: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cleanValue, size, margin, darkColor, lightColor]);

  const isCurrent = Boolean(cleanValue) && qrState.value === cleanValue;
  const dataUrl = isCurrent ? qrState.dataUrl : '';
  const hasError = isCurrent && qrState.error;

  if (!cleanValue || hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F1F5F9',
          color: '#475569',
          borderRadius: '10px',
          fontSize: '0.8rem',
          fontWeight: 700,
          textAlign: 'center',
          padding: '12px',
          boxSizing: 'border-box',
          ...style
        }}
      >
        QR unavailable
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        role="status"
        aria-label={alt}
        className="animate-pulse"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: '#E2E8F0',
          borderRadius: '10px',
          ...style
        }}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      className={className}
      style={{
        display: 'block',
        width: `${size}px`,
        height: `${size}px`,
        imageRendering: 'pixelated',
        ...style
      }}
    />
  );
}
