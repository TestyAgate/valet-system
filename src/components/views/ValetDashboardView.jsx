import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useRef } from 'react';
import {
  ScanLine, Zap, Crown, KeyRound, Droplets, Sparkles, BatteryCharging,
  Plug, Snowflake, Flame, MapPin, ShieldCheck, Pencil, ReceiptText,
  Check, FileText, X, AlertTriangle, Car, ArrowRight, ArrowLeft, User,
  Phone, Lock, Bell, Clock, Search, LayoutGrid, LogOut, Sun, Moon, Building2,
  RotateCcw, QrCode, Loader2
} from 'lucide-react';
import { db, auth, functions } from '../../firebase';
import { ref, onValue, update, set, remove, onDisconnect, query, orderByChild, equalTo } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import {
  triggerPushNotification,
  dispatchNotificationAction,
  getNotificationInbox,
  removeNotificationFromInbox,
  markNotificationInboxRead,
  clearNotificationInbox
} from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import CustomPromptWidget from '../common/CustomPromptWidget';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import TicketHandoffCard from '../common/TicketHandoffCard';
import LogArrivalModal from '../modals/LogArrivalModal';
import { generateFourDigitCode, generateSecureTicketId } from '../../utils/secureRandom';
import { useFocusedTicket } from '../../hooks/useFocusedTicket';
import { useTheme } from '../../context/ThemeContext';
import {
  normalizePlateKey,
  buildCarMatchKey,
  formatSafeGuestLabel,
  formatVehicleTitle,
  getCarColorHex,
  resolveCarParkedStatus
} from '../../utils/plateUtils';

