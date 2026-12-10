import { useState, useEffect, useRef } from 'react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { triggerPushNotification } from '../../utils/notifications';
import CustomPromptWidget from '../common/CustomPromptWidget';
import LogArrivalModal from '../modals/LogArrivalModal';

export default function ValetDashboardView({ parkingMap, venueId, venueName, userProfile }) {
  const [tickets, setTickets] = useState([]);
  const activeTicketsRef = useRef([]);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scanInputCode, setScanInputCode] = useState('');
  const [scanError, setScanError] = useState('');
  const [registeredVipCars, setRegisteredVipCars] = useState([]);
  const [scannedVipPrefill, setScannedVipPrefill] = useState(null);

  const [quickQrId, setQuickQrId] = useState(null);
  const [draftToEdit, setDraftToEdit] = useState(null);
  const [knownPlates, setKnownPlates] = useState({});
  const [promptConfig, setPromptConfig] = useState({ isOpen: false, ticketId: null, expectedPlate: '' });
  const [inspectTicket, setInspectTicket] = useState(null);

  const currentDomain = window.location.origin;

  const prevValetTicketsRef = useRef({});
  const valetInitRef = useRef(true);

  useEffect(() => {
    const unsubAlerts = onValue(ref(db, 'tickets'), (snap) => {
      if (!snap.exists()) return;
      const data = snap.val();
      Object.keys(data).forEach(id => {
        const t = data[id];
        if (t.venueId !== venueId) return;
        const prev = prevValetTicketsRef.current[id];
        const carName = `${t.vehicle?.make || 'Car'} (${t.vehicle?.licensePlate || ''})`;

        if (!valetInitRef.current && prev) {
          if (prev.status !== 'requested' && t.status === 'requested') {
            const hookText = t.keyHook ? ` • Key Hook #${t.keyHook}` : '';
            const climateText = t.cabinClimate === 'cool' ? ' • ❄️ Cool Cabin' : t.cabinClimate === 'warm' ? ' • 🔥 Warm Cabin' : '';
            triggerPushNotification(
              '🚨 Vehicle Retrieval Requested!',
              `Bring ${carName} from Spot ${t.parkingSpot}${hookText}${climateText} to ${t.returnLocation || 'Main Entrance'}.`
            );
          }
          if (!prev.wantsWash && t.wantsWash) {
            triggerPushNotification('🫧 New Car Wash Ordered!', `${carName} in Spot ${t.parkingSpot} just paid for a wash.`);
          }
          if (!prev.tippedAmount && t.tippedAmount) {
            triggerPushNotification('💸 Valet Tip Received!', `Guest just sent a $${t.tippedAmount}.00 tip for ${carName}!`);
          }
        }
        prevValetTicketsRef.current[id] = { status: t.status, wantsWash: t.wantsWash, tippedAmount: t.tippedAmount };
      });
      valetInitRef.current = false;
    });
    return () => unsubAlerts();
  }, [venueId]);

  useEffect(() => {
    const unsubscribe = onValue(ref(db, 'tickets'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const all = Object.keys(data).map(key => ({ id: key, ...data[key] }));
        activeTicketsRef.current = all.filter(t => t.status !== "retrieved");
        setTickets(all.filter(t => t.venueId === venueId && t.status !== "retrieved"));

        const memory = {};
        all.forEach(t => {
          if (t.vehicle?.licensePlate && typeof t.vehicle.licensePlate === 'string') {
            memory[t.vehicle.licensePlate.toUpperCase()] = t;
          }
        });
        setKnownPlates(memory);
      } else {
        activeTicketsRef.current = [];
        setTickets([]);
      }
    });

    const unsubUsers = onValue(ref(db, 'users'), (snap) => {
      if (snap.exists()) {
        const usersObj = snap.val();
        const vipList = [];
        Object.keys(usersObj).forEach(uid => {
          const u = usersObj[uid];
          if (u.garage) {
            const isVip = Boolean(u.isVipMember);
            Object.values(u.garage).forEach(car => {
              const rawDigits = String(car.vipCode || u.vipCode || '').replace(/\D/g, '');
              vipList.push({
                ...car,
                rawCode: rawDigits,
                vipCode: isVip ? `VIP-${rawDigits}` : rawDigits,
                customerId: uid,
                ownerName: u.name || 'Guest',
                phone: u.phone || '+971 500000000',
                isVipMember: isVip
              });
            });
          }
        });
        setRegisteredVipCars(vipList);
      }
    });

    return () => { unsubscribe(); unsubUsers(); };
  }, [venueId]);

  const videoRef = useRef(null);

  const matchScannedCode = (rawText) => {
    const query = String(rawText || '').trim().toUpperCase();
    if (!query) return false;
    const cleanQuery = query.replace(/\s+/g, '');

    const match =
      registeredVipCars.find(c =>
        (c.vipCode && c.vipCode.toUpperCase() === query) ||
        (c.rawCode && c.rawCode === cleanQuery)
      ) ||
      registeredVipCars.find(c =>
        c.licensePlate && c.licensePlate.replace(/\s+/g, '').toUpperCase() === cleanQuery
      );

    if (match) {
      const targetPlate = (match.licensePlate || '').replace(/\s+/g, '').toUpperCase();
      const alreadyParked = activeTicketsRef.current.find(
        t => t.vehicle?.licensePlate && t.vehicle.licensePlate.replace(/\s+/g, '').toUpperCase() === targetPlate
      );
      if (alreadyParked) {
        setScanError(`⚠️ ${match.make} (${match.licensePlate}) is already parked (${alreadyParked.parkingSpot || 'Draft'})!`);
        return true;
      }

      setShowScannerModal(false);
      setScanInputCode('');
      setScannedVipPrefill(match);
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (!showScannerModal) return;
    let stream = null;
    let scanInterval = null;
    let isCancelled = false;

    const startCamera = async () => {
      try {
        if (!('BarcodeDetector' in window) && !window.jsQR) {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
          document.body.appendChild(script);
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });

        if (isCancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', true);
          await videoRef.current.play();
        }

        const nativeDetector = 'BarcodeDetector' in window
          ? new window.BarcodeDetector({ formats: ['qr_code'] })
          : null;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        scanInterval = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState !== 4) return;
          try {
            if (nativeDetector) {
              const codes = await nativeDetector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                matchScannedCode(codes[0].rawValue);
              }
            } else if (window.jsQR) {
              canvas.width = videoRef.current.videoWidth;
              canvas.height = videoRef.current.videoHeight;
              ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = window.jsQR(imgData.data, imgData.width, imgData.height);
              if (code && code.data) {
                matchScannedCode(code.data);
              }
            }
          } catch (e) { /* ignore frame read errors */ }
        }, 250);
      } catch (err) {
        setScanError('Camera permission denied or unavailable. Type pass code below.');
      }
    };

    startCamera();

    return () => {
      isCancelled = true;
      if (scanInterval) clearInterval(scanInterval);
      if (stream) stream.getTracks().forEach(t => t.stop());
    };
  }, [showScannerModal, registeredVipCars]);

  const handleVipScanLookup = (e) => {
    e.preventDefault();
    setScanError('');
    if (!matchScannedCode(scanInputCode)) {
      setScanError('No registered vehicle found with that Pass Code or Plate.');
    }
  };

  const changeStatus = async (ticketId, field, newStatus) => {
    const updates = { [field]: newStatus };
    if (newStatus === 'retrieved') updates["timestamps/retrievedAt"] = Date.now();
    await update(ref(db, `tickets/${ticketId}`), updates);
  };

  const handleQuickDropOff = async () => {
    const ticketId = `ticket_${Date.now()}`;
    await set(ref(db, `tickets/${ticketId}`), {
      venueId: venueId, status: "draft", parkedByUserId: auth.currentUser.uid, parkedByName: "Valet Team", parkedByPhone: "+971501234567",
      vehicle: { make: '', model: '', licensePlate: '', color: '' }, timestamps: { created: Date.now() }
    });
    setQuickQrId(ticketId);
  };

  const drafts = tickets.filter(t => t.status === "draft");
  const requested = tickets
    .filter(t => t.status === "requested")
    .sort((a, b) => (b.isVipMember ? 1 : 0) - (a.isVipMember ? 1 : 0));
  const incomingReady = tickets.filter(t => t.status === "incoming" || t.status === "ready");
  const parked = tickets.filter(t => t.status === "parked");
  const occupiedSpots = parked.map(t => t.parkingSpot);
  const occupiedKeyHooks = tickets
    .map(t => t.keyHook)
    .filter(Boolean)
    .map(h => String(h));

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <div>
              <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
                Valet Dispatcher • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Staff'}
              </span>
              <h1 className="heading-dashboard">{venueName || venueId}</h1>
            </div>
            <button onClick={() => signOut(auth)} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', boxShadow: 'none', width: 'auto' }}>Logout</button>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button onClick={() => { setScanError(''); setShowScannerModal(true); }} className="btn-outline" style={{ width: 'auto', background: 'white' }}>📷 Scan Guest Pass</button>
            <button onClick={handleQuickDropOff} className="btn-purple" style={{ width: 'auto' }}>⚡ Quick QR Drop-Off</button>
          </div>
        </div>

        <div className="dashboard-grid">
          <div className="queue-column">
            <h2 className="queue-title">Needs Info ({drafts.length})</h2>
            {drafts.map((t, i) => (
              <div key={t.id} className="ticket-card" style={{ borderLeft: '6px solid var(--draft-purple)', animationDelay: `${i * 0.05}s` }}>
                <span className="status-badge status-draft">Draft Ticket</span>
                <p style={{ margin: '8px 0', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>Guest has QR code. Car needs parking spot and details.</p>
                <button onClick={() => setDraftToEdit(t)} className="btn-outline" style={{ borderColor: 'var(--draft-purple)', color: 'var(--draft-purple)', marginTop: '8px', boxShadow: 'none' }}>Complete Details</button>
              </div>
            ))}
          </div>

          <div className="queue-column">
            <h2 className="queue-title">Requested ({requested.length})</h2>
            {requested.map((t, i) => (
              <div key={t.id} className="ticket-card" style={{ borderLeft: '6px solid var(--danger-red)', animationDelay: `${i * 0.05}s` }}>
                <span className="status-badge status-requested">Needs Retrieval</span>
                {t.isVipMember && (
                  <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b' }}>
                    👑 VIP PRIORITY #1
                  </span>
                )}
                <h3 style={{ margin: '8px 0 0 0', fontWeight: 800 }}>{t.vehicle?.make || 'Unknown'} <span style={{ color: 'var(--text-muted)' }}>{t.vehicle?.licensePlate || ''}</span></h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>Spot: {t.parkingSpot}</span>
                  {t.keyHook && (
                    <span style={{ background: '#0f172a', color: '#34d399', padding: '3px 9px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 800, fontFamily: 'monospace' }}>
                      🔑 Hook #{t.keyHook}
                    </span>
                  )}
                </div>
                {t.wantsWash && (
                  <div style={{ marginTop: '8px', padding: '8px', background: '#f0f9ff', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700, border: '1px solid #bae6fd' }}>
                    {t.washStatus === 'queued' && <span style={{ color: 'var(--warning-yellow)' }}>🫧 Wash Queued</span>}
                    {t.washStatus === 'washing' && <span style={{ color: 'var(--accent-blue)' }}>🫧 Washing In Progress</span>}
                    {t.washStatus === 'completed' && <span style={{ color: 'var(--accent-green)' }}>✨ Wash Completed</span>}
                  </div>
                )}
                {t.cabinClimate && (
                  <div style={{
                    marginTop: '8px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                    background: t.cabinClimate === 'cool' ? '#e0f2fe' : '#ffedd5',
                    color: t.cabinClimate === 'cool' ? '#0369a1' : '#c2410c',
                    border: `1px solid ${t.cabinClimate === 'cool' ? '#7dd3fc' : '#fdba74'}`
                  }}>
                    {t.cabinClimate === 'cool' ? '❄️ VIP Pre-Conditioning: Turn AC ON (Cool)' : '🔥 VIP Pre-Conditioning: Turn Heat ON (Warm)'}
                  </div>
                )}
                <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700, marginTop: '8px', border: '1px solid #e2e8f0' }}>
                  📍 To: {t.returnLocation}
                </div>
                <button onClick={() => changeStatus(t.id, 'status', 'incoming')} className="btn-outline" style={{ borderColor: 'var(--warning-yellow)', color: 'var(--warning-yellow)', marginTop: '8px', boxShadow: 'none' }}>Bring Car</button>
              </div>
            ))}
          </div>

          <div className="queue-column">
            <h2 className="queue-title">Transit/Ready ({incomingReady.length})</h2>
            {incomingReady.map((t, i) => (
              <div key={t.id} className="ticket-card" style={{ borderLeft: `6px solid ${t.status === 'ready' ? 'var(--accent-green)' : 'var(--warning-yellow)'}`, animationDelay: `${i * 0.05}s` }}>
                <span className={`status-badge ${t.status === 'ready' ? 'status-ready' : 'status-incoming'}`}>
                  {t.status === 'ready' ? 'Waiting at Door' : 'On The Way'}
                </span>
                <h3 style={{ margin: '8px 0 12px 0', fontWeight: 800 }}>{t.vehicle?.make || 'Unknown'} <span style={{ color: 'var(--text-muted)' }}>{t.vehicle?.licensePlate || ''}</span></h3>
                {t.keyHook && (
                  <p style={{ margin: '-6px 0 10px 0', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                    🔑 Key Hook #{t.keyHook} • Spot {t.parkingSpot}
                  </p>
                )}
                {t.status === 'incoming' ? (
                  <button onClick={() => changeStatus(t.id, 'status', 'ready')} className="btn-green" style={{ boxShadow: 'none' }}>Mark "Ready at Door"</button>
                ) : (
                  <button
                    onClick={() => setPromptConfig({
                      isOpen: true,
                      ticketId: t.id,
                      expectedPlate: t.handoverPin || t.vehicle?.licensePlate || '',
                      hasPin: Boolean(t.handoverPin)
                    })}
                    className="btn-outline"
                    style={{
                      borderColor: 'var(--accent-green)',
                      color: 'var(--accent-green)',
                      boxShadow: 'none',
                      width: '100%',
                      maxWidth: '100%',
                      boxSizing: 'border-box',
                      whiteSpace: 'normal',
                      lineHeight: 1.25,
                      padding: '10px 12px',
                      fontSize: '0.88rem'
                    }}
                  >
                    🔐 Verify PIN & Handover
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="queue-column">
            <h2 className="queue-title">Parked ({parked.length})</h2>
            {parked.map((t, i) => (
              <div key={t.id} className="ticket-card" style={{ borderLeft: '6px solid #cbd5e1', animationDelay: `${i * 0.05}s` }}>
                <button className="edit-icon-btn" onClick={() => setDraftToEdit(t)}>✏️</button>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontWeight: 700 }}>{t.vehicle?.make || 'Unknown'}</h3>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    {t.keyHook && (
                      <span className="status-badge" style={{ background: '#0f172a', color: '#34d399', border: '1px solid #334155', fontSize: '0.75rem', padding: '4px 8px', fontFamily: 'monospace' }}>
                        🔑 #{t.keyHook}
                      </span>
                    )}
                    <span className="status-badge status-parked" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>{t.parkingSpot}</span>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: 600 }}>{t.vehicle?.licensePlate || ''}</p>
                {t.damagePhotos && Object.keys(t.damagePhotos).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setInspectTicket(t)}
                    className="btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.78rem', marginTop: '4px', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}
                  >
                    🛡️ View {Object.keys(t.damagePhotos).length}/4 Arrival Photos
                  </button>
                )}
                {t.wantsWash && (
                  <div style={{ marginTop: '4px', padding: '8px', background: '#f0f9ff', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700, border: '1px solid #bae6fd' }}>
                    {t.washStatus === 'queued' && <span style={{ color: 'var(--warning-yellow)' }}>🫧 Wash Queued</span>}
                    {t.washStatus === 'washing' && <span style={{ color: 'var(--accent-blue)' }}>🫧 Washing In Progress</span>}
                    {t.washStatus === 'completed' && <span style={{ color: 'var(--accent-green)' }}>✨ Wash Completed</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {(draftToEdit || scannedVipPrefill) && (
        <LogArrivalModal
          occupiedKeyHooks={occupiedKeyHooks}
          onClose={() => { setDraftToEdit(null); setScannedVipPrefill(null); }}
          venueId={venueId}
          parkingMap={parkingMap}
          occupiedSpots={occupiedSpots}
          knownPlates={knownPlates}
          editingTicket={draftToEdit}
          prefillVipData={scannedVipPrefill}
          lockDetails={Boolean(
            
            scannedVipPrefill ||
            draftToEdit?.customerId ||
            registeredVipCars.some(
              c => c.licensePlate && c.licensePlate.toUpperCase() === draftToEdit?.vehicle?.licensePlate?.toUpperCase()
            )
          )}
        />
      )}

      {quickQrId && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in">
            <h2 className="heading-brand" style={{ color: 'var(--draft-purple)' }}>TICKET READY</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontWeight: 500 }}>Guest can scan this now. You can fill out the car details later from the "Needs Info" queue.</p>
            <div style={{ background: '#fff', padding: '16px', borderRadius: '12px', display: 'inline-block', margin: '0 0 24px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-md)' }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(`${currentDomain}/?ticket=${quickQrId}`)}`} alt="QR Code" style={{ display: 'block' }} />
            </div>
            <button onClick={() => setQuickQrId(null)} className="btn-outline" style={{ width: '100%', padding: '16px' }}>Close & Return</button>
          </div>
        </div>
      )}

      <CustomPromptWidget
        isOpen={promptConfig.isOpen}
        title={promptConfig.hasPin ? 'Verify Secret Guest PIN' : 'Verify Handover'}
        message={
          promptConfig.hasPin
            ? 'Ask the guest for the 4-digit Anti-Theft PIN shown on their phone before handing over the keys.'
            : 'Type the license plate number of this vehicle to confirm handover.'
        }
        placeholder={promptConfig.hasPin ? '4-Digit Guest PIN' : 'Type License Plate'}
        mismatchMessage={
          promptConfig.hasPin
            ? 'Incorrect Handover PIN. Do not hand over keys.'
            : 'Incorrect License Plate. Do not hand over keys.'
        }
        isNumericPin={Boolean(promptConfig.hasPin)}
        expectedValue={promptConfig.expectedPlate || 'N/A'}
        onMatch={() => {
          changeStatus(promptConfig.ticketId, 'status', 'retrieved');
          setPromptConfig({ ...promptConfig, isOpen: false });
        }}
        onCancel={() => setPromptConfig({ ...promptConfig, isOpen: false })}
      />

      {inspectTicket && (
        <div className="modal-overlay" onClick={() => setInspectTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '520px', textAlign: 'left', padding: '22px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>
                  🛡️ 360° Arrival Inspection
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontWeight: 900 }}>
                  {inspectTicket.vehicle?.make} {inspectTicket.vehicle?.model} ({inspectTicket.vehicle?.licensePlate})
                </h3>
              </div>
              <button type="button" onClick={() => setInspectTicket(null)} style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-muted)', cursor: 'pointer' }}>✕</button>
            </div>

            {inspectTicket.damageNotes && (
              <div style={{ background: '#fef3c7', color: '#92400e', padding: '10px 12px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, marginBottom: '14px' }}>
                📝 Note: {inspectTicket.damageNotes}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
              {['front', 'back', 'left', 'right'].map((angle) => {
                const src = inspectTicket.damagePhotos?.[angle];
                if (!src) return null;
                return (
                  <div key={angle} style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--card-border)', background: '#0f172a' }}>
                    <img src={src} alt={angle} style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }} />
                    <div style={{ padding: '6px 10px', color: '#fff', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase' }}>
                      {angle}
                    </div>
                  </div>
                );
              })}
            </div>

            <button type="button" onClick={() => setInspectTicket(null)} className="btn-outline" style={{ width: '100%' }}>
              Close Inspection
            </button>
          </div>
        </div>
      )}

      {showScannerModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '440px' }}>
            <h3 style={{ marginTop: 0, fontWeight: 800, fontSize: '1.5rem' }}>Scan Guest Pass</h3>
            <div style={{ background: '#000', height: '220px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', marginBottom: '20px', position: 'relative', overflow: 'hidden', boxShadow: 'inset 0 0 20px rgba(0,0,0,0.8)' }}>
              <video ref={videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--accent-green)', boxShadow: '0 0 15px 2px var(--accent-green)', animation: 'scanLaser 2s linear infinite', pointerEvents: 'none' }}></div>
            </div>

            {scanError && <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '10px', borderRadius: '8px', marginBottom: '12px', fontSize: '0.85rem', fontWeight: 700 }}>{scanError}</div>}

            <form onSubmit={handleVipScanLookup} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder="Pass Code (e.g. 4359) or Plate"
                className="vibrant-input"
                style={{ textTransform: 'uppercase', fontWeight: 700 }}
                value={scanInputCode}
                onChange={(e) => setScanInputCode(e.target.value)}
              />
              <button type="submit" className="btn-green" style={{ width: 'auto', padding: '0 20px' }}>Load</button>
            </form>

            <button onClick={() => setShowScannerModal(false)} className="btn-outline" style={{ width: '100%', padding: '14px' }}>Close Scanner</button>
          </div>
        </div>
      )}
    </div>
  );
}