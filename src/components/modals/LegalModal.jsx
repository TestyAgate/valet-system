import { X, ShieldCheck, FileText, ExternalLink } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function LegalModal({ type, onClose }) {
  const { t, isRtl } = useLanguage();
  if (!type) return null;

  const isPrivacy = type === 'privacy';
  const pageUrl = isPrivacy ? 'https://tapbring.com/privacy' : 'https://tapbring.com/terms';

  return (
    <div className="modal-overlay" style={{ zIndex: 10000 }} onClick={onClose}>
      <div
        className="vibrant-card animate-scale-in"
        style={{
          maxWidth: '560px',
          maxHeight: '84vh',
          overflowY: 'auto',
          textAlign: isRtl ? 'right' : 'left',
          padding: '24px 22px'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
          <h3 className="inline-icon-row" style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900 }}>
            {isPrivacy ? (
              <ShieldCheck size={20} strokeWidth={2.3} color="var(--accent-green)" />
            ) : (
              <FileText size={20} strokeWidth={2.3} color="var(--accent-blue)" />
            )}
            <span>{isPrivacy ? t('privacyPolicy') : t('termsOfService')}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex' }}
          >
            <X size={20} strokeWidth={2.4} />
          </button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700, marginTop: 0, marginBottom: '16px' }}>
          Effective Date: December 20, 2026 &bull; Tapbring
        </p>

        {isPrivacy ? (
          <div style={{ fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p style={{ margin: 0 }}>
              Tapbring provides digital valet ticketing and vehicle retrieval services for guests and participating hotels, restaurants, and valet operators.
            </p>
            <div>
              <strong>1. Information We Collect</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                Account details (name, email, phone), saved vehicles and ticket records (make, model, color, plate, Express Pass, spot, timestamps), up to 4 exterior arrival inspection photos locked upon parking, push notification tokens, and optional on-device location when you open the Nearby tab and grant permission.
              </p>
            </div>
            <div>
              <strong>2. On-Site Add-On Services</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                Optional services such as Car Wash or EV Charging are requested through the app and paid directly on-site upon pickup. Tapbring does not collect or store payment card numbers in the app.
              </p>
            </div>
            <div>
              <strong>3. Data Sharing &amp; Retention</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                We never sell your personal data or use ad trackers. Data is shared only with the participating location where you park and with Google Firebase &amp; Vercel to run the service. Arrival inspection photos are automatically deleted 14 days after vehicle delivery.
                We also use automated app-integrity checks (Google Fraud Defense / reCAPTCHA Enterprise on web, Apple App Attest on iOS, and Google Play Integrity on Android) to block bots and unauthorized access.
              </p>
            </div>
            <div>
              <strong>4. Account Deletion &amp; Contact</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                Delete your account anytime under Account &rarr; Delete Account Permanently, or contact support@tapbring.com.
              </p>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p style={{ margin: 0 }}>
              By using Tapbring, you agree to these Terms of Service.
            </p>
            <div>
              <strong>1. Role of Tapbring</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                Tapbring provides digital valet ticketing and vehicle retrieval software. Tapbring does not physically park, drive, store, wash, or charge vehicles; all physical valet services are operated independently by the participating location.
              </p>
            </div>
            <div>
              <strong>2. Handover PIN &amp; Arrival Photos</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                Keep your 4-digit anti-theft Handover PIN private and share it only with the valet attendant handing over your keys. Exterior arrival photos are locked upon parking and automatically deleted 14 days after delivery.
              </p>
            </div>
            <div>
              <strong>3. On-Site Add-On Services</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                Car Wash and EV Charging availability and pricing are set by the participating location and paid directly on-site upon pickup.
              </p>
            </div>
            <div>
              <strong>4. Liability &amp; Contact</strong>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>
                The service is provided "as is." Tapbring is not liable for vehicle damage, personal items, or delays caused by participating locations. Questions: support@tapbring.com.
              </p>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px' }}>
          <a
            href={pageUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-outline"
            style={{ width: '100%', boxSizing: 'border-box', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.86rem' }}
          >
            <span>{t('openFullPage')}</span>
            <ExternalLink size={14} strokeWidth={2.3} />
          </a>
          <button type="button" onClick={onClose} className="btn-green" style={{ width: '100%' }}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}