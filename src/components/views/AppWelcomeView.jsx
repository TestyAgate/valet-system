import { useState, useRef } from 'react';
import { Car, Sparkles, Zap, Ticket, ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';

export default function AppWelcomeView({ onNavigateAuth, onOpenTicket }) {
  const { t, isRtl } = useLanguage();
  const [slideIndex, setSlideIndex] = useState(0);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketCode, setTicketCode] = useState('');
  const touchStartX = useRef(0);

  const slides = [
    { badge: t('slide1Badge'), icon: <Car size={36} strokeWidth={1.8} color="#34d399" />, title: t('slide1Title'), desc: t('slide1Desc') },
    { badge: t('slide2Badge'), icon: <Sparkles size={36} strokeWidth={1.8} color="#38bdf8" />, title: t('slide2Title'), desc: t('slide2Desc') },
    { badge: t('slide3Badge'), icon: <Zap size={36} strokeWidth={1.8} color="#fbbf24" />, title: t('slide3Title'), desc: t('slide3Desc') }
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
    <div className="app-welcome-shell">
      <div className="app-welcome-glow" />

      <div className="app-welcome-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src="/icon-192.png"
            alt="Sky Valet"
            style={{ width: '38px', height: '38px', borderRadius: '10px', objectFit: 'cover' }}
          />
          <div>
            <div style={{ fontWeight: 900, fontSize: '1.1rem', letterSpacing: '0.5px', color: '#fff', lineHeight: 1.1 }}>SKY VALET</div>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#34d399', letterSpacing: '1px' }}>{t('brandSubtitle')}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <LanguageSwitcher darkSurface={true} />
          <button
            onClick={() => setShowTicketModal(true)}
            className="app-welcome-pill-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Ticket size={15} strokeWidth={2.2} color="#34d399" />
            <span>{t('trackTicket')}</span>
          </button>
        </div>
      </div>

      <div className="app-welcome-stage" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <div key={slideIndex} className="app-welcome-card animate-scale-in">
          <div className="app-welcome-icon-orb">{current.icon}</div>
          <span className="app-welcome-badge">{current.badge}</span>
          <h1 className="app-welcome-title">{current.title}</h1>
          <p className="app-welcome-desc">{current.desc}</p>
        </div>

        <div className="app-welcome-dots">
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

      <div className="app-welcome-dock">
        <button onClick={() => onNavigateAuth('customer_register')} className="btn-green" style={{ padding: '16px', fontSize: '1.02rem', borderRadius: '14px' }}>
          {t('getStarted')}
        </button>

        <button onClick={() => onNavigateAuth('customer_login')} className="app-welcome-secondary-btn">
          {t('alreadyHaveAccount')}
        </button>

        <button
          onClick={() => onNavigateAuth('staff_login')}
          className="app-welcome-staff-link"
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          <span>{t('partnerSignIn')}</span>
          {isRtl ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
        </button>
      </div>

      {showTicketModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in">
            <h3 style={{ marginTop: 0, fontSize: '1.45rem', fontWeight: 800 }}>{t('trackLiveTicket')}</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '20px', fontWeight: 500 }}>
              {t('trackLiveTicketDesc')}
            </p>
            <form onSubmit={handleTrackSubmit}>
              <input
                type="text"
                placeholder="e.g. ticket_173..."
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