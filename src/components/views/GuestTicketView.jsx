import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, ArrowRight, Clock, Droplets, Sparkles, Plug, Zap,
  BatteryCharging, ShieldCheck, Snowflake, Flame, MessageCircle, Crown,
  Star, Camera, X, Banknote, CheckCircle2, QrCode, Ticket, WifiOff,
  RefreshCw, AlertTriangle, Globe
} from 'lucide-react';
import { db } from '../../firebase';
import { ref, onValue, update, get } from 'firebase/database';
import { DEFAULT_VENUE_SETTINGS } from '../../config/valetConfig';
import { isPlanAtLeast } from '../../config/planConfig';
import { triggerPushNotification } from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import { ApplePayLogo, GooglePayLogo } from '../common/PaymentLogos';
import LanguageSwitcher from '../common/LanguageSwitcher';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import { isPhotoUrlExpired } from '../../utils/photoStorage';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { normalizePassCode } from '../../utils/plateUtils';
import { extractTicketInput } from '../../utils/ticketLookup';
import { generateFourDigitCode } from '../../utils/secureRandom';

const RATING_COMPLIMENTS = [
  { value: 'Fast Retrieval', key: 'complimentFast' },
  { value: 'Polite & Courteous', key: 'complimentPolite' },
  { value: 'Careful Driving', key: 'complimentCareful' },
  { value: 'Spotless Handover', key: 'complimentSpotless' }
];
const COMPLIMENT_KEY_MAP = Object.fromEntries(RATING_COMPLIMENTS.map((c) => [c.value, c.key]));

