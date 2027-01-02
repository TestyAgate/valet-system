import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Building2, UtensilsCrossed, Star, MapPin, Droplets, Zap, Banknote,
  Car, Briefcase, Crown, BarChart3, ReceiptText, ArrowRight, Check, X, Plus,
  Lock, Phone, Clock, Trash2, Search,
  Inbox, Mail, MessageCircle, Bell, Globe, Save, Layers, Sun, Moon,
  RefreshCw, ShieldCheck, AlertTriangle
} from 'lucide-react';
import { db, auth, functions } from '../../firebase';
import { ref, onValue, update, set, remove } from 'firebase/database';
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { initializeApp, getApps } from 'firebase/app';
import CustomConfirmWidget from '../common/CustomConfirmWidget';
import LanguageSwitcher from '../common/LanguageSwitcher';
import PasswordStrengthMeter, { evaluatePasswordStrength } from '../common/PasswordStrengthMeter';
import DevTicketInspectorTab from '../dev/DevTicketInspectorTab';
import DevTicketInspectorModal from '../dev/DevTicketInspectorModal';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { STARTUP_PLANS, getPlanById, getLocalizedPlan, isPlanAtLeast } from '../../config/planConfig';

const APP_STATUS_META = {
  new: { labelKey: 'dpAppStatusNew', tone: 'emerald' },
  contacted: { labelKey: 'dpAppStatusContacted', tone: 'sapphire' },
  demo_scheduled: { labelKey: 'dpAppStatusDemo', tone: 'amber' },
  approved: { labelKey: 'dpAppStatusApproved', tone: 'violet' },
  archived: { labelKey: 'dpAppStatusArchived', tone: 'neutral' }
};

const PLAN_TONE_MAP = {
  essential: 'neutral',
  boutique: 'sapphire',
  signature: 'emerald',
  elite: 'amber',
  enterprise: 'violet'
};

const resolveVenuePlanId = (venue) => {
  if (venue?.settings?.planId) return venue.settings.planId;
  return (venue?.settings?.tier || 1) === 2 ? 'signature' : 'essential';
};

const sanitizePortfolioId = (val = '') =>
  String(val)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

// Platform-wide roles require no venue assignment (add future global roles like 'support' here)
const PLATFORM_WIDE_ROLES = new Set(['developer']);
const isPlatformWideRole = (role) => PLATFORM_WIDE_ROLES.has(role);

const getRoleDisplayLabel = (role, t) => {
  const map = {
    valet_runner: t('dpRoleValet'),
    wash_team: t('dpRoleWash'),
    hostess: t('dpRoleHostess'),
    master_admin: t('dpRoleMasterAdmin'),
    group_admin: t('dpRoleGroupAdmin'),
    developer: t('dpRoleDeveloper')
  };
  return map[role] || (role ? String(role).replace(/_/g, ' ') : t('dpUnknown'));
};

const getServiceDisplayLabel = (type, t) => {
  if (type === 'Car Wash') return t('dpSvcCarWash');
  if (type === 'EV Charge') return t('dpSvcEvCharge');
  if (type === 'Valet Tip') return t('dpSvcValetTip');
  return type;
};

const getPaymentStatusLabel = (status, t) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'done') return t('dpStatusDone');
  if (normalized === 'active') return t('dpStatusActive');
  if (normalized === 'revoked') return t('dpStatusRevoked');
  if (normalized === 'canceled' || normalized === 'cancelled') return t('dpStatusCanceled');
  return status || t('dpUnknown');
};

const getLiveTicketStatusLabel = (status, t) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'requested') return t('dpStatusRequested');
  if (normalized === 'incoming') return t('dpStatusOnWay');
  if (normalized === 'ready') return t('dpStatusReady');
  if (normalized === 'parked') return t('dpStatusParked');
  if (normalized === 'draft') return t('dpStatusDraft');
  if (normalized === 'retrieved') return t('dpStatusDelivered');
  return status || t('dpUnknown');
};