export default function ValetDashboardView({ parkingMap, venueId, venueName, venueCategory = 'hotel', userProfile }) {
  const { t, isRtl } = useLanguage();
  const { isDark, setTheme } = useTheme();
  const focusedTicketId = useFocusedTicket();
  const currentUid = auth.currentUser?.uid || null;

  const [tickets, setTickets] = useState([]);
  const activeTicketsRef = useRef([]);
  const [activeQueue, setActiveQueue] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'all' : 'requested'
  );
  const [queueSearch, setQueueSearch] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifHistory, setNotifHistory] = useState(() => getNotificationInbox(currentUid));
  const unreadNotifs = notifHistory.filter((n) => !n.read).length;

  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scanInputCode, setScanInputCode] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanMatches, setScanMatches] = useState([]);
  const [scanParkedMap, setScanParkedMap] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const scanBusyRef = useRef(false);
  const selectingCarRef = useRef(false);
  const hasScanMatchesRef = useRef(false);
  const scanInputRef = useRef(null);
  const scannerCallbacksRef = useRef({
    matchScannedCode: null,
    applyScannerOutcomeError: null,
    t
  });
  const scannerSessionRef = useRef(0);
  const isMountedRef = useRef(true);
  const [scannedVipPrefill, setScannedVipPrefill] = useState(null);

  useEffect(() => {
    hasScanMatchesRef.current = scanMatches.length > 0;
  }, [scanMatches.length]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [quickQrId, setQuickQrId] = useState(null);
  const [quickDropOffBusy, setQuickDropOffBusy] = useState(false);
  const [quickDropOffError, setQuickDropOffError] = useState('');
  const quickDropOffBusyRef = useRef(false);
  const [draftToEdit, setDraftToEdit] = useState(null);
  const [knownPlates, setKnownPlates] = useState({});
  const [promptConfig, setPromptConfig] = useState({ isOpen: false, ticketId: null, expectedPlate: '', verifyType: 'plate' });
  const [inspectTicket, setInspectTicket] = useState(null);
  const [returnLocations, setReturnLocations] = useState(['Main Entrance']);
  const [summonTicket, setSummonTicket] = useState(null);
  const [summonLocation, setSummonLocation] = useState('Main Entrance');
  const [summonRoomInput, setSummonRoomInput] = useState('');

  useEffect(() => {
    if (!venueId) return undefined;
    return onValue(ref(db, `venues/${venueId}/settings/returnLocations`), (snap) => {
      if (snap.exists() && Array.isArray(snap.val()) && snap.val().length > 0) {
        setReturnLocations(snap.val());
      } else {
        setReturnLocations(['Main Entrance']);
      }
    });
  }, [venueId]);

  const handleValetSummonSubmit = async (e) => {
    e.preventDefault();
    if (!summonTicket) return;
    const updates = {
      status: 'requested',
      returnLocation: summonLocation || returnLocations[0] || 'Main Entrance',
      requestedBy: 'valet_podium',
      'timestamps/requestedAt': Date.now()
    };
    if (summonRoomInput.trim()) {
      updates.roomNumber = summonRoomInput.trim();
    }
    if (!summonTicket.noQrMode && !summonTicket.handoverPin) {
      updates.handoverPin = generateFourDigitCode();
    }
    await update(ref(db, `tickets/${summonTicket.id}`), updates);
    setSummonTicket(null);
  };

  const shiftStorageKey = `tapbring_valet_shift_${currentUid || 'anon'}`;
  const isPhoneLockedByDev = Boolean(userProfile?.phoneLocked && userProfile?.phone);
  const [activeShift, setActiveShift] = useState(() => {
    try {
      const saved = sessionStorage.getItem(shiftStorageKey);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [shiftNameInput, setShiftNameInput] = useState(userProfile?.name || '');
  const [shiftPhoneInput, setShiftPhoneInput] = useState(userProfile?.phone || '');

  useEffect(() => {
    if (!shiftNameInput && userProfile?.name) setShiftNameInput(userProfile.name);
    if (isPhoneLockedByDev) {
      setShiftPhoneInput(userProfile.phone);
    } else if (!shiftPhoneInput && userProfile?.phone) {
      setShiftPhoneInput(userProfile.phone);
    }
  }, [userProfile?.name, userProfile?.phone, isPhoneLockedByDev]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncInbox = () => setNotifHistory(getNotificationInbox(currentUid));
    syncInbox();
    window.addEventListener('tapbring-inbox-updated', syncInbox);
    window.addEventListener('storage', syncInbox);
    const pruneTimer = setInterval(syncInbox, 60000);
    return () => {
      window.removeEventListener('tapbring-inbox-updated', syncInbox);
      window.removeEventListener('storage', syncInbox);
      clearInterval(pruneTimer);
    };
  }, [currentUid]);

  const effectiveShiftName = activeShift?.name || userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Valet Staff';
  const effectiveShiftPhone = isPhoneLockedByDev
    ? userProfile.phone
    : (activeShift?.phone ?? userProfile?.phone ?? '');

  const handleStartShift = async (e) => {
    e.preventDefault();
    const cleanName = shiftNameInput.trim();
    if (!cleanName) return;
    const cleanPhone = isPhoneLockedByDev ? userProfile.phone : shiftPhoneInput.trim();
    const sessionId =
      activeShift?.sessionId ||
      `sh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const shiftRecord = { sessionId, name: cleanName, phone: cleanPhone, startedAt: Date.now() };
    setActiveShift(shiftRecord);
    try {
      sessionStorage.setItem(shiftStorageKey, JSON.stringify(shiftRecord));
    } catch { }
    if (auth.currentUser?.uid) {
      await update(ref(db, `users/${auth.currentUser.uid}`), {
        activeShift: null,
        [`activeShifts/${sessionId}`]: shiftRecord
      }).catch(() => { });
    }
  };

  const handleValetLogout = async () => {
    const mySessionId = activeShift?.sessionId;
    try {
      sessionStorage.removeItem(shiftStorageKey);
    } catch { }
    if (auth.currentUser?.uid) {
      const updates = {};
      if (mySessionId) {
        updates[`activeShifts/${mySessionId}`] = null;
      }
      if (!mySessionId || userProfile?.activeShift?.sessionId === mySessionId) {
        updates.activeShift = null;
      }
      if (Object.keys(updates).length > 0) {
        await update(ref(db, `users/${auth.currentUser.uid}`), updates).catch(() => { });
      }
    }
    await signOutAndUnbindPush();
  };

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    const sessionId = activeShift?.sessionId;
    if (!uid || !sessionId) return;

    const shiftRef = ref(db, `users/${uid}/activeShifts/${sessionId}`);
    const connectedRef = ref(db, '.info/connected');

    const unsubConn = onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        onDisconnect(shiftRef).remove().catch(() => { });
        set(shiftRef, activeShift).catch(() => { });
      }
    });

    const handlePageExit = () => {
      remove(shiftRef).catch(() => { });
    };
    window.addEventListener('pagehide', handlePageExit);

    return () => {
      unsubConn();
      window.removeEventListener('pagehide', handlePageExit);
    };
  }, [activeShift, currentUid]);

  const getFocusStyle = (id) =>
    focusedTicketId === id
      ? {
        boxShadow: '0 0 0 3px #34d399, 0 0 28px rgba(52, 211, 153, 0.5)',
        transition: 'box-shadow 0.3s ease'
      }
      : {};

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
              { ticketId: id, targetRole: 'valet_runner' }
            );
          }
          if (!prev.wantsWash && tk.wantsWash) {
            triggerPushNotification(t('washQueued'), `${carName} • ${t('spot')} ${tk.parkingSpot}`, { ticketId: id, targetRole: 'valet_runner' });
          }
          if (!prev.wantsEvCharge && tk.wantsEvCharge) {
            triggerPushNotification(t('evChargeQueued'), `${carName} • ${t('spot')} ${tk.parkingSpot}`, { ticketId: id, targetRole: 'valet_runner' });
          }
          if (prev.billSyncStatus !== 'prestage_requested' && tk.billSyncStatus === 'prestage_requested') {
            const tableText = tk.tableNumber ? ` (${t('table')} ${tk.tableNumber})` : '';
            const hookText = tk.keyHook ? ` • ${t('hook')} #${tk.keyHook}` : '';
            triggerPushNotification(
              `${t('checkRequested')} — ${t('pullForward')}`,
              `${carName}${tableText} • ${t('spot')} ${tk.parkingSpot}${hookText}`,
              { ticketId: id, targetRole: 'valet_runner' }
            );
          }
          if (!prev.tippedAmount && tk.tippedAmount) {
            triggerPushNotification(t('valetTip'), `${carName}`, { ticketId: id, targetRole: 'valet_runner' });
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

    return () => unsubscribe();
  }, [venueId]);

  // Auto-switch to the queue containing the focused ticket when tapping a notification
  useEffect(() => {
    if (!focusedTicketId) return;
    const target = tickets.find((tk) => tk.id === focusedTicketId);
    if (!target || activeQueue === 'all') return;
    if (target.status === 'requested') setActiveQueue('requested');
    else if (target.status === 'incoming' || target.status === 'ready') setActiveQueue('transit');
    else if (target.status === 'draft') setActiveQueue('drafts');
    else if (target.status === 'parked') setActiveQueue('parked');
  }, [focusedTicketId, tickets]);

  const videoRef = useRef(null);

  const lastCameraScanRef = useRef({ code: '', at: 0 });

  const openScannerModal = () => {
    scannerSessionRef.current += 1;
    scanBusyRef.current = false;
    selectingCarRef.current = false;
    hasScanMatchesRef.current = false;
    lastCameraScanRef.current = { code: '', at: 0 };
    setIsLoading(false);
    setScanError('');
    setScanMatches([]);
    setScanParkedMap({});
    setShowScannerModal(true);
  };

  const closeScannerModal = () => {
    scannerSessionRef.current += 1;
    scanBusyRef.current = false;
    selectingCarRef.current = false;
    hasScanMatchesRef.current = false;
    setIsLoading(false);
    setShowScannerModal(false);
    setScanMatches([]);
    setScanParkedMap({});
    setScanError('');
  };

  const resetScannerSearch = () => {
    scannerSessionRef.current += 1;
    scanBusyRef.current = false;
    selectingCarRef.current = false;
    hasScanMatchesRef.current = false;
    lastCameraScanRef.current = { code: '', at: 0 };
    setIsLoading(false);
    setScanInputCode('');
    setScanMatches([]);
    setScanParkedMap({});
    setScanError('');
    setTimeout(() => {
      if (isMountedRef.current) {
        scanInputRef.current?.focus();
      }
    }, 0);
  };

  const applyScannerOutcomeError = (result) => {
    if (result === 'offline') {
      setScanError(t('scannerOfflineErr'));
    } else if (result === 'too_short') {
      setScanError(t('scannerShortQueryErr'));
    } else if (result === 'error') {
      setScanError(t('errLookupFailed'));
    } else if (result === 'not_found' || result === 'empty') {
      setScanError(t('errNoCarFound'));
    }
  };

  const selectMatchedCar = (match, precheckedMap = scanParkedMap) => {
    if (!match || selectingCarRef.current) return;
    const alreadyParked = resolveCarParkedStatus(match, precheckedMap, activeTicketsRef.current);

    if (alreadyParked) {
      const plateSuffix = match.licensePlate ? ` (${match.licensePlate})` : '';
      const carDesc = `${formatVehicleTitle(match)}${plateSuffix}`;
      setScanError(
        alreadyParked.isSameVenue
          ? t('errAlreadyParkedHere', { car: carDesc, spot: alreadyParked.spot })
          : t('errParkedElsewhere', { car: carDesc })
      );
      return;
    }

    selectingCarRef.current = true;
    scannerSessionRef.current += 1;
    scanBusyRef.current = false;
    hasScanMatchesRef.current = false;
    setIsLoading(false);
    setShowScannerModal(false);
    setScanInputCode('');
    setScanMatches([]);
    setScanParkedMap({});
    setScanError('');
    setScannedVipPrefill(match);
  };

  const matchScannedCode = async (rawText, fromCamera = false) => {
    if (scanBusyRef.current || selectingCarRef.current) return 'busy';
    if (fromCamera && hasScanMatchesRef.current) return 'busy';

    const qStr = String(rawText || '').trim().toUpperCase();
    if (!qStr) return 'empty';

    const normalizedQuery = normalizePlateKey(qStr);
    if (normalizedQuery.length < 3) return 'too_short';

    if (fromCamera) {
      const now = Date.now();
      if (lastCameraScanRef.current.code === qStr && now - lastCameraScanRef.current.at < 2500) {
        return 'busy';
      }
      lastCameraScanRef.current = { code: qStr, at: now };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'offline';
    }

    const activeSession = scannerSessionRef.current;
    scanBusyRef.current = true;
    setIsLoading(true);
    try {
      const callLookup = httpsCallable(functions, 'lookupGuestPass');
      const res = await callLookup({ codeOrPlate: qStr, venueId });
      if (!isMountedRef.current || scannerSessionRef.current !== activeSession) {
        return 'cancelled';
      }
      const matches = Array.isArray(res.data?.matches) ? res.data.matches : [];
      if (matches.length === 0) return 'not_found';

      const parkedMap = {};
      matches.forEach((car) => {
        const resolved = resolveCarParkedStatus(car, {}, activeTicketsRef.current);
        if (resolved) {
          parkedMap[buildCarMatchKey(car)] = resolved;
        }
      });
      setScanParkedMap(parkedMap);

      if (matches.length === 1) {
        const onlyCar = matches[0];
        const hit = resolveCarParkedStatus(onlyCar, parkedMap, activeTicketsRef.current);
        if (hit) {
          hasScanMatchesRef.current = true;
          setScanMatches(matches);
          setScanError('');
          return 'matched';
        }
        selectMatchedCar(onlyCar, parkedMap);
        return 'matched';
      }

      hasScanMatchesRef.current = true;
      setScanError('');
      setScanMatches(matches);
      return 'matched';
    } catch (err) {
      console.error('Pass lookup failed:', err);
      if (!isMountedRef.current || scannerSessionRef.current !== activeSession) {
        return 'cancelled';
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return 'offline';
      }
      return 'error';
    } finally {
      if (scannerSessionRef.current === activeSession) {
        scanBusyRef.current = false;
        if (isMountedRef.current) setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    scannerCallbacksRef.current = {
      matchScannedCode,
      applyScannerOutcomeError,
      t
    };
  });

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
          if (
            !videoRef.current ||
            videoRef.current.readyState !== 4 ||
            hasScanMatchesRef.current ||
            scanBusyRef.current ||
            selectingCarRef.current
          ) {
            return;
          }
          try {
            let detectedValue = '';
            if (nativeDetector) {
              const codes = await nativeDetector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                detectedValue = codes[0].rawValue;
              }
            } else if (window.jsQR) {
              canvas.width = videoRef.current.videoWidth;
              canvas.height = videoRef.current.videoHeight;
              ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = window.jsQR(imgData.data, imgData.width, imgData.height);
              if (code && code.data) {
                detectedValue = code.data;
              }
            }

            if (detectedValue) {
              const activeSession = scannerSessionRef.current;
              const outcome = await scannerCallbacksRef.current.matchScannedCode(detectedValue, true);
              if (isMountedRef.current && scannerSessionRef.current === activeSession) {
                scannerCallbacksRef.current.applyScannerOutcomeError(outcome);
              }
            }
          } catch { /* ignore frame read errors */ }
        }, 250);
      } catch {
        setScanError(scannerCallbacksRef.current.t('errCameraDenied'));
      }
    };

    startCamera();

    return () => {
      isCancelled = true;
      scannerSessionRef.current += 1;
      scanBusyRef.current = false;
      selectingCarRef.current = false;
      hasScanMatchesRef.current = false;
      if (isMountedRef.current) setIsLoading(false);
      if (scanInterval) clearInterval(scanInterval);
      if (stream) stream.getTracks().forEach(tr => tr.stop());
    };
  }, [showScannerModal, venueId]);

  const handleVipScanLookup = async (e) => {
    e.preventDefault();
    if (isLoading || scanBusyRef.current || selectingCarRef.current) return;
    setScanError('');
    setScanMatches([]);
    setScanParkedMap({});
    hasScanMatchesRef.current = false;

    const trimmedCode = String(scanInputCode || '').trim();
    if (!trimmedCode) {
      setScanError(t('errNoCarFound'));
      return;
    }

    const activeSession = scannerSessionRef.current;
    const result = await matchScannedCode(trimmedCode, false);
    if (!isMountedRef.current || scannerSessionRef.current !== activeSession) return;
    applyScannerOutcomeError(result);
  };

  const changeStatus = async (ticketId, field, newStatus) => {
    const updates = { [field]: newStatus };
    const now = Date.now();
    if (field === 'status') {
      if (newStatus === 'incoming') {
        updates['timestamps/incomingAt'] = now;
        updates.retrievedByUserId = auth.currentUser?.uid || null;
        updates.retrievedByName = effectiveShiftName;
        updates.retrievedByPhone = effectiveShiftPhone;
      } else if (newStatus === 'ready') {
        updates['timestamps/readyAt'] = now;
      } else if (newStatus === 'retrieved') {
        updates['timestamps/retrievedAt'] = now;
        updates.retrievedByUserId = auth.currentUser?.uid || null;
        updates.retrievedByName = effectiveShiftName;
        updates.retrievedByPhone = effectiveShiftPhone;
      }
    }
    await update(ref(db, `tickets/${ticketId}`), updates);
  };

  const handleQuickDropOff = async () => {
    if (quickDropOffBusyRef.current) return;
    quickDropOffBusyRef.current = true;
    setQuickDropOffBusy(true);
    setQuickDropOffError('');
    try {
      const ticketId = generateSecureTicketId();
      await set(ref(db, `tickets/${ticketId}`), {
        venueId: venueId,
        status: 'draft',
        parkedByUserId: auth.currentUser.uid,
        parkedByName: effectiveShiftName,
        parkedByPhone: effectiveShiftPhone,
        vehicle: { make: '', model: '', licensePlate: '', color: '' },
        timestamps: { created: Date.now() }
      });
      setQuickQrId(ticketId);
    } catch (err) {
      console.error('Quick QR drop-off failed:', err);
      setQuickDropOffError(t('handoffQuickQrError'));
    } finally {
      quickDropOffBusyRef.current = false;
      setQuickDropOffBusy(false);
    }
  };

  const matchesSearch = (tk) => {
    const q = queueSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (tk.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
      (tk.vehicle?.make || '').toLowerCase().includes(q) ||
      (tk.vehicle?.model || '').toLowerCase().includes(q) ||
      (tk.parkingSpot || '').toLowerCase().includes(q) ||
      String(tk.keyHook || '').toLowerCase().includes(q) ||
      (tk.returnLocation || '').toLowerCase().includes(q) ||
      (tk.tableNumber || '').toLowerCase().includes(q) ||
      (tk.roomNumber || '').toLowerCase().includes(q) ||
      (tk.guestName || '').toLowerCase().includes(q)
    );
  };

  const allDrafts = tickets.filter(tk => tk.status === 'draft');
  const allRequested = tickets
    .filter(tk => tk.status === 'requested')
    .sort((a, b) => {
      const vipDiff = (b.isVipMember ? 1 : 0) - (a.isVipMember ? 1 : 0);
      if (vipDiff !== 0) return vipDiff;
      return (a.timestamps?.requestedAt || 0) - (b.timestamps?.requestedAt || 0);
    });
  const allIncomingReady = tickets
    .filter(tk => tk.status === 'incoming' || tk.status === 'ready')
    .sort((a, b) => (a.status === 'ready' ? -1 : 1));
  const allParked = tickets
    .filter(tk => tk.status === 'parked')
    .sort((a, b) => {
      const rank = (x) =>
        x.billSyncStatus === 'prestage_requested'
          ? 3
          : x.wantsEvCharge && x.evStatus === 'queued'
            ? 2
            : x.billSyncStatus === 'prestaged'
              ? 1
              : 0;
      return rank(b) - rank(a);
    });
  const evQueuedCount = allParked.filter(tk => tk.wantsEvCharge && tk.evStatus === 'queued').length;

  const drafts = allDrafts.filter(matchesSearch);
  const requested = allRequested.filter(matchesSearch);
  const incomingReady = allIncomingReady.filter(matchesSearch);
  const parked = allParked.filter(matchesSearch);

  const occupiedSpots = allParked.map(tk => tk.parkingSpot);
  const occupiedKeyHooks = tickets
    .map(tk => tk.keyHook)
    .filter(Boolean)
    .map(h => String(h));
  const SelectArrow = isRtl ? ArrowLeft : ArrowRight;

  const formatWaitMins = (ts) => {
    if (!ts) return '';
    const mins = Math.max(0, Math.floor((nowTick - ts) / 60000));
    return mins < 1 ? '<1m' : `${mins}m`;
  };

  const renderRequestedCard = (tk, i) => {
    const waitStr = formatWaitMins(tk.timestamps?.requestedAt);
    return (
      <div
        key={tk.id}
        data-ticket-id={tk.id}
        className="ticket-card"
        style={{ borderInlineStart: '6px solid var(--danger-red)', marginBottom: 0, animationDelay: `${i * 0.04}s`, ...getFocusStyle(tk.id) }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span className="status-badge status-requested">{t('needsRetrieval')}</span>
            {tk.isVipMember && (
              <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b' }}>
                <Crown size={13} strokeWidth={2.4} />
                <span>{t('vipPriority1')}</span>
              </span>
            )}
          </div>
          {waitStr && (
            <span className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--danger-red)', background: 'rgba(239, 68, 68, 0.1)', padding: '3px 9px', borderRadius: '999px' }}>
              <Clock size={12} strokeWidth={2.5} />
              <span>{waitStr}</span>
            </span>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, fontWeight: 900, fontSize: '1.12rem' }}>
            {tk.vehicle?.make || 'Unknown'} {tk.vehicle?.model || ''}
          </h3>
          {tk.vehicle?.licensePlate && (
            <span className="plate-pill" style={{ fontSize: '0.84rem', padding: '3px 9px' }}>
              {tk.vehicle.licensePlate}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="status-badge status-parked" style={{ fontSize: '0.78rem', padding: '4px 10px' }}>
            {t('spot')}: {tk.parkingSpot || '-'}
          </span>
          {tk.keyHook && (
            <span className="inline-icon-row" style={{ background: '#0f172a', color: '#34d399', padding: '4px 10px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 800, fontFamily: 'monospace' }}>
              <KeyRound size={12} strokeWidth={2.4} />
              <span>{t('hook')} #{tk.keyHook}</span>
            </span>
          )}
          {tk.roomNumber && (
            <span className="inline-icon-row" style={{ background: '#ede9fe', color: '#6d28d9', padding: '4px 9px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 800 }}>
              <Building2 size={12} strokeWidth={2.4} />
              <span>{t('roomBadge', { room: tk.roomNumber })}</span>
            </span>
          )}
          {tk.noQrMode && (
            <span className="status-badge" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', fontSize: '0.7rem', padding: '3px 8px' }}>
              {t('noQrModeBadge')}
            </span>
          )}
          {tk.deskVerified && (
            <span className="inline-icon-row" style={{ background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 800 }}>
              <ShieldCheck size={12} strokeWidth={2.4} />
              <span>{t('deskVerifiedBadge')}</span>
            </span>
          )}
        </div>

        {tk.wantsWash && (
          <div style={{ padding: '8px 10px', background: '#f0f9ff', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, border: '1px solid #bae6fd' }}>
            {tk.washStatus === 'queued' && <span className="inline-icon-row" style={{ color: 'var(--warning-yellow)' }}><Droplets size={14} /> {t('washQueued')}</span>}
            {tk.washStatus === 'washing' && <span className="inline-icon-row" style={{ color: 'var(--accent-blue)' }}><Droplets size={14} /> {t('washingInProgress')}</span>}
            {tk.washStatus === 'completed' && <span className="inline-icon-row" style={{ color: 'var(--accent-green)' }}><Sparkles size={14} /> {t('washCompleted')}</span>}
          </div>
        )}
        {tk.wantsEvCharge && (
          <div className="inline-icon-row" style={{ padding: '8px 10px', background: '#fffbeb', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 800, border: '1px solid #fde68a', color: tk.evStatus === 'completed' ? 'var(--accent-green)' : '#b45309' }}>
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
              padding: '8px 10px',
              borderRadius: '10px',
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

        <div className="inline-icon-row" style={{ background: 'var(--bg-color)', padding: '10px 12px', borderRadius: '12px', fontSize: '0.88rem', fontWeight: 800, border: '1px solid var(--card-border)', color: 'var(--text-main)' }}>
          <MapPin size={15} strokeWidth={2.4} color="var(--accent-green)" />
          <span>{t('deliverToPrefix')}: {tk.returnLocation || 'Main Entrance'}</span>
        </div>

        <button
          onClick={() => changeStatus(tk.id, 'status', 'incoming')}
          className="btn-green"
          style={{ background: '#f59e0b', color: '#0f172a', boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)', fontWeight: 900 }}
        >
          <span>{t('bringCar')}</span>
          <SelectArrow size={16} strokeWidth={2.5} />
        </button>
      </div>
    );
  };

  const renderTransitCard = (tk, i) => (
    <div
      key={tk.id}
      data-ticket-id={tk.id}
      className="ticket-card"
      style={{ borderInlineStart: `6px solid ${tk.status === 'ready' ? 'var(--accent-green)' : 'var(--warning-yellow)'}`, marginBottom: 0, animationDelay: `${i * 0.04}s`, ...getFocusStyle(tk.id) }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <span className={`status-badge ${tk.status === 'ready' ? 'status-ready' : 'status-incoming'}`}>
          {tk.status === 'ready' ? t('waitingAtDoor') : t('onTheWayShort')}
        </span>
        {tk.returnLocation && (
          <span className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            <MapPin size={12} color="var(--accent-green)" />
            <span>{tk.returnLocation}</span>
          </span>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontWeight: 900, fontSize: '1.1rem' }}>
          {tk.vehicle?.make || 'Unknown'} {tk.vehicle?.model || ''}
        </h3>
        {tk.vehicle?.licensePlate && (
          <span className="plate-pill" style={{ fontSize: '0.84rem', padding: '3px 9px' }}>
            {tk.vehicle.licensePlate}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        {tk.parkingSpot && (
          <span className="status-badge status-parked" style={{ fontSize: '0.76rem', padding: '4px 9px' }}>
            {t('spot')} {tk.parkingSpot}
          </span>
        )}
        {tk.keyHook && (
          <span className="inline-icon-row" style={{ background: '#0f172a', color: '#34d399', padding: '4px 9px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 800, fontFamily: 'monospace' }}>
            <KeyRound size={12} strokeWidth={2.4} />
            <span>{t('hook')} #{tk.keyHook}</span>
          </span>
        )}
        {tk.roomNumber && (
          <span className="inline-icon-row" style={{ background: '#ede9fe', color: '#6d28d9', padding: '4px 9px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 800 }}>
            <Building2 size={12} strokeWidth={2.4} />
            <span>{t('roomBadge', { room: tk.roomNumber })}</span>
          </span>
        )}
        {tk.noQrMode && (
          <span className="status-badge" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', fontSize: '0.7rem', padding: '3px 8px' }}>
            {t('noQrModeBadge')}
          </span>
        )}
        {tk.deskVerified && (
          <span className="inline-icon-row" style={{ background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 800 }}>
            <ShieldCheck size={12} strokeWidth={2.4} />
            <span>{t('deskVerifiedBadge')}</span>
          </span>
        )}
      </div>

      {tk.status === 'incoming' ? (
        <button onClick={() => changeStatus(tk.id, 'status', 'ready')} className="btn-green" style={{ boxShadow: 'none' }}>
          {t('markReadyAtDoor')}
        </button>
      ) : (
        <button
          onClick={() => {
            const phoneDigits = String(tk.guestPhone || '').replace(/\D/g, '');
            const last4Phone = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : '';
            let verifyType = 'plate';
            let expectedValue = tk.vehicle?.licensePlate || '';

            if (tk.noQrMode) {
              if (tk.roomNumber) {
                verifyType = 'room';
                expectedValue = String(tk.roomNumber).trim();
              } else if (tk.keyHook) {
                verifyType = 'claim_tag';
                expectedValue = String(tk.keyHook).trim();
              } else if (last4Phone) {
                verifyType = 'phone';
                expectedValue = last4Phone;
              }
            } else if (tk.handoverPin) {
              verifyType = 'pin';
              expectedValue = tk.handoverPin;
            } else if (tk.roomNumber) {
              verifyType = 'room';
              expectedValue = String(tk.roomNumber).trim();
            } else if (last4Phone) {
              verifyType = 'phone';
              expectedValue = last4Phone;
            }

            setPromptConfig({
              isOpen: true,
              ticketId: tk.id,
              expectedPlate: expectedValue,
              verifyType,
              guestName: tk.guestName || '',
              deskVerified: Boolean(tk.deskVerified)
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
          <span>
            {tk.noQrMode && tk.roomNumber
              ? t('verifyRoomTitle')
              : tk.noQrMode && tk.keyHook
                ? t('verifyClaimTagTitle')
                : t('verifyPinHandover')}
          </span>
        </button>
      )}
    </div>
  );

  const renderDraftCard = (tk, i) => (
    <div
      key={tk.id}
      data-ticket-id={tk.id}
      className="ticket-card"
      style={{ borderInlineStart: '6px solid var(--draft-purple)', marginBottom: 0, animationDelay: `${i * 0.04}s`, ...getFocusStyle(tk.id) }}
    >
      <span className="status-badge status-draft">{t('draftTicket')}</span>
      <p style={{ margin: '4px 0', color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 500 }}>{t('draftTicketDesc')}</p>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button onClick={() => setDraftToEdit(tk)} className="btn-outline" style={{ flex: 1, minHeight: '44px', borderColor: 'var(--draft-purple)', color: 'var(--draft-purple)', boxShadow: 'none' }}>
          {t('completeDetails')}
        </button>
        {!tk.noQrMode && (
          <button
            type="button"
            onClick={() => setQuickQrId(tk.id)}
            className="btn-outline"
            style={{
              flex: 1,
              minHeight: '44px',
              borderColor: 'var(--accent-green)',
              color: 'var(--accent-green)',
              boxShadow: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <QrCode size={15} strokeWidth={2.3} />
            <span>{t('passQrShareBtn')}</span>
          </button>
        )}
      </div>
    </div>
  );

  const renderParkedCard = (tk, i) => (
    <div
      key={tk.id}
      data-ticket-id={tk.id}
      className="ticket-card"
      style={{
        borderInlineStart: `6px solid ${tk.billSyncStatus === 'prestage_requested' || (tk.wantsEvCharge && tk.evStatus === 'queued')
          ? '#f59e0b'
          : tk.billSyncStatus === 'prestaged'
            ? 'var(--accent-green)'
            : 'var(--accent-blue)'
          }`,
        marginBottom: 0,
        animationDelay: `${i * 0.04}s`,
        ...getFocusStyle(tk.id)
      }}
    >
      <button className="edit-icon-btn" onClick={() => setDraftToEdit(tk)} aria-label={t('editBtn')}>
        <Pencil size={15} strokeWidth={2.2} />
      </button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingInlineEnd: '28px', gap: '8px' }}>
        <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.05rem' }}>{tk.vehicle?.make || 'Unknown'} {tk.vehicle?.model || ''}</h3>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
          {tk.keyHook && (
            <span className="status-badge" style={{ background: '#0f172a', color: '#34d399', border: '1px solid #334155', fontSize: '0.74rem', padding: '4px 8px', fontFamily: 'monospace' }}>
              <KeyRound size={11} strokeWidth={2.4} />
              <span>#{tk.keyHook}</span>
            </span>
          )}
          {tk.roomNumber && (
            <span className="inline-icon-row" style={{ background: '#ede9fe', color: '#6d28d9', padding: '4px 9px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 800 }}>
              <Building2 size={12} strokeWidth={2.4} />
              <span>{t('roomBadge', { room: tk.roomNumber })}</span>
            </span>
          )}
          {tk.noQrMode && (
            <span className="status-badge" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', fontSize: '0.7rem', padding: '3px 8px' }}>
              {t('noQrModeBadge')}
            </span>
          )}
          {tk.deskVerified && (
            <span className="inline-icon-row" style={{ background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 800 }}>
              <ShieldCheck size={12} strokeWidth={2.4} />
              <span>{t('deskVerifiedBadge')}</span>
            </span>
          )}
          <span className="status-badge status-parked" style={{ fontSize: '0.74rem', padding: '4px 8px' }}>{tk.parkingSpot}</span>
        </div>
      </div>

      <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: 700, fontFamily: 'monospace', fontSize: '0.92rem' }}>
        {tk.vehicle?.licensePlate || ''}
      </p>

      {tk.billSyncStatus === 'prestage_requested' && (
        <div style={{ padding: '10px', background: '#fffbeb', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 800, border: '1.5px solid #f59e0b', display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
        <div className="inline-icon-row" style={{ padding: '8px 10px', background: '#ecfdf5', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-green)', border: '1px solid #a7f3d0' }}>
          <Sparkles size={14} strokeWidth={2.4} />
          <span>{t('preStagedUpFront')}{tk.tableNumber ? ` • ${t('table')} ${tk.tableNumber}` : ''}</span>
        </div>
      )}

      {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 && (
        <button
          type="button"
          onClick={() => setInspectTicket(tk)}
          className="btn-outline"
          style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          <ShieldCheck size={14} strokeWidth={2.3} />
          <span>{t('viewArrivalPhotos', { count: Object.keys(tk.damagePhotos).length })}</span>
        </button>
      )}

      {tk.wantsWash && (
        <div style={{ padding: '8px', background: '#f0f9ff', borderRadius: '8px', fontSize: '0.84rem', fontWeight: 700, border: '1px solid #bae6fd' }}>
          {tk.washStatus === 'queued' && <span className="inline-icon-row" style={{ color: 'var(--warning-yellow)' }}><Droplets size={14} /> {t('washQueued')}</span>}
          {tk.washStatus === 'washing' && <span className="inline-icon-row" style={{ color: 'var(--accent-blue)' }}><Droplets size={14} /> {t('washingInProgress')}</span>}
          {tk.washStatus === 'completed' && <span className="inline-icon-row" style={{ color: 'var(--accent-green)' }}><Sparkles size={14} /> {t('washCompleted')}</span>}
        </div>
      )}

      {tk.wantsEvCharge && (
        <div style={{ padding: '10px', background: '#fffbeb', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, border: '1px solid #fde68a', display: 'flex', flexDirection: 'column', gap: '8px' }}>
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

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {!tk.noQrMode && (
          <button
            type="button"
            onClick={() => setQuickQrId(tk.id)}
            className="btn-outline"
            style={{
              flex: 1,
              minHeight: '44px',
              padding: '8px 10px',
              fontSize: '0.8rem',
              boxShadow: 'none',
              borderColor: 'var(--accent-blue)',
              color: 'var(--accent-blue)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <QrCode size={15} strokeWidth={2.3} />
            <span>{t('passQrShareBtn')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setSummonTicket(tk);
            setSummonLocation(tk.returnLocation || returnLocations[0] || 'Main Entrance');
            setSummonRoomInput(tk.roomNumber || '');
          }}
          className="btn-outline"
          style={{
            flex: 1,
            minHeight: '44px',
            padding: '8px 10px',
            fontSize: '0.8rem',
            boxShadow: 'none',
            borderColor: 'var(--accent-green)',
            color: 'var(--accent-green)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <Car size={15} strokeWidth={2.3} />
          <span>{t('requestCarNoQr')}</span>
        </button>
      </div>
    </div>
  );

  const statTiles = [
    {
      id: 'requested',
      label: t('requested'),
      count: allRequested.length,
      color: 'var(--danger-red)',
      icon: Bell,
      urgent: allRequested.length > 0
    },
    {
      id: 'transit',
      label: t('transitReady'),
      count: allIncomingReady.length,
      color: 'var(--warning-yellow)',
      icon: Car,
      urgent: false
    },
    {
      id: 'parked',
      label: t('parked'),
      count: allParked.length,
      color: 'var(--accent-blue)',
      icon: ShieldCheck,
      urgent: false
    },
    {
      id: 'drafts',
      label: t('needsInfo'),
      count: allDrafts.length,
      color: 'var(--draft-purple)',
      icon: FileText,
      urgent: false
    }
  ];

  const resolvedScanMatches = scanMatches
    .map((car, originalIdx) => ({
      car,
      originalIdx,
      matchKey: buildCarMatchKey(car) || `${car.customerId || 'car'}_${originalIdx}`,
      parkedInfo: resolveCarParkedStatus(car, scanParkedMap, tickets)
    }))
    .sort((a, b) => Number(Boolean(a.parkedInfo)) - Number(Boolean(b.parkedInfo)));
  const selectableScanMatchCount = resolvedScanMatches.filter((m) => !m.parkedInfo).length;

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        {/* TOP HEADER BAR */}
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'nowrap',
            gap: '10px',
            marginBottom: '18px',
            width: '100%',
            boxSizing: 'border-box'
          }}
        >
          <div style={{ flex: 1, minWidth: 0, textAlign: isRtl ? 'right' : 'left' }}>
            <div
              className="inline-icon-row"
              style={{
                color: 'var(--accent-green)',
                fontWeight: 800,
                fontSize: '0.72rem',
                letterSpacing: '0.6px',
                textTransform: 'uppercase',
                marginBottom: '2px',
                maxWidth: '100%'
              }}
            >
              <span className="valet-live-dot" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {t('onShiftLabel')}: {effectiveShiftName}
              </span>
            </div>
            <h1
              className="heading-dashboard"
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}
            >
              {venueName || venueId}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              type="button"
              className="glass-icon-btn"
              style={{ width: '38px', height: '38px' }}
              aria-label={t('notifications')}
              title={t('notifications')}
              onClick={() => { setShowNotifModal(true); markNotificationInboxRead(currentUid); }}
            >
              <Bell size={18} strokeWidth={2.1} />
              {unreadNotifs > 0 && <span className="glass-notif-dot" />}
            </button>
            <button
              type="button"
              className="glass-icon-btn"
              style={{ width: '38px', height: '38px' }}
              aria-label={isDark ? t('lightMode') : t('darkMode')}
              title={isDark ? t('lightMode') : t('darkMode')}
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
            >
              {isDark ? <Sun size={18} strokeWidth={2.2} color="#f59e0b" /> : <Moon size={18} strokeWidth={2.2} />}
            </button>
            <LanguageSwitcher />
            <button
              type="button"
              onClick={handleValetLogout}
              className="glass-icon-btn"
              style={{ width: '38px', height: '38px', color: 'var(--danger-red)' }}
              aria-label={t('logout')}
              title={t('logout')}
            >
              <LogOut size={17} strokeWidth={2.3} />
            </button>
          </div>
        </div>

        {/* QUICK ACTIONS BAR */}
        <div className="valet-actions-bar">
          <button
            onClick={openScannerModal}
            className="btn-green"
            style={{ padding: '13px 14px', fontSize: '0.92rem' }}
          >
            <ScanLine size={17} strokeWidth={2.3} />
            <span>{t('scanGuestPass')}</span>
          </button>
          <button
            type="button"
            disabled={quickDropOffBusy}
            onClick={handleQuickDropOff}
            className="btn-purple"
            style={{
              padding: '13px 14px',
              fontSize: '0.92rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              opacity: quickDropOffBusy ? 0.78 : 1,
              cursor: quickDropOffBusy ? 'wait' : 'pointer'
            }}
          >
            {quickDropOffBusy ? (
              <Loader2 size={17} strokeWidth={2.4} style={{ animation: 'spin 0.9s linear infinite' }} />
            ) : (
              <Zap size={17} strokeWidth={2.3} />
            )}
            <span>{quickDropOffBusy ? t('pleaseWait') : t('quickQrDropOff')}</span>
          </button>
        </div>
        {quickDropOffError && (
          <div
            role="alert"
            style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: 'var(--danger-red)',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px'
            }}
          >
            <span>{quickDropOffError}</span>
            <button
              type="button"
              onClick={() => setQuickDropOffError('')}
              aria-label={t('close')}
              style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', padding: '4px' }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* 4-TILE COMMAND STRIP */}
        <div className="valet-command-grid">
          {statTiles.map(({ id, label, count, color, icon: Icon, urgent }) => {
            const isSelected = activeQueue === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveQueue(id)}
                className={`valet-stat-tile ${urgent && !isSelected ? 'urgent-pulse' : ''}`}
                style={{
                  borderColor: isSelected ? color : undefined,
                  background: isSelected ? `${color}14` : undefined
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <span className="valet-stat-count" style={{ color: urgent || isSelected ? color : 'var(--text-main)' }}>
                    {count}
                  </span>
                  <span
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '10px',
                      background: `${color}1f`,
                      color,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Icon size={16} strokeWidth={2.4} />
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', width: '100%' }}>
                  <span className="valet-stat-label" style={{ color: isSelected ? color : 'var(--text-muted)' }}>
                    {label}
                  </span>
                  {id === 'parked' && evQueuedCount > 0 && (
                    <span
                      className="inline-icon-row"
                      style={{
                        background: 'rgba(245, 158, 11, 0.2)',
                        border: '1px solid rgba(245, 158, 11, 0.55)',
                        color: '#f59e0b',
                        padding: '2px 7px',
                        borderRadius: '999px',
                        fontSize: '0.68rem',
                        fontWeight: 900
                      }}
                    >
                      <Zap size={11} strokeWidth={2.6} />
                      <span>{evQueuedCount}</span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* PINNED URGENT RETRIEVAL ALERT (WHEN VIEWING ANOTHER QUEUE) */}
        {activeQueue !== 'requested' && activeQueue !== 'all' && allRequested.length > 0 && (
          <button
            type="button"
            className="valet-urgent-banner animate-scale-in"
            onClick={() => setActiveQueue('requested')}
          >
            <span className="inline-icon-row">
              <Bell size={18} strokeWidth={2.5} />
              <span>{t('urgentRequestsAlert', { count: allRequested.length })}</span>
            </span>
            <SelectArrow size={18} strokeWidth={2.6} />
          </button>
        )}

        {activeQueue !== 'parked' && activeQueue !== 'all' && evQueuedCount > 0 && (
          <button
            type="button"
            className="valet-urgent-banner animate-scale-in"
            style={{
              background: 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)',
              borderColor: 'rgba(245, 158, 11, 0.6)',
              color: '#0f172a',
              boxShadow: '0 10px 26px rgba(245, 158, 11, 0.3)'
            }}
            onClick={() => setActiveQueue('parked')}
          >
            <span className="inline-icon-row">
              <Zap size={18} strokeWidth={2.6} />
              <span>{t('evRequestsWaitingAlert', { count: evQueuedCount })}</span>
            </span>
            <SelectArrow size={18} strokeWidth={2.6} />
          </button>
        )}

        {/* COMPACT SEARCH + ALL-QUEUES TOGGLE */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '210px' }}>
            <Search
              size={16}
              strokeWidth={2.2}
              color="var(--text-muted)"
              style={{ position: 'absolute', top: '50%', insetInlineStart: '13px', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              className="vibrant-input"
              placeholder={venueCategory === 'hotel' ? t('searchWithRoomPh') : t('searchQueuePlaceholder')}
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              style={{ paddingInlineStart: '38px', paddingInlineEnd: queueSearch ? '36px' : '14px', marginBottom: 0 }}
              autoComplete="off"
            />
            {queueSearch && (
              <button
                type="button"
                onClick={() => setQueueSearch('')}
                aria-label="Clear search"
                style={{ position: 'absolute', top: '50%', insetInlineEnd: '10px', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex' }}
              >
                <X size={16} strokeWidth={2.4} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveQueue(activeQueue === 'all' ? 'requested' : 'all')}
            className={activeQueue === 'all' ? 'btn-green' : 'btn-outline'}
            style={{ width: 'auto', padding: '11px 16px', fontSize: '0.86rem', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <LayoutGrid size={15} strokeWidth={2.3} />
            <span>{t('allQueues')} ({tickets.length})</span>
          </button>
        </div>

        {/* QUEUE CONTENT */}
        {activeQueue === 'all' ? (
          <div className="dashboard-grid" style={{ marginTop: 0 }}>
            {/* COLUMN 1: REQUESTED FIRST */}
            <div className="queue-column">
              <h2 className="queue-title" style={{ color: requested.length > 0 ? 'var(--danger-red)' : 'var(--text-main)' }}>
                {t('requested')} ({requested.length})
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {requested.map(renderRequestedCard)}
                {requested.length === 0 && (
                  <div className="valet-empty-state" style={{ padding: '26px 14px', fontSize: '0.84rem' }}>{t('noRequestsClear')}</div>
                )}
              </div>
            </div>

            {/* COLUMN 2: TRANSIT / READY */}
            <div className="queue-column">
              <h2 className="queue-title">{t('transitReady')} ({incomingReady.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {incomingReady.map(renderTransitCard)}
                {incomingReady.length === 0 && (
                  <div className="valet-empty-state" style={{ padding: '26px 14px', fontSize: '0.84rem' }}>{t('noTransitClear')}</div>
                )}
              </div>
            </div>

            {/* COLUMN 3: NEEDS INFO */}
            <div className="queue-column">
              <h2 className="queue-title">{t('needsInfo')} ({drafts.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {drafts.map(renderDraftCard)}
                {drafts.length === 0 && (
                  <div className="valet-empty-state" style={{ padding: '26px 14px', fontSize: '0.84rem' }}>{t('noDraftsClear')}</div>
                )}
              </div>
            </div>

            {/* COLUMN 4: PARKED */}
            <div className="queue-column">
              <h2 className="queue-title">{t('parked')} ({parked.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {parked.map(renderParkedCard)}
                {parked.length === 0 && (
                  <div className="valet-empty-state" style={{ padding: '26px 14px', fontSize: '0.84rem' }}>{t('noParkedClear')}</div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="animate-slide-up">
            {activeQueue === 'requested' && (
              requested.length === 0 ? (
                <div className="valet-empty-state">
                  <Bell size={28} strokeWidth={1.8} color="var(--accent-green)" />
                  <span>{t('noRequestsClear')}</span>
                </div>
              ) : (
                <div className="valet-cards-grid">{requested.map(renderRequestedCard)}</div>
              )
            )}

            {activeQueue === 'transit' && (
              incomingReady.length === 0 ? (
                <div className="valet-empty-state">
                  <Car size={28} strokeWidth={1.8} color="var(--warning-yellow)" />
                  <span>{t('noTransitClear')}</span>
                </div>
              ) : (
                <div className="valet-cards-grid">{incomingReady.map(renderTransitCard)}</div>
              )
            )}

            {activeQueue === 'parked' && (
              parked.length === 0 ? (
                <div className="valet-empty-state">
                  <ShieldCheck size={28} strokeWidth={1.8} color="var(--accent-blue)" />
                  <span>{t('noParkedClear')}</span>
                </div>
              ) : (
                <div className="valet-cards-grid">{parked.map(renderParkedCard)}</div>
              )
            )}

            {activeQueue === 'drafts' && (
              drafts.length === 0 ? (
                <div className="valet-empty-state">
                  <FileText size={28} strokeWidth={1.8} color="var(--draft-purple)" />
                  <span>{t('noDraftsClear')}</span>
                </div>
              ) : (
                <div className="valet-cards-grid">{drafts.map(renderDraftCard)}</div>
              )
            )}
          </div>
        )}
      </div>

      {/* 24-HOUR NOTIFICATION BELL MODAL */}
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
                    onClick={() => clearNotificationInbox(currentUid)}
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
                        removeNotificationFromInbox(currentUid, n.id);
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
                          removeNotificationFromInbox(currentUid, n.id);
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

      {(draftToEdit || scannedVipPrefill) && (
        <LogArrivalModal
          occupiedKeyHooks={occupiedKeyHooks}
          onClose={() => { setDraftToEdit(null); setScannedVipPrefill(null); }}
          venueId={venueId}
          parkingMap={parkingMap}
          venueCategory={venueCategory}
          occupiedSpots={occupiedSpots}
          knownPlates={knownPlates}
          editingTicket={draftToEdit}
          prefillVipData={scannedVipPrefill}
          valetName={effectiveShiftName}
          valetPhone={effectiveShiftPhone}
          lockDetails={Boolean(scannedVipPrefill || draftToEdit?.customerId)}
        />
      )}

      {quickQrId && (() => {
        const activeQrTicket = tickets.find((tk) => tk.id === quickQrId) || null;
        const qrVehicleTitle = `${activeQrTicket?.vehicle?.make || ''} ${activeQrTicket?.vehicle?.model || ''}`.trim();
        const qrPlate = activeQrTicket?.vehicle?.licensePlate || '';
        const qrVehicleLabel = qrVehicleTitle && qrPlate
          ? `${qrVehicleTitle} • ${qrPlate}`
          : (qrPlate || qrVehicleTitle);
        const isDraftPass = !activeQrTicket || activeQrTicket.status === 'draft';
        return (
          <div className="modal-overlay" onClick={() => setQuickQrId(null)}>
            <div
              className="animate-scale-in"
              style={{ width: '94%', maxWidth: '420px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <TicketHandoffCard
                ticketId={quickQrId}
                baseDomain={currentDomain}
                guestPhone={activeQrTicket?.guestPhone || ''}
                badgeLabel={isDraftPass ? t('draftTicket') : t('handoffWalkInBadge')}
                title={isDraftPass ? t('ticketReady') : t('digitalTicket')}
                subtitle={isDraftPass ? t('ticketReadyDesc') : t('handoffWalkInDesc')}
                vehicleLabel={qrVehicleLabel}
                qrSize={220}
                onClose={() => setQuickQrId(null)}
                closeLabel={t('closeAndReturn')}
              />
            </div>
          </div>
        );
      })()}

      <CustomPromptWidget
        isOpen={promptConfig.isOpen}
        title={
          promptConfig.verifyType === 'pin'
            ? t('verifySecretPinTitle')
            : promptConfig.verifyType === 'room'
              ? t('verifyRoomTitle')
              : promptConfig.verifyType === 'claim_tag'
                ? t('verifyClaimTagTitle')
                : promptConfig.verifyType === 'phone'
                  ? t('verifyPhoneTitle')
                  : t('verifyHandoverTitle')
        }
        message={
          promptConfig.verifyType === 'pin'
            ? t('verifyPinMsg')
            : promptConfig.verifyType === 'room'
              ? (promptConfig.deskVerified
                ? t('verifyRoomDeskVerifiedMsg', { name: promptConfig.guestName || 'Guest' })
                : t('verifyRoomMsg', { name: promptConfig.guestName || 'Guest' }))
              : promptConfig.verifyType === 'claim_tag'
                ? t('verifyClaimTagMsg')
                : promptConfig.verifyType === 'phone'
                  ? t('verifyPhoneMsg')
                  : t('verifyPlateMsg')
        }
        placeholder={
          promptConfig.verifyType === 'pin'
            ? t('pinPlaceholder')
            : promptConfig.verifyType === 'room'
              ? t('roomPlaceholder')
              : promptConfig.verifyType === 'claim_tag'
                ? t('claimTagPlaceholder')
                : promptConfig.verifyType === 'phone'
                  ? t('last4PhonePlaceholder')
                  : t('typePlatePlaceholder')
        }
        mismatchMessage={
          promptConfig.verifyType === 'pin'
            ? t('errPinMismatch')
            : promptConfig.verifyType === 'room'
              ? t('errRoomMismatch')
              : promptConfig.verifyType === 'claim_tag'
                ? t('errClaimTagMismatch')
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
                    <ArrivalPhotoImage
                      src={src}
                      ticket={inspectTicket}
                      alt={label}
                      variant="card"
                      surface="dark"
                      style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }}
                      fallbackStyle={{ height: '130px' }}
                    />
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
              <div className="scanner-error-banner" role="alert" aria-live="polite">
                <AlertTriangle size={15} strokeWidth={2.4} style={{ flexShrink: 0 }} />
                <span>{scanError}</span>
              </div>
            )}

            <form onSubmit={handleVipScanLookup} className="scanner-lookup-form">
              <input
                ref={scanInputRef}
                type="text"
                dir={scanInputCode ? 'ltr' : undefined}
                placeholder={t('passCodeOrPlatePlaceholder')}
                className="vibrant-input scanner-lookup-input"
                style={scanInputCode ? { unicodeBidi: 'isolate' } : undefined}
                value={scanInputCode}
                readOnly={isLoading}
                onChange={(e) => {
                  if (isLoading) return;
                  setScanInputCode(e.target.value);
                  setScanMatches([]);
                  setScanParkedMap({});
                  setScanError('');
                  hasScanMatchesRef.current = false;
                }}
              />
              <button
                type="submit"
                className="btn-green scanner-load-btn"
                disabled={isLoading}
                aria-busy={isLoading ? 'true' : 'false'}
              >
                {isLoading && <span className="scanner-load-spinner" aria-hidden="true" />}
                <span>{t('loadBtn')}</span>
              </button>
            </form>

            {resolvedScanMatches.length > 0 && (
              <div className="scanner-disambig-panel">
                <div className="scanner-disambig-header">
                  {resolvedScanMatches.length > 1 && (
                    <p className="inline-icon-row scanner-disambig-prompt">
                      <AlertTriangle size={14} strokeWidth={2.4} />
                      <span>{t('multiMatchPrompt', { count: resolvedScanMatches.length })}</span>
                    </p>
                  )}
                  <span
                    className={`scanner-disambig-count ${selectableScanMatchCount === 0 ? 'scanner-disambig-count--blocked' : ''}`}
                  >
                    {selectableScanMatchCount > 0
                      ? t('availableCountChip', { count: selectableScanMatchCount })
                      : t('allMatchesParkedChip')}
                  </span>
                </div>

                <ul className="scanner-match-list">
                  {resolvedScanMatches.map(({ car, originalIdx, matchKey, parkedInfo }) => {
                    const isParked = Boolean(parkedInfo);
                    const vehicleTitle = formatVehicleTitle(car);
                    const safeOwner = formatSafeGuestLabel(car.ownerName);
                    const colorLabel = String(car.color || '').trim();
                    const plateLabel = String(car.licensePlate || '').trim();
                    const passCodeLabel = String(car.vipCode || '').trim();

                    const cardBody = (
                      <>
                        <div className="scanner-match-top">
                          <div className="scanner-match-title">
                            <Car
                              size={16}
                              strokeWidth={2.3}
                              color={isParked ? 'var(--danger-red)' : 'var(--accent-green)'}
                              style={{ flexShrink: 0 }}
                            />
                            <span className="scanner-match-title-text">{vehicleTitle}</span>
                            {car.isVipMember && (
                              <Crown size={14} strokeWidth={2.4} color="#f59e0b" style={{ flexShrink: 0 }} />
                            )}
                          </div>

                          {isParked ? (
                            <span className="scanner-parked-chip">
                              <AlertTriangle size={12} strokeWidth={2.5} />
                              <span>
                                {parkedInfo.isSameVenue
                                  ? t('parkedAtSpotBadge', { spot: parkedInfo.spot })
                                  : t('alreadyParkedBadge')}
                              </span>
                            </span>
                          ) : (
                            <span className="scanner-select-cta">
                              <span>{t('selectBtn')}</span>
                              <SelectArrow size={14} strokeWidth={2.5} />
                            </span>
                          )}
                        </div>

                        <div className="scanner-match-meta">
                          {plateLabel && (
                            <span className="scanner-plate-chip" dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                              {plateLabel}
                            </span>
                          )}
                          {colorLabel && (
                            <span className="scanner-meta-pill">
                              <span
                                className="scanner-color-dot"
                                style={{ background: getCarColorHex(colorLabel) }}
                                aria-hidden="true"
                              />
                              <span>{colorLabel}</span>
                            </span>
                          )}
                          {passCodeLabel && (
                            <span
                              className="scanner-meta-pill scanner-code-pill"
                              dir="ltr"
                              style={{ unicodeBidi: 'isolate' }}
                            >
                              {passCodeLabel}
                            </span>
                          )}
                          {safeOwner && (
                            <span className="scanner-meta-pill">{safeOwner}</span>
                          )}
                        </div>

                        {isParked && (
                          <div className="scanner-blocked-reason">
                            <Lock size={13} strokeWidth={2.4} style={{ flexShrink: 0, marginBlockStart: '2px' }} />
                            <span>
                              {parkedInfo.isSameVenue
                                ? t('parkedHereReason', { spot: parkedInfo.spot })
                                : t('parkedElsewhereReason')}
                            </span>
                          </div>
                        )}
                      </>
                    );

                    return (
                      <li key={`${matchKey}_${originalIdx}`} className="scanner-match-item">
                        {isParked ? (
                          <div className="scanner-match-card scanner-match-card--blocked">
                            {cardBody}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="scanner-match-card scanner-match-card--selectable"
                            onClick={() => selectMatchedCar(car, scanParkedMap)}
                          >
                            {cardBody}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <button
                  type="button"
                  onClick={resetScannerSearch}
                  className="scanner-reset-btn"
                >
                  <RotateCcw size={15} strokeWidth={2.4} />
                  <span>{t('searchAgainBtn')}</span>
                </button>
              </div>
            )}

            <button type="button" onClick={closeScannerModal} className="btn-outline scanner-close-btn">{t('closeScanner')}</button>
          </div>
        </div>
      )}

      {summonTicket && (
        <div className="modal-overlay" onClick={() => setSummonTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '420px', textAlign: isRtl ? 'right' : 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px 0', fontWeight: 900 }}>{t('summonModalTitle')}</h3>
            <p style={{ margin: '0 0 14px 0', fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              {summonTicket.vehicle?.make} {summonTicket.vehicle?.model} ({summonTicket.vehicle?.licensePlate}) • {t('spot')} {summonTicket.parkingSpot}
            </p>
            <form onSubmit={handleValetSummonSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {String(venueCategory || '').toLowerCase() !== 'restaurant' && (
                <input
                  type="text"
                  maxLength={30}
                  placeholder={t('roomNumberPlaceholder')}
                  className="vibrant-input"
                  style={{ marginBottom: 0, fontWeight: 700 }}
                  value={summonRoomInput}
                  onChange={(e) => setSummonRoomInput(e.target.value)}
                />
              )}
              <select
                className="vibrant-input"
                style={{ marginBottom: 0 }}
                value={summonLocation}
                onChange={(e) => setSummonLocation(e.target.value)}
              >
                {returnLocations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>{t('confirmSummonBtn')}</button>
                <button type="button" onClick={() => setSummonTicket(null)} className="btn-outline" style={{ flex: 1 }}>{t('cancel')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {!activeShift && (
        <div className="modal-overlay" style={{ zIndex: 10000 }}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '430px', textAlign: isRtl ? 'right' : 'left', padding: '26px 22px' }}>
            <h2 className="heading-brand inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '1.45rem' }}>
              <User size={22} strokeWidth={2.4} color="var(--accent-green)" />
              <span>{t('shiftCheckInTitle')}</span>
            </h2>
            <p style={{ margin: '0 0 18px 0', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500, lineHeight: 1.5 }}>
              {t('shiftCheckInSubtitle')}
            </p>

            <form onSubmit={handleStartShift}>
              <input
                type="text"
                required
                autoFocus
                placeholder={t('shiftValetNamePlaceholder')}
                className="vibrant-input"
                style={{ marginBottom: '12px', fontWeight: 700 }}
                value={shiftNameInput}
                onChange={(e) => setShiftNameInput(e.target.value)}
              />

              {isPhoneLockedByDev ? (
                <div style={{ background: 'var(--bg-color)', border: '1.5px solid var(--card-border)', borderRadius: '12px', padding: '11px 14px', marginBottom: '14px' }}>
                  <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', marginBottom: '4px' }}>
                    <Lock size={12} strokeWidth={2.5} />
                    <span>{t('shiftPhoneLockedLabel')}</span>
                  </div>
                  <div className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-main)' }} dir="ltr">
                    <Phone size={14} strokeWidth={2.3} color="var(--accent-green)" />
                    <span>{userProfile.phone}</span>
                  </div>
                </div>
              ) : (
                <input
                  type="tel"
                  placeholder={t('shiftValetPhonePlaceholder')}
                  className="vibrant-input"
                  style={{ marginBottom: '14px', textAlign: isRtl ? 'right' : 'left' }}
                  value={shiftPhoneInput}
                  onChange={(e) => setShiftPhoneInput(e.target.value)}
                />
              )}

              <div
                className="inline-icon-row"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  alignItems: 'flex-start',
                  background: '#fffbeb',
                  color: '#92400e',
                  border: '1px solid #fde68a',
                  borderRadius: '12px',
                  padding: '11px 12px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  lineHeight: 1.45,
                  marginBottom: '18px'
                }}
              >
                <AlertTriangle size={16} strokeWidth={2.4} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{t('shiftLogoutReminder')}</span>
              </div>

              <button type="submit" className="btn-green" style={{ width: '100%' }}>
                {t('startShiftBtn')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}