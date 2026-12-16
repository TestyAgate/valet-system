import { useState } from 'react';
import { Sparkles, Car } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import LegalModal from '../modals/LegalModal';
import { BRAND_CONFIG } from '../../config/brandConfig';

export default function LandingPageView({ onNavigateAuth, onOpenTicket }) {
  const { t, isRtl } = useLanguage();
  const [ticketCodeInput, setTicketCodeInput] = useState('');
  const [legalModalType, setLegalModalType] = useState(null);

  const handleTicketLookup = (e) => {
    e.preventDefault();
    if (!ticketCodeInput.trim()) return;
    const cleaned = ticketCodeInput.trim().includes('ticket=')
      ? new URLSearchParams(ticketCodeInput.split('?')[1]).get('ticket')
      : ticketCodeInput.trim();
    if (cleaned) onOpenTicket(cleaned);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg-color)', display: 'flex', flexDirection: 'column' }}>
      {/* Top Navbar */}
      <nav className="landing-nav">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src={BRAND_CONFIG.iconDark}
            alt={BRAND_CONFIG.appName}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              objectFit: 'cover',
              boxShadow: 'var(--shadow-md)',
              flexShrink: 0
            }}
          />
          <div>
            <span style={{ fontWeight: 900, fontSize: '1.25rem', letterSpacing: '-0.5px', color: 'var(--text-main)', display: 'block', lineHeight: 1.1 }}>{BRAND_CONFIG.appName.toUpperCase()}</span>
            <span style={{ display: 'block', fontSize: '0.65rem', fontWeight: 700, color: 'var(--accent-green)', letterSpacing: '1.2px', textTransform: 'uppercase' }}>{t('brandSubtitle')}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <LanguageSwitcher />
          <button onClick={() => onNavigateAuth('customer_login')} className="btn-outline" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.88rem' }}>{t('login')}</button>
          <button onClick={() => onNavigateAuth('customer_register')} className="btn-green" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.88rem' }}>{t('register')}</button>
        </div>
      </nav>

      {/* Hero Section */}
      <div style={{ padding: '0 16px', width: '100%', boxSizing: 'border-box' }}>
        <section className="landing-hero animate-scale-in">
          <img className="landing-hero-bg" src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1800&q=80" alt="Luxury Porsche at Hotel Valet" />
          <div className="landing-hero-gradient" />

          <div className="landing-hero-content" style={{ textAlign: isRtl ? 'right' : 'left' }}>
            <div className="hero-badge">
              <Sparkles size={14} strokeWidth={2.2} />
              <span>{t('heroBadge')}</span>
            </div>
            <h1 style={{ fontSize: 'clamp(1.85rem, 5vw, 3.8rem)', fontWeight: 900, margin: '0 0 16px 0', lineHeight: 1.1, letterSpacing: '-1px', color: '#ffffff', wordBreak: 'break-word' }}>
              {t('heroTitle')}
            </h1>
            <p style={{ fontSize: 'clamp(0.95rem, 2.5vw, 1.15rem)', color: '#cbd5e1', lineHeight: 1.55, marginBottom: '28px', fontWeight: 400 }}>
              {t('heroDesc')}
            </p>

            <div className="hero-actions">
              <button onClick={() => onNavigateAuth('customer_register')} className="btn-green" style={{ width: 'auto', padding: '16px 28px', fontSize: '1.05rem' }}>
                <Car size={19} strokeWidth={2.2} />
                <span>{t('registerCarFree')}</span>
              </button>
              <button onClick={() => onNavigateAuth('customer_login')} className="btn-outline" style={{ width: 'auto', padding: '16px 24px', background: 'rgba(255,255,255,0.1)', color: 'white', borderColor: 'rgba(255,255,255,0.25)', backdropFilter: 'blur(8px)' }}>
                {t('openVipPass')}
              </button>
            </div>

            <form onSubmit={handleTicketLookup} className="hero-ticket-form">
              <input
                type="text"
                placeholder={t('ticketInputPlaceholder')}
                value={ticketCodeInput}
                onChange={(e) => setTicketCodeInput(e.target.value)}
                style={{ background: 'transparent', border: 'none', color: 'white', padding: '10px 12px', flex: 1, minWidth: 0, width: '100%', boxSizing: 'border-box', fontSize: '0.95rem', outline: 'none', fontFamily: 'var(--font-ui)' }}
              />
              <button type="submit" className="btn-blue" style={{ width: 'auto', padding: '10px 20px', fontSize: '0.9rem', whiteSpace: 'nowrap', flexShrink: 0 }}>{t('trackCar')}</button>
            </form>
          </div>
        </section>
      </div>

      {/* 4 Visual Pillars */}
      <div style={{ textAlign: 'center', maxWidth: '800px', margin: '0 auto 48px auto', padding: '0 24px' }}>
        <span style={{ color: 'var(--accent-green)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.5px', fontSize: '0.85rem' }}>{t('whyChooseUs')}</span>
        <h2 style={{ fontSize: '2.5rem', fontWeight: 900, margin: '8px 0 12px 0', letterSpacing: '-1px' }}>{t('engineeredLuxury')}</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', fontWeight: 500 }}>{t('engineeredLuxuryDesc')}</p>
      </div>

      <section className="feature-grid">
        <div className="feature-card">
          <img className="feature-img" src="https://images.unsplash.com/photo-1617788138017-80ad40651399?auto=format&fit=crop&w=800&q=80" alt="VIP Garage Pass" />
          <div style={{ padding: '24px' }}>
            <span className="status-badge status-ready" style={{ marginBottom: '12px' }}>{t('pillar1Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar1Title')}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar1Desc')}</p>
          </div>
        </div>

        <div className="feature-card">
          <img className="feature-img" src="https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&w=800&q=80" alt="Luxury Car Detailing" />
          <div style={{ padding: '24px' }}>
            <span className="status-badge wash-washing" style={{ marginBottom: '12px' }}>{t('pillar2Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar2Title')}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar2Desc')}</p>
          </div>
        </div>

        <div className="feature-card">
          <img className="feature-img" src="https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80" alt="Five Star Hotel Entrance" />
          <div style={{ padding: '24px' }}>
            <span className="status-badge status-incoming" style={{ marginBottom: '12px' }}>{t('pillar3Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar3Title')}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar3Desc')}</p>
          </div>
        </div>

        <div className="feature-card">
          <img className="feature-img" src="https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80" alt="Secure Key Handover" />
          <div style={{ padding: '24px' }}>
            <span className="status-badge status-draft" style={{ marginBottom: '12px' }}>{t('pillar4Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar4Title')}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar4Desc')}</p>
          </div>
        </div>
      </section>

      {/* B2B SaaS Banner */}
      <section style={{ maxWidth: '1300px', margin: '0 auto 64px auto', padding: '0 24px', width: '100%', boxSizing: 'border-box' }}>
        <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', borderRadius: '24px', padding: '48px', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '24px', boxShadow: 'var(--shadow-lg)' }}>
          <div style={{ maxWidth: '680px', textAlign: isRtl ? 'right' : 'left' }}>
            <span style={{ color: '#38bdf8', fontWeight: 800, fontSize: '0.85rem', letterSpacing: '1.5px', textTransform: 'uppercase' }}>{t('b2bEyebrow')}</span>
            <h3 style={{ fontSize: '2rem', fontWeight: 900, margin: '8px 0 12px 0' }}>{t('b2bTitle')}</h3>
            <p style={{ color: '#94a3b8', margin: 0, lineHeight: 1.6, fontSize: '1.05rem' }}>{t('b2bDesc')}</p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button onClick={() => onNavigateAuth('staff_login')} className="btn-green" style={{ width: 'auto', padding: '16px 28px' }}>{t('partnerPortalLogin')}</button>
          </div>
        </div>
      </section>
      <footer style={{ borderTop: '1px solid var(--card-border)', padding: '24px', marginTop: 'auto' }}>
        <div style={{ maxWidth: '1300px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          <span>© {new Date().getFullYear()} {BRAND_CONFIG.appName}. All rights reserved.</span>
          <div style={{ display: 'flex', gap: '20px' }}>
            <button type="button" onClick={() => setLegalModalType('privacy')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'var(--font-ui)' }}>Privacy Policy</button>
            <button type="button" onClick={() => setLegalModalType('terms')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'var(--font-ui)' }}>Terms of Service</button>
          </div>
        </div>
      </footer>

      <LegalModal type={legalModalType} onClose={() => setLegalModalType(null)} />
    </div>
  );
}