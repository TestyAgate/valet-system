import { useState, useEffect } from 'react';
import { ShieldCheck, ShieldAlert, Lock, KeyRound, QrCode, Car, X, CheckCircle2, BatteryLow } from 'lucide-react';
import { db, functions } from '../../firebase';
import { ref, update } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import TicketHandoffCard from '../common/TicketHandoffCard';

export default function GuestVerifyModal({
  ticket,
  venueSettings,
  staffName,
  currentDomain,
  onClose
}) {
  const [guestHint, setGuestHint] = useState(null);
  const [loadingHint, setLoadingHint] = useState(true);
  const [phoneLast4Input, setPhoneLast4Input] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [plateInput, setPlateInput] = useState('');
  const [idChecked, setIdChecked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [verifiedPin, setVerifiedPin] = useState(null);
  const [showRecoveryQr, setShowRecoveryQr] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatched, setDispatched] = useState(false);

  useEffect(() => {
    if (!ticket?.id) return;
    let cancelled = false;
    setLoadingHint(true);
    setError('');

    const callVerify = httpsCallable(functions, 'emergencyVerifyTicket');
    callVerify({ ticketId: ticket.id, action: 'hint' })
      .then((res) => {
        if (!cancelled) setGuestHint(res.data || {});
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load guest verification hint:', err);
          setError('Could not load guest verification info.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHint(false);
      });

    return () => { cancelled = true; };
  }, [ticket?.id]);

  if (!ticket) return null;

  const hasPhoneCheck = Boolean(guestHint?.hasPhoneCheck);
  const hasEmailCheck = Boolean(guestHint?.hasEmailCheck);
  const hasPlateCheck = Boolean(guestHint?.hasPlateCheck);
  const guestName = guestHint?.guestName || ticket.guestName || 'Registered Guest';
  const maskedPhone = guestHint?.maskedPhone || 'No phone on file';

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');

    if (!idChecked) {
      setError('Confirm physical Government ID / Driver’s License first.');
      return;
    }

    setVerifying(true);
    try {
      const callVerify = httpsCallable(functions, 'emergencyVerifyTicket');
      const res = await callVerify({
        ticketId: ticket.id,
        action: 'verify',
        phoneLast4: phoneLast4Input.trim(),
        email: emailInput.trim(),
        licensePlate: plateInput.trim(),
        idChecked: true,
        managerPin: pinInput.trim(),
        staffName: staffName || 'Manager'
      });
      setVerifiedPin(res.data?.handoverPin || null);
    } catch (err) {
      console.error('Emergency verification failed:', err);
      setError(err?.message || 'Could not complete verification. Please try again.');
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
          Spot {ticket.parkingSpot || '-'} • Account Holder: <strong style={{ color: 'var(--text-main)' }}>{loadingHint ? 'Loading...' : guestName}</strong>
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

            {loadingHint ? (
              <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0', fontWeight: 600 }}>
                Loading guest verification check...
              </p>
            ) : (
              <>
                {hasPhoneCheck ? (
                  <div style={{ marginBottom: '12px' }}>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '5px' }}>
                      1. Ask guest for the LAST 4 DIGITS of phone ({maskedPhone})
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
                ) : hasEmailCheck ? (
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
                ) : hasPlateCheck ? (
                  <div style={{ marginBottom: '12px' }}>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '5px' }}>
                      1. Ask guest to confirm their vehicle license plate
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      placeholder="License plate"
                      className="vibrant-input"
                      style={{ marginBottom: 0, textTransform: 'uppercase', fontWeight: 800, unicodeBidi: 'isolate' }}
                      value={plateInput}
                      onChange={(e) => { setPlateInput(e.target.value); setError(''); }}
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
                  <span>2. Verified Government ID / Driver’s License matches <strong>{guestName}</strong></span>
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
              </>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="submit" disabled={verifying || loadingHint} className="btn-green" style={{ flex: 2 }}>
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
              <div style={{ marginBottom: '14px' }}>
                <TicketHandoffCard
                  ticketId={ticket.id}
                  baseDomain={currentDomain}
                  guestPhone={ticket.guestPhone || ''}
                  vehicleLabel={`${ticket.vehicle?.make || ''} ${ticket.vehicle?.model || ''}`.trim() + (ticket.vehicle?.licensePlate ? ` • ${ticket.vehicle.licensePlate}` : '')}
                  qrSize={190}
                  compact={true}
                />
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