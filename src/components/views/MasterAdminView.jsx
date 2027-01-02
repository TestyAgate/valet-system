import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Droplets, Zap, BatteryCharging, ShieldCheck, Banknote, Lock, Unlock,
  X, Plus, FileText, Download, KeyRound, ShieldAlert, BarChart3, Map,
  Settings, User, Star, Sun, Moon, LayoutGrid, Menu, LogOut, Crown, Award,
  MessageSquare, Radio, Palette, Building2, PanelLeftClose, PanelLeftOpen,
  Clock, Search, Car
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, remove, query, orderByChild, equalTo } from 'firebase/database';
import { DEFAULT_VENUE_SETTINGS } from '../../config/valetConfig';
import { hasPlanFeature, isPlanAtLeast } from '../../config/planConfig';
import CustomLotBlueprint from '../admin/CustomLotBlueprint';
import EnterprisePortfolioView from '../admin/EnterprisePortfolioView';
import PlanGateCard from '../admin/PlanGateCard';
import CustomConfirmWidget from '../common/CustomConfirmWidget';
import LogArrivalModal from '../modals/LogArrivalModal';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import { TapbringWordmark } from '../common/TapbringMark';
import { useFocusedTicket } from '../../hooks/useFocusedTicket';
import GuestVerifyModal from '../modals/GuestVerifyModal';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import TicketHandoffCard from '../common/TicketHandoffCard';
import { generateFourDigitCode } from '../../utils/secureRandom';
import {
  PHOTO_RETENTION_MS,
  isLegacyDataPhotoUrl,
  isStoragePhotoUrl,
  isPhotoUrlExpired,
  getPhotoDaysRemaining,
  downloadArrivalPhoto
} from '../../utils/photoStorage';

const DISALLOWED_MANAGER_PIN = '123456';

const PLAN_LABELS = {
  essential: { name: 'Essential', badgeBg: '#e2e8f0', badgeColor: '#334155' },
  boutique: { name: 'Boutique', badgeBg: '#dbeafe', badgeColor: '#1d4ed8' },
  signature: { name: 'Signature', badgeBg: '#d1fae5', badgeColor: '#047857' },
  elite: { name: 'Elite', badgeBg: '#fef3c7', badgeColor: '#b45309' },
  enterprise: { name: 'Enterprise', badgeBg: '#ede9fe', badgeColor: '#6d28d9' }
};

const COMPLIMENT_KEY_MAP = {
  'Fast Retrieval': 'complimentFast',
  'Polite & Courteous': 'complimentPolite',
  'Careful Driving': 'complimentCareful',
  'Spotless Handover': 'complimentSpotless'
};

const MANAGER_PROTECTED_SECTIONS = new Set(['metrics', 'ratings', 'map_editor', 'portfolio', 'settings']);

const getLocalDateKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function MasterAdminView({ parkingMap, venueId, venueName, userProfile }) {
  const { t, isRtl } = useLanguage();
  const { isDark, setTheme } = useTheme();
  const focusedTicketId = useFocusedTicket();

  const isGroupAdmin = userProfile?.role === 'group_admin';
  const portfolioId = isGroupAdmin ? (userProfile?.portfolioId || '') : '';

  const [activeSection, setActiveSection] = useState('operations');
  const [pendingSection, setPendingSection] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [activeVenueId, setActiveVenueId] = useState(venueId || '');
  const [allVenuesMap, setAllVenuesMap] = useState({});

  useEffect(() => {
    if (!isGroupAdmin && venueId) {
      setActiveVenueId(venueId);
    }
  }, [venueId, isGroupAdmin]);

  useEffect(() => {
    if (focusedTicketId) {
      setActiveSection('operations');
    }
  }, [focusedTicketId]);

  const [history, setHistory] = useState([]);
  const [parkedCars, setParkedCars] = useState([]);
  const [draftToEdit, setDraftToEdit] = useState(null);
  const [qrModalTicket, setQrModalTicket] = useState(null);
  const [verifyModalTicket, setVerifyModalTicket] = useState(null);
  const [summonModalTicket, setSummonModalTicket] = useState(null);
  const [summonLoc, setSummonLoc] = useState('Main Entrance');
  const [summonRoom, setSummonRoom] = useState('');
  const [summonDeskVerified, setSummonDeskVerified] = useState(true);

  const openDeskSummonModal = (tk) => {
    setSummonModalTicket(tk);
    setSummonLoc(tk.returnLocation || currentLocations[0] || 'Main Entrance');
    setSummonRoom(tk.roomNumber || '');
    setSummonDeskVerified(true);
  };

  const handleConfirmDeskSummon = async (e) => {
    e.preventDefault();
    if (!summonModalTicket) return;
    const staffLabel = userProfile?.name || userProfile?.email || 'Front Desk';
    const updates = {
      status: 'requested',
      returnLocation: summonLoc || currentLocations[0] || 'Main Entrance',
      requestedBy: 'front_desk',
      deskVerified: Boolean(summonDeskVerified),
      deskVerifiedBy: summonDeskVerified ? staffLabel : null,
      'timestamps/requestedAt': Date.now()
    };
    if (summonRoom.trim()) {
      updates.roomNumber = summonRoom.trim();
    }
    if (!summonModalTicket.noQrMode && !summonModalTicket.handoverPin) {
      updates.handoverPin = generateFourDigitCode();
    }
    await update(ref(db, `tickets/${summonModalTicket.id}`), updates);
    setSummonModalTicket(null);
  };

  const [inspectTicket, setInspectTicket] = useState(null);
  const [failedInspectPhotos, setFailedInspectPhotos] = useState({});
  const [selectedMapTicket, setSelectedMapTicket] = useState(null);
  const [knownPlates, setKnownPlates] = useState({});
  const [confirmConfig, setConfirmConfig] = useState({ isOpen: false, title: '', message: '', onConfirm: null, isDanger: true });

  const [venueSettings, setVenueSettings] = useState(DEFAULT_VENUE_SETTINGS);
  const [newLocationInput, setNewLocationInput] = useState('');
  const [staffDirectory, setStaffDirectory] = useState({});
  const [selectedPayoutDate, setSelectedPayoutDate] = useState(() => getLocalDateKey(Date.now()));
  const [showAllMetricsDates, setShowAllMetricsDates] = useState(false);

  // History tab filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyDate, setHistoryDate] = useState(() => getLocalDateKey(Date.now()));
  const [showAllHistoryDates, setShowAllHistoryDates] = useState(true);

  // 6-Digit Manager Security PIN state (fail-closed: never fall back to a default PIN)
  const [managerPinState, setManagerPinState] = useState({ venueId: null, pin: null, loaded: false });
  const managerPinLoaded = managerPinState.venueId === activeVenueId && managerPinState.loaded;
  const managerPin = managerPinLoaded ? managerPinState.pin : null;
  const hasConfiguredManagerPin = Boolean(
    managerPin && /^\d{6}$/.test(managerPin) && managerPin !== DISALLOWED_MANAGER_PIN
  );
  const [isManagerUnlocked, setIsManagerUnlocked] = useState(false);
  const [showManagerPinModal, setShowManagerPinModal] = useState(false);
  const [managerPinInput, setManagerPinInput] = useState('');
  const [managerPinError, setManagerPinError] = useState('');

  const [ticketPendingDelete, setTicketPendingDelete] = useState(null);
  const [deletePinInput, setDeletePinInput] = useState('');
  const [deletePinError, setDeletePinError] = useState('');

  // Settings PIN & Branding forms
  const [currentPinForm, setCurrentPinForm] = useState('');
  const [newPinForm, setNewPinForm] = useState('');
  const [pinUpdateMsg, setPinUpdateMsg] = useState({ type: '', text: '' });
  const [isUpdatingPin, setIsUpdatingPin] = useState(false);
  const isUpdatingPinRef = useRef(false);
  const [brandAccent, setBrandAccent] = useState('#10b981');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [brandingSavedMsg, setBrandingSavedMsg] = useState('');

  const currentDomain = window.Capacitor?.isNativePlatform?.() ? 'https://tapbring.com' : window.location.origin;

  const isRegisteredTicket = (tk) => Boolean(tk?.customerId);

  useEffect(() => {
    const unsubVenues = onValue(ref(db, 'venues'), (snap) => {
      setAllVenuesMap(snap.exists() ? snap.val() : {});
    });
    return () => unsubVenues();
  }, []);

  const portfolioVenues = useMemo(() => {
    const entries = Object.entries(allVenuesMap || {}).map(([id, v]) => ({ id, ...v }));
    if (isGroupAdmin && portfolioId) {
      return entries.filter((v) => v.portfolioId === portfolioId);
    }
    const home = entries.find((v) => v.id === venueId);
    return home ? [home] : [{ id: venueId, name: venueName || venueId, parkingMap, settings: venueSettings }];
  }, [allVenuesMap, isGroupAdmin, portfolioId, venueId, venueName, parkingMap, venueSettings]);

  useEffect(() => {
    if (isGroupAdmin && portfolioVenues.length > 0 && !portfolioVenues.some((v) => v.id === activeVenueId)) {
      setActiveVenueId(portfolioVenues[0].id);
    }
  }, [isGroupAdmin, portfolioVenues, activeVenueId]);

  useEffect(() => {
    if (!activeVenueId) return undefined;

    setParkedCars([]);
    setHistory([]);
    setSelectedMapTicket(null);

    const unsubscribeTickets = onValue(
      query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(activeVenueId)),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          const allTickets = Object.keys(data).map((key) => ({ id: key, ...data[key] })).filter((tk) => tk.venueId === activeVenueId);

          setParkedCars(
            allTickets
              .filter((tk) => tk.status !== 'retrieved')
              .sort((a, b) => ((b.timestamps && b.timestamps.parkedAt) || 0) - ((a.timestamps && a.timestamps.parkedAt) || 0))
          );
          setHistory(
            allTickets
              .filter((tk) => tk.status === 'retrieved')
              .sort((a, b) => ((b.timestamps && b.timestamps.retrievedAt) || 0) - ((a.timestamps && a.timestamps.retrievedAt) || 0))
          );

          const memory = {};
          allTickets.forEach((tk) => {
            if (tk.vehicle?.licensePlate && typeof tk.vehicle.licensePlate === 'string') {
              memory[tk.vehicle.licensePlate.toUpperCase()] = tk;
            }
          });
          setKnownPlates(memory);

          const now = Date.now();
          allTickets.forEach((tk) => {
            const refTime = tk.timestamps?.retrievedAt || tk.timestamps?.parkedAt || 0;
            if (tk.status === 'retrieved' && tk.damagePhotos && refTime > 0 && now - refTime > PHOTO_RETENTION_MS) {
              const photoValues = Object.values(tk.damagePhotos).filter(Boolean);
              const hasLegacyBase64 = photoValues.some((src) => isLegacyDataPhotoUrl(src));
              const hasStorageUrl = photoValues.some((src) => isStoragePhotoUrl(src));
              // Prune legacy base64 blobs from RTDB after 14 days, but preserve short
              // https:// Storage URLs + photoExpiresAt so expired cards render cleanly.
              if (hasLegacyBase64 && !hasStorageUrl) {
                update(ref(db, `tickets/${tk.id}`), { damagePhotos: null });
              }
            }
          });
        } else {
          setParkedCars([]);
          setHistory([]);
        }
      },
      (err) => {
        console.error(`Ticket read error for ${activeVenueId}:`, err);
        setParkedCars([]);
        setHistory([]);
      }
    );

    const unsubscribeSettings = onValue(ref(db, `venues/${activeVenueId}/settings`), (snapshot) => {
      if (snapshot.exists()) {
        const s = snapshot.val();
        setVenueSettings(s);
        setBrandAccent(s.branding?.accentColor || '#10b981');
        setBrandLogoUrl(s.branding?.logoUrl || '');
        setBrandTagline(s.branding?.tagline || '');
      } else {
        set(ref(db, `venues/${activeVenueId}/settings`), DEFAULT_VENUE_SETTINGS);
        setVenueSettings(DEFAULT_VENUE_SETTINGS);
        setBrandAccent('#10b981');
        setBrandLogoUrl('');
        setBrandTagline('');
      }
    });

    const unsubscribeSecrets = onValue(
      ref(db, `venueSecrets/${activeVenueId}/managerPin`),
      (snap) => {
        if (snap.exists()) {
          const saved = String(snap.val()).trim();
          const validPin = /^\d{6}$/.test(saved) && saved !== DISALLOWED_MANAGER_PIN ? saved : null;
          setManagerPinState({ venueId: activeVenueId, pin: validPin, loaded: true });
        } else {
          setManagerPinState({ venueId: activeVenueId, pin: null, loaded: true });
        }
      },
      () => {
        setManagerPinState({ venueId: activeVenueId, pin: null, loaded: true });
      }
    );

    const unsubscribeUsers = onValue(
      query(ref(db, 'users'), orderByChild('venueId'), equalTo(activeVenueId)),
      (snap) => {
        if (snap.exists()) {
          const usersObj = snap.val();
          const staffMap = {};
          Object.entries(usersObj).forEach(([uid, u]) => {
            staffMap[uid] = {
              uid,
              name: u.name || '',
              email: u.email || '',
              phone: u.phone || '',
              role: u.role || '',
              venueId: u.venueId || '',
              activeShift: u.activeShift || null,
              activeShifts: u.activeShifts || null
            };
          });
          setStaffDirectory(staffMap);
        } else {
          setStaffDirectory({});
        }
      },
      (err) => {
        console.error(`Staff read error for ${activeVenueId}:`, err);
        setStaffDirectory({});
      }
    );

    return () => {
      unsubscribeTickets();
      unsubscribeSettings();
      unsubscribeSecrets();
      unsubscribeUsers();
    };
  }, [activeVenueId]);

  const activeVenueObj = allVenuesMap[activeVenueId];
  const activeVenueName = activeVenueObj?.name || (activeVenueId === venueId ? venueName : activeVenueId);
  const activeParkingMap = activeVenueObj?.parkingMap || (activeVenueId === venueId ? parkingMap : []);

  const venuePlanId = venueSettings.planId || (venueSettings.tier === 2 ? 'signature' : 'essential');
  const planMeta = PLAN_LABELS[venuePlanId] || PLAN_LABELS.essential;
  const canLiveMap = hasPlanFeature(venuePlanId, 'liveParkingMap');
  const canMapEditor = hasPlanFeature(venuePlanId, 'floorMapEditor');
  const canStaffRatings = hasPlanFeature(venuePlanId, 'staffRatings');
  const canMultiShift = isPlanAtLeast(venuePlanId, 'boutique');
  const canAnalytics = hasPlanFeature(venuePlanId, 'analyticsReports');
  const canUseWashEv = hasPlanFeature(venuePlanId, 'washEvPipeline');
  const canVipDesk = hasPlanFeature(venuePlanId, 'vipBlackCard');
  const canHostessSync = hasPlanFeature(venuePlanId, 'hostessSync');
  const canMultiEntrance = hasPlanFeature(venuePlanId, 'multiEntranceRouting');
  const canCustomBranding = hasPlanFeature(venuePlanId, 'customBranding');
  const canMultiProperty = isGroupAdmin && Boolean(portfolioId);

  const formatDateTime = (timestamp) => {
    if (!timestamp) return { date: '-', time: '-' };
    const dateObj = new Date(timestamp);
    return {
      date: dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
      time: dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  };

  const occupiedSpots = useMemo(() => parkedCars.map((tk) => tk.parkingSpot).filter(Boolean), [parkedCars]);

  const spotTicketMap = useMemo(() => {
    const map = {};
    parkedCars.forEach((tk) => {
      if (tk.parkingSpot) map[tk.parkingSpot] = tk;
    });
    return map;
  }, [parkedCars]);

  const totalMapSpots = useMemo(
    () => (Array.isArray(activeParkingMap) ? activeParkingMap.reduce((sum, z) => sum + (Array.isArray(z.spots) ? z.spots.length : 0), 0) : 0),
    [activeParkingMap]
  );

  const onShiftStaff = useMemo(() => {
    const SHIFT_TTL_MS = 12 * 60 * 60 * 1000;
    const nowMs = Date.now();
    return Object.entries(staffDirectory).flatMap(([staffUid, s]) => {
      if (s.venueId !== activeVenueId) return [];
      const multi =
        s.activeShifts && typeof s.activeShifts === 'object'
          ? Object.entries(s.activeShifts)
            .filter(([, sh]) => sh && sh.name && (!sh.startedAt || nowMs - sh.startedAt < SHIFT_TTL_MS))
            .map(([sid, sh]) => ({
              ...s,
              staffUid,
              sessionId: sid,
              shiftKey: `${staffUid}_${sid}`,
              activeShift: sh
            }))
          : [];
      if (multi.length > 0) return multi;
      if (s.activeShift?.name && (!s.activeShift.startedAt || nowMs - s.activeShift.startedAt < SHIFT_TTL_MS)) {
        return [{ ...s, staffUid, sessionId: 'single', shiftKey: `${staffUid}_single` }];
      }
      return [];
    });
  }, [staffDirectory, activeVenueId]);

  const ratingStats = useMemo(() => {
    const ratedTickets = history.filter((tk) => tk.valetRating && typeof tk.valetRating.stars === 'number');
    const byValet = {};
    let starSum = 0;
    let fiveStarCount = 0;

    ratedTickets.forEach((tk) => {
      const stars = Number(tk.valetRating.stars) || 0;
      starSum += stars;
      if (stars === 5) fiveStarCount += 1;

      const valetName =
        tk.valetRating.valetName ||
        tk.retrievedByName ||
        tk.parkedByName ||
        staffDirectory[tk.retrievedByUserId]?.name ||
        staffDirectory[tk.parkedByUserId]?.name ||
        'Valet Team';
      const key = valetName.trim().toLowerCase();

      if (!byValet[key]) {
        byValet[key] = { key, name: valetName, count: 0, starSum: 0, fiveStars: 0, compliments: {} };
      }
      byValet[key].count += 1;
      byValet[key].starSum += stars;
      if (stars === 5) byValet[key].fiveStars += 1;

      if (Array.isArray(tk.valetRating.compliments)) {
        tk.valetRating.compliments.forEach((tag) => {
          byValet[key].compliments[tag] = (byValet[key].compliments[tag] || 0) + 1;
        });
      }
    });

    const leaderboard = Object.values(byValet)
      .map((v) => ({
        ...v,
        avg: v.count > 0 ? v.starSum / v.count : 0,
        topCompliments: Object.entries(v.compliments)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
      }))
      .sort((a, b) => b.avg - a.avg || b.count - a.count);

    return {
      totalRatings: ratedTickets.length,
      avgRating: ratedTickets.length > 0 ? starSum / ratedTickets.length : 0,
      fiveStarPct: ratedTickets.length > 0 ? Math.round((fiveStarCount / ratedTickets.length) * 100) : 0,
      leaderboard,
      recentReviews: [...ratedTickets]
        .sort((a, b) => (b.valetRating?.ratedAt || 0) - (a.valetRating?.ratedAt || 0))
        .slice(0, 30)
    };
  }, [history, staffDirectory]);

  const handleSelectSection = (sectionId) => {
    setMobileNavOpen(false);
    if (sectionId === 'settings' && managerPinLoaded && !hasConfiguredManagerPin) {
      setActiveSection('settings');
      return;
    }
    if (MANAGER_PROTECTED_SECTIONS.has(sectionId) && !isManagerUnlocked) {
      setPendingSection(sectionId);
      setManagerPinInput('');
      setManagerPinError('');
      setShowManagerPinModal(true);
      return;
    }
    setActiveSection(sectionId);
  };

  const handleLockManagerSuite = () => {
    setIsManagerUnlocked(false);
    if (MANAGER_PROTECTED_SECTIONS.has(activeSection)) {
      setActiveSection('operations');
    }
  };

  const handleUnlockManagerPanel = (e) => {
    e.preventDefault();
    if (!hasConfiguredManagerPin) {
      setManagerPinError(t('managerPinNotConfiguredErr'));
      return;
    }
    if (managerPinInput.trim() !== managerPin) {
      setManagerPinError(t('verifyErrPin'));
      return;
    }
    setIsManagerUnlocked(true);
    setShowManagerPinModal(false);
    setManagerPinInput('');
    setManagerPinError('');
    setActiveSection(pendingSection || 'metrics');
    setPendingSection(null);
  };

  const handleToggleWash = async (e) => {
    if (!canUseWashEv) return;
    await update(ref(db, `venues/${activeVenueId}/settings`), { carWashEnabled: e.target.checked });
  };

  const handleToggleEv = async (e) => {
    if (!canUseWashEv) return;
    await update(ref(db, `venues/${activeVenueId}/settings`), { evChargingEnabled: e.target.checked });
  };

  const currentLocations = venueSettings.returnLocations || ['Main Entrance'];
  const atSingleEntranceLimit = !canMultiEntrance && currentLocations.length >= 1;

  const handleAddLocation = async () => {
    if (!newLocationInput.trim() || atSingleEntranceLimit) return;
    const locs = [...currentLocations, newLocationInput.trim()];
    await update(ref(db, `venues/${activeVenueId}/settings`), { returnLocations: locs });
    setNewLocationInput('');
  };

  const handleRemoveLocation = async (index) => {
    const locs = [...currentLocations];
    if (locs.length <= 1) return;
    locs.splice(index, 1);
    await update(ref(db, `venues/${activeVenueId}/settings`), { returnLocations: locs });
  };

  const handleAdminDelete = (ticket) => {
    setDeletePinInput('');
    setDeletePinError('');
    setTicketPendingDelete(ticket);
  };

  const handleConfirmPinDelete = async (e) => {
    e.preventDefault();
    if (!ticketPendingDelete) return;
    if (!hasConfiguredManagerPin) {
      setDeletePinError(t('managerPinNotConfiguredErr'));
      return;
    }
    if (deletePinInput.trim() !== managerPin) {
      setDeletePinError(t('verifyErrPin'));
      return;
    }
    await set(ref(db, `tickets/${ticketPendingDelete.id}`), null);
    setTicketPendingDelete(null);
    setDeletePinInput('');
    setDeletePinError('');
  };

  const handleUpdateManagerPin = async (e) => {
    e.preventDefault();
    if (isUpdatingPinRef.current) return;
    setPinUpdateMsg({ type: '', text: '' });

    const nextPin = newPinForm.trim();
    if (hasConfiguredManagerPin && currentPinForm.trim() !== managerPin) {
      setPinUpdateMsg({ type: 'error', text: t('verifyErrPin') });
      return;
    }
    if (!/^\d{6}$/.test(nextPin)) {
      setPinUpdateMsg({ type: 'error', text: t('managerPinFormatErr') });
      return;
    }
    if (nextPin === DISALLOWED_MANAGER_PIN) {
      setPinUpdateMsg({ type: 'error', text: t('managerPinBlockedErr') });
      return;
    }

    isUpdatingPinRef.current = true;
    setIsUpdatingPin(true);
    try {
      await set(ref(db, `venueSecrets/${activeVenueId}/managerPin`), nextPin);
      setCurrentPinForm('');
      setNewPinForm('');
      setPinUpdateMsg({ type: 'success', text: t('cadSaved') });
    } catch (err) {
      setPinUpdateMsg({ type: 'error', text: err?.message || t('verifyErrPin') });
    } finally {
      isUpdatingPinRef.current = false;
      setIsUpdatingPin(false);
    }
  };

  const handleSaveBranding = async (e) => {
    e.preventDefault();
    if (!canCustomBranding) return;
    await set(ref(db, `venues/${activeVenueId}/settings/branding`), {
      accentColor: brandAccent || '#10b981',
      logoUrl: brandLogoUrl.trim(),
      tagline: brandTagline.trim()
    });
    setBrandingSavedMsg(t('maBrandingSaved'));
    setTimeout(() => setBrandingSavedMsg(''), 3000);
  };

  const handleClearStaffShift = async (staffUid, sessionId) => {
    if (!staffUid) return;
    try {
      const staffRec = staffDirectory[staffUid];
      if (sessionId && sessionId !== 'single') {
        await remove(ref(db, `users/${staffUid}/activeShifts/${sessionId}`));
        const remainingCount = Object.keys(staffRec?.activeShifts || {}).filter((k) => k !== sessionId).length;
        if (staffRec?.activeShift && (staffRec.activeShift.sessionId === sessionId || remainingCount === 0)) {
          await remove(ref(db, `users/${staffUid}/activeShift`));
        }
      } else {
        await remove(ref(db, `users/${staffUid}/activeShift`));
      }
    } catch (err) {
      console.error('Failed to clear shift:', err);
    }
  };

  const requestedOrReadyCount = parkedCars.filter(
    (tk) => tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready'
  ).length;
  const freeSpotsCount = Math.max(0, totalMapSpots - occupiedSpots.length);

  const floorNavItems = [
    { id: 'operations', label: t('liveOperations'), icon: Radio, badge: parkedCars.length, tierReq: null },
    {
      id: 'live_map',
      label: t('liveFloorMap'),
      icon: LayoutGrid,
      badge: canLiveMap && totalMapSpots > 0 ? `${occupiedSpots.length}/${totalMapSpots}` : null,
      tierReq: canLiveMap ? null : 'Boutique'
    },
    { id: 'history', label: t('maHistoryTab'), icon: Clock, badge: history.length > 0 ? history.length : null, tierReq: null }
  ];

  const managerNavItems = [
    { id: 'metrics', label: t('metricsTab'), icon: BarChart3, badge: null, tierReq: canAnalytics ? null : 'Signature' },
    {
      id: 'ratings',
      label: t('maValetRatingsTab'),
      icon: Star,
      badge: canStaffRatings && ratingStats.totalRatings > 0 ? ratingStats.avgRating.toFixed(1) : null,
      tierReq: canStaffRatings ? null : 'Boutique'
    },
    { id: 'map_editor', label: t('maLotBlueprintTab'), icon: Map, badge: null, tierReq: canMapEditor ? null : 'Boutique' },
    ...(isGroupAdmin
      ? [{
        id: 'portfolio',
        label: t('maPortfolioHqTab'),
        icon: Building2,
        badge: portfolioVenues.length > 0 ? portfolioVenues.length : null,
        tierReq: null
      }]
      : []),
    { id: 'settings', label: t('settingsTab'), icon: Settings, badge: null, tierReq: null }
  ];

  const renderSidebarContent = () => (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Brand + Property + Group Admin Switcher */}
      <div style={{ padding: sidebarCollapsed ? '18px 10px 14px 10px' : '20px 18px 16px 18px', borderBottom: '1px solid var(--card-border)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: sidebarCollapsed ? 'center' : 'space-between', marginBottom: sidebarCollapsed ? 0 : '14px', gap: '6px' }}>
          {!sidebarCollapsed && <TapbringWordmark size={26} dark={isDark} />}
          <button
            type="button"
            className="ma-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            type="button"
            className="ma-mobile-close"
            onClick={() => setMobileNavOpen(false)}
            aria-label={t('close')}
          >
            <X size={18} />
          </button>
        </div>
        {!sidebarCollapsed && (
          <>
            {canMultiProperty && portfolioVenues.length > 0 ? (
              <select
                className="vibrant-input"
                aria-label={t('epSwitch')}
                value={activeVenueId}
                onChange={(e) => setActiveVenueId(e.target.value)}
                style={{ padding: '7px 10px', marginBottom: '8px', fontWeight: 800, fontSize: '0.9rem', cursor: 'pointer' }}
              >
                {portfolioVenues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name || v.id}
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ fontWeight: 900, fontSize: '1.02rem', color: 'var(--text-main)', lineHeight: 1.25 }}>
                {activeVenueName || activeVenueId}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
              <span
                style={{
                  background: isGroupAdmin ? '#ede9fe' : planMeta.badgeBg,
                  color: isGroupAdmin ? '#6d28d9' : planMeta.badgeColor,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  fontSize: '0.68rem',
                  fontWeight: 900,
                  letterSpacing: '0.5px',
                  textTransform: 'uppercase',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Crown size={11} />
                <span>
                  {isGroupAdmin
                    ? t('maGroupAdminTag', { group: portfolioId })
                    : t('maPlanTag', { plan: planMeta.name })}
                </span>
              </span>
            </div>
          </>
        )}
      </div>

      {/* Navigation Links */}
      <div style={{ padding: sidebarCollapsed ? '14px 8px' : '16px 12px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          {!sidebarCollapsed && <div className="ma-nav-section-label">{t('maFloorOps')}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {floorNavItems.map(({ id, label, icon: Icon, badge, tierReq }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => handleSelectSection(id)}
                className={`ma-nav-btn ${activeSection === id ? 'active' : ''}`}
                style={sidebarCollapsed ? { justifyContent: 'center', padding: '11px 0' } : undefined}
              >
                <span className="inline-icon-row" style={{ gap: '10px', minWidth: 0 }}>
                  <Icon size={18} strokeWidth={2.2} />
                  {!sidebarCollapsed && (
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                  )}
                </span>
                {!sidebarCollapsed && (
                  tierReq ? (
                    <span className="ma-tier-pill">{tierReq}</span>
                  ) : badge !== null && badge !== undefined ? (
                    <span className="ma-nav-badge">{badge}</span>
                  ) : null
                )}
              </button>
            ))}
          </div>
        </div>

        <div>
          {!sidebarCollapsed ? (
            <div className="ma-nav-section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{t('managerPanel')}</span>
              {isManagerUnlocked ? (
                <Unlock size={12} color="var(--accent-green)" />
              ) : (
                <Lock size={12} color="var(--text-muted)" />
              )}
            </div>
          ) : (
            <div style={{ height: '1px', background: 'var(--card-border)', margin: '0 6px 10px 6px' }} />
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {managerNavItems.map(({ id, label, icon: Icon, badge, tierReq }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => handleSelectSection(id)}
                className={`ma-nav-btn ${activeSection === id ? 'active' : ''}`}
                style={sidebarCollapsed ? { justifyContent: 'center', padding: '11px 0' } : undefined}
              >
                <span className="inline-icon-row" style={{ gap: '10px', minWidth: 0 }}>
                  <Icon size={18} strokeWidth={2.2} />
                  {!sidebarCollapsed && (
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                  )}
                </span>
                {!sidebarCollapsed && (
                  tierReq ? (
                    <span className="ma-tier-pill">{tierReq}</span>
                  ) : badge !== null && badge !== undefined ? (
                    <span className="ma-nav-badge" style={id === 'ratings' ? { background: 'rgba(245, 158, 11, 0.16)', color: '#d97706' } : undefined}>
                      {badge}
                    </span>
                  ) : !isManagerUnlocked ? (
                    <Lock size={13} style={{ opacity: 0.45, flexShrink: 0 }} />
                  ) : null
                )}
              </button>
            ))}
          </div>

          {isManagerUnlocked && (
            <button
              type="button"
              onClick={handleLockManagerSuite}
              title={t('lockPanel')}
              aria-label={t('lockPanel')}
              style={{
                width: sidebarCollapsed ? '44px' : '100%',
                height: sidebarCollapsed ? '40px' : undefined,
                marginInline: sidebarCollapsed ? 'auto' : 0,
                marginTop: '10px',
                padding: sidebarCollapsed ? 0 : '8px 12px',
                borderRadius: '10px',
                border: '1px dashed var(--card-border)',
                background: 'transparent',
                color: 'var(--text-muted)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                fontFamily: 'var(--font-ui)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <Lock size={sidebarCollapsed ? 15 : 13} />
              {!sidebarCollapsed && <span>{t('lockPanel')}</span>}
            </button>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div style={{ padding: sidebarCollapsed ? '12px 8px' : '14px 12px', borderTop: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
        <div style={{ display: 'flex', flexDirection: sidebarCollapsed ? 'column' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className="btn-outline"
            title={isDark ? t('lightMode') : t('darkMode')}
            style={{
              flex: sidebarCollapsed ? 'none' : 1,
              width: sidebarCollapsed ? '44px' : undefined,
              height: sidebarCollapsed ? '40px' : undefined,
              padding: sidebarCollapsed ? 0 : '8px 10px',
              fontSize: '0.8rem',
              boxShadow: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            {isDark ? <Sun size={15} color="#f59e0b" /> : <Moon size={15} color="#6366f1" />}
            {!sidebarCollapsed && <span>{isDark ? t('themeLight') : t('themeDark')}</span>}
          </button>
          {!sidebarCollapsed && <LanguageSwitcher />}
        </div>

        {!sidebarCollapsed && (
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, padding: '0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Manager'}
          </div>
        )}

        <button
          type="button"
          onClick={() => signOutAndUnbindPush()}
          className="btn-outline"
          title={t('logout')}
          style={{
            width: sidebarCollapsed ? '44px' : '100%',
            height: sidebarCollapsed ? '40px' : undefined,
            alignSelf: sidebarCollapsed ? 'center' : 'stretch',
            padding: sidebarCollapsed ? 0 : '9px 12px',
            fontSize: '0.82rem',
            boxShadow: 'none',
            borderColor: 'rgba(239, 68, 68, 0.35)',
            color: 'var(--danger-red)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <LogOut size={15} />
          {!sidebarCollapsed && <span>{t('logout')}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="app-container" style={{ padding: 0 }}>
      <style>{`
        .ma-shell {
          display: flex;
          min-height: 100vh;
          width: 100%;
          background: var(--bg-color);
        }
        .ma-sidebar {
       width: 268px;
       flex-shrink: 0;
       background: var(--card-bg);
       border-inline-end: 1px solid var(--card-border);
       position: fixed;
       top: 0;
       bottom: 0;
       inset-inline-start: 0;
       padding-top: env(safe-area-inset-top, 0px);
       padding-bottom: env(safe-area-inset-bottom, 0px);
       box-sizing: border-box;
       z-index: 40;
       overflow-y: auto;
       overflow-x: hidden;
       transition: width 0.2s ease, transform 0.22s ease;
     }
        .ma-sidebar.collapsed {
          width: 74px;
        }
        .ma-main {
       flex: 1;
       min-width: 0;
       margin-inline-start: 268px;
       padding: calc(26px + env(safe-area-inset-top, 0px)) 28px calc(48px + env(safe-area-inset-bottom, 0px)) 28px;
       max-width: calc(100% - 268px);
       width: 100%;
       box-sizing: border-box;
       transition: margin-inline-start 0.2s ease, max-width 0.2s ease;
     }
        .ma-main.collapsed {
          margin-inline-start: 74px;
          max-width: calc(100% - 74px);
        }
        .ma-collapse-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          border-radius: 10px;
          border: 1px solid var(--card-border);
          background: var(--bg-color);
          color: var(--text-muted);
          cursor: pointer;
          flex-shrink: 0;
        }
        .ma-collapse-btn:hover {
          color: var(--text-main);
          border-color: var(--accent-green);
        }
        .ma-nav-section-label {
          font-size: 0.7rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--text-muted);
          padding: 0 10px 8px 10px;
        }
        .ma-nav-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 10px 12px;
          border-radius: 12px;
          border: none;
          background: transparent;
          color: var(--text-muted);
          font-family: var(--font-ui);
          font-size: 0.9rem;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease;
          text-align: start;
        }
        .ma-nav-btn:hover {
          background: rgba(16, 185, 129, 0.08);
          color: var(--text-main);
        }
        .ma-nav-btn.active {
          background: rgba(16, 185, 129, 0.14);
          color: var(--accent-green);
          font-weight: 800;
        }
        .ma-nav-badge {
          background: rgba(16, 185, 129, 0.16);
          color: var(--accent-green);
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 0.72rem;
          font-weight: 800;
          flex-shrink: 0;
        }
        .ma-tier-pill {
          background: rgba(245, 158, 11, 0.14);
          color: #d97706;
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 0.64rem;
          font-weight: 900;
          text-transform: uppercase;
          letter-spacing: 0.4px;
          flex-shrink: 0;
        }
        .ma-mobile-trigger, .ma-mobile-close {
          display: none;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 12px;
          border: 1px solid var(--card-border);
          background: var(--card-bg);
          color: var(--text-main);
          cursor: pointer;
        }
        .ma-mobile-backdrop {
          display: none;
        }
        .ma-kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
          gap: 14px;
          margin-bottom: 22px;
        }
        .ma-kpi-card {
          background: var(--card-bg);
          border: 1px solid var(--card-border);
          border-radius: 16px;
          padding: 16px 18px;
        }
        .ma-ops-split {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 210px;
          gap: 18px;
          align-items: start;
        }
        .ma-shift-rail {
          background: var(--card-bg);
          border: 1px solid var(--card-border);
          border-radius: 16px;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .ma-shift-staff-card {
          position: relative;
          background: var(--bg-color);
          border: 1px solid var(--card-border);
          border-radius: 14px;
          padding: 14px 10px 12px 10px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 6px;
        }
        @media (max-width: 1100px) {
          .ma-ops-split {
            grid-template-columns: 1fr;
          }
          .ma-shift-rail-list {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
            gap: 10px;
          }
        }
        @media (max-width: 920px) {
          .ma-sidebar {
            position: fixed;
            inset-block: 0;
            inset-inline-start: 0;
            transform: translateX(${isRtl ? '100%' : '-100%'});
            transition: transform 0.22s ease;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
          }
          .ma-collapse-btn { display: none; }
          .ma-main.collapsed { margin-inline-start: 0; max-width: 100%; }
          .ma-sidebar.open {
            transform: translateX(0);
          }
          .ma-mobile-trigger, .ma-mobile-close {
            display: inline-flex;
          }
          .ma-mobile-backdrop {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.55);
            backdrop-filter: blur(2px);
            z-index: 35;
          }
          .ma-main {
         margin-inline-start: 0;
         max-width: 100%;
         padding: calc(18px + env(safe-area-inset-top, 0px)) 16px calc(40px + env(safe-area-inset-bottom, 0px)) 16px;
       }
        }
      `}</style>

      <div className="ma-shell">
        {mobileNavOpen && <div className="ma-mobile-backdrop" onClick={() => setMobileNavOpen(false)} />}

        <aside className={`ma-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileNavOpen ? 'open' : ''}`}>
          {renderSidebarContent()}
        </aside>

        <main className={`ma-main ${sidebarCollapsed ? 'collapsed' : ''}`}>
          {/* Top Command Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                className="ma-mobile-trigger"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              <div>
                <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.74rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
                  {t('managementOverview')} {activeVenueName ? `• ${activeVenueName}` : ''}
                </span>
                <h1 className="heading-dashboard" style={{ margin: 0, fontSize: '1.65rem' }}>
                  {activeSection === 'operations' && t('liveOperations')}
                  {activeSection === 'live_map' && t('liveFloorMap')}
                  {activeSection === 'history' && t('maHistoryTab')}
                  {activeSection === 'metrics' && t('metricsTab')}
                  {activeSection === 'ratings' && t('maValetRatingsTab')}
                  {activeSection === 'map_editor' && t('maLotBlueprintTab')}
                  {activeSection === 'portfolio' && t('maPortfolioHqTab')}
                  {activeSection === 'settings' && t('settingsTab')}
                </h1>
              </div>
            </div>

            <button onClick={() => setDraftToEdit({ id: 'new' })} className="btn-green" style={{ width: 'auto', padding: '11px 24px' }}>
              <Plus size={18} strokeWidth={2.5} />
              <span>{t('addVehicleShort')}</span>
            </button>
          </div>

          {managerPinLoaded && !hasConfiguredManagerPin && activeSection !== 'settings' && (
            <div
              role="alert"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBlock: '14px',
                paddingInline: '16px',
                marginBottom: '20px',
                borderRadius: '14px',
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.42)',
                textAlign: 'start'
              }}
            >
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <div className="inline-icon-row" style={{ color: '#d97706', fontWeight: 800, fontSize: '0.9rem', marginBottom: '3px' }}>
                  <ShieldAlert size={17} strokeWidth={2.4} />
                  <span>{t('managerPinUnsetTitle')}</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.45, fontWeight: 500 }}>
                  {t('managerPinUnsetDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('settings')}
                className="btn-green"
                style={{ width: 'auto', minHeight: '44px', paddingBlock: '10px', paddingInline: '16px', whiteSpace: 'nowrap' }}
              >
                <KeyRound size={15} strokeWidth={2.4} />
                <span>{t('managerPinSetNowBtn')}</span>
              </button>
            </div>
          )}

          {/* ===================== SECTION 1: LIVE OPERATIONS + VERTICAL ON-SHIFT RAIL ===================== */}
          {activeSection === 'operations' && (
            <div className="animate-slide-up">
              <div className="ma-kpi-grid">
                <div className="ma-kpi-card">
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('maActiveVehicles')}</div>
                  <div style={{ fontSize: '1.7rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>{parkedCars.length}</div>
                </div>
                <div className="ma-kpi-card">
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--danger-red)', textTransform: 'uppercase' }}>{t('maRequestedReady')}</div>
                  <div style={{ fontSize: '1.7rem', fontWeight: 900, color: requestedOrReadyCount > 0 ? 'var(--danger-red)' : 'var(--text-main)', marginTop: '4px' }}>
                    {requestedOrReadyCount}
                  </div>
                </div>
                <div className="ma-kpi-card">
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>{t('maAvailableSpots')}</div>
                  <div style={{ fontSize: '1.7rem', fontWeight: 900, color: 'var(--accent-green)', marginTop: '4px' }}>
                    {freeSpotsCount} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 700 }}>/ {totalMapSpots}</span>
                  </div>
                </div>
                <div className="ma-kpi-card">
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-blue)', textTransform: 'uppercase' }}>
                    {canMultiShift ? t('onShiftNow') : t('maValetStand')}
                  </div>
                  <div style={{ fontSize: '1.7rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>
                    {canMultiShift ? onShiftStaff.length : t('maActiveCount')}
                  </div>
                </div>
              </div>

              <div className={canMultiShift ? 'ma-ops-split' : undefined}>
                <div style={{ overflowX: 'auto', minWidth: 0 }}>
                  <table className="luxury-table">
                    <thead>
                      <tr>
                        <th>{t('vehicle')}</th>
                        <th>{t('plateCol')}</th>
                        <th>{t('spot')}</th>
                        <th>{t('valetStaffCol')}</th>
                        <th>{t('valetStatus')}</th>
                        {canUseWashEv && <th>{t('servicesCol')}</th>}
                        <th>{t('timeParkedCol')}</th>
                        <th>{t('actionsCol')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parkedCars.map((tk) => {
                        const { time } = formatDateTime(tk.timestamps?.parkedAt);
                        return (
                          <tr
                            key={tk.id}
                            data-ticket-id={tk.id}
                            style={
                              focusedTicketId === tk.id
                                ? { background: 'rgba(52, 211, 153, 0.18)', outline: '2px solid #34d399', outlineOffset: '-2px' }
                                : undefined
                            }
                          >
                            <td style={{ color: 'var(--text-main)', fontWeight: 700 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span>{tk.vehicle?.make || t('draftTicket')} {tk.vehicle?.model || ''}</span>
                                {canVipDesk && tk.isVipMember && (
                                  <span
                                    className="inline-icon-row"
                                    style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#d97706', padding: '2px 7px', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 900 }}
                                  >
                                    <Crown size={11} />
                                    <span>VIP</span>
                                  </span>
                                )}
                                {canHostessSync && (tk.tableNumber || tk.billSyncStatus) && (
                                  <span
                                    style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6', padding: '2px 7px', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 900 }}
                                  >
                                    {tk.tableNumber ? `${t('table')} ${tk.tableNumber}` : t('preStaging')}
                                  </span>
                                )}
                                {tk.roomNumber && (
                                  <span style={{ background: '#ede9fe', color: '#6d28d9', padding: '2px 7px', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 900 }}>
                                    {t('roomBadge', { room: tk.roomNumber })}
                                  </span>
                                )}
                                {tk.noQrMode && (
                                  <span style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', padding: '2px 7px', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 900 }}>
                                    {t('noQrModeBadge')}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ fontWeight: 600 }}>{tk.vehicle?.licensePlate || '-'}</td>
                            <td style={{ fontWeight: 800 }}>{tk.parkingSpot || '-'}</td>
                            <td>
                              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                                {tk.parkedByName || staffDirectory[tk.parkedByUserId]?.name || staffDirectory[tk.parkedByUserId]?.email || '-'}
                              </div>
                              {tk.parkedByPhone && (
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }} dir="ltr">
                                  {tk.parkedByPhone}
                                </div>
                              )}
                            </td>
                            <td>
                              {tk.status === 'draft' && <span className="status-badge status-draft">{t('draftTicket')}</span>}
                              {tk.status === 'parked' && <span className="status-badge status-parked">{t('parked')}</span>}
                              {tk.status === 'requested' && <span className="status-badge status-requested">{t('requested')}</span>}
                              {tk.status === 'incoming' && <span className="status-badge status-incoming">{t('onTheWayShort')}</span>}
                              {tk.status === 'ready' && <span className="status-badge status-ready">{t('waitingAtDoor')}</span>}
                            </td>
                            {canUseWashEv && (
                              <td>
                                {!tk.wantsWash && !tk.wantsEvCharge && <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('notOrdered')}</span>}
                                {tk.wantsWash && tk.washStatus === 'queued' && <span className="status-badge wash-queued">{t('washQueued')}</span>}
                                {tk.wantsWash && tk.washStatus === 'washing' && <span className="status-badge wash-washing">{t('washingInProgress')}</span>}
                                {tk.wantsWash && tk.washStatus === 'completed' && <span className="status-badge wash-completed">{t('washCompleted')}</span>}
                                {tk.wantsEvCharge && (
                                  <div style={{ marginTop: tk.wantsWash ? '6px' : 0 }}>
                                    <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: '0.74rem', padding: '3px 8px' }}>
                                      {tk.evStatus === 'completed' ? (
                                        <><BatteryCharging size={13} strokeWidth={2.4} /><span>{t('evChargeCompleted')}</span></>
                                      ) : tk.evStatus === 'charging' ? (
                                        <><Zap size={13} strokeWidth={2.4} /><span>{t('chargingNow')}</span></>
                                      ) : (
                                        <><Zap size={13} strokeWidth={2.4} /><span>{t('evChargeQueued')}</span></>
                                      )}
                                    </span>
                                  </div>
                                )}
                              </td>
                            )}
                            <td style={{ fontWeight: 500 }}>{tk.status === 'draft' ? '-' : time}</td>
                            <td>
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <button onClick={() => setDraftToEdit(tk)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>{t('editBtn')}</button>
                                {tk.status === 'parked' && (
                                  <button
                                    type="button"
                                    onClick={() => openDeskSummonModal(tk)}
                                    className="btn-green"
                                    style={{ padding: '6px 11px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto' }}
                                  >
                                    <Car size={13} />
                                    <span>{t('summonFromDeskBtn')}</span>
                                  </button>
                                )}
                                {isRegisteredTicket(tk) ? (
                                  <button
                                    onClick={() => setVerifyModalTicket(tk)}
                                    className="btn-outline"
                                    title={t('maVerifyPinTitle')}
                                    style={{
                                      padding: '6px 11px',
                                      fontSize: '0.78rem',
                                      boxShadow: 'none',
                                      width: 'auto',
                                      borderColor: '#f59e0b',
                                      color: '#d97706',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                  >
                                    <Lock size={13} />
                                    <span>{t('maVerifyPinBtn')}</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => setQrModalTicket(tk.id)}
                                    className="btn-outline"
                                    style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}
                                  >
                                    QR
                                  </button>
                                )}
                                {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 && (
                                  <button
                                    onClick={() => setInspectTicket(tk)}
                                    className="btn-outline"
                                    title={t('arrivalInspectionTitle')}
                                    style={{ padding: '6px 10px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', display: 'inline-flex', alignItems: 'center' }}
                                  >
                                    <ShieldCheck size={15} strokeWidth={2.3} />
                                  </button>
                                )}
                                <button onClick={() => handleAdminDelete(tk)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>{t('delBtn')}</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {parkedCars.length === 0 && (
                        <tr><td colSpan={canUseWashEv ? 8 : 7} style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noCarsOnSite')}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Vertical On-Shift Staff Side Panel */}
                {canMultiShift && (
                  <aside className="ma-shift-rail">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', paddingBottom: '8px', borderBottom: '1px solid var(--card-border)' }}>
                      <span className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 900, color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                        <User size={13} strokeWidth={2.5} />
                        <span>{t('onShiftNow')}</span>
                      </span>
                      <span className="ma-nav-badge">{onShiftStaff.length}</span>
                    </div>

                    {onShiftStaff.length === 0 ? (
                      <div style={{ padding: '18px 8px', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {t('maNoShiftStaff')}
                      </div>
                    ) : (
                      <div className="ma-shift-rail-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {onShiftStaff.map((s) => (
                          <div key={s.shiftKey} className="ma-shift-staff-card">
                            <button
                              type="button"
                              onClick={() => handleClearStaffShift(s.staffUid, s.sessionId)}
                              title={t('maRemoveFromShift')}
                              aria-label={t('maRemoveFromShift')}
                              style={{
                                position: 'absolute',
                                top: '6px',
                                insetInlineEnd: '6px',
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-muted)',
                                cursor: 'pointer',
                                padding: '2px',
                                display: 'inline-flex',
                                alignItems: 'center'
                              }}
                            >
                              <X size={13} strokeWidth={2.5} />
                            </button>

                            <div
                              style={{
                                width: '44px',
                                height: '44px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.14)',
                                border: '1.5px solid rgba(16, 185, 129, 0.45)',
                                color: 'var(--accent-green)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              <User size={21} strokeWidth={2.3} />
                            </div>

                            <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-main)', lineHeight: 1.25, wordBreak: 'break-word' }}>
                              {s.activeShift.name}
                            </div>

                            {s.activeShift.phone && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }} dir="ltr">
                                {s.activeShift.phone}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* ===================== SECTION 2: LIVE VISUAL PARKING MAP (BOUTIQUE+) ===================== */}
          {activeSection === 'live_map' && (
            !canLiveMap ? (
              <PlanGateCard
                currentPlanId={venuePlanId}
                requiredPlanId="boutique"
                featureTitle={t('gateLiveMapTitle')}
                featureDescription={t('gateLiveMapDesc')}
              />
            ) : (
              <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '12px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '0.8rem', fontWeight: 700 }}>
                    <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#94a3b8' }} /> {t('mapLegendFree')} ({freeSpotsCount})</span>
                    <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981' }} /> {t('parked')}</span>
                    <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444' }} /> {t('requested')}</span>
                    <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f59e0b' }} /> {t('transitReady')}</span>
                  </div>
                </div>

                <CustomLotBlueprint
                  mode="live"
                  parkingMap={activeParkingMap}
                  spotTicketMap={spotTicketMap}
                  isDark={isDark}
                  canUseMultiZone={canMultiEntrance}
                  onSelectOccupiedSpot={(tk) => setSelectedMapTicket(tk)}
                  onSelectEmptySpot={() => setDraftToEdit({ id: 'new' })}
                />
              </div>
            )
          )}

          {/* ===================== SECTION 2B: COMPLETED VEHICLE HISTORY (ALL PLANS) ===================== */}
          {activeSection === 'history' && (() => {
            const q = historySearch.trim().toLowerCase();
            const slaMins = Number(venueSettings.slaTargetMinutes ?? 5);
            const slaMs = slaMins * 60 * 1000;

            const filteredList = history.filter((tk) => {
              if (!showAllHistoryDates) {
                const refTs = tk.timestamps?.retrievedAt || tk.timestamps?.parkedAt;
                if (!refTs || getLocalDateKey(refTs) !== historyDate) return false;
              }
              if (!q) return true;
              const parkedName = (tk.parkedByName || staffDirectory[tk.parkedByUserId]?.name || '').toLowerCase();
              const deliveredName = (tk.retrievedByName || staffDirectory[tk.retrievedByUserId]?.name || '').toLowerCase();
              return (
                (tk.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
                (tk.vehicle?.make || '').toLowerCase().includes(q) ||
                (tk.vehicle?.model || '').toLowerCase().includes(q) ||
                (tk.parkingSpot || '').toLowerCase().includes(q) ||
                (tk.roomNumber || '').toLowerCase().includes(q) || (tk.guestName || '').toLowerCase().includes(q) ||
                parkedName.includes(q) ||
                deliveredName.includes(q)
              );
            });

            return (
              <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="editor-card" style={{ marginBottom: 0, display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '400px' }}>
                    <Search size={15} style={{ position: 'absolute', top: '50%', insetInlineStart: '12px', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      className="vibrant-input"
                      style={{ marginBottom: 0, paddingInlineStart: '34px' }}
                      placeholder={t('maSearchHistoryPh')}
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="date"
                      className="vibrant-input"
                      style={{ width: 'auto', marginBottom: 0, padding: '8px 12px' }}
                      value={historyDate}
                      onChange={(e) => { setHistoryDate(e.target.value); setShowAllHistoryDates(false); }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAllHistoryDates((prev) => !prev)}
                      className={showAllHistoryDates ? 'btn-green' : 'btn-outline'}
                      style={{ width: 'auto', padding: '9px 14px', fontSize: '0.82rem', boxShadow: 'none' }}
                    >
                      {showAllHistoryDates ? t('showingAllTime') : t('viewAllDates')}
                    </button>
                  </div>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table className="luxury-table">
                    <thead>
                      <tr>
                        <th>{t('vehicle')}</th>
                        <th>{t('plateCol')}</th>
                        <th>{t('spot')}</th>
                        <th>{t('valetStaffCol')}</th>
                        <th>{t('date')}</th>
                        <th>{t('maDeliveredCol')}</th>
                        <th>{t('retrievalTimeCol')}</th>
                        <th>{t('epColRating')}</th>
                        <th>{t('inspectionCol')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map((tk) => {
                        const arrivedDt = formatDateTime(tk.timestamps?.parkedAt);
                        const deliveredDt = formatDateTime(tk.timestamps?.retrievedAt);
                        const retrievedAt = tk.timestamps?.retrievedAt || 0;
                        const readyAt = tk.timestamps?.readyAt || 0;
                        const requestedAt = tk.timestamps?.requestedAt || 0;
                        const valetDoneAt = readyAt > requestedAt ? readyAt : retrievedAt;
                        const ms = valetDoneAt > requestedAt && requestedAt > 0 ? valetDoneAt - requestedAt : 0;
                        const totalSecs = Math.floor(ms / 1000);
                        const mins = Math.floor(totalSecs / 60);
                        const secs = totalSecs % 60;
                        const guestWaitMs = readyAt > 0 && retrievedAt > readyAt ? retrievedAt - readyAt : 0;
                        const guestWaitMins = Math.floor(guestWaitMs / 60000);
                        const guestWaitSecs = Math.floor((guestWaitMs % 60000) / 1000);
                        const parkedName = tk.parkedByName || staffDirectory[tk.parkedByUserId]?.name || staffDirectory[tk.parkedByUserId]?.email || '-';
                        const deliveredName = tk.retrievedByName || staffDirectory[tk.retrievedByUserId]?.name || '';

                        return (
                          <tr key={tk.id}>
                            <td style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                              {tk.vehicle?.make || '-'} {tk.vehicle?.model || ''}
                            </td>
                            <td style={{ fontWeight: 700 }}>{tk.vehicle?.licensePlate || '-'}</td>
                            <td style={{ fontWeight: 700 }}>{tk.parkingSpot || '-'}</td>
                            <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                              <div><strong style={{ color: 'var(--text-main)' }}>{parkedName}</strong></div>
                              {deliveredName && deliveredName !== parkedName && (
                                <div style={{ fontSize: '0.74rem' }}>{t('deliveredByLabel')}: {deliveredName}</div>
                              )}
                            </td>
                            <td style={{ fontWeight: 500, fontSize: '0.84rem' }}>{arrivedDt.date}</td>
                            <td style={{ fontWeight: 600, fontSize: '0.84rem' }}>{deliveredDt.time}</td>
                            <td style={{ fontWeight: 800 }}>
                              <div style={{ color: ms > slaMs ? 'var(--danger-red)' : 'var(--accent-green)' }}>
                                {ms > 0 ? `${mins}m ${secs}s` : '-'}
                              </div>
                              {guestWaitMs >= 30000 && (
                                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                  {t('maGuestPickupWait', { m: guestWaitMins, s: guestWaitSecs })}
                                </div>
                              )}
                            </td>
                            <td>
                              {tk.valetRating ? (
                                <span className="inline-icon-row" style={{ color: '#f59e0b', fontWeight: 800, fontSize: '0.84rem' }}>
                                  <Star size={14} fill="#f59e0b" color="#f59e0b" />
                                  <span>{tk.valetRating.stars}.0</span>
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>-</span>
                              )}
                            </td>
                            <td>
                              {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setInspectTicket(tk)}
                                  className="btn-outline"
                                  style={{ padding: '5px 10px', fontSize: '0.76rem', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                >
                                  <ShieldCheck size={14} strokeWidth={2.3} />
                                  <span>{Object.keys(tk.damagePhotos).length}/4</span>
                                </button>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredList.length === 0 && (
                        <tr><td colSpan="9" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noCompletedRetrievals')}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* ===================== SECTION 3: EXECUTIVE ANALYTICS & PAYOUTS (SIGNATURE+) ===================== */}
          {activeSection === 'metrics' && isManagerUnlocked && (
            !canAnalytics ? (
              <PlanGateCard
                currentPlanId={venuePlanId}
                requiredPlanId="signature"
                featureTitle={t('gateAnalyticsTitle')}
                featureDescription={t('gateAnalyticsDesc')}
              />
            ) : (() => {
              const tipFeePct = Number(venueSettings.tipFeePercent ?? 5);
              const washFeePct = Number(venueSettings.washFeePercent ?? 5);
              const evFeePct = Number(venueSettings.evFeePercent ?? 5);

              const filteredHistory = showAllMetricsDates
                ? history
                : history.filter((tk) => {
                  const refTs = tk.timestamps?.retrievedAt || tk.timestamps?.parkedAt;
                  return refTs ? getLocalDateKey(refTs) === selectedPayoutDate : false;
                });

              let grossTipsTotal = 0;
              let grossWashTotal = 0;
              let grossEvTotal = 0;
              const valetBuckets = {};

              filteredHistory.forEach((tk) => {
                const valetUid = tk.retrievedByUserId || tk.parkedByUserId || 'team';
                const staffRec = staffDirectory[valetUid];
                const valetName = tk.retrievedByName || tk.parkedByName || staffRec?.name || staffRec?.email || 'Valet Team';
                const bucketKey = valetName.trim().toLowerCase();

                if (!valetBuckets[bucketKey]) {
                  valetBuckets[bucketKey] = { uid: bucketKey, name: valetName, cars: 0, grossTips: 0, netTips: 0 };
                }
                valetBuckets[bucketKey].cars += 1;

                if (tk.tippedAmount) {
                  const gross = Number(tk.tippedAmount) || 0;
                  const net = +(gross * (1 - tipFeePct / 100)).toFixed(2);
                  grossTipsTotal += gross;
                  valetBuckets[bucketKey].grossTips += gross;
                  valetBuckets[bucketKey].netTips = +(valetBuckets[bucketKey].netTips + net).toFixed(2);
                }
                if (tk.washPaid || tk.wantsWash) grossWashTotal += Number(tk.washTransaction?.amount ?? venueSettings.carWashPrice ?? 25);
                if (tk.evPaid || tk.wantsEvCharge) grossEvTotal += Number(tk.evTransaction?.amount ?? venueSettings.evChargingPrice ?? 20);
              });

              const netTipsTotal = +(grossTipsTotal * (1 - tipFeePct / 100)).toFixed(2);
              const netWashRev = +(grossWashTotal * (1 - washFeePct / 100)).toFixed(2);
              const netEvRev = +(grossEvTotal * (1 - evFeePct / 100)).toFixed(2);
              const valetRows = Object.values(valetBuckets).sort((a, b) => b.netTips - a.netTips);

              return (
                <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <div className="editor-card" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                      <div>
                        <h3 className="inline-icon-row" style={{ margin: 0, fontWeight: 900, fontSize: '1.35rem' }}>
                          <Banknote size={22} strokeWidth={2.2} color="var(--accent-green)" />
                          <span>{t('dailyTipPayouts')}</span>
                        </h3>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          type="date"
                          className="vibrant-input"
                          style={{ width: 'auto', marginBottom: 0, padding: '8px 12px' }}
                          value={selectedPayoutDate}
                          onChange={(e) => { setSelectedPayoutDate(e.target.value); setShowAllMetricsDates(false); }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAllMetricsDates((prev) => !prev)}
                          className={showAllMetricsDates ? 'btn-green' : 'btn-outline'}
                          style={{ width: 'auto', padding: '9px 14px', fontSize: '0.82rem', boxShadow: 'none' }}
                        >
                          {showAllMetricsDates ? t('showingAllTime') : t('viewAllDates')}
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                      <div style={{ background: 'var(--bg-color)', border: '1.5px solid var(--accent-green)', borderRadius: '14px', padding: '14px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>{t('totalNetTipsToPay')}</div>
                        <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>${netTipsTotal.toFixed(2)}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('grossTipsCol')}: ${grossTipsTotal.toFixed(2)}</div>
                      </div>
                      <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('carsDelivered')}</div>
                        <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>{filteredHistory.length}</div>
                      </div>
                      <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('venueNetWashEv')}</div>
                        <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--accent-blue)', marginTop: '4px' }}>${(netWashRev + netEvRev).toFixed(2)}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('wash')} ${netWashRev.toFixed(2)} • EV ${netEvRev.toFixed(2)}</div>
                      </div>
                    </div>

                    {valetRows.length > 0 && (
                      <div style={{ overflowX: 'auto', border: '1px solid var(--card-border)', borderRadius: '12px' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead>
                            <tr>
                              <th>{t('valetStaffCol')}</th>
                              <th>{t('carsHandledCol')}</th>
                              <th>{t('grossTipsCol')}</th>
                              <th>{t('netPayoutCol')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {valetRows.map((v) => (
                              <tr key={v.uid}>
                                <td style={{ fontWeight: 800 }}>{v.name}</td>
                                <td style={{ fontWeight: 600 }}>{v.cars}</td>
                                <td style={{ fontWeight: 600, color: 'var(--text-muted)' }}>${v.grossTips.toFixed(2)}</td>
                                <td style={{ fontWeight: 900, color: 'var(--accent-green)', fontSize: '1.02rem' }}>${v.netTips.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table className="luxury-table">
                      <thead>
                        <tr>
                          <th>{t('vehicle')}</th>
                          <th>{t('plateCol')}</th>
                          <th>{t('valetStaffCol')}</th>
                          <th>{t('date')}</th>
                          <th>{t('servicesCol')}</th>
                          <th>{t('netTipCol')}</th>
                          <th>{t('epColRating')}</th>
                          <th>{t('retrievalTimeCol')}</th>
                          <th>{t('inspectionCol')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredHistory.map((tk) => {
                          const { date } = formatDateTime(tk.timestamps?.parkedAt);
                          const retrievedAt = tk.timestamps?.retrievedAt || 0;
                          const readyAt = tk.timestamps?.readyAt || 0;
                          const requestedAt = tk.timestamps?.requestedAt || 0;
                          const valetDoneAt = readyAt > requestedAt ? readyAt : retrievedAt;
                          const ms = valetDoneAt > requestedAt && requestedAt > 0 ? valetDoneAt - requestedAt : 0;
                          const totalSecs = Math.floor(ms / 1000);
                          const mins = Math.floor(totalSecs / 60);
                          const secs = totalSecs % 60;
                          const guestWaitMs = readyAt > 0 && retrievedAt > readyAt ? retrievedAt - readyAt : 0;
                          const guestWaitMins = Math.floor(guestWaitMs / 60000);
                          const guestWaitSecs = Math.floor((guestWaitMs % 60000) / 1000);
                          const parkedName = tk.parkedByName || staffDirectory[tk.parkedByUserId]?.name || staffDirectory[tk.parkedByUserId]?.email || '-';
                          const deliveredName = tk.retrievedByName || staffDirectory[tk.retrievedByUserId]?.name || '';
                          const netTip = tk.tippedAmount ? +(Number(tk.tippedAmount) * (1 - tipFeePct / 100)).toFixed(2) : 0;
                          const slaMins = Number(venueSettings.slaTargetMinutes ?? 5);
                          const slaMs = slaMins * 60 * 1000;

                          return (
                            <tr key={tk.id}>
                              <td style={{ color: 'var(--text-main)', fontWeight: 700 }}>{tk.vehicle?.make || '-'} {tk.vehicle?.model || ''}</td>
                              <td style={{ fontWeight: 600 }}>{tk.vehicle?.licensePlate || ''}</td>
                              <td style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                <div><strong style={{ color: 'var(--text-main)' }}>{parkedName}</strong></div>
                                {deliveredName && deliveredName !== parkedName && (
                                  <div style={{ fontSize: '0.75rem' }}>{t('deliveredByLabel')}: {deliveredName}</div>
                                )}
                              </td>
                              <td style={{ fontWeight: 500 }}>{date}</td>
                              <td style={{ fontWeight: 700, color: tk.washPaid || tk.wantsWash || tk.evPaid || tk.wantsEvCharge ? '#0ea5e9' : 'var(--text-muted)' }}>
                                {!(tk.washPaid || tk.wantsWash) && !(tk.evPaid || tk.wantsEvCharge) ? '-' : (
                                  <span className="inline-icon-row" style={{ gap: '6px' }}>
                                    {(tk.washPaid || tk.wantsWash) && <><Droplets size={13} /><span>{t('wash')}</span></>}
                                    {(tk.washPaid || tk.wantsWash) && (tk.evPaid || tk.wantsEvCharge) && <span>+</span>}
                                    {(tk.evPaid || tk.wantsEvCharge) && <><Zap size={13} color="#f59e0b" /><span style={{ color: '#d97706' }}>EV</span></>}
                                  </span>
                                )}
                              </td>
                              <td style={{ fontWeight: 800, color: 'var(--accent-green)' }}>
                                {tk.tippedAmount ? `$${netTip.toFixed(2)}` : '-'}
                              </td>
                              <td>
                                {tk.valetRating ? (
                                  <span className="inline-icon-row" style={{ color: '#f59e0b', fontWeight: 800, fontSize: '0.84rem' }}>
                                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                                    <span>{tk.valetRating.stars}.0</span>
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>-</span>
                                )}
                              </td>
                              <td style={{ fontWeight: 800 }}>
                                <div style={{ color: ms > slaMs ? 'var(--danger-red)' : 'var(--accent-green)' }}>
                                  {ms > 0 ? `${mins}m ${secs}s` : '-'}
                                </div>
                                {guestWaitMs >= 30000 && (
                                  <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                    {t('maGuestPickupWait', { m: guestWaitMins, s: guestWaitSecs })}
                                  </div>
                                )}
                              </td>
                              <td>
                                {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 ? (() => {
                                  const daysLeft = getPhotoDaysRemaining(tk);
                                  const isExpired = daysLeft !== null && daysLeft <= 0;
                                  const photoCount = Object.keys(tk.damagePhotos).length;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => setInspectTicket(tk)}
                                      className="btn-outline"
                                      style={{
                                        padding: '5px 10px',
                                        fontSize: '0.76rem',
                                        boxShadow: 'none',
                                        borderColor: isExpired ? '#f59e0b' : 'var(--accent-blue)',
                                        color: isExpired ? '#d97706' : 'var(--accent-blue)',
                                        whiteSpace: 'nowrap',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        fontVariantNumeric: 'tabular-nums'
                                      }}
                                    >
                                      <ShieldCheck size={14} strokeWidth={2.3} />
                                      <span>
                                        {isExpired
                                          ? `${photoCount}/4 (${t('photoExpiredShort')})`
                                          : `${photoCount}/4 (${Math.max(1, daysLeft || 1)}d)`}
                                      </span>
                                    </button>
                                  );
                                })() : (
                                  <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {filteredHistory.length === 0 && (
                          <tr><td colSpan="9" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noCompletedRetrievals')}</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()
          )}

          {/* ===================== SECTION 4: STAFF & VALET RATINGS (BOUTIQUE+) ===================== */}
          {activeSection === 'ratings' && isManagerUnlocked && (
            !canStaffRatings ? (
              <PlanGateCard
                currentPlanId={venuePlanId}
                requiredPlanId="boutique"
                featureTitle={t('gateRatingsTitle')}
                featureDescription={t('gateRatingsDesc')}
              />
            ) : (
              <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div className="ma-kpi-grid" style={{ marginBottom: 0 }}>
                  <div className="ma-kpi-card" style={{ borderColor: '#f59e0b' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase' }}>{t('maPropertyAvg')}</div>
                    <div className="inline-icon-row" style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px', gap: '8px' }}>
                      <Star size={24} fill="#f59e0b" color="#f59e0b" />
                      <span>{ratingStats.totalRatings > 0 ? ratingStats.avgRating.toFixed(2) : '—'}</span>
                    </div>
                  </div>
                  <div className="ma-kpi-card">
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('maTotalReviews')}</div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>{ratingStats.totalRatings}</div>
                  </div>
                  <div className="ma-kpi-card">
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>{t('maFiveStarPct')}</div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--accent-green)', marginTop: '4px' }}>{ratingStats.fiveStarPct}%</div>
                  </div>
                </div>

                <div className="editor-card" style={{ marginBottom: 0 }}>
                  <h3 className="inline-icon-row" style={{ margin: '0 0 16px 0', fontWeight: 900, fontSize: '1.25rem' }}>
                    <Award size={20} color="#f59e0b" />
                    <span>{t('maLeaderboardTitle')}</span>
                  </h3>
                  {ratingStats.leaderboard.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', margin: 0, padding: '20px 0', textAlign: 'center', fontWeight: 500 }}>
                      {t('maNoRatingsYet')}
                    </p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="luxury-table" style={{ boxShadow: 'none' }}>
                        <thead>
                          <tr>
                            <th>{t('valetStaffCol')}</th>
                            <th>{t('epColRating')}</th>
                            <th>{t('maTotalReviews')}</th>
                            <th>{t('maFiveStarPct')}</th>
                            <th>{t('maRecentFeedback')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ratingStats.leaderboard.map((v) => (
                            <tr key={v.key}>
                              <td style={{ fontWeight: 800 }}>{v.name}</td>
                              <td>
                                <span className="inline-icon-row" style={{ color: '#f59e0b', fontWeight: 900 }}>
                                  <Star size={15} fill="#f59e0b" color="#f59e0b" />
                                  <span>{v.avg.toFixed(2)}</span>
                                </span>
                              </td>
                              <td style={{ fontWeight: 700 }}>{v.count}</td>
                              <td style={{ fontWeight: 800, color: 'var(--accent-green)' }}>
                                {Math.round((v.fiveStars / v.count) * 100)}%
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                  {v.topCompliments.length > 0 ? v.topCompliments.map(([tag, cnt]) => (
                                    <span key={tag} style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--accent-green)', padding: '3px 9px', borderRadius: '999px', fontSize: '0.73rem', fontWeight: 800 }}>
                                      {COMPLIMENT_KEY_MAP[tag] ? t(COMPLIMENT_KEY_MAP[tag]) : tag} ({cnt})
                                    </span>
                                  )) : <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>-</span>}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {ratingStats.recentReviews.length > 0 && (
                  <div className="editor-card" style={{ marginBottom: 0 }}>
                    <h3 className="inline-icon-row" style={{ margin: '0 0 16px 0', fontWeight: 900, fontSize: '1.2rem' }}>
                      <MessageSquare size={19} color="var(--accent-blue)" />
                      <span>{t('maRecentFeedback')}</span>
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                      {ratingStats.recentReviews.map((tk) => {
                        const { date, time } = formatDateTime(tk.valetRating?.ratedAt);
                        return (
                          <div key={tk.id} style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                              <strong style={{ fontSize: '0.92rem' }}>{tk.valetRating?.valetName || tk.retrievedByName || tk.parkedByName || t('teamMember')}</strong>
                              <span className="inline-icon-row" style={{ color: '#f59e0b', fontWeight: 900, fontSize: '0.86rem' }}>
                                <Star size={14} fill="#f59e0b" color="#f59e0b" />
                                <span>{tk.valetRating?.stars}.0</span>
                              </span>
                            </div>
                            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '8px' }}>
                              {tk.vehicle?.make} {tk.vehicle?.model} ({tk.vehicle?.licensePlate}) • {date} {time}
                            </div>
                            {Array.isArray(tk.valetRating?.compliments) && tk.valetRating.compliments.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: tk.valetRating?.comment ? '8px' : 0 }}>
                                {tk.valetRating.compliments.map((c) => (
                                  <span key={c} style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--accent-green)', padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 800 }}>
                                    {COMPLIMENT_KEY_MAP[c] ? t(COMPLIMENT_KEY_MAP[c]) : c}
                                  </span>
                                ))}
                              </div>
                            )}
                            {tk.valetRating?.comment && (
                              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.45, fontWeight: 500 }}>
                                &ldquo;{tk.valetRating.comment}&rdquo;
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* ===================== SECTION 5: CUSTOM LOT BLUEPRINT STUDIO (BOUTIQUE+) ===================== */}
          {activeSection === 'map_editor' && isManagerUnlocked && (
            !canMapEditor ? (
              <PlanGateCard
                currentPlanId={venuePlanId}
                requiredPlanId="boutique"
                featureTitle={t('gateMapEditorTitle')}
                featureDescription={t('gateMapEditorDesc')}
              />
            ) : (
              <div className="animate-slide-up">
                <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '18px', fontSize: '0.94rem', fontWeight: 500 }}>
                  {t('maBlueprintHint')}
                </p>
                <CustomLotBlueprint
                  mode="editor"
                  parkingMap={activeParkingMap}
                  spotTicketMap={spotTicketMap}
                  isDark={isDark}
                  canUseMultiZone={canMultiEntrance}
                  onSaveMap={async (cleanPayload) => {
                    await set(ref(db, `venues/${activeVenueId}/parkingMap`), cleanPayload);
                  }}
                />
              </div>
            )
          )}

          {/* ===================== SECTION 6: ENTERPRISE PORTFOLIO HQ (GROUP ADMIN ONLY) ===================== */}
          {activeSection === 'portfolio' && isManagerUnlocked && isGroupAdmin && (
            <EnterprisePortfolioView
              portfolioVenues={portfolioVenues}
              activeVenueId={activeVenueId}
              activeVenueName={activeVenueName}
              activeVenueSettings={venueSettings}
              portfolioId={portfolioId}
              onSwitchVenue={(nextId) => {
                setActiveVenueId(nextId);
              }}
            />
          )}

          {/* ===================== SECTION 7: SETTINGS (PIN PROTECTED + 5-PLAN GATING) ===================== */}
          {activeSection === 'settings' && isManagerUnlocked && (
            <div style={{ maxWidth: '820px' }} className="animate-slide-up">
              <div className="editor-card" style={{ borderColor: canUseWashEv ? 'var(--accent-green)' : 'var(--card-border)', borderWidth: canUseWashEv ? '2px' : '1px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                  <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.45rem' }}>{t('serviceOptions')}</h3>
                  <span style={{ background: planMeta.badgeBg, color: planMeta.badgeColor, padding: '6px 12px', borderRadius: '8px', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                    {t('maPlanTag', { plan: planMeta.name })}
                  </span>
                </div>

                <div className="settings-row" style={{ opacity: canUseWashEv ? 1 : 0.55 }}>
                  <div>
                    <p className="inline-icon-row" style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
                      <Droplets size={16} strokeWidth={2.3} color="var(--accent-blue)" />
                      <span>{t('carWashAvailable')}</span>
                    </p>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                      <strong>${venueSettings.carWashPrice ?? 25}</strong>
                    </p>
                  </div>
                  <label className="toggle-switch">
                    <input type="checkbox" checked={canUseWashEv ? Boolean(venueSettings.carWashEnabled) : false} onChange={handleToggleWash} disabled={!canUseWashEv} />
                    <span className="toggle-slider"></span>
                  </label>
                </div>

                <div className="settings-row" style={{ opacity: canUseWashEv ? 1 : 0.55 }}>
                  <div>
                    <p className="inline-icon-row" style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
                      <Zap size={16} strokeWidth={2.3} color="#f59e0b" />
                      <span>{t('evChargingAvailable')}</span>
                    </p>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                      <strong>${venueSettings.evChargingPrice ?? 20}</strong>
                    </p>
                  </div>
                  <label className="toggle-switch">
                    <input type="checkbox" checked={canUseWashEv ? Boolean(venueSettings.evChargingEnabled) : false} onChange={handleToggleEv} disabled={!canUseWashEv} />
                    <span className="toggle-slider"></span>
                  </label>
                </div>

                <div className="settings-row" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                  <div>
                    <p className="inline-icon-row" style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
                      <Lock size={15} strokeWidth={2.3} color="var(--text-muted)" />
                      <span>{BRAND_CONFIG.appName} HQ</span>
                    </p>
                    <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                      {t('carWash')}: <strong>${venueSettings.carWashPrice ?? 25}</strong> • {t('evChargingCol')}: <strong>${venueSettings.evChargingPrice ?? 20}</strong>
                    </p>
                  </div>
                </div>
              </div>

              <div className="editor-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
                  <h3 className="inline-icon-row" style={{ margin: 0, fontWeight: 800, fontSize: '1.4rem' }}>
                    <KeyRound size={20} strokeWidth={2.3} color="var(--accent-green)" />
                    <span>{t('managerPinSection')}</span>
                  </h3>
                  {managerPinLoaded && !hasConfiguredManagerPin && (
                    <span
                      style={{
                        background: 'rgba(245, 158, 11, 0.16)',
                        color: '#d97706',
                        border: '1px solid rgba(245, 158, 11, 0.4)',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        fontWeight: 800,
                        fontSize: '0.74rem'
                      }}
                    >
                      {t('managerPinUnsetBadge')}
                    </span>
                  )}
                </div>

                {managerPinLoaded && !hasConfiguredManagerPin ? (
                  <div
                    role="alert"
                    style={{
                      background: 'rgba(245, 158, 11, 0.12)',
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      borderRadius: '12px',
                      padding: '12px 14px',
                      marginBottom: '16px',
                      textAlign: 'start'
                    }}
                  >
                    <div className="inline-icon-row" style={{ color: '#d97706', fontWeight: 800, fontSize: '0.88rem', marginBottom: '4px' }}>
                      <ShieldAlert size={16} strokeWidth={2.4} />
                      <span>{t('managerPinUnsetTitle')}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.48, fontWeight: 500 }}>
                      {t('managerPinUnsetDesc')}
                    </p>
                  </div>
                ) : (
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: '16px', fontWeight: 500 }}>
                    {t('unlockManagerDesc')}
                  </p>
                )}

                {pinUpdateMsg.text && (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      marginBottom: '14px',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      background: pinUpdateMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
                      color: pinUpdateMsg.type === 'success' ? 'var(--accent-green)' : 'var(--danger-red)',
                      border: `1px solid ${pinUpdateMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`
                    }}
                  >
                    {pinUpdateMsg.text}
                  </div>
                )}

                <form onSubmit={handleUpdateManagerPin} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }} autoComplete="off">
                  {hasConfiguredManagerPin && (
                    <input
                      type="text"
                      name="sky_pin_curr"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      spellCheck={false}
                      autoCorrect="off"
                      autoComplete="off"
                      dir="ltr"
                      placeholder={t('currentPinPlaceholder')}
                      className="vibrant-input pin-mask-input"
                      style={{ flex: 1, minWidth: '170px', marginBottom: 0, letterSpacing: '3px', fontWeight: 800, unicodeBidi: 'isolate' }}
                      value={currentPinForm}
                      onChange={(e) => setCurrentPinForm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    />
                  )}
                  <input
                    type="text"
                    name="sky_pin_new"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    spellCheck={false}
                    autoCorrect="off"
                    autoComplete="off"
                    dir="ltr"
                    placeholder={t('newPinPlaceholder')}
                    className="vibrant-input pin-mask-input"
                    style={{ flex: 1, minWidth: '170px', marginBottom: 0, letterSpacing: '3px', fontWeight: 800, unicodeBidi: 'isolate' }}
                    value={newPinForm}
                    onChange={(e) => setNewPinForm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                  <button
                    type="submit"
                    disabled={isUpdatingPin}
                    aria-busy={isUpdatingPin}
                    className="btn-green"
                    style={{ width: 'auto', minHeight: '44px', padding: '12px 22px', whiteSpace: 'nowrap' }}
                  >
                    {hasConfiguredManagerPin ? t('updatePinBtn') : t('managerPinSaveFirstBtn')}
                  </button>
                </form>
              </div>

              <div className="editor-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                  <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.4rem' }}>{t('returnLocationsTitle')}</h3>
                </div>

                {currentLocations.map((loc, i) => (
                  <div key={i} className="settings-row" style={{ padding: '12px 0' }}>
                    <span style={{ fontWeight: 600 }}>{loc}</span>
                    {currentLocations.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLocation(i)}
                        style={{ background: 'transparent', border: 'none', color: 'var(--danger-red)', cursor: 'pointer', fontWeight: 'bold' }}
                      >
                        {t('remove')}
                      </button>
                    )}
                  </div>
                ))}

                <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                  <input
                    type="text"
                    className="vibrant-input"
                    placeholder="Tower B Lobby / VIP Entrance"
                    disabled={atSingleEntranceLimit}
                    value={newLocationInput}
                    onChange={(e) => setNewLocationInput(e.target.value)}
                    style={{ marginBottom: 0, opacity: atSingleEntranceLimit ? 0.6 : 1 }}
                  />
                  <button
                    type="button"
                    onClick={handleAddLocation}
                    disabled={atSingleEntranceLimit}
                    className="btn-green"
                    style={{ width: '120px' }}
                  >
                    {t('addBtn')}
                  </button>
                </div>
              </div>

              <div className="editor-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                  <h3 className="inline-icon-row" style={{ margin: 0, fontWeight: 800, fontSize: '1.3rem' }}>
                    <Palette size={19} color={canCustomBranding ? 'var(--accent-green)' : 'var(--text-muted)'} />
                    <span>{t('maBrandingTitle')}</span>
                  </h3>
                  <span className={canCustomBranding ? 'ma-nav-badge' : 'ma-tier-pill'}>
                    {canCustomBranding ? t('maPlanTag', { plan: planMeta.name }) : 'Elite'}
                  </span>
                </div>

                {!canCustomBranding ? (
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5, fontWeight: 500 }}>
                    {t('planGateCurrent', { current: planMeta.name, app: BRAND_CONFIG.appName, required: 'Elite' })}
                  </p>
                ) : (
                  <form onSubmit={handleSaveBranding} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {brandingSavedMsg && (
                      <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', fontSize: '0.84rem', fontWeight: 700 }}>
                        {brandingSavedMsg}
                      </div>
                    )}

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, marginBottom: '6px', color: 'var(--text-muted)' }}>
                        {t('maAccentLabel')}
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {['#10b981', '#0f172a', '#b45309', '#1d4ed8', '#881337'].map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => setBrandAccent(swatch)}
                            aria-label={`Select color ${swatch}`}
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '999px',
                              background: swatch,
                              border: brandAccent === swatch ? '3px solid var(--text-main)' : '2px solid var(--card-border)',
                              cursor: 'pointer'
                            }}
                          />
                        ))}
                        <input
                          type="color"
                          value={brandAccent}
                          onChange={(e) => setBrandAccent(e.target.value)}
                          style={{ width: '40px', height: '34px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '0.82rem', fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-muted)' }}>{brandAccent}</span>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, marginBottom: '6px', color: 'var(--text-muted)' }}>
                        {t('maLogoLabel')}
                      </label>
                      <input
                        type="url"
                        className="vibrant-input"
                        style={{ marginBottom: 0 }}
                        placeholder="https://yourhotel.com/logo-white.png"
                        value={brandLogoUrl}
                        onChange={(e) => setBrandLogoUrl(e.target.value)}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, marginBottom: '6px', color: 'var(--text-muted)' }}>
                        {t('maTaglineLabel')}
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        className="vibrant-input"
                        style={{ marginBottom: 0 }}
                        placeholder="Concierge Valet & Arrival Service"
                        value={brandTagline}
                        onChange={(e) => setBrandTagline(e.target.value)}
                      />
                    </div>

                    <button type="submit" className="btn-green" style={{ width: 'auto', alignSelf: 'flex-start', padding: '11px 22px' }}>
                      {t('maSaveBrandingBtn')}
                    </button>
                  </form>
                )}
              </div>

              {canMultiProperty && (
                <div className="editor-card" style={{ borderColor: '#8b5cf6', borderWidth: '1.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
                    <h3 className="inline-icon-row" style={{ margin: 0, fontWeight: 800, fontSize: '1.3rem' }}>
                      <Building2 size={19} color="#8b5cf6" />
                      <span>{t('maEnterpriseBannerTitle')}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectSection('portfolio')}
                      className="btn-outline"
                      style={{ width: 'auto', padding: '6px 14px', fontSize: '0.78rem', boxShadow: 'none', borderColor: '#8b5cf6', color: '#8b5cf6' }}
                    >
                      {t('maOpenPortfolioHq')}
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5, fontWeight: 500 }}>
                    {t('maEnterpriseBannerDesc')}
                  </p>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* LIVE MAP SPOT DETAIL QUICK MODAL */}
      {selectedMapTicket && (
        <div className="modal-overlay" onClick={() => setSelectedMapTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '420px', textAlign: isRtl ? 'right' : 'left', padding: '22px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 900, color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                {t('spot')} {selectedMapTicket.parkingSpot} • {selectedMapTicket.status}
              </span>
              <button type="button" onClick={() => setSelectedMapTicket(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <h3 style={{ margin: '0 0 4px 0', fontWeight: 900 }}>
              {selectedMapTicket.vehicle?.make} {selectedMapTicket.vehicle?.model}
            </h3>
            <p style={{ margin: '0 0 14px 0', color: 'var(--text-muted)', fontWeight: 600 }}>
              {selectedMapTicket.vehicle?.licensePlate} • {selectedMapTicket.vehicle?.color}
            </p>
            {selectedMapTicket.damagePhotos?.front && (
              <ArrivalPhotoImage
                src={selectedMapTicket.damagePhotos.front}
                ticket={selectedMapTicket}
                alt="Arrival front"
                variant="hero"
                surface="auto"
                style={{ width: '100%', height: '150px', objectFit: 'cover', borderRadius: '12px', marginBottom: '14px', display: 'block' }}
                fallbackStyle={{ minHeight: '112px', borderRadius: '12px', marginBottom: '14px' }}
              />
            )}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-green"
                style={{ flex: 1 }}
                onClick={() => { setDraftToEdit(selectedMapTicket); setSelectedMapTicket(null); }}
              >
                {t('editBtn')}
              </button>
              {isRegisteredTicket(selectedMapTicket) ? (
                <button
                  type="button"
                  className="btn-outline"
                  style={{
                    flex: 1,
                    borderColor: '#f59e0b',
                    color: '#d97706',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px'
                  }}
                  onClick={() => {
                    setVerifyModalTicket(selectedMapTicket);
                    setSelectedMapTicket(null);
                  }}
                >
                  <Lock size={13} />
                  <span>{t('maVerifyPinBtn')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setQrModalTicket(selectedMapTicket.id);
                    setSelectedMapTicket(null);
                  }}
                >
                  QR
                </button>
              )}
              {selectedMapTicket.damagePhotos && Object.keys(selectedMapTicket.damagePhotos).length > 0 && (
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1, borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}
                  onClick={() => { setInspectTicket(selectedMapTicket); setSelectedMapTicket(null); }}
                >
                  {t('inspectionCol')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6-DIGIT MANAGER PIN GATE FOR MANAGER SUITE */}
      {showManagerPinModal && (
        <div className="modal-overlay" onClick={() => setShowManagerPinModal(false)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '410px', textAlign: 'start', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-main)' }}>
              <Lock size={20} strokeWidth={2.4} color="var(--accent-green)" />
              <span>{t('unlockManagerPanel')}</span>
            </h3>

            {managerPinLoaded && !hasConfiguredManagerPin ? (
              <>
                <div
                  role="alert"
                  style={{
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '16px'
                  }}
                >
                  <div className="inline-icon-row" style={{ color: '#d97706', fontWeight: 800, fontSize: '0.88rem', marginBottom: '4px' }}>
                    <ShieldAlert size={16} strokeWidth={2.4} />
                    <span>{t('managerPinUnsetTitle')}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.5, fontWeight: 500 }}>
                    {t('managerPinUnsetDesc')}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowManagerPinModal(false);
                      setPendingSection(null);
                      setActiveSection('settings');
                    }}
                    className="btn-green"
                    style={{ flex: 2, minHeight: '44px' }}
                  >
                    {t('managerPinSetNowBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManagerPinModal(false)}
                    className="btn-outline"
                    style={{ flex: 1, minHeight: '44px' }}
                  >
                    {t('cancel')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p style={{ margin: '0 0 16px 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.5 }}>
                  {t('unlockManagerDesc')}
                </p>

                {managerPinError && (
                  <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '10px 12px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, marginBottom: '12px', border: '1px solid #fecaca' }}>
                    {managerPinError}
                  </div>
                )}

                <form onSubmit={handleUnlockManagerPanel} autoComplete="off">
                  <input
                    type="text"
                    name="sky_pin_unlock"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    spellCheck={false}
                    autoCorrect="off"
                    autoComplete="off"
                    dir="ltr"
                    placeholder="••••••"
                    className="vibrant-input pin-mask-input"
                    style={{ marginBottom: '16px', textAlign: 'center', fontSize: '1.4rem', letterSpacing: '10px', fontWeight: 900, fontFamily: 'monospace', unicodeBidi: 'isolate' }}
                    value={managerPinInput}
                    onChange={(e) => {
                      setManagerPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setManagerPinError('');
                    }}
                  />
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="submit" className="btn-green" style={{ flex: 2, minHeight: '44px' }}>
                      {t('unlockPanelBtn')}
                    </button>
                    <button type="button" onClick={() => setShowManagerPinModal(false)} className="btn-outline" style={{ flex: 1, minHeight: '44px' }}>
                      {t('cancel')}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* 6-DIGIT MANAGER PIN GATE FOR TICKET DELETION */}
      {ticketPendingDelete && (
        <div className="modal-overlay" onClick={() => setTicketPendingDelete(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '410px', textAlign: 'start', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--danger-red)' }}>
              <ShieldAlert size={20} strokeWidth={2.4} />
              <span>{t('managerPinRequired')}</span>
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--text-main)' }}>
                {ticketPendingDelete.vehicle?.make || t('draftTicket')} ({ticketPendingDelete.vehicle?.licensePlate || ticketPendingDelete.id})
              </strong>
            </p>

            {managerPinLoaded && !hasConfiguredManagerPin ? (
              <>
                <div
                  role="alert"
                  style={{
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '16px',
                    fontSize: '0.84rem',
                    color: 'var(--text-main)',
                    lineHeight: 1.5,
                    fontWeight: 600
                  }}
                >
                  {t('managerPinNotConfiguredErr')}
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setTicketPendingDelete(null);
                      setActiveSection('settings');
                    }}
                    className="btn-green"
                    style={{ flex: 2, minHeight: '44px' }}
                  >
                    {t('managerPinSetNowBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketPendingDelete(null)}
                    className="btn-outline"
                    style={{ flex: 1, minHeight: '44px' }}
                  >
                    {t('cancel')}
                  </button>
                </div>
              </>
            ) : (
              <>
                {deletePinError && (
                  <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '10px 12px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, marginBottom: '12px', border: '1px solid #fecaca' }}>
                    {deletePinError}
                  </div>
                )}

                <form onSubmit={handleConfirmPinDelete} autoComplete="off">
                  <input
                    type="text"
                    name="sky_pin_del"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    spellCheck={false}
                    autoCorrect="off"
                    autoComplete="off"
                    dir="ltr"
                    placeholder="••••••"
                    className="vibrant-input pin-mask-input"
                    style={{ marginBottom: '16px', textAlign: 'center', fontSize: '1.4rem', letterSpacing: '10px', fontWeight: 900, fontFamily: 'monospace', unicodeBidi: 'isolate' }}
                    value={deletePinInput}
                    onChange={(e) => {
                      setDeletePinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setDeletePinError('');
                    }}
                  />
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="submit" className="btn-action" style={{ flex: 2, minHeight: '44px' }}>
                      {t('verifyDeleteTicket')}
                    </button>
                    <button type="button" onClick={() => setTicketPendingDelete(null)} className="btn-outline" style={{ flex: 1, minHeight: '44px' }}>
                      {t('cancel')}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {draftToEdit && (
        <LogArrivalModal
          valetName={userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Manager'}
          valetPhone={userProfile?.phone || ''}
          venueCategory={activeVenueObj?.category || activeVenueObj?.type || 'hotel'}
          occupiedKeyHooks={parkedCars.map((tk) => tk.keyHook).filter(Boolean).map(String)}
          onClose={() => setDraftToEdit(null)}
          venueId={activeVenueId}
          parkingMap={activeParkingMap}
          occupiedSpots={occupiedSpots}
          knownPlates={knownPlates}
          editingTicket={draftToEdit.id === 'new' ? null : draftToEdit}
          lockDetails={draftToEdit.id !== 'new' && Boolean(draftToEdit.customerId)}
        />
      )}

      {inspectTicket && (
        <div className="modal-overlay" onClick={() => setInspectTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '520px', textAlign: isRtl ? 'right' : 'left', padding: '22px' }} onClick={(e) => e.stopPropagation()}>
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
              ].map(({ key: angle, label }) => {
                const src = inspectTicket.damagePhotos?.[angle];
                if (!src) return null;
                const safePlate = (inspectTicket.vehicle?.licensePlate || 'vehicle').replace(/[^a-zA-Z0-9_-]/g, '');
                const fileName = `${safePlate}_${angle}_arrival.jpg`;
                const photoKey = `${inspectTicket.id}::${angle}::${src}`;
                const isUnavailable =
                  isPhotoUrlExpired(inspectTicket, src) || Boolean(failedInspectPhotos[photoKey]);
                return (
                  <div key={angle} style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--card-border)', background: '#0f172a' }}>
                    <ArrivalPhotoImage
                      src={src}
                      ticket={inspectTicket}
                      alt={label}
                      variant="card"
                      surface="dark"
                      style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }}
                      fallbackStyle={{ height: '130px' }}
                      onUnavailable={() =>
                        setFailedInspectPhotos((prev) => ({ ...prev, [photoKey]: true }))
                      }
                    />
                    <div style={{ padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#fff', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase' }}>
                        {label}
                      </span>
                      {isUnavailable ? (
                        <span style={{ color: '#fbbf24', fontSize: '0.72rem', fontWeight: 800 }}>
                          {t('photoExpiredShort')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => downloadArrivalPhoto(src, fileName)}
                          className="inline-icon-row"
                          style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', color: '#34d399', fontSize: '0.74rem', fontWeight: 800, fontFamily: 'inherit' }}
                        >
                          <Download size={13} strokeWidth={2.4} />
                          <span>{t('save')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {(() => {
              const downloadableEntries = ['front', 'back', 'left', 'right']
                .map((angle) => ({ angle, src: inspectTicket.damagePhotos?.[angle] }))
                .filter(({ angle, src }) => {
                  if (!src) return false;
                  const photoKey = `${inspectTicket.id}::${angle}::${src}`;
                  return !isPhotoUrlExpired(inspectTicket, src) && !failedInspectPhotos[photoKey];
                });
              return (
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn-green"
                    disabled={downloadableEntries.length === 0}
                    style={{
                      flex: 2,
                      opacity: downloadableEntries.length === 0 ? 0.5 : 1,
                      cursor: downloadableEntries.length === 0 ? 'not-allowed' : 'pointer'
                    }}
                    onClick={() => {
                      const safePlate = (inspectTicket.vehicle?.licensePlate || 'vehicle').replace(/[^a-zA-Z0-9_-]/g, '');
                      downloadableEntries.forEach(({ angle, src }, idx) => {
                        setTimeout(() => {
                          downloadArrivalPhoto(src, `${safePlate}_${angle}_arrival.jpg`);
                        }, idx * 200);
                      });
                    }}
                  >
                    <Download size={16} strokeWidth={2.4} />
                    <span>{t('downloadAllPhotos')}</span>
                  </button>
                  <button type="button" onClick={() => setInspectTicket(null)} className="btn-outline" style={{ flex: 1 }}>
                    {t('close')}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {summonModalTicket && (
        <div className="modal-overlay" onClick={() => setSummonModalTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '430px', textAlign: isRtl ? 'right' : 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h3 style={{ margin: 0, fontWeight: 900, fontSize: '1.2rem' }}>{t('summonModalTitle')}</h3>
              <button type="button" onClick={() => setSummonModalTicket(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: '0 0 14px 0', fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              {t('summonModalDesc')}
            </p>
            <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 12px', marginBottom: '14px', fontSize: '0.86rem', fontWeight: 700 }}>
              {summonModalTicket.vehicle?.make} {summonModalTicket.vehicle?.model} ({summonModalTicket.vehicle?.licensePlate}) • {t('spot')} {summonModalTicket.parkingSpot}
              {summonModalTicket.guestName ? ` • ${summonModalTicket.guestName}` : ''}
            </div>
            <form onSubmit={handleConfirmDeskSummon} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                maxLength={30}
                placeholder={t('roomNumberPlaceholder')}
                className="vibrant-input"
                style={{ marginBottom: 0, fontWeight: 700 }}
                value={summonRoom}
                onChange={(e) => setSummonRoom(e.target.value)}
              />
              <select
                className="vibrant-input"
                style={{ marginBottom: 0 }}
                value={summonLoc}
                onChange={(e) => setSummonLoc(e.target.value)}
              >
                {currentLocations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
              <label style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={summonDeskVerified}
                  onChange={(e) => setSummonDeskVerified(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--accent-green)' }}
                />
                <span>{t('deskVerifiedToggle')}</span>
              </label>
              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>{t('confirmSummonBtn')}</button>
                <button type="button" onClick={() => setSummonModalTicket(null)} className="btn-outline" style={{ flex: 1 }}>{t('cancel')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrModalTicket && (() => {
        const matchedQrTicket = parkedCars.find((tk) => tk.id === qrModalTicket) || null;
        const qrVehicleTitle = `${matchedQrTicket?.vehicle?.make || ''} ${matchedQrTicket?.vehicle?.model || ''}`.trim();
        const qrPlate = matchedQrTicket?.vehicle?.licensePlate || '';
        const qrVehicleLabel = qrVehicleTitle && qrPlate
          ? `${qrVehicleTitle} • ${qrPlate}`
          : (qrPlate || qrVehicleTitle);
        return (
          <div className="modal-overlay" onClick={() => setQrModalTicket(null)}>
            <div
              className="animate-scale-in"
              style={{ width: '94%', maxWidth: '420px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <TicketHandoffCard
                ticketId={qrModalTicket}
                baseDomain={currentDomain}
                guestPhone={matchedQrTicket?.guestPhone || ''}
                badgeLabel={t('handoffWalkInBadge')}
                title={t('digitalTicket')}
                subtitle={t('handoffWalkInDesc')}
                vehicleLabel={qrVehicleLabel}
                qrSize={220}
                onClose={() => setQrModalTicket(null)}
                closeLabel={t('closeTicket')}
              />
            </div>
          </div>
        );
      })()}

      {verifyModalTicket && (
        <GuestVerifyModal
          ticket={verifyModalTicket}
          venueSettings={venueSettings}
          staffName={userProfile?.name || userProfile?.email || 'Manager'}
          currentDomain={currentDomain}
          onClose={() => setVerifyModalTicket(null)}
        />
      )}

      <CustomConfirmWidget
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        onConfirm={confirmConfig.onConfirm}
        onCancel={confirmConfig.onCancel}
        isDanger={confirmConfig.isDanger}
      />
    </div>
  );
}