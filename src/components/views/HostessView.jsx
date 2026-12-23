import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useRef } from 'react';
import {
  UtensilsCrossed, Crown, QrCode, Car, ShieldCheck, Sparkles, ReceiptText,
  Bell, Sun, Moon, LogOut, X, Lock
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
import { useFocusedTicket } from '../../hooks/useFocusedTicket';

export default function HostessView({ venueId, venueName, userProfile }) {
  const { t, isRtl } = useLanguage();
  const { isDark, setTheme } = useTheme();
  const focusedTicketId = useFocusedTicket();
  const currentUid = auth.currentUser?.uid || null;

  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState('');
  const [tableDrafts, setTableDrafts] = useState({});
  const [qrTicket, setQrTicket] = useState(null);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifHistory, setNotifHistory] = useState(() => getNotificationInbox(currentUid));
  const unreadNotifs = notifHistory.filter((n) => !n.read).length;

  const prevHostessTicketsRef = useRef({});
  const hostessInitRef = useRef(true);

  const currentDomain = window.Capacitor?.isNativePlatform?.() ? 'https://tapbring.com' : window.location.origin;

  const isRegisteredGuest = (tk) => Boolean(tk?.customerId || tk?.isVipMember);

  const getFocusStyle = (id) =>
    focusedTicketId === id
      ? {
          boxShadow: '0 0 0 3px #34d399, 0 0 28px rgba(52, 211, 153, 0.5)',
          transition: 'box-shadow 0.3s ease'
        }
      : {};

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
        hostessInitRef.current = false;
        return;
      }
      const data = snap.val();
      const all = Object.keys(data).map((id) => ({ id, ...data[id] }));

      all.forEach((tk) => {
        if (tk.venueId !== venueId) return;
        const prev = prevHostessTicketsRef.current[tk.id];
        const carName = `${tk.vehicle?.make || 'Car'} (${tk.vehicle?.licensePlate || ''})`;
        const tableTag = tk.tableNumber ? ` • ${t('table')} ${tk.tableNumber}` : '';

        if (!hostessInitRef.current && prev) {
          if (prev.billSyncStatus !== 'prestaged' && tk.billSyncStatus === 'prestaged') {
            triggerPushNotification(
              t('preStagedByValet'),
              `${carName}${tableTag}`,
              { ticketId: tk.id, targetRole: 'hostess' }
            );
          }
          if (
            prev.status !== 'ready' &&
            tk.status === 'ready' &&
            (tk.requestedBy === 'hostess' || tk.tableNumber || tk.billSyncStatus)
          ) {
            triggerPushNotification(
              t('waitingAtDoor'),
              `${carName}${tableTag}`,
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

      const active = all
        .filter((tk) => tk.venueId === venueId && tk.status !== 'retrieved' && tk.status !== 'draft')
        .sort((a, b) => (b.timestamps?.parkedAt || 0) - (a.timestamps?.parkedAt || 0));
      setTickets(active);
    });
    return () => unsub();
  }, [venueId]);

  const handleSaveTable = async (ticketId) => {
    const val = (tableDrafts[ticketId] ?? '').trim();
    await update(ref(db, `tickets/${ticketId}`), { tableNumber: val || null });
  };

  const handleTriggerPreStage = async (ticket) => {
    const pendingTable = tableDrafts[ticket.id];
    const updates = {
      billSyncStatus: 'prestage_requested',
      'timestamps/billSyncAt': Date.now()
    };
    if (pendingTable !== undefined) {
      updates.tableNumber = pendingTable.trim() || null;
    }
    await update(ref(db, `tickets/${ticket.id}`), updates);
  };

  const handleCancelPreStage = async (ticketId) => {
    await update(ref(db, `tickets/${ticketId}`), {
      billSyncStatus: null
    });
  };

  const handleRequestCarNow = async (ticket) => {
    const pendingTable = tableDrafts[ticket.id];
    const handoverPin = ticket.handoverPin || String(Math.floor(1000 + Math.random() * 9000));
    const updates = {
      status: 'requested',
      returnLocation: ticket.returnLocation || 'Main Entrance',
      requestedBy: 'hostess',
      handoverPin,
      'timestamps/requestedAt': Date.now()
    };
    if (pendingTable !== undefined) {
      updates.tableNumber = pendingTable.trim() || null;
    }
    await update(ref(db, `tickets/${ticket.id}`), updates);
  };

  const q = search.trim().toLowerCase();
  const filtered = tickets.filter((tk) => {
    if (!q) return true;
    return (
      (tk.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
      (tk.vehicle?.make || '').toLowerCase().includes(q) ||
      (tk.vehicle?.model || '').toLowerCase().includes(q) ||
      (tk.guestPhone || '').toLowerCase().includes(q) ||
      (tk.tableNumber || '').toLowerCase().includes(q)
    );
  });

  const parkedCount = tickets.filter((tk) => tk.status === 'parked').length;
  const preStagedCount = tickets.filter((tk) => tk.billSyncStatus === 'prestage_requested' || tk.billSyncStatus === 'prestaged').length;

  return (
    <div className="app-container">
      <div className="dashboard-wrapper" style={{ maxWidth: '1050px' }}>
        {/* TOP HEADER BAR */}
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'nowrap',
            gap: '10px',
            marginBottom: '22px',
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
              <UtensilsCrossed size={13} strokeWidth={2.4} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {t('hostessStand')} • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Hostess'}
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

        <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: isRtl ? 'right' : 'left', marginBottom: '22px', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div>
              <h3 style={{ margin: 0, fontWeight: 800 }}>{t('billSyncControl')}</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {t('billSyncDesc')}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '8px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('parked')}</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>{parkedCount}</div>
              </div>
              <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: '12px', padding: '8px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase' }}>{t('preStaging')}</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#b45309' }}>{preStagedCount}</div>
              </div>
            </div>
          </div>

          <input
            type="text"
            placeholder={t('hostessSearchPlaceholder')}
            className="vibrant-input"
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
              const isRegistered = isRegisteredGuest(tk);
              const isPreStageRequested = tk.billSyncStatus === 'prestage_requested';
              const isPreStaged = tk.billSyncStatus === 'prestaged';
              const isAlreadyLeaving = tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready';
              const tableInputVal = tableDrafts[tk.id] !== undefined ? tableDrafts[tk.id] : (tk.tableNumber || '');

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
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {tk.isVipMember && (
                        <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b', fontSize: '0.7rem', padding: '3px 8px' }}>
                          <Crown size={12} strokeWidth={2.4} />
                          <span>VIP</span>
                        </span>
                      )}
                      <span className="status-badge status-parked" style={{ fontSize: '0.72rem', padding: '4px 8px' }}>
                        {tk.parkingSpot || `${t('spot')} -`}
                      </span>
                      {isRegistered ? (
                        <span
                          className="inline-icon-row"
                          title="Registered member — QR pass & PIN are protected in their Tapbring app. Manager verification required for lost/dead phones."
                          style={{
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            background: 'rgba(245, 158, 11, 0.14)',
                            color: '#d97706',
                            border: '1px solid rgba(245, 158, 11, 0.35)'
                          }}
                        >
                          <Lock size={11} strokeWidth={2.5} />
                          <span>App Guest</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setQrTicket(tk)}
                          className="btn-outline"
                          style={{ width: 'auto', padding: '4px 9px', fontSize: '0.74rem', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          title="QR"
                        >
                          <QrCode size={13} strokeWidth={2.3} />
                          <span>QR</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 style={{ margin: '4px 0 2px 0', fontWeight: 800, fontSize: '1.1rem' }}>
                      {tk.vehicle?.make || t('vehicle')} {tk.vehicle?.model || ''}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                      {tk.vehicle?.color || '-'}{!isRegistered && tk.guestPhone ? ` • ${tk.guestPhone}` : ''}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder={t('tagTablePlaceholder')}
                      className="vibrant-input"
                      style={{ marginBottom: 0, padding: '8px 10px', fontSize: '0.85rem' }}
                      value={tableInputVal}
                      onChange={(e) => setTableDrafts((prev) => ({ ...prev, [tk.id]: e.target.value }))}
                      onBlur={() => handleSaveTable(tk.id)}
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveTable(tk.id)}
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
                      {tk.handoverPin && (
                        isRegistered ? (
                          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-color)', color: 'var(--text-muted)', textAlign: 'center', border: '1px dashed var(--card-border)' }}>
                            <div className="inline-icon-row" style={{ justifyContent: 'center', fontSize: '0.76rem', fontWeight: 800, color: '#d97706' }}>
                              <Lock size={13} strokeWidth={2.4} />
                              <span>PIN sent privately to guest&apos;s Tapbring app</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 600, marginTop: '3px' }}>
                              Lost or dead phone? Direct guest to Manager Desk for ID verification.
                            </div>
                          </div>
                        ) : (
                          <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#0f172a', color: '#ffffff', textAlign: 'center', border: '1.5px solid #10b981' }}>
                            <div className="inline-icon-row" style={{ justifyContent: 'center', fontSize: '0.68rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '1px' }}>
                              <ShieldCheck size={13} strokeWidth={2.4} />
                              <span>{t('tellGuestPin')}</span>
                            </div>
                            <div style={{ fontSize: '1.45rem', fontWeight: 900, fontFamily: 'monospace', letterSpacing: '6px', marginTop: '2px' }}>
                              {tk.handoverPin}
                            </div>
                          </div>
                        )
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
                        <span>{t('requestCarNow')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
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

      {qrTicket && !isRegisteredGuest(qrTicket) && (
        <div className="modal-overlay" onClick={() => setQrTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ width: '90%', maxWidth: '380px' }} onClick={(e) => e.stopPropagation()}>
            <h2 className="heading-brand" style={{ color: 'var(--accent-green)', fontSize: '1.45rem' }}>
              {t('guestDigitalTicket')}
            </h2>
            <p style={{ margin: '4px 0 0 0', fontWeight: 700, color: 'var(--text-main)' }}>
              {qrTicket.vehicle?.make} {qrTicket.vehicle?.model} ({qrTicket.vehicle?.licensePlate})
            </p>
            <p style={{ margin: '6px 0 0 0', fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              {t('guestQrScanDesc')}
            </p>
            <div style={{ background: '#fff', padding: '18px', borderRadius: '14px', display: 'inline-block', margin: '20px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-lg)' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=230x230&data=${encodeURIComponent(`${currentDomain}/?ticket=${qrTicket.id}`)}`}
                alt="Guest Ticket QR Code"
                style={{ display: 'block' }}
              />
            </div>
            <button type="button" onClick={() => setQrTicket(null)} className="btn-outline" style={{ width: '100%', padding: '14px' }}>
              {t('closeTicketQr')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}