export default function DeveloperView({ userProfile }) {
  const { isDark, setTheme } = useTheme();
  const { t, lang } = useLanguage();

  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      if (window.__tapbringFocusDevTab === 'applications') {
        return 'applications';
      }
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (['venues', 'applications', 'tickets', 'users', 'finance', 'customers'].includes(tab)) {
        return tab;
      }
    }
    return 'venues';
  });

  const [allVenues, setAllVenues] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [allTickets, setAllTickets] = useState([]);
  const [allApplications, setAllApplications] = useState([]);

  // Applications tab state
  const [appStatusFilter, setAppStatusFilter] = useState('all');
  const [appSearch, setAppSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [savingNoteId, setSavingNoteId] = useState(null);

  // Staff creation form
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('valet_runner');
  const [newUserVenue, setNewUserVenue] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffPhoneLocked, setNewStaffPhoneLocked] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [newStaffPortfolioId, setNewStaffPortfolioId] = useState('');
  const [isCreatingStaff, setIsCreatingStaff] = useState(false);
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [isSyncingClaims, setIsSyncingClaims] = useState(false);
  const [claimsSyncResult, setClaimsSyncResult] = useState(null);
  const [claimsSyncError, setClaimsSyncError] = useState('');
  const isSyncingClaimsRef = useRef(false);

  // Ticket & Photo Audit tab filters
  const [ticketVenueCategory, setTicketVenueCategory] = useState('all');
  const [ticketVenueFilter, setTicketVenueFilter] = useState('all');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [inspectDevTicketId, setInspectDevTicketId] = useState(null);
  const [devConfirm, setDevConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    isDanger: true,
    singleButton: false,
    confirmText: ''
  });

  // Venue creation & editing (5 Startup Plans — Developer-Only)
  const [newVenueId, setNewVenueId] = useState('');
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenuePlanId, setNewVenuePlanId] = useState('signature');
  const [newVenueCategory, setNewVenueCategory] = useState('hotel');
  const [newVenueLocation, setNewVenueLocation] = useState('');
  const [editingVenue, setEditingVenue] = useState(null);
  const [vipTrackerUser, setVipTrackerUser] = useState(null);
  const [vipTrackerNow, setVipTrackerNow] = useState(0);
  const [newVenuePortfolioId, setNewVenuePortfolioId] = useState('');
  const [isCreatingVenue, setIsCreatingVenue] = useState(false);
  const [isSavingVenue, setIsSavingVenue] = useState(false);
  const [isLoggingRenewal, setIsLoggingRenewal] = useState(false);

  // Category & search filters per tab
  const [venueCategoryFilter, setVenueCategoryFilter] = useState('all');
  const [venueSearch, setVenueSearch] = useState('');

  const [staffRoleFilter, setStaffRoleFilter] = useState('all');
  const [staffSearch, setStaffSearch] = useState('');

  const [financeCategory, setFinanceCategory] = useState('overview');
  const [financeOverviewFilter, setFinanceOverviewFilter] = useState('all');
  const [financeOverviewSearch, setFinanceOverviewSearch] = useState('');
  const [financeTxTypeFilter, setFinanceTxTypeFilter] = useState('all');
  const [financeTxVenueFilter, setFinanceTxVenueFilter] = useState('all');
  const [financeTxSearch, setFinanceTxSearch] = useState('');
  const [financeVipFilter, setFinanceVipFilter] = useState('all');
  const [financeVipSearch, setFinanceVipSearch] = useState('');

  const [customerCategoryFilter, setCustomerCategoryFilter] = useState('all');
  const [customerSearch, setCustomerSearch] = useState('');

  const parseCoords = (input = '') => {
    const str = String(input).trim();
    const match =
      str.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
      str.match(/[?&](?:q|ll|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/) ||
      str.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    return match ? { lat: parseFloat(match[1]), lng: parseFloat(match[2]) } : null;
  };

  useEffect(() => {
    const unsubVenues = onValue(ref(db, 'venues'), (snap) => {
      if (snap.exists()) setAllVenues(Object.keys(snap.val()).map((k) => ({ id: k, ...snap.val()[k] })));
      else setAllVenues([]);
    });
    const unsubUsers = onValue(ref(db, 'users'), (snap) => {
      if (snap.exists()) setAllUsers(Object.keys(snap.val()).map((k) => ({ uid: k, ...snap.val()[k] })));
      else setAllUsers([]);
    });
    const unsubTickets = onValue(ref(db, 'tickets'), (snap) => {
      if (snap.exists()) setAllTickets(Object.keys(snap.val()).map((k) => ({ id: k, ...snap.val()[k] })));
      else setAllTickets([]);
    });
    const unsubApps = onValue(ref(db, 'partnerApplications'), (snap) => {
      if (snap.exists()) {
        const list = Object.keys(snap.val())
          .map((k) => ({ id: k, ...snap.val()[k] }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setAllApplications(list);
      } else {
        setAllApplications([]);
      }
    });
    return () => {
      unsubVenues();
      unsubUsers();
      unsubTickets();
      unsubApps();
    };
  }, []);

  useEffect(() => {
    if (window.__tapbringFocusDevTab === 'applications') {
      window.__tapbringFocusDevTab = null;
    }
    const handleNavTab = (e) => {
      if (e.detail?.tab === 'applications') {
        setActiveTab('applications');
      }
    };
    window.addEventListener('tapbring-navigate-tab', handleNavTab);
    return () => window.removeEventListener('tapbring-navigate-tab', handleNavTab);
  }, []);

  const handleOpenVipTracker = useCallback((user) => {
    setVipTrackerNow(Date.now());
    setVipTrackerUser(user);
  }, []);

  const showNotice = (title, message, isDanger = false) => {
    setDevConfirm({
      isOpen: true,
      title,
      message,
      isDanger,
      singleButton: true,
      confirmText: t('dpOk'),
      onConfirm: () => setDevConfirm((prev) => ({ ...prev, isOpen: false })),
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const formatPlanOptionLabel = (plan) => {
    const loc = getLocalizedPlan(plan, lang);
    return `${loc.name} (${loc.price}${loc.period || ''})`;
  };

  const handleCreateVenue = async (e) => {
    e.preventDefault();
    if (isCreatingVenue) return;
    const cleanId = newVenueId.trim();
    const cleanName = newVenueName.trim();
    if (!cleanId || !cleanName) return;

    const coords = parseCoords(newVenueLocation);
    const hasWashEv = isPlanAtLeast(newVenuePlanId, 'signature');
    const selectedPlan = getPlanById(newVenuePlanId);
    const cleanPortfolio = sanitizePortfolioId(newVenuePortfolioId);

    setIsCreatingVenue(true);
    try {
      await set(ref(db, `venues/${cleanId}`), {
        name: cleanName,
        category: newVenueCategory,
        type: newVenueCategory,
        location: newVenueLocation.trim(),
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        ...(cleanPortfolio ? { portfolioId: cleanPortfolio } : {}),
        isActive: true,
        settings: {
          planId: selectedPlan.id,
          tier: hasWashEv ? 2 : 1,
          carWashEnabled: hasWashEv,
          carWashPrice: 25,
          evChargingEnabled: hasWashEv,
          evChargingPrice: 20,
          washFeePercent: 5,
          evFeePercent: 5,
          tipFeePercent: 5,
          returnLocations: ['Main Entrance']
        }
      });
      setNewVenueId('');
      setNewVenueName('');
      setNewVenueLocation('');
      setNewVenuePortfolioId('');
      showNotice(
        t('dpNoticeVenueCreatedTitle'),
        cleanPortfolio
          ? t('dpNoticeVenueCreatedGroupMsg', {
              name: cleanName,
              id: cleanId,
              plan: selectedPlan.name,
              group: cleanPortfolio
            })
          : t('dpNoticeVenueCreatedMsg', {
              name: cleanName,
              id: cleanId,
              plan: selectedPlan.name
            }),
        false
      );
    } catch (err) {
      showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
    } finally {
      setIsCreatingVenue(false);
    }
  };

  const handleSaveVenueEdit = async (e) => {
    e.preventDefault();
    if (!editingVenue || isSavingVenue) return;
    const coords = parseCoords(editingVenue.location);
    const planId = editingVenue.planId || 'essential';
    const legacyTier = isPlanAtLeast(planId, 'signature') ? 2 : 1;
    const cleanPortfolio = sanitizePortfolioId(editingVenue.portfolioId);

    setIsSavingVenue(true);
    try {
      await update(ref(db, `venues/${editingVenue.id}`), {
        name: editingVenue.name,
        category: editingVenue.category,
        type: editingVenue.category,
        location: (editingVenue.location || '').trim(),
        lat: coords ? coords.lat : null,
        lng: coords ? coords.lng : null,
        portfolioId: cleanPortfolio || null,
        'settings/planId': planId,
        'settings/tier': legacyTier,
        'settings/carWashPrice': Math.max(0, Number(editingVenue.carWashPrice) || 0),
        'settings/evChargingPrice': Math.max(0, Number(editingVenue.evChargingPrice) || 0),
        'settings/washFeePercent': Math.min(100, Math.max(0, Number(editingVenue.washFeePercent) || 0)),
        'settings/evFeePercent': Math.min(100, Math.max(0, Number(editingVenue.evFeePercent) || 0)),
        'settings/tipFeePercent': Math.min(100, Math.max(0, Number(editingVenue.tipFeePercent) || 0))
      });
      setEditingVenue(null);
      showNotice(t('dpNoticeVenueUpdatedTitle'), t('dpNoticeVenueUpdatedMsg'), false);
    } catch (err) {
      showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
    } finally {
      setIsSavingVenue(false);
    }
  };

  const handleQuickPlanChange = (venue, nextPlanId) => {
    const currentPlanId = resolveVenuePlanId(venue);
    if (currentPlanId === nextPlanId) return;
    const targetPlan = getLocalizedPlan(getPlanById(nextPlanId), lang);
    const legacyTier = isPlanAtLeast(nextPlanId, 'signature') ? 2 : 1;

    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpConfirmPlanBtn', { plan: targetPlan.name }),
      title: t('dpConfirmPlanTitle'),
      message: t('dpConfirmPlanMsg', {
        venue: venue.name || venue.id,
        plan: targetPlan.name,
        price: `${targetPlan.price}${targetPlan.period || ''}`
      }),
      isDanger: false,
      onConfirm: async () => {
        try {
          await update(ref(db, `venues/${venue.id}/settings`), {
            planId: targetPlan.id,
            tier: legacyTier
          });
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  // Application actions
  const handleUpdateApplicationStatus = async (appId, nextStatus) => {
    try {
      await update(ref(db, `partnerApplications/${appId}`), { status: nextStatus });
    } catch (err) {
      showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
    }
  };

  const handleSaveApplicationNotes = async (appId, currentSavedNote = '') => {
    const nextNote = (noteDrafts[appId] ?? currentSavedNote).trim();
    setSavingNoteId(appId);
    try {
      await update(ref(db, `partnerApplications/${appId}`), { devNotes: nextNote });
      setNoteDrafts((prev) => {
        const copy = { ...prev };
        delete copy[appId];
        return copy;
      });
    } catch (err) {
      showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
    } finally {
      setSavingNoteId(null);
    }
  };

  const promptDeleteApplication = (app) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpConfirmDeleteAppBtn'),
      title: t('dpConfirmDeleteAppTitle'),
      message: t('dpConfirmDeleteAppMsg', {
        venue: app.venueName || t('dpUnknown'),
        contact: app.contactName || t('dpUnknown')
      }),
      isDanger: true,
      onConfirm: async () => {
        try {
          await remove(ref(db, `partnerApplications/${app.id}`));
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpErrDeleteFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const handleCreateVenueFromLead = (app) => {
    const slug = (app.venueName || 'property')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);
    const isRest = /restaurant|dining|club|lounge/i.test(app.venueType || '');

    setNewVenueId(slug || `venue_${Date.now().toString().slice(-4)}`);
    setNewVenueName(app.venueName || '');
    setNewVenueCategory(isRest ? 'restaurant' : 'hotel');
    setNewVenuePlanId(app.planId || 'signature');
    setNewVenueLocation(app.cityCountry || '');
    setActiveTab('venues');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProvisionUser = async (e) => {
    e.preventDefault();
    if (isCreatingStaff) return;

    const isGroupAdmin = newUserRole === 'group_admin';
    const isPlatformWide = isPlatformWideRole(newUserRole);
    const cleanPortfolio = isGroupAdmin ? sanitizePortfolioId(newStaffPortfolioId) : '';

    if (isGroupAdmin && !cleanPortfolio) {
      return showNotice(t('dpErrGroupRequiredTitle'), t('dpErrGroupRequiredMsg'), true);
    }
    if (!isGroupAdmin && !isPlatformWide && !newUserVenue) {
      return showNotice(t('dpErrVenueRequiredTitle'), t('dpErrVenueRequiredMsg'), true);
    }

    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isAcceptable) {
      return showNotice(t('dpErrWeakPwTitle'), t('dpErrWeakPwMsg'), true);
    }

    const resolvedVenueId = isPlatformWide
      ? null
      : isGroupAdmin
        ? (allVenues.find((v) => v.portfolioId === cleanPortfolio)?.id || null)
        : newUserVenue;

    setIsCreatingStaff(true);
    let secondaryAuth = null;

    try {
      const appOptions = auth.app.options;
      const secondaryApp = getApps().find((app) => app.name === 'StaffCreator') || initializeApp(appOptions, 'StaffCreator');
      secondaryAuth = getAuth(secondaryApp);

      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, newEmail, newPassword);
      const newUid = userCredential.user.uid;

      await set(ref(db, `users/${newUid}`), {
        role: newUserRole,
        venueId: resolvedVenueId,
        email: newEmail,
        name: newStaffName.trim(),
        phone: newStaffPhone.trim(),
        phoneLocked: Boolean(newStaffPhoneLocked && newStaffPhone.trim()),
        createdAt: Date.now(),
        ...(cleanPortfolio ? { portfolioId: cleanPortfolio } : {})
      });

      const createdEmail = newEmail;
      setNewEmail('');
      setNewPassword('');
      setNewStaffName('');
      setNewStaffPhone('');
      setNewStaffPhoneLocked(false);
      setNewStaffPortfolioId('');
      if (isPlatformWide) {
        setNewUserVenue('');
      }
      showNotice(
        t('dpNoticeAccountCreatedTitle'),
        isPlatformWide
          ? t('dpNoticeAccountGlobalMsg', { email: createdEmail })
          : isGroupAdmin
            ? t('dpNoticeAccountGroupMsg', { email: createdEmail, group: cleanPortfolio })
            : t('dpNoticeAccountVenueMsg', { email: createdEmail, venue: resolvedVenueId }),
        false
      );
    } catch (error) {
      showNotice(t('dpErrCreationTitle'), error.message, true);
    } finally {
      if (secondaryAuth) {
        await secondaryAuth.signOut().catch(() => {});
      }
      setIsCreatingStaff(false);
    }
  };

  const handleSaveStaffEdit = async (e) => {
    e.preventDefault();
    if (!editingStaff || isSavingStaff) return;
    const cleanPhone = (editingStaff.phone || '').trim();
    const isGroupAdmin = editingStaff.role === 'group_admin';
    const isPlatformWide = isPlatformWideRole(editingStaff.role);
    const cleanPortfolio = isGroupAdmin ? sanitizePortfolioId(editingStaff.portfolioId) : '';

    if (isGroupAdmin && !cleanPortfolio) {
      return showNotice(t('dpErrGroupRequiredTitle'), t('dpErrGroupRequiredMsg'), true);
    }

    const updates = {
      name: (editingStaff.name || '').trim(),
      phone: cleanPhone,
      phoneLocked: Boolean(editingStaff.phoneLocked && cleanPhone),
      role: editingStaff.role,
      portfolioId: cleanPortfolio || null
    };
    if (isPlatformWide && editingStaff.clearLegacyVenue) {
      updates.venueId = null;
    }

    setIsSavingStaff(true);
    try {
      await update(ref(db, `users/${editingStaff.uid}`), updates);
      setEditingStaff(null);
      showNotice(t('dpNoticeStaffUpdatedTitle'), t('dpNoticeStaffUpdatedMsg'), false);
    } catch (err) {
      showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
    } finally {
      setIsSavingStaff(false);
    }
  };

  const promptDeleteTicket = (ticket) => {
    const vehicleDesc = `${ticket.vehicle?.make || t('dpVehicleFallback')} ${ticket.vehicle?.licensePlate || ''}`.trim();
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpDeleteTicketBtn'),
      title: t('dpConfirmDeleteTicketTitle'),
      message: t('dpConfirmDeleteTicketMsg', { id: ticket.id, vehicle: vehicleDesc }),
      isDanger: true,
      onConfirm: async () => {
        try {
          await remove(ref(db, `tickets/${ticket.id}`));
          setInspectDevTicketId((prev) => (prev === ticket.id ? null : prev));
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpErrDeleteFailedTitle'), err?.message || t('dpErrDeleteTicketMsg'), true);
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const handleResetPassword = async (emailToReset) => {
    if (!emailToReset) {
      return showNotice(t('dpErrMissingEmailTitle'), t('dpErrMissingEmailMsg'), true);
    }
    try {
      await sendPasswordResetEmail(auth, emailToReset);
      showNotice(t('dpNoticeResetSentTitle'), t('dpNoticeResetSentMsg', { email: emailToReset }), false);
    } catch (err) {
      showNotice(t('dpErrResetFailedTitle'), err.message, true);
    }
  };

  const promptDeleteVenue = (venueId) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpConfirmDeleteVenueBtn'),
      title: t('dpConfirmDeleteVenueTitle'),
      message: t('dpConfirmDeleteVenueMsg', { venueId }),
      isDanger: true,
      onConfirm: async () => {
        try {
          await remove(ref(db, `venues/${venueId}`));
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpErrDeleteFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const deletingUserRef = useRef(false);

  const handleBackfillStaffClaims = async () => {
    if (isSyncingClaimsRef.current) return;
    isSyncingClaimsRef.current = true;
    setIsSyncingClaims(true);
    setClaimsSyncError('');
    try {
      const callBackfill = httpsCallable(functions, 'backfillStaffClaims');
      const res = await callBackfill({});
      const data = res?.data || {};
      setClaimsSyncResult({
        total: Number(data.total) || 0,
        updated: Number(data.updated) || 0,
        missingAuth: Number(data.missingAuth) || 0,
        failed: Number(data.failed) || 0
      });
    } catch (err) {
      setClaimsSyncError(err?.message || t('dpSyncClaimsError'));
    } finally {
      isSyncingClaimsRef.current = false;
      setIsSyncingClaims(false);
    }
  };

  const promptDeleteStaff = (uid, email) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpConfirmDeleteStaffBtn'),
      title: t('dpConfirmDeleteStaffTitle'),
      message: t('dpConfirmDeleteStaffMsg', { target: email || uid }),
      isDanger: true,
      onConfirm: async () => {
        if (deletingUserRef.current) return;
        deletingUserRef.current = true;
        try {
          const callDeleteUser = httpsCallable(functions, 'deleteUserAccount');
          await callDeleteUser({ uid });
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpErrDeleteFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
        } finally {
          deletingUserRef.current = false;
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptDeleteCustomer = (uid, email) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpConfirmDeleteCustomerBtn'),
      title: t('dpConfirmDeleteCustomerTitle'),
      message: t('dpConfirmDeleteCustomerMsg', { target: email || uid }),
      isDanger: true,
      onConfirm: async () => {
        if (deletingUserRef.current) return;
        deletingUserRef.current = true;
        try {
          const callDeleteUser = httpsCallable(functions, 'deleteUserAccount');
          await callDeleteUser({ uid });
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpErrDeleteFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
        } finally {
          deletingUserRef.current = false;
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptToggleCustomerVip = (customer) => {
    const currentlyVip = Boolean(customer.isVipMember);
    const target = customer.email || customer.name || customer.uid;
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: currentlyVip ? t('dpConfirmRevokeVipBtn') : t('dpConfirmGrantVipBtn'),
      title: currentlyVip ? t('dpConfirmRevokeVipTitle') : t('dpConfirmGrantVipTitle'),
      message: currentlyVip
        ? t('dpConfirmRevokeVipMsg', { target })
        : t('dpConfirmGrantVipMsg', { target }),
      isDanger: currentlyVip,
      onConfirm: async () => {
        const now = Date.now();
        try {
          if (currentlyVip) {
            const revokeLog = {
              id: `pay_${now}`,
              plan: BRAND_CONFIG.vipPlanName,
              price: 0,
              method: 'Admin Action',
              last4: '----',
              date: now,
              status: 'Revoked'
            };
            await update(ref(db, `users/${customer.uid}`), {
              isVipMember: false,
              'vipSubscription/status': 'Revoked',
              [`vipPayments/${revokeLog.id}`]: revokeLog
            });
          } else {
            const grantLog = {
              id: `pay_${now}`,
              plan: BRAND_CONFIG.vipPlanName,
              price: 49,
              method: customer.vipSubscription?.method || 'Admin Override',
              last4: customer.vipSubscription?.last4 || 'COMP',
              date: now,
              nextRenewal: now + 30 * 24 * 60 * 60 * 1000,
              status: 'Done'
            };
            await update(ref(db, `users/${customer.uid}`), {
              isVipMember: true,
              vipSubscription: grantLog,
              [`vipPayments/${grantLog.id}`]: grantLog
            });
          }
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptForceReleaseTicket = (ticket) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: t('dpForceReleaseBtn'),
      title: t('dpConfirmForceReleaseTitle'),
      message: t('dpConfirmForceReleaseMsg', {
        vehicle: ticket.vehicle?.make || t('dpVehicleFallback'),
        plate: ticket.vehicle?.licensePlate || t('dpNoPlate'),
        spot: ticket.parkingSpot || t('dpActiveQueue')
      }),
      isDanger: false,
      onConfirm: async () => {
        try {
          await update(ref(db, `tickets/${ticket.id}`), {
            status: 'retrieved',
            'timestamps/retrievedAt': Date.now()
          });
          setDevConfirm((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          showNotice(t('dpErrReleaseFailedTitle'), err?.message || t('dpErrReleaseFailedMsg'), true);
        }
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const formatTxDateTime = (timestamp) => {
    if (!timestamp) return { date: '-', time: '-' };
    const d = new Date(timestamp);
    try {
      return {
        date: d.toLocaleDateString(lang || undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
        time: d.toLocaleTimeString(lang || undefined, { hour: '2-digit', minute: '2-digit' })
      };
    } catch {
      return {
        date: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
        time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
    }
  };

  const existingPortfolios = Array.from(
    new Set(
      [
        ...allVenues.map((v) => v.portfolioId),
        ...allUsers.map((u) => u.portfolioId)
      ].filter(Boolean)
    )
  ).sort();

  const staffPwStrength = evaluatePasswordStrength(newPassword);
  const newAppsCount = allApplications.filter((a) => (a.status || 'new') === 'new').length;
  const devPushTokenCount = allUsers
    .filter((u) => u.role === 'developer' && u.fcmTokens)
    .reduce((sum, u) => sum + Object.keys(u.fcmTokens || {}).length, 0);

  const enrichedTickets = useMemo(() => {
    const venueMap = {};
    allVenues.forEach((v) => {
      venueMap[v.id] = v;
    });

    const usersById = {};
    const customerByPlate = {};
    allUsers.forEach((u) => {
      usersById[u.uid] = u;
      if (u.garage) {
        Object.values(u.garage).forEach((car) => {
          const p = (car.licensePlate || '').trim().toUpperCase();
          if (p) customerByPlate[p] = u;
        });
      }
    });

    return allTickets
      .map((tk) => {
        const venue = venueMap[tk.venueId] || {};
        const venueCat = (venue.category || venue.type || 'hotel').toLowerCase();
        const plateKey = (tk.vehicle?.licensePlate || '').trim().toUpperCase();
        const customer =
          (tk.customerId && usersById[tk.customerId]) ||
          (plateKey && customerByPlate[plateKey]) ||
          null;
        const parkedStaff = tk.parkedByUserId ? usersById[tk.parkedByUserId] : null;
        const retrievedStaff = tk.retrievedByUserId ? usersById[tk.retrievedByUserId] : null;
        const photoList = ['front', 'back', 'left', 'right']
          .map((angle) => ({ angle, src: tk.damagePhotos?.[angle] || null }))
          .filter((p) => Boolean(p.src));
        const latestTs =
          tk.timestamps?.retrievedAt ||
          tk.timestamps?.readyAt ||
          tk.timestamps?.incomingAt ||
          tk.timestamps?.requestedAt ||
          tk.timestamps?.parkedAt ||
          tk.timestamps?.created ||
          0;
        return {
          ...tk,
          _venueName: venue.name || tk.venueId || '',
          _venueCategory: venueCat,
          _customerName: customer?.name || '',
          _customerEmail: customer?.email || '-',
          _customerPhone: customer?.phone || tk.guestPhone || '-',
          _parkedByName: tk.parkedByName || parkedStaff?.name || parkedStaff?.email || '-',
          _parkedByPhone: tk.parkedByPhone || parkedStaff?.phone || '',
          _retrievedByName: tk.retrievedByName || retrievedStaff?.name || retrievedStaff?.email || '-',
          _retrievedByPhone: tk.retrievedByPhone || retrievedStaff?.phone || '',
          _photos: photoList,
          _latestTs: latestTs
        };
      })
      .sort((a, b) => b._latestTs - a._latestTs);
  }, [allTickets, allVenues, allUsers]);

  const activeInspectedTicket = useMemo(
    () => (inspectDevTicketId ? enrichedTickets.find((tk) => tk.id === inspectDevTicketId) || null : null),
    [enrichedTickets, inspectDevTicketId]
  );

  const primaryTabs = [
    { id: 'venues', label: `${t('dpTabVenues')} (${allVenues.length})` },
    { id: 'applications', label: `${t('dpTabApplications')} (${allApplications.length})`, badge: newAppsCount },
    { id: 'tickets', label: t('dpTabTickets') },
    { id: 'users', label: t('dpTabStaff') },
    { id: 'finance', label: t('dpTabRevenue') },
    { id: 'customers', label: t('dpTabCustomers') }
  ];

  const operatorEmail = userProfile?.email || auth.currentUser?.email;

  return (
    <div className={`app-container dev-portal-scope ${activeTab === 'tickets' ? 'dev-portal-scope--tickets' : ''}`}>
      <datalist id="dev-portfolio-options">
        {existingPortfolios.map((pid) => (
          <option key={pid} value={pid} />
        ))}
      </datalist>

      <div className="dashboard-wrapper">
        {/* TOP HEADER */}
        <header className="dp-header">
          <div>
            <span className="dp-header-eyebrow">
              <span>{BRAND_CONFIG.appName} {t('dpHqBadge')}</span>
              <span aria-hidden="true">&bull;</span>
              {operatorEmail ? (
                <span dir="ltr" className="dp-ltr">{operatorEmail}</span>
              ) : (
                <span>{t('dpSuperAdmin')}</span>
              )}
            </span>
            <h1 className="dp-header-title">{t('dpControlRoomTitle')}</h1>
          </div>

          <div className="dp-header-actions">
            <span
              title={t('dpPushTooltip')}
              className={`dp-push-badge dp-num ${devPushTokenCount > 0 ? 'dp-push-badge--armed' : 'dp-push-badge--unarmed'}`}
            >
              <Bell size={14} aria-hidden="true" />
              <span>
                {devPushTokenCount > 0
                  ? t(devPushTokenCount === 1 ? 'dpPushArmedSingle' : 'dpPushArmedPlural', { count: devPushTokenCount })
                  : t('dpPushUnarmed')}
              </span>
            </span>

            <LanguageSwitcher
              className="dev-lang-toggle-btn"
              iconSize={16}
              iconColor={isDark ? '#34d399' : '#047857'}
            />

            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className="dev-theme-toggle-btn"
              aria-label={isDark ? t('dpSwitchToLight') : t('dpSwitchToDark')}
              title={isDark ? t('dpSwitchToLight') : t('dpSwitchToDark')}
            >
              {isDark ? (
                <Sun size={16} className="dp-theme-icon-sun" aria-hidden="true" />
              ) : (
                <Moon size={16} className="dp-theme-icon-moon" aria-hidden="true" />
              )}
              <span>{isDark ? t('dpLightMode') : t('dpDarkMode')}</span>
            </button>

            <button
              type="button"
              onClick={() => signOutAndUnbindPush()}
              className="dev-header-logout-btn"
            >
              {t('dpLogout')}
            </button>
          </div>
        </header>

        {/* PRIMARY NAVIGATION TABS */}
        <nav className="dp-nav-tabs" aria-label={t('dpControlRoomTitle')}>
          {primaryTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`dp-nav-tab dp-num ${activeTab === tab.id ? 'is-active' : ''}`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span className="dp-nav-badge dp-num">
                  {t('dpNewTag', { count: tab.badge })}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div>
          {/* ===================== 1. CLIENT VENUES (5-PLAN CONTROL) ===================== */}
          {activeTab === 'venues' && (() => {
            const q = venueSearch.trim().toLowerCase();
            const hotelsCount = allVenues.filter((v) => (v.category || v.type || 'hotel') === 'hotel').length;
            const restCount = allVenues.filter((v) => (v.category || v.type || 'hotel') === 'restaurant').length;

            const filteredVenues = allVenues.filter((v) => {
              const cat = (v.category || v.type || 'hotel').toLowerCase();
              const planId = resolveVenuePlanId(v);
              const planObj = getPlanById(planId);
              if (venueCategoryFilter === 'hotel' && cat !== 'hotel') return false;
              if (venueCategoryFilter === 'restaurant' && cat !== 'restaurant') return false;
              if (STARTUP_PLANS.some((p) => p.id === venueCategoryFilter) && planId !== venueCategoryFilter) return false;
              if (!q) return true;
              return (
                (v.id || '').toLowerCase().includes(q) ||
                (v.name || '').toLowerCase().includes(q) ||
                (v.location || '').toLowerCase().includes(q) ||
                (v.portfolioId || '').toLowerCase().includes(q) ||
                cat.includes(q) ||
                planObj.name.toLowerCase().includes(q)
              );
            });

            return (
              <div className="dp-stack animate-slide-up">
                {/* ADD NEW CLIENT VENUE */}
                <section className="dp-card">
                  <h2 className="dp-card-title">{t('dpAddVenueTitle')}</h2>
                  <form onSubmit={handleCreateVenue} className="dp-form-grid">
                    <div className="dp-field">
                      <label htmlFor="dp-new-venue-id" className="dp-field-label">
                        {t('dpFieldVenueId')}
                      </label>
                      <input
                        id="dp-new-venue-id"
                        type="text"
                        dir="ltr"
                        required
                        className="dp-input dp-ltr"
                        value={newVenueId}
                        onChange={(e) => setNewVenueId(e.target.value.toLowerCase().replace(/\s+/g, '_'))}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-new-venue-name" className="dp-field-label">
                        {t('dpFieldDisplayName')}
                      </label>
                      <input
                        id="dp-new-venue-name"
                        type="text"
                        required
                        className="dp-input"
                        value={newVenueName}
                        onChange={(e) => setNewVenueName(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-new-venue-cat" className="dp-field-label">
                        {t('dpFieldCategory')}
                      </label>
                      <select
                        id="dp-new-venue-cat"
                        className="dp-select"
                        value={newVenueCategory}
                        onChange={(e) => setNewVenueCategory(e.target.value)}
                      >
                        <option value="hotel">{t('dpHotel')}</option>
                        <option value="restaurant">{t('dpRestaurant')}</option>
                      </select>
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-new-venue-loc" className="dp-field-label">
                        {t('dpFieldLocationGps')}
                      </label>
                      <input
                        id="dp-new-venue-loc"
                        type="text"
                        placeholder={t('dpLocationPlaceholder')}
                        className="dp-input"
                        value={newVenueLocation}
                        onChange={(e) => setNewVenueLocation(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-new-venue-plan" className="dp-field-label">
                        {t('dpFieldSaasPlan')}
                      </label>
                      <select
                        id="dp-new-venue-plan"
                        className="dp-select"
                        value={newVenuePlanId}
                        onChange={(e) => setNewVenuePlanId(e.target.value)}
                      >
                        {STARTUP_PLANS.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {formatPlanOptionLabel(plan)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-new-venue-portfolio" className="dp-field-label">
                        <span>{t('dpFieldPortfolioGroup')}</span>
                        <span className="dp-field-optional">({t('dpOptional')})</span>
                      </label>
                      <input
                        id="dp-new-venue-portfolio"
                        list="dev-portfolio-options"
                        dir="ltr"
                        className="dp-input dp-ltr"
                        value={newVenuePortfolioId}
                        onChange={(e) => setNewVenuePortfolioId(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <button
                        type="submit"
                        disabled={isCreatingVenue}
                        aria-busy={isCreatingVenue}
                        className="dp-btn dp-btn--emerald"
                      >
                        {isCreatingVenue && <span className="dev-spinner" aria-hidden="true" />}
                        <span>{isCreatingVenue ? t('dpCreating') : t('dpCreateVenueBtn')}</span>
                      </button>
                    </div>
                  </form>
                </section>

                {/* VENUE DIRECTORY WITH CATEGORIES & SEARCH */}
                <section className="dp-table-card">
                  <div className="dp-table-card-toolbar">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                      <div className="dp-pill-group">
                        <button
                          type="button"
                          className={`dp-pill dp-num ${venueCategoryFilter === 'all' ? 'is-active' : ''}`}
                          onClick={() => setVenueCategoryFilter('all')}
                        >
                          {t('dpAll')} ({allVenues.length})
                        </button>
                        <button
                          type="button"
                          className={`dp-pill dp-num ${venueCategoryFilter === 'hotel' ? 'is-active' : ''}`}
                          onClick={() => setVenueCategoryFilter('hotel')}
                        >
                          <Building2 size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>{t('dpHotels')} ({hotelsCount})</span>
                        </button>
                        <button
                          type="button"
                          className={`dp-pill dp-num ${venueCategoryFilter === 'restaurant' ? 'is-active' : ''}`}
                          onClick={() => setVenueCategoryFilter('restaurant')}
                        >
                          <UtensilsCrossed size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>{t('dpRestaurants')} ({restCount})</span>
                        </button>
                        {STARTUP_PLANS.map((plan) => {
                          const cnt = allVenues.filter((v) => resolveVenuePlanId(v) === plan.id).length;
                          return (
                            <button
                              key={plan.id}
                              type="button"
                              className={`dp-pill dp-num ${venueCategoryFilter === plan.id ? 'is-active' : ''}`}
                              onClick={() => setVenueCategoryFilter(plan.id)}
                            >
                              {(plan.id === 'signature' || plan.id === 'elite' || plan.id === 'enterprise') && (
                                <Star size={13} strokeWidth={2.2} aria-hidden="true" />
                              )}
                              <span>{plan.name} ({cnt})</span>
                            </button>
                          );
                        })}
                      </div>
                      <span className="dp-text-muted dp-num" style={{ fontSize: '0.82rem' }}>
                        {t('dpShowingVenuesOf', { shown: filteredVenues.length, total: allVenues.length })}
                      </span>
                    </div>

                    <div className="dp-search-wrap">
                      <Search size={16} className="dp-search-icon" aria-hidden="true" />
                      <input
                        type="text"
                        placeholder={t('dpSearchVenuesPh')}
                        className="dp-input dp-search-input"
                        value={venueSearch}
                        onChange={(e) => setVenueSearch(e.target.value)}
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  {filteredVenues.length === 0 ? (
                    <p className="dp-empty-state">{t('dpNoVenuesMatch')}</p>
                  ) : (
                    <div className="dp-table-scroll">
                      <table className="dp-table">
                        <thead>
                          <tr>
                            <th>{t('dpColVenueId')}</th>
                            <th>{t('dpColDisplayName')}</th>
                            <th>{t('dpColCategory')}</th>
                            <th>{t('dpColLocationGps')}</th>
                            <th>{t('dpColHqSplits')}</th>
                            <th>{t('dpColSaasPlan')}</th>
                            <th>{t('dpColActions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredVenues.map((v) => {
                            const planId = resolveVenuePlanId(v);
                            const isRestaurant = (v.category || v.type || 'hotel') === 'restaurant';
                            return (
                              <tr key={v.id}>
                                <td>
                                  <span dir="ltr" className="dp-text-primary dp-ltr dp-mono" style={{ fontSize: '0.86rem' }}>
                                    {v.id}
                                  </span>
                                </td>
                                <td>
                                  <div className="dp-text-primary">{v.name || t('dpUnnamedVenue')}</div>
                                  {v.portfolioId && (
                                    <span className="dp-chip dp-chip--violet" style={{ marginBlockStart: '5px' }}>
                                      <Layers size={11} aria-hidden="true" />
                                      <span dir="ltr" className="dp-ltr">
                                        {t('dpGroupLabel', { id: v.portfolioId })}
                                      </span>
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <span className="inline-icon-row dp-text-secondary" style={{ fontSize: '0.88rem' }}>
                                    {isRestaurant ? (
                                      <>
                                        <UtensilsCrossed size={14} strokeWidth={2.2} aria-hidden="true" />
                                        <span>{t('dpRestaurant')}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Building2 size={14} strokeWidth={2.2} aria-hidden="true" />
                                        <span>{t('dpHotel')}</span>
                                      </>
                                    )}
                                  </span>
                                </td>
                                <td>
                                  {v.lat && v.lng ? (
                                    <span className="inline-icon-row dp-text-emerald" style={{ fontSize: '0.82rem' }}>
                                      <MapPin size={13} strokeWidth={2.4} aria-hidden="true" />
                                      <span>{t('dpGpsLinked')}</span>
                                    </span>
                                  ) : v.location ? (
                                    <span className="inline-icon-row dp-text-secondary" style={{ fontSize: '0.82rem' }}>
                                      <MapPin size={13} strokeWidth={2.4} aria-hidden="true" />
                                      <span>{t('dpAddressSet')}</span>
                                    </span>
                                  ) : (
                                    <span className="dp-text-muted" style={{ fontSize: '0.82rem' }}>
                                      {t('dpNotSet')}
                                    </span>
                                  )}
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  <div className="dp-num" style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', fontSize: '0.82rem', fontWeight: 700 }}>
                                    <span className="inline-icon-row dp-text-link" title={t('dpSplitWashTitle')} style={{ gap: '4px' }}>
                                      <Droplets size={14} aria-hidden="true" />
                                      <span dir="ltr" className="dp-ltr">{v.settings?.washFeePercent ?? 5}%</span>
                                    </span>
                                    <span className="inline-icon-row dp-text-amber" title={t('dpSplitEvTitle')} style={{ gap: '4px' }}>
                                      <Zap size={14} aria-hidden="true" />
                                      <span dir="ltr" className="dp-ltr">{v.settings?.evFeePercent ?? 5}%</span>
                                    </span>
                                    <span className="inline-icon-row dp-text-emerald" title={t('dpSplitTipTitle')} style={{ gap: '4px' }}>
                                      <Banknote size={14} aria-hidden="true" />
                                      <span dir="ltr" className="dp-ltr">{v.settings?.tipFeePercent ?? 5}%</span>
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <select
                                    value={planId}
                                    onChange={(e) => handleQuickPlanChange(v, e.target.value)}
                                    className={`dp-plan-select dp-plan-select--${planId}`}
                                    aria-label={t('dpFieldSaasPlan')}
                                  >
                                    {STARTUP_PLANS.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {formatPlanOptionLabel(p)}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <div className="dp-row-actions">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingVenue({
                                          id: v.id,
                                          name: v.name || '',
                                          category: v.category || v.type || 'hotel',
                                          location: v.location || (v.lat && v.lng ? `${v.lat}, ${v.lng}` : ''),
                                          portfolioId: v.portfolioId || '',
                                          planId,
                                          carWashPrice: v.settings?.carWashPrice ?? 25,
                                          evChargingPrice: v.settings?.evChargingPrice ?? 20,
                                          washFeePercent: v.settings?.washFeePercent ?? 5,
                                          evFeePercent: v.settings?.evFeePercent ?? 5,
                                          tipFeePercent: v.settings?.tipFeePercent ?? 5
                                        })
                                      }
                                      className="dp-btn dp-btn--neutral dp-btn--sm"
                                    >
                                      {t('dpEditPricingBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => promptDeleteVenue(v.id)}
                                      className="dp-btn dp-btn--crimson dp-btn--sm"
                                    >
                                      {t('dpDelete')}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            );
          })()}

          {/* ===================== 2. PARTNER APPLICATIONS & LEAD PIPELINE ===================== */}
          {activeTab === 'applications' && (() => {
            const q = appSearch.trim().toLowerCase();
            const counts = {
              all: allApplications.length,
              new: allApplications.filter((a) => (a.status || 'new') === 'new').length,
              contacted: allApplications.filter((a) => a.status === 'contacted').length,
              demo_scheduled: allApplications.filter((a) => a.status === 'demo_scheduled').length,
              approved: allApplications.filter((a) => a.status === 'approved').length,
              archived: allApplications.filter((a) => a.status === 'archived').length
            };

            const filteredApps = allApplications.filter((a) => {
              const st = a.status || 'new';
              if (appStatusFilter !== 'all' && st !== appStatusFilter) return false;
              if (!q) return true;
              return (
                (a.venueName || '').toLowerCase().includes(q) ||
                (a.venueType || '').toLowerCase().includes(q) ||
                (a.contactName || '').toLowerCase().includes(q) ||
                (a.email || '').toLowerCase().includes(q) ||
                (a.phone || '').toLowerCase().includes(q) ||
                (a.cityCountry || '').toLowerCase().includes(q) ||
                (a.planName || a.planId || '').toLowerCase().includes(q) ||
                (a.notes || '').toLowerCase().includes(q) ||
                (a.devNotes || '').toLowerCase().includes(q)
              );
            });

            return (
              <div className="dp-stack animate-slide-up">
                {/* HEADER & FILTERS */}
                <section className="dp-card">
                  <div className="dp-card-header-row">
                    <div>
                      <span className="inline-icon-row dp-header-eyebrow">
                        <Inbox size={14} aria-hidden="true" />
                        <span>{t('dpAppsEyebrow')}</span>
                      </span>
                      <h2 className="dp-card-title" style={{ marginBlockStart: '4px' }}>{t('dpAppsTitle')}</h2>
                      <p className="dp-card-subtitle">{t('dpAppsSubtitle')}</p>
                    </div>
                    <div className="dp-kpi-row">
                      <div className="dp-kpi dp-kpi--emerald">
                        <div className="dp-kpi-label">{t('dpKpiNewLeads')}</div>
                        <div className="dp-kpi-value dp-num">{counts.new}</div>
                      </div>
                      <div className="dp-kpi dp-kpi--amber">
                        <div className="dp-kpi-label">{t('dpKpiDemos')}</div>
                        <div className="dp-kpi-value dp-num">{counts.demo_scheduled}</div>
                      </div>
                      <div className="dp-kpi dp-kpi--violet">
                        <div className="dp-kpi-label">{t('dpKpiApproved')}</div>
                        <div className="dp-kpi-value dp-num">{counts.approved}</div>
                      </div>
                    </div>
                  </div>

                  <div className="dp-pill-group" style={{ marginBlockEnd: '14px' }}>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${appStatusFilter === 'all' ? 'is-active' : ''}`}
                      onClick={() => setAppStatusFilter('all')}
                    >
                      {t('dpAll')} ({counts.all})
                    </button>
                    {Object.entries(APP_STATUS_META).map(([statusKey, meta]) => (
                      <button
                        key={statusKey}
                        type="button"
                        className={`dp-pill dp-num ${appStatusFilter === statusKey ? 'is-active' : ''}`}
                        onClick={() => setAppStatusFilter(statusKey)}
                      >
                        <span>{t(meta.labelKey)} ({counts[statusKey] || 0})</span>
                      </button>
                    ))}
                  </div>

                  <div className="dp-search-wrap">
                    <Search size={16} className="dp-search-icon" aria-hidden="true" />
                    <input
                      type="text"
                      placeholder={t('dpSearchAppsPh')}
                      className="dp-input dp-search-input"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                </section>

                {/* LEAD CARDS */}
                {filteredApps.length === 0 ? (
                  <section className="dp-card" style={{ textAlign: 'center', paddingBlock: '44px' }}>
                    <Inbox size={34} className="dp-text-muted" style={{ marginBlockEnd: '10px' }} aria-hidden="true" />
                    <h3 className="dp-card-title">{t('dpNoAppsTitle')}</h3>
                    <p className="dp-card-subtitle">{t('dpNoAppsDesc')}</p>
                  </section>
                ) : (
                  <div className="dp-stack" style={{ gap: '16px' }}>
                    {filteredApps.map((app) => {
                      const statusKey = app.status || 'new';
                      const statusMeta = APP_STATUS_META[statusKey] || APP_STATUS_META.new;
                      const plan = getLocalizedPlan(getPlanById(app.planId), lang);
                      const planTone = PLAN_TONE_MAP[plan.id] || 'neutral';
                      const dt = formatTxDateTime(app.createdAt);
                      const cleanWhatsApp = String(app.phone || '').replace(/[^\d]/g, '');
                      const cleanTel = String(app.phone || '').replace(/[^\d+]/g, '');
                      const rawEmail = String(app.email || '').trim();
                      const safeMailtoEmail = /^[^\s@<>?&,;]+@[^\s@<>?&,;]+\.[^\s@<>?&,;]+$/.test(rawEmail)
                        ? encodeURIComponent(rawEmail)
                        : '';
                      const draftValue = noteDrafts[app.id] !== undefined ? noteDrafts[app.id] : (app.devNotes || '');
                      const isNoteDirty = noteDrafts[app.id] !== undefined && noteDrafts[app.id].trim() !== (app.devNotes || '').trim();

                      return (
                        <article
                          key={app.id}
                          className={`dp-lead-card dp-lead-card--${statusMeta.tone}`}
                        >
                          {/* CARD TOP ROW */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBlockEnd: '6px' }}>
                                <span className={`dp-chip dp-chip--upper dp-chip--${statusMeta.tone}`}>
                                  {t(statusMeta.labelKey)}
                                </span>
                                <span className={`dp-chip dp-chip--${planTone} dp-num`}>
                                  {plan.name} ({plan.price}{plan.period || ''})
                                </span>
                                {app.venueType && (
                                  <span className="dp-text-muted" style={{ fontSize: '0.8rem' }}>
                                    {app.venueType}
                                  </span>
                                )}
                              </div>
                              <h3 className="dp-card-title" style={{ fontSize: '1.28rem', marginBlockEnd: '4px' }}>
                                {app.venueName}
                              </h3>
                              <div className="dp-text-muted" style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '0.84rem' }}>
                                <span className="inline-icon-row">
                                  <Clock size={13} aria-hidden="true" />
                                  <span dir="ltr" className="dp-ltr dp-num">{dt.date} • {dt.time}</span>
                                </span>
                                {app.cityCountry && (
                                  <span className="inline-icon-row">
                                    <Globe size={13} aria-hidden="true" />
                                    <span>{app.cityCountry}</span>
                                  </span>
                                )}
                                {app.dailyVolume && (
                                  <span className="inline-icon-row">
                                    <Car size={13} aria-hidden="true" />
                                    <span className="dp-num">{app.dailyVolume}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* STATUS SELECTOR & ACTIONS */}
                            <div className="dp-row-actions">
                              <select
                                value={statusKey}
                                onChange={(e) => handleUpdateApplicationStatus(app.id, e.target.value)}
                                className="dp-select dp-select--inline"
                                aria-label={t('dpColStatus')}
                              >
                                {Object.entries(APP_STATUS_META).map(([k, m]) => (
                                  <option key={k} value={k}>{t(m.labelKey)}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleCreateVenueFromLead(app)}
                                className="dp-btn dp-btn--emerald"
                              >
                                <Plus size={15} aria-hidden="true" />
                                <span>{t('dpCreateVenueBtn')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => promptDeleteApplication(app)}
                                className="dp-btn dp-btn--crimson"
                                title={t('dpDeleteAppTitle')}
                                aria-label={t('dpDeleteAppTitle')}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* CONTACT DETAILS & QUICK OUTREACH */}
                          <div className="dp-subpanel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                            <div>
                              <div className="dp-field-label" style={{ marginBlockEnd: '4px' }}>{t('dpContactPerson')}</div>
                              <div className="dp-text-primary" style={{ fontSize: '0.96rem' }}>{app.contactName}</div>
                              <div dir="ltr" className="dp-text-link dp-ltr" style={{ fontSize: '0.84rem', marginBlockStart: '2px' }}>
                                {app.email}
                              </div>
                              <div dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontSize: '0.84rem', marginBlockStart: '2px' }}>
                                {app.phone}
                              </div>
                            </div>

                            <div className="dp-row-actions">
                              {cleanWhatsApp && (
                                <a
                                  href={`https://wa.me/${cleanWhatsApp}?text=${encodeURIComponent(
                                    t('dpWhatsappDraft', { contact: app.contactName || '', venue: app.venueName || '' })
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="dp-btn dp-btn--emerald dp-btn--sm"
                                >
                                  <MessageCircle size={14} aria-hidden="true" />
                                  <span>{t('dpWhatsapp')}</span>
                                </a>
                              )}
                              {cleanTel && (
                                <a
                                  href={`tel:${cleanTel}`}
                                  className="dp-btn dp-btn--neutral dp-btn--sm"
                                >
                                  <Phone size={14} aria-hidden="true" />
                                  <span>{t('dpCall')}</span>
                                </a>
                              )}
                              {safeMailtoEmail && (
                                <a
                                  href={`mailto:${safeMailtoEmail}?subject=${encodeURIComponent(
                                    t('dpEmailSubject', { venue: app.venueName || '' })
                                  )}`}
                                  className="dp-btn dp-btn--neutral dp-btn--sm"
                                >
                                  <Mail size={14} aria-hidden="true" />
                                  <span>{t('dpEmail')}</span>
                                </a>
                              )}
                            </div>
                          </div>

                          {/* CLIENT NOTES */}
                          {app.notes && (
                            <div className="dp-callout dp-callout--amber">
                              <span>
                                <strong>{t('dpPropertyNote')}</strong> {app.notes}
                              </span>
                            </div>
                          )}

                          {/* PRIVATE DEVELOPER NOTES */}
                          <div className="dp-field">
                            <label htmlFor={`dp-app-note-${app.id}`} className="dp-field-label">
                              {t('dpPrivateNotesLabel')}
                            </label>
                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <input
                                id={`dp-app-note-${app.id}`}
                                type="text"
                                className="dp-input"
                                placeholder={t('dpPrivateNotesPh')}
                                value={draftValue}
                                onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))}
                                maxLength={1000}
                                style={{ flex: '1 1 240px' }}
                              />
                              <button
                                type="button"
                                disabled={!isNoteDirty || savingNoteId === app.id}
                                aria-busy={savingNoteId === app.id}
                                onClick={() => handleSaveApplicationNotes(app.id, app.devNotes || '')}
                                className="dp-btn dp-btn--emerald"
                              >
                                {savingNoteId === app.id ? (
                                  <span className="dev-spinner" aria-hidden="true" />
                                ) : (
                                  <Save size={14} aria-hidden="true" />
                                )}
                                <span>{savingNoteId === app.id ? t('dpSaving') : t('dpSaveNoteBtn')}</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ===================== 3. TICKETS & PHOTO EVIDENCE AUDIT ===================== */}
          {activeTab === 'tickets' && (
            <DevTicketInspectorTab
              enrichedTickets={enrichedTickets}
              allVenues={allVenues}
              ticketVenueCategory={ticketVenueCategory}
              setTicketVenueCategory={setTicketVenueCategory}
              ticketVenueFilter={ticketVenueFilter}
              setTicketVenueFilter={setTicketVenueFilter}
              ticketStatusFilter={ticketStatusFilter}
              setTicketStatusFilter={setTicketStatusFilter}
              ticketSearch={ticketSearch}
              setTicketSearch={setTicketSearch}
              onInspectTicket={(tk) => setInspectDevTicketId(tk.id)}
              onForceRelease={promptForceReleaseTicket}
              onDeleteTicket={promptDeleteTicket}
              formatTxDateTime={formatTxDateTime}
            />
          )}

          {/* ===================== 4. STAFF CREATION ===================== */}
          {activeTab === 'users' && (() => {
            const staffUsers = allUsers.filter((u) => u.role && u.role !== 'customer');
            const q = staffSearch.trim().toLowerCase();
            const venueNameMap = {};
            allVenues.forEach((v) => {
              venueNameMap[v.id] = v.name || v.id;
            });

            const matchesStaff = (u) => {
              if (staffRoleFilter !== 'all' && u.role !== staffRoleFilter) return false;
              if (!q) return true;
              const vName = (venueNameMap[u.venueId] || u.venueId || '').toLowerCase();
              const scopeText = isPlatformWideRole(u.role) ? 'platform-wide global' : '';
              return (
                (u.email || '').toLowerCase().includes(q) ||
                (u.name || '').toLowerCase().includes(q) ||
                (u.uid || '').toLowerCase().includes(q) ||
                (u.role || '').toLowerCase().includes(q) ||
                (u.portfolioId || '').toLowerCase().includes(q) ||
                vName.includes(q) ||
                scopeText.includes(q)
              );
            };

            const roleCounts = {
              all: staffUsers.length,
              valet_runner: staffUsers.filter((u) => u.role === 'valet_runner').length,
              wash_team: staffUsers.filter((u) => u.role === 'wash_team').length,
              hostess: staffUsers.filter((u) => u.role === 'hostess').length,
              master_admin: staffUsers.filter((u) => u.role === 'master_admin').length,
              group_admin: staffUsers.filter((u) => u.role === 'group_admin').length,
              developer: staffUsers.filter((u) => u.role === 'developer').length
            };

            const isFilteringStaff = staffRoleFilter !== 'all' || Boolean(q);
            const knownVenueIds = new Set(allVenues.map((v) => v.id));
            const platformWideStaff = staffUsers.filter(
              (u) => isPlatformWideRole(u.role) && (!u.venueId || !knownVenueIds.has(u.venueId)) && matchesStaff(u)
            );
            const unassignedVenueStaff = staffUsers.filter(
              (u) => !isPlatformWideRole(u.role) && (!u.venueId || !knownVenueIds.has(u.venueId)) && matchesStaff(u)
            );
            const isNewRolePlatformWide = isPlatformWideRole(newUserRole);

            const renderStaffActions = (u) => (
              <div className="dp-row-actions">
                <button
                  type="button"
                  onClick={() =>
                    setEditingStaff({
                      uid: u.uid,
                      email: u.email || '',
                      role: u.role || '',
                      venueId: u.venueId || '',
                      name: u.name || '',
                      phone: u.phone || '',
                      phoneLocked: Boolean(u.phoneLocked),
                      portfolioId: u.portfolioId || '',
                      clearLegacyVenue: false
                    })
                  }
                  className="dp-btn dp-btn--neutral dp-btn--sm"
                >
                  {t('dpEditProfileBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => handleResetPassword(u.email)}
                  className="dp-btn dp-btn--neutral dp-btn--sm"
                >
                  {t('dpResetPassBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => promptDeleteStaff(u.uid, u.email)}
                  className="dp-btn dp-btn--crimson dp-btn--sm"
                >
                  {t('dpDelete')}
                </button>
              </div>
            );

            return (
              <div className="dp-stack animate-slide-up">
                {/* 1-CLICK AUTH CLAIMS BACKFILL CARD */}
                <section
                  aria-label={t('dpSyncClaimsTitle')}
                  style={{
                    background: 'linear-gradient(145deg, #0F172A 0%, #162036 100%)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '18px',
                    paddingBlock: '20px',
                    paddingInline: '22px',
                    color: '#F8FAFC',
                    textAlign: 'start',
                    boxShadow: '0 14px 32px rgba(7, 13, 25, 0.28)'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '16px'
                    }}
                  >
                    <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                      <div
                        className="inline-icon-row"
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          letterSpacing: '0.9px',
                          textTransform: 'uppercase',
                          color: '#34D399',
                          marginBlockEnd: '6px'
                        }}
                      >
                        <ShieldCheck size={15} strokeWidth={2.4} aria-hidden="true" />
                        <span>{t('dpSyncClaimsTitle')}</span>
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.88rem',
                          lineHeight: 1.5,
                          color: '#CBD5E1',
                          fontWeight: 500
                        }}
                      >
                        {t('dpSyncClaimsDesc')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleBackfillStaffClaims}
                      disabled={isSyncingClaims}
                      aria-busy={isSyncingClaims}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        minHeight: '44px',
                        minWidth: '44px',
                        paddingBlock: '10px',
                        paddingInline: '18px',
                        borderRadius: '12px',
                        border: '1px solid rgba(52, 211, 153, 0.45)',
                        background: isSyncingClaims ? '#059669' : '#10B981',
                        color: '#06281E',
                        fontFamily: 'var(--font-ui)',
                        fontSize: '0.86rem',
                        fontWeight: 900,
                        cursor: isSyncingClaims ? 'not-allowed' : 'pointer',
                        opacity: isSyncingClaims ? 0.78 : 1,
                        whiteSpace: 'nowrap',
                        transition: 'background 180ms ease-out, opacity 180ms ease-out'
                      }}
                    >
                      {isSyncingClaims ? (
                        <span
                          className="dev-spinner"
                          style={{ borderColor: 'rgba(6, 40, 30, 0.25)', borderTopColor: '#06281E' }}
                          aria-hidden="true"
                        />
                      ) : (
                        <RefreshCw size={16} strokeWidth={2.4} aria-hidden="true" />
                      )}
                      <span>{isSyncingClaims ? t('dpSyncClaimsRunning') : t('dpSyncClaimsBtn')}</span>
                    </button>
                  </div>

                  {claimsSyncError && (
                    <div
                      role="alert"
                      style={{
                        marginBlockStart: '14px',
                        paddingBlock: '10px',
                        paddingInline: '14px',
                        borderRadius: '12px',
                        background: 'rgba(239, 68, 68, 0.14)',
                        border: '1px solid rgba(248, 113, 113, 0.35)',
                        color: '#FECACA',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <AlertTriangle size={16} strokeWidth={2.3} color="#F87171" style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span>{claimsSyncError}</span>
                    </div>
                  )}

                  {claimsSyncResult && !claimsSyncError && (
                    <div
                      role="status"
                      aria-live="polite"
                      style={{
                        marginBlockStart: '14px',
                        paddingBlock: '10px',
                        paddingInline: '14px',
                        borderRadius: '12px',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(52, 211, 153, 0.32)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px'
                      }}
                    >
                      <span
                        className="inline-icon-row"
                        style={{ color: '#6EE7B7', fontSize: '0.84rem', fontWeight: 800 }}
                      >
                        <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                        <span>{t('dpSyncClaimsSuccess')}</span>
                      </span>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '8px',
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        <span
                          style={{
                            paddingBlock: '4px',
                            paddingInline: '10px',
                            borderRadius: '999px',
                            background: 'rgba(255, 255, 255, 0.08)',
                            color: '#F8FAFC',
                            fontSize: '0.78rem',
                            fontWeight: 800
                          }}
                        >
                          {t('dpSyncClaimsTotal')}:{' '}
                          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{claimsSyncResult.total}</span>
                        </span>
                        <span
                          style={{
                            paddingBlock: '4px',
                            paddingInline: '10px',
                            borderRadius: '999px',
                            background: 'rgba(16, 185, 129, 0.22)',
                            color: '#A7F3D0',
                            fontSize: '0.78rem',
                            fontWeight: 800
                          }}
                        >
                          {t('dpSyncClaimsUpdated')}:{' '}
                          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{claimsSyncResult.updated}</span>
                        </span>
                        <span
                          style={{
                            paddingBlock: '4px',
                            paddingInline: '10px',
                            borderRadius: '999px',
                            background: claimsSyncResult.missingAuth > 0
                              ? 'rgba(245, 158, 11, 0.2)'
                              : 'rgba(255, 255, 255, 0.08)',
                            color: claimsSyncResult.missingAuth > 0 ? '#FDE68A' : '#CBD5E1',
                            fontSize: '0.78rem',
                            fontWeight: 800
                          }}
                        >
                          {t('dpSyncClaimsMissing')}:{' '}
                          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{claimsSyncResult.missingAuth}</span>
                        </span>
                        {claimsSyncResult.failed > 0 && (
                          <span
                            style={{
                              paddingBlock: '4px',
                              paddingInline: '10px',
                              borderRadius: '999px',
                              background: 'rgba(239, 68, 68, 0.22)',
                              color: '#FECACA',
                              fontSize: '0.78rem',
                              fontWeight: 800
                            }}
                          >
                            {t('dpSyncClaimsFailed')}:{' '}
                            <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{claimsSyncResult.failed}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* CREATE STAFF ACCOUNT FORM */}
                <section className="dp-card">
                  <h2 className="dp-card-title">{t('dpCreateStaffTitle')}</h2>
                  <p className="dp-card-subtitle">{t('dpCreateStaffDesc')}</p>

                  <input type="email" style={{ display: 'none' }} aria-hidden="true" tabIndex={-1} />
                  <input type="password" style={{ display: 'none' }} aria-hidden="true" tabIndex={-1} />

                  <form onSubmit={handleProvisionUser} className="dp-form-grid" autoComplete="off">
                    <div className="dp-field">
                      <label htmlFor="dp-staff-email" className="dp-field-label">
                        {t('dpFieldStaffEmail')}
                      </label>
                      <input
                        id="dp-staff-email"
                        type="email"
                        name="new-staff-email"
                        dir="ltr"
                        required
                        className="dp-input dp-ltr"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-staff-password" className="dp-field-label">
                        {t('dpFieldPassword')}
                      </label>
                      <input
                        id="dp-staff-password"
                        type="password"
                        name="new-staff-password"
                        dir="ltr"
                        placeholder={t('dpPasswordPh')}
                        required
                        className="dp-input dp-ltr"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        minLength={8}
                        autoComplete="new-password"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-staff-name" className="dp-field-label">
                        <span>{t('dpFieldStaffName')}</span>
                        <span className="dp-field-optional">({t('dpOptional')})</span>
                      </label>
                      <input
                        id="dp-staff-name"
                        type="text"
                        className="dp-input"
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-staff-phone" className="dp-field-label">
                        <span>{t('dpFieldPhone')}</span>
                        <span className="dp-field-optional">({t('dpOptional')})</span>
                      </label>
                      <input
                        id="dp-staff-phone"
                        type="tel"
                        dir="ltr"
                        className="dp-input dp-ltr dp-num"
                        value={newStaffPhone}
                        onChange={(e) => setNewStaffPhone(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    <div className="dp-field">
                      <label htmlFor="dp-staff-role" className="dp-field-label">
                        {t('dpFieldRole')}
                      </label>
                      <select
                        id="dp-staff-role"
                        className="dp-select"
                        value={newUserRole}
                        onChange={(e) => {
                          const nextRole = e.target.value;
                          setNewUserRole(nextRole);
                          if (isPlatformWideRole(nextRole)) {
                            setNewUserVenue('');
                          }
                        }}
                      >
                        <option value="valet_runner">{t('dpRoleValet')}</option>
                        <option value="wash_team">{t('dpRoleWash')}</option>
                        <option value="hostess">{t('dpRoleHostess')}</option>
                        <option value="master_admin">{t('dpRoleMasterAdmin')}</option>
                        <option value="group_admin">{t('dpRoleGroupAdmin')}</option>
                        <option value="developer">{t('dpRoleDeveloper')}</option>
                      </select>
                    </div>

                    {newUserRole === 'group_admin' ? (
                      <div className="dp-field">
                        <label htmlFor="dp-staff-portfolio" className="dp-field-label">
                          {t('dpFieldPortfolioGroup')}
                        </label>
                        <input
                          id="dp-staff-portfolio"
                          list="dev-portfolio-options"
                          dir="ltr"
                          required
                          className="dp-input dp-ltr"
                          value={newStaffPortfolioId}
                          onChange={(e) => setNewStaffPortfolioId(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                    ) : isNewRolePlatformWide ? (
                      <div className="dp-field">
                        <span className="dp-field-label">{t('dpColVenueScope')}</span>
                        <div className="dev-scope-input-pill" role="status" aria-live="polite">
                          <Globe size={16} aria-hidden="true" />
                          <span>{t('dpPlatformWideScope')}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="dp-field">
                        <label htmlFor="dp-staff-venue" className="dp-field-label">
                          {t('dpFieldAssignedVenue')}
                        </label>
                        <select
                          id="dp-staff-venue"
                          className="dp-select"
                          value={newUserVenue}
                          onChange={(e) => setNewUserVenue(e.target.value)}
                          required
                        >
                          <option value="" disabled>{t('dpSelectVenueOption')}</option>
                          {allVenues.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name || v.id}{v.portfolioId ? ` [${v.portfolioId}]` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="dp-field">
                      <label className="dp-checkbox-card">
                        <input
                          type="checkbox"
                          checked={newStaffPhoneLocked}
                          onChange={(e) => setNewStaffPhoneLocked(e.target.checked)}
                          disabled={!newStaffPhone.trim()}
                        />
                        <Lock size={14} className={newStaffPhoneLocked ? 'dp-text-amber' : 'dp-text-muted'} aria-hidden="true" />
                        <span>{t('dpLockPhoneLabel')}</span>
                      </label>
                    </div>

                    <div className="dp-field">
                      <button
                        type="submit"
                        disabled={isCreatingStaff || (Boolean(newPassword) && !staffPwStrength.isAcceptable)}
                        aria-busy={isCreatingStaff}
                        className="dp-btn dp-btn--emerald"
                      >
                        {isCreatingStaff && <span className="dev-spinner" aria-hidden="true" />}
                        <span>{isCreatingStaff ? t('dpCreating') : t('dpCreateAccountBtn')}</span>
                      </button>
                    </div>
                  </form>

                  {newPassword && (
                    <div style={{ marginBlockStart: '16px', maxWidth: '460px' }}>
                      <PasswordStrengthMeter password={newPassword} />
                    </div>
                  )}
                </section>

                {/* STAFF ROLE CATEGORIES & SEARCH BAR */}
                <section className="dp-card" style={{ paddingBlock: '18px' }}>
                  <div className="dp-pill-group" style={{ marginBlockEnd: '14px' }}>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'all' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('all')}
                    >
                      {t('dpFilterAllStaff')} ({roleCounts.all})
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'valet_runner' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('valet_runner')}
                    >
                      <Car size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterValets')} ({roleCounts.valet_runner})</span>
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'wash_team' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('wash_team')}
                    >
                      <Droplets size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterWashTeam')} ({roleCounts.wash_team})</span>
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'hostess' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('hostess')}
                    >
                      <UtensilsCrossed size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterHostesses')} ({roleCounts.hostess})</span>
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'master_admin' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('master_admin')}
                    >
                      <Briefcase size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterHotelAdmins')} ({roleCounts.master_admin})</span>
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'developer' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('developer')}
                    >
                      <Zap size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterDevelopers')} ({roleCounts.developer})</span>
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${staffRoleFilter === 'group_admin' ? 'is-active' : ''}`}
                      onClick={() => setStaffRoleFilter('group_admin')}
                    >
                      <Layers size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterGroupAdmins')} ({roleCounts.group_admin})</span>
                    </button>
                  </div>

                  <div className="dp-search-wrap">
                    <Search size={16} className="dp-search-icon" aria-hidden="true" />
                    <input
                      type="text"
                      placeholder={t('dpSearchStaffPh')}
                      className="dp-input dp-search-input"
                      value={staffSearch}
                      onChange={(e) => setStaffSearch(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                </section>

                {/* PLATFORM-WIDE STAFF */}
                {platformWideStaff.length > 0 && (
                  <section className="dp-table-card">
                    <div className="dp-table-card-bar">
                      <h3 className="inline-icon-row dp-card-title" style={{ fontSize: '1.05rem' }}>
                        <Globe size={17} className="dp-text-emerald" aria-hidden="true" />
                        <span>{t('dpGlobalStaffHeading')}</span>
                      </h3>
                      <span className="dp-text-emerald dp-num" style={{ fontSize: '0.82rem' }}>
                        {t('dpActiveCount', { count: platformWideStaff.length })}
                      </span>
                    </div>
                    <div className="dp-table-scroll">
                      <table className="dp-table">
                        <thead>
                          <tr>
                            <th>{t('dpColStaffEmail')}</th>
                            <th>{t('dpColAssignedRole')}</th>
                            <th>{t('dpColVenueScope')}</th>
                            <th>{t('dpColPhoneShift')}</th>
                            <th>{t('dpColAccountActions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {platformWideStaff.map((u) => (
                            <tr key={u.uid}>
                              <td>
                                <div className="dp-text-primary">{u.name || u.email || t('dpUnknownEmail')}</div>
                                {u.name && (
                                  <div dir="ltr" className="dp-text-link dp-ltr" style={{ fontSize: '0.82rem' }}>
                                    {u.email}
                                  </div>
                                )}
                                <div dir="ltr" className="dp-text-muted dp-ltr dp-mono" style={{ fontSize: '0.76rem' }}>
                                  {u.uid}
                                </div>
                              </td>
                              <td className="dp-text-primary">{getRoleDisplayLabel(u.role, t)}</td>
                              <td>
                                <span className="dev-scope-badge dev-scope-badge--global">
                                  <Globe size={12} aria-hidden="true" />
                                  <span>{t('dpPlatformWideBadge')}</span>
                                </span>
                              </td>
                              <td>
                                <div className="inline-icon-row dp-text-primary" style={{ fontSize: '0.84rem' }}>
                                  <Phone size={13} className="dp-text-emerald" aria-hidden="true" />
                                  <span dir="ltr" className="dp-ltr dp-num">{u.phone || t('dpNotSet')}</span>
                                  {u.phoneLocked && (
                                    <span className="dp-chip dp-chip--amber">
                                      <Lock size={10} aria-hidden="true" />
                                      <span>{t('dpLocked')}</span>
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>{renderStaffActions(u)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* PER-VENUE STAFF */}
                {allVenues.map((venue) => {
                  const venueUsers = staffUsers.filter((u) => u.venueId === venue.id && matchesStaff(u));
                  if (isFilteringStaff && venueUsers.length === 0) return null;

                  return (
                    <section key={venue.id} className="dp-table-card">
                      <div className="dp-table-card-bar">
                        <h3 className="dp-card-title" style={{ fontSize: '1.05rem' }}>
                          {venue.name}{' '}
                          <span dir="ltr" className="dp-text-muted dp-ltr dp-mono" style={{ fontSize: '0.88rem' }}>
                            ({venue.id})
                          </span>
                        </h3>
                        <span className="dp-text-muted dp-num" style={{ fontSize: '0.82rem' }}>
                          {t('dpActiveCount', { count: venueUsers.length })}
                        </span>
                      </div>

                      {venueUsers.length === 0 ? (
                        <p className="dp-empty-state" style={{ paddingBlock: '22px' }}>{t('dpNoStaffActive')}</p>
                      ) : (
                        <div className="dp-table-scroll">
                          <table className="dp-table">
                            <thead>
                              <tr>
                                <th>{t('dpColStaffEmail')}</th>
                                <th>{t('dpColAssignedRole')}</th>
                                <th>{t('dpColPhoneShift')}</th>
                                <th>{t('dpColAccountActions')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {venueUsers.map((u) => (
                                <tr key={u.uid}>
                                  <td>
                                    <div className="dp-text-primary">{u.name || u.email || t('dpUnknownEmail')}</div>
                                    {u.name && (
                                      <div dir="ltr" className="dp-text-link dp-ltr" style={{ fontSize: '0.82rem' }}>
                                        {u.email}
                                      </div>
                                    )}
                                    <div dir="ltr" className="dp-text-muted dp-ltr dp-mono" style={{ fontSize: '0.76rem' }}>
                                      {u.uid}
                                    </div>
                                  </td>
                                  <td>
                                    <div className="dp-text-primary">{getRoleDisplayLabel(u.role, t)}</div>
                                    {isPlatformWideRole(u.role) && (
                                      <span className="dev-scope-badge dev-scope-badge--global" style={{ marginBlockStart: '4px' }}>
                                        <Globe size={11} aria-hidden="true" />
                                        <span>{t('dpPlatformWideBadge')}</span>
                                      </span>
                                    )}
                                    {u.portfolioId && (
                                      <span className="dp-chip dp-chip--violet" style={{ marginBlockStart: '4px' }}>
                                        <Layers size={11} aria-hidden="true" />
                                        <span dir="ltr" className="dp-ltr">
                                          {t('dpGroupLabel', { id: u.portfolioId })}
                                        </span>
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    <div className="inline-icon-row dp-text-primary" style={{ fontSize: '0.84rem' }}>
                                      <Phone size={13} className="dp-text-emerald" aria-hidden="true" />
                                      <span dir="ltr" className="dp-ltr dp-num">{u.phone || t('dpNotSet')}</span>
                                      {u.phoneLocked && (
                                        <span className="dp-chip dp-chip--amber">
                                          <Lock size={10} aria-hidden="true" />
                                          <span>{t('dpLocked')}</span>
                                        </span>
                                      )}
                                    </div>
                                    {u.activeShift?.name && (
                                      <div className="dp-text-emerald" style={{ fontSize: '0.76rem', marginBlockStart: '3px' }}>
                                        {t('dpOnShift', { name: u.activeShift.name })}{' '}
                                        {u.activeShift.phone && (
                                          <span dir="ltr" className="dp-ltr dp-num">({u.activeShift.phone})</span>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td>{renderStaffActions(u)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  );
                })}

                {/* PORTFOLIO / UNASSIGNED VENUE STAFF */}
                {unassignedVenueStaff.length > 0 && (
                  <section className="dp-table-card">
                    <div className="dp-table-card-bar">
                      <h3 className="dp-card-title dp-num" style={{ fontSize: '1.05rem' }}>
                        {t('dpUnassignedStaffHeading', { count: unassignedVenueStaff.length })}
                      </h3>
                    </div>
                    <div className="dp-table-scroll">
                      <table className="dp-table">
                        <thead>
                          <tr>
                            <th>{t('dpColEmailUid')}</th>
                            <th>{t('dpColAssignedRole')}</th>
                            <th>{t('dpColVenueScope')}</th>
                            <th>{t('dpColAccountActions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {unassignedVenueStaff.map((u) => (
                            <tr key={u.uid}>
                              <td>
                                <div className="dp-text-primary">{u.name || u.email || t('dpUnknownEmail')}</div>
                                {u.name && (
                                  <div dir="ltr" className="dp-text-link dp-ltr" style={{ fontSize: '0.82rem' }}>
                                    {u.email}
                                  </div>
                                )}
                                <div dir="ltr" className="dp-text-muted dp-ltr dp-mono" style={{ fontSize: '0.78rem' }}>
                                  {u.uid}
                                </div>
                              </td>
                              <td className="dp-text-primary">{getRoleDisplayLabel(u.role, t)}</td>
                              <td>
                                {u.portfolioId ? (
                                  <span className="dev-scope-badge dev-scope-badge--portfolio">
                                    <Layers size={11} aria-hidden="true" />
                                    <span dir="ltr" className="dp-ltr">
                                      {t('dpGroupLabel', { id: u.portfolioId })}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="dev-scope-badge dev-scope-badge--unassigned">
                                    <span>{t('dpUnassignedVenue')}</span>
                                  </span>
                                )}
                              </td>
                              <td>{renderStaffActions(u)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </div>
            );
          })()}

          {/* ===================== 5. GLOBAL REVENUE (CATEGORIZED) ===================== */}
          {activeTab === 'finance' && (() => {
            const staffById = {};
            allUsers.forEach((u) => {
              staffById[u.uid] = u;
            });

            let totalWashCut = 0;
            let totalEvCut = 0;
            let totalTipCut = 0;
            const venueSummaries = [];
            const allLedgerRows = [];

            allVenues.forEach((venue) => {
              const washPct = Number(venue.settings?.washFeePercent ?? 5);
              const evPct = Number(venue.settings?.evFeePercent ?? 5);
              const tipPct = Number(venue.settings?.tipFeePercent ?? 5);

              const venueTransactions = allTickets.filter(
                (tk) => tk.venueId === venue.id && (tk.washTransaction || tk.evTransaction || tk.tipTransaction)
              );
              const washRev = venueTransactions
                .filter((tk) => tk.washTransaction)
                .reduce((acc, tk) => acc + (Number(tk.washTransaction.amount) || 0), 0);
              const evRev = venueTransactions
                .filter((tk) => tk.evTransaction)
                .reduce((acc, tk) => acc + (Number(tk.evTransaction.amount) || 0), 0);
              const tipRev = venueTransactions
                .filter((tk) => tk.tipTransaction)
                .reduce((acc, tk) => acc + (Number(tk.tipTransaction.amount) || 0), 0);

              const washCut = +(washRev * (washPct / 100)).toFixed(2);
              const evCut = +(evRev * (evPct / 100)).toFixed(2);
              const tipCut = +(tipRev * (tipPct / 100)).toFixed(2);
              const netTipsForValets = +(tipRev - tipCut).toFixed(2);
              const venueHqTotal = +(washCut + evCut + tipCut).toFixed(2);

              totalWashCut += washCut;
              totalEvCut += evCut;
              totalTipCut += tipCut;

              venueSummaries.push({
                venue,
                category: (venue.category || venue.type || 'hotel').toLowerCase(),
                washPct,
                evPct,
                tipPct,
                washRev,
                evRev,
                tipRev,
                washCut,
                evCut,
                tipCut,
                netTipsForValets,
                venueHqTotal,
                txCount: venueTransactions.length
              });

              venueTransactions.forEach((tk) => {
                const valetUid = tk.retrievedByUserId || tk.parkedByUserId;
                const valetLabel =
                  staffById[valetUid]?.name ||
                  staffById[valetUid]?.email ||
                  tk.retrievedByName ||
                  tk.parkedByName ||
                  '-';
                if (tk.washTransaction) {
                  const amt = Number(tk.washTransaction.amount) || 0;
                  allLedgerRows.push({
                    venueId: venue.id,
                    venueName: venue.name || venue.id,
                    type: 'Car Wash',
                    tx: tk.washTransaction,
                    vehicle: tk.vehicle?.licensePlate || '',
                    valet: valetLabel,
                    hqCut: +(amt * (washPct / 100)).toFixed(2),
                    pct: washPct
                  });
                }
                if (tk.evTransaction) {
                  const amt = Number(tk.evTransaction.amount) || 0;
                  allLedgerRows.push({
                    venueId: venue.id,
                    venueName: venue.name || venue.id,
                    type: 'EV Charge',
                    tx: tk.evTransaction,
                    vehicle: tk.vehicle?.licensePlate || '',
                    valet: valetLabel,
                    hqCut: +(amt * (evPct / 100)).toFixed(2),
                    pct: evPct
                  });
                }
                if (tk.tipTransaction) {
                  const amt = Number(tk.tipTransaction.amount) || 0;
                  allLedgerRows.push({
                    venueId: venue.id,
                    venueName: venue.name || venue.id,
                    type: 'Valet Tip',
                    tx: tk.tipTransaction,
                    vehicle: tk.vehicle?.licensePlate || '',
                    valet: valetLabel,
                    hqCut: +(amt * (tipPct / 100)).toFixed(2),
                    pct: tipPct
                  });
                }
              });
            });

            allLedgerRows.sort((a, b) => (b.tx?.date || 0) - (a.tx?.date || 0));

            const totalFeeCuts = +(totalWashCut + totalEvCut + totalTipCut).toFixed(2);
            const activeVipUsers = allUsers.filter((u) => u.isVipMember);
            const vipMonthly = activeVipUsers.length * 49;
            const vipLedgerUsers = allUsers
              .filter((u) => u.vipSubscription || u.isVipMember)
              .sort((a, b) => (b.vipSubscription?.date || 0) - (a.vipSubscription?.date || 0));

            const overviewQ = financeOverviewSearch.trim().toLowerCase();
            const filteredVenueSummaries = venueSummaries.filter((item) => {
              if (financeOverviewFilter !== 'all' && item.category !== financeOverviewFilter) return false;
              if (!overviewQ) return true;
              return (
                (item.venue.name || '').toLowerCase().includes(overviewQ) ||
                (item.venue.id || '').toLowerCase().includes(overviewQ) ||
                item.category.includes(overviewQ)
              );
            });

            const txQ = financeTxSearch.trim().toLowerCase();
            const filteredLedgerRows = allLedgerRows.filter((row) => {
              if (financeTxTypeFilter !== 'all' && row.type !== financeTxTypeFilter) return false;
              if (financeTxVenueFilter !== 'all' && row.venueId !== financeTxVenueFilter) return false;
              if (!txQ) return true;
              return (
                row.venueName.toLowerCase().includes(txQ) ||
                row.vehicle.toLowerCase().includes(txQ) ||
                row.valet.toLowerCase().includes(txQ) ||
                row.type.toLowerCase().includes(txQ) ||
                (row.tx.method || '').toLowerCase().includes(txQ) ||
                String(row.tx.last4 || '').includes(txQ)
              );
            });

            const vipQ = financeVipSearch.trim().toLowerCase();
            const filteredVipUsers = vipLedgerUsers.filter((u) => {
              const sub = u.vipSubscription || {};
              const isDone = u.isVipMember && sub.status !== 'Revoked';
              if (financeVipFilter === 'active' && !isDone) return false;
              if (financeVipFilter === 'revoked' && isDone) return false;
              if (!vipQ) return true;
              return (
                (u.name || '').toLowerCase().includes(vipQ) ||
                (u.email || '').toLowerCase().includes(vipQ) ||
                (sub.method || '').toLowerCase().includes(vipQ) ||
                String(sub.last4 || '').includes(vipQ)
              );
            });

            return (
              <div className="dp-stack animate-slide-up">
                {/* 4 KPI HERO CARDS */}
                <div className="dp-rev-kpi-grid">
                  <div className="dp-rev-kpi dp-rev-kpi--emerald">
                    <div className="dp-rev-kpi-eyebrow" style={{ opacity: 0.92 }}>
                      {t('dpRevTotalHq')}
                    </div>
                    <div dir="ltr" className="dp-rev-kpi-val dp-ltr dp-num">
                      ${(totalFeeCuts + vipMonthly).toFixed(2)}
                    </div>
                    <div className="dp-rev-kpi-sub dp-num" style={{ opacity: 0.92 }}>
                      {t('dpRevSplitsSummary', { splits: `$${totalFeeCuts.toFixed(2)}`, vip: `$${vipMonthly}` })}
                    </div>
                  </div>

                  <div className="dp-rev-kpi dp-rev-kpi--vip">
                    <div className="dp-rev-kpi-eyebrow" style={{ color: '#fcd34d' }}>
                      <Crown size={14} strokeWidth={2.4} aria-hidden="true" />
                      <span>{t('dpRevVipMrr')}</span>
                    </div>
                    <div dir="ltr" className="dp-rev-kpi-val dp-ltr dp-num" style={{ color: '#6ee7b7' }}>
                      ${vipMonthly.toLocaleString()}{t('dpRevPerMonth')}
                    </div>
                    <div className="dp-rev-kpi-sub dp-num" style={{ color: '#e2e8f0' }}>
                      {t('dpRevActiveSubs', { count: activeVipUsers.length })}
                    </div>
                  </div>

                  <div className="dp-rev-kpi dp-rev-kpi--surface">
                    <div className="dp-rev-kpi-eyebrow dp-text-muted">
                      <Droplets size={14} strokeWidth={2.3} className="dp-text-link" aria-hidden="true" />
                      <span>{t('dpRevWashEvCuts')}</span>
                    </div>
                    <div dir="ltr" className="dp-rev-kpi-val dp-text-link dp-ltr dp-num">
                      ${(totalWashCut + totalEvCut).toFixed(2)}
                    </div>
                    <div className="dp-rev-kpi-sub dp-text-muted dp-num">
                      {t('dpRevWashEvBreakdown', { wash: `$${totalWashCut.toFixed(2)}`, ev: `$${totalEvCut.toFixed(2)}` })}
                    </div>
                  </div>

                  <div className="dp-rev-kpi dp-rev-kpi--surface">
                    <div className="dp-rev-kpi-eyebrow dp-text-muted">
                      <Banknote size={14} strokeWidth={2.3} className="dp-text-emerald" aria-hidden="true" />
                      <span>{t('dpRevTipCuts')}</span>
                    </div>
                    <div dir="ltr" className="dp-rev-kpi-val dp-text-emerald dp-ltr dp-num">
                      ${totalTipCut.toFixed(2)}
                    </div>
                    <div className="dp-rev-kpi-sub dp-text-muted dp-num">
                      {t('dpRevTipCount', { count: allLedgerRows.filter((r) => r.type === 'Valet Tip').length })}
                    </div>
                  </div>
                </div>

                {/* REVENUE SUB-TABS */}
                <div className="dp-subtabs">
                  <button
                    type="button"
                    className={`dp-subtab dp-num ${financeCategory === 'overview' ? 'is-active' : ''}`}
                    onClick={() => setFinanceCategory('overview')}
                  >
                    <BarChart3 size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('dpSubTabVenueSummary', { count: venueSummaries.length })}</span>
                  </button>
                  <button
                    type="button"
                    className={`dp-subtab dp-num ${financeCategory === 'transactions' ? 'is-active' : ''}`}
                    onClick={() => setFinanceCategory('transactions')}
                  >
                    <ReceiptText size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('dpSubTabLedgers', { count: allLedgerRows.length })}</span>
                  </button>
                  <button
                    type="button"
                    className={`dp-subtab dp-num ${financeCategory === 'vip' ? 'is-active' : ''}`}
                    onClick={() => setFinanceCategory('vip')}
                  >
                    <Crown size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('dpSubTabVipSubs', { count: vipLedgerUsers.length })}</span>
                  </button>
                </div>

                {/* SUB-TAB 1: VENUE SUMMARY */}
                {financeCategory === 'overview' && (
                  <section className="dp-table-card">
                    <div className="dp-table-card-toolbar">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div className="dp-pill-group">
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeOverviewFilter === 'all' ? 'is-active' : ''}`}
                            onClick={() => setFinanceOverviewFilter('all')}
                          >
                            {t('dpAllVenues')} ({venueSummaries.length})
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeOverviewFilter === 'hotel' ? 'is-active' : ''}`}
                            onClick={() => setFinanceOverviewFilter('hotel')}
                          >
                            <Building2 size={14} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t('dpHotels')} ({venueSummaries.filter((v) => v.category === 'hotel').length})</span>
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeOverviewFilter === 'restaurant' ? 'is-active' : ''}`}
                            onClick={() => setFinanceOverviewFilter('restaurant')}
                          >
                            <UtensilsCrossed size={14} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t('dpRestaurants')} ({venueSummaries.filter((v) => v.category === 'restaurant').length})</span>
                          </button>
                        </div>
                        <span className="dp-text-muted" style={{ fontSize: '0.8rem' }}>
                          {t('dpClickVenueHint')}
                        </span>
                      </div>

                      <div className="dp-search-wrap">
                        <Search size={16} className="dp-search-icon" aria-hidden="true" />
                        <input
                          type="text"
                          placeholder={t('dpSearchVenueNameIdPh')}
                          className="dp-input dp-search-input"
                          value={financeOverviewSearch}
                          onChange={(e) => setFinanceOverviewSearch(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                    </div>

                    {filteredVenueSummaries.length === 0 ? (
                      <p className="dp-empty-state">{t('dpNoMatchingVenues')}</p>
                    ) : (
                      <div className="dp-table-scroll">
                        <table className="dp-table">
                          <thead>
                            <tr>
                              <th>{t('dpColVenue')}</th>
                              <th>{t('dpColHqSplitPct')}</th>
                              <th>{t('dpColWashGrossHq')}</th>
                              <th>{t('dpColEvGrossHq')}</th>
                              <th>{t('dpColNetTipsHq')}</th>
                              <th>{t('dpColTotalHqEarned')}</th>
                              <th>{t('dpColLedger')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredVenueSummaries.map((item) => (
                              <tr key={item.venue.id}>
                                <td>
                                  <div className="dp-text-primary">{item.venue.name || item.venue.id}</div>
                                  <div className="inline-icon-row dp-text-muted" style={{ fontSize: '0.78rem' }}>
                                    {item.category === 'restaurant' ? (
                                      <UtensilsCrossed size={12} aria-hidden="true" />
                                    ) : (
                                      <Building2 size={12} aria-hidden="true" />
                                    )}
                                    <span>{item.category === 'restaurant' ? t('dpRestaurant') : t('dpHotel')}</span>
                                    <span aria-hidden="true">&bull;</span>
                                    <span dir="ltr" className="dp-ltr dp-mono">{item.venue.id}</span>
                                  </div>
                                </td>
                                <td>
                                  <span dir="ltr" className="dp-text-muted dp-ltr dp-num" style={{ fontSize: '0.8rem' }}>
                                    W {item.washPct}% • E {item.evPct}% • T {item.tipPct}%
                                  </span>
                                </td>
                                <td>
                                  <div dir="ltr" className="dp-text-link dp-ltr dp-num">${item.washRev.toFixed(2)}</div>
                                  <div className="dp-text-emerald dp-num" style={{ fontSize: '0.75rem' }}>
                                    {t('dpHqPrefix')} <span dir="ltr" className="dp-ltr">${item.washCut.toFixed(2)}</span>
                                  </div>
                                </td>
                                <td>
                                  <div dir="ltr" className="dp-text-amber dp-ltr dp-num">${item.evRev.toFixed(2)}</div>
                                  <div className="dp-text-emerald dp-num" style={{ fontSize: '0.75rem' }}>
                                    {t('dpHqPrefix')} <span dir="ltr" className="dp-ltr">${item.evCut.toFixed(2)}</span>
                                  </div>
                                </td>
                                <td>
                                  <div dir="ltr" className="dp-text-emerald dp-ltr dp-num">${item.netTipsForValets.toFixed(2)}</div>
                                  <div className="dp-text-muted dp-num" style={{ fontSize: '0.75rem' }}>
                                    {t('dpHqPrefix')} <span dir="ltr" className="dp-ltr">${item.tipCut.toFixed(2)}</span>
                                  </div>
                                </td>
                                <td>
                                  <span dir="ltr" className="dp-text-emerald dp-ltr dp-num" style={{ fontSize: '1.02rem' }}>
                                    ${item.venueHqTotal.toFixed(2)}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="dp-btn dp-btn--neutral dp-btn--sm"
                                    onClick={() => {
                                      setFinanceTxVenueFilter(item.venue.id);
                                      setFinanceCategory('transactions');
                                    }}
                                  >
                                    <span>{t('dpViewLedgerBtn')}</span>
                                    <ArrowRight size={13} strokeWidth={2.4} aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* SUB-TAB 2: SERVICE & TIP LEDGERS */}
                {financeCategory === 'transactions' && (
                  <section className="dp-table-card">
                    <div className="dp-table-card-toolbar">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div className="dp-pill-group">
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeTxTypeFilter === 'all' ? 'is-active' : ''}`}
                            onClick={() => setFinanceTxTypeFilter('all')}
                          >
                            {t('dpAll')} ({allLedgerRows.length})
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeTxTypeFilter === 'Car Wash' ? 'is-active' : ''}`}
                            onClick={() => setFinanceTxTypeFilter('Car Wash')}
                          >
                            <Droplets size={14} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t('dpSvcCarWash')} ({allLedgerRows.filter((r) => r.type === 'Car Wash').length})</span>
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeTxTypeFilter === 'EV Charge' ? 'is-active' : ''}`}
                            onClick={() => setFinanceTxTypeFilter('EV Charge')}
                          >
                            <Zap size={14} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t('dpSvcEvCharge')} ({allLedgerRows.filter((r) => r.type === 'EV Charge').length})</span>
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeTxTypeFilter === 'Valet Tip' ? 'is-active' : ''}`}
                            onClick={() => setFinanceTxTypeFilter('Valet Tip')}
                          >
                            <Banknote size={14} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t('dpSvcValetTips')} ({allLedgerRows.filter((r) => r.type === 'Valet Tip').length})</span>
                          </button>
                        </div>

                        <select
                          className="dp-select dp-select--inline"
                          value={financeTxVenueFilter}
                          onChange={(e) => setFinanceTxVenueFilter(e.target.value)}
                          aria-label={t('dpFilterVenueAria')}
                        >
                          <option value="all">{t('dpAllClientVenues')}</option>
                          {allVenues.map((v) => (
                            <option key={v.id} value={v.id}>{v.name || v.id}</option>
                          ))}
                        </select>
                      </div>

                      <div className="dp-search-wrap">
                        <Search size={16} className="dp-search-icon" aria-hidden="true" />
                        <input
                          type="text"
                          placeholder={t('dpSearchLedgerPh')}
                          className="dp-input dp-search-input"
                          value={financeTxSearch}
                          onChange={(e) => setFinanceTxSearch(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                    </div>

                    {filteredLedgerRows.length === 0 ? (
                      <p className="dp-empty-state">{t('dpNoMatchingTx')}</p>
                    ) : (
                      <div className="dp-table-scroll">
                        <table className="dp-table">
                          <thead>
                            <tr>
                              <th>{t('dpColDateTime')}</th>
                              <th>{t('dpColVenue')}</th>
                              <th>{t('dpColService')}</th>
                              <th>{t('dpColPlate')}</th>
                              <th>{t('dpColValet')}</th>
                              <th>{t('dpColMethod')}</th>
                              <th>{t('dpColGross')}</th>
                              <th>{t('dpColHqCut')}</th>
                              <th>{t('dpColStatus')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredLedgerRows.map((row, i) => {
                              const { date, time } = formatTxDateTime(row.tx.date);
                              const isDone = row.tx.status === 'Done';
                              return (
                                <tr key={i}>
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    <span dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontWeight: 600 }}>
                                      {date}
                                    </span>{' '}
                                    <span dir="ltr" className="dp-text-muted dp-ltr dp-num" style={{ fontSize: '0.82rem' }}>
                                      {time}
                                    </span>
                                  </td>
                                  <td className="dp-text-primary">{row.venueName}</td>
                                  <td className={row.type === 'Car Wash' ? 'dp-text-link' : row.type === 'EV Charge' ? 'dp-text-amber' : 'dp-text-emerald'}>
                                    {getServiceDisplayLabel(row.type, t)}
                                  </td>
                                  <td>
                                    <span dir="ltr" className="dp-plate dp-ltr dp-num">
                                      {row.vehicle || t('dpUnknown')}
                                    </span>
                                  </td>
                                  <td className="dp-text-muted" style={{ fontSize: '0.84rem' }}>{row.valet}</td>
                                  <td>
                                    <span className="dp-text-secondary">{row.tx.method}</span>{' '}
                                    <span dir="ltr" className="dp-text-muted dp-ltr dp-mono dp-num" style={{ fontSize: '0.78rem' }}>
                                      •••• {row.tx.last4}
                                    </span>
                                  </td>
                                  <td>
                                    <span dir="ltr" className="dp-text-primary dp-ltr dp-num">
                                      ${Number(row.tx.amount || 0).toFixed(2)}
                                    </span>
                                  </td>
                                  <td>
                                    <span dir="ltr" className="dp-text-emerald dp-ltr dp-num">
                                      ${row.hqCut.toFixed(2)}
                                    </span>{' '}
                                    <span dir="ltr" className="dp-text-muted dp-ltr dp-num" style={{ fontSize: '0.74rem' }}>
                                      ({row.pct}%)
                                    </span>
                                  </td>
                                  <td>
                                    <span className={`dp-chip ${isDone ? 'dp-chip--emerald' : 'dp-chip--crimson'}`}>
                                      {getPaymentStatusLabel(row.tx.status, t)}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* SUB-TAB 3: VIP SUBSCRIPTIONS */}
                {financeCategory === 'vip' && (
                  <section className="dp-table-card">
                    <div className="dp-table-card-toolbar">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div className="dp-pill-group">
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeVipFilter === 'all' ? 'is-active' : ''}`}
                            onClick={() => setFinanceVipFilter('all')}
                          >
                            {t('dpAll')} ({vipLedgerUsers.length})
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeVipFilter === 'active' ? 'is-active' : ''}`}
                            onClick={() => setFinanceVipFilter('active')}
                          >
                            <Crown size={14} strokeWidth={2.2} aria-hidden="true" />
                            <span>{t('dpStatusActive')} ({activeVipUsers.length})</span>
                          </button>
                          <button
                            type="button"
                            className={`dp-pill dp-num ${financeVipFilter === 'revoked' ? 'is-active' : ''}`}
                            onClick={() => setFinanceVipFilter('revoked')}
                          >
                            {t('dpStatusRevoked')} ({vipLedgerUsers.length - activeVipUsers.length})
                          </button>
                        </div>
                        <span className="dp-text-emerald dp-num" style={{ fontSize: '0.85rem' }}>
                          {t('dpActiveMrrLabel', { amount: `$${vipMonthly.toLocaleString()}.00` })}
                        </span>
                      </div>

                      <div className="dp-search-wrap">
                        <Search size={16} className="dp-search-icon" aria-hidden="true" />
                        <input
                          type="text"
                          placeholder={t('dpSearchVipPh')}
                          className="dp-input dp-search-input"
                          value={financeVipSearch}
                          onChange={(e) => setFinanceVipSearch(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                    </div>

                    {filteredVipUsers.length === 0 ? (
                      <p className="dp-empty-state">{t('dpNoMatchingVip')}</p>
                    ) : (
                      <div className="dp-table-scroll">
                        <table className="dp-table">
                          <thead>
                            <tr>
                              <th>{t('dpColDateTime')}</th>
                              <th>{t('dpColCustomer')}</th>
                              <th>{t('dpColEmail')}</th>
                              <th>{t('dpColMethod')}</th>
                              <th>{t('dpColCardInfo')}</th>
                              <th>{t('dpColAmount')}</th>
                              <th>{t('dpColStatus')}</th>
                              <th>{t('dpColActions')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredVipUsers.map((u) => {
                              const sub = u.vipSubscription || {};
                              const { date, time } = formatTxDateTime(sub.date || u.createdAt);
                              const isDone = u.isVipMember && sub.status !== 'Revoked';
                              const statusLabel = isDone
                                ? getPaymentStatusLabel(sub.status || 'Done', t)
                                : getPaymentStatusLabel(sub.status === 'Canceled' ? 'Canceled' : 'Revoked', t);
                              return (
                                <tr key={u.uid}>
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    <span dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontWeight: 600 }}>
                                      {date}
                                    </span>{' '}
                                    <span dir="ltr" className="dp-text-muted dp-ltr dp-num" style={{ fontSize: '0.82rem' }}>
                                      {time}
                                    </span>
                                  </td>
                                  <td className="dp-text-primary">{u.name || t('dpVipMemberFallback')}</td>
                                  <td>
                                    <span dir="ltr" className="dp-text-muted dp-ltr">
                                      {u.email || t('dpNoEmail')}
                                    </span>
                                  </td>
                                  <td className="dp-text-secondary">{sub.method || 'Apple Pay'}</td>
                                  <td>
                                    <span dir="ltr" className="dp-text-muted dp-ltr dp-mono dp-num">
                                      **** {sub.last4 || '0000'}
                                    </span>
                                  </td>
                                  <td>
                                    <span dir="ltr" className="dp-text-primary dp-ltr dp-num">
                                      ${sub.price || 49}.00
                                    </span>
                                  </td>
                                  <td>
                                    <span className={`dp-chip ${isDone ? 'dp-chip--emerald' : 'dp-chip--crimson'}`}>
                                      {statusLabel}
                                    </span>
                                  </td>
                                  <td>
                                    <div className="dp-row-actions">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenVipTracker(u)}
                                        className="dp-btn dp-btn--sapphire dp-btn--sm"
                                      >
                                        {t('dpHistoryBtn')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => promptToggleCustomerVip(u)}
                                        className="dp-btn dp-btn--neutral dp-btn--sm"
                                      >
                                        {u.isVipMember ? t('dpRevokeBtn') : t('dpReactivateBtn')}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}
              </div>
            );
          })()}

          {/* ===================== 6. CUSTOMERS & SUPPORT ===================== */}
          {activeTab === 'customers' && (() => {
            const customerList = allUsers.filter(
              (u) => u.role === 'customer' || (!u.venueId && !isPlatformWideRole(u.role) && u.role !== 'group_admin')
            );
            const getLiveTicket = (c) => {
              const cars = c.garage ? Object.values(c.garage) : [];
              const cPlates = cars.map((car) => (car.licensePlate || '').toUpperCase()).filter(Boolean);
              return allTickets.find(
                (tk) =>
                  tk.status !== 'retrieved' &&
                  (tk.customerId === c.uid || (tk.vehicle?.licensePlate && cPlates.includes(tk.vehicle.licensePlate.toUpperCase())))
              );
            };

            const vipCount = customerList.filter((c) => c.isVipMember).length;
            const parkedCount = customerList.filter((c) => Boolean(getLiveTicket(c))).length;
            const q = customerSearch.trim().toLowerCase();

            const filteredCustomers = customerList.filter((u) => {
              if (customerCategoryFilter === 'vip' && !u.isVipMember) return false;
              if (customerCategoryFilter === 'standard' && u.isVipMember) return false;
              if (customerCategoryFilter === 'parked' && !getLiveTicket(u)) return false;
              if (!q) return true;
              const cars = u.garage ? Object.values(u.garage) : [];
              const carMatch = cars.some(
                (c) =>
                  (c.licensePlate || '').toLowerCase().includes(q) ||
                  (c.make || '').toLowerCase().includes(q) ||
                  (c.vipCode || '').toLowerCase().includes(q)
              );
              return (
                (u.email || '').toLowerCase().includes(q) ||
                (u.name || '').toLowerCase().includes(q) ||
                (u.phone || '').toLowerCase().includes(q) ||
                (u.uid || '').toLowerCase().includes(q) ||
                carMatch
              );
            });

            return (
              <div className="dp-stack animate-slide-up">
                <section className="dp-card">
                  <div className="dp-card-header-row">
                    <div>
                      <h2 className="dp-card-title">{t('dpCustomersTitle')}</h2>
                      <p className="dp-card-subtitle">{t('dpCustomersSubtitle')}</p>
                    </div>
                    <div className="dp-kpi-row">
                      <div className="dp-kpi dp-kpi--neutral">
                        <div className="dp-kpi-label">{t('dpKpiTotal')}</div>
                        <div className="dp-kpi-value dp-num">{customerList.length}</div>
                      </div>
                      <div className="dp-kpi dp-kpi--amber">
                        <div className="dp-kpi-label">{t('dpKpiVip')}</div>
                        <div className="dp-kpi-value dp-num">{vipCount}</div>
                      </div>
                    </div>
                  </div>

                  <div className="dp-pill-group" style={{ marginBlockEnd: '14px' }}>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${customerCategoryFilter === 'all' ? 'is-active' : ''}`}
                      onClick={() => setCustomerCategoryFilter('all')}
                    >
                      {t('dpFilterAllCustomers')} ({customerList.length})
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${customerCategoryFilter === 'vip' ? 'is-active' : ''}`}
                      onClick={() => setCustomerCategoryFilter('vip')}
                    >
                      <Crown size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterVipMembers')} ({vipCount})</span>
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${customerCategoryFilter === 'standard' ? 'is-active' : ''}`}
                      onClick={() => setCustomerCategoryFilter('standard')}
                    >
                      {t('dpFilterStandard')} ({customerList.length - vipCount})
                    </button>
                    <button
                      type="button"
                      className={`dp-pill dp-num ${customerCategoryFilter === 'parked' ? 'is-active' : ''}`}
                      onClick={() => setCustomerCategoryFilter('parked')}
                    >
                      <Car size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>{t('dpFilterParkedNow')} ({parkedCount})</span>
                    </button>
                  </div>

                  <div className="dp-search-wrap">
                    <Search size={16} className="dp-search-icon" aria-hidden="true" />
                    <input
                      type="text"
                      placeholder={t('dpSearchCustomersPh')}
                      className="dp-input dp-search-input"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                </section>

                <section className="dp-table-card">
                  {filteredCustomers.length === 0 ? (
                    <p className="dp-empty-state">{t('dpNoMatchingCustomers')}</p>
                  ) : (
                    <div className="dp-table-scroll">
                      <table className="dp-table">
                        <thead>
                          <tr>
                            <th>{t('dpColCustomerEmail')}</th>
                            <th>{t('dpColPhone')}</th>
                            <th>{t('dpColSavedFleet')}</th>
                            <th>{t('dpColVipPayment')}</th>
                            <th>{t('dpColLiveTicket')}</th>
                            <th>{t('dpColSupportActions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCustomers.map((c) => {
                            const cars = c.garage ? Object.values(c.garage) : [];
                            const liveTicket = getLiveTicket(c);
                            const rawPass = String(c.vipCode || '0000').replace(/\D/g, '');

                            return (
                              <tr key={c.uid}>
                                <td>
                                  <div className="dp-text-primary">{c.name || t('dpUnnamedGuest')}</div>
                                  <div dir="ltr" className="dp-text-link dp-ltr" style={{ fontSize: '0.88rem' }}>
                                    {c.email || t('dpNoEmailSaved')}
                                  </div>
                                  <div className="dp-text-muted" style={{ fontSize: '0.75rem' }}>
                                    {t('dpUidPrefix')}{' '}
                                    <span dir="ltr" className="dp-ltr dp-mono">{c.uid}</span>
                                  </div>
                                </td>
                                <td>
                                  <span dir="ltr" className="dp-text-secondary dp-ltr dp-num">
                                    {c.phone || '-'}
                                  </span>
                                </td>
                                <td>
                                  {cars.length === 0 ? (
                                    <span className="dp-text-muted" style={{ fontSize: '0.85rem' }}>
                                      {t('dpNoVehiclesSaved')}
                                    </span>
                                  ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                      {cars.map((car, idx) => {
                                        const carDigits = String(car.vipCode || rawPass).replace(/\D/g, '');
                                        return (
                                          <div
                                            key={idx}
                                            className="inline-icon-row dp-text-primary"
                                            style={{ fontSize: '0.84rem', flexWrap: 'wrap' }}
                                          >
                                            <Car size={14} strokeWidth={2.2} className="dp-text-emerald" aria-hidden="true" />
                                            <span>{car.make} {car.model}</span>
                                            <span dir="ltr" className="dp-plate dp-ltr dp-num">{car.licensePlate}</span>
                                            <span
                                              dir="ltr"
                                              className={`dp-ltr dp-mono dp-num ${c.isVipMember ? 'dp-text-amber' : 'dp-text-emerald'}`}
                                              style={{ fontSize: '0.8rem' }}
                                            >
                                              ({c.isVipMember ? `VIP-${carDigits}` : carDigits})
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  {c.isVipMember ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                      <span className="dp-chip dp-chip--amber dp-num">
                                        <Crown size={12} strokeWidth={2.4} aria-hidden="true" />
                                        <span>{t('dpVipActivePrice')}</span>
                                      </span>
                                      {c.vipSubscription && (
                                        <div className="dp-text-muted dp-num" style={{ fontSize: '0.76rem' }}>
                                          {c.vipSubscription.method} •{' '}
                                          <span dir="ltr" className="dp-ltr dp-mono">**** {c.vipSubscription.last4}</span>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="dp-text-muted" style={{ fontSize: '0.85rem' }}>
                                      {t('dpStandardFree')}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  {liveTicket ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}>
                                      <span className="dp-chip dp-chip--crimson dp-chip--upper">
                                        <span>{getLiveTicketStatusLabel(liveTicket.status, t)}</span>
                                        <span aria-hidden="true">&bull;</span>
                                        <span dir="ltr" className="dp-ltr dp-num">
                                          {liveTicket.parkingSpot || t('dpStatusDraft')}
                                        </span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => promptForceReleaseTicket(liveTicket)}
                                        className="dp-btn dp-btn--crimson dp-btn--sm"
                                      >
                                        {t('dpForceReleaseCarBtn')}
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="dp-text-muted" style={{ fontSize: '0.85rem' }}>
                                      {t('dpNotParked')}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <div className="dp-row-actions">
                                    <button
                                      type="button"
                                      onClick={() => handleResetPassword(c.email)}
                                      className="dp-btn dp-btn--neutral dp-btn--sm"
                                    >
                                      {t('dpResetPassBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenVipTracker(c)}
                                      className="dp-btn dp-btn--sapphire dp-btn--sm"
                                    >
                                      {t('dpBillingBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => promptToggleCustomerVip(c)}
                                      className="dp-btn dp-btn--amber dp-btn--sm"
                                    >
                                      {c.isVipMember ? t('dpRevokeVipBtn') : t('dpMakeVipBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => promptDeleteCustomer(c.uid, c.email)}
                                      className="dp-btn dp-btn--crimson dp-btn--sm"
                                    >
                                      {t('dpDelete')}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            );
          })()}
        </div>
      </div>

      {/* VIP PAYMENT TRACKER MODAL */}
      {vipTrackerUser && (() => {
        const liveUser = allUsers.find((u) => u.uid === vipTrackerUser.uid) || vipTrackerUser;
        const paymentsObj = liveUser.vipPayments || {};
        let history = Object.values(paymentsObj);
        if (history.length === 0 && liveUser.vipSubscription) {
          history = [liveUser.vipSubscription];
        }
        history.sort((a, b) => (b.date || 0) - (a.date || 0));

        const totalPaid = history
          .filter((p) => p.status === 'Done')
          .reduce((sum, p) => sum + (Number(p.price) || 0), 0);
        const latestPaid = history.find((p) => p.status === 'Done');
        const nextRenewalTs = latestPaid?.nextRenewal || (latestPaid?.date ? latestPaid.date + 30 * 24 * 60 * 60 * 1000 : 0);
        const nextRenewalDate = nextRenewalTs
          ? formatTxDateTime(nextRenewalTs).date
          : t('dpNa');
        const isCurrentCyclePaid = Boolean(liveUser.isVipMember && nextRenewalTs > vipTrackerNow);

        const handleLogRenewal = async () => {
          if (isCurrentCyclePaid || isLoggingRenewal) return;
          setIsLoggingRenewal(true);
          try {
            const now = Date.now();
            setVipTrackerNow(now);
            const renewalRecord = {
              id: `pay_${now}`,
              plan: BRAND_CONFIG.vipPlanName,
              price: 49,
              method: 'Dev Manual Renewal',
              last4: 'ADMIN',
              date: now,
              nextRenewal: now + 30 * 24 * 60 * 60 * 1000,
              status: 'Done'
            };
            await update(ref(db, `users/${liveUser.uid}`), {
              isVipMember: true,
              vipSubscription: renewalRecord,
              [`vipPayments/${renewalRecord.id}`]: renewalRecord
            });
          } catch (err) {
            showNotice(t('dpNoticeSaveFailedTitle'), err?.message || t('dpNoticeSaveFailedMsg'), true);
          } finally {
            setIsLoggingRenewal(false);
          }
        };

        return (
          <div className="modal-overlay" onClick={() => setVipTrackerUser(null)} role="presentation">
            <div
              className="dp-modal-card dp-modal-card--wide animate-scale-in"
              role="dialog"
              aria-modal="true"
              aria-labelledby="dp-vip-modal-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="dp-modal-header">
                <div>
                  <span className="inline-icon-row dp-text-amber" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                    <Crown size={14} strokeWidth={2.4} aria-hidden="true" />
                    <span>{t('dpVipTrackerTitle')}</span>
                  </span>
                  <h3 id="dp-vip-modal-title" className="dp-card-title" style={{ marginBlock: '4px 2px', fontSize: '1.3rem' }}>
                    {liveUser.name || t('dpUnnamedGuest')}
                  </h3>
                  <div dir="ltr" className="dp-text-muted dp-ltr" style={{ fontSize: '0.85rem' }}>
                    {liveUser.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVipTrackerUser(null)}
                  className="dp-modal-close"
                  aria-label={t('dpClose')}
                >
                  <X size={20} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>

              <div className="dp-form-grid--3col" style={{ marginBlockEnd: '18px' }}>
                <div className="dp-subpanel">
                  <div className="dp-field-label">{t('dpColStatus')}</div>
                  <div className={liveUser.isVipMember ? 'dp-text-emerald' : 'dp-text-muted'} style={{ fontSize: '1rem', marginBlockStart: '4px' }}>
                    {liveUser.isVipMember ? t('dpActiveVip') : t('dpFilterStandard')}
                  </div>
                </div>
                <div className="dp-subpanel">
                  <div className="dp-field-label">{t('dpTotalPaid')}</div>
                  <div dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontSize: '1rem', marginBlockStart: '4px' }}>
                    ${totalPaid}.00
                  </div>
                </div>
                <div className="dp-subpanel">
                  <div className="dp-field-label">{t('dpNextRenewal')}</div>
                  <div dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontSize: '0.94rem', marginBlockStart: '4px' }}>
                    {liveUser.isVipMember ? nextRenewalDate : '-'}
                  </div>
                </div>
              </div>

              <div className="dp-table-card" style={{ maxHeight: '38vh', overflowY: 'auto', marginBlockEnd: '16px', boxShadow: 'none' }}>
                {history.length === 0 ? (
                  <p className="dp-empty-state" style={{ paddingBlock: '24px' }}>{t('dpNoVipPayments')}</p>
                ) : (
                  <table className="dp-table">
                    <thead>
                      <tr>
                        <th>{t('dpColDate')}</th>
                        <th>{t('dpColMethod')}</th>
                        <th>{t('dpColAmount')}</th>
                        <th>{t('dpColStatus')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((p, idx) => {
                        const { date, time } = formatTxDateTime(p.date);
                        return (
                          <tr key={p.id || idx}>
                            <td style={{ fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                              <span dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontWeight: 600 }}>{date}</span>{' '}
                              <span dir="ltr" className="dp-text-muted dp-ltr dp-num">{time}</span>
                            </td>
                            <td style={{ fontSize: '0.84rem' }}>
                              <span className="dp-text-secondary">{p.method}</span>{' '}
                              {p.last4 && p.last4 !== '----' && (
                                <span dir="ltr" className="dp-text-muted dp-ltr dp-mono dp-num">•••• {p.last4}</span>
                              )}
                            </td>
                            <td>
                              <span dir="ltr" className="dp-text-primary dp-ltr dp-num" style={{ fontSize: '0.88rem' }}>
                                ${p.price || 0}.00
                              </span>
                            </td>
                            <td>
                              <span className={`dp-chip ${p.status === 'Done' ? 'dp-chip--emerald' : 'dp-chip--crimson'}`}>
                                {getPaymentStatusLabel(p.status, t)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="dp-modal-actions">
                <button
                  type="button"
                  onClick={handleLogRenewal}
                  disabled={isCurrentCyclePaid || isLoggingRenewal}
                  aria-busy={isLoggingRenewal}
                  className="dp-btn dp-btn--emerald"
                  style={{ flex: 2 }}
                >
                  {isLoggingRenewal ? (
                    <span className="dev-spinner" aria-hidden="true" />
                  ) : isCurrentCyclePaid ? (
                    <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                  ) : (
                    <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
                  )}
                  <span>
                    {isLoggingRenewal
                      ? t('dpSaving')
                      : isCurrentCyclePaid
                        ? t('dpPaidUntil', { date: nextRenewalDate })
                        : t('dpLogRenewalBtn')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setVipTrackerUser(null)}
                  className="dp-btn dp-btn--neutral"
                  style={{ flex: 1 }}
                >
                  {t('dpClose')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* EDIT VENUE, PLAN & PRICING MODAL */}
      {editingVenue && (
        <div className="modal-overlay" onClick={() => setEditingVenue(null)} role="presentation">
          <div
            className="dp-modal-card animate-scale-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dp-edit-venue-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dp-modal-header">
              <div>
                <h3 id="dp-edit-venue-title" className="dp-card-title">{t('dpEditVenueTitle')}</h3>
                <div dir="ltr" className="dp-text-muted dp-ltr dp-mono" style={{ fontSize: '0.8rem', marginBlockStart: '3px' }}>
                  {editingVenue.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingVenue(null)}
                className="dp-modal-close"
                aria-label={t('dpClose')}
              >
                <X size={20} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveVenueEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="dp-field">
                <label htmlFor="dp-edit-venue-name" className="dp-field-label">
                  {t('dpFieldDisplayName')}
                </label>
                <input
                  id="dp-edit-venue-name"
                  type="text"
                  className="dp-input"
                  required
                  value={editingVenue.name}
                  onChange={(e) => setEditingVenue({ ...editingVenue, name: e.target.value })}
                />
              </div>

              <div className="dp-form-grid--2col">
                <div className="dp-field">
                  <label htmlFor="dp-edit-venue-cat" className="dp-field-label">
                    {t('dpFieldCategory')}
                  </label>
                  <select
                    id="dp-edit-venue-cat"
                    className="dp-select"
                    value={editingVenue.category}
                    onChange={(e) => setEditingVenue({ ...editingVenue, category: e.target.value })}
                  >
                    <option value="hotel">{t('dpHotel')}</option>
                    <option value="restaurant">{t('dpRestaurant')}</option>
                  </select>
                </div>

                <div className="dp-field">
                  <label htmlFor="dp-edit-venue-plan" className="dp-field-label">
                    {t('dpFieldSaasPlan')}
                  </label>
                  <select
                    id="dp-edit-venue-plan"
                    className="dp-select"
                    value={editingVenue.planId || 'essential'}
                    onChange={(e) => setEditingVenue({ ...editingVenue, planId: e.target.value })}
                  >
                    {STARTUP_PLANS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {formatPlanOptionLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="dp-field">
                <label htmlFor="dp-edit-venue-loc" className="dp-field-label">
                  {t('dpFieldLocationGps')}
                </label>
                <input
                  id="dp-edit-venue-loc"
                  type="text"
                  className="dp-input"
                  placeholder={t('dpLocationPlaceholder')}
                  value={editingVenue.location}
                  onChange={(e) => setEditingVenue({ ...editingVenue, location: e.target.value })}
                />
              </div>

              <div className="dp-field">
                <label htmlFor="dp-edit-venue-portfolio" className="dp-field-label dp-field-label--violet">
                  <Layers size={13} aria-hidden="true" />
                  <span>{t('dpFieldPortfolioGroupFull')}</span>
                  <span className="dp-field-optional">({t('dpOptional')})</span>
                </label>
                <input
                  id="dp-edit-venue-portfolio"
                  list="dev-portfolio-options"
                  dir="ltr"
                  className="dp-input dp-ltr"
                  value={editingVenue.portfolioId || ''}
                  onChange={(e) => setEditingVenue({ ...editingVenue, portfolioId: e.target.value })}
                  autoComplete="off"
                />
              </div>

              <div className="dp-form-grid--2col">
                <div className="dp-field">
                  <label htmlFor="dp-edit-wash-price" className="dp-field-label">
                    <Droplets size={13} className="dp-text-link" aria-hidden="true" />
                    <span>{t('dpFieldCarWashPrice')}</span>
                  </label>
                  <input
                    id="dp-edit-wash-price"
                    type="number"
                    min="0"
                    dir="ltr"
                    className="dp-input dp-ltr dp-num"
                    value={editingVenue.carWashPrice}
                    onChange={(e) => setEditingVenue({ ...editingVenue, carWashPrice: e.target.value })}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="dp-edit-ev-price" className="dp-field-label">
                    <Zap size={13} className="dp-text-amber" aria-hidden="true" />
                    <span>{t('dpFieldEvPrice')}</span>
                  </label>
                  <input
                    id="dp-edit-ev-price"
                    type="number"
                    min="0"
                    dir="ltr"
                    className="dp-input dp-ltr dp-num"
                    value={editingVenue.evChargingPrice}
                    onChange={(e) => setEditingVenue({ ...editingVenue, evChargingPrice: e.target.value })}
                  />
                </div>
              </div>

              <div className="dp-form-grid--3col">
                <div className="dp-field">
                  <label htmlFor="dp-edit-wash-cut" className="dp-field-label">{t('dpFieldWashCut')}</label>
                  <input
                    id="dp-edit-wash-cut"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    dir="ltr"
                    className="dp-input dp-ltr dp-num"
                    value={editingVenue.washFeePercent}
                    onChange={(e) => setEditingVenue({ ...editingVenue, washFeePercent: e.target.value })}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="dp-edit-ev-cut" className="dp-field-label">{t('dpFieldEvCut')}</label>
                  <input
                    id="dp-edit-ev-cut"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    dir="ltr"
                    className="dp-input dp-ltr dp-num"
                    value={editingVenue.evFeePercent}
                    onChange={(e) => setEditingVenue({ ...editingVenue, evFeePercent: e.target.value })}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="dp-edit-tip-cut" className="dp-field-label">{t('dpFieldTipCut')}</label>
                  <input
                    id="dp-edit-tip-cut"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    dir="ltr"
                    className="dp-input dp-ltr dp-num"
                    value={editingVenue.tipFeePercent}
                    onChange={(e) => setEditingVenue({ ...editingVenue, tipFeePercent: e.target.value })}
                  />
                </div>
              </div>

              <div className="dp-modal-actions">
                <button
                  type="submit"
                  disabled={isSavingVenue}
                  aria-busy={isSavingVenue}
                  className="dp-btn dp-btn--emerald"
                  style={{ flex: 2 }}
                >
                  {isSavingVenue && <span className="dev-spinner" aria-hidden="true" />}
                  <span>{isSavingVenue ? t('dpSaving') : t('dpSaveChanges')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingVenue(null)}
                  className="dp-btn dp-btn--neutral"
                  style={{ flex: 1 }}
                >
                  {t('dpCancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STAFF PHONE & LOCK MODAL */}
      {editingStaff && (
        <div className="modal-overlay" onClick={() => setEditingStaff(null)} role="presentation">
          <div
            className="dp-modal-card animate-scale-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dp-edit-staff-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dp-modal-header">
              <div>
                <h3 id="dp-edit-staff-title" className="dp-card-title">{t('dpEditStaffTitle')}</h3>
                <p dir="ltr" className="dp-text-muted dp-ltr" style={{ margin: '4px 0 0 0', fontSize: '0.84rem' }}>
                  {editingStaff.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="dp-modal-close"
                aria-label={t('dpClose')}
              >
                <X size={20} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveStaffEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {isPlatformWideRole(editingStaff.role) && (
                <div className="dp-callout dp-callout--emerald">
                  <div className="inline-icon-row" style={{ fontWeight: 800 }}>
                    <Globe size={14} aria-hidden="true" />
                    <span>{t('dpScopePlatformGlobal')}</span>
                  </div>
                  {editingStaff.venueId && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(editingStaff.clearLegacyVenue)}
                        onChange={(e) => setEditingStaff({ ...editingStaff, clearLegacyVenue: e.target.checked })}
                      />
                      <span>{t('dpRemoveLegacyVenue', { venueId: editingStaff.venueId })}</span>
                    </label>
                  )}
                </div>
              )}

              <div className="dp-field">
                <label htmlFor="dp-edit-staff-name" className="dp-field-label">
                  {t('dpFieldDefaultStaffName')}
                </label>
                <input
                  id="dp-edit-staff-name"
                  type="text"
                  className="dp-input"
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                />
              </div>

              <div className="dp-field">
                <label htmlFor="dp-edit-staff-phone" className="dp-field-label">
                  {t('dpFieldPhone')}
                </label>
                <input
                  id="dp-edit-staff-phone"
                  type="tel"
                  dir="ltr"
                  className="dp-input dp-ltr dp-num"
                  value={editingStaff.phone}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
                />
              </div>

              <label className="dp-checkbox-card dp-checkbox-card--amber">
                <input
                  type="checkbox"
                  style={{ marginBlockStart: '2px' }}
                  checked={editingStaff.phoneLocked}
                  disabled={!editingStaff.phone.trim()}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phoneLocked: e.target.checked })}
                />
                <span>{t('dpLockPhoneDesc')}</span>
              </label>

              {(editingStaff.role === 'master_admin' || editingStaff.role === 'group_admin') && (
                <div className="dp-field">
                  <label htmlFor="dp-edit-staff-role" className="dp-field-label">
                    {t('dpFieldRole')}
                  </label>
                  <select
                    id="dp-edit-staff-role"
                    className="dp-select"
                    value={editingStaff.role}
                    onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value })}
                  >
                    <option value="master_admin">{t('dpRoleMasterAdmin')}</option>
                    <option value="group_admin">{t('dpRoleGroupAdmin')}</option>
                  </select>
                </div>
              )}

              {editingStaff.role === 'group_admin' && (() => {
                const assignedVenue = allVenues.find((v) => v.id === editingStaff.venueId);
                return (
                  <div className="dp-callout dp-callout--violet">
                    <label htmlFor="dp-edit-staff-portfolio" className="dp-field-label dp-field-label--violet">
                      <Layers size={13} aria-hidden="true" />
                      <span>{t('dpFieldPortfolioGroupFull')}</span>
                    </label>
                    <input
                      id="dp-edit-staff-portfolio"
                      list="dev-portfolio-options"
                      dir="ltr"
                      className="dp-input dp-ltr"
                      value={editingStaff.portfolioId || ''}
                      onChange={(e) => setEditingStaff({ ...editingStaff, portfolioId: e.target.value })}
                      autoComplete="off"
                    />
                    {assignedVenue?.portfolioId && editingStaff.portfolioId !== assignedVenue.portfolioId && (
                      <button
                        type="button"
                        onClick={() => setEditingStaff({ ...editingStaff, portfolioId: assignedVenue.portfolioId })}
                        className="dp-btn dp-btn--violet dp-btn--sm"
                        style={{ alignSelf: 'flex-start' }}
                      >
                        {t('dpUseVenueGroupBtn', { portfolioId: assignedVenue.portfolioId })}
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="dp-modal-actions">
                <button
                  type="submit"
                  disabled={isSavingStaff}
                  aria-busy={isSavingStaff}
                  className="dp-btn dp-btn--emerald"
                  style={{ flex: 2 }}
                >
                  {isSavingStaff && <span className="dev-spinner" aria-hidden="true" />}
                  <span>{isSavingStaff ? t('dpSaving') : t('dpSave')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="dp-btn dp-btn--neutral"
                  style={{ flex: 1 }}
                >
                  {t('dpCancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL TICKET TIMELINE & PHOTO EVIDENCE INSPECTOR */}
      <DevTicketInspectorModal
        ticket={activeInspectedTicket}
        onClose={() => setInspectDevTicketId(null)}
        onForceRelease={promptForceReleaseTicket}
        onDeleteTicket={promptDeleteTicket}
        formatTxDateTime={formatTxDateTime}
      />

      <CustomConfirmWidget
        isOpen={devConfirm.isOpen}
        title={devConfirm.title}
        message={devConfirm.message}
        onConfirm={devConfirm.onConfirm}
        onCancel={devConfirm.onCancel}
        isDanger={devConfirm.isDanger}
        singleButton={devConfirm.singleButton}
        confirmText={devConfirm.confirmText || t('dpConfirm')}
        cancelText={t('dpCancel')}
        workingText={t('dpWorking')}
      />
    </div>
  );
}
