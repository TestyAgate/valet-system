import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect } from 'react';
import {
  Building2, UtensilsCrossed, Star, MapPin, Droplets, Zap, Banknote,
  Car, Briefcase, Crown, BarChart3, ReceiptText, ArrowRight, Check, X, Plus,
  Camera, ShieldCheck, Lock, Phone, Clock, Trash2, Download, FileText, User, Eye,
  Inbox, Mail, MessageCircle, Bell, Globe, Save, Layers
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, remove } from 'firebase/database';
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { initializeApp, getApps } from 'firebase/app';
import CustomConfirmWidget from '../common/CustomConfirmWidget';
import PasswordStrengthMeter, { evaluatePasswordStrength } from '../common/PasswordStrengthMeter';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { STARTUP_PLANS, getPlanById, isPlanAtLeast } from '../../config/planConfig';

const APP_STATUS_META = {
  new: { label: 'New Lead', bg: '#ecfdf5', color: '#059669', border: '#a7f3d0' },
  contacted: { label: 'Contacted', bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' },
  demo_scheduled: { label: 'Demo Scheduled', bg: '#fffbeb', color: '#d97706', border: '#fde68a' },
  approved: { label: 'Approved', bg: '#f5f3ff', color: '#7c3aed', border: '#ddd6fe' },
  archived: { label: 'Archived', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' }
};

const PLAN_BADGE_STYLES = {
  essential: { bg: '#e2e8f0', color: '#334155' },
  boutique: { bg: '#dbeafe', color: '#1d4ed8' },
  signature: { bg: '#d1fae5', color: '#047857' },
  elite: { bg: '#fef3c7', color: '#b45309' },
  enterprise: { bg: '#ede9fe', color: '#6d28d9' }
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

export default function DeveloperView({ userProfile }) {
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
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

  // Ticket & Photo Audit tab filters
  const [ticketVenueCategory, setTicketVenueCategory] = useState('all');
  const [ticketVenueFilter, setTicketVenueFilter] = useState('all');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [inspectDevTicket, setInspectDevTicket] = useState(null);
  const [devConfirm, setDevConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    isDanger: true,
    singleButton: false,
    confirmText: 'Confirm'
  });

  // Venue creation & editing (5 Startup Plans — Developer-Only)
  const [newVenueId, setNewVenueId] = useState('');
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenuePlanId, setNewVenuePlanId] = useState('signature');
  const [newVenueCategory, setNewVenueCategory] = useState('hotel');
  const [newVenueLocation, setNewVenueLocation] = useState('');
  const [editingVenue, setEditingVenue] = useState(null);
  const [vipTrackerUser, setVipTrackerUser] = useState(null);
  const [newVenuePortfolioId, setNewVenuePortfolioId] = useState('');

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
      setActiveTab('applications');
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

  const showNotice = (title, message, isDanger = false) => {
    setDevConfirm({
      isOpen: true,
      title,
      message,
      isDanger,
      singleButton: true,
      confirmText: 'OK',
      onConfirm: () => setDevConfirm((prev) => ({ ...prev, isOpen: false })),
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const handleCreateVenue = async (e) => {
    e.preventDefault();
    const cleanId = newVenueId.trim();
    const coords = parseCoords(newVenueLocation);
    const hasWashEv = isPlanAtLeast(newVenuePlanId, 'signature');
    const selectedPlan = getPlanById(newVenuePlanId);
    const cleanPortfolio = sanitizePortfolioId(newVenuePortfolioId);

    await set(ref(db, `venues/${cleanId}`), {
      name: newVenueName,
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
      'Venue Created',
      `${newVenueName} (${cleanId}) is now live on the ${selectedPlan.name} plan${cleanPortfolio ? ` under group "${cleanPortfolio}"` : ''}.`,
      false
    );
  };

  const handleSaveVenueEdit = async (e) => {
    e.preventDefault();
    if (!editingVenue) return;
    const coords = parseCoords(editingVenue.location);
    const planId = editingVenue.planId || 'essential';
    const legacyTier = isPlanAtLeast(planId, 'signature') ? 2 : 1;
    const cleanPortfolio = sanitizePortfolioId(editingVenue.portfolioId);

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
    showNotice('Venue Updated', 'Plan tier, portfolio group, location, service rates, and HQ splits saved.', false);
  };

  const handleQuickPlanChange = (venue, nextPlanId) => {
    const currentPlanId = resolveVenuePlanId(venue);
    if (currentPlanId === nextPlanId) return;
    const targetPlan = getPlanById(nextPlanId);
    const legacyTier = isPlanAtLeast(nextPlanId, 'signature') ? 2 : 1;

    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: `Set ${targetPlan.name}`,
      title: 'Change Property Plan',
      message: `Switch ${venue.name || venue.id} to the ${targetPlan.name} (${targetPlan.price}${targetPlan.period}) plan? Feature access updates immediately.`,
      isDanger: false,
      onConfirm: async () => {
        await update(ref(db, `venues/${venue.id}/settings`), {
          planId: targetPlan.id,
          tier: legacyTier
        });
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  // Application actions
  const handleUpdateApplicationStatus = async (appId, nextStatus) => {
    await update(ref(db, `partnerApplications/${appId}`), { status: nextStatus });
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
    } finally {
      setSavingNoteId(null);
    }
  };

  const promptDeleteApplication = (app) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: 'Delete Lead',
      title: 'Delete Partner Application?',
      message: `Permanently delete the application from ${app.venueName} (${app.contactName})?`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `partnerApplications/${app.id}`));
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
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
    const isGroupAdmin = newUserRole === 'group_admin';
    const cleanPortfolio = isGroupAdmin ? sanitizePortfolioId(newStaffPortfolioId) : '';

    if (isGroupAdmin && !cleanPortfolio) {
      return showNotice('Group ID Required', 'Enter or pick a Portfolio / Group ID for this Enterprise Group Admin.', true);
    }
    if (!isGroupAdmin && !newUserVenue) {
      return showNotice('Venue Required', 'Please select a venue to assign this staff account to.', true);
    }

    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isAcceptable) {
      return showNotice(
        'Weak Password Blocked',
        'Use at least 8 characters with uppercase, lowercase, and a number (avoid common breached passwords like 123456).',
        true
      );
    }

    const resolvedVenueId = isGroupAdmin
      ? (allVenues.find((v) => v.portfolioId === cleanPortfolio)?.id || '')
      : newUserVenue;

    try {
      const appOptions = auth.app.options;
      const secondaryApp = getApps().find((app) => app.name === 'StaffCreator') || initializeApp(appOptions, 'StaffCreator');
      const secondaryAuth = getAuth(secondaryApp);

      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, newEmail, newPassword);
      const newUid = userCredential.user.uid;

      await set(ref(db, `users/${newUid}`), {
        role: newUserRole,
        venueId: resolvedVenueId,
        email: newEmail,
        name: newStaffName.trim(),
        phone: newStaffPhone.trim(),
        phoneLocked: Boolean(newStaffPhoneLocked && newStaffPhone.trim()),
        ...(cleanPortfolio ? { portfolioId: cleanPortfolio } : {})
      });
      await secondaryAuth.signOut();

      const createdEmail = newEmail;
      setNewEmail('');
      setNewPassword('');
      setNewStaffName('');
      setNewStaffPhone('');
      setNewStaffPhoneLocked(false);
      setNewStaffPortfolioId('');
      showNotice(
        'Account Created',
        isGroupAdmin
          ? `Enterprise Group Admin login for ${createdEmail} is ready for group "${cleanPortfolio}".`
          : `Staff login for ${createdEmail} has been provisioned and linked to ${resolvedVenueId}.`,
        false
      );
    } catch (error) {
      showNotice('Creation Error', error.message, true);
    }
  };

  const handleSaveStaffEdit = async (e) => {
    e.preventDefault();
    if (!editingStaff) return;
    const cleanPhone = (editingStaff.phone || '').trim();
    const isGroupAdmin = editingStaff.role === 'group_admin';
    const cleanPortfolio = isGroupAdmin ? sanitizePortfolioId(editingStaff.portfolioId) : '';

    if (isGroupAdmin && !cleanPortfolio) {
      return showNotice('Group ID Required', 'Enter or pick a Portfolio / Group ID for an Enterprise Group Admin.', true);
    }

    await update(ref(db, `users/${editingStaff.uid}`), {
      name: (editingStaff.name || '').trim(),
      phone: cleanPhone,
      phoneLocked: Boolean(editingStaff.phoneLocked && cleanPhone),
      role: editingStaff.role,
      portfolioId: cleanPortfolio || null
    });
    setEditingStaff(null);
    showNotice('Staff Updated', 'Staff profile, role, phone lock, and portfolio group saved.', false);
  };

  const promptDeleteTicket = (ticket) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: 'Delete Ticket',
      title: 'Delete Ticket Permanently?',
      message: `Permanently delete ticket ${ticket.id} (${ticket.vehicle?.make || 'Vehicle'} ${ticket.vehicle?.licensePlate || ''}) including all arrival photos and timeline records?`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `tickets/${ticket.id}`));
        setInspectDevTicket((prev) => (prev?.id === ticket.id ? null : prev));
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const handleResetPassword = async (emailToReset) => {
    if (!emailToReset) {
      return showNotice(
        'Missing Email',
        'This legacy user has no email stored in the database. Delete the account and recreate it to enable password resets.',
        true
      );
    }
    try {
      await sendPasswordResetEmail(auth, emailToReset);
      showNotice('Reset Email Sent', `A password reset link has been emailed to ${emailToReset}.`, false);
    } catch (err) {
      showNotice('Reset Failed', err.message, true);
    }
  };

  const promptDeleteVenue = (venueId) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: 'Delete Venue',
      title: 'Delete Venue?',
      message: `CRITICAL: Are you sure you want to completely delete ${venueId}? This will destroy all their settings and parking maps.`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `venues/${venueId}`));
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptDeleteStaff = (uid, email) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: 'Delete Account',
      title: 'Delete Staff Account?',
      message: `Are you sure you want to remove access for ${email || uid}? They will immediately be locked out of the platform.`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `users/${uid}`));
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptDeleteCustomer = (uid, email) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: 'Delete Customer',
      title: 'Delete Customer Account?',
      message: `Permanently delete ${email || uid} and their saved garage? This cannot be undone.`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `users/${uid}`));
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptToggleCustomerVip = (customer) => {
    const currentlyVip = Boolean(customer.isVipMember);
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: currentlyVip ? 'Revoke VIP' : 'Activate VIP',
      title: currentlyVip ? 'Revoke Black Card?' : 'Grant Black Card VIP?',
      message: currentlyVip
        ? `Remove VIP Black Card privileges for ${customer.email || customer.name}?`
        : `Manually activate VIP Black Card for ${customer.email || customer.name}?`,
      isDanger: currentlyVip,
      onConfirm: async () => {
        const now = Date.now();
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
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const promptForceReleaseTicket = (ticket) => {
    setDevConfirm({
      isOpen: true,
      singleButton: false,
      confirmText: 'Force Release',
      title: 'Force Release Vehicle?',
      message: `Mark ${ticket.vehicle?.make} (${ticket.vehicle?.licensePlate}) as Delivered to clear it from ${ticket.parkingSpot || 'active queue'}?`,
      isDanger: false,
      onConfirm: async () => {
        await update(ref(db, `tickets/${ticket.id}`), {
          status: 'retrieved',
          'timestamps/retrievedAt': Date.now()
        });
        setDevConfirm((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm((prev) => ({ ...prev, isOpen: false }))
    });
  };

  const formatTxDateTime = (timestamp) => {
    if (!timestamp) return { date: '-', time: '-' };
    const d = new Date(timestamp);
    return {
      date: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  };

  const lightPillStyle = (isActive) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '7px 14px',
    borderRadius: '999px',
    border: isActive ? '1.5px solid #10b981' : '1.5px solid #e2e8f0',
    background: isActive ? '#0f172a' : '#f8fafc',
    color: isActive ? '#34d399' : '#475569',
    fontWeight: 800,
    fontSize: '0.8rem',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    fontFamily: 'var(--font-ui)'
  });

  const darkSubTabStyle = (isActive) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    padding: '10px 18px',
    borderRadius: '12px',
    border: isActive ? '1.5px solid #34d399' : '1.5px solid rgba(255,255,255,0.14)',
    background: isActive ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255,255,255,0.04)',
    color: isActive ? '#34d399' : '#cbd5e1',
    fontWeight: 800,
    fontSize: '0.86rem',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    fontFamily: 'var(--font-ui)'
  });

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

  return (
    <div className="app-container dev-portal-scope" style={{ backgroundColor: '#0f172a' }}>
      <datalist id="dev-portfolio-options">
        {existingPortfolios.map((pid) => (
          <option key={pid} value={pid} />
        ))}
      </datalist>
      <div className="dashboard-wrapper">
        {/* TOP HEADER */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '26px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span style={{ color: '#34d399', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
              {BRAND_CONFIG.appName} HQ • {userProfile?.email || auth.currentUser?.email || 'Super Admin'}
            </span>
            <h1 className="heading-dashboard" style={{ color: 'white' }}>SaaS Control Room</h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span
              title="Devices registered to receive instant push alerts for new hotel applications"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '999px',
                fontSize: '0.78rem',
                fontWeight: 800,
                background: devPushTokenCount > 0 ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
                color: devPushTokenCount > 0 ? '#34d399' : '#fbbf24',
                border: `1px solid ${devPushTokenCount > 0 ? 'rgba(52, 211, 153, 0.35)' : 'rgba(251, 191, 36, 0.35)'}`
              }}
            >
              <Bell size={13} />
              <span>
                {devPushTokenCount > 0
                  ? `Lead Push Armed (${devPushTokenCount} ${devPushTokenCount === 1 ? 'device' : 'devices'})`
                  : 'Sign in on iPhone to Arm Push'}
              </span>
            </span>
            <button
              onClick={() => signOutAndUnbindPush()}
              className="btn-outline"
              style={{ fontSize: '0.85rem', padding: '8px 16px', background: 'transparent', color: 'white', borderColor: 'rgba(255,255,255,0.2)', boxShadow: 'none', width: 'auto' }}
            >
              Logout
            </button>
          </div>
        </div>

        {/* PRIMARY NAVIGATION TABS */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', overflowX: 'auto', paddingBottom: '6px' }}>
          {[
            { id: 'venues', label: `Client Venues (${allVenues.length})` },
            { id: 'applications', label: `Applications (${allApplications.length})`, badge: newAppsCount },
            { id: 'tickets', label: 'Tickets & Photos' },
            { id: 'users', label: 'Staff Creation' },
            { id: 'finance', label: 'Global Revenue' },
            { id: 'customers', label: 'Customers & Support' }
          ].map((tab) => (
            <button
              key={tab.id}
              className={activeTab === tab.id ? 'btn-dev' : 'btn-outline'}
              style={{
                ...(activeTab !== tab.id
                  ? { background: 'transparent', color: 'white', borderColor: 'rgba(255,255,255,0.2)', width: 'auto', boxShadow: 'none' }
                  : { background: 'white', color: 'var(--dev-black)', width: 'auto' }),
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                whiteSpace: 'nowrap'
              }}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span
                  style={{
                    background: '#10b981',
                    color: '#052e16',
                    fontSize: '0.7rem',
                    fontWeight: 900,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    lineHeight: 1.2
                  }}
                >
                  {tab.badge} NEW
                </span>
              )}
            </button>
          ))}
        </div>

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
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box', background: '#ffffff' }}>
                  <h3 style={{ marginTop: 0, fontWeight: 800, color: 'var(--dev-black)' }}>Add New Client Venue</h3>
                  <form onSubmit={handleCreateVenue} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <input placeholder="Venue ID (e.g. venue_002)" required className="vibrant-input dev-focus" value={newVenueId} onChange={(e) => setNewVenueId(e.target.value.toLowerCase().replace(/\s+/g, '_'))} style={{ flex: 1, minWidth: '140px' }} />
                    <input placeholder="Display Name (e.g. Grand Horizon Hotel)" required className="vibrant-input dev-focus" value={newVenueName} onChange={(e) => setNewVenueName(e.target.value)} style={{ flex: 2, minWidth: '180px' }} />
                    <select className="vibrant-input dev-focus" value={newVenueCategory} onChange={(e) => setNewVenueCategory(e.target.value)} style={{ flex: 1, minWidth: '130px' }}>
                      <option value="hotel">Hotel</option>
                      <option value="restaurant">Restaurant</option>
                    </select>
                    <input placeholder="Google Maps Link or Lat, Lng" className="vibrant-input dev-focus" value={newVenueLocation} onChange={(e) => setNewVenueLocation(e.target.value)} style={{ flex: 2, minWidth: '210px' }} />
                    <select className="vibrant-input dev-focus" value={newVenuePlanId} onChange={(e) => setNewVenuePlanId(e.target.value)} style={{ flex: 1, minWidth: '175px' }}>
                      {STARTUP_PLANS.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.name} ({plan.price}{plan.period})
                        </option>
                      ))}
                    </select>
                    <input
                      list="dev-portfolio-options"
                      placeholder="Portfolio Group ID (Enterprise, optional)"
                      className="vibrant-input dev-focus"
                      value={newVenuePortfolioId}
                      onChange={(e) => setNewVenuePortfolioId(e.target.value)}
                      style={{ flex: 1, minWidth: '185px' }}
                      autoComplete="off"
                    />
                    <button type="submit" className="btn-dev" style={{ width: 'auto', whiteSpace: 'nowrap' }}>Create Venue</button>
                  </form>
                </div>

                {/* VENUE DIRECTORY WITH CATEGORIES & SEARCH */}
                <div style={{ background: '#ffffff', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                  <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button type="button" style={lightPillStyle(venueCategoryFilter === 'all')} onClick={() => setVenueCategoryFilter('all')}>All ({allVenues.length})</button>
                        <button type="button" style={lightPillStyle(venueCategoryFilter === 'hotel')} onClick={() => setVenueCategoryFilter('hotel')}>
                          <Building2 size={14} strokeWidth={2.2} /><span>Hotels ({hotelsCount})</span>
                        </button>
                        <button type="button" style={lightPillStyle(venueCategoryFilter === 'restaurant')} onClick={() => setVenueCategoryFilter('restaurant')}>
                          <UtensilsCrossed size={14} strokeWidth={2.2} /><span>Restaurants ({restCount})</span>
                        </button>
                        {STARTUP_PLANS.map((plan) => {
                          const cnt = allVenues.filter((v) => resolveVenuePlanId(v) === plan.id).length;
                          return (
                            <button key={plan.id} type="button" style={lightPillStyle(venueCategoryFilter === plan.id)} onClick={() => setVenueCategoryFilter(plan.id)}>
                              {plan.id === 'signature' || plan.id === 'elite' || plan.id === 'enterprise' ? <Star size={13} strokeWidth={2.2} /> : null}
                              <span>{plan.name} ({cnt})</span>
                            </button>
                          );
                        })}
                      </div>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        Showing {filteredVenues.length} of {allVenues.length} venues
                      </span>
                    </div>
                    <input
                      type="text"
                      placeholder="Search venues by name, ID, location, portfolio group, or plan..."
                      className="vibrant-input dev-focus"
                      value={venueSearch}
                      onChange={(e) => setVenueSearch(e.target.value)}
                      autoComplete="off"
                    />
                  </div>

                  {filteredVenues.length === 0 ? (
                    <p style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', margin: 0 }}>No client venues match this category or search.</p>
                  ) : (
                    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <table className="luxury-table" style={{ boxShadow: 'none', margin: 0, borderRadius: 0 }}>
                        <thead>
                          <tr>
                            <th>Venue ID</th>
                            <th>Display Name</th>
                            <th>Category</th>
                            <th>Location / GPS</th>
                            <th>HQ Splits</th>
                            <th>SaaS Plan (Dev-Only)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredVenues.map((v) => {
                            const planId = resolveVenuePlanId(v);
                            const planBadge = PLAN_BADGE_STYLES[planId] || PLAN_BADGE_STYLES.essential;
                            return (
                              <tr key={v.id}>
                                <td style={{ fontWeight: '800', color: 'var(--dev-black)' }}>{v.id}</td>
                                <td style={{ fontWeight: '700', color: 'var(--dev-black)' }}>
                                  <div>{v.name || 'Unnamed Venue'}</div>
                                  {v.portfolioId && (
                                    <span
                                      className="inline-icon-row"
                                      style={{
                                        marginTop: '4px',
                                        background: '#ede9fe',
                                        color: '#6d28d9',
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        fontSize: '0.7rem',
                                        fontWeight: 800
                                      }}
                                    >
                                      <Layers size={11} />
                                      <span>Group: {v.portfolioId}</span>
                                    </span>
                                  )}
                                </td>
                                <td style={{ fontWeight: '700', textTransform: 'capitalize', color: 'var(--dev-black)' }}>
                                  <span className="inline-icon-row">
                                    {(v.category || v.type || 'hotel') === 'restaurant' ? (
                                      <><UtensilsCrossed size={14} strokeWidth={2.2} /><span>Restaurant</span></>
                                    ) : (
                                      <><Building2 size={14} strokeWidth={2.2} /><span>Hotel</span></>
                                    )}
                                  </span>
                                </td>
                                <td style={{ fontSize: '0.82rem', color: v.lat ? 'var(--accent-green)' : 'var(--text-muted)', fontWeight: 600 }}>
                                  {v.lat && v.lng ? (
                                    <span className="inline-icon-row"><MapPin size={13} strokeWidth={2.4} /><span>GPS Linked</span></span>
                                  ) : v.location ? (
                                    <span className="inline-icon-row"><MapPin size={13} strokeWidth={2.4} /><span>Address Set</span></span>
                                  ) : (
                                    'Not set'
                                  )}
                                </td>
                                <td style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--dev-black)', whiteSpace: 'nowrap' }}>
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
                                    <span className="inline-icon-row" title="Car Wash HQ Cut" style={{ gap: '4px' }}>
                                      <Droplets size={14} color="var(--accent-blue)" />
                                      <span>{v.settings?.washFeePercent ?? 5}%</span>
                                    </span>
                                    <span className="inline-icon-row" title="EV Charging HQ Cut" style={{ gap: '4px' }}>
                                      <Zap size={14} color="#f59e0b" />
                                      <span>{v.settings?.evFeePercent ?? 5}%</span>
                                    </span>
                                    <span className="inline-icon-row" title="Valet Tip HQ Cut" style={{ gap: '4px' }}>
                                      <Banknote size={14} color="var(--accent-green)" />
                                      <span>{v.settings?.tipFeePercent ?? 5}%</span>
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <select
                                    value={planId}
                                    onChange={(e) => handleQuickPlanChange(v, e.target.value)}
                                    style={{
                                      background: planBadge.bg,
                                      color: planBadge.color,
                                      border: '1px solid rgba(15,23,42,0.12)',
                                      borderRadius: '8px',
                                      padding: '5px 10px',
                                      fontWeight: 800,
                                      fontSize: '0.8rem',
                                      cursor: 'pointer',
                                      fontFamily: 'var(--font-ui)'
                                    }}
                                  >
                                    {STARTUP_PLANS.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name} ({p.price}{p.period})
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                    <button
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
                                      className="btn-outline"
                                      style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}
                                    >
                                      Edit & Pricing
                                    </button>
                                    <button onClick={() => promptDeleteVenue(v.id)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>
                                      Delete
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
                </div>
              </div>
            );
          })()}

          {/* ===================== 1A. PARTNER APPLICATIONS & LEAD PIPELINE ===================== */}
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
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                {/* HEADER & FILTERS */}
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box', background: '#ffffff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
                    <div>
                      <span className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        <Inbox size={14} /><span>Hospitality Inbound Pipeline</span>
                      </span>
                      <h3 style={{ margin: '4px 0 0 0', fontWeight: 900, color: 'var(--dev-black)' }}>Hotel & Property Applications</h3>
                      <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 500 }}>
                        Every inquiry from tapbring.com lands here in real time with instant phone push and email alerts.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '8px 14px', borderRadius: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>New Leads</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#065f46' }}>{counts.new}</div>
                      </div>
                      <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '8px 14px', borderRadius: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase' }}>Demos</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#92400e' }}>{counts.demo_scheduled}</div>
                      </div>
                      <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', padding: '8px 14px', borderRadius: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#7c3aed', textTransform: 'uppercase' }}>Approved</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#5b21b6' }}>{counts.approved}</div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                    <button type="button" style={lightPillStyle(appStatusFilter === 'all')} onClick={() => setAppStatusFilter('all')}>All ({counts.all})</button>
                    {Object.entries(APP_STATUS_META).map(([statusKey, meta]) => (
                      <button
                        key={statusKey}
                        type="button"
                        style={lightPillStyle(appStatusFilter === statusKey)}
                        onClick={() => setAppStatusFilter(statusKey)}
                      >
                        <span>{meta.label} ({counts[statusKey] || 0})</span>
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Search property name, contact, email, phone, city, plan, or notes..."
                    className="vibrant-input dev-focus"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                {/* LEAD CARDS */}
                {filteredApps.length === 0 ? (
                  <div className="vibrant-card" style={{ maxWidth: '100%', background: '#ffffff', textAlign: 'center', padding: '44px 24px' }}>
                    <Inbox size={34} color="#94a3b8" style={{ marginBottom: '10px' }} />
                    <h4 style={{ margin: '0 0 6px 0', color: 'var(--dev-black)', fontWeight: 800 }}>No Partner Applications Found</h4>
                    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                      Submit a test inquiry from tapbring.com or switch the status filter above.
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px' }}>
                    {filteredApps.map((app) => {
                      const statusKey = app.status || 'new';
                      const statusMeta = APP_STATUS_META[statusKey] || APP_STATUS_META.new;
                      const plan = getPlanById(app.planId);
                      const planBadge = PLAN_BADGE_STYLES[plan.id] || PLAN_BADGE_STYLES.essential;
                      const dt = formatTxDateTime(app.createdAt);
                      const cleanWhatsApp = String(app.phone || '').replace(/[^\d]/g, '');
                      const draftValue = noteDrafts[app.id] !== undefined ? noteDrafts[app.id] : (app.devNotes || '');
                      const isNoteDirty = noteDrafts[app.id] !== undefined && noteDrafts[app.id].trim() !== (app.devNotes || '').trim();

                      return (
                        <div
                          key={app.id}
                          style={{
                            background: '#ffffff',
                            borderRadius: '18px',
                            padding: '22px',
                            boxShadow: 'var(--shadow-lg)',
                            borderLeft: `5px solid ${statusMeta.color}`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '16px'
                          }}
                        >
                          {/* CARD TOP ROW */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                                <span
                                  style={{
                                    background: statusMeta.bg,
                                    color: statusMeta.color,
                                    border: `1px solid ${statusMeta.border}`,
                                    padding: '3px 10px',
                                    borderRadius: '999px',
                                    fontSize: '0.72rem',
                                    fontWeight: 900,
                                    textTransform: 'uppercase'
                                  }}
                                >
                                  {statusMeta.label}
                                </span>
                                <span
                                  style={{
                                    background: planBadge.bg,
                                    color: planBadge.color,
                                    padding: '3px 10px',
                                    borderRadius: '999px',
                                    fontSize: '0.72rem',
                                    fontWeight: 800
                                  }}
                                >
                                  {plan.name} ({plan.price}{plan.period})
                                </span>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                                  {app.venueType}
                                </span>
                              </div>
                              <h3 style={{ margin: '0 0 4px 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--dev-black)' }}>
                                {app.venueName}
                              </h3>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                <span className="inline-icon-row"><Clock size={13} /><span>{dt.date} • {dt.time}</span></span>
                                {app.cityCountry && <span className="inline-icon-row"><Globe size={13} /><span>{app.cityCountry}</span></span>}
                                {app.dailyVolume && <span className="inline-icon-row"><Car size={13} /><span>{app.dailyVolume}</span></span>}
                              </div>
                            </div>

                            {/* STATUS SELECTOR */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <select
                                value={statusKey}
                                onChange={(e) => handleUpdateApplicationStatus(app.id, e.target.value)}
                                className="vibrant-input dev-focus"
                                style={{ width: 'auto', minWidth: '165px', padding: '8px 12px', fontWeight: 800, marginBottom: 0 }}
                              >
                                {Object.entries(APP_STATUS_META).map(([k, m]) => (
                                  <option key={k} value={k}>{m.label}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleCreateVenueFromLead(app)}
                                className="btn-green"
                                style={{ width: 'auto', padding: '9px 14px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                              >
                                <Plus size={15} /><span>Create Venue</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => promptDeleteApplication(app)}
                                className="btn-action"
                                style={{ width: 'auto', padding: '9px 12px', fontSize: '0.82rem', boxShadow: 'none' }}
                                title="Delete Application"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>

                          {/* CONTACT DETAILS & QUICK OUTREACH */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', background: '#f8fafc', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px 16px' }}>
                            <div>
                              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Contact Person</div>
                              <div style={{ fontWeight: 800, color: 'var(--dev-black)', fontSize: '0.95rem' }}>{app.contactName}</div>
                              <div style={{ fontSize: '0.84rem', color: 'var(--accent-blue)', fontWeight: 700, marginTop: '2px' }}>{app.email}</div>
                              <div style={{ fontSize: '0.84rem', color: 'var(--dev-black)', fontWeight: 700, marginTop: '2px' }} dir="ltr">{app.phone}</div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
                              {cleanWhatsApp && (
                                <a
                                  href={`https://wa.me/${cleanWhatsApp}?text=${encodeURIComponent(`Hi ${app.contactName}, thank you for applying to bring Tapbring to ${app.venueName}! When works best for a quick private walkthrough?`)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-green"
                                  style={{ width: 'auto', padding: '8px 14px', fontSize: '0.8rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                >
                                  <MessageCircle size={14} /><span>WhatsApp</span>
                                </a>
                              )}
                              <a
                                href={`tel:${app.phone}`}
                                className="btn-outline"
                                style={{ width: 'auto', padding: '8px 14px', fontSize: '0.8rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: 'none' }}
                              >
                                <Phone size={14} /><span>Call</span>
                              </a>
                              <a
                                href={`mailto:${app.email}?subject=${encodeURIComponent(`Tapbring Private Demo — ${app.venueName}`)}`}
                                className="btn-outline"
                                style={{ width: 'auto', padding: '8px 14px', fontSize: '0.8rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: 'none' }}
                              >
                                <Mail size={14} /><span>Email</span>
                              </a>
                            </div>
                          </div>

                          {/* CLIENT NOTES */}
                          {app.notes && (
                            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '10px 14px', fontSize: '0.86rem', color: '#92400e', fontWeight: 600 }}>
                              <strong>Property Note:</strong> {app.notes}
                            </div>
                          )}

                          {/* PRIVATE DEVELOPER NOTES */}
                          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                            <input
                              type="text"
                              className="vibrant-input dev-focus"
                              placeholder="Private HQ notes (demo date, pricing quoted, follow-up reminder)..."
                              value={draftValue}
                              onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))}
                              maxLength={1000}
                              style={{ flex: 1, minWidth: '240px', marginBottom: 0 }}
                            />
                            <button
                              type="button"
                              disabled={!isNoteDirty || savingNoteId === app.id}
                              onClick={() => handleSaveApplicationNotes(app.id, app.devNotes || '')}
                              className="btn-dev"
                              style={{
                                width: 'auto',
                                padding: '10px 16px',
                                fontSize: '0.82rem',
                                opacity: !isNoteDirty ? 0.45 : 1,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <Save size={14} />
                              <span>{savingNoteId === app.id ? 'Saving...' : 'Save Note'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ===================== 1B. TICKETS & PHOTO EVIDENCE AUDIT ===================== */}
          {activeTab === 'tickets' && (() => {
            const venueMap = {};
            allVenues.forEach((v) => { venueMap[v.id] = v; });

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

            const enriched = allTickets
              .map((tk) => {
                const venue = venueMap[tk.venueId] || {};
                const venueCat = (venue.category || venue.type || 'hotel').toLowerCase();
                const plateKey = (tk.vehicle?.licensePlate || '').trim().toUpperCase();
                const customer = (tk.customerId && usersById[tk.customerId]) || (plateKey && customerByPlate[plateKey]) || null;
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
                  _venueName: venue.name || tk.venueId || 'Unknown Venue',
                  _venueCategory: venueCat,
                  _customerName: customer?.name || 'Walk-In Guest',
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

            const q = ticketSearch.trim().toLowerCase();
            const filtered = enriched.filter((tk) => {
              if (ticketVenueCategory !== 'all' && tk._venueCategory !== ticketVenueCategory) return false;
              if (ticketVenueFilter !== 'all' && tk.venueId !== ticketVenueFilter) return false;
              if (ticketStatusFilter === 'live' && tk.status === 'retrieved') return false;
              if (ticketStatusFilter === 'draft' && tk.status !== 'draft') return false;
              if (ticketStatusFilter === 'parked' && tk.status !== 'parked') return false;
              if (ticketStatusFilter === 'requested' && tk.status !== 'requested') return false;
              if (ticketStatusFilter === 'transit' && tk.status !== 'incoming' && tk.status !== 'ready') return false;
              if (ticketStatusFilter === 'retrieved' && tk.status !== 'retrieved') return false;
              if (ticketStatusFilter === 'photos' && tk._photos.length === 0) return false;
              if (!q) return true;
              return (
                (tk.id || '').toLowerCase().includes(q) ||
                (tk._venueName || '').toLowerCase().includes(q) ||
                (tk.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
                (tk.vehicle?.make || '').toLowerCase().includes(q) ||
                (tk.vehicle?.model || '').toLowerCase().includes(q) ||
                (tk.parkingSpot || '').toLowerCase().includes(q) ||
                (tk._parkedByName || '').toLowerCase().includes(q) ||
                (tk._retrievedByName || '').toLowerCase().includes(q) ||
                (tk._customerName || '').toLowerCase().includes(q) ||
                (tk._customerEmail || '').toLowerCase().includes(q) ||
                (tk._customerPhone || '').toLowerCase().includes(q)
              );
            });

            const liveCount = enriched.filter((t) => t.status !== 'retrieved').length;
            const withPhotosCount = enriched.filter((t) => t._photos.length > 0).length;
            const statusStyle = (st) => {
              if (st === 'requested') return { bg: '#fef2f2', color: '#dc2626' };
              if (st === 'incoming') return { bg: '#fffbeb', color: '#d97706' };
              if (st === 'ready') return { bg: '#ecfdf5', color: '#059669' };
              if (st === 'parked') return { bg: '#eff6ff', color: '#2563eb' };
              if (st === 'draft') return { bg: '#f5f3ff', color: '#7c3aed' };
              return { bg: '#f1f5f9', color: '#475569' };
            };

            return (
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box', background: '#ffffff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontWeight: 900, color: 'var(--dev-black)' }}>Ticket Timeline & Photo Evidence Tracker</h3>
                      <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 500 }}>
                        Inspect every arrival photo, full stage-by-stage timeline, customer profile, and valet chain of custody per venue.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '8px 14px', borderRadius: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Live Now</div>
                        <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#065f46' }}>{liveCount}</div>
                      </div>
                      <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: '8px 14px', borderRadius: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase' }}>With Photos</div>
                        <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#1e3a8a' }}>{withPhotosCount}</div>
                      </div>
                      <div style={{ background: '#f8fafc', border: '1px solid var(--card-border)', padding: '8px 14px', borderRadius: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total</div>
                        <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--dev-black)' }}>{enriched.length}</div>
                      </div>
                    </div>
                  </div>

                  {/* VENUE CATEGORY + VENUE DROPDOWN */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" style={lightPillStyle(ticketVenueCategory === 'all')} onClick={() => setTicketVenueCategory('all')}>All Categories</button>
                      <button type="button" style={lightPillStyle(ticketVenueCategory === 'hotel')} onClick={() => setTicketVenueCategory('hotel')}>
                        <Building2 size={14} /><span>Hotels</span>
                      </button>
                      <button type="button" style={lightPillStyle(ticketVenueCategory === 'restaurant')} onClick={() => setTicketVenueCategory('restaurant')}>
                        <UtensilsCrossed size={14} /><span>Restaurants</span>
                      </button>
                    </div>
                    <select
                      className="vibrant-input dev-focus"
                      style={{ width: 'auto', minWidth: '210px', padding: '8px 12px', marginBottom: 0 }}
                      value={ticketVenueFilter}
                      onChange={(e) => setTicketVenueFilter(e.target.value)}
                    >
                      <option value="all">All Venues ({enriched.length})</option>
                      {allVenues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name || v.id} ({enriched.filter((t) => t.venueId === v.id).length})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* STATUS PILLS */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                    {[
                      { id: 'all', label: `All (${enriched.length})` },
                      { id: 'live', label: `Live Active (${liveCount})` },
                      { id: 'parked', label: `Parked (${enriched.filter((t) => t.status === 'parked').length})` },
                      { id: 'requested', label: `Requested (${enriched.filter((t) => t.status === 'requested').length})` },
                      { id: 'transit', label: `On Way / Ready (${enriched.filter((t) => t.status === 'incoming' || t.status === 'ready').length})` },
                      { id: 'retrieved', label: `Delivered (${enriched.filter((t) => t.status === 'retrieved').length})` },
                      { id: 'photos', label: `Photos Only (${withPhotosCount})` }
                    ].map((st) => (
                      <button key={st.id} type="button" style={lightPillStyle(ticketStatusFilter === st.id)} onClick={() => setTicketStatusFilter(st.id)}>
                        {st.id === 'photos' && <Camera size={13} />}
                        <span>{st.label}</span>
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Search plate, ticket ID, venue, spot, valet name, customer name, or email..."
                    className="vibrant-input dev-focus"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                <div style={{ background: '#ffffff', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                  {filtered.length === 0 ? (
                    <p style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', margin: 0 }}>No tickets match this filter.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="luxury-table" style={{ boxShadow: 'none', margin: 0, borderRadius: 0 }}>
                        <thead>
                          <tr>
                            <th>Status & Place</th>
                            <th>Vehicle</th>
                            <th>Customer & Email</th>
                            <th>Valet Custody</th>
                            <th>Key Timeline</th>
                            <th>Arrival Photos</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filtered.map((tk) => {
                            const st = statusStyle(tk.status);
                            const parkedDt = formatTxDateTime(tk.timestamps?.parkedAt || tk.timestamps?.created);
                            const reqDt = formatTxDateTime(tk.timestamps?.requestedAt);
                            const retDt = formatTxDateTime(tk.timestamps?.retrievedAt);
                            return (
                              <tr key={tk.id}>
                                <td>
                                  <span style={{ display: 'inline-block', background: st.bg, color: st.color, padding: '4px 10px', borderRadius: '999px', fontWeight: 900, fontSize: '0.72rem', textTransform: 'uppercase', marginBottom: '5px' }}>
                                    {tk.status}
                                  </span>
                                  <div style={{ fontWeight: 800, color: 'var(--dev-black)', fontSize: '0.88rem' }}>{tk._venueName}</div>
                                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                    Spot {tk.parkingSpot || '-'} {tk.keyHook ? `• Hook #${tk.keyHook}` : ''}
                                  </div>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 800, color: 'var(--dev-black)' }}>{tk.vehicle?.make || 'Draft'} {tk.vehicle?.model || ''}</div>
                                  <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.82rem', background: '#fef08a', color: '#0f172a', display: 'inline-block', padding: '1px 6px', borderRadius: '4px', marginTop: '2px' }}>
                                    {tk.vehicle?.licensePlate || 'NO PLATE'}
                                  </div>
                                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{tk.vehicle?.color || '-'}</div>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 800, color: 'var(--dev-black)', fontSize: '0.88rem' }}>{tk._customerName}</div>
                                  <div style={{ fontSize: '0.8rem', color: 'var(--accent-blue)', fontWeight: 600 }}>{tk._customerEmail}</div>
                                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }} dir="ltr">{tk._customerPhone}</div>
                                </td>
                                <td style={{ fontSize: '0.8rem' }}>
                                  <div style={{ fontWeight: 700, color: 'var(--dev-black)' }}>In: {tk._parkedByName}</div>
                                  {tk._retrievedByName !== '-' && (
                                    <div style={{ fontWeight: 700, color: '#059669', marginTop: '2px' }}>Out: {tk._retrievedByName}</div>
                                  )}
                                </td>
                                <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  <div><strong style={{ color: 'var(--dev-black)' }}>{parkedDt.date}</strong></div>
                                  <div>Arrived: {parkedDt.time}</div>
                                  {tk.timestamps?.requestedAt && <div>Req: {reqDt.time}</div>}
                                  {tk.timestamps?.retrievedAt && <div style={{ color: '#059669' }}>Done: {retDt.time}</div>}
                                </td>
                                <td>
                                  {tk._photos.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => setInspectDevTicket(tk)}
                                      style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
                                    >
                                      <div style={{ display: 'flex', gap: '4px', marginBottom: '4px' }}>
                                        {tk._photos.slice(0, 3).map((p) => (
                                          <img key={p.angle} src={p.src} alt={p.angle} style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover', border: '1px solid #cbd5e1' }} />
                                        ))}
                                      </div>
                                      <span className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-blue)' }}>
                                        <ShieldCheck size={12} /><span>{tk._photos.length}/4 {tk.photosLocked ? 'Locked' : ''}</span>
                                      </span>
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No photos</span>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      onClick={() => setInspectDevTicket(tk)}
                                      className="btn-outline"
                                      style={{ padding: '6px 10px', fontSize: '0.76rem', boxShadow: 'none', width: 'auto', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                    >
                                      <Eye size={13} /><span>Inspect</span>
                                    </button>
                                    {tk.status !== 'retrieved' && (
                                      <button
                                        type="button"
                                        onClick={() => promptForceReleaseTicket(tk)}
                                        className="btn-outline"
                                        style={{ padding: '6px 10px', fontSize: '0.76rem', boxShadow: 'none', width: 'auto' }}
                                      >
                                        Release
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => promptDeleteTicket(tk)}
                                      className="btn-action"
                                      style={{ padding: '6px 10px', fontSize: '0.76rem', boxShadow: 'none', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                    >
                                      <Trash2 size={13} /><span>Delete</span>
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
                </div>
              </div>
            );
          })()}

          {/* ===================== 2. STAFF CREATION ===================== */}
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
              return (
                (u.email || '').toLowerCase().includes(q) ||
                (u.name || '').toLowerCase().includes(q) ||
                (u.uid || '').toLowerCase().includes(q) ||
                (u.role || '').toLowerCase().includes(q) ||
                (u.portfolioId || '').toLowerCase().includes(q) ||
                vName.includes(q)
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
            const unassignedStaff = staffUsers.filter((u) => (!u.venueId || !knownVenueIds.has(u.venueId)) && matchesStaff(u));

            return (
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box', background: '#ffffff' }}>
                  <h3 style={{ marginTop: 0, fontWeight: 800, color: 'var(--dev-black)' }}>Create Staff Account</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '16px', fontWeight: 500 }}>
                    Generate logins for hotel managers, hostesses, wash teams, and valets here. They cannot create accounts themselves.
                  </p>

                  <input type="email" style={{ display: 'none' }} />
                  <input type="password" style={{ display: 'none' }} />

                  <form onSubmit={handleProvisionUser} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }} autoComplete="off">
                    <input type="email" name="new-staff-email" placeholder="Staff Email" required className="vibrant-input dev-focus" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} style={{ flex: 1, minWidth: '200px' }} autoComplete="off" />
                    <input type="password" name="new-staff-password" placeholder="Strong Password (8+ chars)" required className="vibrant-input dev-focus" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={{ flex: 1, minWidth: '200px' }} minLength={8} autoComplete="new-password" />
                    <input type="text" placeholder="Staff Full Name (Optional)" className="vibrant-input dev-focus" value={newStaffName} onChange={(e) => setNewStaffName(e.target.value)} style={{ flex: 1, minWidth: '180px' }} autoComplete="off" />
                    <input type="tel" placeholder="Valet / Venue Phone (e.g. +972...)" className="vibrant-input dev-focus" value={newStaffPhone} onChange={(e) => setNewStaffPhone(e.target.value)} style={{ flex: 1, minWidth: '200px' }} autoComplete="off" />
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--dev-black)', padding: '10px 12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid var(--card-border)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      <input type="checkbox" checked={newStaffPhoneLocked} onChange={(e) => setNewStaffPhoneLocked(e.target.checked)} disabled={!newStaffPhone.trim()} />
                      <Lock size={14} color={newStaffPhoneLocked ? '#d97706' : '#64748b'} />
                      <span>Lock Phone Number</span>
                    </label>

                    <select className="vibrant-input dev-focus" value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)} style={{ flex: 1, minWidth: '215px' }}>
                      <option value="valet_runner">Valet Runner</option>
                      <option value="wash_team">Wash Team</option>
                      <option value="hostess">Restaurant Hostess (Bill-Sync)</option>
                      <option value="master_admin">Master Admin (Single Venue)</option>
                      <option value="group_admin">Enterprise Group Admin (Multi-Property)</option>
                      <option value="developer">SaaS Developer (Super Admin)</option>
                    </select>

                    {newUserRole === 'group_admin' ? (
                      <input
                        list="dev-portfolio-options"
                        required
                        placeholder="Portfolio Group ID (e.g. westerere)"
                        className="vibrant-input dev-focus"
                        value={newStaffPortfolioId}
                        onChange={(e) => setNewStaffPortfolioId(e.target.value)}
                        style={{ flex: 1, minWidth: '210px' }}
                        autoComplete="off"
                      />
                    ) : (
                      <select
                        className="vibrant-input dev-focus"
                        value={newUserVenue}
                        onChange={(e) => setNewUserVenue(e.target.value)}
                        required
                        style={{ flex: 1, minWidth: '200px' }}
                      >
                        <option value="" disabled>Assign to Venue...</option>
                        {allVenues.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name || v.id}{v.portfolioId ? ` [${v.portfolioId}]` : ''}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="submit"
                      disabled={Boolean(newPassword) && !staffPwStrength.isAcceptable}
                      className="btn-dev"
                      style={{ width: 'auto', whiteSpace: 'nowrap' }}
                    >
                      Create Account
                    </button>
                  </form>

                  {newPassword && (
                    <div style={{ marginTop: '14px', maxWidth: '460px' }}>
                      <PasswordStrengthMeter password={newPassword} />
                    </div>
                  )}
                </div>

                {/* STAFF ROLE CATEGORIES & SEARCH BAR */}
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', padding: '18px 22px', boxSizing: 'border-box', background: '#ffffff' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'all')} onClick={() => setStaffRoleFilter('all')}>All Staff ({roleCounts.all})</button>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'valet_runner')} onClick={() => setStaffRoleFilter('valet_runner')}>
                      <Car size={14} strokeWidth={2.2} /><span>Valets ({roleCounts.valet_runner})</span>
                    </button>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'wash_team')} onClick={() => setStaffRoleFilter('wash_team')}>
                      <Droplets size={14} strokeWidth={2.2} /><span>Wash Team ({roleCounts.wash_team})</span>
                    </button>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'hostess')} onClick={() => setStaffRoleFilter('hostess')}>
                      <UtensilsCrossed size={14} strokeWidth={2.2} /><span>Hostesses ({roleCounts.hostess})</span>
                    </button>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'master_admin')} onClick={() => setStaffRoleFilter('master_admin')}>
                      <Briefcase size={14} strokeWidth={2.2} /><span>Hotel Admins ({roleCounts.master_admin})</span>
                    </button>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'developer')} onClick={() => setStaffRoleFilter('developer')}>
                      <Zap size={14} strokeWidth={2.2} /><span>Developers ({roleCounts.developer})</span>
                    </button>
                    <button type="button" style={lightPillStyle(staffRoleFilter === 'group_admin')} onClick={() => setStaffRoleFilter('group_admin')}>
                      <Layers size={14} strokeWidth={2.2} /><span>Group Admins ({roleCounts.group_admin})</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Search staff by email, UID, role, portfolio group, or venue name..."
                    className="vibrant-input dev-focus"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                {allVenues.map((venue) => {
                  const venueUsers = staffUsers.filter((u) => u.venueId === venue.id && matchesStaff(u));
                  if (isFilteringStaff && venueUsers.length === 0) return null;

                  return (
                    <div key={venue.id} className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', padding: 0, overflow: 'hidden', boxSizing: 'border-box', background: '#ffffff' }}>
                      <div style={{ background: '#f8fafc', padding: '14px 22px', borderBottom: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>
                          {venue.name} <span style={{ color: 'var(--text-muted)', fontSize: '0.95rem', fontWeight: 500 }}>({venue.id})</span>
                        </h3>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)' }}>{venueUsers.length} active</span>
                      </div>
                      {venueUsers.length === 0 ? (
                        <p style={{ padding: '22px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No staff accounts active.</p>
                      ) : (
                        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                          <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                            <thead><tr><th>Staff / Email</th><th>Assigned Role</th><th>Phone & Active Shift</th><th>Account Actions</th></tr></thead>
                            <tbody>
                              {venueUsers.map((u) => (
                                <tr key={u.uid}>
                                  <td>
                                    <div style={{ fontWeight: '800', color: 'var(--dev-black)' }}>{u.name || u.email || 'Unknown Email'}</div>
                                    {u.name && <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-blue)' }}>{u.email}</div>}
                                    <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.76rem' }}>{u.uid}</div>
                                  </td>
                                  <td style={{ fontWeight: '700', textTransform: 'capitalize', color: 'var(--dev-black)' }}>
                                    <div>{(u.role || 'none').replace('_', ' ')}</div>
                                    {u.portfolioId && (
                                      <span
                                        className="inline-icon-row"
                                        style={{
                                          marginTop: '4px',
                                          background: '#ede9fe',
                                          color: '#6d28d9',
                                          padding: '2px 8px',
                                          borderRadius: '999px',
                                          fontSize: '0.7rem',
                                          fontWeight: 800,
                                          textTransform: 'none'
                                        }}
                                      >
                                        <Layers size={11} />
                                        <span>Group: {u.portfolioId}</span>
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    <div className="inline-icon-row" style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--dev-black)' }}>
                                      <Phone size={13} color="var(--accent-green)" />
                                      <span>{u.phone || 'Not set'}</span>
                                      {u.phoneLocked && (
                                        <span className="inline-icon-row" style={{ background: '#fef3c7', color: '#b45309', padding: '2px 7px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 800 }}>
                                          <Lock size={10} /><span>Locked</span>
                                        </span>
                                      )}
                                    </div>
                                    {u.activeShift?.name && (
                                      <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#059669', marginTop: '3px' }}>
                                        On Shift: {u.activeShift.name} {u.activeShift.phone ? `(${u.activeShift.phone})` : ''}
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                      <button
                                        onClick={() =>
                                          setEditingStaff({
                                            uid: u.uid,
                                            email: u.email || '',
                                            role: u.role || '',
                                            venueId: u.venueId || '',
                                            name: u.name || '',
                                            phone: u.phone || '',
                                            phoneLocked: Boolean(u.phoneLocked),
                                            portfolioId: u.portfolioId || ''
                                          })
                                        }
                                        className="btn-outline"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}
                                      >
                                        Edit Profile
                                      </button>
                                      <button onClick={() => handleResetPassword(u.email)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>Reset Pass</button>
                                      <button onClick={() => promptDeleteStaff(u.uid, u.email)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>Delete</button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}

                {unassignedStaff.length > 0 && (
                  <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', padding: 0, overflow: 'hidden', boxSizing: 'border-box', background: '#ffffff' }}>
                    <div style={{ background: '#f8fafc', padding: '14px 22px', borderBottom: '1px solid var(--card-border)' }}>
                      <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>HQ / Unassigned Staff ({unassignedStaff.length})</h3>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                      <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                        <thead><tr><th>Email / UID</th><th>Assigned Role</th><th>Account Actions</th></tr></thead>
                        <tbody>
                          {unassignedStaff.map((u) => (
                            <tr key={u.uid}>
                              <td>
                                <div style={{ fontWeight: '800', color: 'var(--dev-black)' }}>{u.name || u.email || 'Unknown Email'}</div>
                                {u.name && <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-blue)' }}>{u.email}</div>}
                                <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{u.uid}</div>
                              </td>
                              <td style={{ fontWeight: '700', textTransform: 'capitalize', color: 'var(--dev-black)' }}>
                                <div>{(u.role || 'none').replace('_', ' ')}</div>
                                {u.portfolioId && (
                                  <span
                                    className="inline-icon-row"
                                    style={{
                                      marginTop: '4px',
                                      background: '#ede9fe',
                                      color: '#6d28d9',
                                      padding: '2px 8px',
                                      borderRadius: '999px',
                                      fontSize: '0.7rem',
                                      fontWeight: 800,
                                      textTransform: 'none'
                                    }}
                                  >
                                    <Layers size={11} />
                                    <span>Group: {u.portfolioId}</span>
                                  </span>
                                )}
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <button
                                    onClick={() =>
                                      setEditingStaff({
                                        uid: u.uid,
                                        email: u.email || '',
                                        role: u.role || '',
                                        venueId: u.venueId || '',
                                        name: u.name || '',
                                        phone: u.phone || '',
                                        phoneLocked: Boolean(u.phoneLocked),
                                        portfolioId: u.portfolioId || ''
                                      })
                                    }
                                    className="btn-outline"
                                    style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}
                                  >
                                    Edit Profile
                                  </button>
                                  <button onClick={() => handleResetPassword(u.email)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>Reset Pass</button>
                                  <button onClick={() => promptDeleteStaff(u.uid, u.email)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>Delete</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ===================== 3. GLOBAL REVENUE (CATEGORIZED) ===================== */}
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
                (t) => t.venueId === venue.id && (t.washTransaction || t.evTransaction || t.tipTransaction)
              );
              const washRev = venueTransactions
                .filter((t) => t.washTransaction)
                .reduce((acc, t) => acc + (Number(t.washTransaction.amount) || 0), 0);
              const evRev = venueTransactions
                .filter((t) => t.evTransaction)
                .reduce((acc, t) => acc + (Number(t.evTransaction.amount) || 0), 0);
              const tipRev = venueTransactions
                .filter((t) => t.tipTransaction)
                .reduce((acc, t) => acc + (Number(t.tipTransaction.amount) || 0), 0);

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

              venueTransactions.forEach((t) => {
                const valetUid = t.retrievedByUserId || t.parkedByUserId;
                const valetLabel =
                  staffById[valetUid]?.name ||
                  staffById[valetUid]?.email ||
                  t.retrievedByName ||
                  t.parkedByName ||
                  '-';
                if (t.washTransaction) {
                  const amt = Number(t.washTransaction.amount) || 0;
                  allLedgerRows.push({
                    venueId: venue.id,
                    venueName: venue.name || venue.id,
                    type: 'Car Wash',
                    tx: t.washTransaction,
                    vehicle: t.vehicle?.licensePlate || 'Unknown',
                    valet: valetLabel,
                    hqCut: +(amt * (washPct / 100)).toFixed(2),
                    pct: washPct
                  });
                }
                if (t.evTransaction) {
                  const amt = Number(t.evTransaction.amount) || 0;
                  allLedgerRows.push({
                    venueId: venue.id,
                    venueName: venue.name || venue.id,
                    type: 'EV Charge',
                    tx: t.evTransaction,
                    vehicle: t.vehicle?.licensePlate || 'Unknown',
                    valet: valetLabel,
                    hqCut: +(amt * (evPct / 100)).toFixed(2),
                    pct: evPct
                  });
                }
                if (t.tipTransaction) {
                  const amt = Number(t.tipTransaction.amount) || 0;
                  allLedgerRows.push({
                    venueId: venue.id,
                    venueName: venue.name || venue.id,
                    type: 'Valet Tip',
                    tx: t.tipTransaction,
                    vehicle: t.vehicle?.licensePlate || 'Unknown',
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
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
                  <div style={{ background: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)', color: '#fff', borderRadius: '18px', padding: '18px 20px', boxShadow: 'var(--shadow-lg)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.9 }}>Total HQ Revenue</div>
                    <div style={{ fontSize: '1.85rem', fontWeight: 900, marginTop: '6px' }}>${(totalFeeCuts + vipMonthly).toFixed(2)}</div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, opacity: 0.9, marginTop: '4px' }}>Splits ${totalFeeCuts.toFixed(2)} + VIP ${vipMonthly}</div>
                  </div>

                  <div style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', color: '#fff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #4338ca' }}>
                    <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '1px' }}>
                      <Crown size={14} strokeWidth={2.4} />
                      <span>VIP Black Card MRR</span>
                    </div>
                    <div style={{ fontSize: '1.85rem', fontWeight: 900, marginTop: '6px', color: '#34d399' }}>${vipMonthly.toLocaleString()}/mo</div>
                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1', fontWeight: 600, marginTop: '4px' }}>{activeVipUsers.length} active subscribers</div>
                  </div>

                  <div style={{ background: '#1e293b', color: '#fff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #334155' }}>
                    <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px' }}>
                      <Droplets size={13} strokeWidth={2.3} color="#38bdf8" />
                      <span>Wash & EV Cuts</span>
                    </div>
                    <div style={{ fontSize: '1.85rem', fontWeight: 900, marginTop: '6px', color: '#38bdf8' }}>${(totalWashCut + totalEvCut).toFixed(2)}</div>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600, marginTop: '4px' }}>Wash ${totalWashCut.toFixed(2)} • EV ${totalEvCut.toFixed(2)}</div>
                  </div>

                  <div style={{ background: '#1e293b', color: '#fff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #334155' }}>
                    <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px' }}>
                      <Banknote size={14} strokeWidth={2.3} color="#34d399" />
                      <span>Tip Processing Cuts</span>
                    </div>
                    <div style={{ fontSize: '1.85rem', fontWeight: 900, marginTop: '6px', color: '#34d399' }}>${totalTipCut.toFixed(2)}</div>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600, marginTop: '4px' }}>{allLedgerRows.filter((r) => r.type === 'Valet Tip').length} tip transactions</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button type="button" style={darkSubTabStyle(financeCategory === 'overview')} onClick={() => setFinanceCategory('overview')}>
                    <BarChart3 size={16} strokeWidth={2.2} />
                    <span>Venue Summary ({venueSummaries.length})</span>
                  </button>
                  <button type="button" style={darkSubTabStyle(financeCategory === 'transactions')} onClick={() => setFinanceCategory('transactions')}>
                    <ReceiptText size={16} strokeWidth={2.2} />
                    <span>Service & Tip Ledgers ({allLedgerRows.length})</span>
                  </button>
                  <button type="button" style={darkSubTabStyle(financeCategory === 'vip')} onClick={() => setFinanceCategory('vip')}>
                    <Crown size={16} strokeWidth={2.2} />
                    <span>VIP Subscriptions ({vipLedgerUsers.length})</span>
                  </button>
                </div>

                {financeCategory === 'overview' && (
                  <div style={{ background: '#ffffff', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                    <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button type="button" style={lightPillStyle(financeOverviewFilter === 'all')} onClick={() => setFinanceOverviewFilter('all')}>All Venues ({venueSummaries.length})</button>
                          <button type="button" style={lightPillStyle(financeOverviewFilter === 'hotel')} onClick={() => setFinanceOverviewFilter('hotel')}>
                            <Building2 size={14} strokeWidth={2.2} /><span>Hotels ({venueSummaries.filter((v) => v.category === 'hotel').length})</span>
                          </button>
                          <button type="button" style={lightPillStyle(financeOverviewFilter === 'restaurant')} onClick={() => setFinanceOverviewFilter('restaurant')}>
                            <UtensilsCrossed size={14} strokeWidth={2.2} /><span>Restaurants ({venueSummaries.filter((v) => v.category === 'restaurant').length})</span>
                          </button>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                          Click any venue to inspect its transactions
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder="Search venue name or ID..."
                        className="vibrant-input dev-focus"
                        value={financeOverviewSearch}
                        onChange={(e) => setFinanceOverviewSearch(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    {filteredVenueSummaries.length === 0 ? (
                      <p style={{ padding: '32px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No matching venues found.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead>
                            <tr>
                              <th>Venue</th>
                              <th>HQ Split %</th>
                              <th>Wash Gross / HQ</th>
                              <th>EV Gross / HQ</th>
                              <th>Net Valet Tips / HQ</th>
                              <th>Total HQ Earned</th>
                              <th>Ledger</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredVenueSummaries.map((item) => (
                              <tr key={item.venue.id}>
                                <td>
                                  <div style={{ fontWeight: 800, color: 'var(--dev-black)' }}>{item.venue.name || item.venue.id}</div>
                                  <div className="inline-icon-row" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                    {item.category === 'restaurant' ? <UtensilsCrossed size={12} /> : <Building2 size={12} />}
                                    <span>{item.category === 'restaurant' ? 'Restaurant' : 'Hotel'} • {item.venue.id}</span>
                                  </div>
                                </td>
                                <td style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                                  W {item.washPct}% • E {item.evPct}% • T {item.tipPct}%
                                </td>
                                <td>
                                  <div style={{ fontWeight: 800, color: 'var(--accent-blue)' }}>${item.washRev.toFixed(2)}</div>
                                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669' }}>HQ: ${item.washCut.toFixed(2)}</div>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 800, color: '#d97706' }}>${item.evRev.toFixed(2)}</div>
                                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669' }}>HQ: ${item.evCut.toFixed(2)}</div>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 800, color: 'var(--accent-green)' }}>${item.netTipsForValets.toFixed(2)}</div>
                                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669' }}>HQ: ${item.tipCut.toFixed(2)}</div>
                                </td>
                                <td style={{ fontWeight: 900, fontSize: '1.02rem', color: '#059669' }}>
                                  ${item.venueHqTotal.toFixed(2)}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn-outline"
                                    style={{ padding: '6px 12px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                    onClick={() => {
                                      setFinanceTxVenueFilter(item.venue.id);
                                      setFinanceCategory('transactions');
                                    }}
                                  >
                                    <span>View Ledger</span>
                                    <ArrowRight size={13} strokeWidth={2.4} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {financeCategory === 'transactions' && (
                  <div style={{ background: '#ffffff', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                    <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button type="button" style={lightPillStyle(financeTxTypeFilter === 'all')} onClick={() => setFinanceTxTypeFilter('all')}>All ({allLedgerRows.length})</button>
                          <button type="button" style={lightPillStyle(financeTxTypeFilter === 'Car Wash')} onClick={() => setFinanceTxTypeFilter('Car Wash')}>
                            <Droplets size={14} strokeWidth={2.2} /><span>Car Wash ({allLedgerRows.filter((r) => r.type === 'Car Wash').length})</span>
                          </button>
                          <button type="button" style={lightPillStyle(financeTxTypeFilter === 'EV Charge')} onClick={() => setFinanceTxTypeFilter('EV Charge')}>
                            <Zap size={14} strokeWidth={2.2} /><span>EV Charge ({allLedgerRows.filter((r) => r.type === 'EV Charge').length})</span>
                          </button>
                          <button type="button" style={lightPillStyle(financeTxTypeFilter === 'Valet Tip')} onClick={() => setFinanceTxTypeFilter('Valet Tip')}>
                            <Banknote size={14} strokeWidth={2.2} /><span>Valet Tips ({allLedgerRows.filter((r) => r.type === 'Valet Tip').length})</span>
                          </button>
                        </div>
                        <select
                          className="vibrant-input dev-focus"
                          style={{ width: 'auto', minWidth: '180px', padding: '8px 12px' }}
                          value={financeTxVenueFilter}
                          onChange={(e) => setFinanceTxVenueFilter(e.target.value)}
                        >
                          <option value="all">All Client Venues</option>
                          {allVenues.map((v) => (
                            <option key={v.id} value={v.id}>{v.name || v.id}</option>
                          ))}
                        </select>
                      </div>

                      <input
                        type="text"
                        placeholder="Search by plate, valet staff, venue, payment method, or last 4 digits..."
                        className="vibrant-input dev-focus"
                        value={financeTxSearch}
                        onChange={(e) => setFinanceTxSearch(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    {filteredLedgerRows.length === 0 ? (
                      <p style={{ padding: '32px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No transactions match your current filter.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead>
                            <tr>
                              <th>Date & Time</th>
                              <th>Venue</th>
                              <th>Service</th>
                              <th>Plate</th>
                              <th>Valet</th>
                              <th>Method</th>
                              <th>Gross</th>
                              <th>HQ Cut</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredLedgerRows.map((row, i) => {
                              const { date, time } = formatTxDateTime(row.tx.date);
                              return (
                                <tr key={i}>
                                  <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>
                                    {date} <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginLeft: '4px' }}>{time}</span>
                                  </td>
                                  <td style={{ fontWeight: 700, color: 'var(--dev-black)' }}>{row.venueName}</td>
                                  <td style={{ fontWeight: 800, color: row.type === 'Car Wash' ? 'var(--accent-blue)' : row.type === 'EV Charge' ? '#f59e0b' : 'var(--accent-green)' }}>
                                    {row.type}
                                  </td>
                                  <td style={{ fontWeight: 700, color: 'var(--dev-black)' }}>{row.vehicle}</td>
                                  <td style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.84rem' }}>{row.valet}</td>
                                  <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>
                                    {row.tx.method} <span style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.78rem' }}>•••• {row.tx.last4}</span>
                                  </td>
                                  <td style={{ fontWeight: 800, color: 'var(--dev-black)' }}>${Number(row.tx.amount || 0).toFixed(2)}</td>
                                  <td style={{ fontWeight: 800, color: '#059669' }}>
                                    ${row.hqCut.toFixed(2)} <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>({row.pct}%)</span>
                                  </td>
                                  <td>
                                    <span style={{ background: row.tx.status === 'Done' ? '#ecfdf5' : '#fef2f2', color: row.tx.status === 'Done' ? 'var(--accent-green)' : 'var(--danger-red)', padding: '4px 12px', borderRadius: '6px', fontWeight: 800, fontSize: '0.8rem' }}>
                                      {row.tx.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {financeCategory === 'vip' && (
                  <div style={{ background: '#ffffff', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                    <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button type="button" style={lightPillStyle(financeVipFilter === 'all')} onClick={() => setFinanceVipFilter('all')}>All ({vipLedgerUsers.length})</button>
                          <button type="button" style={lightPillStyle(financeVipFilter === 'active')} onClick={() => setFinanceVipFilter('active')}>
                            <Crown size={14} strokeWidth={2.2} /><span>Active ({activeVipUsers.length})</span>
                          </button>
                          <button type="button" style={lightPillStyle(financeVipFilter === 'revoked')} onClick={() => setFinanceVipFilter('revoked')}>Revoked ({vipLedgerUsers.length - activeVipUsers.length})</button>
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#059669' }}>
                          Active MRR: ${vipMonthly.toLocaleString()}.00 / mo
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder="Search VIP subscribers by name, email, method, or card last 4..."
                        className="vibrant-input dev-focus"
                        value={financeVipSearch}
                        onChange={(e) => setFinanceVipSearch(e.target.value)}
                        autoComplete="off"
                      />
                    </div>

                    {filteredVipUsers.length === 0 ? (
                      <p style={{ padding: '32px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No matching VIP membership records.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead>
                            <tr><th>Date & Time</th><th>Customer</th><th>Email</th><th>Method</th><th>Card Info</th><th>Amount</th><th>Status</th><th>Actions</th></tr>
                          </thead>
                          <tbody>
                            {filteredVipUsers.map((u) => {
                              const sub = u.vipSubscription || {};
                              const { date, time } = formatTxDateTime(sub.date || u.createdAt);
                              const isDone = u.isVipMember && sub.status !== 'Revoked';
                              return (
                                <tr key={u.uid}>
                                  <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>
                                    {date} <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginLeft: '4px' }}>{time}</span>
                                  </td>
                                  <td style={{ fontWeight: 800, color: 'var(--dev-black)' }}>{u.name || 'VIP Member'}</td>
                                  <td style={{ fontWeight: 600, color: 'var(--text-muted)' }}>{u.email || 'No Email'}</td>
                                  <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{sub.method || 'Apple Pay'}</td>
                                  <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>**** {sub.last4 || '0000'}</td>
                                  <td style={{ fontWeight: 800, color: 'var(--dev-black)' }}>${sub.price || 49}.00</td>
                                  <td>
                                    <span style={{ background: isDone ? '#ecfdf5' : '#fef2f2', color: isDone ? 'var(--accent-green)' : 'var(--danger-red)', padding: '4px 12px', borderRadius: '6px', fontWeight: 800, fontSize: '0.8rem' }}>
                                      {isDone ? sub.status || 'Done' : (sub.status === 'Canceled' ? 'Canceled' : 'Revoked')}
                                    </span>
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                      <button onClick={() => setVipTrackerUser(u)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}>
                                        History
                                      </button>
                                      <button onClick={() => promptToggleCustomerVip(u)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto' }}>
                                        {u.isVipMember ? 'Revoke' : 'Re-Activate'}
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
                  </div>
                )}
              </div>
            );
          })()}

          {/* ===================== 4. CUSTOMERS & SUPPORT ===================== */}
          {activeTab === 'customers' && (() => {
            const customerList = allUsers.filter(
              (u) => u.role === 'customer' || (!u.venueId && u.role !== 'developer' && u.role !== 'group_admin')
            );
            const getLiveTicket = (c) => {
              const cars = c.garage ? Object.values(c.garage) : [];
              const cPlates = cars.map((car) => (car.licensePlate || '').toUpperCase()).filter(Boolean);
              return allTickets.find(
                (t) =>
                  t.status !== 'retrieved' &&
                  (t.customerId === c.uid || (t.vehicle?.licensePlate && cPlates.includes(t.vehicle.licensePlate.toUpperCase())))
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
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box', background: '#ffffff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>Customer Support & Account Directory</h3>
                      <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>
                        Filter by tier or live parking status, and search by email, name, phone, pass code, or plate.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <div style={{ background: '#f8fafc', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--card-border)', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--dev-black)' }}>{customerList.length}</div>
                      </div>
                      <div style={{ background: '#fef3c7', padding: '10px 16px', borderRadius: '12px', border: '1px solid #fde68a', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase' }}>VIP</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#b45309' }}>{vipCount}</div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                    <button type="button" style={lightPillStyle(customerCategoryFilter === 'all')} onClick={() => setCustomerCategoryFilter('all')}>All Customers ({customerList.length})</button>
                    <button type="button" style={lightPillStyle(customerCategoryFilter === 'vip')} onClick={() => setCustomerCategoryFilter('vip')}>
                      <Crown size={14} strokeWidth={2.2} /><span>VIP Members ({vipCount})</span>
                    </button>
                    <button type="button" style={lightPillStyle(customerCategoryFilter === 'standard')} onClick={() => setCustomerCategoryFilter('standard')}>Standard ({customerList.length - vipCount})</button>
                    <button type="button" style={lightPillStyle(customerCategoryFilter === 'parked')} onClick={() => setCustomerCategoryFilter('parked')}>
                      <Car size={14} strokeWidth={2.2} /><span>Currently Parked ({parkedCount})</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    placeholder="Search customer email, name, phone, plate, or pass code..."
                    className="vibrant-input dev-focus"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                <div style={{ background: '#ffffff', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                  {filteredCustomers.length === 0 ? (
                    <p style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', margin: 0 }}>No matching customer accounts found.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="luxury-table" style={{ boxShadow: 'none', margin: 0 }}>
                        <thead>
                          <tr>
                            <th>Customer & Email</th>
                            <th>Phone</th>
                            <th>Saved Fleet & Pass</th>
                            <th>VIP & Payment</th>
                            <th>Live Ticket Status</th>
                            <th>Support Actions</th>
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
                                  <div style={{ fontWeight: 800, color: 'var(--dev-black)' }}>{c.name || 'Unnamed Guest'}</div>
                                  <div style={{ fontWeight: 600, color: 'var(--accent-blue)', fontSize: '0.9rem' }}>{c.email || 'No Email Saved'}</div>
                                  <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.75rem' }}>UID: {c.uid}</div>
                                </td>
                                <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{c.phone || '-'}</td>
                                <td>
                                  {cars.length === 0 ? (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No vehicles saved</span>
                                  ) : (
                                    cars.map((car, idx) => {
                                      const carDigits = String(car.vipCode || rawPass).replace(/\D/g, '');
                                      return (
                                        <div key={idx} className="inline-icon-row" style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '4px', color: 'var(--dev-black)', flexWrap: 'wrap' }}>
                                          <Car size={14} strokeWidth={2.2} color="var(--accent-green)" />
                                          <span>{car.make} {car.model}</span>
                                          <span style={{ fontFamily: 'monospace', background: '#fef08a', padding: '2px 6px', borderRadius: '4px' }}>{car.licensePlate}</span>
                                          <span style={{ color: c.isVipMember ? '#d97706' : 'var(--accent-green)', fontFamily: 'monospace' }}>
                                            ({c.isVipMember ? `VIP-${carDigits}` : carDigits})
                                          </span>
                                        </div>
                                      );
                                    })
                                  )}
                                </td>
                                <td>
                                  {c.isVipMember ? (
                                    <div>
                                      <span className="inline-icon-row" style={{ background: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '6px', fontWeight: 800, fontSize: '0.78rem', marginBottom: '4px' }}>
                                        <Crown size={13} strokeWidth={2.4} />
                                        <span>VIP Active ($49)</span>
                                      </span>
                                      {c.vipSubscription && (
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                          {c.vipSubscription.method} • **** {c.vipSubscription.last4}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.85rem' }}>Standard Free</span>
                                  )}
                                </td>
                                <td>
                                  {liveTicket ? (
                                    <div>
                                      <span className="status-badge status-requested" style={{ fontSize: '0.75rem', padding: '4px 8px' }}>
                                        {liveTicket.status} • {liveTicket.parkingSpot || 'Draft'}
                                      </span>
                                      <div style={{ marginTop: '6px' }}>
                                        <button onClick={() => promptForceReleaseTicket(liveTicket)} className="btn-outline" style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--danger-red)', borderColor: '#fecaca' }}>
                                          Force Release Car
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Not Parked</span>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    <button onClick={() => handleResetPassword(c.email)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto' }}>Reset Pass</button>
                                    <button onClick={() => setVipTrackerUser(c)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}>Billing</button>
                                    <button onClick={() => promptToggleCustomerVip(c)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto', borderColor: '#f59e0b', color: '#b45309' }}>
                                      {c.isVipMember ? 'Revoke VIP' : 'Make VIP'}
                                    </button>
                                    <button onClick={() => promptDeleteCustomer(c.uid, c.email)} className="btn-action" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto' }}>Delete</button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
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
          ? new Date(nextRenewalTs).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
          : 'N/A';
        const isCurrentCyclePaid = Boolean(liveUser.isVipMember && nextRenewalTs > Date.now());

        const handleLogRenewal = async () => {
          if (isCurrentCyclePaid) return;
          const now = Date.now();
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
        };

        return (
          <div className="modal-overlay" onClick={() => setVipTrackerUser(null)}>
            <div className="vibrant-card animate-scale-in" style={{ maxWidth: '580px', textAlign: 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <span className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '1px' }}>
                    <Crown size={14} strokeWidth={2.4} />
                    <span>VIP Payment Tracker</span>
                  </span>
                  <h3 style={{ margin: '4px 0 2px 0', fontWeight: 900, fontSize: '1.35rem' }}>{liveUser.name || 'Unnamed Guest'}</h3>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>{liveUser.email}</div>
                </div>
                <button type="button" onClick={() => setVipTrackerUser(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                  <X size={20} strokeWidth={2.4} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '18px' }}>
                <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Status</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: liveUser.isVipMember ? 'var(--accent-green)' : 'var(--text-muted)', marginTop: '4px' }}>
                    {liveUser.isVipMember ? 'Active VIP' : 'Standard'}
                  </div>
                </div>
                <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Paid</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>${totalPaid}.00</div>
                </div>
                <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Next Renewal</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>
                    {liveUser.isVipMember ? nextRenewalDate : '-'}
                  </div>
                </div>
              </div>

              <div style={{ maxHeight: '38vh', overflowY: 'auto', marginBottom: '18px', border: '1px solid var(--card-border)', borderRadius: '12px' }}>
                {history.length === 0 ? (
                  <p style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', margin: 0 }}>No VIP payments recorded for this account yet.</p>
                ) : (
                  <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                    <thead>
                      <tr><th>Date</th><th>Method</th><th>Amount</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {history.map((p, idx) => {
                        const { date, time } = formatTxDateTime(p.date);
                        return (
                          <tr key={p.id || idx}>
                            <td style={{ fontSize: '0.84rem', fontWeight: 600 }}>{date} <span style={{ color: 'var(--text-muted)' }}>{time}</span></td>
                            <td style={{ fontSize: '0.84rem', fontWeight: 600 }}>{p.method} {p.last4 && p.last4 !== '----' ? `•••• ${p.last4}` : ''}</td>
                            <td style={{ fontSize: '0.88rem', fontWeight: 800 }}>${p.price || 0}.00</td>
                            <td>
                              <span style={{ background: p.status === 'Done' ? '#ecfdf5' : '#fef2f2', color: p.status === 'Done' ? 'var(--accent-green)' : 'var(--danger-red)', padding: '3px 9px', borderRadius: '6px', fontWeight: 800, fontSize: '0.75rem' }}>
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" onClick={handleLogRenewal} disabled={isCurrentCyclePaid} className="btn-green" style={{ flex: 2 }}>
                  {isCurrentCyclePaid ? (
                    <><Check size={16} strokeWidth={2.6} /><span>Paid Until {nextRenewalDate}</span></>
                  ) : (
                    <><Plus size={16} strokeWidth={2.5} /><span>Log $49 Renewal</span></>
                  )}
                </button>
                <button type="button" onClick={() => setVipTrackerUser(null)} className="btn-outline" style={{ flex: 1 }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* EDIT VENUE, PLAN & PRICING MODAL */}
      {editingVenue && (
        <div className="modal-overlay" onClick={() => setEditingVenue(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '460px', textAlign: 'left' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontWeight: 800 }}>Edit Venue, Plan & Pricing</h3>
            <form onSubmit={handleSaveVenueEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input className="vibrant-input" placeholder="Display Name" required value={editingVenue.name} onChange={(e) => setEditingVenue({ ...editingVenue, name: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <select className="vibrant-input" value={editingVenue.category} onChange={(e) => setEditingVenue({ ...editingVenue, category: e.target.value })}>
                  <option value="hotel">Hotel</option>
                  <option value="restaurant">Restaurant</option>
                </select>
                <select className="vibrant-input" value={editingVenue.planId || 'essential'} onChange={(e) => setEditingVenue({ ...editingVenue, planId: e.target.value })}>
                  {STARTUP_PLANS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.price}{p.period})
                    </option>
                  ))}
                </select>
              </div>
              <input className="vibrant-input" placeholder="Paste Google Maps Link or Lat, Lng" value={editingVenue.location} onChange={(e) => setEditingVenue({ ...editingVenue, location: e.target.value })} />
              <div>
                <label className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, color: '#6d28d9', marginBottom: '4px' }}>
                  <Layers size={13} />
                  <span>Enterprise Portfolio / Group ID (optional)</span>
                </label>
                <input
                  list="dev-portfolio-options"
                  className="vibrant-input"
                  placeholder="e.g. waldorf_group (leave blank for single property)"
                  value={editingVenue.portfolioId || ''}
                  onChange={(e) => setEditingVenue({ ...editingVenue, portfolioId: e.target.value })}
                  autoComplete="off"
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    <Droplets size={13} color="var(--accent-blue)" /><span>Car Wash ($)</span>
                  </label>
                  <input type="number" min="0" className="vibrant-input" value={editingVenue.carWashPrice} onChange={(e) => setEditingVenue({ ...editingVenue, carWashPrice: e.target.value })} />
                </div>
                <div>
                  <label className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    <Zap size={13} color="#f59e0b" /><span>EV Charging ($)</span>
                  </label>
                  <input type="number" min="0" className="vibrant-input" value={editingVenue.evChargingPrice} onChange={(e) => setEditingVenue({ ...editingVenue, evChargingPrice: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '4px' }}>Wash Cut (%)</label>
                  <input type="number" min="0" max="100" step="0.5" className="vibrant-input" value={editingVenue.washFeePercent} onChange={(e) => setEditingVenue({ ...editingVenue, washFeePercent: e.target.value })} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '4px' }}>EV Cut (%)</label>
                  <input type="number" min="0" max="100" step="0.5" className="vibrant-input" value={editingVenue.evFeePercent} onChange={(e) => setEditingVenue({ ...editingVenue, evFeePercent: e.target.value })} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '4px' }}>Tip Cut (%)</label>
                  <input type="number" min="0" max="100" step="0.5" className="vibrant-input" value={editingVenue.tipFeePercent} onChange={(e) => setEditingVenue({ ...editingVenue, tipFeePercent: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>Save Changes</button>
                <button type="button" onClick={() => setEditingVenue(null)} className="btn-outline" style={{ flex: 1 }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STAFF PHONE & LOCK MODAL */}
      {editingStaff && (
        <div className="modal-overlay" onClick={() => setEditingStaff(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '430px', textAlign: 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px 0', fontWeight: 900 }}>Staff Profile & Phone Lock</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>{editingStaff.email}</p>
            <form onSubmit={handleSaveStaffEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                className="vibrant-input"
                placeholder="Default Staff Name"
                value={editingStaff.name}
                onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
              />
              <input
                type="tel"
                className="vibrant-input"
                placeholder="Valet / Venue Phone (e.g. +972...)"
                value={editingStaff.phone}
                onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
              />
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fde68a', cursor: 'pointer', fontSize: '0.84rem', fontWeight: 700, color: '#92400e' }}>
                <input
                  type="checkbox"
                  style={{ marginTop: '3px' }}
                  checked={editingStaff.phoneLocked}
                  disabled={!editingStaff.phone.trim()}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phoneLocked: e.target.checked })}
                />
                <span>Lock this venue phone number so valets on shift cannot edit or replace it.</span>
              </label>
              {(editingStaff.role === 'master_admin' || editingStaff.role === 'group_admin') && (
                <select
                  className="vibrant-input"
                  value={editingStaff.role}
                  onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value })}
                >
                  <option value="master_admin">Master Admin (Single Venue)</option>
                  <option value="group_admin">Enterprise Group Admin (Multi-Property)</option>
                </select>
              )}

              {editingStaff.role === 'group_admin' && (() => {
                const assignedVenue = allVenues.find((v) => v.id === editingStaff.venueId);
                return (
                  <div style={{ padding: '12px', borderRadius: '12px', background: '#f5f3ff', border: '1px solid #ddd6fe' }}>
                    <label className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 800, color: '#6d28d9', marginBottom: '6px' }}>
                      <Layers size={13} />
                      <span>Enterprise Portfolio / Group ID</span>
                    </label>
                    <input
                      list="dev-portfolio-options"
                      className="vibrant-input"
                      style={{ marginBottom: assignedVenue?.portfolioId && editingStaff.portfolioId !== assignedVenue.portfolioId ? '8px' : 0 }}
                      placeholder="e.g. westerere"
                      value={editingStaff.portfolioId || ''}
                      onChange={(e) => setEditingStaff({ ...editingStaff, portfolioId: e.target.value })}
                      autoComplete="off"
                    />
                    {assignedVenue?.portfolioId && editingStaff.portfolioId !== assignedVenue.portfolioId && (
                      <button
                        type="button"
                        onClick={() => setEditingStaff({ ...editingStaff, portfolioId: assignedVenue.portfolioId })}
                        className="btn-outline"
                        style={{ padding: '5px 10px', fontSize: '0.74rem', width: 'auto', boxShadow: 'none', borderColor: '#8b5cf6', color: '#6d28d9' }}
                      >
                        Use Venue Group ({assignedVenue.portfolioId})
                      </button>
                    )}
                  </div>
                );
              })()}
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>Save</button>
                <button type="button" onClick={() => setEditingStaff(null)} className="btn-outline" style={{ flex: 1 }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL TICKET TIMELINE & PHOTO EVIDENCE INSPECTOR */}
      {inspectDevTicket && (() => {
        const tk = inspectDevTicket;
        const timelineSteps = [
          { label: 'Ticket Created (Arrival)', ts: tk.timestamps?.created || tk.timestamps?.parkedAt },
          { label: 'Vehicle Parked', ts: tk.timestamps?.parkedAt },
          ...(tk.wantsWash ? [{ label: `Car Wash (${tk.washStatus || 'queued'})`, ts: tk.timestamps?.washRequestedAt }] : []),
          ...(tk.wantsEvCharge ? [{ label: `EV Charging (${tk.evStatus || 'queued'})`, ts: tk.timestamps?.evRequestedAt }] : []),
          ...(tk.timestamps?.billSyncAt ? [{ label: `Bill-Sync Pre-Stage (${tk.tableNumber || 'Table'})`, ts: tk.timestamps?.billSyncAt }] : []),
          { label: `Retrieval Requested (${tk.returnLocation || 'Main Entrance'})`, ts: tk.timestamps?.requestedAt },
          { label: 'Valet On The Way', ts: tk.timestamps?.incomingAt },
          { label: 'Car Ready at Door', ts: tk.timestamps?.readyAt },
          { label: 'Vehicle Delivered / Retrieved', ts: tk.timestamps?.retrievedAt }
        ];

        return (
          <div className="modal-overlay" onClick={() => setInspectDevTicket(null)}>
            <div className="vibrant-card animate-scale-in" style={{ maxWidth: '680px', maxHeight: '88vh', overflowY: 'auto', textAlign: 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <span className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                    <MapPin size={13} /><span>{tk._venueName} • Spot {tk.parkingSpot || '-'} {tk.keyHook ? `• Hook #${tk.keyHook}` : ''}</span>
                  </span>
                  <h3 style={{ margin: '4px 0 2px 0', fontWeight: 900, fontSize: '1.35rem' }}>
                    {tk.vehicle?.make || 'Draft'} {tk.vehicle?.model || ''} ({tk.vehicle?.licensePlate || 'No Plate'})
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                    ID: {tk.id} • Status: <strong style={{ textTransform: 'uppercase', color: 'var(--text-main)' }}>{tk.status}</strong>
                  </div>
                </div>
                <button type="button" onClick={() => setInspectDevTicket(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <X size={20} strokeWidth={2.4} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '12px 14px' }}>
                  <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    <User size={13} /><span>Customer Details</span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>{tk._customerName}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--accent-blue)', fontWeight: 600 }}>{tk._customerEmail}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }} dir="ltr">{tk._customerPhone}</div>
                </div>

                <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '12px 14px' }}>
                  <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    <Car size={13} /><span>Valet Chain of Custody</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                    Parked By: <span style={{ color: 'var(--text-main)' }}>{tk._parkedByName}</span>
                    {tk._parkedByPhone && <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}> ({tk._parkedByPhone})</span>}
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, marginTop: '4px' }}>
                    Delivered By: <span style={{ color: '#059669' }}>{tk._retrievedByName}</span>
                    {tk._retrievedByPhone && <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}> ({tk._retrievedByPhone})</span>}
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px 16px', marginBottom: '18px' }}>
                <div className="inline-icon-row" style={{ fontSize: '0.76rem', fontWeight: 900, color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '10px' }}>
                  <Clock size={14} color="var(--accent-green)" /><span>Full Ticket Timeline</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {timelineSteps.map((step, idx) => {
                    const dt = formatTxDateTime(step.ts);
                    const done = Boolean(step.ts);
                    return (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '0.84rem', opacity: done ? 1 : 0.45 }}>
                        <span className="inline-icon-row" style={{ fontWeight: done ? 700 : 500 }}>
                          <span style={{ width: '9px', height: '9px', borderRadius: '999px', background: done ? '#10b981' : '#94a3b8', display: 'inline-block' }} />
                          <span>{step.label}</span>
                        </span>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                          {done ? `${dt.date} • ${dt.time}` : 'Pending'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ marginBottom: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <span className="inline-icon-row" style={{ fontSize: '0.78rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.7px' }}>
                    <ShieldCheck size={15} color="var(--accent-green)" />
                    <span>Arrival Photos ({tk._photos.length}/4)</span>
                  </span>
                  {tk.photosLocked && (
                    <span className="inline-icon-row" style={{ background: '#fef3c7', color: '#b45309', padding: '3px 9px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800 }}>
                      <Lock size={11} />
                      <span>Locked {tk.photosLockedAt ? `• ${formatTxDateTime(tk.photosLockedAt).time}` : ''}</span>
                    </span>
                  )}
                </div>

                {tk.damageNotes && (
                  <div className="inline-icon-row" style={{ width: '100%', boxSizing: 'border-box', background: '#fef3c7', color: '#92400e', padding: '10px 12px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, marginBottom: '12px' }}>
                    <FileText size={14} /><span>Note: {tk.damageNotes}</span>
                  </div>
                )}

                {tk._photos.length === 0 ? (
                  <p style={{ margin: 0, padding: '18px', textAlign: 'center', background: 'var(--bg-color)', borderRadius: '12px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                    No arrival photos attached to this ticket.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    {tk._photos.map(({ angle, src }) => {
                      const safePlate = (tk.vehicle?.licensePlate || 'vehicle').replace(/[^a-zA-Z0-9_-]/g, '');
                      return (
                        <div key={angle} style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--card-border)', background: '#0f172a' }}>
                          <a href={src} target="_blank" rel="noreferrer">
                            <img src={src} alt={angle} style={{ width: '100%', height: '150px', objectFit: 'cover', display: 'block' }} />
                          </a>
                          <div style={{ padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: '#fff', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase' }}>{angle}</span>
                            <a href={src} download={`${safePlate}_${angle}_arrival.jpg`} className="inline-icon-row" style={{ color: '#34d399', fontSize: '0.74rem', fontWeight: 800, textDecoration: 'none' }}>
                              <Download size={13} /><span>Save</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {tk.status !== 'retrieved' && (
                  <button type="button" onClick={() => promptForceReleaseTicket(tk)} className="btn-green" style={{ flex: 1 }}>
                    Force Release
                  </button>
                )}
                <button type="button" onClick={() => promptDeleteTicket(tk)} className="btn-action" style={{ flex: 1 }}>
                  <Trash2 size={15} /><span>Delete Ticket</span>
                </button>
                <button type="button" onClick={() => setInspectDevTicket(null)} className="btn-outline" style={{ flex: 1 }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <CustomConfirmWidget
        isOpen={devConfirm.isOpen}
        title={devConfirm.title}
        message={devConfirm.message}
        onConfirm={devConfirm.onConfirm}
        onCancel={devConfirm.onCancel}
        isDanger={devConfirm.isDanger}
        singleButton={devConfirm.singleButton}
        confirmText={devConfirm.confirmText}
      />
    </div>
  );
}