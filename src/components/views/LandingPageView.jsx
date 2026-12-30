import { useState } from 'react';
import { Sparkles, Car, Check, Building2, ArrowRight, Crown, Zap } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import LegalModal from '../modals/LegalModal';
import HotelApplyModal from '../modals/HotelApplyModal';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { STARTUP_PLANS, getLocalizedPlan } from '../../config/planConfig';
import { TapbringWordmark } from '../common/TapbringMark';
import StoreDownloadBadges from '../common/StoreDownloadBadges';

export default function LandingPageView({ onNavigateAuth, onOpenTicket }) {
  const { t, lang, isRtl } = useLanguage();
  const [ticketCodeInput, setTicketCodeInput] = useState('');
  const [legalModalType, setLegalModalType] = useState(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('signature');

  const openApplyModal = (planId = 'signature') => {
    setSelectedPlanId(planId);
    setApplyModalOpen(true);
  };

  const scrollToPlans = () => {
    const el = document.getElementById('hospitality-plans');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleTicketLookup = (e) => {
    e.preventDefault();
    if (!ticketCodeInput.trim()) return;
    const cleaned = ticketCodeInput.trim().includes('ticket=')
      ? new URLSearchParams(ticketCodeInput.split('?')[1]).get('ticket')
      : ticketCodeInput.trim();
    if (cleaned) onOpenTicket(cleaned);
  };

  return (
    <div
      className="landing-light-lock"
      style={{
        minHeight: '100vh',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        display: 'flex',
        flexDirection: 'column',
        colorScheme: 'light'
      }}
    >
      <style>{`
        .landing-light-lock {
          --bg-color: #ffffff;
          --card-bg: #ffffff;
          --card-border: #e2e8f0;
          --text-main: #0f172a;
          --text-muted: #475569;
          --shadow-sm: 0 2px 10px rgba(15, 23, 42, 0.05);
          --shadow-md: 0 8px 24px rgba(15, 23, 42, 0.08);
          --shadow-lg: 0 18px 44px rgba(15, 23, 42, 0.12);
          background-color: #ffffff !important;
          color: #0f172a !important;
        }
        .landing-light-lock .landing-nav {
          position: sticky;
          top: 0;
          z-index: 50;
          background: rgba(255, 255, 255, 0.96) !important;
          backdrop-filter: blur(12px);
          border-bottom: 1px solid #e2e8f0 !important;
          box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
          margin-bottom: 20px;
        }

        .landing-light-lock .landing-lang-wrap > button {
       background: #ffffff !important;
       color: #0f172a !important;
       border: 1.5px solid #cbd5e1 !important;
       box-shadow: none !important;
     }
     .landing-light-lock .landing-lang-wrap > button:hover {
       background: #f8fafc !important;
       border-color: #94a3b8 !important;
     }
     .landing-light-lock .landing-lang-wrap > button svg,
     .landing-light-lock .landing-lang-wrap > button span {
       color: #0f172a !important;
       stroke: #0f172a !important;
     }

        .landing-light-lock .landing-nav .btn-outline,
        .landing-light-lock .landing-nav .lang-switcher-btn,
        .landing-light-lock .feature-card,
        .landing-light-lock .plan-card-light .btn-outline {
          background: #ffffff !important;
          color: #0f172a !important;
          border-color: #cbd5e1 !important;
        }
        .landing-light-lock .landing-nav .btn-outline:hover,
        .landing-light-lock .plan-card-light .btn-outline:hover {
          background: #f8fafc !important;
          border-color: #94a3b8 !important;
        }
        .landing-light-lock .feature-card {
          border: 1px solid #e2e8f0 !important;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06) !important;
        }
        .landing-light-lock h2,
        .landing-light-lock h3 {
          color: #0f172a;
        }
      `}</style>

      {/* Top Navbar */}
      <nav className="landing-nav">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
          <TapbringWordmark size={26} dark={false} />
          <span style={{ display: 'block', fontSize: '0.64rem', fontWeight: 800, color: '#059669', letterSpacing: '1.3px', textTransform: 'uppercase', lineHeight: 1 }}>
            {t('brandSubtitle')}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            onClick={scrollToPlans}
            className="btn-outline"
            style={{ width: 'auto', padding: '8px 14px', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: 'none' }}
          >
            <Building2 size={15} />
            <span>{t('forHotelsProperties')}</span>
          </button>
          <div className="landing-lang-wrap" style={{ display: 'inline-flex' }}>
            <LanguageSwitcher darkSurface={false} />
          </div>
          <button onClick={() => onNavigateAuth('customer_login')} className="btn-outline" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.88rem', boxShadow: 'none' }}>{t('login')}</button>
          <button onClick={() => onNavigateAuth('customer_register')} className="btn-green" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.88rem' }}>{t('register')}</button>
        </div>
      </nav>

      {/* Hero Section */}
      <div style={{ padding: '0 16px', width: '100%', boxSizing: 'border-box' }}>
        <section className="landing-hero animate-scale-in">
          <img
            className="landing-hero-bg"
            src="/images/landing/hero-concierge.webp"
            alt="Luxury hotel valet arrival powered by Tapbring"
            fetchPriority="high"
          />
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
              <button onClick={() => onNavigateAuth('customer_login')} className="btn-outline" style={{ width: 'auto', padding: '16px 24px', background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.28)', backdropFilter: 'blur(8px)' }}>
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

            <StoreDownloadBadges />
          </div>
        </section>
      </div>

      {/* 4 Visual Pillars */}
      <div style={{ textAlign: 'center', maxWidth: '800px', margin: '0 auto 48px auto', padding: '0 24px' }}>
        <span style={{ color: '#059669', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.5px', fontSize: '0.85rem' }}>{t('whyChooseUs')}</span>
        <h2 style={{ fontSize: '2.5rem', fontWeight: 900, margin: '8px 0 12px 0', letterSpacing: '-1px', color: '#0f172a' }}>{t('engineeredLuxury')}</h2>
        <p style={{ color: '#475569', fontSize: '1.1rem', fontWeight: 500 }}>{t('engineeredLuxuryDesc')}</p>
      </div>

      <section className="feature-grid">
        <div className="feature-card">
          <img
            className="feature-img"
            src="/images/landing/pillar-garage.webp"
            alt="Digital VIP Fleet Garage drop-off"
            loading="lazy"
          />
          <div style={{ padding: '24px' }}>
            <span className="status-badge status-ready" style={{ marginBottom: '12px' }}>{t('pillar1Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar1Title')}</h3>
            <p style={{ margin: 0, color: '#475569', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar1Desc')}</p>
          </div>
        </div>

        <div className="feature-card">
          <img
            className="feature-img"
            src="/images/landing/pillar-wash.webp"
            alt="1-Tap Wash Bay and EV Charging detailing"
            loading="lazy"
          />
          <div style={{ padding: '24px' }}>
            <span
              className="status-badge wash-washing"
              style={{ marginBottom: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Sparkles size={12} />
              <span>{t('pillar2Badge')}</span>
              <Zap size={12} />
            </span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar2Title')}</h3>
            <p style={{ margin: 0, color: '#475569', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar2Desc')}</p>
          </div>
        </div>

        <div className="feature-card">
          <img
            className="feature-img"
            src="/images/landing/pillar-delivery.webp"
            alt="Pinpoint vehicle summon from hotel lounge"
            loading="lazy"
          />
          <div style={{ padding: '24px' }}>
            <span className="status-badge status-incoming" style={{ marginBottom: '12px' }}>{t('pillar3Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar3Title')}</h3>
            <p style={{ margin: 0, color: '#475569', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar3Desc')}</p>
          </div>
        </div>

        <div className="feature-card">
          <img
            className="feature-img"
            src="/images/landing/pillar-security.webp"
            alt="Anti-theft security PIN key handover"
            loading="lazy"
          />
          <div style={{ padding: '24px' }}>
            <span className="status-badge status-draft" style={{ marginBottom: '12px' }}>{t('pillar4Badge')}</span>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>{t('pillar4Title')}</h3>
            <p style={{ margin: 0, color: '#475569', lineHeight: 1.6, fontWeight: 500 }}>{t('pillar4Desc')}</p>
          </div>
        </div>
      </section>

      {/* 5 Startup Hospitality Plans */}
      <section
        id="hospitality-plans"
        style={{ maxWidth: '1380px', margin: '16px auto 64px auto', padding: '0 20px', width: '100%', boxSizing: 'border-box' }}
      >
        <div style={{ textAlign: 'center', maxWidth: '780px', margin: '0 auto 36px auto' }}>
          <span style={{ color: '#059669', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.5px', fontSize: '0.82rem' }}>
            {t('plansEyebrow')}
          </span>
          <h2 style={{ fontSize: 'clamp(1.9rem, 4vw, 2.5rem)', fontWeight: 900, margin: '8px 0 12px 0', letterSpacing: '-0.8px', color: '#0f172a' }}>
            {t('plansTitle')}
          </h2>
          <p style={{ color: '#475569', fontSize: '1.05rem', lineHeight: 1.6, margin: '0 0 16px 0' }}>
            {t('plansDesc')}
          </p>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              justifyContent: 'center',
              padding: '8px 16px',
              borderRadius: '999px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: '0.82rem',
              fontWeight: 800,
            }}
          >
            <Sparkles size={14} />
            <span>{t('pilotHook')}</span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))',
            gap: '14px',
            alignItems: 'stretch',
          }}
        >
          {STARTUP_PLANS.map((rawPlan) => {
            const plan = getLocalizedPlan(rawPlan, lang);
            const cardDir = isRtl && plan.isLocalized ? 'rtl' : 'ltr';
            return (
              <div
                key={plan.id}
                dir={cardDir}
                className="plan-card-light"
                style={{
                  background: plan.highlight
                    ? 'linear-gradient(180deg, rgba(16, 185, 129, 0.1) 0%, #ffffff 42%)'
                    : '#ffffff',
                  border: plan.highlight
                    ? '2px solid #10b981'
                    : '1px solid #e2e8f0',
                  borderRadius: '20px',
                  padding: '24px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  position: 'relative',
                  textAlign: cardDir === 'rtl' ? 'right' : 'left',
                  boxShadow: plan.highlight ? '0 16px 40px rgba(16, 185, 129, 0.14)' : '0 4px 16px rgba(15, 23, 42, 0.05)',
                }}
              >
                {plan.badge && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '-12px',
                      [cardDir === 'rtl' ? 'right' : 'left']: '18px',
                      background: plan.highlight ? '#10b981' : '#0f172a',
                      color: '#ffffff',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      letterSpacing: '0.5px',
                      textTransform: 'uppercase',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {plan.highlight && <Crown size={11} />}
                    <span>{plan.badge}</span>
                  </div>
                )}

                <div style={{ marginBottom: '14px' }}>
                  <h3 style={{ margin: '4px 0 6px 0', fontSize: '1.22rem', fontWeight: 900, color: '#0f172a' }}>{plan.name}</h3>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#475569', minHeight: '38px', lineHeight: 1.45 }}>
                    {plan.tagline}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginBottom: '16px', flexWrap: 'wrap' }}>
                  <span dir="ltr" style={{ fontSize: plan.price.length > 6 ? '1.45rem' : '1.9rem', fontWeight: 900, letterSpacing: '-0.8px', color: '#0f172a' }}>
                    {plan.price}
                  </span>
                  {plan.period && <span style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>{plan.period}</span>}
                </div>

                <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px 0', display: 'grid', gap: '9px', flex: 1 }}>
                  {plan.features.map((feat, idx) => (
                    <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.83rem', color: '#475569', lineHeight: 1.45 }}>
                      <Check size={15} style={{ color: '#10b981', flexShrink: 0, marginTop: '2px' }} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => openApplyModal(plan.id)}
                  className={plan.highlight ? 'btn-green' : 'btn-outline'}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    boxShadow: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <span>{plan.ctaLabel}</span>
                  <ArrowRight size={15} style={{ transform: cardDir === 'rtl' ? 'scaleX(-1)' : 'none' }} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Hospitality Partner Banner */}
      <section style={{ maxWidth: '1320px', margin: '0 auto 64px auto', padding: '0 24px', width: '100%', boxSizing: 'border-box' }}>
        <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', borderRadius: '24px', padding: '44px 40px', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '24px', boxShadow: '0 20px 44px rgba(15, 23, 42, 0.18)' }}>
          <div style={{ maxWidth: '660px', textAlign: isRtl ? 'right' : 'left' }}>
            <span style={{ color: '#38bdf8', fontWeight: 800, fontSize: '0.82rem', letterSpacing: '1.5px', textTransform: 'uppercase' }}>
              {t('b2bEyebrow')}
            </span>
            <h3 style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.05rem)', fontWeight: 900, margin: '8px 0 12px 0', lineHeight: 1.2, color: '#ffffff' }}>
              {t('b2bTitle')}
            </h3>
            <p style={{ color: '#94a3b8', margin: 0, lineHeight: 1.6, fontSize: '1.02rem' }}>
              {t('b2bDesc')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              onClick={() => openApplyModal('signature')}
              className="btn-green"
              style={{ width: 'auto', padding: '16px 26px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <Building2 size={18} />
              <span>{t('applyForProperty')}</span>
            </button>
            <button
              onClick={() => onNavigateAuth('staff_login')}
              className="btn-outline"
              style={{ width: 'auto', padding: '16px 24px', background: 'rgba(255,255,255,0.08)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.22)' }}
            >
              {t('partnerPortalLogin')}
            </button>
          </div>
        </div>
      </section>

      <footer style={{ borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', padding: '24px', marginTop: 'auto' }}>
        <div style={{ maxWidth: '1320px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', fontSize: '0.85rem', color: '#475569', fontWeight: 600 }}>
          <span>© {new Date().getFullYear()} {BRAND_CONFIG.appName}. {t('allRightsReserved')}</span>
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <a href="/privacy" target="_blank" rel="noreferrer" style={{ color: '#475569', fontWeight: 700, textDecoration: 'none', fontFamily: 'var(--font-ui)' }}>{t('privacyPolicy')}</a>
            <a href="/terms" target="_blank" rel="noreferrer" style={{ color: '#475569', fontWeight: 700, textDecoration: 'none', fontFamily: 'var(--font-ui)' }}>{t('termsOfService')}</a>
            <a href="/support" target="_blank" rel="noreferrer" style={{ color: '#475569', fontWeight: 700, textDecoration: 'none', fontFamily: 'var(--font-ui)' }}>{t('supportLink')}</a>
            <a href="/delete-account" target="_blank" rel="noreferrer" style={{ color: '#475569', fontWeight: 700, textDecoration: 'none', fontFamily: 'var(--font-ui)' }}>{t('deleteAccountLink')}</a>
          </div>
        </div>
      </footer>

      <LegalModal type={legalModalType} onClose={() => setLegalModalType(null)} />
      <HotelApplyModal
        isOpen={applyModalOpen}
        initialPlanId={selectedPlanId}
        onClose={() => setApplyModalOpen(false)}
      />
    </div>
  );
}