import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect } from 'react';
import { Droplets, Clock, Sparkles, KeyRound } from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, query, orderByChild, equalTo } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import { useFocusedTicket } from '../../hooks/useFocusedTicket';

export default function WashBayView({ venueId, venueName, userProfile }) {
  const { t } = useLanguage();
  const focusedTicketId = useFocusedTicket();
  const getFocusStyle = (id) =>
    focusedTicketId === id
      ? {
          boxShadow: '0 0 0 3px #34d399, 0 0 28px rgba(52, 211, 153, 0.5)',
          transition: 'box-shadow 0.3s ease'
        }
      : {};
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    const unsubscribe = onValue(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const all = Object.keys(data).map(key => ({ id: key, ...data[key] }));
        setTickets(all.filter(t => t.venueId === venueId && t.status !== 'retrieved'));
      } else {
        setTickets([]);
      }
    });
    return () => unsubscribe();
  }, [venueId]);

  const changeStatus = async (ticketId, field, newStatus) => {
    await update(ref(db, `tickets/${ticketId}`), { [field]: newStatus });
  };

  const washQueued = tickets.filter(t => t.wantsWash && t.washStatus === 'queued');
  const washWashing = tickets.filter(t => t.wantsWash && t.washStatus === 'washing');
  const washCompleted = tickets.filter(t => t.wantsWash && t.washStatus === 'completed' && t.status !== 'requested');

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span className="inline-icon-row" style={{ color: 'var(--accent-blue)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase' }}>
              <Droplets size={14} strokeWidth={2.4} />
              <span>{t('washBayOps')} • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Wash Team'}</span>
            </span>
            <h1 className="heading-dashboard" style={{ color: 'var(--accent-blue)' }}>{venueName || venueId}</h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <LanguageSwitcher />
            <button onClick={() => signOutAndUnbindPush()} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', width: 'auto' }}>{t('logout')}</button>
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
    </div>
  );
}