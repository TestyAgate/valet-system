import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect, useRef } from 'react';
import {
  Droplets, Clock, Sparkles, KeyRound, Bell, Sun, Moon, LogOut, X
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

export default function WashBayView({ venueId, venueName, userProfile }) {
  const { t, isRtl } = useLanguage();
  const { isDark, setTheme } = useTheme();
  const focusedTicketId = useFocusedTicket();
  const currentUid = auth.currentUser?.uid || null;

  const [tickets, setTickets] = useState([]);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifHistory, setNotifHistory] = useState(() => getNotificationInbox(currentUid));
  const unreadNotifs = notifHistory.filter((n) => !n.read).length;

  const prevWashTicketsRef = useRef({});
  const washInitRef = useRef(true);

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
    const unsubscribe = onValue(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const all = Object.keys(data).map(key => ({ id: key, ...data[key] }));

        all.forEach((tk) => {
          if (tk.venueId !== venueId) return;
          const prev = prevWashTicketsRef.current[tk.id];
          const carName = `${tk.vehicle?.make || 'Car'} (${tk.vehicle?.licensePlate || ''})`;

          if (!washInitRef.current && prev) {
            if (!prev.wantsWash && tk.wantsWash) {
              const hookText = tk.keyHook ? ` • ${t('hook')} #${tk.keyHook}` : '';
              triggerPushNotification(
                t('washQueued'),
                `${carName} • ${t('spot')} ${tk.parkingSpot || '-'}${hookText}`,
                { ticketId: tk.id, targetRole: 'wash_team' }
              );
            }
            if (
              tk.wantsWash &&
              tk.washStatus !== 'completed' &&
              prev.status !== 'requested' &&
              tk.status === 'requested'
            ) {
              triggerPushNotification(
                t('needsRetrieval'),
                `${carName} • ${t('spot')} ${tk.parkingSpot || '-'}`,
                { ticketId: tk.id, targetRole: 'wash_team' }
              );
            }
          }

          prevWashTicketsRef.current[tk.id] = {
            wantsWash: tk.wantsWash,
            washStatus: tk.washStatus,
            status: tk.status
          };
        });
        washInitRef.current = false;

        setTickets(all.filter(tk => tk.venueId === venueId && tk.status !== 'retrieved'));
      } else {
        setTickets([]);
        washInitRef.current = false;
      }
    });
    return () => unsubscribe();
  }, [venueId]);

  const changeStatus = async (ticketId, field, newStatus) => {
    await update(ref(db, `tickets/${ticketId}`), { [field]: newStatus });
  };

  const washQueued = tickets.filter(tk => tk.wantsWash && tk.washStatus === 'queued');
  const washWashing = tickets.filter(tk => tk.wantsWash && tk.washStatus === 'washing');
  const washCompleted = tickets.filter(tk => tk.wantsWash && tk.washStatus === 'completed' && tk.status !== 'requested');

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
            marginBottom: '26px',
            width: '100%',
            boxSizing: 'border-box'
          }}
        >
          <div style={{ flex: 1, minWidth: 0, textAlign: isRtl ? 'right' : 'left' }}>
            <div
              className="inline-icon-row"
              style={{
                color: 'var(--accent-blue)',
                fontWeight: 800,
                fontSize: '0.74rem',
                letterSpacing: '0.7px',
                textTransform: 'uppercase',
                marginBottom: '2px',
                maxWidth: '100%'
              }}
            >
              <Droplets size={13} strokeWidth={2.4} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {t('washBayOps')} • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Wash Team'}
              </span>
            </div>
            <h1
              className="heading-dashboard"
              style={{ color: 'var(--accent-blue)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}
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

        <div className="wash-grid">
          <div className="queue-column">
            <h2 className="queue-title inline-icon-row">
              <Clock size={20} strokeWidth={2.3} color="var(--warning-yellow)" />
              <span>{t('washQueue')} ({washQueued.length})</span>
            </h2>
            {washQueued.map(tk => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card animate-slide-up" style={{ borderInlineStart: '6px solid var(--warning-yellow)', ...getFocusStyle(tk.id) }}>
                <h3 style={{ margin: '0 0 4px 0', fontWeight: 800 }}>{tk.vehicle?.make} <span style={{ color: 'var(--text-muted)' }}>{tk.vehicle?.licensePlate}</span></h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <span style={{ fontWeight: 700 }}>{t('spot')}: {tk.parkingSpot}</span>
                  {tk.keyHook && (
                    <span className="inline-icon-row" style={{ background: '#0f172a', color: '#34d399', padding: '3px 8px', borderRadius: '6px', fontSize: '0.76rem', fontWeight: 800, fontFamily: 'monospace' }}>
                      <KeyRound size={12} strokeWidth={2.4} /> #{tk.keyHook}
                    </span>
                  )}
                </div>
                <button onClick={() => changeStatus(tk.id, 'washStatus', 'washing')} className="btn-blue" style={{ boxShadow: 'none' }}>{t('bringToWashBay')}</button>
              </div>
            ))}
          </div>

          <div className="queue-column">
            <h2 className="queue-title inline-icon-row">
              <Droplets size={20} strokeWidth={2.3} color="var(--accent-blue)" />
              <span>{t('currentlyWashing')} ({washWashing.length})</span>
            </h2>
            {washWashing.map(tk => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card animate-slide-up" style={{ borderInlineStart: '6px solid var(--accent-blue)', ...getFocusStyle(tk.id) }}>
                <h3 style={{ margin: '0 0 4px 0', fontWeight: 800 }}>{tk.vehicle?.make} <span style={{ color: 'var(--text-muted)' }}>{tk.vehicle?.licensePlate}</span></h3>
                <button onClick={() => changeStatus(tk.id, 'washStatus', 'completed')} className="btn-green" style={{ boxShadow: 'none' }}>{t('markWashComplete')}</button>
              </div>
            ))}
          </div>

          <div className="queue-column">
            <h2 className="queue-title inline-icon-row">
              <Sparkles size={20} strokeWidth={2.3} color="var(--accent-green)" />
              <span>{t('completed')} ({washCompleted.length})</span>
            </h2>
            {washCompleted.map(tk => (
              <div key={tk.id} data-ticket-id={tk.id} className="ticket-card animate-slide-up" style={{ borderInlineStart: '6px solid var(--accent-green)', ...getFocusStyle(tk.id) }}>
                <h3 style={{ margin: '0 0 4px 0', fontWeight: 800 }}>{tk.vehicle?.make} <span style={{ color: 'var(--text-muted)' }}>{tk.vehicle?.licensePlate}</span></h3>
                <p className="inline-icon-row" style={{ margin: 0, color: 'var(--accent-green)', fontWeight: 700 }}>
                  <Sparkles size={15} strokeWidth={2.3} />
                  <span>{t('cleanedAndReady')}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 24-HOUR NOTIFICATION BELL MODAL */}
      {showNotifModal && (
        <div className="modal-overlay" onClick={() => setShowNotifModal(false)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '420px', padding: '24px 20px', textAlign: isRtl ? 'right' : 'left' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px' }}>
              <h3 className="inline-icon-row" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900 }}>
                <Bell size={20} strokeWidth={2.2} color="var(--accent-blue)" />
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