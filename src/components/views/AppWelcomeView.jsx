import { useState, useRef } from 'react';
import { Car, Sparkles, Zap, ShieldCheck, Ticket, ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import { TapbringWordmark } from '../common/TapbringMark';

export default function AppWelcomeView({ onNavigateAuth, onOpenTicket }) {
  const { t, isRtl } = useLanguage();
  const { isDark } = useTheme();
  const [slideIndex, setSlideIndex] = useState(0);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketCode, setTicketCode] = useState('');
  const touchStartX = useRef(0);

  const slides = [
    {
      badge: t('slide1Badge'),
      image: '/images/landing/pillar-garage.webp',
      icon: <Car size={18} strokeWidth={2.2} color="#34d399" />,
      accent: '#10b981',
      title: t('slide1Title'),
      desc: t('slide1Desc')
    },
    {
      badge: t('slide2Badge'),
      image: '/images/landing/pillar-wash.webp',
      icon: <Sparkles size={18} strokeWidth={2.2} color="#38bdf8" />,
      accent: '#0284c7',
      title: t('slide2Title'),
      desc: t('slide2Desc')
    },
    {
      badge: t('slide3Badge'),
      image: '/images/landing/pillar-delivery.webp',
      icon: <Zap size={18} strokeWidth={2.2} color="#fbbf24" />,
      accent: '#f59e0b',
      title: t('slide3Title'),
      desc: t('slide3Desc')
    },
    {
      badge: t('pillar4Badge'),
      image: '/images/landing/pillar-security.webp',
      icon: <ShieldCheck size={18} strokeWidth={2.2} color="#c084fc" />,
      accent: '#9333ea',
      title: t('pillar4Title'),
      desc: t('pillar4Desc')
    }
  ];

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    const forward = isRtl ? diff < -45 : diff > 45;
    const backward = isRtl ? diff > 45 : diff < -45;
    if (forward && slideIndex < slides.length - 1) setSlideIndex(slideIndex + 1);
    else if (backward && slideIndex > 0) setSlideIndex(slideIndex - 1);
  };

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    if (!ticketCode.trim()) return;
    const cleaned = ticketCode.trim().includes('ticket=')
      ? new URLSearchParams(ticketCode.split('?')[1]).get('ticket')
      : ticketCode.trim();
    if (cleaned) {
      setShowTicketModal(false);
      onOpenTicket(cleaned);
    }
  };

  const current = slides[slideIndex];

  return (
    <div
      className="app-welcome-shell"
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
        boxSizing: 'border-box'
      }}
    >
      <div className="app-welcome-glow" />

      <div className="app-welcome-header" style={{ flexShrink: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
          <TapbringWordmark size={28} dark={isDark} />
          <div
            style={{
              fontSize: '0.6rem',
              fontWeight: 700,
              color: isDark ? '#34d399' : '#059669',
              letterSpacing: '1px',
              textTransform: 'uppercase'
            }}
          >
            {t('brandSubtitle')}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <LanguageSwitcher darkSurface={isDark} />
          <button
            onClick={() => setShowTicketModal(true)}
            className="app-welcome-pill-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Ticket size={15} strokeWidth={2.2} color={isDark ? '#34d399' : '#10b981'} />
            <span>{t('trackTicket')}</span>
          </button>
        </div>
      </div>

      <div
        className="app-welcome-stage"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '12px 0',
          gap: '14px'
        }}
      >
        <div
          key={slideIndex}
          className="app-welcome-card animate-scale-in"
          style={{
            padding: 0,
            overflow: 'hidden',
            width: '100%',
            maxWidth: '400px',
            borderRadius: '22px'
          }}
        >
          {/* Full-bleed Hospitality Photo Header */}
          <div style={{ position: 'relative', width: '100%', height: '195px', overflow: 'hidden' }}>
            <img
              src={current.image}
              alt={current.title}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block'
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: isDark
                  ? 'linear-gradient(180deg, rgba(15,23,42,0.08) 0%, rgba(15,23,42,0.28) 55%, rgba(22,30,49,0.98) 100%)'
                  : 'linear-gradient(180deg, rgba(15,23,42,0.05) 0%, rgba(15,23,42,0.18) 55%, rgba(255,255,255,0.96) 100%)'
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: '12px',
                [isRtl ? 'right' : 'left']: '12px',
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {current.icon}
            </div>
            <div
              style={{
                position: 'absolute',
                top: '14px',
                [isRtl ? 'left' : 'right']: '12px',
                padding: '4px 10px',
                borderRadius: '999px',
                background: 'rgba(15, 23, 42, 0.68)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#e2e8f0',
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.6px'
              }}
            >
              {slideIndex + 1} / {slides.length}
            </div>
          </div>

          {/* Slide Copy */}
          <div style={{ padding: '14px 20px 22px 20px', textAlign: 'center' }}>
            <span
              className="app-welcome-badge"
              style={{ marginBottom: '6px', display: 'inline-block' }}
            >
              {current.badge}
            </span>
            <h1
              className="app-welcome-title"
              style={{ fontSize: '1.42rem', margin: '0 0 8px 0', lineHeight: 1.2 }}
            >
              {current.title}
            </h1>
            <p
              className="app-welcome-desc"
              style={{ fontSize: '0.9rem', lineHeight: 1.5, margin: 0 }}
            >
              {current.desc}
            </p>
          </div>
        </div>

        <div className="app-welcome-dots" style={{ marginTop: 0 }}>
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => setSlideIndex(i)}
              className={`app-welcome-dot ${i === slideIndex ? 'active' : ''}`}
            />
          ))}
        </div>
      </div>

      <div
        className="app-welcome-dock"
        style={{
          flexShrink: 0,
          gap: '10px',
          paddingTop: '4px',
          paddingBottom: '6px'
        }}
      >
        <button
          onClick={() => onNavigateAuth('customer_register')}
          className="btn-green"
          style={{ padding: '15px', fontSize: '1rem', borderRadius: '14px' }}
        >
          {t('getStarted')}
        </button>

        <button
          onClick={() => onNavigateAuth('customer_login')}
          className="app-welcome-secondary-btn"
          style={{ padding: '14px', borderRadius: '14px' }}
        >
          {t('alreadyHaveAccount')}
        </button>

        <button
          onClick={() => onNavigateAuth('staff_login')}
          className="app-welcome-staff-link"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 0 4px 0',
            marginTop: '2px'
          }}
        >
          <span>{t('partnerSignIn')}</span>
          {isRtl ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
        </button>
      </div>

      {showTicketModal && (
        <div className="modal-overlay" onClick={() => setShowTicketModal(false)}>
          <div className="vibrant-card animate-scale-in" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontSize: '1.45rem', fontWeight: 800 }}>{t('trackLiveTicket')}</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '20px', fontWeight: 500 }}>
              {t('trackLiveTicketDesc')}
            </p>
            <form onSubmit={handleTrackSubmit}>
              <input
                type="text"
                placeholder={t('ticketInputPlaceholder')}
                className="vibrant-input"
                style={{ marginBottom: '16px' }}
                value={ticketCode}
                onChange={(e) => setTicketCode(e.target.value)}
                autoFocus
              />
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>{t('trackCar')}</button>
                <button type="button" onClick={() => setShowTicketModal(false)} className="btn-outline" style={{ flex: 1 }}>{t('cancel')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}