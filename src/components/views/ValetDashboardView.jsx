import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useRef } from 'react';
import {
  ScanLine, Zap, Crown, KeyRound, Droplets, Sparkles, BatteryCharging,
  Plug, Snowflake, Flame, MapPin, ShieldCheck, Pencil, ReceiptText,
  Check, FileText, X, AlertTriangle, Car, ArrowRight, ArrowLeft
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, query, orderByChild, equalTo } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { triggerPushNotification } from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import CustomPromptWidget from '../common/CustomPromptWidget';
import LogArrivalModal from '../modals/LogArrivalModal';
import { useFocusedTicket } from '../../hooks/useFocusedTicket';

export default function ValetDashboardView({ parkingMap, venueId, venueName, userProfile }) {
  const { t, isRtl } = useLanguage();
  const focusedTicketId = useFocusedTicket();
  const getFocusStyle = (id) =>
    focusedTicketId === id
      ? {
          boxShadow: '0 0 0 3px #34d399, 0 0 28px rgba(52, 211, 153, 0.5)',
          transition: 'box-shadow 0.3s ease'
        }
      : {};
  const [tickets, setTickets] = useState([]);
  const activeTicketsRef = useRef([]);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scanInputCode, setScanInputCode] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanMatches, setScanMatches] = useState([]);
  const [registeredVipCars, setRegisteredVipCars] = useState([]);
  const [scannedVipPrefill, setScannedVipPrefill] = useState(null);

  const [quickQrId, setQuickQrId] = useState(null);
  const [draftToEdit, setDraftToEdit] = useState(null);
  const [knownPlates, setKnownPlates] = useState({});
  const [promptConfig, setPromptConfig] = useState({ isOpen: false, ticketId: null, expectedPlate: '', verifyType: 'plate' });
  const [inspectTicket, setInspectTicket] = useState(null);

  const currentDomain = window.Capacitor?.isNativePlatform?.() ? 'https://tapbring.com' : window.location.origin;

  const prevValetTicketsRef = useRef({});
  const valetInitRef = useRef(true);

  useEffect(() => {
    const unsubAlerts = onValue(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)), (snap) => {
      if (!snap.exists()) return;
      const data = snap.val();
      Object.keys(data).forEach(id => {
        const tk = data[id];
        if (tk.venueId !== venueId) return;
        const prev = prevValetTicketsRef.current[id];
        const carName = `${tk.vehicle?.make || 'Car'} (${tk.vehicle?.licensePlate || ''})`;

        if (!valetInitRef.current && prev) {
          if (prev.status !== 'requested' && tk.status === 'requested') {
            const hookText = tk.keyHook ? ` • ${t('hook')} #${tk.keyHook}` : '';
            const climateText = tk.cabinClimate === 'cool' ? ` • ${t('climateCool')}` : tk.cabinClimate === 'warm' ? ` • ${t('climateWarm')}` : '';
            triggerPushNotification(
              t('needsRetrieval'),
              `${carName} • ${t('spot')} ${tk.parkingSpot}${hookText}${climateText} → ${tk.returnLocation || 'Main Entrance'}`,
              { ticketId: id }
            );
          }
          if (!prev.wantsWash && tk.wantsWash) {
            triggerPushNotification(t('washQueued'), `${carName} • ${t('spot')} ${tk.parkingSpot}`, { ticketId: id });
          }
          if (!prev.wantsEvCharge && tk.wantsEvCharge) {
            triggerPushNotification(t('evChargeQueued'), `${carName} • ${t('spot')} ${tk.parkingSpot}`, { ticketId: id });
          }
          if (prev.billSyncStatus !== 'prestage_requested' && tk.billSyncStatus === 'prestage_requested') {
            const tableText = tk.tableNumber ? ` (${t('table')} ${tk.tableNumber})` : '';
            const hookText = tk.keyHook ? ` • ${t('hook')} #${tk.keyHook}` : '';
            triggerPushNotification(
              `${t('checkRequested')} — ${t('pullForward')}`,
              `${carName}${tableText} • ${t('spot')} ${tk.parkingSpot}${hookText}`,
              { ticketId: id }
            );
          }
          if (!prev.tippedAmount && tk.tippedAmount) {
            triggerPushNotification(t('valetTip'), `${carName}`, { ticketId: id });
          }
        }
        prevValetTicketsRef.current[id] = {
          status: tk.status,
          wantsWash: tk.wantsWash,
          wantsEvCharge: tk.wantsEvCharge,
          billSyncStatus: tk.billSyncStatus,
          tippedAmount: tk.tippedAmount
        };
      });
      valetInitRef.current = false;
    });
    return () => unsubAlerts();
  }, [venueId]);

  useEffect(() => {
    const unsubscribe = onValue(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const all = Object.keys(data).map(key => ({ id: key, ...data[key] }));
        activeTicketsRef.current = all.filter(tk => tk.status !== 'retrieved');
        setTickets(all.filter(tk => tk.venueId === venueId && tk.status !== 'retrieved'));

        const memory = {};
        all.forEach(tk => {
          if (tk.vehicle?.licensePlate && typeof tk.vehicle.licensePlate === 'string') {
            memory[tk.vehicle.licensePlate.toUpperCase()] = tk;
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

  const selectMatchedCar = (match) => {
    const targetPlate = (match.licensePlate || '').replace(/\s+/g, '').toUpperCase();
    const targetMake = (match.make || '').trim().toUpperCase();
    const targetModel = (match.model || '').trim().toUpperCase();

    const alreadyParked = activeTicketsRef.current.find(tk => {
      const samePlate = tk.vehicle?.licensePlate && tk.vehicle.licensePlate.replace(/\s+/g, '').toUpperCase() === targetPlate;
      const sameMake = (tk.vehicle?.make || '').trim().toUpperCase() === targetMake;
      const sameModel = (tk.vehicle?.model || '').trim().toUpperCase() === targetModel;
      return samePlate && sameMake && sameModel;
    });

    if (alreadyParked) {
      const isSameVenue = alreadyParked.venueId === venueId;
      const carDesc = `${match.make} ${match.model || ''} (${match.licensePlate})`;
      setScanError(
        isSameVenue
          ? t('errAlreadyParkedHere', { car: carDesc, spot: alreadyParked.parkingSpot || 'Draft' })
          : t('errParkedElsewhere', { car: carDesc })
      );
      return;
    }

    setShowScannerModal(false);
    setScanInputCode('');
    setScanMatches([]);
    setScanError('');
    setScannedVipPrefill(match);
  };

  const matchScannedCode = (rawText) => {
    const query = String(rawText || '').trim().toUpperCase();
    if (!query) return false;
    const cleanQuery = query.replace(/\s+/g, '');

    const codeMatches = registeredVipCars.filter(c =>
      (c.vipCode && c.vipCode.toUpperCase() === query) ||
      (c.rawCode && c.rawCode === cleanQuery)
    );
    const plateMatches = registeredVipCars.filter(c =>
      c.licensePlate && c.licensePlate.replace(/\s+/g, '').toUpperCase() === cleanQuery
    );

    const matches = codeMatches.length > 0 ? codeMatches : plateMatches;

    if (matches.length === 1) {
      selectMatchedCar(matches[0]);
      return true;
    }

    if (matches.length > 1) {
      setScanError('');
      setScanMatches(matches);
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
          stream.getTracks().forEach(tr => tr.stop());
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
        setScanError(t('errCameraDenied'));
      }
    };

    startCamera();

    return () => {
      isCancelled = true;
      if (scanInterval) clearInterval(scanInterval);
      if (stream) stream.getTracks().forEach(tr => tr.stop());
    };
  }, [showScannerModal, registeredVipCars]);

  const handleVipScanLookup = (e) => {
    e.preventDefault();
    setScanError('');
    if (!matchScannedCode(scanInputCode)) {
      setScanError(t('errNoCarFound'));
    }
  };

  const changeStatus = async (ticketId, field, newStatus) => {
    const updates = { [field]: newStatus };
    if (newStatus === 'retrieved') {
      updates['timestamps/retrievedAt'] = Date.now();
      updates.retrievedByUserId = auth.currentUser?.uid || null;
      updates.retrievedByName = userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Valet Staff';
    }
    await update(ref(db, `tickets/${ticketId}`), updates);
  };

  const handleQuickDropOff = async () => {
    const ticketId = "tk_" + Date.now().toString(36) + "_" + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : Math.random().toString(36).slice(2, 14));
    await set(ref(db, `tickets/${ticketId}`), {
      venueId: venueId,
      status: 'draft',
      parkedByUserId: auth.currentUser.uid,
      parkedByName: userProfile?.name || userProfile?.email || 'Valet Team',
      parkedByPhone: '+971501234567',
      vehicle: { make: '', model: '', licensePlate: '', color: '' },
      timestamps: { created: Date.now() }
    });
    setQuickQrId(ticketId);
  };

  const drafts = tickets.filter(tk => tk.status === 'draft');
  const requested = tickets
    .filter(tk => tk.status === 'requested')
    .sort((a, b) => (b.isVipMember ? 1 : 0) - (a.isVipMember ? 1 : 0));
  const incomingReady = tickets.filter(tk => tk.status === 'incoming' || tk.status === 'ready');
  const parked = tickets
    .filter(tk => tk.status === 'parked')
    .sort((a, b) => {
      const rank = (x) => (x.billSyncStatus === 'prestage_requested' ? 2 : x.billSyncStatus === 'prestaged' ? 1 : 0);
      return rank(b) - rank(a);
    });
  const occupiedSpots = parked.map(tk => tk.parkingSpot);
  const occupiedKeyHooks = tickets
    .map(tk => tk.keyHook)
    .filter(Boolean)
    .map(h => String(h));
  const SelectArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <div>
              <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
                {t('valetDispatcher')} • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Staff'}
              </span>
              <h1 className="heading-dashboard">{venueName || venueId}</h1>
            </div>
            <LanguageSwitcher />
            <button onClick={() => signOutAndUnbindPush()} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', boxShadow: 'none', width: 'auto' }}>{t('logout')}</button>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              onClick={() => { setScanError(''); setScanMatches([]); setShowScannerModal(true); }}
              className="btn-outline"
              style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            >
              <ScanLine size={17} strokeWidth={2.2} />
              <span>{t('scanGuestPass')}</span>
            </button>
            <button
              onClick={handleQuickDropOff}
              className="btn-purple"
              style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            >
              <Zap size={17} strokeWidth={2.3} />
              <span>{t('quickQrDropOff')}</span>
            </button>
          </div>
        </div>

        <div className="dashboard-grid">
          {/* NEEDS INFO */}
          <div className="queue-column">
            <h2 className="queue-title">{t('needsInfo')} ({drafts.length})</h2>
            {drafts.map((tk, i) => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card" style={{ borderInlineStart: '6px solid var(--draft-purple)', animationDelay: `${i * 0.05}s`, ...getFocusStyle(tk.id) }}>
                <span className="status-badge status-draft">{t('draftTicket')}</span>
                <p style={{ margin: '8px 0', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>{t('draftTicketDesc')}</p>
                <button onClick={() => setDraftToEdit(tk)} className="btn-outline" style={{ borderColor: 'var(--draft-purple)', color: 'var(--draft-purple)', marginTop: '8px', boxShadow: 'none' }}>{t('completeDetails')}</button>
              </div>
            ))}
          </div>

          {/* REQUESTED */}
          <div className="queue-column">
            <h2 className="queue-title">{t('requested')} ({requested.length})</h2>
            {requested.map((tk, i) => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card" style={{ borderInlineStart: '6px solid var(--danger-red)', animationDelay: `${i * 0.05}s`, ...getFocusStyle(tk.id) }}>
                <span className="status-badge status-requested">{t('needsRetrieval')}</span>
                {tk.isVipMember && (
                  <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b' }}>
                    <Crown size={13} strokeWidth={2.4} />
                    <span>{t('vipPriority1')}</span>
                  </span>
                )}
                <h3 style={{ margin: '8px 0 0 0', fontWeight: 800 }}>{tk.vehicle?.make || 'Unknown'} <span style={{ color: 'var(--text-muted)' }}>{tk.vehicle?.licensePlate || ''}</span></h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{t('spot')}: {tk.parkingSpot}</span>
                  {tk.keyHook && (
                    <span className="inline-icon-row" style={{ background: '#0f172a', color: '#34d399', padding: '3px 9px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 800, fontFamily: 'monospace' }}>
                      <KeyRound size={12} strokeWidth={2.4} />
                      <span>{t('hook')} #{tk.keyHook}</span>
                    </span>
                  )}
                </div>
                {tk.wantsWash && (
                  <div style={{ marginTop: '8px', padding: '8px', background: '#f0f9ff', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700, border: '1px solid #bae6fd' }}>
                    {tk.washStatus === 'queued' && <span className="inline-icon-row" style={{ color: 'var(--warning-yellow)' }}><Droplets size={14} /> {t('washQueued')}</span>}
                    {tk.washStatus === 'washing' && <span className="inline-icon-row" style={{ color: 'var(--accent-blue)' }}><Droplets size={14} /> {t('washingInProgress')}</span>}
                    {tk.washStatus === 'completed' && <span className="inline-icon-row" style={{ color: 'var(--accent-green)' }}><Sparkles size={14} /> {t('washCompleted')}</span>}
                  </div>
                )}
                {tk.wantsEvCharge && (
                  <div className="inline-icon-row" style={{ marginTop: '8px', padding: '8px', background: '#fffbeb', borderRadius: '8px', fontSize: '0.84rem', fontWeight: 800, border: '1px solid #fde68a', color: tk.evStatus === 'completed' ? 'var(--accent-green)' : '#b45309' }}>
                    {tk.evStatus === 'completed' ? (
                      <><BatteryCharging size={15} /><span>{t('evChargeCompleted')}</span></>
                    ) : tk.evStatus === 'charging' ? (
                      <><Zap size={15} /><span>{t('evUnplugWarning')}</span></>
                    ) : (
                      <><Plug size={15} /><span>{t('evQueuedNotStarted')}</span></>
                    )}
                  </div>
                )}
                {tk.cabinClimate && (
                  <div
                    className="inline-icon-row"
                    style={{
                      marginTop: '8px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      background: tk.cabinClimate === 'cool' ? '#e0f2fe' : '#ffedd5',
                      color: tk.cabinClimate === 'cool' ? '#0369a1' : '#c2410c',
                      border: `1px solid ${tk.cabinClimate === 'cool' ? '#7dd3fc' : '#fdba74'}`
                    }}
                  >
                    {tk.cabinClimate === 'cool' ? (
                      <><Snowflake size={15} strokeWidth={2.4} /><span>{t('vipTurnAcOn')}</span></>
                    ) : (
                      <><Flame size={15} strokeWidth={2.4} /><span>{t('vipTurnHeatOn')}</span></>
                    )}
                  </div>
                )}
                <div className="inline-icon-row" style={{ background: '#f8fafc', padding: '12px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700, marginTop: '8px', border: '1px solid #e2e8f0', color: '#0f172a' }}>
                  <MapPin size={15} strokeWidth={2.3} color="var(--accent-green)" />
                  <span>{t('deliverToPrefix')}: {tk.returnLocation}</span>
                </div>
                <button onClick={() => changeStatus(tk.id, 'status', 'incoming')} className="btn-outline" style={{ borderColor: 'var(--warning-yellow)', color: 'var(--warning-yellow)', marginTop: '8px', boxShadow: 'none' }}>{t('bringCar')}</button>
              </div>
            ))}
          </div>

          {/* TRANSIT / READY */}
          <div className="queue-column">
            <h2 className="queue-title">{t('transitReady')} ({incomingReady.length})</h2>
            {incomingReady.map((tk, i) => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card" style={{ borderInlineStart: `6px solid ${tk.status === 'ready' ? 'var(--accent-green)' : 'var(--warning-yellow)'}`, animationDelay: `${i * 0.05}s`, ...getFocusStyle(tk.id) }}>
                <span className={`status-badge ${tk.status === 'ready' ? 'status-ready' : 'status-incoming'}`}>
                  {tk.status === 'ready' ? t('waitingAtDoor') : t('onTheWayShort')}
                </span>
                <h3 style={{ margin: '8px 0 12px 0', fontWeight: 800 }}>{tk.vehicle?.make || 'Unknown'} <span style={{ color: 'var(--text-muted)' }}>{tk.vehicle?.licensePlate || ''}</span></h3>
                {tk.keyHook && (
                  <p className="inline-icon-row" style={{ margin: '-6px 0 10px 0', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                    <KeyRound size={13} strokeWidth={2.3} />
                    <span>{t('hook')} #{tk.keyHook} • {t('spot')} {tk.parkingSpot}</span>
                  </p>
                )}
                {tk.status === 'incoming' ? (
                  <button onClick={() => changeStatus(tk.id, 'status', 'ready')} className="btn-green" style={{ boxShadow: 'none' }}>{t('markReadyAtDoor')}</button>
                ) : (
                  <button
                    onClick={() => {
                      const phoneDigits = String(tk.guestPhone || '').replace(/\D/g, '');
                      const last4Phone = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : '';
                      const verifyType = tk.handoverPin ? 'pin' : last4Phone ? 'phone' : 'plate';
                      const expectedValue =
                        verifyType === 'pin'
                          ? tk.handoverPin
                          : verifyType === 'phone'
                          ? last4Phone
                          : (tk.vehicle?.licensePlate || '');

                      setPromptConfig({
                        isOpen: true,
                        ticketId: tk.id,
                        expectedPlate: expectedValue,
                        verifyType
                      });
                    }}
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
                      fontSize: '0.88rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <ShieldCheck size={16} strokeWidth={2.3} />
                    <span>{t('verifyPinHandover')}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* PARKED */}
          <div className="queue-column">
            <h2 className="queue-title">{t('parked')} ({parked.length})</h2>
            {parked.map((tk, i) => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card" style={{ borderInlineStart: `6px solid ${tk.billSyncStatus === 'prestage_requested' ? '#f59e0b' : tk.billSyncStatus === 'prestaged' ? 'var(--accent-green)' : '#cbd5e1'}`, animationDelay: `${i * 0.05}s`, ...getFocusStyle(tk.id) }}>
                <button className="edit-icon-btn" onClick={() => setDraftToEdit(tk)} aria-label={t('editBtn')}>
                  <Pencil size={15} strokeWidth={2.2} />
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingInlineEnd: '26px' }}>
                  <h3 style={{ margin: 0, fontWeight: 700 }}>{tk.vehicle?.make || 'Unknown'}</h3>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    {tk.keyHook && (
                      <span className="status-badge" style={{ background: '#0f172a', color: '#34d399', border: '1px solid #334155', fontSize: '0.75rem', padding: '4px 8px', fontFamily: 'monospace' }}>
                        <KeyRound size={11} strokeWidth={2.4} />
                        <span>#{tk.keyHook}</span>
                      </span>
                    )}
                    <span className="status-badge status-parked" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>{tk.parkingSpot}</span>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: 600 }}>{tk.vehicle?.licensePlate || ''}</p>

                {tk.billSyncStatus === 'prestage_requested' && (
                  <div style={{ marginTop: '4px', padding: '10px', background: '#fffbeb', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 800, border: '1.5px solid #f59e0b', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span className="inline-icon-row" style={{ color: '#b45309' }}>
                      <ReceiptText size={15} strokeWidth={2.4} />
                      <span>{t('checkRequested')}{tk.tableNumber ? ` (${t('table')} ${tk.tableNumber})` : ''} — {t('pullForward')}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => changeStatus(tk.id, 'billSyncStatus', 'prestaged')}
                      className="btn-green"
                      style={{ padding: '7px 10px', fontSize: '0.78rem', boxShadow: 'none' }}
                    >
                      <Check size={14} strokeWidth={2.6} />
                      <span>{t('markPreStaged')}</span>
                    </button>
                  </div>
                )}
                {tk.billSyncStatus === 'prestaged' && (
                  <div className="inline-icon-row" style={{ marginTop: '4px', padding: '8px 10px', background: '#ecfdf5', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-green)', border: '1px solid #a7f3d0' }}>
                    <Sparkles size={14} strokeWidth={2.4} />
                    <span>{t('preStagedUpFront')}{tk.tableNumber ? ` • ${t('table')} ${tk.tableNumber}` : ''}</span>
                  </div>
                )}

                {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setInspectTicket(tk)}
                    className="btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.78rem', marginTop: '4px', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <ShieldCheck size={14} strokeWidth={2.3} />
                    <span>{t('viewArrivalPhotos', { count: Object.keys(tk.damagePhotos).length })}</span>
                  </button>
                )}

                {tk.wantsWash && (
                  <div style={{ marginTop: '4px', padding: '8px', background: '#f0f9ff', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700, border: '1px solid #bae6fd' }}>
                    {tk.washStatus === 'queued' && <span className="inline-icon-row" style={{ color: 'var(--warning-yellow)' }}><Droplets size={14} /> {t('washQueued')}</span>}
                    {tk.washStatus === 'washing' && <span className="inline-icon-row" style={{ color: 'var(--accent-blue)' }}><Droplets size={14} /> {t('washingInProgress')}</span>}
                    {tk.washStatus === 'completed' && <span className="inline-icon-row" style={{ color: 'var(--accent-green)' }}><Sparkles size={14} /> {t('washCompleted')}</span>}
                  </div>
                )}

                {tk.wantsEvCharge && (
                  <div style={{ marginTop: '4px', padding: '10px', background: '#fffbeb', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, border: '1px solid #fde68a', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {tk.evStatus === 'queued' && (
                      <>
                        <span className="inline-icon-row" style={{ color: '#b45309' }}><Plug size={14} /> {t('evChargeQueued')}</span>
                        <button
                          onClick={() => changeStatus(tk.id, 'evStatus', 'charging')}
                          className="btn-outline"
                          style={{ padding: '6px 10px', fontSize: '0.78rem', borderColor: '#f59e0b', color: '#b45309', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                        >
                          <Zap size={14} strokeWidth={2.3} />
                          <span>{t('plugInStartCharge')}</span>
                        </button>
                      </>
                    )}
                    {tk.evStatus === 'charging' && (
                      <>
                        <span className="inline-icon-row" style={{ color: 'var(--accent-blue)' }}><Zap size={14} /> {t('chargingNow')}</span>
                        <button onClick={() => changeStatus(tk.id, 'evStatus', 'completed')} className="btn-green" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none' }}>
                          <BatteryCharging size={14} strokeWidth={2.3} />
                          <span>{t('markCharged')}</span>
                        </button>
                      </>
                    )}
                    {tk.evStatus === 'completed' && (
                      <span className="inline-icon-row" style={{ color: 'var(--accent-green)' }}>
                        <BatteryCharging size={14} /> {t('evChargeCompleted')}
                      </span>
                    )}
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
            <h2 className="heading-brand" style={{ color: 'var(--draft-purple)' }}>{t('ticketReady')}</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontWeight: 500 }}>{t('ticketReadyDesc')}</p>
            <div style={{ background: '#fff', padding: '16px', borderRadius: '12px', display: 'inline-block', margin: '0 0 24px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-md)' }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(`${currentDomain}/?ticket=${quickQrId}`)}`} alt="QR Code" style={{ display: 'block' }} />
            </div>
            <button onClick={() => setQuickQrId(null)} className="btn-outline" style={{ width: '100%', padding: '16px' }}>{t('closeAndReturn')}</button>
          </div>
        </div>
      )}

      <CustomPromptWidget
        isOpen={promptConfig.isOpen}
        title={
          promptConfig.verifyType === 'pin'
            ? t('verifySecretPinTitle')
            : promptConfig.verifyType === 'phone'
            ? t('verifyPhoneTitle')
            : t('verifyHandoverTitle')
        }
        message={
          promptConfig.verifyType === 'pin'
            ? t('verifyPinMsg')
            : promptConfig.verifyType === 'phone'
            ? t('verifyPhoneMsg')
            : t('verifyPlateMsg')
        }
        placeholder={
          promptConfig.verifyType === 'pin'
            ? t('pinPlaceholder')
            : promptConfig.verifyType === 'phone'
            ? t('last4PhonePlaceholder')
            : t('typePlatePlaceholder')
        }
        mismatchMessage={
          promptConfig.verifyType === 'pin'
            ? t('errPinMismatch')
            : promptConfig.verifyType === 'phone'
            ? t('errPhoneMismatch')
            : t('errPlateMismatch')
        }
        isNumericPin={promptConfig.verifyType === 'pin' || promptConfig.verifyType === 'phone'}
        expectedValue={promptConfig.expectedPlate || 'N/A'}
        onMatch={() => {
          changeStatus(promptConfig.ticketId, 'status', 'retrieved');
          setPromptConfig({ ...promptConfig, isOpen: false });
        }}
        onCancel={() => setPromptConfig({ ...promptConfig, isOpen: false })}
      />

      {inspectTicket && (
        <div className="modal-overlay" onClick={() => setInspectTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '520px', textAlign: isRtl ? 'right' : 'left', padding: '22px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <span className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>
                  <ShieldCheck size={14} strokeWidth={2.4} />
                  <span>{t('arrivalInspectionTitle')}</span>
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontWeight: 900 }}>
                  {inspectTicket.vehicle?.make} {inspectTicket.vehicle?.model} ({inspectTicket.vehicle?.licensePlate})
                </h3>
              </div>
              <button type="button" onClick={() => setInspectTicket(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                <X size={20} strokeWidth={2.4} />
              </button>
            </div>

            {inspectTicket.damageNotes && (
              <div className="inline-icon-row" style={{ width: '100%', boxSizing: 'border-box', background: '#fef3c7', color: '#92400e', padding: '10px 12px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, marginBottom: '14px' }}>
                <FileText size={15} strokeWidth={2.3} />
                <span>{t('notePrefix')}: {inspectTicket.damageNotes}</span>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
              {[
                { key: 'front', label: t('angleFront') },
                { key: 'back', label: t('angleBack') },
                { key: 'left', label: t('angleLeft') },
                { key: 'right', label: t('angleRight') }
              ].map(({ key, label }) => {
                const src = inspectTicket.damagePhotos?.[key];
                if (!src) return null;
                return (
                  <div key={key} style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--card-border)', background: '#0f172a' }}>
                    <img src={src} alt={label} style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }} />
                    <div style={{ padding: '6px 10px', color: '#fff', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase' }}>
                      {label}
                    </div>
                  </div>
                );
              })}
            </div>

            <button type="button" onClick={() => setInspectTicket(null)} className="btn-outline" style={{ width: '100%' }}>
              {t('closeInspection')}
            </button>
          </div>
        </div>
      )}

      {showScannerModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '440px' }}>
            <h3 style={{ marginTop: 0, fontWeight: 800, fontSize: '1.5rem' }}>{t('scanGuestPass')}</h3>
            <div style={{ background: '#000', height: '220px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', marginBottom: '20px', position: 'relative', overflow: 'hidden', boxShadow: 'inset 0 0 20px rgba(0,0,0,0.8)' }}>
              <video ref={videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--accent-green)', boxShadow: '0 0 15px 2px var(--accent-green)', animation: 'scanLaser 2s linear infinite', pointerEvents: 'none' }} />
            </div>

            {scanError && (
              <div className="inline-icon-row" style={{ width: '100%', boxSizing: 'border-box', justifyContent: 'center', background: '#fef2f2', color: 'var(--danger-red)', padding: '10px', borderRadius: '8px', marginBottom: '12px', fontSize: '0.85rem', fontWeight: 700 }}>
                <AlertTriangle size={15} strokeWidth={2.4} />
                <span>{scanError}</span>
              </div>
            )}

            <form onSubmit={handleVipScanLookup} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder={t('passCodeOrPlatePlaceholder')}
                className="vibrant-input"
                style={{ textTransform: 'uppercase', fontWeight: 700 }}
                value={scanInputCode}
                onChange={(e) => { setScanInputCode(e.target.value); setScanMatches([]); setScanError(''); }}
              />
              <button type="submit" className="btn-green" style={{ width: 'auto', padding: '0 20px' }}>{t('loadBtn')}</button>
            </form>

            {scanMatches.length > 1 && (
              <div style={{ textAlign: isRtl ? 'right' : 'left', marginBottom: '16px' }}>
                <p className="inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '0.82rem', fontWeight: 800, color: 'var(--warning-yellow)', textTransform: 'uppercase' }}>
                  <AlertTriangle size={14} strokeWidth={2.4} />
                  <span>{t('multiMatchPrompt', { count: scanMatches.length })}</span>
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '210px', overflowY: 'auto' }}>
                  {scanMatches.map((car, idx) => (
                    <button
                      key={car.id || `${car.customerId}_${idx}`}
                      type="button"
                      onClick={() => selectMatchedCar(car)}
                      style={{
                        width: '100%',
                        textAlign: isRtl ? 'right' : 'left',
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1.5px solid var(--card-border)',
                        background: 'var(--bg-color)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        fontFamily: 'var(--font-ui)'
                      }}
                    >
                      <div>
                        <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                          <Car size={15} strokeWidth={2.2} color="var(--accent-green)" />
                          <span>{car.make} {car.model}</span>
                          {car.isVipMember && <Crown size={14} strokeWidth={2.4} color="#f59e0b" />}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                          {car.color || '-'} • {car.ownerName} • {car.vipCode}
                        </div>
                      </div>
                      <span className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--accent-green)', whiteSpace: 'nowrap' }}>
                        <span>{t('selectBtn')}</span>
                        <SelectArrow size={14} strokeWidth={2.4} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button onClick={() => { setShowScannerModal(false); setScanMatches([]); }} className="btn-outline" style={{ width: '100%', padding: '14px' }}>{t('closeScanner')}</button>
          </div>
        </div>
      )}
    </div>
  );
}