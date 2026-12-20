import { ShieldCheck, FileText, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brandConfig';

export default function LegalModal({ type, onClose }) {
  if (!type) return null;
  const isPrivacy = type === 'privacy';

  return (
    <div className="modal-overlay" style={{ zIndex: 10000 }} onClick={onClose}>
      <div
        className="vibrant-card animate-scale-in"
        style={{ maxWidth: '580px', maxHeight: '84vh', display: 'flex', flexDirection: 'column', textAlign: 'left', padding: '24px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '12px' }}>
          <h3 className="inline-icon-row" style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900 }}>
            {isPrivacy ? (
              <ShieldCheck size={20} strokeWidth={2.3} color="var(--accent-green)" />
            ) : (
              <FileText size={20} strokeWidth={2.3} color="var(--accent-blue)" />
            )}
            <span>{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
          >
            <X size={20} strokeWidth={2.4} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', paddingRight: '4px', fontSize: '0.9rem', lineHeight: 1.65, color: 'var(--text-main)' }}>
          <p style={{ margin: '0 0 12px 0', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Last Updated: December 2026 • {BRAND_CONFIG.appName}
          </p>

          {isPrivacy ? (
            <>
              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>1. Information We Collect</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                To provide digital valet check-in, retrieval, and optional add-on services, {BRAND_CONFIG.appName} collects your name, email address, mobile number, saved vehicle details (make, model, color, license plate), and valet session timestamps.
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>2. Arrival Inspection Photos (14-Day Auto-Purge)</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                Partner valet staff may capture up to 4 exterior arrival photos to protect both you and the venue against damage disputes. Completed inspection photos are automatically purged from our database 14 days after vehicle retrieval.
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>3. Location Data</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                When you open the Nearby tab, we optionally request foreground location access solely to sort partner hotels and restaurants by distance. We never track your background location.
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>4. Payments & Security</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                {BRAND_CONFIG.enableInAppPayments
                  ? 'Payment receipts record only masked last-4 card digits, payment method, and transaction totals. Vehicle release is protected by a one-time 4-digit Anti-Theft Handover PIN.'
                  : `Optional add-on services requested in the app are settled directly at the partner venue; ${BRAND_CONFIG.appName} does not collect or store payment card details inside the app. Vehicle release is protected by a one-time 4-digit Anti-Theft Handover PIN.`}
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>5. Account & Data Deletion</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                You may permanently delete your account and saved vehicle garage at any time directly inside the app via <strong>Account → Delete Account</strong> (once no vehicle is actively parked). For additional support, contact <strong>{BRAND_CONFIG.supportEmail}</strong>.
              </p>
            </>
          ) : (
            <>
              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>1. Platform Role</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                {BRAND_CONFIG.appName} provides digital ticketing, queue management, and communication software connecting guests with independent partner hotels, restaurants, and valet operators. Physical custody and operation of vehicles remain the responsibility of the partner venue.
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>2. Accurate Vehicle Info & Handover PIN</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                You agree to provide accurate license plate and contact details. Keep your one-time 4-digit Handover PIN confidential and share it only with uniformed valet personnel when collecting your keys.
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>3. Add-On Services</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                {BRAND_CONFIG.enableInAppPayments
                  ? 'Car Wash and EV Charging services are offered subject to bay availability at Tier 2 partner venues. Service prices are displayed clearly prior to checkout. Digital gratuities are settled through the venue manager.'
                  : 'Car Wash and EV Charging requests are offered subject to bay availability at Tier 2 partner venues. Estimated service prices are displayed clearly prior to confirmation and settled directly with the partner venue upon pickup.'}
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>4. {BRAND_CONFIG.vipPlanName}</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                {BRAND_CONFIG.enableInAppPayments
                  ? `${BRAND_CONFIG.vipPlanName} ($49/month) unlocks #1 Priority Retrieval, Cabin Pre-Conditioning, and 50% off eligible car washes at participating venues. Subscriptions may be canceled prior to the next renewal cycle.`
                  : `Complimentary ${BRAND_CONFIG.vipPlanName} recognition may be granted by participating partner venues to unlock #1 Priority Retrieval and Cabin Pre-Conditioning on-site.`}
              </p>

              <h4 style={{ margin: '14px 0 6px 0', fontWeight: 800 }}>5. Account Termination</h4>
              <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)' }}>
                You may close your account at any time from your Account settings when you have no active parked vehicles. We reserve the right to suspend accounts involved in fraudulent activity or misuse.
              </p>
            </>
          )}
        </div>

        <button type="button" onClick={onClose} className="btn-outline" style={{ width: '100%', marginTop: '16px' }}>
          Close
        </button>
      </div>
    </div>
  );
}