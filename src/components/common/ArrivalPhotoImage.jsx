import { useState } from 'react';
import { Clock } from 'lucide-react';
import { isPhotoUrlExpired } from '../../utils/photoStorage';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Renders an arrival photo (supports both Firebase Storage https:// URLs and
 * legacy data:image/ base64 URLs) with automatic 14-day expiration and HTTP 404
 * fallback to a WCAG AA dark/light "Photo expired (14-day retention)" card.
 */
export default function ArrivalPhotoImage({
  src,
  ticket = null,
  alt = 'Arrival vehicle photo',
  variant = 'card', // 'card' | 'hero' | 'thumb' | 'tile'
  surface = 'auto', // 'auto' | 'dark'
  className = '',
  style,
  fallbackStyle,
  onClick,
  onUnavailable
}) {
  const { t } = useLanguage();
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src) return null;

  const isExpired = isPhotoUrlExpired(ticket, src) || failedSrc === src;
  const expiredLabel = t('photoExpiredTitle');
  const shortLabel = t('photoExpiredShort');

  if (isExpired) {
    const surfaceClass = surface === 'dark' ? 'tb-photo-expired--dark' : 'tb-photo-expired--auto';
    const variantClass = `tb-photo-expired--${variant}`;

    if (variant === 'thumb') {
      return (
        <span
          className={`tb-photo-expired ${surfaceClass} ${variantClass} ${className}`.trim()}
          style={fallbackStyle || style}
          title={expiredLabel}
          aria-label={expiredLabel}
          role="img"
        >
          <Clock size={15} strokeWidth={2.2} aria-hidden="true" />
        </span>
      );
    }

    if (variant === 'tile') {
      return (
        <div
          className={`tb-photo-expired ${surfaceClass} ${variantClass} ${className}`.trim()}
          style={fallbackStyle}
          role="status"
          aria-label={expiredLabel}
        >
          <span className="tb-photo-expired-icon tb-photo-expired-icon--sm" aria-hidden="true">
            <Clock size={13} strokeWidth={2.3} />
          </span>
          <span className="tb-photo-expired-text">{shortLabel}</span>
        </div>
      );
    }

    return (
      <div
        className={`tb-photo-expired ${surfaceClass} ${variantClass} ${className}`.trim()}
        style={fallbackStyle}
        role="status"
        aria-label={expiredLabel}
      >
        <span className="tb-photo-expired-icon" aria-hidden="true">
          <Clock size={variant === 'hero' ? 18 : 16} strokeWidth={2.2} />
        </span>
        <span className="tb-photo-expired-text">{expiredLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
      style={style}
      onClick={onClick}
      onError={() => {
        setFailedSrc(src);
        if (typeof onUnavailable === 'function') {
          onUnavailable(src);
        }
      }}
    />
  );
}
