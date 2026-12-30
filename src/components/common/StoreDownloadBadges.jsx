import { BRAND_CONFIG } from '../../config/brandConfig';
import { useLanguage } from '../../context/LanguageContext';
import { isNativeApp } from '../../utils/platform';

export default function StoreDownloadBadges({ className = '' }) {
  const { t } = useLanguage();

  if (isNativeApp()) {
    return null;
  }

  return (
    <div className={`store-badges-row ${className}`.trim()}>
      <a
        href={BRAND_CONFIG.appStoreUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="store-badge-btn store-badge-btn--live"
        aria-label={t('appStoreAriaLabel')}
      >
        <svg
          className="store-badge-icon"
          width="20"
          height="24"
          viewBox="0 0 384 512"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
        </svg>
        <span className="store-badge-copy">
          <span className="store-badge-eyebrow">{t('downloadOnThe')}</span>
          <span className="store-badge-title" dir="ltr">App Store</span>
        </span>
      </a>

      <div
        className="store-badge-btn store-badge-btn--soon"
        aria-label={t('googlePlayComingSoonAria')}
      >
        <svg
          className="store-badge-icon"
          width="20"
          height="22"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M3.61 1.814L13.793 12 3.61 22.186a1.75 1.75 0 0 1-.61-1.335V3.15c0-.517.224-.995.61-1.336zm1.42-.943l11.61 6.625-2.165 2.165L5.03.871zm12.84 7.326l2.52 1.438c.813.464.813 1.635 0 2.099l-2.52 1.438-2.448-2.487 2.448-2.488zM5.03 23.129l9.445-8.79 2.165 2.165-11.61 6.625z" />
        </svg>
        <span className="store-badge-copy">
          <span className="store-badge-eyebrow store-badge-eyebrow--soon">{t('comingSoon')}</span>
          <span className="store-badge-title store-badge-title--soon" dir="ltr">Google Play</span>
        </span>
      </div>
    </div>
  );
}
