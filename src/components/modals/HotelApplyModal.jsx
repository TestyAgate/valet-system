import { useState, useEffect } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';
import { X, Building2, Send, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { STARTUP_PLANS, getLocalizedPlan } from '../../config/planConfig';

const PROPERTY_TYPES = [
  { value: '5-Star Hotel / Resort', key: 'propTypeHotel' },
  { value: 'Boutique Hotel', key: 'propTypeBoutique' },
  { value: 'Fine Dining Restaurant', key: 'propTypeRestaurant' },
  { value: 'Private Club / Lounge', key: 'propTypeClub' },
  { value: 'Luxury Mall / Commercial Complex', key: 'propTypeMall' },
  { value: 'Hospital / Medical Center', key: 'propTypeHospital' },
  { value: 'Valet Operator / Multi-Property', key: 'propTypeOperator' },
];

const VOLUME_OPTIONS = [
  { value: 'Under 50 vehicles / day', key: 'volUnder50' },
  { value: '50 – 150 vehicles / day', key: 'vol50to150' },
  { value: '150 – 400 vehicles / day', key: 'vol150to400' },
  { value: '400+ vehicles / day', key: 'vol400Plus' },
];

export default function HotelApplyModal({ isOpen, initialPlanId = 'signature', onClose }) {
  const { t, lang, isRtl } = useLanguage();
  const [form, setForm] = useState({
    venueName: '',
    venueType: PROPERTY_TYPES[0].value,
    contactName: '',
    email: '',
    phone: '',
    cityCountry: '',
    dailyVolume: VOLUME_OPTIONS[1].value,
    planId: initialPlanId || 'signature',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setForm((prev) => ({ ...prev, planId: initialPlanId || 'signature' }));
      setSubmitted(false);
      setError('');
    }
  }, [isOpen, initialPlanId]);

  if (!isOpen) return null;

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (
      form.venueName.trim().length < 2 ||
      form.contactName.trim().length < 2 ||
      form.email.trim().length < 5 ||
      form.phone.trim().length < 5
    ) {
      setError(t('applyErrRequired'));
      return;
    }

    setSubmitting(true);
    try {
      const selectedPlan = STARTUP_PLANS.find((p) => p.id === form.planId) || STARTUP_PLANS[2];
      const submitApplication = httpsCallable(functions, 'submitPartnerApplication');
      await submitApplication({
        venueName: form.venueName.trim(),
        venueType: form.venueType,
        contactName: form.contactName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        cityCountry: form.cityCountry.trim(),
        dailyVolume: form.dailyVolume,
        planId: selectedPlan.id,
        notes: form.notes.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      console.error('Partner application failed:', err);
      if (err?.code === 'functions/resource-exhausted') {
        setError(err?.message || t('applyErrSubmit'));
      } else {
        setError(t('applyErrSubmit'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto',
      }}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '580px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--card-bg, #ffffff)',
          border: '1px solid var(--card-border, #e2e8f0)',
          borderRadius: '22px',
          padding: '28px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
          color: 'var(--text-main, #0f172a)',
          position: 'relative',
          textAlign: isRtl ? 'right' : 'left',
        }}
      >
        <button
          onClick={onClose}
          aria-label={t('close')}
          style={{
            position: 'absolute',
            top: '18px',
            [isRtl ? 'left' : 'right']: '18px',
            background: 'rgba(148,163,184,0.14)',
            border: 'none',
            borderRadius: '10px',
            width: '36px',
            height: '36px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-muted, #64748b)',
            cursor: 'pointer',
          }}
        >
          <X size={18} />
        </button>

        {submitted ? (
          <div style={{ textAlign: 'center', padding: '24px 12px' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px auto',
              }}
            >
              <CheckCircle2 size={34} />
            </div>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '1.5rem', fontWeight: 900 }}>
              {t('applySuccessTitle')}
            </h3>
            <p style={{ margin: '0 0 24px 0', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              {t('applySuccessBody', { name: form.contactName, venue: form.venueName })}
            </p>
            <button onClick={onClose} className="btn-green" style={{ width: 'auto', padding: '12px 28px' }}>
              {t('backToApp')}
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.14)',
                  color: 'var(--accent-green, #10b981)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Building2 size={19} />
              </div>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '1.2px', textTransform: 'uppercase', color: 'var(--accent-green, #10b981)' }}>
                {t('applyEyebrow')}
              </span>
            </div>

            <h3 style={{ margin: '0 0 6px 0', fontSize: '1.5rem', fontWeight: 900 }}>
              {t('applyTitle')}
            </h3>
            <p style={{ margin: '0 0 20px 0', fontSize: '0.92rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {t('applySubtitle')}
            </p>

            {error && (
              <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '12px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#dc2626', fontSize: '0.88rem', fontWeight: 600 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>{t('applyPropertyName')}</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder={t('applyPropertyNamePh')}
                    value={form.venueName}
                    onChange={handleChange('venueName')}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{t('applyPropertyType')}</label>
                  <select value={form.venueType} onChange={handleChange('venueType')} style={inputStyle}>
                    {PROPERTY_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>{t(type.key)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>{t('applyContactName')}</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder={t('applyContactNamePh')}
                    value={form.contactName}
                    onChange={handleChange('contactName')}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{t('applyWorkEmail')}</label>
                  <input
                    type="email"
                    required
                    minLength={5}
                    maxLength={150}
                    placeholder="name@hotel.com"
                    value={form.email}
                    onChange={handleChange('email')}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>{t('applyPhoneWhatsapp')}</label>
                  <input
                    type="tel"
                    required
                    minLength={5}
                    maxLength={40}
                    placeholder="+1 / +972 ..."
                    value={form.phone}
                    onChange={handleChange('phone')}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{t('applyCityCountry')}</label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder={t('applyCityCountryPh')}
                    value={form.cityCountry}
                    onChange={handleChange('cityCountry')}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>{t('applyPreferredPlan')}</label>
                  <select value={form.planId} onChange={handleChange('planId')} style={inputStyle}>
                    {STARTUP_PLANS.map((rawPlan) => {
                      const plan = getLocalizedPlan(rawPlan, lang);
                      return (
                        <option key={plan.id} value={plan.id}>
                          {plan.name} — {plan.price}{plan.period}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{t('applyDailyVolume')}</label>
                  <select value={form.dailyVolume} onChange={handleChange('dailyVolume')} style={inputStyle}>
                    {VOLUME_OPTIONS.map((vol) => (
                      <option key={vol.value} value={vol.value}>{t(vol.key)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={labelStyle}>{t('applyNotes')}</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder={t('applyNotesPh')}
                  value={form.notes}
                  onChange={handleChange('notes')}
                  style={{ ...inputStyle, resize: 'vertical', minHeight: '64px' }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'rgba(148, 163, 184, 0.08)',
                  border: '1px solid var(--card-border, #e2e8f0)',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.5,
                }}
              >
                <ShieldCheck size={16} style={{ color: 'var(--accent-green, #10b981)', flexShrink: 0, marginTop: '2px' }} />
                <span>
                  {t('applyPrivacyConsent')}{' '}
                  <a href="https://tapbring.com/privacy" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-green, #10b981)', fontWeight: 700, textDecoration: 'underline' }}>
                    {t('privacyPolicy')}
                  </a>.
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-green"
                style={{
                  width: '100%',
                  padding: '14px 20px',
                  fontSize: '0.98rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  opacity: submitting ? 0.7 : 1,
                }}
              >
                <Send size={17} />
                <span>{submitting ? t('applySubmitting') : t('applySubmitBtn')}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 700,
  color: 'var(--text-muted)',
  marginBottom: '6px',
};

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '11px 13px',
  borderRadius: '11px',
  border: '1px solid var(--card-border, #cbd5e1)',
  background: 'var(--bg-color, #ffffff)',
  color: 'var(--text-main, #0f172a)',
  fontSize: '0.92rem',
  fontFamily: 'var(--font-ui)',
  outline: 'none',
};