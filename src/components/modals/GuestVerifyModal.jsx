import { useState } from 'react';
import { ShieldCheck, ShieldAlert, Lock, KeyRound, QrCode, Car, X, CheckCircle2, BatteryLow } from 'lucide-react';
import { db } from '../../firebase';
import { ref, update } from 'firebase/database';

function maskPhone(phone = '') {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return 'No phone on file';
  const prefix = digits.slice(0, Math.min(3, digits.length - 4));
  return `+${prefix} ••• ••••`;
}

export default function GuestVerifyModal({
  ticket,
  guestUser,
  managerPin,
  venueSettings,
  staffName,
  currentDomain,
  onClose
}) {
  const [phoneLast4Input, setPhoneLast4Input] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [idChecked, setIdChecked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [verifiedPin, setVerifiedPin] = useState(null);
  const [showRecoveryQr, setShowRecoveryQr] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatched, setDispatched] = useState(false);

  if (!ticket) return null;

  const rawPhoneDigits = String(guestUser?.phone || '').replace(/\D/g, '');
  const hasPhoneCheck = rawPhoneDigits.length >= 4;
  const expectedLast4 = hasPhoneCheck ? rawPhoneDigits.slice(-4) : '';
  const expectedEmail = String(guestUser?.email || '').trim().toLowerCase();

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');

    if (hasPhoneCheck) {
      if (phoneLast4Input.trim() !== expectedLast4) {
        setError('Last 4 digits of registered phone do not match.');
        return;
      }
    } else if (expectedEmail) {
      if (emailInput.trim().toLowerCase() !== expectedEmail) {
        setError('Registered account email does not match.');
        return;
      }
    }

    if (!idChecked) {
      setError('Confirm physical Government ID / Driver’s License first.');
      return;
    }

    if (pinInput.trim() !== managerPin) {
      setError('Incorrect 6-digit Manager PIN.');
      return;
    }

    setVerifying(true);
    try {
      const activeHandoverPin = ticket.handoverPin || String(Math.floor(1000 + Math.random() * 9000));
      await update(ref(db, `tickets/${ticket.id}`), {
        handoverPin: activeHandoverPin,
        emergencyVerification: {
          verifiedAt: Date.now(),
          verifiedBy: staffName || 'Manager',
          method: hasPhoneCheck ? 'phone_last4_and_id' : 'email_and_id',
          reason: 'dead_battery_or_lost_device'
        }
      });
      setVerifiedPin(activeHandoverPin);
    } catch (err) {
      console.error('Emergency verification failed:', err);
      setError('Could not complete verification. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDeskDispatch = async () => {
    if (!verifiedPin || dispatching) return;
    setDispatching(true);
    try {
      const defaultLoc = venueSettings?.returnLocations?.[0] || 'Main Entrance';
      await update(ref(db, `tickets/${ticket.id}`), {
        status: 'requested',
        returnLocation: ticket.returnLocation || defaultLoc,
        handoverPin: verifiedPin,
        'timestamps/requestedAt': Date.now()
      });
      setDispatched(true);
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="vibrant-card animate-scale-in"
        style={{ maxWidth: '450px', textAlign: 'left', padding: '24px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <span
            className="inline-icon-row"
            style={{
              fontSize: '0.74rem',
              fontWeight: 900,
              color: verifiedPin ? 'var(--accent-green)' : '#d97706',
              textTransform: 'uppercase',
              letterSpacing: '0.9px'
            }}
          >
            {verifiedPin ? <ShieldCheck size={15} /> : <BatteryLow size={15} />}
            <span>{verifiedPin ? 'Identity Verified • Release Authorized' : 'Registered Guest • Security Gate'}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={19} />
          </button>
        </div>

        <h3 style={{ margin: '0 0 4px 0', fontWeight: 900, fontSize: '1.25rem' }}>
          {ticket.vehicle?.make} {ticket.vehicle?.model} ({ticket.vehicle?.licensePlate || '-'})
        </h3>
        <p style={{ margin: '0 0 16px 0', fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          Spot {ticket.parkingSpot || '-'} • Account Holder: <strong style={{ color: 'var(--text-main)' }}>{guestUser?.name || 'Registered Guest'}</strong>
        </p>

        {!verifiedPin ? (
          <form onSubmit={handleVerify} autoComplete="off">
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                borderRadius: '12px',
                padding: '11px 13px',
                fontSize: '0.82rem',
                color: 'var(--text-main)',
                lineHeight: 1.45,
                marginBottom: '16px',
                fontWeight: 500
              }}
            >
              <strong style={{ color: '#d97706' }}>Anti-Theft Protection:</strong> Registered guests already hold their pass on their phone. Only unlock this for a dead battery or lost device after verifying private details.
            </div>

            {error && (
              <div
                style={{
                  background: '#fef2f2',
                  color: 'var(--danger-red)',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  marginBottom: '12px',
                  border: '1px solid #fecaca',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <ShieldAlert size={15} />
                <span>{error}</span>
              </div>
            )}

            {hasPhoneCheck ? (
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '5px' }}>
                  1. Ask guest for the LAST 4 DIGITS of phone ({maskPhone(guestUser?.phone)})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  placeholder="4 digits (e.g. 0920)"
                  className="vibrant-input"
                  style={{ marginBottom: 0, letterSpacing: '6px', fontWeight: 900, fontFamily: 'monospace', textAlign: 'center', fontSize: '1.1rem' }}
                  value={phoneLast4Input}
                  onChange={(e) => { setPhoneLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4)); setError(''); }}
                />
              </div>
            ) : expectedEmail ? (
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '5px' }}>
                  1. Ask guest to confirm their registered email address
                </label>
                <input
                  type="email"
                  required
                  placeholder="guest@email.com"
                  className="vibrant-input"
                  style={{ marginBottom: 0 }}
                  value={emailInput}
                  onChange={(e) => { setEmailInput(e.target.value); setError(''); }}
                />
              </div>
            ) : null}

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '9px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--bg-color)',
                border: '1px solid var(--card-border)',
                marginBottom: '12px',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--text-main)'
              }}
            >
              <input
                type="checkbox"
                checked={idChecked}
                onChange={(e) => { setIdChecked(e.target.checked); setError(''); }}
                style={{ marginTop: '2px', width: '16px', height: '16px', accentColor: 'var(--accent-green)' }}
              />
              <span>2. Verified Government ID / Driver’s License matches <strong>{guestUser?.name || 'vehicle owner'}</strong></span>
            </label>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '5px' }}>
                3. Authorize with 6-Digit Manager PIN
              </label>
              <input
                type="text"
                name="mgr_verify_pin"
                inputMode="numeric"
                maxLength={6}
                required
                spellCheck={false}
                autoCorrect="off"
                autoComplete="off"
                placeholder="••••••"
                className="vibrant-input pin-mask-input"
                style={{ marginBottom: 0, textAlign: 'center', fontSize: '1.25rem', letterSpacing: '8px', fontWeight: 900, fontFamily: 'monospace' }}
                value={pinInput}
                onChange={(e) => { setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="submit" disabled={verifying} className="btn-green" style={{ flex: 2 }}>
                <Lock size={16} />
                <span>{verifying ? 'Verifying...' : 'Verify & Unlock PIN'}</span>
              </button>
              <button type="button" onClick={onClose} className="btn-outline" style={{ flex: 1 }}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="animate-scale-in">
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                border: '2px solid #10b981',
                borderRadius: '16px',
                padding: '18px',
                textAlign: 'center',
                color: '#ffffff',
                marginBottom: '14px'
              }}
            >
              <div className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: '#34d399', letterSpacing: '1.2px', textTransform: 'uppercase', marginBottom: '6px' }}>
                <KeyRound size={14} />
                <span>Verified Handover Release PIN</span>
              </div>
              <div style={{ fontSize: '2.4rem', fontWeight: 900, fontFamily: 'monospace', letterSpacing: '10px' }}>
                {verifiedPin}
              </div>
              <p style={{ margin: '6px 0 0 0', fontSize: '0.78rem', color: '#cbd5e1' }}>
                Give this 4-digit PIN to the valet runner at key handover. Logged to audit trail.
              </p>
            </div>

            {ticket.status === 'parked' && !dispatched && (
              <button
                type="button"
                onClick={handleDeskDispatch}
                disabled={dispatching}
                className="btn-green"
                style={{ width: '100%', marginBottom: '10px' }}
              >
                <Car size={17} />
                <span>{dispatching ? 'Dispatching...' : 'Request Vehicle Now (Dead Battery)'}</span>
              </button>
            )}

            {dispatched && (
              <div
                className="inline-icon-row"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  justifyContent: 'center',
                  padding: '10px',
                  borderRadius: '12px',
                  background: '#ecfdf5',
                  color: '#059669',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  marginBottom: '10px'
                }}
              >
                <CheckCircle2 size={16} />
                <span>Vehicle dispatched to entrance!</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowRecoveryQr((prev) => !prev)}
              className="btn-outline"
              style={{ width: '100%', marginBottom: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
            >
              <QrCode size={16} />
              <span>{showRecoveryQr ? 'Hide Recovery QR' : 'Show Recovery QR (Companion Phone)'}</span>
            </button>

            {showRecoveryQr && (
              <div style={{ textAlign: 'center', marginBottom: '14px' }}>
                <div style={{ background: '#fff', padding: '14px', borderRadius: '12px', display: 'inline-block', border: '1.5px solid var(--card-border)' }}>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`${currentDomain}/?ticket=${ticket.id}`)}`}
                    alt="Recovery QR"
                    style={{ display: 'block' }}
                  />
                </div>
              </div>
            )}

            <button type="button" onClick={onClose} className="btn-outline" style={{ width: '100%' }}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}