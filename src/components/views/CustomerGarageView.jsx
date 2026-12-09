import { useState, useEffect, useRef } from 'react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, remove } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { CAR_DATABASE } from '../../config/valetConfig';
import { triggerPushNotification } from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import { ApplePayLogo, GooglePayLogo } from '../common/PaymentLogos';
import Autocomplete from '../common/Autocomplete';
import AppBottomNav from '../common/AppBottomNav';
import LanguageSwitcher, { LanguagePickerModal } from '../common/LanguageSwitcher';

export default function CustomerGarageView({ userProfile, uid, onOpenLiveTicket, isAppMode = false }) {
  const { t, currentLanguage, isRtl } = useLanguage();
  const [activeTab, setActiveTab] = useState('garage');
  const [myTickets, setMyTickets] = useState([]);
  const [allVenues, setAllVenues] = useState({});
  const [showAddCarModal, setShowAddCarModal] = useState(false);
  const [selectedPassCar, setSelectedPassCar] = useState(null);
  const [showVipModal, setShowVipModal] = useState(false);
  const [showLangModal, setShowLangModal] = useState(false);
  const [manualTicketCode, setManualTicketCode] = useState('');

  const [tippingTicket, setTippingTicket] = useState(null);
  const [selectedTipAmount, setSelectedTipAmount] = useState(0);
  const [customTipInputs, setCustomTipInputs] = useState({});

  const prevTicketStateRef = useRef({});
  const initialLoadRef = useRef(true);

  const isSubscribed = Boolean(userProfile?.isVipMember);
  const getPassDisplay = (code) => {
    const digits = (code || userProfile?.vipCode || '0000').replace(/\D/g, '');
    return isSubscribed ? `VIP-${digits}` : digits;
  };

  const handleSubscribeVip = async (method) => {
    const subRecord = {
      plan: 'Sky Black Card',
      price: 49,
      method,
      last4: Math.floor(1000 + Math.random() * 9000),
      date: Date.now(),
      status: 'Done'
    };
    await update(ref(db, `users/${uid}`), {
      isVipMember: true,
      vipSubscription: subRecord
    });
    setShowVipModal(false);
    triggerPushNotification('👑 Sky Black Card Activated', 'You now have #1 Priority Retrieval and 50% off all car washes!');
  };

  const [newCar, setNewCar] = useState({ make: '', model: '', color: '', plate: '' });

  const garageCars = userProfile?.garage ? Object.values(userProfile.garage) : [];
  const myPlates = garageCars.map(c => (c.licensePlate || '').toUpperCase()).filter(Boolean);

  useEffect(() => {
    const unsubVenues = onValue(ref(db, 'venues'), (snap) => {
      if (snap.exists()) setAllVenues(snap.val());
    });

    const unsubTickets = onValue(ref(db, 'tickets'), (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        const all = Object.keys(data).map(k => ({ id: k, ...data[k] }));
        const matched = all.filter(tk =>
          tk.customerId === uid ||
          (tk.vehicle?.licensePlate && myPlates.includes(tk.vehicle.licensePlate.toUpperCase()))
        );

        matched.forEach(tk => {
          const prev = prevTicketStateRef.current[tk.id];
          const carLabel = `${tk.vehicle?.make || 'Vehicle'} (${tk.vehicle?.licensePlate || ''})`;

          if (!initialLoadRef.current) {
            if (!prev && tk.status === 'parked') {
              triggerPushNotification('🚗 Vehicle Safely Parked', `${carLabel} is secured in Spot ${tk.parkingSpot}.`);
            } else if (prev) {
              if (prev.washStatus !== tk.washStatus) {
                if (tk.washStatus === 'queued') triggerPushNotification('🫧 Car Wash Queued', `${carLabel} has been added to the wash bay queue.`);
                if (tk.washStatus === 'washing') triggerPushNotification('🧽 Washing Now!', `The detail team has started washing your ${carLabel}.`);
                if (tk.washStatus === 'completed') triggerPushNotification('✨ Car Wash Complete!', `Your ${carLabel} is spotless and shining.`);
              }
              if (prev.status !== tk.status) {
                if (tk.status === 'requested') triggerPushNotification('📲 Request Received', `Valet team is preparing your ${carLabel}.`);
                if (tk.status === 'incoming') triggerPushNotification('🏃 Car On The Way!', `Your valet is bringing ${carLabel} to ${tk.returnLocation || 'the entrance'}.`);
                if (tk.status === 'ready') triggerPushNotification('🟢 Car Ready at Door!', `Your ${carLabel} is waiting at ${tk.returnLocation || 'the entrance'}!`);
                if (tk.status === 'retrieved') triggerPushNotification('🔑 Vehicle Delivered — Tip Valet', `Hope you enjoyed your visit! You can now tip your valet from your garage.`);
              }
            }
          }
          prevTicketStateRef.current[tk.id] = { status: tk.status, washStatus: tk.washStatus };
        });
        initialLoadRef.current = false;

        setMyTickets(matched.sort((a, b) => ((b.timestamps && b.timestamps.parkedAt) || 0) - ((a.timestamps && a.timestamps.parkedAt) || 0)));
      } else {
        setMyTickets([]);
      }
    });

    return () => { unsubVenues(); unsubTickets(); };
  }, [uid, JSON.stringify(myPlates)]);

  const handleAddCar = async (e) => {
    e.preventDefault();
    if (!newCar.make || !newCar.plate) return;
    const carId = `car_${Date.now()}`;
    const carCode = `VIP-${Math.floor(1000 + Math.random() * 9000)}`;
    await set(ref(db, `users/${uid}/garage/${carId}`), {
      id: carId,
      make: newCar.make,
      model: newCar.model,
      color: newCar.color || 'Black',
      licensePlate: newCar.plate.toUpperCase(),
      vipCode: carCode
    });
    setNewCar({ make: '', model: '', color: '', plate: '' });
    setShowAddCarModal(false);
  };

  const handleDeleteCar = async (carId) => {
    await remove(ref(db, `users/${uid}/garage/${carId}`));
  };

  const handleCompleteGarageTip = async (method) => {
    if (!tippingTicket || !selectedTipAmount) return;
    const transaction = {
      date: Date.now(),
      last4: Math.floor(1000 + Math.random() * 9000),
      status: 'Done',
      method,
      amount: selectedTipAmount
    };
    await update(ref(db, `tickets/${tippingTicket.id}`), {
      tippedAmount: selectedTipAmount,
      tipTransaction: transaction
    });
    triggerPushNotification('💸 Tip Sent — Thank You!', `Your $${selectedTipAmount}.00 gratuity was sent to your valet.`);
    setTippingTicket(null);
    setSelectedTipAmount(0);
  };

  const handleDismissTip = async (ticketId) => {
    await update(ref(db, `tickets/${ticketId}`), { tipSkipped: true });
  };

  const handleManualTrack = (e) => {
    e.preventDefault();
    if (!manualTicketCode.trim()) return;
    const cleaned = manualTicketCode.trim().includes('ticket=')
      ? new URLSearchParams(manualTicketCode.split('?')[1]).get('ticket')
      : manualTicketCode.trim();
    if (cleaned) {
      setManualTicketCode('');
      onOpenLiveTicket(cleaned);
    }
  };

  const activeParkedTickets = myTickets.filter(tk => tk.status !== 'retrieved');
  const activeVenueName = activeParkedTickets.length > 0
    ? (allVenues[activeParkedTickets[0].venueId]?.name || activeParkedTickets[0].venueId)
    : null;
  const awaitingTipTickets = myTickets.filter(tk => tk.status === 'retrieved' && !tk.tippedAmount && !tk.tipSkipped);
  const pastTickets = myTickets.filter(tk => tk.status === 'retrieved');
  const availableMakes = Object.keys(CAR_DATABASE);
  const availableModels = CAR_DATABASE[newCar.make] || [];
  const liveBadgeCount = activeParkedTickets.length + awaitingTipTickets.length;
  const arrow = isRtl ? '←' : '→';

  const appNavItems = [
    { id: 'garage', label: t('navGarage'), icon: '🚘' },
    { id: 'live', label: t('navLive'), icon: '⚡', badge: liveBadgeCount > 0 ? liveBadgeCount : null },
    { id: 'history', label: t('navHistory'), icon: '🧾' },
    { id: 'account', label: t('navAccount'), icon: '⚙️' }
  ];

  const renderLiveAndTipCards = () => (
    <>
      {activeParkedTickets.length > 0 && (
        <div style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {activeParkedTickets.map(activeT => {
            const venueName = allVenues[activeT.venueId]?.name || 'Partner Venue';
            return (
              <div key={activeT.id} className="animate-scale-in" style={{ background: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)', color: 'white', borderRadius: '20px', padding: '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', boxShadow: 'var(--shadow-btn)' }}>
                <div>
                  <span style={{ background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase' }}>
                    🟢 {t('liveParkedVehicle')} • {venueName}
                  </span>
                  <h3 style={{ margin: '10px 0 4px 0', fontSize: '1.45rem', fontWeight: 900 }}>
                    {activeT.vehicle?.make} {activeT.vehicle?.model} ({activeT.vehicle?.licensePlate})
                  </h3>
                  <p style={{ margin: 0, opacity: 0.92, fontWeight: 600, fontSize: '0.92rem' }}>
                    {t('status')}: <strong style={{ textTransform: 'uppercase' }}>{activeT.status}</strong> {activeT.parkingSpot ? `• ${t('spot')} ${activeT.parkingSpot}` : ''} {activeT.wantsWash ? `• 🫧 ${t('wash')}: ${activeT.washStatus}` : ''}
                  </p>
                </div>
                <button onClick={() => onOpenLiveTicket(activeT.id)} className="btn-outline" style={{ width: isAppMode ? '100%' : 'auto', background: 'white', color: '#065f46', border: 'none', padding: '13px 22px', fontWeight: 800 }}>
                  {t('openLiveControls')} {arrow}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {awaitingTipTickets.length > 0 && (
        <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {awaitingTipTickets.map(doneT => {
            const venueName = allVenues[doneT.venueId]?.name || 'Partner Venue';
            const customVal = customTipInputs[doneT.id] || '';
            return (
              <div key={doneT.id} className="animate-scale-in" style={{ background: 'var(--card-bg)', border: '2px solid var(--accent-green)', borderRadius: '20px', padding: '22px', boxShadow: 'var(--shadow-lg)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <div>
                    <span className="status-badge status-ready" style={{ marginBottom: '8px' }}>
                      🔑 {t('delivered')} • {venueName}
                    </span>
                    <h3 style={{ margin: '4px 0', fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-main)' }}>
                      {t('leaveTip')} ({doneT.vehicle?.make} {doneT.vehicle?.licensePlate})
                    </h3>
                  </div>
                  <button onClick={() => handleDismissTip(doneT.id)} className="btn-outline" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {t('skip')} ✕
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {[2, 5, 10, 20].map(amt => (
                    <button
                      key={amt}
                      onClick={() => { setTippingTicket(doneT); setSelectedTipAmount(amt); }}
                      className="btn-outline"
                      style={{ width: 'auto', padding: '11px 18px', fontSize: '1rem', fontWeight: 800, borderColor: 'var(--accent-green)', color: 'var(--accent-green)' }}
                    >
                      ${amt}
                    </button>
                  ))}
                  <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '170px' }}>
                    <input
                      type="number"
                      placeholder={t('customTipPlaceholder')}
                      className="vibrant-input"
                      style={{ padding: '11px 14px', marginBottom: 0 }}
                      value={customVal}
                      onChange={(e) => setCustomTipInputs({ ...customTipInputs, [doneT.id]: e.target.value })}
                    />
                    <button
                      onClick={() => {
                        if (Number(customVal) > 0) {
                          setTippingTicket(doneT);
                          setSelectedTipAmount(Number(customVal));
                        }
                      }}
                      className="btn-green"
                      style={{ width: 'auto', padding: '11px 18px', whiteSpace: 'nowrap' }}
                    >
                      {t('tip')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div className={`app-container ${isAppMode ? 'has-bottom-nav' : ''}`}>
      <div className="dashboard-wrapper" style={{ maxWidth: '1050px' }}>
        {isAppMode ? (
          <div className="app-top-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <img
                src="/icon-192.png"
                alt="Sky Valet"
                style={{ width: '38px', height: '38px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0, boxShadow: 'var(--shadow-sm)' }}
              />
              <div style={{ minWidth: 0 }}>
                <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.72rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
                  {activeVenueName ? `📍 ${activeVenueName}` : (isSubscribed ? '👑 Sky Black Card' : 'Sky Valet')}
                </span>
                <h1 className="heading-dashboard" style={{ fontSize: '1.35rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeTab === 'garage' && t('hiUser', { name: userProfile?.name?.split(' ')[0] || 'VIP' })}
                  {activeTab === 'live' && t('liveValet')}
                  {activeTab === 'history' && t('visitHistory')}
                  {activeTab === 'account' && t('accountSettings')}
                </h1>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              {activeTab !== 'account' && <LanguageSwitcher />}
              {activeTab === 'garage' && (
                <button onClick={() => setShowAddCarModal(true)} className="btn-green" style={{ width: 'auto', padding: '9px 14px', fontSize: '0.84rem' }}>
                  {t('addCar')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
            <div>
              <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.5px', textTransform: 'uppercase', display: 'block' }}>
                {activeVenueName ? `📍 ${activeVenueName} • ` : ''}
                {isSubscribed ? `👑 ${t('vipMemberGarage')}` : t('memberGarage')}
              </span>
              <h1 className="heading-dashboard">{t('welcomeUser', { name: userProfile?.name || 'VIP' })}</h1>
            </div>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <LanguageSwitcher />
              <button onClick={() => setShowAddCarModal(true)} className="btn-green" style={{ width: 'auto', padding: '12px 24px' }}>{t('addVehicle')}</button>
              <button onClick={() => signOut(auth)} className="btn-outline" style={{ width: 'auto', padding: '12px 20px' }}>{t('logout')}</button>
            </div>
          </div>
        )}

        {!isAppMode && (
          <>
            {renderLiveAndTipCards()}
            <div className="segmented-tabs">
              <button onClick={() => setActiveTab('garage')} className={`segmented-tab-btn ${activeTab === 'garage' ? 'active' : ''}`}>
                🚘 {t('fleet')} ({garageCars.length})
              </button>
              <button onClick={() => setActiveTab('history')} className={`segmented-tab-btn ${activeTab === 'history' ? 'active' : ''}`}>
                🧾 {t('navHistory')} ({pastTickets.length})
              </button>
            </div>
          </>
        )}

        {isAppMode && activeTab === 'garage' && liveBadgeCount > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            style={{
              width: '100%', marginBottom: '18px', padding: '14px 18px', borderRadius: '16px', border: 'none',
              background: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)', color: '#fff',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer',
              fontFamily: 'var(--font-ui)', fontWeight: 800, fontSize: '0.92rem', boxShadow: 'var(--shadow-btn)'
            }}
          >
            <span>
              {activeParkedTickets.length > 0
                ? `🟢 ${activeParkedTickets[0].vehicle?.make} (${activeParkedTickets[0].status})`
                : `🔑 ${t('leaveTip')}`}
            </span>
            <span>{t('open')} {arrow}</span>
          </button>
        )}

        {activeTab === 'garage' && (
          <>
            <div style={{
              background: isSubscribed ? 'linear-gradient(135deg, #0f172a 0%, #334155 100%)' : 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
              border: isSubscribed ? '2px solid #f59e0b' : '1px solid #4338ca',
              color: 'white', borderRadius: '20px', padding: '22px 24px', marginBottom: '22px',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', boxShadow: 'var(--shadow-lg)'
            }}>
              <div>
                <span style={{ background: isSubscribed ? '#f59e0b' : 'rgba(255,255,255,0.15)', color: isSubscribed ? '#0f172a' : '#fff', padding: '4px 12px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '1px' }}>
                  {isSubscribed ? `👑 ${t('activeBlackCard')}` : `⚡ ${t('upgradeAvailable')}`}
                </span>
                <h3 style={{ margin: '10px 0 4px 0', fontSize: '1.35rem', fontWeight: 900 }}>
                  {isSubscribed ? t('vipUnlockedTitle') : t('vipPitchTitle')}
                </h3>
                <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.9rem', fontWeight: 500 }}>
                  {isSubscribed ? t('vipUnlockedDesc') : t('vipPitchDesc')}
                </p>
              </div>
              {!isSubscribed && (
                <button onClick={() => setShowVipModal(true)} className="btn-green" style={{ width: isAppMode ? '100%' : 'auto', background: '#f59e0b', color: '#0f172a', padding: '13px 22px', fontWeight: 900 }}>
                  👑 {t('upgradeNow')}
                </button>
              )}
            </div>

            <div className="garage-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '20px' }}>
              {garageCars.map(car => (
                <div key={car.id} className="garage-car-card">
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                      <span className="plate-pill">{car.licensePlate}</span>
                      <button onClick={() => handleDeleteCar(car.id)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#cbd5e1', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700 }}>
                        {t('remove')}
                      </button>
                    </div>
                    <h3 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '0 0 4px 0' }}>{car.make} {car.model}</h3>
                    <p style={{ margin: 0, color: '#94a3b8', fontWeight: 600 }}>
                      {t('exterior')}: {car.color} • {t('pass')}: <span style={{ color: isSubscribed ? '#f59e0b' : '#34d399', fontFamily: 'monospace', fontWeight: 800 }}>{getPassDisplay(car.vipCode)}</span>
                    </p>
                  </div>

                  <div style={{ marginTop: '22px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.12)', display: 'flex', gap: '10px' }}>
                    <button onClick={() => setSelectedPassCar(car)} className="btn-green" style={{ padding: '12px', fontSize: '0.95rem' }}>
                      📲 {t('showQrPass')}
                    </button>
                  </div>
                </div>
              ))}

              {garageCars.length === 0 && (
                <div className="editor-card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '44px 20px' }}>
                  <h3 style={{ marginTop: 0, fontSize: '1.35rem', fontWeight: 800 }}>{t('emptyGarageTitle')}</h3>
                  <p style={{ color: 'var(--text-muted)', maxWidth: '420px', margin: '0 auto 22px auto', fontWeight: 500 }}>
                    {t('emptyGarageDesc')}
                  </p>
                  <button onClick={() => setShowAddCarModal(true)} className="btn-green" style={{ width: 'auto', margin: '0 auto', display: 'inline-flex' }}>{t('addFirstVehicle')}</button>
                </div>
              )}
            </div>
          </>
        )}

        {isAppMode && activeTab === 'live' && (
          <div className="animate-slide-up">
            {renderLiveAndTipCards()}

            {liveBadgeCount === 0 && (
              <div className="editor-card" style={{ textAlign: 'center', padding: '36px 20px' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>⚡</div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 900 }}>{t('noActiveSession')}</h3>
                <p style={{ color: 'var(--text-muted)', margin: '0 0 22px 0', fontSize: '0.92rem', fontWeight: 500 }}>
                  {t('noActiveSessionDesc')}
                </p>
                <form onSubmit={handleManualTrack} style={{ display: 'flex', gap: '8px', maxWidth: '400px', margin: '0 auto' }}>
                  <input
                    type="text"
                    placeholder="ticket_173..."
                    className="vibrant-input"
                    style={{ marginBottom: 0 }}
                    value={manualTicketCode}
                    onChange={(e) => setManualTicketCode(e.target.value)}
                  />
                  <button type="submit" className="btn-blue" style={{ width: 'auto', padding: '0 18px' }}>{t('track')}</button>
                </form>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          isAppMode ? (
            <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {pastTickets.map(tk => {
                const d = tk.timestamps?.parkedAt ? new Date(tk.timestamps.parkedAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '-';
                const venueName = allVenues[tk.venueId]?.name || tk.venueId;
                return (
                  <div key={tk.id} className="mobile-receipt-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <strong style={{ fontSize: '1.05rem', fontWeight: 800 }}>{venueName}</strong>
                      <span className="status-badge status-ready" style={{ fontSize: '0.72rem', padding: '4px 10px' }}>{t('delivered')}</span>
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.95rem' }}>
                      🚘 {tk.vehicle?.make} {tk.vehicle?.model} <span style={{ color: 'var(--text-muted)' }}>({tk.vehicle?.licensePlate})</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--card-border)', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      <span>📅 {d}</span>
                      <span style={{ color: tk.washPaid ? 'var(--accent-blue)' : 'var(--text-muted)' }}>
                        🫧 {tk.washPaid ? `${t('wash')} $${tk.washTransaction?.amount || 25}` : t('noWash')}
                      </span>
                      <span style={{ color: tk.tippedAmount ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                        💸 {tk.tippedAmount ? `${t('tip')} $${tk.tippedAmount}` : t('noTip')}
                      </span>
                    </div>
                  </div>
                );
              })}
              {pastTickets.length === 0 && (
                <div className="editor-card" style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--text-muted)' }}>
                  {t('noPastVisits')}
                </div>
              )}
            </div>
          ) : (
            <div className="animate-slide-up" style={{ overflowX: 'auto' }}>
              <table className="luxury-table">
                <thead>
                  <tr><th>{t('date')}</th><th>{t('venue')}</th><th>{t('vehicle')}</th><th>{t('carWash')}</th><th>{t('valetTip')}</th><th>{t('status')}</th></tr>
                </thead>
                <tbody>
                  {pastTickets.map(tk => {
                    const d = tk.timestamps?.parkedAt ? new Date(tk.timestamps.parkedAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '-';
                    const venueName = allVenues[tk.venueId]?.name || tk.venueId;
                    return (
                      <tr key={tk.id}>
                        <td style={{ fontWeight: 600 }}>{d}</td>
                        <td style={{ fontWeight: 800 }}>{venueName}</td>
                        <td style={{ fontWeight: 700 }}>{tk.vehicle?.make} {tk.vehicle?.model} ({tk.vehicle?.licensePlate})</td>
                        <td style={{ fontWeight: 700, color: tk.washPaid ? 'var(--accent-blue)' : 'var(--text-muted)' }}>
                          {tk.washPaid ? `$${tk.washTransaction?.amount || 25}` : t('noWash')}
                        </td>
                        <td style={{ fontWeight: 700, color: tk.tippedAmount ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                          {tk.tippedAmount ? `$${tk.tippedAmount}.00` : '-'}
                        </td>
                        <td><span className="status-badge status-ready">{t('delivered')}</span></td>
                      </tr>
                    );
                  })}
                  {pastTickets.length === 0 && (
                    <tr><td colSpan="6" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noPastVisits')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        )}

        {isAppMode && activeTab === 'account' && (
          <div className="animate-slide-up">
            <div className="account-menu-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '52px', height: '52px', borderRadius: '16px', background: 'linear-gradient(135deg, #0f172a, #1e293b)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.35rem', flexShrink: 0 }}>
                  {(userProfile?.name || 'V').charAt(0).toUpperCase()}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 900, fontSize: '1.15rem', color: 'var(--text-main)' }}>{userProfile?.name || 'VIP Guest'}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{userProfile?.email}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>{userProfile?.phone || ''}</div>
                </div>
              </div>
            </div>

            <div className="account-menu-card">
              <button type="button" className="account-menu-row" onClick={() => !isSubscribed && setShowVipModal(true)}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>👑 {t('membership')}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    {isSubscribed ? t('blackCardActive') : t('standardFree')}
                  </div>
                </div>
                <span style={{ fontWeight: 800, fontSize: '0.82rem', color: isSubscribed ? '#f59e0b' : 'var(--accent-green)' }}>
                  {isSubscribed ? t('active') : `${t('upgrade')} ${arrow}`}
                </span>
              </button>

              <button type="button" className="account-menu-row" onClick={() => setShowLangModal(true)}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>🌐 {t('language')}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>{currentLanguage.label}</div>
                </div>
                <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--accent-green)' }}>
                  {currentLanguage.short} {arrow}
                </span>
              </button>

              <div className="account-menu-row" style={{ cursor: 'default' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>🎨 {t('appearance')}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>{t('lightMode')}</div>
                </div>
                <span style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-muted)' }}>Next</span>
              </div>
            </div>

            <button onClick={() => signOut(auth)} className="btn-action" style={{ width: '100%', padding: '15px', borderRadius: '14px', fontSize: '0.98rem' }}>
              {t('signOut')}
            </button>
          </div>
        )}
      </div>

      {isAppMode && (
        <AppBottomNav items={appNavItems} activeId={activeTab} onChange={(id) => setActiveTab(id)} />
      )}

      <LanguagePickerModal isOpen={showLangModal} onClose={() => setShowLangModal(false)} />

      {tippingTicket && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in">
            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 8px 0' }}>{t('confirmValetTip')}</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontWeight: 500 }}>
              {tippingTicket.vehicle?.make} ({tippingTicket.vehicle?.licensePlate}): <strong style={{ color: 'var(--accent-green)', fontSize: '1.2rem' }}>${selectedTipAmount}.00</strong>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <button onClick={() => handleCompleteGarageTip('Apple Pay')} className="btn-apple-pay"><ApplePayLogo /></button>
              <button onClick={() => handleCompleteGarageTip('Google Pay')} className="btn-google-pay"><GooglePayLogo /></button>
            </div>
            <button onClick={() => setTippingTicket(null)} className="btn-outline" style={{ width: '100%' }}>{t('cancel')}</button>
          </div>
        </div>
      )}

      {showVipModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in">
            <span style={{ background: '#fef3c7', color: '#b45309', padding: '6px 14px', borderRadius: '999px', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase' }}>Sky Black Card</span>
            <h3 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '12px 0 8px 0' }}>{t('vipMembership')}</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '20px', fontWeight: 500 }}>
              {t('vipPitchDesc')} <strong>$49.00 / mo</strong>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <button onClick={() => handleSubscribeVip('Apple Pay')} className="btn-apple-pay"><ApplePayLogo /></button>
              <button onClick={() => handleSubscribeVip('Google Pay')} className="btn-google-pay"><GooglePayLogo /></button>
            </div>
            <button onClick={() => setShowVipModal(false)} className="btn-outline" style={{ width: '100%' }}>{t('cancel')}</button>
          </div>
        </div>
      )}

      {showAddCarModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in" style={{ textAlign: isRtl ? 'right' : 'left' }}>
            <h3 style={{ marginTop: 0, fontSize: '1.5rem', fontWeight: 800 }}>{t('addVehicleTitle')}</h3>
            <form onSubmit={handleAddCar}>
              <Autocomplete options={availableMakes} value={newCar.make} onChange={(val) => setNewCar({ ...newCar, make: val, model: '' })} placeholder={t('vehicleMake')} isObject={false} />
              <Autocomplete options={availableModels} value={newCar.model} onChange={(val) => setNewCar({ ...newCar, model: val })} placeholder={t('vehicleModel')} isObject={false} />
              <input placeholder={t('exteriorColor')} required className="vibrant-input" style={{ marginBottom: '16px' }} value={newCar.color} onChange={e => setNewCar({ ...newCar, color: e.target.value })} />
              <input placeholder={t('licensePlate')} required className="vibrant-input" style={{ marginBottom: '24px', textTransform: 'uppercase', fontWeight: 800 }} value={newCar.plate} onChange={e => setNewCar({ ...newCar, plate: e.target.value })} />
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>{t('saveToGarage')}</button>
                <button type="button" onClick={() => setShowAddCarModal(false)} className="btn-outline" style={{ flex: 1 }}>{t('cancel')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedPassCar && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in">
            <div style={{ background: '#0f172a', color: 'white', margin: '-32px -32px 24px -32px', padding: '24px' }}>
              <span style={{ color: '#34d399', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.5px', textTransform: 'uppercase' }}>{t('expressPass')}</span>
              <h3 style={{ margin: '6px 0 0 0', fontSize: '1.6rem', fontWeight: 900 }}>{selectedPassCar.make} {selectedPassCar.model}</h3>
              <p style={{ margin: '4px 0 0 0', color: '#94a3b8', fontWeight: 600 }}>{selectedPassCar.licensePlate} • {selectedPassCar.color}</p>
            </div>

            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: '0 0 16px 0', fontWeight: 500 }}>
              {t('expressPassDesc')}
            </p>

            <div style={{ background: '#fff', padding: '16px', borderRadius: '16px', display: 'inline-block', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-md)', marginBottom: '16px' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(getPassDisplay(selectedPassCar.vipCode))}`}
                alt="VIP Car QR"
                style={{ display: 'block' }}
              />
            </div>

            <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '12px', border: '2px dashed #cbd5e1', marginBottom: '24px' }}>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('expressCodePlate')}</span>
              <strong style={{ fontSize: '1.5rem', fontFamily: 'monospace', letterSpacing: '2px', color: 'var(--text-main)' }}>
                {getPassDisplay(selectedPassCar.vipCode)}
              </strong>
            </div>

            <button onClick={() => setSelectedPassCar(null)} className="btn-outline" style={{ width: '100%' }}>{t('done')}</button>
          </div>
        </div>
      )}
    </div>
  );
}