const isSafeRtdbKey = (key) => Boolean(key) && !/[.#$[\]/]/.test(key);

const matchesOwnExpressPass = (enteredKey, userProfile) => {
  if (!userProfile || typeof userProfile !== 'object') return false;
  const normalizedInput = normalizePassCode(enteredKey);
  if (!normalizedInput) return false;

  const ownCodes = new Set();
  const addCode = (raw) => {
    const normalized = normalizePassCode(raw);
    if (normalized) ownCodes.add(normalized);
  };

  addCode(userProfile.vipCode);
  addCode(userProfile.rawCode);

  if (userProfile.garage && typeof userProfile.garage === 'object') {
    Object.values(userProfile.garage).forEach((car) => {
      if (car && typeof car === 'object') {
        addCode(car.vipCode);
        addCode(car.rawCode);
      }
    });
  }

  return ownCodes.has(normalizedInput);
};

export default function GuestTicketView({ ticketId, onBack, userProfile = null }) {
  const { t, isRtl } = useLanguage();
  const paymentsEnabled = BRAND_CONFIG.enableInAppPayments;
  const normalizedTicketId = extractTicketInput(ticketId);
  const safeKey = isSafeRtdbKey(normalizedTicketId);
  const [ticketState, setTicketState] = useState({ id: null, data: null, loaded: false });
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [slowFallbackKey, setSlowFallbackKey] = useState(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  const retryLockRef = useRef(false);
  const ticket = ticketState.id === normalizedTicketId ? ticketState.data : null;
  const loading = safeKey && (ticketState.id !== normalizedTicketId || !ticketState.loaded);
  const currentLoadKey = `${normalizedTicketId}:${retryAttempt}`;
  const slowLoadFallback = Boolean(loading && !isOffline && slowFallbackKey === currentLoadKey);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!loading || isOffline) {
      retryLockRef.current = false;
      return undefined;
    }

    const timer = setTimeout(() => {
      const onlineNow = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (onlineNow) {
        setSlowFallbackKey(currentLoadKey);
        setIsRetrying(false);
        retryLockRef.current = false;
      }
    }, 10000);

    return () => clearTimeout(timer);
  }, [loading, isOffline, currentLoadKey]);

  const handleRetryLoad = () => {
    if (retryLockRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
      setSlowFallbackKey(null);
      return;
    }
    retryLockRef.current = true;
    setIsRetrying(true);
    setSlowFallbackKey(null);
    setTicketState({ id: null, data: null, loaded: false });
    setRetryAttempt((prev) => prev + 1);
  };
  const prevStatusRef = useRef({ status: null, wash: null, ev: null });
  const [venueSettings, setVenueSettings] = useState(DEFAULT_VENUE_SETTINGS);
  const [venueName, setVenueName] = useState('');

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [checkoutService, setCheckoutService] = useState('wash'); // 'wash' | 'ev'
  const [showTipModal, setShowTipModal] = useState(false);
  const [showPhotoLightbox, setShowPhotoLightbox] = useState(false);
  const [failedFrontPhotoUrl, setFailedFrontPhotoUrl] = useState(null);
  const [requestDetails, setRequestDetails] = useState({ location: 'Main Entrance', cabinClimate: 'none' });

  const [customTipAmount, setCustomTipAmount] = useState('');
  const [tipStep, setTipStep] = useState(1);
  const [selectedTip, setSelectedTip] = useState(0);

  // Valet Rating state
  const [ratingStars, setRatingStars] = useState(0);
  const [ratingCompliments, setRatingCompliments] = useState([]);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  useEffect(() => {
    prevStatusRef.current = { status: null, wash: null, ev: null };
    if (!safeKey) return undefined;

    const unsubscribeTicket = onValue(
      ref(db, `tickets/${normalizedTicketId}`),
      (snapshot) => {
        retryLockRef.current = false;
        setIsRetrying(false);
        if (snapshot.exists()) {
          const data = snapshot.val();
          setTicketState({ id: normalizedTicketId, data, loaded: true });
          get(ref(db, `venues/${data.venueId}/settings`)).then((snap) => {
            if (snap.exists()) {
              const s = snap.val();
              setVenueSettings(s);
              if (Array.isArray(s.returnLocations) && s.returnLocations.length > 0) {
                setRequestDetails((prev) =>
                  s.returnLocations.includes(prev.location)
                    ? prev
                    : { ...prev, location: s.returnLocations[0] }
                );
              }
            }
          });
          get(ref(db, `venues/${data.venueId}/name`)).then((snap) => {
            if (snap.exists()) setVenueName(snap.val());
          });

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
        } else {
          setTicketState({ id: normalizedTicketId, data: null, loaded: true });
        }
      },
      () => {
        retryLockRef.current = false;
        setIsRetrying(false);
        setTicketState({ id: normalizedTicketId, data: null, loaded: true });
      }
    );
    return () => unsubscribeTicket();
  }, [normalizedTicketId, safeKey, retryAttempt]);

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
    await update(ref(db, `tickets/${normalizedTicketId}`), payload);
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
    await update(ref(db, `tickets/${normalizedTicketId}`), payload);
    setShowPaymentModal(false);
  };

  const submitVehicleRequest = async () => {
    const locations = venueSettings.returnLocations?.length ? venueSettings.returnLocations : ['Main Entrance'];
    const selectedLocation = locations.includes(requestDetails.location) ? requestDetails.location : locations[0];
    const handoverPin = ticket?.handoverPin || generateFourDigitCode();
    await update(ref(db, `tickets/${normalizedTicketId}`), {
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
    await update(ref(db, `tickets/${normalizedTicketId}`), { tippedAmount: selectedTip, tipTransaction: transaction });
    setShowTipModal(false);
  };

  const toggleCompliment = (tag) => {
    setRatingCompliments((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmitValetRating = async (e) => {
    e.preventDefault();
    if (!ratingStars || submittingRating) return;
    setSubmittingRating(true);
    try {
      const valetLabel = (ticket?.retrievedByName || ticket?.parkedByName || '').trim().slice(0, 80);
      const cleanComment = ratingComment.trim().slice(0, 400);
      const ratingPayload = {
        stars: ratingStars,
        ratedAt: Date.now()
      };
      if (valetLabel) ratingPayload.valetName = valetLabel;
      if (cleanComment) ratingPayload.comment = cleanComment;
      if (ratingCompliments.length > 0) ratingPayload.compliments = ratingCompliments;

      await update(ref(db, `tickets/${normalizedTicketId}`), { valetRating: ratingPayload });
    } catch (err) {
      console.error('Failed to submit valet rating:', err);
    } finally {
      setSubmittingRating(false);
    }
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  const darkPassCardStyle = {
    background: 'linear-gradient(160deg, #0f172a 0%, #1e293b 100%)',
    color: '#f8fafc',
    border: '1px solid #334155',
    boxShadow: '0 22px 50px rgba(15, 23, 42, 0.38)'
  };

  if (loading && isOffline) {
    return (
      <div className="app-container center-wrapper">
        <div
          className="vibrant-card animate-scale-in"
          style={{
            ...darkPassCardStyle,
            border: '1px solid rgba(245, 158, 11, 0.35)',
            padding: '28px 24px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
            <LanguageSwitcher darkSurface={true} />
          </div>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              margin: '0 auto 16px auto',
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <WifiOff size={26} color="#fbbf24" strokeWidth={2.2} />
          </div>
          <h3 style={{ margin: '0 0 10px 0', color: '#ffffff', fontSize: '1.28rem', fontWeight: 800 }}>
            {t('guestTicketOfflineTitle')}
          </h3>
          <p style={{ color: '#cbd5e1', margin: '0 0 18px 0', fontSize: '0.92rem', lineHeight: 1.55, fontWeight: 500 }}>
            {t('guestTicketOfflineDesc')}
          </p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="btn-outline"
              style={{
                width: '100%',
                minHeight: '44px',
                background: 'rgba(255,255,255,0.06)',
                color: '#f8fafc',
                borderColor: 'rgba(148,163,184,0.35)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <BackIcon size={16} />
              <span>{t('returnBtn')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading && slowLoadFallback) {
    return (
      <div className="app-container center-wrapper">
        <div
          className="vibrant-card animate-scale-in"
          style={{
            background: 'linear-gradient(160deg, #0F172A 0%, #162036 100%)',
            color: '#F8FAFC',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            boxShadow: '0 22px 50px rgba(7, 13, 25, 0.45)',
            borderRadius: '20px',
            paddingBlock: '28px',
            paddingInline: '24px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
            <LanguageSwitcher darkSurface={true} />
          </div>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              margin: '0 auto 16px auto',
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid rgba(245, 158, 11, 0.36)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <AlertTriangle size={26} color="#FBBF24" strokeWidth={2.2} />
          </div>
          <h3 style={{ margin: '0 0 10px 0', color: '#FFFFFF', fontSize: '1.28rem', fontWeight: 800 }}>
            {t('guestTicketSlowTitle')}
          </h3>
          <p style={{ color: '#CBD5E1', margin: '0 0 16px 0', fontSize: '0.92rem', lineHeight: 1.55, fontWeight: 500 }}>
            {t('guestTicketSlowDesc')}
          </p>
          <div
            style={{
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(52, 211, 153, 0.28)',
              borderRadius: '12px',
              paddingBlock: '12px',
              paddingInline: '14px',
              marginBottom: '20px',
              color: '#A7F3D0',
              fontSize: '0.84rem',
              fontWeight: 600,
              lineHeight: 1.5,
              textAlign: 'start',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px'
            }}
          >
            <Globe size={18} color="#34D399" strokeWidth={2.2} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>{t('guestTicketSlowBrowserHint')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              type="button"
              onClick={handleRetryLoad}
              disabled={isRetrying}
              aria-busy={isRetrying}
              className="btn-green"
              style={{
                width: '100%',
                minHeight: '44px',
                borderRadius: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <RefreshCw
                size={17}
                strokeWidth={2.4}
                style={isRetrying ? { animation: 'spin 1s linear infinite' } : undefined}
                aria-hidden="true"
              />
              <span>{isRetrying ? t('guestTicketRetrying') : t('guestTicketRetryBtn')}</span>
            </button>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="btn-outline"
                style={{
                  width: '100%',
                  minHeight: '44px',
                  borderRadius: '12px',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#F8FAFC',
                  borderColor: 'rgba(148,163,184,0.35)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <BackIcon size={16} />
                <span>{t('returnBtn')}</span>
              </button>
            )}
          </div>
          <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="app-container center-wrapper">
        <div className="animate-pulse" style={{ color: 'var(--accent-green)', letterSpacing: '2px', fontWeight: 800 }}>
          {t('loadingTicket')}
        </div>
      </div>
    );
  }

  if (!ticket) {
    const expressPassMatch = matchesOwnExpressPass(normalizedTicketId, userProfile);
    return (
      <div className="app-container center-wrapper">
        <div
          className="vibrant-card animate-scale-in"
          style={{
            ...darkPassCardStyle,
            border: '1px solid rgba(255, 255, 255, 0.08)',
            padding: '28px 24px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
            <LanguageSwitcher darkSurface={true} />
          </div>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              margin: '0 auto 16px auto',
              background: expressPassMatch
                ? 'rgba(16, 185, 129, 0.16)'
                : 'rgba(56, 189, 248, 0.14)',
              border: expressPassMatch
                ? '1px solid rgba(52, 211, 153, 0.35)'
                : '1px solid rgba(56, 189, 248, 0.3)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {isOffline ? (
              <WifiOff size={26} color="#fbbf24" strokeWidth={2.2} />
            ) : expressPassMatch ? (
              <QrCode size={26} color="#34d399" strokeWidth={2.2} />
            ) : (
              <Ticket size={26} color="#38bdf8" strokeWidth={2.2} />
            )}
          </div>
          <h3 style={{ margin: '0 0 10px 0', color: '#ffffff', fontSize: '1.3rem', fontWeight: 800 }}>
            {isOffline
              ? t('guestTicketOfflineTitle')
              : expressPassMatch
                ? t('expressPassReadyTitle')
                : t('ticketNotFound')}
          </h3>
          <p style={{ color: '#cbd5e1', margin: '0 0 16px 0', fontSize: '0.92rem', lineHeight: 1.55, fontWeight: 500 }}>
            {isOffline
              ? t('guestTicketOfflineDesc')
              : expressPassMatch
                ? t('expressPassReadyDesc')
                : t('ticketNotFoundDesc')}
          </p>
          {expressPassMatch && (
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(52, 211, 153, 0.28)',
                borderRadius: '12px',
                padding: '12px 14px',
                marginBottom: '18px',
                color: '#a7f3d0',
                fontSize: '0.82rem',
                fontWeight: 600,
                lineHeight: 1.45
              }}
            >
              {t('expressPassReadyHint')}
            </div>
          )}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="btn-outline"
              style={{
                width: '100%',
                minHeight: '44px',
                marginTop: '6px',
                background: 'rgba(255,255,255,0.06)',
                color: '#f8fafc',
                borderColor: 'rgba(148,163,184,0.35)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <BackIcon size={16} />
              <span>{t('returnBtn')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const { vehicle, status, parkedByPhone, parkedByName, retrievedByName, wantsWash, washStatus } = ticket;
  const venuePlanId = venueSettings.planId || (venueSettings.tier === 2 ? 'signature' : 'essential');
  const canOfferWashEv = isPlanAtLeast(venuePlanId, 'signature');
  const baseWashPrice = venueSettings.carWashPrice || 25;
  const effectiveWashPrice = ticket.isVipMember ? Math.round(baseWashPrice * 0.5) : baseWashPrice;
  const evChargePrice = venueSettings.evChargingPrice ?? 20;
  const frontPhoto = ticket.damagePhotos?.front || null;
  const frontPhotoUnavailable =
    !frontPhoto || isPhotoUrlExpired(ticket, frontPhoto) || failedFrontPhotoUrl === frontPhoto;
  const ratedValetName = retrievedByName || parkedByName || t('teamMember');

  if (status === 'draft') {
    return (
      <div className="app-container center-wrapper">
        <div className="vibrant-card no-pad animate-slide-up" style={darkPassCardStyle}>
          <div style={{ background: 'var(--draft-purple)', padding: '24px', color: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
              <LanguageSwitcher darkSurface={true} />
            </div>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{venueName || BRAND_CONFIG.appName.toUpperCase()}</h2>
          </div>
          <div style={{ padding: '24px' }}>
          {isOffline && (
            <div
              role="status"
              style={{
                marginBottom: '16px',
                paddingBlock: '10px',
                paddingInline: '14px',
                borderRadius: '12px',
                background: 'rgba(245, 158, 11, 0.16)',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                color: '#fde68a',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <WifiOff size={15} strokeWidth={2.3} aria-hidden="true" />
              <span>{t('guestTicketOfflineBanner')}</span>
            </div>
          )}
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '16px', marginTop: 0, color: '#ffffff' }}>{t('securingVehicle')}</h3>
            <p style={{ color: '#94a3b8', marginBottom: '32px', fontWeight: 500 }}>{t('securingVehicleDesc')}</p>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: '40px', height: '40px', border: '4px solid rgba(148,163,184,0.25)', borderTopColor: 'var(--draft-purple)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
            </div>
            <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
            {onBack && (
              <button
                onClick={onBack}
                className="btn-outline"
                style={{
                  width: '100%',
                  marginTop: '24px',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#f8fafc',
                  borderColor: 'rgba(148,163,184,0.35)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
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
      <div className="vibrant-card no-pad animate-slide-up" style={darkPassCardStyle}>
        <div
          style={{
            background: venueSettings.branding?.accentColor || 'var(--accent-green)',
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
          {venueSettings.branding?.logoUrl && (
            <img
              src={venueSettings.branding.logoUrl}
              alt={venueName || 'Property Logo'}
              style={{ maxHeight: '36px', maxWidth: '160px', objectFit: 'contain', marginBottom: '8px', display: 'block', marginInline: 'auto' }}
            />
          )}
          <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{venueName || BRAND_CONFIG.appName.toUpperCase()}</h2>
          <p style={{ margin: '4px 0 0 0', opacity: 0.92, fontSize: '0.9rem', fontWeight: 500 }}>
            {venueSettings.branding?.tagline || t('digitalParkingPass')}
          </p>
        </div>

        <div style={{ padding: '24px' }}>
          {isOffline && (
            <div
              role="status"
              style={{
                marginBottom: '16px',
                paddingBlock: '10px',
                paddingInline: '14px',
                borderRadius: '12px',
                background: 'rgba(245, 158, 11, 0.16)',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                color: '#fde68a',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <WifiOff size={15} strokeWidth={2.3} aria-hidden="true" />
              <span>{t('guestTicketOfflineBanner')}</span>
            </div>
          )}
          <h3 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 4px 0', color: '#ffffff' }}>
            {vehicle?.make || 'Unknown'} {vehicle?.model || ''}
          </h3>
          <p style={{ color: '#94a3b8', fontSize: '1.08rem', margin: '0 0 20px 0', fontWeight: 600 }}>
            {vehicle?.licensePlate || ''} • {vehicle?.color || ''}
          </p>

          {/* VERIFIED ARRIVAL FRONT PHOTO */}
          {frontPhoto && (
            frontPhotoUnavailable ? (
              <ArrivalPhotoImage
                src={frontPhoto}
                ticket={ticket}
                alt="Verified Arrival"
                variant="hero"
                surface="dark"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowPhotoLightbox(true)}
                style={{
                  width: '100%',
                  padding: 0,
                  border: '1.5px solid rgba(148, 163, 184, 0.28)',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  marginBottom: '18px',
                  position: 'relative',
                  cursor: 'pointer',
                  background: '#020617',
                  display: 'block'
                }}
              >
                <ArrivalPhotoImage
                  src={frontPhoto}
                  ticket={ticket}
                  alt="Verified Arrival"
                  variant="hero"
                  surface="dark"
                  style={{ width: '100%', height: '168px', objectFit: 'cover', display: 'block' }}
                  onUnavailable={(failedUrl) => {
                    setFailedFrontPhotoUrl(failedUrl);
                    setShowPhotoLightbox(false);
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(180deg, rgba(15,23,42,0.05) 35%, rgba(15,23,42,0.82) 100%)'
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    bottom: '10px',
                    left: '12px',
                    right: '12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    color: '#ffffff'
                  }}
                >
                  <span className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, letterSpacing: '0.4px' }}>
                    <ShieldCheck size={14} color="#34d399" />
                    <span>{t('arrivalPhotoVerified')}</span>
                  </span>
                  <span className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#cbd5e1' }}>
                    <Camera size={12} />
                    <span>{t('tapToView')}</span>
                  </span>
                </div>
              </button>
            )
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '26px' }}>
            {wantsWash && (
              <div style={{ background: 'rgba(14, 165, 233, 0.12)', border: '1.5px solid rgba(56, 189, 248, 0.35)', borderRadius: '16px', padding: '18px' }}>
                <p style={{ margin: '0 0 8px 0', fontSize: '0.8rem', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '1px' }}>{t('carWashStatus')}</p>
                {washStatus === 'queued' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.35rem', color: '#fbbf24', fontWeight: 800, justifyContent: 'center' }}>
                    <Clock size={21} strokeWidth={2.3} /> <span>{t('washInQueue')}</span>
                  </h4>
                )}
                {washStatus === 'washing' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.35rem', color: '#38bdf8', fontWeight: 800, justifyContent: 'center' }}>
                    <Droplets size={21} strokeWidth={2.3} /> <span>{t('washingNow')}</span>
                  </h4>
                )}
                {washStatus === 'completed' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.35rem', color: '#34d399', fontWeight: 800, justifyContent: 'center' }}>
                    <Sparkles size={21} strokeWidth={2.3} /> <span>{t('shiningReady')}</span>
                  </h4>
                )}
              </div>
            )}

            {ticket.wantsEvCharge && (
              <div style={{ background: 'rgba(245, 158, 11, 0.12)', border: '1.5px solid rgba(251, 191, 36, 0.4)', borderRadius: '16px', padding: '18px' }}>
                <p style={{ margin: '0 0 8px 0', fontSize: '0.8rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '1px' }}>{t('evChargingStatus')}</p>
                {ticket.evStatus === 'queued' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.35rem', color: '#fbbf24', fontWeight: 800, justifyContent: 'center' }}>
                    <Plug size={21} strokeWidth={2.3} /> <span>{t('waitingEvBay')}</span>
                  </h4>
                )}
                {ticket.evStatus === 'charging' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.35rem', color: '#38bdf8', fontWeight: 800, justifyContent: 'center' }}>
                    <Zap size={21} strokeWidth={2.3} /> <span>{t('chargingInProgress')}</span>
                  </h4>
                )}
                {ticket.evStatus === 'completed' && (
                  <h4 className="inline-icon-row" style={{ margin: 0, fontSize: '1.35rem', color: '#34d399', fontWeight: 800, justifyContent: 'center' }}>
                    <BatteryCharging size={21} strokeWidth={2.3} /> <span>{t('chargedAndReady')}</span>
                  </h4>
                )}
              </div>
            )}

            {/* ANTI-THEFT SECRET HANDOVER PIN — ROYAL SAPPHIRE SECURITY VAULT */}
            {(status === 'requested' || status === 'incoming' || status === 'ready') && ticket.handoverPin && (
              <div
                style={{
                  background: 'linear-gradient(135deg, #172554 0%, #1d4ed8 52%, #0f172a 100%)',
                  border: '1.5px solid #38bdf8',
                  borderRadius: '18px',
                  padding: '20px 18px',
                  color: '#ffffff',
                  boxShadow: '0 10px 28px rgba(56, 189, 248, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.16)'
                }}
              >
                <p className="inline-icon-row" style={{ margin: '0 0 10px 0', fontSize: '0.76rem', fontWeight: 900, color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '1.5px', justifyContent: 'center' }}>
                  <ShieldCheck size={16} strokeWidth={2.5} color="#38bdf8" />
                  <span>{t('secretHandoverPin')}</span>
                </p>
                <div
                  style={{
                    display: 'inline-block',
                    background: 'rgba(2, 6, 23, 0.48)',
                    border: '1px solid rgba(125, 211, 252, 0.4)',
                    borderRadius: '12px',
                    padding: '8px 22px',
                    fontSize: '2.25rem',
                    fontWeight: 900,
                    fontFamily: 'monospace',
                    letterSpacing: '9px',
                    paddingInlineStart: '31px',
                    color: '#ffffff',
                    textShadow: '0 2px 12px rgba(56, 189, 248, 0.45)',
                    margin: '2px 0 8px 0'
                  }}
                >
                  {ticket.handoverPin}
                </div>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: '#e0f2fe', fontWeight: 500 }}>
                  {t('handoverPinDesc')}
                </p>
              </div>
            )}

            <div style={{ background: 'rgba(255, 255, 255, 0.05)', border: '1.5px solid rgba(148, 163, 184, 0.22)', borderRadius: '16px', padding: '20px' }}>
              <p style={{ margin: '0 0 8px 0', fontSize: '0.8rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1.1px' }}>{t('valetStatus')}</p>
              {status === 'parked' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: '#ffffff', fontWeight: 800 }}>{t('safelyParked')}</h4>}
              {status === 'requested' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: '#f87171', fontWeight: 800 }}>{t('preparingVehicle')}</h4>}
              {status === 'incoming' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: '#fbbf24', fontWeight: 800 }}>{t('onTheWay')}</h4>}
              {status === 'ready' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: '#34d399', fontWeight: 800 }}>{t('readyAtDoor')}</h4>}
              {status === 'retrieved' && <h4 style={{ margin: 0, fontSize: '1.5rem', color: '#ffffff', fontWeight: 800 }}>{t('delivered')}</h4>}
              {status === 'parked' && <p style={{ margin: '8px 0 0 0', fontSize: '0.9rem', color: '#94a3b8', fontWeight: 600 }}>{t('parkedFor', { h: hoursParked, m: minsParked })}</p>}
              {status === 'parked' && ticket.billSyncStatus === 'prestaged' && (
                <div className="inline-icon-row" style={{ marginTop: '10px', padding: '6px 12px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, background: 'rgba(16, 185, 129, 0.16)', color: '#34d399', border: '1px solid rgba(52, 211, 153, 0.4)' }}>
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
                    background: ticket.cabinClimate === 'cool' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(249, 115, 22, 0.2)',
                    color: ticket.cabinClimate === 'cool' ? '#7dd3fc' : '#fdba74'
                  }}
                >
                  {ticket.cabinClimate === 'cool' ? <Snowflake size={14} strokeWidth={2.4} /> : <Flame size={14} strokeWidth={2.4} />}
                  <span>{ticket.cabinClimate === 'cool' ? t('vipCabinCoolingReq') : t('vipCabinWarmingReq')}</span>
                </div>
              )}
            </div>
          </div>

          {/* POST-DELIVERY VALET RATING + TIP SLOT */}
          {status === 'retrieved' && (
            <div
              className="animate-scale-in"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1.5px solid rgba(148, 163, 184, 0.22)',
                borderRadius: '18px',
                padding: '20px',
                marginBottom: '20px',
                textAlign: isRtl ? 'right' : 'left'
              }}
            >
              {ticket.valetRating ? (
                <div style={{ textAlign: 'center' }}>
                  <div className="inline-icon-row" style={{ justifyContent: 'center', color: '#34d399', fontWeight: 800, fontSize: '0.84rem', marginBottom: '6px' }}>
                    <CheckCircle2 size={16} />
                    <span>{t('thankYouRating', { name: ratedValetName })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginBottom: '8px' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        size={22}
                        fill={n <= ticket.valetRating.stars ? '#f59e0b' : 'none'}
                        color={n <= ticket.valetRating.stars ? '#f59e0b' : '#64748b'}
                      />
                    ))}
                  </div>
                  {Array.isArray(ticket.valetRating.compliments) && ticket.valetRating.compliments.length > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                      {ticket.valetRating.compliments.map((c) => (
                        <span key={c} style={{ background: 'rgba(16, 185, 129, 0.16)', color: '#34d399', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                          {COMPLIMENT_KEY_MAP[c] ? t(COMPLIMENT_KEY_MAP[c]) : c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitValetRating}>
                  <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '1px' }}>
                      {t('rateYourValet')}
                    </span>
                    <h4 style={{ margin: '4px 0 0 0', fontSize: '1.15rem', fontWeight: 900, color: '#ffffff' }}>
                      {t('howWasService', { name: ratedValetName })}
                    </h4>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '14px' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRatingStars(n)}
                        aria-label={`Rate ${n} stars`}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '4px',
                          transform: ratingStars >= n ? 'scale(1.08)' : 'scale(1)',
                          transition: 'transform 0.15s ease'
                        }}
                      >
                        <Star
                          size={32}
                          fill={n <= ratingStars ? '#f59e0b' : 'none'}
                          color={n <= ratingStars ? '#f59e0b' : '#64748b'}
                          strokeWidth={1.9}
                        />
                      </button>
                    ))}
                  </div>

                  {ratingStars > 0 && (
                    <div className="animate-scale-in">
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center', marginBottom: '12px' }}>
                        {RATING_COMPLIMENTS.map(({ value: tag, key }) => {
                          const active = ratingCompliments.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleCompliment(tag)}
                              style={{
                                padding: '6px 11px',
                                borderRadius: '999px',
                                fontSize: '0.76rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                                fontFamily: 'var(--font-ui)',
                                border: active ? '1.5px solid #34d399' : '1.5px solid rgba(148, 163, 184, 0.3)',
                                background: active ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255, 255, 255, 0.05)',
                                color: active ? '#34d399' : '#cbd5e1'
                              }}
                            >
                              {t(key)}
                            </button>
                          );
                        })}
                      </div>

                      <textarea
                        rows={2}
                        maxLength={400}
                        placeholder={t('ratingNotePlaceholder')}
                        className="vibrant-input"
                        style={{
                          marginBottom: '12px',
                          resize: 'none',
                          fontSize: '0.88rem',
                          background: 'rgba(15, 23, 42, 0.7)',
                          color: '#f8fafc',
                          borderColor: 'rgba(148, 163, 184, 0.3)'
                        }}
                        value={ratingComment}
                        onChange={(e) => setRatingComment(e.target.value)}
                      />

                      <button type="submit" disabled={submittingRating} className="btn-green" style={{ width: '100%' }}>
                        {submittingRating ? t('submitting') : t('submitRating')}
                      </button>
                    </div>
                  )}
                </form>
              )}

              {paymentsEnabled && !ticket.tippedAmount && (
                <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(148, 163, 184, 0.2)' }}>
                  <button
                    type="button"
                    onClick={() => { setTipStep(1); setShowTipModal(true); }}
                    className="btn-outline"
                    style={{ width: '100%', background: 'transparent', borderColor: '#34d399', color: '#34d399', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <Banknote size={17} />
                    <span>{t('leaveTip')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {status !== 'retrieved' && (
            <div style={{ textAlign: isRtl ? 'right' : 'left', marginBottom: '26px' }}>
              <p style={{ margin: '0 0 8px 0', fontSize: '0.9rem', fontWeight: 600, color: '#94a3b8' }}>
                {t('yourValet')}: <span style={{ color: '#ffffff' }}>{parkedByName || t('teamMember')}</span>
              </p>
              {parkedByPhone && (
                <div className="contact-bar">
                  <a
                    href={`https://wa.me/${parkedByPhone.replace(/\D/g, '')}`}
                    className="btn-contact btn-outline"
                    style={{
                      background: 'rgba(255, 255, 255, 0.06)',
                      color: '#f8fafc',
                      borderColor: 'rgba(148, 163, 184, 0.35)'
                    }}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle size={17} strokeWidth={2.2} color="#34d399" />
                    <span>{t('chatWithValet')}</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {status === 'parked' && (
            <div className="animate-scale-in">
              {!wantsWash && canOfferWashEv && venueSettings.carWashEnabled && (
                <button onClick={() => { setCheckoutService('wash'); setShowPaymentModal(true); }} className="btn-blue" style={{ marginBottom: '12px' }}>
                  <Droplets size={18} strokeWidth={2.2} />
                  <span>{t('premiumCarWash')} (${effectiveWashPrice})</span>
                </button>
              )}
              {!ticket.wantsEvCharge && canOfferWashEv && venueSettings.evChargingEnabled && (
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

      {/* FRONT PHOTO LIGHTBOX */}
      {showPhotoLightbox && frontPhoto && !frontPhotoUnavailable && (
        <div className="modal-overlay" onClick={() => setShowPhotoLightbox(false)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '520px', padding: '16px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--accent-green)' }}>
                <ShieldCheck size={16} />
                <span>{t('verifiedArrivalPhoto')}</span>
              </span>
              <button type="button" onClick={() => setShowPhotoLightbox(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <ArrivalPhotoImage
              src={frontPhoto}
              ticket={ticket}
              alt="Arrival Vehicle"
              variant="hero"
              surface="dark"
              style={{ width: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: '12px', display: 'block', background: '#0f172a' }}
              fallbackStyle={{ minHeight: '180px', borderRadius: '12px', marginBottom: 0 }}
              onUnavailable={(failedUrl) => setFailedFrontPhotoUrl(failedUrl)}
            />
          </div>
        </div>
      )}

      {showRequestModal && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-slide-up">
            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 24px 0' }}>{t('confirmReturnDetails')}</h3>
            <p style={{ textAlign: isRtl ? 'right' : 'left', fontWeight: 600, marginBottom: '8px' }}>{t('deliverCarTo')}</p>
            <select className="vibrant-input" style={{ marginBottom: '32px', cursor: 'pointer' }} value={requestDetails.location} onChange={(e) => setRequestDetails({ ...requestDetails, location: e.target.value })}>
              {(venueSettings.returnLocations?.length ? venueSettings.returnLocations : ['Main Entrance']).map((loc) => (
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
                <button onClick={() => (checkoutService === 'ev' ? handleEvCheckout('Apple Pay') : handleWashCheckout('Apple Pay'))} className="btn-apple-pay"><ApplePayLogo /></button>
                <button onClick={() => (checkoutService === 'ev' ? handleEvCheckout('Google Pay') : handleWashCheckout('Google Pay'))} className="btn-google-pay"><GooglePayLogo /></button>
              </div>
            ) : (
              <>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 22px 0', background: 'var(--bg-color)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--card-border)', fontWeight: 600 }}>
                  {t('payAtVenueNote')}
                </p>
                <button
                  onClick={() => (checkoutService === 'ev' ? handleEvCheckout('Pay at Venue') : handleWashCheckout('Pay at Venue'))}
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