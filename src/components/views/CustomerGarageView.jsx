import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useRef } from 'react';
import {
  Car, Zap, ShieldCheck, FileText, Trash2, AlertTriangle, MapPin, Crown, Bell, QrCode, Droplets, KeyRound, X,
  Building2, UtensilsCrossed, Navigation, ReceiptText, Calendar,
  Banknote, Globe, Moon, LifeBuoy, Sun, Smartphone, Ticket, Map, ArrowLeft, ArrowRight, Radio, User, Plus, Sparkles, Star
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, remove, query, orderByChild, equalTo } from 'firebase/database';
import { deleteUser, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { CAR_DATABASE } from '../../config/valetConfig';
import LocationPermissionBanner from '../common/LocationPermissionBanner';
import {
  triggerPushNotification,
  dispatchNotificationAction,
  getNotificationInbox,
  removeNotificationFromInbox,
  markNotificationInboxRead,
  clearNotificationInbox
} from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import { ApplePayLogo, GooglePayLogo } from '../common/PaymentLogos';
import Autocomplete from '../common/Autocomplete';
import AppBottomNav from '../common/AppBottomNav';
import LanguageSwitcher, { LanguagePickerModal } from '../common/LanguageSwitcher';
import CustomConfirmWidget from '../common/CustomConfirmWidget';
import { useTheme } from '../../context/ThemeContext';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { TapbringWordmark } from '../common/TapbringMark';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import LocalQrCode from '../common/LocalQrCode';
import { doesTicketMatchCar } from '../../utils/plateUtils';
import { generateVipCode } from '../../utils/secureRandom';


export default function CustomerGarageView({ userProfile, uid, onOpenLiveTicket, isAppMode = false, initialTab = 'garage' }) {
  const { t, currentLanguage, isRtl } = useLanguage();
  const { isDark, themeMode, setTheme } = useTheme();
  const paymentsEnabled = BRAND_CONFIG.enableInAppPayments;
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [myTickets, setMyTickets] = useState([]);
  const [allVenues, setAllVenues] = useState({});
  const [venueOccupiedCounts, setVenueOccupiedCounts] = useState({});
  const [nearbyFilter, setNearbyFilter] = useState('hotel');
  const [userCoords, setUserCoords] = useState(null);
  const [directionsVenue, setDirectionsVenue] = useState(null);

  const getDistanceKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const [showAddCarModal, setShowAddCarModal] = useState(false);
  const [selectedPassCar, setSelectedPassCar] = useState(null);
  const [showVipModal, setShowVipModal] = useState(false);
  const [showActiveVipModal, setShowActiveVipModal] = useState(false);
  const [showCancelVipModal, setShowCancelVipModal] = useState(false);
  const [showLangModal, setShowLangModal] = useState(false);
  const [carToDelete, setCarToDelete] = useState(null);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifHistory, setNotifHistory] = useState(() => getNotificationInbox(uid));
  const unreadNotifs = notifHistory.filter((n) => !n.read).length;
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handlePermanentDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    if (activeParkedTickets.length > 0) {
      setDeleteError(t('deleteActiveCarErr'));
      return;
    }
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      setDeleteError(t('errVerifySession'));
      return;
    }
    setDeletingAccount(true);
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, deletePassword);
      await reauthenticateWithCredential(currentUser, cred);
      await remove(ref(db, `users/${uid}`));
      await deleteUser(currentUser);
    } catch (err) {
      if (err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential') {
        setDeleteError(t('errWrongPassword'));
      } else {
        setDeleteError(err?.message || t('errDeleteAccount'));
      }
      setDeletingAccount(false);
    }
  };

  const [tippingTicket, setTippingTicket] = useState(null);
  const [selectedTipAmount, setSelectedTipAmount] = useState(0);
  const [customTipInputs, setCustomTipInputs] = useState({});

  const prevTicketStateRef = useRef({});
  const initialLoadRef = useRef(true);

  const isSubscribed = Boolean(userProfile?.isVipMember);
  const nextRenewalDate = userProfile?.vipSubscription?.nextRenewal
    ? new Date(userProfile.vipSubscription.nextRenewal).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
    : null;

  const getPassDisplay = (code) => {
    const digits = (code || userProfile?.vipCode || '0000').replace(/\D/g, '');
    return isSubscribed ? `VIP-${digits}` : digits;
  };

  const handleSubscribeVip = async (method) => {
    const now = Date.now();
    const subRecord = {
      id: `pay_${now}`,
      plan: BRAND_CONFIG.vipPlanName,
      price: 49,
      method,
      last4: Math.floor(1000 + Math.random() * 9000),
      date: now,
      nextRenewal: now + 30 * 24 * 60 * 60 * 1000,
      autoRenew: true,
      status: 'Done'
    };
    await update(ref(db, `users/${uid}`), {
      isVipMember: true,
      vipSubscription: subRecord,
      [`vipPayments/${subRecord.id}`]: subRecord
    });
    setShowVipModal(false);
    triggerPushNotification(`${BRAND_CONFIG.vipPlanName} Activated`, 'You now have #1 Priority Retrieval and 50% off all car washes.');
  };

  const handleCancelVip = async () => {
    const now = Date.now();
    const cancelLog = {
      id: `pay_${now}`,
      plan: BRAND_CONFIG.vipPlanName,
      price: 0,
      method: userProfile?.vipSubscription?.method || 'Self-Service',
      last4: userProfile?.vipSubscription?.last4 || '----',
      date: now,
      status: 'Canceled'
    };
    await update(ref(db, `users/${uid}`), {
      isVipMember: false,
      'vipSubscription/status': 'Canceled',
      'vipSubscription/autoRenew': false,
      'vipSubscription/canceledAt': now,
      [`vipPayments/${cancelLog.id}`]: cancelLog
    });
    setShowCancelVipModal(false);
    triggerPushNotification('Membership Canceled', `Your ${BRAND_CONFIG.vipPlanName} subscription has been canceled.`);
  };

  const [newCar, setNewCar] = useState({ make: '', model: '', color: '', plate: '' });

  const getCarColorHex = (colorName = '') => {
    const c = String(colorName).toLowerCase();
    if (c.includes('white') || c.includes('pearl')) return '#f8fafc';
    if (c.includes('black') || c.includes('obsidian')) return '#1e293b';
    if (c.includes('silver')) return '#cbd5e1';
    if (c.includes('gray') || c.includes('grey') || c.includes('graphite')) return '#64748b';
    if (c.includes('red') || c.includes('burgundy') || c.includes('maroon')) return '#ef4444';
    if (c.includes('blue') || c.includes('navy')) return '#3b82f6';
    if (c.includes('green') || c.includes('emerald')) return '#10b981';
    if (c.includes('gold') || c.includes('bronze') || c.includes('beige')) return '#eab308';
    if (c.includes('yellow')) return '#facc15';
    if (c.includes('orange')) return '#f97316';
    if (c.includes('brown')) return '#92400e';
    if (c.includes('purple') || c.includes('violet')) return '#8b5cf6';
    return '#34d399';
  };

  const garageCars = userProfile?.garage
    ? Object.entries(userProfile.garage)
        .filter(([, car]) => car && typeof car === 'object')
        .map(([carKey, car]) => ({ ...car, id: car?.id || carKey }))
    : [];
  const myPlates = garageCars.map(c => (c.licensePlate || '').toUpperCase()).filter(Boolean);

  useEffect(() => {
    const unsubVenues = onValue(ref(db, 'venues'), (snap) => {
      if (snap.exists()) {
        const venuesVal = snap.val();
        setAllVenues(venuesVal);
        const list = Object.values(venuesVal);
        const hasHotels = list.some(v => (v.category || v.type || 'hotel').toLowerCase() === 'hotel');
        const hasRestaurants = list.some(v => (v.category || v.type || 'hotel').toLowerCase() === 'restaurant');
        if (!hasHotels && hasRestaurants) {
          setNearbyFilter('restaurant');
        }
      }
    });

    const unsubStats = onValue(ref(db, 'venueStats'), (snap) => {
      if (snap.exists()) {
        const stats = snap.val();
        const occupiedMap = {};
        Object.keys(stats).forEach((vId) => {
          occupiedMap[vId] = Number(stats[vId]?.occupiedCount) || 0;
        });
        setVenueOccupiedCounts(occupiedMap);
      } else {
        setVenueOccupiedCounts({});
      }
    });

    const myTicketsQuery = query(ref(db, 'tickets'), orderByChild('customerId'), equalTo(uid));
    const unsubTickets = onValue(myTicketsQuery, (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        const matched = Object.keys(data).map(k => ({ id: k, ...data[k] }));

        matched.forEach(tk => {
          const prev = prevTicketStateRef.current[tk.id];
          const carLabel = `${tk.vehicle?.make || 'Vehicle'} (${tk.vehicle?.licensePlate || ''})`;

          if (!initialLoadRef.current) {
            if (!prev && tk.status === 'parked') {
              triggerPushNotification('Vehicle Safely Parked', `${carLabel} is secured in Spot ${tk.parkingSpot}.`, { ticketId: tk.id });
            } else if (prev) {
              if (prev.washStatus !== tk.washStatus) {
                if (tk.washStatus === 'queued') triggerPushNotification('Car Wash Queued', `${carLabel} has been added to the wash bay queue.`, { ticketId: tk.id });
                if (tk.washStatus === 'washing') triggerPushNotification('Washing Now', `The detail team has started washing your ${carLabel}.`, { ticketId: tk.id });
                if (tk.washStatus === 'completed') triggerPushNotification('Car Wash Complete', `Your ${carLabel} is spotless and shining.`, { ticketId: tk.id });
              }
              if (prev.evStatus !== tk.evStatus) {
                if (tk.evStatus === 'queued') triggerPushNotification('EV Charge Queued', `${carLabel} has been queued for EV charging.`, { ticketId: tk.id });
                if (tk.evStatus === 'charging') triggerPushNotification('Charging Now', `Your ${carLabel} is currently charging.`, { ticketId: tk.id });
                if (tk.evStatus === 'completed') triggerPushNotification('EV Charge Complete', `Your ${carLabel} is charged and ready.`, { ticketId: tk.id });
              }
              if (prev.status !== tk.status) {
                if (tk.status === 'requested') triggerPushNotification('Request Received', `Valet team is preparing your ${carLabel}.`, { ticketId: tk.id });
                if (tk.status === 'incoming') triggerPushNotification('Car On The Way', `Your valet is bringing ${carLabel} to ${tk.returnLocation || 'the entrance'}.`, { ticketId: tk.id });
                if (tk.status === 'ready') triggerPushNotification('Car Ready at Door', `Your ${carLabel} is waiting at ${tk.returnLocation || 'the entrance'}.`, { ticketId: tk.id });
                if (tk.status === 'retrieved') triggerPushNotification(t('vehicleDelivered'), paymentsEnabled ? 'Hope you enjoyed your visit! You can now tip your valet from your garage.' : t('vehicleDeliveredNoTip'), { ticketId: tk.id });
              }
            }
          }
          prevTicketStateRef.current[tk.id] = { status: tk.status, washStatus: tk.washStatus, evStatus: tk.evStatus };
        });
        initialLoadRef.current = false;

        setMyTickets(matched.sort((a, b) => ((b.timestamps && b.timestamps.parkedAt) || 0) - ((a.timestamps && a.timestamps.parkedAt) || 0)));
      } else {
        setMyTickets([]);
      }
    });

    return () => { unsubVenues(); unsubStats(); unsubTickets(); };
  }, [uid]);

  useEffect(() => {
    const syncInbox = () => setNotifHistory(getNotificationInbox(uid));
    syncInbox();
    window.addEventListener('tapbring-inbox-updated', syncInbox);
    window.addEventListener('storage', syncInbox);
    const pruneTimer = setInterval(syncInbox, 60000);
    return () => {
      window.removeEventListener('tapbring-inbox-updated', syncInbox);
      window.removeEventListener('storage', syncInbox);
      clearInterval(pruneTimer);
    };
  }, [uid]);

  const handleAddCar = async (e) => {
    e.preventDefault();
    if (!newCar.make || !newCar.plate) return;
    const carId = `car_${Date.now()}`;
    const carCode = generateVipCode();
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
    triggerPushNotification('Tip Sent — Thank You', `Your $${selectedTipAmount}.00 gratuity was sent to your valet.`);
    setTippingTicket(null);
    setSelectedTipAmount(0);
  };

  const handleDismissTip = async (ticketId) => {
    await update(ref(db, `tickets/${ticketId}`), { tipSkipped: true });
  };

  const activeParkedTickets = myTickets.filter(tk => tk.status !== 'retrieved');
  const activeVenueNames = [...new Set(
    activeParkedTickets
      .map((tk) => allVenues[tk.venueId]?.name || tk.venueId)
      .filter(Boolean)
  )];
  const activeVenueName =
    activeVenueNames.length === 0
      ? null
      : activeVenueNames.length === 1
        ? activeVenueNames[0]
        : `${activeVenueNames[0]} +${activeVenueNames.length - 1}`;
  const awaitingTipTickets = paymentsEnabled
    ? myTickets.filter(tk => tk.status === 'retrieved' && !tk.tippedAmount && !tk.tipSkipped)
    : [];
  const pastTickets = myTickets.filter(tk => tk.status === 'retrieved');
  const availableMakes = Object.keys(CAR_DATABASE);
  const availableModels = CAR_DATABASE[newCar.make] || [];
  const liveBadgeCount = activeParkedTickets.length + awaitingTipTickets.length;
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const appNavItems = [
    { id: 'garage', label: t('navGarage') },
    { id: 'live', label: t('navLive'), badge: liveBadgeCount > 0 ? liveBadgeCount : null },
    { id: 'nearby', label: t('navNearby') }
  ];

  const renderLiveAndTipCards = () => (
    <>
      {activeParkedTickets.length > 0 && (
        <div style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {activeParkedTickets.map(activeT => {
            const venueName = allVenues[activeT.venueId]?.name || 'Partner Venue';
            return (
              <div key={activeT.id} className="animate-scale-in" style={{ background: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)', color: 'white', borderRadius: '20px', padding: '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', boxShadow: 'var(--shadow-btn)' }}>
                {activeT.damagePhotos?.front && (
                  <ArrivalPhotoImage
                    src={activeT.damagePhotos.front}
                    ticket={activeT}
                    alt="Parked vehicle"
                    variant="thumb"
                    surface="dark"
                    onClick={() => onOpenLiveTicket(activeT.id)}
                    style={{
                      width: '74px',
                      height: '74px',
                      borderRadius: '14px',
                      objectFit: 'cover',
                      border: '2px solid rgba(255,255,255,0.35)',
                      flexShrink: 0,
                      cursor: 'pointer'
                    }}
                    fallbackStyle={{
                      width: '74px',
                      height: '74px',
                      borderRadius: '14px',
                      border: '2px solid rgba(255,255,255,0.28)',
                      flexShrink: 0
                    }}
                  />
                )}
                <div style={{ flex: '1 1 260px', minWidth: 'min(100%, 260px)' }}>
                  <span
                    className="inline-icon-row"
                    style={{
                      maxWidth: '100%',
                      boxSizing: 'border-box',
                      background: 'rgba(255,255,255,0.2)',
                      padding: '6px 12px',
                      borderRadius: '12px',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      lineHeight: 1.35
                    }}
                  >
                    <Radio size={13} strokeWidth={2.5} />
                    <span>{t('liveParkedVehicle')} • {venueName}</span>
                  </span>
                  <h3 style={{ margin: '10px 0 4px 0', fontSize: '1.45rem', fontWeight: 900, overflowWrap: 'anywhere' }}>
                    {activeT.vehicle?.make} {activeT.vehicle?.model} ({activeT.vehicle?.licensePlate})
                  </h3>
                  <p style={{ margin: 0, opacity: 0.92, fontWeight: 600, fontSize: '0.92rem', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                    <span>{t('status')}: <strong style={{ textTransform: 'uppercase' }}>{activeT.status}</strong></span>
                    {activeT.parkingSpot && <span>• {t('spot')} {activeT.parkingSpot}</span>}
                    {activeT.wantsWash && (
                      <span className="inline-icon-row">
                        • <Droplets size={14} /> {t('wash')}: {activeT.washStatus}
                      </span>
                    )}
                    {activeT.wantsEvCharge && (
                      <span className="inline-icon-row">
                        • <Zap size={14} /> EV: {activeT.evStatus}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => onOpenLiveTicket(activeT.id)}
                  className="btn-outline"
                  style={{
                    width: isAppMode ? '100%' : 'auto',
                    maxWidth: '100%',
                    flex: isAppMode ? '1 1 100%' : '0 1 auto',
                    boxSizing: 'border-box',
                    whiteSpace: 'normal',
                    background: 'white',
                    color: '#065f46',
                    border: 'none',
                    padding: '13px 22px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <span>{t('openLiveControls')}</span>
                  <ArrowIcon size={16} strokeWidth={2.4} />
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
                      <KeyRound size={13} strokeWidth={2.4} />
                      <span>{t('delivered')} • {venueName}</span>
                    </span>
                    <h3 style={{ margin: '4px 0', fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-main)' }}>
                      {t('leaveTip')} ({doneT.vehicle?.make} {doneT.vehicle?.licensePlate})
                    </h3>
                  </div>
                  <button onClick={() => handleDismissTip(doneT.id)} className="btn-outline" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <span>{t('skip')}</span>
                    <X size={14} strokeWidth={2.4} />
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexWrap: 'nowrap' }}>
                  <TapbringWordmark size={30} dark={isDark} />
                  {activeVenueName && (
                    <span
                      className="inline-icon-row"
                      style={{
                        color: 'var(--accent-green)',
                        fontWeight: 800,
                        fontSize: '0.68rem',
                        letterSpacing: '0.5px',
                        textTransform: 'uppercase',
                        minWidth: 0,
                        overflow: 'hidden'
                      }}
                    >
                      <MapPin size={11} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {activeVenueName}
                      </span>
                    </span>
                  )}
                  {isSubscribed && (
                    <button
                      type="button"
                      onClick={() => setShowActiveVipModal(true)}
                      aria-label={t('activeBlackCard')}
                      className="inline-icon-row"
                      style={{
                        background: 'rgba(245, 158, 11, 0.14)',
                        border: '2px solid rgba(245, 158, 11, 0.42)',
                        color: '#f59e0b',
                        padding: activeVenueName ? '3px 7px' : '2px 8px',
                        borderRadius: '999px',
                        fontWeight: 500,
                        fontSize: '0.79rem',
                        letterSpacing: '1.0px',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        cursor: 'pointer',
                        fontFamily: 'var(--font-ui)'
                      }}
                    >
                      <Crown size={20} strokeWidth={1.4} />
                      {!activeVenueName && <span>VIP BLACK CARD</span>}
                    </button>
                  )}
                </div>
                <h1 className="heading-dashboard" style={{ fontSize: '1.3rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeTab === 'garage' && t('hiUser', { name: userProfile?.name?.split(' ')[0] || 'VIP' })}
                  {activeTab === 'live' && t('liveValet')}
                  {activeTab === 'history' && t('visitHistory')}
                  {activeTab === 'account' && t('accountSettings')}
                  {activeTab === 'nearby' && t('nearbyValetSpots')}
                </h1>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <button
                type="button"
                className="glass-icon-btn"
                aria-label="Notifications"
                onClick={() => { setShowNotifModal(true); markNotificationInboxRead(uid); }}
              >
                <Bell size={20} strokeWidth={2.1} />
                {unreadNotifs > 0 && <span className="glass-notif-dot" />}
              </button>

              <button
                type="button"
                className={`glass-icon-btn ${activeTab === 'account' ? 'active' : ''}`}
                aria-label="Account & Settings"
                onClick={() => setActiveTab(activeTab === 'account' ? 'garage' : 'account')}
              >
                {(userProfile?.name || 'V').charAt(0).toUpperCase()}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
            <div>
              <span className="inline-icon-row" style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.5px', textTransform: 'uppercase' }}>
                {activeVenueName && (
                  <>
                    <MapPin size={13} strokeWidth={2.4} />
                    <span>{activeVenueName} •</span>
                  </>
                )}
                {isSubscribed ? (
                  <button
                    type="button"
                    onClick={() => setShowActiveVipModal(true)}
                    className="inline-icon-row"
                    style={{
                      background: 'rgba(245, 158, 11, 0.14)',
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      color: '#f59e0b',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      fontWeight: 800,
                      fontSize: '0.72rem',
                      letterSpacing: '1px',
                      textTransform: 'uppercase',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-ui)'
                    }}
                  >
                    <Crown size={13} strokeWidth={2.5} />
                    <span>{t('vipMemberGarage')}</span>
                  </button>
                ) : (
                  <span>{t('memberGarage')}</span>
                )}
              </span>
              <h1 className="heading-dashboard">{t('welcomeUser', { name: userProfile?.name || 'VIP' })}</h1>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'space-between', flex: '1 1 280px', flexWrap: 'wrap' }}>
              <button onClick={() => setShowAddCarModal(true)} className="btn-green" style={{ width: 'auto', padding: '12px 24px' }}>{t('addVehicle')}</button>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginInlineStart: 'auto' }}>
                <LanguageSwitcher />
                <button
                  type="button"
                  className="glass-icon-btn"
                  aria-label="Notifications"
                  title={t('notifications')}
                  onClick={() => { setShowNotifModal(true); markNotificationInboxRead(uid); }}
                >
                  <Bell size={20} strokeWidth={2.1} />
                  {unreadNotifs > 0 && <span className="glass-notif-dot" />}
                </button>
                <button
                  type="button"
                  className={`glass-icon-btn ${activeTab === 'account' ? 'active' : ''}`}
                  aria-label="Account & Settings"
                  title={t('accountSettings')}
                  onClick={() => setActiveTab(activeTab === 'account' ? 'garage' : 'account')}
                >
                  <User size={20} strokeWidth={2.2} />
                </button>
              </div>
            </div>
          </div>
        )}

        {!isAppMode && (
          <>
            {renderLiveAndTipCards()}
            <div className="segmented-tabs">
              <button onClick={() => setActiveTab('garage')} className={`segmented-tab-btn ${activeTab === 'garage' ? 'active' : ''}`}>
                <Car size={16} strokeWidth={2.2} />
                <span>{t('fleet')} ({garageCars.length})</span>
              </button>
              <button onClick={() => setActiveTab('history')} className={`segmented-tab-btn ${activeTab === 'history' ? 'active' : ''}`}>
                <ReceiptText size={16} strokeWidth={2.2} />
                <span>{t('navHistory')} ({pastTickets.length})</span>
              </button>
            </div>
          </>
        )}

        {isAppMode && activeTab === 'garage' && liveBadgeCount > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            style={{
              width: '100%', marginBottom: '18px', padding: '14px 16px', borderRadius: '16px', border: 'none',
              background: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)', color: '#fff',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', cursor: 'pointer',
              fontFamily: 'var(--font-ui)', fontWeight: 800, fontSize: '0.9rem', boxShadow: 'var(--shadow-btn)'
            }}
          >
            <span className="inline-icon-row" style={{ overflow: 'hidden', minWidth: 0 }}>
              {activeParkedTickets.length > 0 ? <Radio size={15} strokeWidth={2.5} /> : <KeyRound size={15} strokeWidth={2.5} />}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeParkedTickets.length > 0
                  ? `${activeParkedTickets[0].vehicle?.make || ''} ${activeParkedTickets[0].vehicle?.model || ''} • ${activeParkedTickets[0].status.toUpperCase()}${activeParkedTickets.length > 1 ? ` (+${activeParkedTickets.length - 1})` : ''}`
                  : t('leaveTip')}
              </span>
            </span>
            <span className="inline-icon-row" style={{ flexShrink: 0 }}>
              <span>{t('open')}</span>
              <ArrowIcon size={15} strokeWidth={2.4} />
            </span>
          </button>
        )}

        {activeTab === 'garage' && (
          <>
            {paymentsEnabled && !isSubscribed && (
              <div style={{
                background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
                border: '1px solid #4338ca',
                color: 'white', borderRadius: '20px', padding: '22px 24px', marginBottom: '22px',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', boxShadow: 'var(--shadow-lg)'
              }}>
                <div>
                  <span className="inline-icon-row" style={{ background: 'rgba(255,255,255,0.15)', color: '#fff', padding: '4px 12px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '1px' }}>
                    <Zap size={13} strokeWidth={2.5} />
                    <span>{t('upgradeAvailable')}</span>
                  </span>
                  <h3 style={{ margin: '10px 0 4px 0', fontSize: '1.35rem', fontWeight: 900 }}>
                    {t('vipPitchTitle')}
                  </h3>
                  <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.9rem', fontWeight: 500 }}>
                    {t('vipPitchDesc')}
                  </p>
                </div>
                <button onClick={() => setShowVipModal(true)} className="btn-green" style={{ width: isAppMode ? '100%' : 'auto', background: '#f59e0b', color: '#0f172a', padding: '13px 22px', fontWeight: 900 }}>
                  <Crown size={17} strokeWidth={2.4} />
                  <span>{t('upgradeNow')}</span>
                </button>
              </div>
            )}

            {/* CONCIERGE DIGITAL WALLET HERO */}
            <div className={`garage-hero-wallet animate-scale-in ${isSubscribed ? 'vip-wallet' : ''}`}>
              <div className="garage-hero-glow" />
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span
                    className="inline-icon-row"
                    style={{
                      background: isSubscribed ? 'rgba(245, 158, 11, 0.18)' : 'rgba(16, 185, 129, 0.18)',
                      border: `1px solid ${isSubscribed ? 'rgba(245, 158, 11, 0.5)' : 'rgba(52, 211, 153, 0.45)'}`,
                      color: isSubscribed ? '#fbbf24' : '#34d399',
                      padding: '5px 12px',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                      fontWeight: 900,
                      letterSpacing: '0.9px',
                      textTransform: 'uppercase'
                    }}
                  >
                    {isSubscribed ? <Crown size={13} strokeWidth={2.5} /> : <Sparkles size={13} strokeWidth={2.5} />}
                    <span>{isSubscribed ? t('activeBlackCard') : t('expressPass')}</span>
                  </span>
                </div>

                <div className="garage-wallet-stats">
                  <div className="garage-wallet-stat">
                    <div className="garage-wallet-stat-val">{garageCars.length}</div>
                    <div className="garage-wallet-stat-lbl">{t('fleet')}</div>
                  </div>
                  <div className="garage-wallet-stat">
                    <div className="garage-wallet-stat-val" style={{ color: activeParkedTickets.length > 0 ? '#34d399' : '#ffffff' }}>
                      {activeParkedTickets.length}
                    </div>
                    <div className="garage-wallet-stat-lbl">{t('navLive')}</div>
                  </div>
                  <div
                    className="garage-wallet-stat"
                    onClick={() => setActiveTab('history')}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="garage-wallet-stat-val">{pastTickets.length}</div>
                    <div className="garage-wallet-stat-lbl">{t('navHistory')}</div>
                  </div>
                </div>

                <div className="garage-wallet-actions">
                  {garageCars.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedPassCar(garageCars[0])}
                      className="btn-green"
                      style={{ flex: '2 1 180px', padding: '12px 16px', fontSize: '0.92rem' }}
                    >
                      <QrCode size={18} strokeWidth={2.3} />
                      <span>{t('showQrPass')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddCarModal(true)}
                    style={{
                      flex: '1 1 130px',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: '1.5px solid rgba(255, 255, 255, 0.2)',
                      background: 'rgba(255, 255, 255, 0.08)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-ui)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <Plus size={17} strokeWidth={2.5} />
                    <span>{t('addVehicleTitle')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* UPGRADED LUXURY FLEET CARDS */}
            <div className="garage-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '18px' }}>
              {garageCars.map(car => {
                const isThisCarParked = activeParkedTickets.some((tk) =>
                  doesTicketMatchCar(tk, { ...car, customerId: uid })
                );
                return (
                  <div key={car.id} className="garage-car-card-pro">
                    <Car size={118} strokeWidth={1.2} className="garage-car-watermark" />
                    <div style={{ position: 'relative', zIndex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
                        <span className="plate-pill-pro" dir="ltr">
                          <span className="plate-pill-stripe" />
                          <span className="plate-pill-text">{car.licensePlate}</span>
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {isThisCarParked && (
                            <span
                              className="inline-icon-row"
                              style={{
                                background: 'rgba(16, 185, 129, 0.2)',
                                border: '1px solid rgba(52, 211, 153, 0.45)',
                                color: '#34d399',
                                padding: '4px 9px',
                                borderRadius: '999px',
                                fontSize: '0.68rem',
                                fontWeight: 900,
                                textTransform: 'uppercase'
                              }}
                            >
                              <Radio size={11} strokeWidth={2.6} />
                              <span>{t('navLive')}</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setCarToDelete(car)}
                            aria-label={t('remove')}
                            title={t('remove')}
                            style={{
                              background: 'rgba(255, 255, 255, 0.08)',
                              border: '1px solid rgba(255, 255, 255, 0.12)',
                              color: '#cbd5e1',
                              borderRadius: '10px',
                              width: '34px',
                              height: '34px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={15} strokeWidth={2.2} />
                          </button>
                        </div>
                      </div>

                      <h3 style={{ fontSize: '1.55rem', fontWeight: 900, margin: '0 0 8px 0', letterSpacing: '-0.3px' }}>
                        {car.make} {car.model}
                      </h3>

                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '0.84rem', color: '#94a3b8', fontWeight: 600 }}>
                        <span className="inline-icon-row">
                          <span className="car-color-dot" style={{ background: getCarColorHex(car.color) }} />
                          <span>{car.color}</span>
                        </span>
                        <span style={{ opacity: 0.4 }}>•</span>
                        <span
                          style={{
                            color: isSubscribed ? '#fbbf24' : '#34d399',
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            background: 'rgba(255, 255, 255, 0.07)',
                            padding: '2px 8px',
                            borderRadius: '6px'
                          }}
                        >
                          {getPassDisplay(car.vipCode)}
                        </span>
                      </div>
                    </div>

                    <div style={{ position: 'relative', zIndex: 1, marginTop: '20px', paddingTop: '14px', borderTop: '1px solid rgba(255, 255, 255, 0.1)', display: 'flex', gap: '10px' }}>
                      <button onClick={() => setSelectedPassCar(car)} className="btn-green" style={{ padding: '12px', fontSize: '0.94rem' }}>
                        <QrCode size={18} strokeWidth={2.3} />
                        <span>{t('showQrPass')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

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
                <div style={{ width: '64px', height: '64px', borderRadius: '20px', background: 'rgba(16, 185, 129, 0.12)', color: 'var(--accent-green)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '14px' }}>
                  <QrCode size={30} strokeWidth={2} />
                </div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 900 }}>{t('noActiveSession')}</h3>
                <p style={{ color: 'var(--text-muted)', margin: '0 auto 22px auto', maxWidth: '380px', fontSize: '0.92rem', lineHeight: 1.5, fontWeight: 500 }}>
                  {t('noActiveSessionDesc')}
                </p>
                {garageCars.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSelectedPassCar(garageCars[0])}
                    className="btn-green"
                    style={{ width: 'auto', minHeight: '46px', paddingInline: '22px', margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                  >
                    <QrCode size={18} strokeWidth={2.2} />
                    <span>{t('showQrPass')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setActiveTab('garage'); setShowAddCarModal(true); }}
                    className="btn-green"
                    style={{ width: 'auto', minHeight: '46px', paddingInline: '22px', margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                  >
                    <Plus size={18} strokeWidth={2.4} />
                    <span>{t('addFirstVehicle')}</span>
                  </button>
                )}
                <p style={{ color: 'var(--text-muted)', margin: '14px auto 0 auto', maxWidth: '380px', fontSize: '0.8rem', lineHeight: 1.45, fontWeight: 500 }}>
                  {t('expressPassLiveHint')}
                </p>
              </div>
            )}
          </div>
        )}

        {isAppMode && activeTab === 'nearby' && (() => {
          const filteredVenues = Object.entries(allVenues)
            .filter(([, venue]) => (venue.category || venue.type || 'hotel').toLowerCase() === nearbyFilter)
            .map(([vId, venue]) => {
              const distKm =
                userCoords && typeof venue.lat === 'number' && typeof venue.lng === 'number'
                  ? getDistanceKm(userCoords.lat, userCoords.lng, venue.lat, venue.lng)
                  : null;
              return { vId, venue, distKm };
            })
            .sort((a, b) => (a.distKm ?? Infinity) - (b.distKm ?? Infinity));

          return (
            <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <LocationPermissionBanner active={activeTab === 'nearby'} onCoords={setUserCoords} />
              <div className="segmented-tabs" style={{ marginBottom: '4px' }}>
                <button
                  type="button"
                  onClick={() => setNearbyFilter('hotel')}
                  className={`segmented-tab-btn ${nearbyFilter === 'hotel' ? 'active' : ''}`}
                >
                  <Building2 size={15} strokeWidth={2.2} />
                  <span>{t('hotels')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNearbyFilter('restaurant')}
                  className={`segmented-tab-btn ${nearbyFilter === 'restaurant' ? 'active' : ''}`}
                >
                  <UtensilsCrossed size={15} strokeWidth={2.2} />
                  <span>{t('restaurants')}</span>
                </button>
              </div>

              {filteredVenues.map(({ vId, venue, distKm }) => {
                const totalSpots = Array.isArray(venue.parkingMap)
                  ? venue.parkingMap.reduce((sum, z) => sum + (Array.isArray(z.spots) ? z.spots.length : 0), 0)
                  : 24;
                const occupied = venueOccupiedCounts[vId] || 0;
                const available = Math.max(0, totalSpots - occupied);
                const isLow = available > 0 && available <= 4;
                const isFull = available === 0;
                const badgeColor = isFull ? 'var(--danger-red)' : isLow ? 'var(--warning-yellow)' : 'var(--accent-green)';

                return (
                  <div key={vId} className="mobile-receipt-card" style={{ gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div>
                        <strong style={{ fontSize: '1.1rem', fontWeight: 900, display: 'block' }}>
                          {venue.name || vId}
                        </strong>
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                          {distKm !== null && (
                            <span className="inline-icon-row">
                              <MapPin size={13} />
                              {distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`} {t('away')} •
                            </span>
                          )}
                          <span className="inline-icon-row">
                            {venue.settings?.carWashEnabled ? (
                              <><Droplets size={13} color="var(--accent-blue)" /> {t('luxuryWashBay')}</>
                            ) : (
                              <><Car size={13} color="var(--accent-green)" /> {t('expressQrValet')}</>
                            )}
                          </span>
                        </span>
                        {venue.location &&
                          !venue.location.startsWith('http') &&
                          !/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(venue.location.trim()) && (
                            <span className="inline-icon-row" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                              <MapPin size={12} />
                              <span>{venue.location}</span>
                            </span>
                          )}
                      </div>
                      <span
                        style={{
                          padding: '5px 11px',
                          borderRadius: '999px',
                          fontSize: '0.76rem',
                          fontWeight: 900,
                          background: `${badgeColor}20`,
                          color: badgeColor,
                          border: `1px solid ${badgeColor}55`,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {isFull ? t('full') : t('spotsOpen', { open: available, total: totalSpots })}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDirectionsVenue(venue)}
                      className="btn-green"
                      style={{ width: '100%', padding: '11px 14px', fontSize: '0.9rem' }}
                    >
                      <Navigation size={16} strokeWidth={2.2} />
                      <span>{t('directions')}</span>
                    </button>
                  </div>
                );
              })}

              {filteredVenues.length === 0 && (
                <div className="editor-card" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                  {nearbyFilter === 'hotel' ? t('noPartnerHotels') : t('noPartnerRestaurants')}
                </div>
              )}
            </div>
          );
        })()}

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
                      {tk.valetRating ? (
                        <span className="inline-icon-row" style={{ fontSize: '0.78rem', fontWeight: 900, color: '#f59e0b' }}>
                          <Star size={14} fill="#f59e0b" color="#f59e0b" />
                          <span>{tk.valetRating.stars}.0</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenLiveTicket(tk.id)}
                          style={{
                            background: 'rgba(245, 158, 11, 0.14)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: '#d97706',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            fontFamily: 'var(--font-ui)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Star size={12} />
                          <span>{t('rateValetBtn')}</span>
                        </button>
                      )}
                    </div>
                    <div className="inline-icon-row" style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.95rem' }}>
                      <Car size={15} color="var(--accent-green)" />
                      <span>{tk.vehicle?.make} {tk.vehicle?.model} <span style={{ color: 'var(--text-muted)' }}>({tk.vehicle?.licensePlate})</span></span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--card-border)', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      <span className="inline-icon-row"><Calendar size={14} /> {d}</span>
                      <span className="inline-icon-row" style={{ color: (tk.washPaid || tk.wantsWash) ? 'var(--accent-blue)' : 'var(--text-muted)' }}>
                        <Droplets size={14} /> {tk.washPaid ? `${t('wash')} $${tk.washTransaction?.amount || 25}` : tk.wantsWash ? `${t('wash')} • ${t('payAtVenueTag')}` : t('noWash')}
                      </span>
                      <span className="inline-icon-row" style={{ color: (tk.evPaid || tk.wantsEvCharge) ? '#d97706' : 'var(--text-muted)' }}>
                        <Zap size={14} /> {tk.evPaid ? `${t('evChargeShort')} $${tk.evTransaction?.amount || 20}` : tk.wantsEvCharge ? `${t('evChargeShort')} • ${t('payAtVenueTag')}` : t('noEvCharge')}
                      </span>
                      {paymentsEnabled && (
                        <span className="inline-icon-row" style={{ color: tk.tippedAmount ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                          <Banknote size={14} /> {tk.tippedAmount ? `${t('tip')} $${tk.tippedAmount}` : t('noTip')}
                        </span>
                      )}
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
                  <tr>
                    <th>{t('date')}</th>
                    <th>{t('venue')}</th>
                    <th>{t('vehicle')}</th>
                    <th>{t('carWash')}</th>
                    <th>{t('evChargingCol')}</th>
                    {paymentsEnabled && <th>{t('valetTip')}</th>}
                    <th>{t('status')}</th>
                  </tr>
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
                        <td style={{ fontWeight: 700, color: (tk.washPaid || tk.wantsWash) ? 'var(--accent-blue)' : 'var(--text-muted)' }}>
                          {tk.washPaid ? `$${tk.washTransaction?.amount || 25}` : tk.wantsWash ? t('payAtVenueTag') : t('noWash')}
                        </td>
                        <td style={{ fontWeight: 700, color: (tk.evPaid || tk.wantsEvCharge) ? '#d97706' : 'var(--text-muted)' }}>
                          {tk.evPaid ? `$${tk.evTransaction?.amount || 20}` : tk.wantsEvCharge ? t('payAtVenueTag') : t('noEvCharge')}
                        </td>
                        {paymentsEnabled && (
                          <td style={{ fontWeight: 700, color: tk.tippedAmount ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                            {tk.tippedAmount ? `$${tk.tippedAmount}.00` : '-'}
                          </td>
                        )}
                        <td><span className="status-badge status-ready">{t('delivered')}</span></td>
                      </tr>
                    );
                  })}
                  {pastTickets.length === 0 && (
                    <tr><td colSpan={paymentsEnabled ? 7 : 6} style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noPastVisits')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === 'account' && (
          <div className="animate-slide-up" style={{ maxWidth: isAppMode ? '100%' : '620px', margin: isAppMode ? 0 : '0 auto' }}>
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
              {isSubscribed ? (
                <div
                  className="account-menu-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', gap: '12px', cursor: 'default' }}
                >
                  <div>
                    <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                      <Crown size={17} strokeWidth={2.2} color="#f59e0b" />
                      <span>{t('membership')} • {BRAND_CONFIG.vipPlanName}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>
                      {paymentsEnabled
                        ? `$49/mo ${nextRenewalDate ? `• ${t('renewsOn', { date: nextRenewalDate })}` : `• ${t('active')}`}`
                        : t('vipComplimentaryStatus')}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: '14px',
                      background: isDark ? 'rgba(245, 158, 11, 0.08)' : 'rgba(245, 158, 11, 0.1)',
                      border: '1px solid rgba(245, 158, 11, 0.32)'
                    }}
                  >
                    <div
                      className="inline-icon-row"
                      style={{
                        color: isDark ? '#fbbf24' : '#b45309',
                        fontSize: '0.68rem',
                        fontWeight: 900,
                        letterSpacing: '0.8px',
                        textTransform: 'uppercase',
                        marginBottom: '4px'
                      }}
                    >
                      <Crown size={12} strokeWidth={2.5} />
                      <span>{t('activeBlackCard')}</span>
                    </div>
                    <div style={{ fontWeight: 900, fontSize: '0.95rem', color: 'var(--text-main)', lineHeight: 1.3 }}>
                      {t('vipUnlockedTitle')}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '3px', lineHeight: 1.4 }}>
                      {t('vipUnlockedDesc')}
                    </div>
                  </div>

                  {paymentsEnabled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelVipModal(true)}
                      className="btn-outline"
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        fontSize: '0.84rem',
                        borderColor: 'rgba(239, 68, 68, 0.45)',
                        color: 'var(--danger-red)',
                        background: 'transparent',
                        boxShadow: 'none'
                      }}
                    >
                      {t('cancelMembership')}
                    </button>
                  )}
                </div>
              ) : paymentsEnabled ? (
                <button type="button" className="account-menu-row" onClick={() => setShowVipModal(true)}>
                  <div>
                    <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                      <Crown size={17} strokeWidth={2.2} color="#f59e0b" />
                      <span>{t('membership')}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>
                      {t('standardFree')}
                    </div>
                  </div>
                  <span className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--accent-green)' }}>
                    {t('upgrade')} <ArrowIcon size={14} />
                  </span>
                </button>
              ) : null}

              <button type="button" className="account-menu-row" onClick={() => setShowLangModal(true)}>
                <div>
                  <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                    <Globe size={17} strokeWidth={2.2} color="var(--accent-blue)" />
                    <span>{t('language')}</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>{currentLanguage.label}</div>
                </div>
                <span className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--accent-green)' }}>
                  {currentLanguage.short} <ArrowIcon size={14} />
                </span>
              </button>

              {isAppMode && (
                <div
                  className="account-menu-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', gap: '12px', cursor: 'default' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                        {themeMode === 'system' ? (
                          <Smartphone size={17} strokeWidth={2.2} color="var(--accent-green)" />
                        ) : isDark ? (
                          <Moon size={17} strokeWidth={2.2} color="#818cf8" />
                        ) : (
                          <Sun size={17} strokeWidth={2.2} color="#f59e0b" />
                        )}
                        <span>{t('appearance')}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>
                        {themeMode === 'system'
                          ? `${t('themeSystem')} (${isDark ? t('themeDark') : t('themeLight')})`
                          : themeMode === 'dark'
                            ? t('darkMode')
                            : t('lightMode')}
                      </div>
                    </div>
                  </div>

                  <div className="segmented-tabs" style={{ marginBottom: 0 }}>
                    {[
                      { id: 'system', label: t('themeSystem'), icon: Smartphone },
                      { id: 'light', label: t('themeLight'), icon: Sun },
                      { id: 'dark', label: t('themeDark'), icon: Moon }
                    ].map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTheme(id)}
                        className={`segmented-tab-btn ${themeMode === id ? 'active' : ''}`}
                        style={{ padding: '9px 6px', fontSize: '0.82rem' }}
                      >
                        <Icon size={14} strokeWidth={2.2} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

             {(
                <>
                  <a
                    href={isAppMode ? 'https://tapbring.com/privacy' : '/privacy'}
                    target="_blank"
                    rel="noreferrer"
                    className="account-menu-row"
                    style={{ textDecoration: 'none' }}
                  >
                    <div>
                      <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                        <ShieldCheck size={17} strokeWidth={2.2} color="var(--accent-green)" />
                        <span>{t('privacyPolicy')}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>{t('privacyDesc')}</div>
                    </div>
                    <ArrowIcon size={15} color="var(--text-muted)" />
                  </a>

                  <a
                    href={isAppMode ? 'https://tapbring.com/terms' : '/terms'}
                    target="_blank"
                    rel="noreferrer"
                    className="account-menu-row"
                    style={{ textDecoration: 'none' }}
                  >
                    <div>
                      <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                        <FileText size={17} strokeWidth={2.2} color="var(--accent-blue)" />
                        <span>{t('termsOfService')}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>{t('termsDesc')}</div>
                    </div>
                    <ArrowIcon size={15} color="var(--text-muted)" />
                  </a>
                </>
              )}

              <a
                href={isAppMode ? 'https://tapbring.com/support' : '/support'}
                target="_blank"
                rel="noreferrer"
                className="account-menu-row"
                style={{ textDecoration: 'none' }}
              >
                <div>
                  <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                    <LifeBuoy size={17} strokeWidth={2.2} color="#f59e0b" />
                    <span>{t('helpSupport')}</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px' }}>{t('helpSupportDesc')}</div>
                </div>
                <ArrowIcon size={15} color="var(--text-muted)" />
              </a>
            </div>

            <button onClick={() => signOutAndUnbindPush()} className="btn-action" style={{ width: '100%', padding: '15px', borderRadius: '14px', fontSize: '0.98rem' }}>
              {t('signOut')}
            </button>

            <button
              type="button"
              onClick={() => { setDeletePassword(''); setDeleteError(''); setShowDeleteAccountModal(true); }}
              className="btn-outline"
              style={{
                width: '100%',
                marginTop: '12px',
                padding: '13px',
                borderRadius: '14px',
                fontSize: '0.9rem',
                borderColor: 'rgba(239, 68, 68, 0.45)',
                color: 'var(--danger-red)',
                background: 'transparent',
                boxShadow: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px'
              }}
            >
              <Trash2 size={16} strokeWidth={2.2} />
              <span>{t('deleteAccountPermanent')}</span>
            </button>
          </div>
        )}
      </div>

      {isAppMode && (
        <AppBottomNav
          items={appNavItems}
          activeId={activeTab}
          onChange={(id) => { setShowQuickActions(false); setActiveTab(id); }}
          onQuickAction={() => setShowQuickActions((prev) => !prev)}
          quickActionOpen={showQuickActions}
        />
      )}

      {showQuickActions && (
        <div className="quick-sheet-backdrop" onClick={() => setShowQuickActions(false)}>
          <div className="quick-sheet-card animate-slide-up" onClick={(e) => e.stopPropagation()}>
            {garageCars.length > 0 && (
              <button
                type="button"
                className="quick-sheet-action"
                onClick={() => { setShowQuickActions(false); setSelectedPassCar(garageCars[0]); }}
              >
                <span className="quick-sheet-icon"><QrCode size={20} strokeWidth={2.2} /></span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{t('showQrPass')}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    {garageCars[0].make} {garageCars[0].model} ({garageCars[0].licensePlate})
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              className="quick-sheet-action"
              onClick={() => { setShowQuickActions(false); setShowAddCarModal(true); }}
            >
              <span className="quick-sheet-icon"><Car size={20} strokeWidth={2.2} /></span>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{t('addVehicleTitle')}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {t('saveCarFleetDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              className="quick-sheet-action"
              onClick={() => { setShowQuickActions(false); setActiveTab('live'); }}
            >
              <span className="quick-sheet-icon"><Ticket size={20} strokeWidth={2.2} /></span>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{t('trackLiveTicket')}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {t('checkStatusDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              className="quick-sheet-action"
              onClick={() => { setShowQuickActions(false); setActiveTab('history'); }}
            >
              <span className="quick-sheet-icon"><ReceiptText size={20} strokeWidth={2.2} /></span>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{t('visitHistory')}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {t('pastReceiptsDesc', { count: pastTickets.length })}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {directionsVenue && (() => {
        const hasCoords = typeof directionsVenue.lat === 'number' && typeof directionsVenue.lng === 'number';
        const fallbackQuery = encodeURIComponent(
          (directionsVenue.location && !directionsVenue.location.startsWith('http') ? directionsVenue.location : '') ||
          directionsVenue.name ||
          'Valet Parking'
        );
        const wazeUrl = hasCoords
          ? `https://waze.com/ul?ll=${directionsVenue.lat},${directionsVenue.lng}&navigate=yes`
          : `https://waze.com/ul?q=${fallbackQuery}&navigate=yes`;
        const googleMapsUrl = hasCoords
          ? `https://www.google.com/maps/dir/?api=1&destination=${directionsVenue.lat},${directionsVenue.lng}`
          : (directionsVenue.location?.startsWith('http')
            ? directionsVenue.location
            : `https://www.google.com/maps/search/?api=1&query=${fallbackQuery}`);

        return (
          <div className="quick-sheet-backdrop" onClick={() => setDirectionsVenue(null)}>
            <div className="quick-sheet-card animate-slide-up" onClick={(e) => e.stopPropagation()}>
              <div style={{ padding: '6px 8px 4px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '1rem', fontWeight: 900 }}>{t('navigateTo', { name: directionsVenue.name })}</strong>
                <button type="button" onClick={() => setDirectionsVenue(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                  <X size={20} strokeWidth={2.4} />
                </button>
              </div>

              <a
                href={wazeUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setDirectionsVenue(null)}
                className="quick-sheet-action"
                style={{ textDecoration: 'none' }}
              >
                <span className="quick-sheet-icon" style={{ background: 'rgba(51, 204, 255, 0.16)', color: '#0284c7' }}>
                  <Navigation size={20} strokeWidth={2.2} />
                </span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{t('openInWaze')}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>{t('wazeDesc')}</div>
                </div>
              </a>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setDirectionsVenue(null)}
                className="quick-sheet-action"
                style={{ textDecoration: 'none' }}
              >
                <span className="quick-sheet-icon">
                  <Map size={20} strokeWidth={2.2} />
                </span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{t('openInGoogleMaps')}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>{t('googleMapsDesc')}</div>
                </div>
              </a>
            </div>
          </div>
        );
      })()}

      {showNotifModal && (
        <div className="modal-overlay" onClick={() => setShowNotifModal(false)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '420px', padding: '24px 20px', textAlign: isRtl ? 'right' : 'left' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px' }}>
              <h3 className="inline-icon-row" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900 }}>
                <Bell size={20} strokeWidth={2.2} color="var(--accent-green)" />
                <span>{t('notifications')}</span>
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {notifHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => clearNotificationInbox(uid)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-ui)' }}
                  >
                    {t('clearAll')}
                  </button>
                )}
                <button type="button" onClick={() => setShowNotifModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                  <X size={20} strokeWidth={2.4} />
                </button>
              </div>
            </div>
            {notifHistory.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0', margin: 0, fontWeight: 500 }}>
                {t('noNewAlerts')}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '55vh', overflowY: 'auto' }}>
                {notifHistory.map((n) => {
                  const created = new Date(n.createdAt || Date.now());
                  const isToday = created.toDateString() === new Date().toDateString();
                  const timeStr = isToday
                    ? created.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : `${created.toLocaleDateString([], { month: 'short', day: 'numeric' })} • ${created.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
                  return (
                    <div
                      key={n.id}
                      onClick={() => {
                        removeNotificationFromInbox(uid, n.id);
                        setShowNotifModal(false);
                        if (n.action) {
                          dispatchNotificationAction(n.action);
                        }
                      }}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '14px',
                        background: 'var(--bg-color)',
                        border: '1px solid var(--card-border)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                          <strong style={{ fontSize: '0.92rem' }}>{n.title}</strong>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>{timeStr}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 500 }}>{n.body}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Delete notification"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeNotificationFromInbox(uid, n.id);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <X size={16} strokeWidth={2.4} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <LanguagePickerModal isOpen={showLangModal} onClose={() => setShowLangModal(false)} />

      <CustomConfirmWidget
        isOpen={Boolean(carToDelete)}
        title={t('removeVehicleTitle')}
        message={t('removeVehicleMsg', { car: `${carToDelete?.make || ''} ${carToDelete?.model || ''} (${carToDelete?.licensePlate || ''})`.trim() })}
        confirmText={t('remove')}
        isDanger={true}
        onConfirm={async () => {
          if (carToDelete) await handleDeleteCar(carToDelete.id);
          setCarToDelete(null);
        }}
        onCancel={() => setCarToDelete(null)}
      />

      <CustomConfirmWidget
        isOpen={showCancelVipModal}
        title={t('cancelVipTitle')}
        message={t('cancelVipMsg')}
        confirmText={t('cancelMembership')}
        isDanger={true}
        onConfirm={handleCancelVip}
        onCancel={() => setShowCancelVipModal(false)}
      />

      {paymentsEnabled && tippingTicket && (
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

      {paymentsEnabled && showVipModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in">
            <span className="inline-icon-row" style={{ background: '#fef3c7', color: '#b45309', padding: '6px 14px', borderRadius: '999px', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase' }}>
              <Crown size={14} strokeWidth={2.4} />
              <span>{BRAND_CONFIG.vipPlanName}</span>
            </span>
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

      {showActiveVipModal && isSubscribed && (
        <div className="modal-overlay" onClick={() => setShowActiveVipModal(false)}>
          <div
            className="animate-scale-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              border: '2px solid #f59e0b',
              color: '#ffffff',
              borderRadius: '22px',
              padding: '24px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
              textAlign: isRtl ? 'right' : 'left'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
              <span
                className="inline-icon-row"
                style={{
                  background: '#f59e0b',
                  color: '#0f172a',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 900,
                  textTransform: 'uppercase',
                  letterSpacing: '0.9px'
                }}
              >
                <Crown size={13} strokeWidth={2.5} />
                <span>{t('activeBlackCard')}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowActiveVipModal(false)}
                aria-label={t('close')}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: 'none',
                  color: '#cbd5e1',
                  borderRadius: '999px',
                  width: '32px',
                  height: '32px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={18} strokeWidth={2.4} />
              </button>
            </div>

            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.4rem', fontWeight: 900, lineHeight: 1.25 }}>
              {t('vipUnlockedTitle')}
            </h3>
            <p style={{ margin: '0 0 18px 0', color: '#cbd5e1', fontSize: '0.92rem', lineHeight: 1.5, fontWeight: 500 }}>
              {t('vipUnlockedDesc')}
            </p>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                fontSize: '0.84rem',
                color: '#e2e8f0',
                fontWeight: 700,
                marginBottom: '18px'
              }}
            >
              {paymentsEnabled
                ? `${BRAND_CONFIG.vipPlanName} • $49/mo ${nextRenewalDate ? `• ${t('renewsOn', { date: nextRenewalDate })}` : `• ${t('active')}`}`
                : `${BRAND_CONFIG.vipPlanName} • ${t('vipComplimentaryStatus')}`}
            </div>

            <button
              type="button"
              onClick={() => setShowActiveVipModal(false)}
              className="btn-green"
              style={{ width: '100%', background: '#f59e0b', color: '#0f172a', fontWeight: 900 }}
            >
              {t('done')}
            </button>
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

            {garageCars.length > 1 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: '8px',
                  width: '100%',
                  marginBottom: '16px',
                  boxSizing: 'border-box'
                }}
              >
                {garageCars.map((car) => {
                  const isCurrent = car.id === selectedPassCar.id;
                  return (
                    <button
                      key={car.id}
                      type="button"
                      onClick={() => setSelectedPassCar(car)}
                      className="inline-icon-row"
                      style={{
                        padding: '7px 12px',
                        borderRadius: '999px',
                        border: isCurrent ? '1.5px solid var(--accent-green)' : '1.5px solid var(--card-border)',
                        background: isCurrent ? 'rgba(16, 185, 129, 0.14)' : 'transparent',
                        color: isCurrent ? 'var(--accent-green)' : 'var(--text-muted)',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        fontFamily: 'var(--font-ui)'
                      }}
                    >
                      <Car size={14} strokeWidth={2.2} />
                      <span>{car.make} • {car.licensePlate}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: '0 0 16px 0', fontWeight: 500 }}>
              {t('expressPassDesc')}
            </p>

            <div style={{ background: '#fff', padding: '16px', borderRadius: '16px', display: 'inline-block', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-md)', marginBottom: '16px' }}>
              <LocalQrCode
                value={getPassDisplay(selectedPassCar.vipCode)}
                size={220}
                alt="VIP Car QR"
              />
            </div>

            <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '2px dashed var(--card-border)', marginBottom: '24px' }}>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('expressCodePlate')}</span>
              <strong
                dir="ltr"
                style={{
                  display: 'inline-block',
                  unicodeBidi: 'isolate',
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: '1.5rem',
                  fontFamily: 'monospace',
                  letterSpacing: '2px',
                  color: 'var(--text-main)'
                }}
              >
                {getPassDisplay(selectedPassCar.vipCode)}
              </strong>
            </div>

            <button onClick={() => setSelectedPassCar(null)} className="btn-outline" style={{ width: '100%' }}>{t('done')}</button>
          </div>
        </div>
      )}

      {showDeleteAccountModal && (
        <div className="modal-overlay" style={{ zIndex: 10000 }} onClick={() => !deletingAccount && setShowDeleteAccountModal(false)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '420px', textAlign: isRtl ? 'right' : 'left' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 900, color: 'var(--danger-red)' }}>
              <AlertTriangle size={20} strokeWidth={2.4} />
              <span>{t('deleteAccountTitle')}</span>
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5, fontWeight: 500 }}>
              {t('deleteAccountWarn', { appName: BRAND_CONFIG.appName })}
            </p>

            {activeParkedTickets.length > 0 ? (
              <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '12px', borderRadius: '10px', fontSize: '0.86rem', fontWeight: 700, marginBottom: '16px', border: '1px solid #fecaca' }}>
                {t('deleteActiveCarErr')}
              </div>
            ) : (
              <form onSubmit={handlePermanentDeleteAccount}>
                {deleteError && (
                  <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '10px 12px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, marginBottom: '12px', border: '1px solid #fecaca' }}>
                    {deleteError}
                  </div>
                )}
                <input
                  type="password"
                  required
                  placeholder={t('confirmPasswordDelete')}
                  className="vibrant-input"
                  style={{ marginBottom: '16px' }}
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  autoComplete="current-password"
                />
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="submit" disabled={deletingAccount} className="btn-action" style={{ flex: 2 }}>
                    {deletingAccount ? t('deleting') : t('deletePermanently')}
                  </button>
                  <button type="button" disabled={deletingAccount} onClick={() => setShowDeleteAccountModal(false)} className="btn-outline" style={{ flex: 1 }}>
                    {t('cancel')}
                  </button>
                </div>
              </form>
            )}

            {activeParkedTickets.length > 0 && (
              <button type="button" onClick={() => setShowDeleteAccountModal(false)} className="btn-outline" style={{ width: '100%' }}>
                {t('close')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}