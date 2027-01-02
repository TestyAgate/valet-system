import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useRef, useMemo } from 'react';
import {
  UtensilsCrossed, Building2, Crown, Car, Sparkles, ReceiptText,
  Bell, Sun, Moon, LogOut, X, Lock, LayoutGrid, Clock, MapPin, ShieldCheck, KeyRound
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, query, orderByChild, equalTo } from 'firebase/database';
import {
  triggerPushNotification,
  dispatchNotificationAction,
  getNotificationInbox,
  removeNotificationFromInbox,
  markNotificationInboxRead,
  clearNotificationInbox
} from '../../utils/notifications';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import CustomLotBlueprint from '../admin/CustomLotBlueprint';
import { useFocusedTicket } from '../../hooks/useFocusedTicket';
import { generateFourDigitCode } from '../../utils/secureRandom';

const getLocalDateKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function HostessView({ parkingMap = [], venueId, venueName, venueCategory = 'hotel', userProfile }) {
  const { t, isRtl } = useLanguage();
  const { isDark, setTheme } = useTheme();
  const focusedTicketId = useFocusedTicket();
  const currentUid = auth.currentUser?.uid || null;
  const isHotel = String(venueCategory || '').toLowerCase() === 'hotel';

  const [activeTab, setActiveTab] = useState('stand'); // 'stand' | 'map'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'parked' | 'prestaged' | 'leaving'
  const [tickets, setTickets] = useState([]);
  const [todayCompleted, setTodayCompleted] = useState([]);
  const [search, setSearch] = useState('');
  const [tagDrafts, setTagDrafts] = useState({});
  const [selectedMapTicketId, setSelectedMapTicketId] = useState(null);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifHistory, setNotifHistory] = useState(() => getNotificationInbox(currentUid));
  const unreadNotifs = notifHistory.filter((n) => !n.read).length;

  const prevHostessTicketsRef = useRef({});
  const hostessInitRef = useRef(true);

  const getFocusStyle = (id) =>
    focusedTicketId === id
      ? {
          boxShadow: '0 0 0 3px #34d399, 0 0 28px rgba(52, 211, 153, 0.5)',
          transition: 'box-shadow 0.3s ease'
        }
      : {};

  useEffect(() => {
    if (focusedTicketId) {
      setActiveTab('stand');
      setStatusFilter('all');
    }
  }, [focusedTicketId]);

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

  useEffect(() => {
    const unsub = onValue(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)), (snap) => {
      if (!snap.exists()) {
        setTickets([]);
        setTodayCompleted([]);
        hostessInitRef.current = false;
        return;
      }
      const data = snap.val();
      const all = Object.keys(data).map((id) => ({ id, ...data[id] }));

      all.forEach((tk) => {
        if (tk.venueId !== venueId) return;
        const prev = prevHostessTicketsRef.current[tk.id];
        const carName = `${tk.vehicle?.make || 'Car'} (${tk.vehicle?.licensePlate || ''})`;
        const locTag = tk.roomNumber
          ? ` • ${t('roomBadge', { room: tk.roomNumber })}`
          : tk.tableNumber
            ? ` • ${t('table')} ${tk.tableNumber}`
            : '';

        if (!hostessInitRef.current && prev) {
          if (prev.billSyncStatus !== 'prestaged' && tk.billSyncStatus === 'prestaged') {
            triggerPushNotification(
              t('preStagedByValet'),
              `${carName}${locTag}`,
              { ticketId: tk.id, targetRole: 'hostess' }
            );
          }
          if (
            prev.status !== 'ready' &&
            tk.status === 'ready' &&
            (tk.requestedBy === 'hostess' || tk.requestedBy === 'front_desk' || tk.tableNumber || tk.roomNumber || tk.billSyncStatus)
          ) {
            triggerPushNotification(
              t('waitingAtDoor'),
              `${carName}${locTag}`,
              { ticketId: tk.id, targetRole: 'hostess' }
            );
          }
        }

        prevHostessTicketsRef.current[tk.id] = {
          status: tk.status,
          billSyncStatus: tk.billSyncStatus
        };
      });
      hostessInitRef.current = false;

      const todayKey = getLocalDateKey(Date.now());
      const active = all
        .filter((tk) => tk.venueId === venueId && tk.status !== 'retrieved' && tk.status !== 'draft')
        .sort((a, b) => (b.timestamps?.parkedAt || 0) - (a.timestamps?.parkedAt || 0));
      const doneToday = all.filter((tk) => {
        if (tk.venueId !== venueId || tk.status !== 'retrieved') return false;
        const ts = tk.timestamps?.retrievedAt || tk.timestamps?.parkedAt;
        return ts ? getLocalDateKey(ts) === todayKey : false;
      });

      setTickets(active);
      setTodayCompleted(doneToday);
    });
    return () => unsub();
  }, [venueId]);

  const tagField = isHotel ? 'roomNumber' : 'tableNumber';

  const handleSaveTag = async (ticketId) => {
    const val = (tagDrafts[ticketId] ?? '').trim();
    await update(ref(db, `tickets/${ticketId}`), { [tagField]: val || null });
  };

  const handleTriggerPreStage = async (ticket) => {
    const pendingTag = tagDrafts[ticket.id];
    const updates = {
      billSyncStatus: 'prestage_requested',
      'timestamps/billSyncAt': Date.now()
    };
    if (pendingTag !== undefined) {
      updates[tagField] = pendingTag.trim() || null;
    }
    await update(ref(db, `tickets/${ticket.id}`), updates);
  };

  const handleCancelPreStage = async (ticketId) => {
    await update(ref(db, `tickets/${ticketId}`), {
      billSyncStatus: null
    });
  };

  const handleRequestCarNow = async (ticket) => {
    const pendingTag = tagDrafts[ticket.id];
    const staffLabel = userProfile?.name || userProfile?.email || (isHotel ? 'Front Desk' : 'Hostess');
    const updates = {
      status: 'requested',
      returnLocation: ticket.returnLocation || 'Main Entrance',
      requestedBy: isHotel ? 'front_desk' : 'hostess',
      'timestamps/requestedAt': Date.now()
    };
    if (ticket.noQrMode) {
      if (isHotel) {
        updates.deskVerified = true;
        updates.deskVerifiedBy = staffLabel;
      }
    } else {
      updates.handoverPin = ticket.handoverPin || generateFourDigitCode();
    }
    if (pendingTag !== undefined) {
      updates[tagField] = pendingTag.trim() || null;
    }
    await update(ref(db, `tickets/${ticket.id}`), updates);
  };

  const spotTicketMap = useMemo(() => {
    const map = {};
    tickets.forEach((tk) => {
      if (tk.parkingSpot) map[tk.parkingSpot] = tk;
    });
    return map;
  }, [tickets]);

  const totalMapSpots = useMemo(
    () => (Array.isArray(parkingMap) ? parkingMap.reduce((sum, z) => sum + (Array.isArray(z.spots) ? z.spots.length : 0), 0) : 0),
    [parkingMap]
  );

  const avgPaceLabel = useMemo(() => {
    let totalMs = 0;
    let cnt = 0;
    todayCompleted.forEach((tk) => {
      const req = tk.timestamps?.requestedAt || 0;
      const ready = tk.timestamps?.readyAt || 0;
      const ret = tk.timestamps?.retrievedAt || 0;
      const done = ready > req ? ready : ret;
      if (req > 0 && done > req) {
        totalMs += done - req;
        cnt += 1;
      }
    });
    if (cnt === 0) return '—';
    const avgSec = Math.round(totalMs / cnt / 1000);
    return `${Math.floor(avgSec / 60)}m ${avgSec % 60}s`;
  }, [todayCompleted]);

  const parkedCount = tickets.filter((tk) => tk.status === 'parked').length;
  const preStagedCount = tickets.filter((tk) => tk.billSyncStatus === 'prestage_requested' || tk.billSyncStatus === 'prestaged').length;
  const leavingCount = tickets.filter((tk) => tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready').length;
  const freeSpotsCount = Math.max(0, totalMapSpots - Object.keys(spotTicketMap).length);

  const selectedMapTicket = useMemo(
    () => (selectedMapTicketId ? tickets.find((tk) => tk.id === selectedMapTicketId) || null : null),
    [selectedMapTicketId, tickets]
  );

  const q = search.trim().toLowerCase();
  const filtered = tickets.filter((tk) => {
    const isLeaving = tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready';
    const isPre = tk.billSyncStatus === 'prestage_requested' || tk.billSyncStatus === 'prestaged';
    if (statusFilter === 'parked' && tk.status !== 'parked') return false;
    if (statusFilter === 'prestaged' && !isPre) return false;
    if (statusFilter === 'leaving' && !isLeaving) return false;
    if (!q) return true;
    return (
      (tk.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
      (tk.vehicle?.make || '').toLowerCase().includes(q) ||
      (tk.vehicle?.model || '').toLowerCase().includes(q) ||
      (tk.tableNumber || '').toLowerCase().includes(q) ||
      (tk.roomNumber || '').toLowerCase().includes(q) ||
      (tk.guestName || '').toLowerCase().includes(q) ||
      (tk.parkingSpot || '').toLowerCase().includes(q)
    );
  });

  const renderTicketControls = (tk) => {
    const isPreStageRequested = tk.billSyncStatus === 'prestage_requested';
    const isPreStaged = tk.billSyncStatus === 'prestaged';
    const isAlreadyLeaving = tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready';
    const currentTagVal = isHotel ? (tk.roomNumber || '') : (tk.tableNumber || '');
    const tagInputVal = tagDrafts[tk.id] !== undefined ? tagDrafts[tk.id] : currentTagVal;

    return (
      <>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder={isHotel ? t('tagRoomPlaceholder') : t('tagTablePlaceholder')}
            className="vibrant-input"
            style={{ marginBottom: 0, padding: '8px 10px', fontSize: '0.85rem' }}
            value={tagInputVal}
            onChange={(e) => setTagDrafts((prev) => ({ ...prev, [tk.id]: e.target.value }))}
            onBlur={() => handleSaveTag(tk.id)}
          />
          <button
            type="button"
            onClick={() => handleSaveTag(tk.id)}
            className="btn-outline"
            style={{ width: 'auto', padding: '8px 12px', fontSize: '0.8rem', boxShadow: 'none' }}
          >
            {t('save')}
          </button>
        </div>

        {isAlreadyLeaving ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="inline-icon-row" style={{ justifyContent: 'center', padding: '10px', borderRadius: '10px', background: '#ecfdf5', color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.84rem', border: '1px solid #a7f3d0' }}>
              <Car size={15} strokeWidth={2.3} />
              <span>{t('retrievalActive', { status: tk.status.toUpperCase() })}</span>
            </div>
            {tk.noQrMode ? (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(139, 92, 246, 0.1)',
                  color: '#7c3aed',
                  textAlign: 'center',
                  border: '1px solid rgba(139, 92, 246, 0.3)',
                  fontSize: '0.78rem',
                  fontWeight: 800
                }}
              >
                <div className="inline-icon-row" style={{ justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <ShieldCheck size={14} />
                  <span>{t('noQrModeBadge')}</span>
                  {tk.roomNumber && <span>• {t('roomBadge', { room: tk.roomNumber })}</span>}
                  {!tk.roomNumber && tk.keyHook && <span>• {t('claimTagBadge', { hook: tk.keyHook })}</span>}
                  {tk.deskVerified && <span>• {t('deskVerifiedBadge')}</span>}
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'var(--bg-color)',
                  color: 'var(--text-muted)',
                  textAlign: 'center',
                  border: '1px dashed var(--card-border)'
                }}
              >
                <div className="inline-icon-row" style={{ justifyContent: 'center', fontSize: '0.76rem', fontWeight: 800, color: '#0284c7' }}>
                  <Lock size={13} strokeWidth={2.4} />
                  <span>{t('pinSentPrivately')}</span>
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 600, marginTop: '3px', lineHeight: 1.35 }}>
                  {t('lostTicketDirectManager')}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {isPreStaged ? (
              <div className="inline-icon-row" style={{ justifyContent: 'center', padding: '9px 10px', borderRadius: '10px', background: '#ecfdf5', color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.82rem', border: '1px solid #a7f3d0' }}>
                <Sparkles size={14} strokeWidth={2.4} />
                <span>{t('preStagedByValet')}</span>
              </div>
            ) : isPreStageRequested ? (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <div className="inline-icon-row" style={{ flex: 1, justifyContent: 'center', padding: '9px 10px', borderRadius: '10px', background: '#fffbeb', color: '#b45309', fontWeight: 800, fontSize: '0.8rem', border: '1px solid #fde68a' }}>
                  <ReceiptText size={14} strokeWidth={2.3} />
                  <span>{t('preStagingEllipsis')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCancelPreStage(tk.id)}
                  className="btn-outline"
                  style={{ width: 'auto', padding: '9px 12px', fontSize: '0.78rem', color: 'var(--text-muted)', boxShadow: 'none' }}
                >
                  {t('cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleTriggerPreStage(tk)}
                className="btn-green"
                style={{
                  background: '#f59e0b',
                  color: '#0f172a',
                  boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)',
                  width: '100%',
                  boxSizing: 'border-box',
                  whiteSpace: 'normal',
                  lineHeight: 1.25,
                  padding: '10px 12px',
                  fontSize: '0.86rem'
                }}
              >
                <ReceiptText size={16} strokeWidth={2.3} />
                <span>{t('checkRequestedPreStage')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleRequestCarNow(tk)}
              className="btn-green"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                whiteSpace: 'normal',
                lineHeight: 1.25,
                padding: '10px 12px',
                fontSize: '0.86rem'
              }}
            >
              <Car size={16} strokeWidth={2.3} />
              <span>{tk.noQrMode ? t('requestCarNoQr') : t('requestCarNow')}</span>
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="app-container">
      <div className="dashboard-wrapper" style={{ maxWidth: '1120px' }}>
        {/* TOP HEADER BAR */}
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'nowrap',
            gap: '10px',
            marginBottom: '20px',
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
                fontSize: '0.74rem',
                letterSpacing: '0.7px',
                textTransform: 'uppercase',
                marginBottom: '2px',
                maxWidth: '100%'
              }}
            >
              {isHotel ? (
                <Building2 size={13} strokeWidth={2.4} style={{ flexShrink: 0 }} />
              ) : (
                <UtensilsCrossed size={13} strokeWidth={2.4} style={{ flexShrink: 0 }} />
              )}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {isHotel ? t('conciergeDesk') : t('hostessStand')} • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Staff'}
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
              onClick={() => signOutAndUnbindPush()}
              className="glass-icon-btn"
              style={{ width: '38px', height: '38px', color: 'var(--danger-red)' }}
              aria-label={t('logout')}
              title={t('logout')}
            >
              <LogOut size={17} strokeWidth={2.3} />
            </button>
          </div>
        </div>

        {/* LIVE CONCIERGE PACING KPI STRIP */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '12px', marginBottom: '18px' }}>
          <div style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px 16px' }}>
            <div className="inline-icon-row" style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              <Car size={13} color="var(--accent-blue)" />
              <span>{t('parked')}</span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '4px' }}>{parkedCount}</div>
          </div>

          <div style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px 16px' }}>
            <div className="inline-icon-row" style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>
              <MapPin size={13} />
              <span>{t('openSpots')}</span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--accent-green)', marginTop: '4px' }}>
              {freeSpotsCount}{' '}
              {totalMapSpots > 0 && (
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 700 }}>/ {totalMapSpots}</span>
              )}
            </div>
          </div>

          <div style={{ background: 'var(--card-bg)', border: '1px solid rgba(245, 158, 11, 0.45)', borderRadius: '14px', padding: '14px 16px' }}>
            <div className="inline-icon-row" style={{ fontSize: '0.7rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase' }}>
              <ReceiptText size={13} />
              <span>{t('preStaging')}</span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#d97706', marginTop: '4px' }}>{preStagedCount}</div>
          </div>

          <div style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px 16px' }}>
            <div className="inline-icon-row" style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              <Clock size={13} color="#8b5cf6" />
              <span>{t('todaysValetPace')}</span>
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 900, marginTop: '4px' }}>{avgPaceLabel}</div>
          </div>
        </div>

        {/* 2-TAB CONCIERGE SWITCHER */}
        <div className="segmented-tabs" style={{ marginBottom: '18px' }}>
          <button
            type="button"
            onClick={() => setActiveTab('stand')}
            className={`segmented-tab-btn ${activeTab === 'stand' ? 'active' : ''}`}
          >
            <ReceiptText size={16} strokeWidth={2.2} />
            <span>{isHotel ? t('conciergeDesk') : t('billSyncControl')} ({tickets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`segmented-tab-btn ${activeTab === 'map' ? 'active' : ''}`}
          >
            <LayoutGrid size={16} strokeWidth={2.2} />
            <span>{t('liveFloorMap')} ({Object.keys(spotTicketMap).length}/{totalMapSpots})</span>
          </button>
        </div>

        {/* TAB 1: BILL-SYNC / CONCIERGE STAND */}
        {activeTab === 'stand' && (
          <div className="animate-slide-up">
            <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: isRtl ? 'right' : 'left', marginBottom: '20px', padding: '18px 20px' }}>
              <p style={{ margin: '0 0 12px 0', fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {isHotel ? t('hostessHotelDesc') : t('billSyncDesc')}
              </p>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {[
                  { id: 'all', label: `${t('filterAll')} (${tickets.length})` },
                  { id: 'parked', label: `${t('parked')} (${parkedCount})` },
                  { id: 'prestaged', label: `${t('preStaging')} (${preStagedCount})` },
                  { id: 'leaving', label: `${t('leavingReady')} (${leavingCount})` }
                ].map((pill) => {
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      style={{
                        padding: '6px 13px',
                        borderRadius: '999px',
                        border: active ? '1.5px solid var(--accent-green)' : '1.5px solid var(--card-border)',
                        background: active ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-color)',
                        color: active ? 'var(--accent-green)' : 'var(--text-muted)',
                        fontWeight: 800,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                        fontFamily: 'var(--font-ui)'
                      }}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                placeholder={isHotel ? t('hostessHotelSearchPh') : t('hostessSearchSafe')}
                className="vibrant-input"
                style={{ marginBottom: 0 }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="editor-card" style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--text-muted)' }}>
                {t('noParkedMatch')}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 310px), 1fr))', gap: '16px' }}>
                {filtered.map((tk) => {
                  const isPreStageRequested = tk.billSyncStatus === 'prestage_requested';
                  const isPreStaged = tk.billSyncStatus === 'prestaged';
                  const isAlreadyLeaving = tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready';

                  return (
                    <div
                      key={tk.id}
                      data-ticket-id={tk.id}
                      className="ticket-card"
                      style={{
                        marginBottom: 0,
                        borderInlineStart: `6px solid ${
                          isAlreadyLeaving ? 'var(--accent-green)'
                            : isPreStaged ? '#10b981'
                            : isPreStageRequested ? '#f59e0b'
                            : '#cbd5e1'
                        }`,
                        ...getFocusStyle(tk.id)
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="plate-pill" style={{ fontSize: '0.88rem', padding: '4px 10px' }}>
                          {tk.vehicle?.licensePlate || t('noPlate')}
                        </span>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                          {tk.isVipMember && (
                            <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b', fontSize: '0.7rem', padding: '3px 8px' }}>
                              <Crown size={12} strokeWidth={2.4} />
                              <span>VIP</span>
                            </span>
                          )}
                          {tk.roomNumber && (
                            <span className="status-badge" style={{ background: '#ede9fe', color: '#6d28d9', border: '1px solid #c4b5fd', fontSize: '0.7rem', padding: '3px 8px' }}>
                              <Building2 size={11} strokeWidth={2.4} />
                              <span>{t('roomBadge', { room: tk.roomNumber })}</span>
                            </span>
                          )}
                          {tk.noQrMode && (
                            <span className="status-badge" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', fontSize: '0.68rem', padding: '3px 7px' }}>
                              {t('noQrModeBadge')}
                            </span>
                          )}
                          <span className="status-badge status-parked" style={{ fontSize: '0.72rem', padding: '4px 8px' }}>
                            {tk.parkingSpot || `${t('spot')} -`}
                          </span>
                        </div>
                      </div>

                      <div>
                        <h3 style={{ margin: '4px 0 2px 0', fontWeight: 800, fontSize: '1.1rem' }}>
                          {tk.vehicle?.make || t('vehicle')} {tk.vehicle?.model || ''}
                        </h3>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                          {tk.vehicle?.color || '-'}
                          {tk.guestName ? ` • ${tk.guestName}` : ''}
                          {!isHotel && tk.tableNumber ? ` • ${t('table')} ${tk.tableNumber}` : ''}
                          {tk.noQrMode && tk.keyHook ? ` • ${t('claimTagBadge', { hook: tk.keyHook })}` : ''}
                        </p>
                      </div>

                      {renderTicketControls(tk)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: READ-ONLY LIVE FLOOR MAP */}
        {activeTab === 'map' && (
          <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '12px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '0.8rem', fontWeight: 700 }}>
                <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#94a3b8' }} /> {t('mapLegendFree')} ({freeSpotsCount})</span>
                <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981' }} /> {t('parked')}</span>
                <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444' }} /> {t('requested')}</span>
                <span className="inline-icon-row"><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f59e0b' }} /> {t('transitReady')}</span>
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                {t('mapTapHostessHint')}
              </span>
            </div>

            <CustomLotBlueprint
              mode="live"
              parkingMap={parkingMap}
              spotTicketMap={spotTicketMap}
              onSelectOccupiedSpot={(tk) => setSelectedMapTicketId(tk.id)}
            />
          </div>
        )}
      </div>

      {/* LIVE MAP QUICK-ACTION MODAL */}
      {selectedMapTicket && (
        <div className="modal-overlay" onClick={() => setSelectedMapTicketId(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '420px', textAlign: isRtl ? 'right' : 'left', padding: '22px', display: 'flex', flexDirection: 'column', gap: '12px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 900, color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                {t('spot')} {selectedMapTicket.parkingSpot} • {selectedMapTicket.status}
              </span>
              <button type="button" onClick={() => setSelectedMapTicketId(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex' }}>
                <X size={19} strokeWidth={2.4} />
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: 900, fontSize: '1.2rem' }}>
                  {selectedMapTicket.vehicle?.make} {selectedMapTicket.vehicle?.model}
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {selectedMapTicket.vehicle?.licensePlate} • {selectedMapTicket.vehicle?.color || '-'}
                  {selectedMapTicket.guestName ? ` • ${selectedMapTicket.guestName}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {selectedMapTicket.roomNumber && (
                  <span className="status-badge" style={{ background: '#ede9fe', color: '#6d28d9', fontSize: '0.72rem', padding: '4px 9px' }}>
                    {t('roomBadge', { room: selectedMapTicket.roomNumber })}
                  </span>
                )}
                {selectedMapTicket.isVipMember && (
                  <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b', fontSize: '0.72rem', padding: '4px 9px' }}>
                    <Crown size={12} strokeWidth={2.4} />
                    <span>VIP</span>
                  </span>
                )}
              </div>
            </div>

            {renderTicketControls(selectedMapTicket)}
          </div>
        </div>
      )}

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
    </div>
  );
}