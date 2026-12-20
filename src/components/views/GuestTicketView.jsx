import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, ArrowRight, Clock, Droplets, Sparkles, Plug, Zap,
  BatteryCharging, ShieldCheck, Snowflake, Flame, MessageCircle, Crown
} from 'lucide-react';
import { db } from '../../firebase';
import { ref, onValue, update, get } from 'firebase/database';
import { DEFAULT_VENUE_SETTINGS } from '../../config/valetConfig';
import { triggerPushNotification } from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import { ApplePayLogo, GooglePayLogo } from '../common/PaymentLogos';
import LanguageSwitcher from '../common/LanguageSwitcher';
import { BRAND_CONFIG } from '../../config/brandConfig';

export default function GuestTicketView({ ticketId, onBack }) {
  const { t, isRtl } = useLanguage();
  const paymentsEnabled = BRAND_CONFIG.enableInAppPayments;
  const [ticket, setTicket] = useState(null);
  const prevStatusRef = useRef({ status: null, wash: null, ev: null });
  const [venueSettings, setVenueSettings] = useState(DEFAULT_VENUE_SETTINGS);
  const [venueName, setVenueName] = useState('');
  const [loading, setLoading] = useState(true);

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [checkoutService, setCheckoutService] = useState('wash'); // 'wash' | 'ev'
  const [showTipModal, setShowTipModal] = useState(false);
  const [requestDetails, setRequestDetails] = useState({ location: 'Main Entrance', cabinClimate: 'none' });

  const [customTipAmount, setCustomTipAmount] = useState('');
  const [tipStep, setTipStep] = useState(1);
  const [selectedTip, setSelectedTip] = useState(0);

  useEffect(() => {
    const unsubscribeTicket = onValue(ref(db, `tickets/${ticketId}`), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        setTicket(data);
        get(ref(db, `venues/${data.venueId}/settings`)).then(snap => {
          if (snap.exists()) {
            const s = snap.val();
            setVenueSettings(s);
            if (Array.isArray(s.returnLocations) && s.returnLocations.length > 0) {
              setRequestDetails(prev =>
                s.returnLocations.includes(prev.location)
                  ? prev
                  : { ...prev, location: s.returnLocations[0] }
              );
            }
          }
        });
        get(ref(db, `venues/${data.venueId}/name`)).then(snap => { if (snap.exists()) setVenueName(snap.val()); });
        if (paymentsEnabled && data.status === 'retrieved' && !data.tippedAmount && data.wantsWash !== 'processing') {
          setShowTipModal(true);
        }
        const prev = prevStatusRef.current;
        if (prev.status !== null) {
          if (data.status !== prev.status) {
            if (data.status === 'incoming') {
              triggerPushNotification(t('onTheWay'), `${data.vehicle?.make || ''} → ${data.returnLocation || 'Main Entrance'}`);
            } else if (data.status === 'ready') {
              triggerPushNotification(t('readyAtDoor'), `${data.vehicle?.make || ''} → ${data.returnLocation || 'Main Entrance'}`);
            } else if (data.status === 'retrieved') {
              triggerPushNotification(t('vehicleDelivered'), paymentsEnabled ? t('tipPromptDesc') : t('vehicleDeliveredNoTip'));
            }
          }
          if (data.washStatus !== prev.wash) {
            if (data.washStatus === 'washing') {
              triggerPushNotification(t('washingNow'), `${data.vehicle?.make || ''}`);
            } else if (data.washStatus === 'completed') {
              triggerPushNotification(t('shiningReady'), `${data.vehicle?.make || ''}`);
            }
          }
          if (data.evStatus !== prev.ev) {
            if (data.evStatus === 'charging') {
              triggerPushNotification(t('chargingInProgress'), `${data.vehicle?.make || ''}`);
            } else if (data.evStatus === 'completed') {
              triggerPushNotification(t('chargedAndReady'), `${data.vehicle?.make || ''}`);
            }
          }
        }
        prevStatusRef.current = { status: data.status, wash: data.washStatus, ev: data.evStatus };
      }
      setLoading(false);
    });
    return () => unsubscribeTicket();
  }, [ticketId]);

 const handleWashCheckout = async (method) => {
    const isPayAtVenue = !paymentsEnabled || method === 'Pay at Venue';
    const transaction = isPayAtVenue
      ? { date: Date.now(), status: 'Pay at Venue', method: 'Pay at Venue', amount: effectiveWashPrice }
      : { date: Date.now(), last4: Math.floor(1000 + Math.random() * 9000), status: 'Done', method, amount: effectiveWashPrice };
    const payload = {
      wantsWash: true,
      washStatus: 'queued',
      'timestamps/washRequestedAt': Date.now(),
      washTransaction: transaction
    };
    if (!isPayAtVenue) payload.washPaid = true;
    await update(ref(db, `tickets/${ticketId}`), payload);
    setShowPaymentModal(false);
  };

  const handleEvCheckout = async (method) => {
    const isPayAtVenue = !paymentsEnabled || method === 'Pay at Venue';
    const transaction = isPayAtVenue
      ? { date: Date.now(), status: 'Pay at Venue', method: 'Pay at Venue', amount: evChargePrice }
      : { date: Date.now(), last4: Math.floor(1000 + Math.random() * 9000), status: 'Done', method, amount: evChargePrice };
    const payload = {
      wantsEvCharge: true,
      evStatus: 'queued',
      'timestamps/evRequestedAt': Date.now(),
      evTransaction: transaction
    };
    if (!isPayAtVenue) payload.evPaid = true;
    await update(ref(db, `tickets/${ticketId}`), payload);
    setShowPaymentModal(false);
  };

  const submitVehicleRequest = async () => {
    const locations = venueSettings.returnLocations?.length ? venueSettings.returnLocations : ['Main Entrance'];
    const selectedLocation = locations.includes(requestDetails.location) ? requestDetails.location : locations[0];
    const handoverPin = ticket?.handoverPin || String(Math.floor(1000 + Math.random() * 9000));
    await update(ref(db, `tickets/${ticketId}`), {
      status: 'requested',
      returnLocation: selectedLocation,
      cabinClimate: ticket?.isVipMember && requestDetails.cabinClimate !== 'none' ? requestDetails.cabinClimate : null,
      handoverPin,
      'timestamps/requestedAt': Date.now()
    });
    setShowRequestModal(false);
  };

  const proceedToTipPayment = (amount) => {
    setSelectedTip(amount);
    setTipStep(2);
  };

  const submitTip = async (method) => {
    const transaction = { date: Date.now(), last4: Math.floor(1000 + Math.random() * 9000), status: 'Done', method, amount: selectedTip };
    await update(ref(db, `tickets/${ticketId}`), { tippedAmount: selectedTip, tipTransaction: transaction });
    setShowTipModal(false);
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  if (loading) return <div className="app-container center-wrapper"><div className="animate-pulse" style={{ color: 'var(--accent-green)', letterSpacing: '2px', fontWeight: 800 }}>{t('loadingTicket')}</div></div>;
  if (!ticket) return (
    <div className="app-container center-wrapper">
      <div className="vibrant-card animate-scale-in">
        <h3 style={{ marginTop: 0 }}>{t('ticketNotFound')}</h3>
        <p style={{ color: 'var(--text-muted)' }}>{t('ticketNotFoundDesc')}</p>
        {onBack && (
          <button onClick={onBack} className="btn-outline" style={{ width: '100%', marginTop: '16px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
            <BackIcon size={16} />
            <span>{t('returnBtn')}</span>
          </button>
        )}
      </div>
    </div>
  );

  const { vehicle, status, parkedByPhone, parkedByName, wantsWash, washStatus } = ticket;
  const baseWashPrice = venueSettings.carWashPrice || 25;
  const effectiveWashPrice = ticket.isVipMember ? Math.round(baseWashPrice * 0.5) : baseWashPrice;
  const evChargePrice = venueSettings.evChargingPrice ?? 20;

  if (status === 'draft') {
    return (
      <div className="app-container center-wrapper">
        <div className="vibrant-card no-pad animate-slide-up">
          <div style={{ background: 'var(--draft-purple)', padding: '24px', color: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
              <LanguageSwitcher darkSurface={true} />
            </div>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{venueName || BRAND_CONFIG.appName.toUpperCase()}</h2>
          </div>
          <div style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '16px', marginTop: 0 }}>{t('securingVehicle')}</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '32px', fontWeight: 500 }}>{t('securingVehicleDesc')}</p>
            <div style={{ display: 'flex', justifyContent: 'center' }}><div style={{ width: '40px', height: '40px', border: '4px solid #e2e8f0', borderTopColor: 'var(--draft-purple)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} /></div>
            <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
            {onBack && (
              <button onClick={onBack} className="btn-outline" style={{ width: '100%', marginTop: '24px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <BackIcon size={16} />
                <span>{t('back')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const parkedTimeMs = Date.now() - (ticket.timestamps?.parkedAt || Date.now());
  const hoursParked = Math.floor(parkedTimeMs / (1000 * 60 * 60));
  const minsParked = Math.floor((parkedTimeMs % (1000 * 60 * 60)) / (1000 * 60));

  return (
    <div className="app-container center-wrapper">
      <div className="vibrant-card no-pad animate-slide-up">
        <div
          style={{
            background: 'var(--accent-green)',
            padding: '20px 24px 24px 24px',
            color: 'white',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
            {onBack ? (
              <button onClick={onBack} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', padding: '6px 12px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-ui)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <BackIcon size={15} />
                <span>{t('backToGarage')}</span>
              </button>
            ) : <div />}
            <LanguageSwitcher darkSurface={true} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{venueName || BRAND_CONFIG.appName.toUpperCase()}</h2>
          <p style={{ margin: '4px 0 0 0', opacity: 0.9, fontSize: '0.9rem', fontWeight: 500 }}>{t('digitalParkingPass')}</p>
        </div>

        <div style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 4px 0' }}>{vehicle?.make || 'Unknown'} {vehicle?.model || ''}</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', margin: '0 0 24px 0', fontWeight: 600 }}>{vehicle?.licensePlate || ''} • {vehicle?.color || ''}</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
            {wantsWash && (
              <div style={{ background: '#f0f9ff', border: '2px solid #bae6fd', borderRadius: '16px', padding: '20px', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)' }}>
                <p style={{ margin: '0 0 8px 0', fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '1px' }}>{t('carWashStatus')}</p>
                {washStatus === 'queued' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.4rem', color: 'var(--warning-yellow)', fontWeight: 800, justifyContent: 'center' }}>
                    <Clock size={22} strokeWidth={2.3} /> <span>{t('washInQueue')}</span>
                  </h4>
                )}
                {washStatus === 'washing' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.4rem', color: 'var(--accent-blue)', fontWeight: 800, justifyContent: 'center' }}>
                    <Droplets size={22} strokeWidth={2.3} /> <span>{t('washingNow')}</span>
                  </h4>
                )}
                {washStatus === 'completed' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.4rem', color: 'var(--accent-green)', fontWeight: 800, justifyContent: 'center' }}>
                    <Sparkles size={22} strokeWidth={2.3} /> <span>{t('shiningReady')}</span>
                  </h4>
                )}
              </div>
            )}

            {ticket.wantsEvCharge && (
              <div style={{ background: '#fffbeb', border: '2px solid #fde68a', borderRadius: '16px', padding: '20px', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)' }}>
                <p style={{ margin: '0 0 8px 0', fontSize: '0.85rem', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '1px' }}>{t('evChargingStatus')}</p>
                {ticket.evStatus === 'queued' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.4rem', color: '#d97706', fontWeight: 800, justifyContent: 'center' }}>
                    <Plug size={22} strokeWidth={2.3} /> <span>{t('waitingEvBay')}</span>
                  </h4>
                )}
                {ticket.evStatus === 'charging' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.4rem', color: '#0284c7', fontWeight: 800, justifyContent: 'center' }}>
                    <Zap size={22} strokeWidth={2.3} /> <span>{t('chargingInProgress')}</span>
                  </h4>
                )}
                {ticket.evStatus === 'completed' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.4rem', color: 'var(--accent-green)', fontWeight: 800, justifyContent: 'center' }}>
                    <BatteryCharging size={22} strokeWidth={2.3} /> <span>{t('chargedAndReady')}</span>
                  </h4>
                )}
              </div>
            )}

            {(status === 'requested' || status === 'incoming' || status === 'ready') && ticket.handoverPin && (
              <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', border: '2px solid #10b981', borderRadius: '16px', padding: '18px', color: '#ffffff', boxShadow: 'var(--shadow-md)' }}>
                <p className="inline-icon-row" style={{ margin: '0 0 6px 0', fontSize: '0.78rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '1.4px', justifyContent: 'center' }}>
                  <ShieldCheck size={15} strokeWidth={2.4} />
                  <span>{t('secretHandoverPin')}</span>
                </p>
                <div style={{ fontSize: '2.2rem', fontWeight: 900, fontFamily: 'monospace', letterSpacing: '8px', color: '#ffffff', margin: '4px 0' }}>
                  {ticket.handoverPin}
                </div>
                <p style={{ margin: '6px 0 0 0', fontSize: '0.82rem', color: '#cbd5e1', fontWeight: 500 }}>
                  {t('handoverPinDesc')}
                </p>
              </div>
            )}

            <div style={{ background: 'var(--bg-color)', border: '2px solid var(--card-border)', borderRadius: '16px', padding: '20px', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)' }}>
              <p style={{ margin: '0 0 8px 0', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>{t('valetStatus')}</p>
              {status === 'parked' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)', fontWeight: 800 }}>{t('safelyParked')}</h4>}
              {status === 'requested' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--danger-red)', fontWeight: 800 }}>{t('preparingVehicle')}</h4>}
              {status === 'incoming' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--warning-yellow)', fontWeight: 800 }}>{t('onTheWay')}</h4>}
              {status === 'ready' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--accent-green)', fontWeight: 800 }}>{t('readyAtDoor')}</h4>}
              {status === 'retrieved' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)', fontWeight: 800 }}>{t('delivered')}</h4>}
              {status === 'parked' && <p style={{ margin: '8px 0 0 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('parkedFor', { h: hoursParked, m: minsParked })}</p>}
              {status === 'parked' && ticket.billSyncStatus === 'prestaged' && (
                <div className="inline-icon-row" style={{ marginTop: '10px', padding: '6px 12px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, background: '#ecfdf5', color: 'var(--accent-green)', border: '1px solid #a7f3d0' }}>
                  <Sparkles size={14} strokeWidth={2.4} />
                  <span>{t('preStagedFastExit')}</span>
                </div>
              )}
              {ticket.cabinClimate && (status === 'requested' || status === 'incoming' || status === 'ready') && (
                <div
                  className="inline-icon-row"
                  style={{
                    marginTop: '12px',
                    padding: '6px 12px',
                    borderRadius: '999px',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    background: ticket.cabinClimate === 'cool' ? '#e0f2fe' : '#ffedd5',
                    color: ticket.cabinClimate === 'cool' ? '#0369a1' : '#c2410c'
                  }}
                >
                  {ticket.cabinClimate === 'cool' ? <Snowflake size={14} strokeWidth={2.4} /> : <Flame size={14} strokeWidth={2.4} />}
                  <span>{ticket.cabinClimate === 'cool' ? t('vipCabinCoolingReq') : t('vipCabinWarmingReq')}</span>
                </div>
              )}
            </div>
          </div>

          {status !== 'retrieved' && (
            <div style={{ textAlign: isRtl ? 'right' : 'left', marginBottom: '32px' }}>
              <p style={{ margin: '0 0 8px 0', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                {t('yourValet')}: <span style={{ color: 'var(--text-main)' }}>{parkedByName || t('teamMember')}</span>
              </p>
              {parkedByPhone && (
              <div className="contact-bar">
                <a href={`https://wa.me/${parkedByPhone.replace(/\D/g, '')}`} className="btn-contact btn-outline" target="_blank" rel="noreferrer">
                  <MessageCircle size={17} strokeWidth={2.2} color="var(--accent-green)" />
                  <span>{t('chatWithValet')}</span>
                </a>
              </div>
            )}
            </div>
          )}

          {status === 'parked' && (
            <div className="animate-scale-in">
              {!wantsWash && venueSettings.tier === 2 && venueSettings.carWashEnabled && (
                <button onClick={() => { setCheckoutService('wash'); setShowPaymentModal(true); }} className="btn-blue" style={{ marginBottom: '12px' }}>
                  <Droplets size={18} strokeWidth={2.2} />
                  <span>{t('premiumCarWash')} (${effectiveWashPrice})</span>
                </button>
              )}
              {!ticket.wantsEvCharge && venueSettings.tier === 2 && venueSettings.evChargingEnabled && (
                <button
                  onClick={() => { setCheckoutService('ev'); setShowPaymentModal(true); }}
                  className="btn-green"
                  style={{ marginBottom: '12px', background: '#f59e0b', color: '#0f172a', boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)' }}
                >
                  <Zap size={18} strokeWidth={2.3} />
                  <span>{t('evChargingTopUp')} (${evChargePrice})</span>
                </button>
              )}
              <button onClick={() => setShowRequestModal(true)} className="btn-green">{t('requestMyVehicle')}</button>
            </div>
          )}
        </div>
      </div>

      {showRequestModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-slide-up">
            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 24px 0' }}>{t('confirmReturnDetails')}</h3>
            <p style={{ textAlign: isRtl ? 'right' : 'left', fontWeight: 600, marginBottom: '8px' }}>{t('deliverCarTo')}</p>
            <select className="vibrant-input" style={{ marginBottom: '32px', cursor: 'pointer' }} value={requestDetails.location} onChange={(e) => setRequestDetails({ ...requestDetails, location: e.target.value })}>
              {(venueSettings.returnLocations?.length ? venueSettings.returnLocations : ['Main Entrance']).map(loc => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
            {ticket.isVipMember && (
              <div style={{ marginTop: '-16px', marginBottom: '24px', textAlign: isRtl ? 'right' : 'left' }}>
                <p className="inline-icon-row" style={{ fontWeight: 700, marginBottom: '8px', fontSize: '0.9rem', color: '#d97706' }}>
                  <Crown size={15} strokeWidth={2.4} />
                  <span>{t('vipCabinPreCond')}</span>
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {[
                    { id: 'none', label: t('climateOff'), icon: null, activeBg: '#0f172a', activeColor: '#fff' },
                    { id: 'cool', label: t('climateCool'), icon: <Snowflake size={15} />, activeBg: '#0284c7', activeColor: '#fff' },
                    { id: 'warm', label: t('climateWarm'), icon: <Flame size={15} />, activeBg: '#ea580c', activeColor: '#fff' }
                  ].map((opt) => {
                    const isSelected = requestDetails.cabinClimate === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRequestDetails({ ...requestDetails, cabinClimate: opt.id })}
                        style={{
                          padding: '10px 8px',
                          borderRadius: '12px',
                          border: isSelected ? 'none' : '1.5px solid var(--card-border)',
                          background: isSelected ? opt.activeBg : 'var(--bg-color)',
                          color: isSelected ? opt.activeColor : 'var(--text-main)',
                          fontWeight: 800,
                          fontSize: '0.86rem',
                          cursor: 'pointer',
                          fontFamily: 'var(--font-ui)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px'
                        }}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={submitVehicleRequest} className="btn-green" style={{ flex: 2 }}>{t('confirmRequest')}</button>
              <button onClick={() => setShowRequestModal(false)} className="btn-outline" style={{ flex: 1 }}>{t('cancel')}</button>
            </div>
          </div>
        </div>
      )}

      {showPaymentModal && (
     <div className="modal-overlay">
       <div className="vibrant-card animate-slide-up">
         <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 8px 0' }}>
           {paymentsEnabled ? t('completePayment') : t('confirmServiceRequest')}
         </h3>
         <p style={{ color: 'var(--text-muted)', marginBottom: paymentsEnabled ? '24px' : '12px', fontWeight: 500 }}>
           {checkoutService === 'ev' ? t('evChargingTopUp') : t('premiumWashService')}:{' '}
           <strong>${checkoutService === 'ev' ? evChargePrice : effectiveWashPrice}.00</strong>
         </p>
         {paymentsEnabled ? (
           <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
             <button onClick={() => checkoutService === 'ev' ? handleEvCheckout('Apple Pay') : handleWashCheckout('Apple Pay')} className="btn-apple-pay"><ApplePayLogo /></button>
             <button onClick={() => checkoutService === 'ev' ? handleEvCheckout('Google Pay') : handleWashCheckout('Google Pay')} className="btn-google-pay"><GooglePayLogo /></button>
           </div>
         ) : (
           <>
             <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 22px 0', background: 'var(--bg-color)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--card-border)', fontWeight: 600 }}>
               {t('payAtVenueNote')}
             </p>
             <button
               onClick={() => checkoutService === 'ev' ? handleEvCheckout('Pay at Venue') : handleWashCheckout('Pay at Venue')}
               className="btn-green"
               style={{ width: '100%', marginBottom: '12px' }}
             >
               {t('confirmPayAtVenue')}
             </button>
           </>
         )}
         <button onClick={() => setShowPaymentModal(false)} className="btn-outline" style={{ width: '100%' }}>{t('cancel')}</button>
       </div>
     </div>
   )}

      {paymentsEnabled && showTipModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-slide-up">
            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 8px 0' }}>{t('vehicleDelivered')}</h3>

            {tipStep === 1 ? (
              <div className="animate-scale-in">
                <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontWeight: 500 }}>{t('tipPromptDesc')}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                  <button onClick={() => proceedToTipPayment(2)} className="btn-outline" style={{ padding: '12px', fontSize: '1.1rem' }}>$2</button>
                  <button onClick={() => proceedToTipPayment(5)} className="btn-outline" style={{ padding: '12px', fontSize: '1.1rem' }}>$5</button>
                  <button onClick={() => proceedToTipPayment(10)} className="btn-outline" style={{ padding: '12px', fontSize: '1.1rem' }}>$10</button>
                </div>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
                  <input type="number" placeholder={t('customTip')} className="vibrant-input" style={{ marginBottom: 0, width: '100%' }} value={customTipAmount} onChange={(e) => setCustomTipAmount(e.target.value)} autoComplete="off" />
                  <button onClick={() => { if (customTipAmount) proceedToTipPayment(Number(customTipAmount)); }} className="btn-green" style={{ width: 'auto', padding: '0 24px' }}>{t('tip')}</button>
                </div>
                <button onClick={() => setShowTipModal(false)} className="btn-outline" style={{ width: '100%', border: 'none', background: 'transparent', boxShadow: 'none', color: 'var(--text-muted)' }}>{t('noTipSkip')}</button>
              </div>
            ) : (
              <div className="animate-slide-up">
                <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontWeight: 500 }}>{t('gratuityAmount')}: <strong style={{ color: 'var(--accent-green)', fontSize: '1.2rem' }}>${selectedTip}.00</strong></p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
                  <button onClick={() => submitTip('Apple Pay')} className="btn-apple-pay"><ApplePayLogo /></button>
                  <button onClick={() => submitTip('Google Pay')} className="btn-google-pay"><GooglePayLogo /></button>
                </div>
                <button onClick={() => setTipStep(1)} className="btn-outline" style={{ width: '100%' }}>{t('back')}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}